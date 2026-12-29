import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Actor,
  audit,
  type Core,
  CoreError,
  type EventHandler,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Migration, Sql } from '@one/database';
import { internalTools } from './internal.ts';
import {
  type Agent,
  agents,
  byId,
  contract,
  departments,
  FEEDS,
  leadOf,
  MAX_ATTEMPTS,
  PILOT,
  PLANNER,
  TIMEOUT_SECONDS,
  toolsOf,
} from './roster.ts';
import { matches, researchTopic } from './routing.ts';
import { type Finding, LimitReached, type Outcome, type Tool } from './types.ts';
import { canonical, checkUrl, createWeb, hostile, type Web, WebError } from './web.ts';

export { agents, contract, departments, FEEDS, problems } from './roster.ts';
export type { Finding, Outcome, Tool, ToolContext } from './types.ts';
export * from './web.ts';

export const agentMigrations: Migration[] = [
  {
    id: 'agents/001_agents',
    sql: readFileSync(join(import.meta.dirname, '../migrations/001_agents.sql'), 'utf8'),
  },
];

const invalid = (message: string) => new CoreError('INVALID_INPUT', message);
const HOUR = 3_600_000;
/** Trabajos a la vez por organización. */
const PARALLEL = 4;
const LEASE = (TIMEOUT_SECONDS + 60) * 1000;

interface Settings {
  enabled: boolean;
  web: boolean;
  dailyRuns: number;
  dailyRequests: number;
  runBy: string;
  workedAt: Date | null;
}
interface TaskRow {
  id: string;
  agent: string;
  tool: string;
  on: string;
  title: string;
  attempts: number;
  runAs: string | null;
}
const SETTINGS = `SELECT enabled, web, daily_runs AS "dailyRuns", daily_requests AS "dailyRequests", run_by AS "runBy", worked_at AS "workedAt" FROM agents.settings`;
const TASK = `SELECT id, agent, title, origin, tool, target AS "on", status, priority, attempts, summary, evidence, parent,
  created_at AS "createdAt", started_at AS "startedAt", finished_at AS "finishedAt" FROM agents.tasks`;

interface NewTask {
  agent: string;
  title: string;
  tool: string;
  on?: string;
  origin: 'schedule' | 'event' | 'founder' | 'agent';
  priority: number;
  status?: 'queued' | 'waiting' | 'blocked';
  summary?: string;
  dedupe?: string;
  parent?: string;
  depth?: number;
  needs?: string[];
  runAs?: string;
}

export function createAgents(
  core: Core,
  options: { tools: Tool[]; web?: Web; model?: (prompt: string) => Promise<string> },
) {
  const { access, db, now, notifications } = core;
  const web = options.web ?? createWeb();
  const tools = new Map<string, Tool>(
    [...options.tools, ...internalTools(core, web, propose, options.model)].map((t) => [t.id, t]),
  );
  const dutyTool = (agent: Agent) => tools.get(agent.duty?.tool ?? '');
  const today = () => now().toISOString().slice(0, 10);

  const log = (sql: Sql, org: string, agent: string, type: string, body: string, task?: string) =>
    sql(
      'INSERT INTO agents.events(organization_id, agent, task, type, body, at) VALUES ($1, $2, $3, $4, $5, $6)',
      [org, agent, task ?? null, type, body.slice(0, 500), now()],
    );

  /** Devuelve `null` si ese mismo trabajo ya está abierto. */
  async function add(sql: Sql, org: string, task: NewTask): Promise<string | null> {
    const status = task.status ?? 'queued';
    const [row] = await sql<{ id: string }>(
      `INSERT INTO agents.tasks(organization_id, agent, title, tool, target, origin, priority, status, summary, dedupe, parent, depth, needs, run_as, available_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15) ON CONFLICT DO NOTHING RETURNING id`,
      [
        org,
        task.agent,
        task.title.slice(0, 200),
        task.tool,
        task.on ?? '',
        task.origin,
        task.priority,
        status,
        task.summary ?? '',
        task.dedupe ?? null,
        task.parent ?? null,
        task.depth ?? 0,
        task.needs ?? [],
        task.runAs ?? null,
        now(),
      ],
    );
    if (!row) return null;
    const type = { queued: 'task.created', waiting: 'task.waiting', blocked: 'task.blocked' }[
      status
    ];
    await log(sql, org, task.agent, type, task.title, row.id);
    return row.id;
  }
  const dutyTask = (agent: Agent, extra: Partial<NewTask> = {}): NewTask => ({
    agent: agent.id,
    title: agent.mission,
    tool: agent.duty?.tool ?? '',
    on: agent.duty?.on ?? '',
    origin: 'schedule',
    // Los informes, al final: resumen lo que han hecho los demás.
    priority: agent.duty?.tool.startsWith('report.')
      ? 4
      : /^ONE-(SECURITY|CLOUD)/.test(agent.id)
        ? 1
        : agent.duty?.tool === 'feeds.watch'
          ? 3
          : 2,
    dedupe: `duty:${agent.id}`,
    ...extra,
  });

  /** El planificador no crea nada: deja la propuesta esperando el sí de una persona. */
  async function propose(
    sql: Sql,
    context: { org: string; taskId: string },
    finding: { id: string; title: string },
  ) {
    const id = await add(sql, context.org, {
      agent: PLANNER,
      title: finding.title,
      tool: 'workspace.task',
      on: finding.title.slice(0, 200),
      origin: 'agent',
      priority: 1,
      status: 'waiting',
      dedupe: `finding:${finding.id}`,
      parent: context.taskId,
      depth: 1,
    });
    if (id) await sql('UPDATE agents.findings SET task = $2 WHERE id = $1', [finding.id, id]);
  }

  const manage = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'agents.manage', work);
  const look = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'agents.read', work);
  const knownAgent = (id: unknown): Agent => {
    const agent = byId.get(String(id));
    if (!agent) throw notFound();
    return agent;
  };
  async function mustBeOn(sql: Sql): Promise<Settings> {
    const [settings] = await sql<Settings>(SETTINGS);
    if (!settings?.enabled)
      throw new CoreError('CONFLICT', 'Primero enciende la plantilla en Control.');
    return settings;
  }

  async function spend(org: string, kind: string, limit?: number): Promise<void> {
    await db.system(async (sql) => {
      const [row] = await sql<{ amount: number }>(
        `INSERT INTO agents.usage AS u VALUES ($1, $2, $3, 1)
         ON CONFLICT (organization_id, day, kind) DO UPDATE SET amount = u.amount + 1 RETURNING amount`,
        [org, today(), kind],
      );
      // Al lanzar el error se deshace la cuenta: solo suma lo que se hace.
      if (limit !== undefined && (row?.amount ?? 0) > limit) throw new LimitReached(kind);
    });
  }

  async function run(org: string, settings: Settings, task: TaskRow): Promise<void> {
    const agent = byId.get(task.agent);
    const finish = (work: (sql: Sql) => Promise<void>, set: string, params: unknown[]) =>
      db.system(async (sql) => {
        // Si se canceló o lo retomó otro proceso, este resultado ya no vale.
        const mine = await sql(
          `UPDATE agents.tasks SET ${set} WHERE id = $1 AND status = 'running' AND attempts = $2 RETURNING id`,
          [task.id, task.attempts, ...params],
        );
        if (mine.length > 0) await work(sql);
      });
    let timer: NodeJS.Timeout | undefined;
    try {
      const tool = tools.get(task.tool);
      const denied =
        !agent || !tool || !toolsOf(agent).includes(tool.id)
          ? 'Esa herramienta no está entre las suyas.'
          : tool.web && (!settings.web || agent.web < tool.web)
            ? 'No tiene permiso para salir a internet.'
            : null;
      if (denied || !agent || !tool) {
        await finish(
          async (sql) =>
            void (await log(
              sql,
              org,
              task.agent,
              'policy.denied',
              `${task.tool}: ${denied}`,
              task.id,
            )),
          "status = 'blocked', summary = $3, finished_at = $4",
          [denied, now()],
        );
        return;
      }
      const actor: Actor = {
        userId: task.runAs ?? settings.runBy,
        sessionId: '',
        email: '',
        name: '',
        isAdmin: false,
      };
      // Los agentes nunca pueden más que la persona en cuyo nombre trabajan.
      await manage(actor, org, async () => undefined);
      const outcome = await Promise.race([
        tool.run({
          actor,
          org,
          on: task.on,
          agent,
          taskId: task.id,
          now: now(),
          spend: (kind) =>
            spend(org, kind, kind === 'requests' ? settings.dailyRequests : undefined),
        }),
        new Promise<never>((_, fail) => {
          timer = setTimeout(
            () => fail(new WebError(`Ha tardado más de ${TIMEOUT_SECONDS} segundos.`)),
            TIMEOUT_SECONDS * 1000,
          );
        }),
      ]);
      const status = outcome.evidence.length > 0 ? 'verified' : 'completed';
      await finish(
        async (sql) => {
          await log(sql, org, agent.id, `task.${status}`, outcome.summary, task.id);
          await saveSources(sql, org, agent, task, outcome);
          await saveFindings(sql, org, agent, task, outcome.findings ?? [], settings.runBy);
        },
        'status = $3, summary = $4, evidence = $5, finished_at = $6',
        [
          status,
          outcome.summary.slice(0, 8000),
          JSON.stringify(outcome.evidence.slice(0, 30).map((line) => line.slice(0, 400))),
          now(),
        ],
      );
    } catch (error) {
      if (error instanceof LimitReached) {
        const tomorrow = new Date(`${today()}T00:00:00Z`).getTime() + 24 * HOUR;
        await finish(
          async (sql) =>
            void (await log(
              sql,
              org,
              task.agent,
              'limit.reached',
              'Límite diario: sigue mañana',
              task.id,
            )),
          "status = 'queued', attempts = attempts - 1, available_at = $3, summary = 'Espera a mañana: límite diario.'",
          [new Date(tomorrow)],
        );
        return;
      }
      // Solo se muestran mensajes escritos para personas; el resto podría llevar datos.
      const reason =
        error instanceof WebError || error instanceof CoreError
          ? error.message
          : `Fallo interno (${(error as Error).name}).`;
      const last = task.attempts >= MAX_ATTEMPTS;
      await finish(
        async (sql) =>
          void (await log(
            sql,
            org,
            task.agent,
            last ? 'task.failed' : 'task.retry',
            reason,
            task.id,
          )),
        'status = $3, summary = $4, available_at = $5, finished_at = $6',
        [
          last ? 'failed' : 'queued',
          reason,
          new Date(now().getTime() + 60_000 * 4 ** (task.attempts - 1)),
          last ? now() : null,
        ],
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function saveSources(sql: Sql, org: string, agent: Agent, task: TaskRow, out: Outcome) {
    for (const s of out.sources ?? [])
      await sql(
        `INSERT INTO agents.sources(organization_id, url, title, summary, level, origin, agent, suspicious, published_at, retrieved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (organization_id, url) DO UPDATE SET retrieved_at = excluded.retrieved_at`,
        [
          org,
          canonical(s.url),
          s.title,
          s.summary,
          s.level,
          task.tool === 'feeds.watch' ? (FEEDS[task.on]?.title ?? '') : task.on,
          agent.id,
          hostile(`${s.title} ${s.summary}`),
          s.publishedAt,
          now(),
        ],
      );
  }

  async function saveFindings(
    sql: Sql,
    org: string,
    agent: Agent,
    task: TaskRow,
    found: Finding[],
    runBy: string,
  ) {
    const source = `${task.tool}:${task.on}`;
    for (const f of found) {
      const [before] = await sql<{ status: string }>(
        'SELECT status FROM agents.findings WHERE organization_id = $1 AND agent = $2 AND source = $3 AND key = $4',
        [org, agent.id, source, f.key],
      );
      await sql(
        `INSERT INTO agents.findings AS f(organization_id, agent, source, key, severity, title, detail, href, first_at, last_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
         ON CONFLICT (organization_id, agent, source, key) DO UPDATE SET severity = excluded.severity, title = excluded.title,
           detail = excluded.detail, last_at = excluded.last_at, seen = f.seen + 1,
           first_at = CASE WHEN f.status = 'solved' THEN excluded.first_at ELSE f.first_at END,
           task = CASE WHEN f.status = 'solved' THEN NULL ELSE f.task END,
           status = CASE WHEN f.status = 'solved' THEN 'open' ELSE f.status END`,
        [
          org,
          agent.id,
          source,
          f.key,
          f.severity,
          f.title.slice(0, 300),
          f.detail ?? '',
          f.href ?? '',
          now(),
        ],
      );
      if (before && before.status !== 'solved') continue;
      await log(sql, org, agent.id, 'finding.new', f.title, task.id);
      if (f.severity === 'high')
        await notifications.send(sql, runBy, {
          title: f.title,
          body: `Lo ha visto: ${agent.name}`,
        });
    }
    // Lo que ya no aparece en la misma revisión está resuelto.
    await sql(
      `UPDATE agents.findings SET status = 'solved', last_at = $5
       WHERE organization_id = $1 AND agent = $2 AND source = $3 AND status = 'open' AND key <> ALL($4)`,
      [org, agent.id, source, found.map((f) => f.key), now()],
    );
  }

  /** Prepara lo que toca y reserva unos pocos trabajos. Todo en una transacción corta. */
  async function plan(org: string): Promise<{ settings: Settings; tasks: TaskRow[] } | null> {
    return db.system(async (sql) => {
      const [settings] = await sql<Settings>(`${SETTINGS} WHERE organization_id = $1 AND enabled`, [
        org,
      ]);
      if (!settings) return null;
      const [allowed] = await sql(
        `SELECT 1 FROM core.members m JOIN core.role_permissions p ON p.role = m.role AND p.permission = 'agents.manage'
         JOIN core.users u ON u.id = m.user_id AND u.status = 'active' WHERE m.organization_id = $1 AND m.user_id = $2`,
        [org, settings.runBy],
      );
      if (!allowed) {
        await sql('UPDATE agents.settings SET enabled = false WHERE organization_id = $1', [org]);
        await log(sql, org, PLANNER, 'settings', 'Apagada: quien la encendió ya no tiene acceso.');
        return null;
      }
      await sql(
        "UPDATE agents.settings SET worked_at = $2 WHERE organization_id = $1 AND (worked_at IS NULL OR worked_at < $2::timestamptz - interval '1 minute')",
        [org, now()],
      );
      // Trabajos a medias de un proceso que se cerró.
      const lost = await sql<TaskRow>(
        `UPDATE agents.tasks SET status = CASE WHEN attempts >= $3 THEN 'failed' ELSE 'queued' END, available_at = $2,
           summary = 'Se interrumpió.', finished_at = CASE WHEN attempts >= $3 THEN $2::timestamptz END
         WHERE organization_id = $1 AND status = 'running' AND lease_until < $2 RETURNING id, agent, title`,
        [org, now(), MAX_ATTEMPTS],
      );
      for (const t of lost) await log(sql, org, t.agent, 'task.recovered', t.title, t.id);

      const due = await sql<{ agent: string }>(
        'SELECT agent FROM agents.states WHERE organization_id = $1 AND active AND next_at <= $2 ORDER BY agent',
        [org, now()],
      );
      for (const { agent: id } of due) {
        const agent = byId.get(id);
        const tool = agent && dutyTool(agent);
        if (!agent?.duty || !tool || (tool.web && !settings.web)) continue;
        await add(sql, org, dutyTask(agent));
        // Los periodos perdidos no se acumulan: se hace una vez y se sigue.
        await sql(
          'UPDATE agents.states SET next_at = $3 WHERE organization_id = $1 AND agent = $2',
          [org, id, new Date(now().getTime() + agent.duty.hours * HOUR)],
        );
      }

      const [used] = await sql<{ amount: number }>(
        "SELECT amount FROM agents.usage WHERE organization_id = $1 AND day = $2 AND kind = 'runs'",
        [org, today()],
      );
      const room = Math.min(PARALLEL, settings.dailyRuns - (used?.amount ?? 0));
      if (room <= 0) return { settings, tasks: [] };
      const ready = await sql<{ id: string; agent: string }>(
        `SELECT t.id, t.agent FROM agents.tasks t WHERE t.organization_id = $1 AND t.status = 'queued' AND t.available_at <= $2
           AND NOT EXISTS (SELECT 1 FROM agents.tasks n WHERE n.id = ANY(t.needs) AND n.status IN ('queued', 'running', 'waiting'))
           AND NOT EXISTS (SELECT 1 FROM agents.tasks r WHERE r.organization_id = $1 AND r.agent = t.agent AND r.status = 'running')
         ORDER BY t.priority, t.seq LIMIT 50`,
        [org, now()],
      );
      const chosen = [...new Map(ready.toReversed().map((t) => [t.agent, t.id])).values()]
        .toReversed()
        .slice(0, room);
      if (chosen.length === 0) return { settings, tasks: [] };
      const tasks = await sql<TaskRow>(
        `UPDATE agents.tasks SET status = 'running', attempts = attempts + 1, started_at = $2, lease_until = $3, finished_at = NULL
         WHERE id = ANY($1) AND status = 'queued' RETURNING id, agent, tool, target AS "on", title, attempts, run_as AS "runAs"`,
        [chosen, now(), new Date(now().getTime() + LEASE)],
      );
      for (const t of tasks) await log(sql, org, t.agent, 'task.started', t.title, t.id);
      await sql(
        `INSERT INTO agents.usage AS u VALUES ($1, $2, 'runs', $3)
         ON CONFLICT (organization_id, day, kind) DO UPDATE SET amount = u.amount + excluded.amount`,
        [org, today(), tasks.length],
      );
      return { settings, tasks };
    });
  }

  let cleaned = '';
  async function clean(): Promise<void> {
    if (cleaned === today()) return;
    cleaned = today();
    await db.system(async (sql) => {
      await sql("DELETE FROM agents.events WHERE at < $1::timestamptz - interval '90 days'", [
        now(),
      ]);
      await sql(
        "DELETE FROM agents.tasks WHERE finished_at < $1::timestamptz - interval '90 days'",
        [now()],
      );
    });
  }

  async function office(actor: Actor, org: string) {
    return look(actor, org, async (sql) => {
      const [saved] = await sql<Settings>(SETTINGS);
      const { runBy: _, ...settings } = saved ?? {
        enabled: false,
        web: false,
        dailyRuns: 400,
        dailyRequests: 60,
        workedAt: null,
        runBy: '',
      };
      const states = new Map(
        (
          await sql<{ agent: string; active: boolean; nextAt: Date }>(
            'SELECT agent, active, next_at AS "nextAt" FROM agents.states',
          )
        ).map((row) => [row.agent, row]),
      );
      const work = new Map(
        (
          await sql<{
            agent: string;
            running: string | null;
            waiting: number;
            queued: number;
            last: string | null;
            lastAt: Date | null;
            done: number;
            failed: number;
            ms: number;
          }>(
            `SELECT agent, max(title) FILTER (WHERE status = 'running') AS running,
               count(*) FILTER (WHERE status = 'waiting')::int AS waiting, count(*) FILTER (WHERE status = 'queued')::int AS queued,
               (array_agg(status ORDER BY seq DESC) FILTER (WHERE finished_at IS NOT NULL AND status <> 'cancelled'))[1] AS last,
               max(finished_at) AS "lastAt", count(*) FILTER (WHERE status IN ('verified', 'completed'))::int AS done,
               count(*) FILTER (WHERE status = 'failed')::int AS failed,
               coalesce(avg(extract(epoch FROM finished_at - started_at) * 1000), 0)::int AS ms
             FROM agents.tasks GROUP BY agent`,
          )
        ).map((row) => [row.agent, row]),
      );
      const list = agents.map((agent) => {
        const tool = dutyTool(agent);
        const state = states.get(agent.id);
        const job = work.get(agent.id);
        const status = job?.running
          ? 'running'
          : job?.waiting
            ? 'waiting'
            : !tool
              ? 'unavailable'
              : job?.queued
                ? 'queued'
                : !state?.active || !settings.enabled
                  ? 'paused'
                  : tool.web && !settings.web
                    ? 'offline'
                    : job?.last === 'failed' || job?.last === 'blocked'
                      ? job.last
                      : 'idle';
        return {
          id: agent.id,
          department: agent.department,
          name: agent.name,
          mission: agent.mission,
          status,
          state: state?.active ? 'active' : 'paused',
          task: job?.running ?? null,
          lastAt: job?.lastAt ?? null,
          nextAt: state?.active && tool ? state.nextAt : null,
          done: job?.done ?? 0,
          failed: job?.failed ?? 0,
          ms: job?.ms ?? 0,
        };
      });
      const [count] = await sql<Record<string, number>>(
        `SELECT count(*) FILTER (WHERE status = 'verified')::int AS verified, count(*) FILTER (WHERE status = 'completed')::int AS completed,
           count(*) FILTER (WHERE status = 'failed')::int AS failed, count(*) FILTER (WHERE status = 'queued')::int AS queued,
           count(*) FILTER (WHERE status = 'running')::int AS running, count(*) FILTER (WHERE status = 'waiting')::int AS waiting,
           (SELECT count(*) FROM agents.findings WHERE status = 'open' AND severity <> 'info')::int AS findings,
           (SELECT count(*) FROM agents.sources)::int AS sources FROM agents.tasks`,
      );
      const usage = await sql<{ kind: string; amount: number }>(
        'SELECT kind, amount FROM agents.usage WHERE day = $1',
        [today()],
      );
      const used = (kind: string) => usage.find((u) => u.kind === kind)?.amount ?? 0;
      return {
        settings,
        departments: departments.map(({ id, name }) => ({ id, name, lead: leadOf(id) })),
        agents: list,
        metrics: {
          ...(count as Record<
            | 'verified'
            | 'completed'
            | 'failed'
            | 'queued'
            | 'running'
            | 'waiting'
            | 'findings'
            | 'sources',
            number
          >),
          runsToday: used('runs'),
          requestsToday: used('requests'),
          paidToday: used('paid'),
          modelToday: used('model'),
        },
        providers: web.providers.map(({ id, name, paid, ready }) => ({ id, name, paid, ready })),
        model: Boolean(options.model),
      };
    });
  }

  const tasks = (actor: Actor, org: string, filter: { agent?: unknown; status?: unknown } = {}) =>
    look(actor, org, (sql) =>
      sql<{
        id: string;
        agent: string;
        title: string;
        origin: string;
        tool: string;
        on: string;
        status: string;
        priority: number;
        attempts: number;
        summary: string;
        evidence: string[];
        parent: string | null;
        createdAt: Date;
        startedAt: Date | null;
        finishedAt: Date | null;
      }>(
        `${TASK} WHERE ($1::text IS NULL OR agent = $1) AND ($2::text IS NULL OR status = $2) ORDER BY seq DESC LIMIT 100`,
        [filter.agent ?? null, filter.status ?? null],
      ),
    );

  return {
    office,
    tasks,

    /** Enciende, apaga y pone límites. Los agentes trabajan con los permisos de quien enciende. */
    configure: (actor: Actor, org: string, input: Record<string, unknown>) =>
      manage(actor, org, async (sql) => {
        const flag = (key: string) => {
          if (input[key] !== undefined && typeof input[key] !== 'boolean')
            throw invalid('Elige encendido o apagado.');
          return input[key] ?? null;
        };
        const limit = (key: string, min: number, max: number) => {
          const value = input[key];
          if (value === undefined) return null;
          if (!Number.isInteger(value) || (value as number) < min || (value as number) > max)
            throw invalid(`El límite debe estar entre ${min} y ${max}.`);
          return value;
        };
        const values = [
          org,
          flag('enabled'),
          flag('web'),
          limit('dailyRuns', 1, 2000),
          limit('dailyRequests', 0, 500),
          actor.userId,
        ];
        const [known] = await sql('SELECT 1 FROM agents.settings');
        if (known)
          await sql(
            `UPDATE agents.settings SET enabled = coalesce($2, enabled), web = coalesce($3, web), daily_runs = coalesce($4, daily_runs),
               daily_requests = coalesce($5, daily_requests), run_by = CASE WHEN $2 THEN $6 ELSE run_by END WHERE organization_id = $1`,
            values,
          );
        else {
          await sql(
            'INSERT INTO agents.settings VALUES ($1, coalesce($2, false), coalesce($3, false), coalesce($4, 400), coalesce($5, 60), $6)',
            values,
          );
          for (const id of PILOT)
            await sql('INSERT INTO agents.states VALUES ($1, $2, true, $3)', [org, id, now()]);
        }
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'agents.configured',
          target: JSON.stringify(input).slice(0, 200),
        });
        await log(sql, org, 'ONE-CENTRAL-001', 'settings', 'Has cambiado los ajustes.');
      }),

    /** `target`: un agente, un departamento, «pilot» o «all». */
    setState: (actor: Actor, org: string, target: string, state: unknown) =>
      manage(actor, org, async (sql) => {
        if (state !== 'active' && state !== 'paused') throw invalid('Elige encender o pausar.');
        await mustBeOn(sql);
        const chosen = agents.filter(
          (a) =>
            target === 'all' ||
            a.id === target ||
            a.department === target ||
            (target === 'pilot' && PILOT.includes(a.id)),
        );
        if (chosen.length === 0) throw notFound();
        // Encender lo que no puede trabajar sería fingir.
        const able = chosen.filter((a) => dutyTool(a));
        for (const a of able)
          await sql(
            `INSERT INTO agents.states AS s VALUES ($1, $2, $3, $4) ON CONFLICT (organization_id, agent)
             DO UPDATE SET active = excluded.active, next_at = CASE WHEN s.active THEN s.next_at ELSE excluded.next_at END`,
            [org, a.id, state === 'active', now()],
          );
        const ids = able.map((a) => a.id);
        if (state === 'paused')
          await sql(
            "UPDATE agents.tasks SET status = 'cancelled', finished_at = $2 WHERE status = 'queued' AND origin IN ('schedule', 'event') AND agent = ANY($1)",
            [ids, now()],
          );
        const [first] = chosen;
        await log(
          sql,
          org,
          first?.id ?? '',
          `agent.${state}`,
          ids.length === 1 ? 'Un agente' : `${ids.length} agentes`,
        );
        await audit(sql, { actor: actor.userId, org, action: `agents.${state}`, target });
        return { changed: ids.length, unavailable: chosen.length - ids.length };
      }),

    /** Encargo del fundador. Si nadie sabe hacerlo, queda bloqueado y dice por qué. */
    assign: (
      actor: Actor,
      org: string,
      input: { title: unknown; agent?: unknown; department?: unknown; urgent?: unknown },
    ) =>
      manage(actor, org, async (sql) => {
        const title = text(input.title, 'Encargo', 200);
        const settings = await mustBeOn(sql);
        const fixed = input.agent ? knownAgent(input.agent) : null;
        const active = new Set(
          (await sql<{ agent: string }>('SELECT agent FROM agents.states WHERE active')).map(
            (row) => row.agent,
          ),
        );
        const pool = (fixed ? [fixed] : agents)
          .filter((a) => !input.department || a.department === input.department)
          .toSorted((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)));
        if (pool.length === 0) throw notFound();
        const choose = (): { agent: Agent; tool: string; on: string } | string => {
          const topic = researchTopic(title);
          if (topic) {
            const agent = pool.find((a) => a.web >= 1);
            if (!agent) return 'Ese agente no tiene acceso a internet.';
            if (!settings.web)
              return 'Internet está apagado para los agentes: enciéndelo en Control.';
            return { agent, tool: 'web.search', on: topic };
          }
          const able = pool.filter((a) => {
            const tool = dutyTool(a);
            return tool && (!tool.web || settings.web);
          });
          const best = matches(
            title,
            able.map((a) => ({
              item: a,
              words: `${a.mission} ${dutyTool(a)?.does}`,
              name: a.name,
            })),
            fixed ? 1 : 2,
          );
          if (best) return { agent: best, tool: best.duty?.tool ?? '', on: best.duty?.on ?? '' };
          if (options.model) return { agent: pool[0] as Agent, tool: 'model.draft', on: title };
          return fixed
            ? `${fixed.name} solo sabe hacer esto: ${fixed.needs ? 'nada todavía' : fixed.mission.toLowerCase()}. Para encargos libres hace falta un modelo de lenguaje.`
            : 'Ningún agente tiene una herramienta para esto. Para encargos libres hace falta un modelo de lenguaje.';
        };
        const choice = choose();
        const task: NewTask =
          typeof choice === 'string'
            ? {
                agent: fixed?.id ?? 'ONE-CENTRAL-001',
                title,
                tool: '',
                origin: 'founder',
                priority: 1,
                status: 'blocked',
                summary: choice,
              }
            : {
                agent: choice.agent.id,
                title,
                tool: choice.tool,
                on: choice.on,
                origin: 'founder',
                priority: input.urgent === true ? 0 : 1,
                runAs: actor.userId,
              };
        const id = (await add(sql, org, task)) ?? '';
        return {
          id,
          agent: task.agent,
          tool: task.tool,
          status: task.status ?? 'queued',
          reason: task.summary ?? '',
        };
      }),

    /** Hace ahora el trabajo habitual de un agente, aunque esté en pausa. */
    runNow: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const agent = knownAgent(id);
        const settings = await mustBeOn(sql);
        const tool = dutyTool(agent);
        if (!tool)
          throw new CoreError('CONFLICT', `Todavía no puede trabajar. ${agent.needs ?? ''}`);
        if (tool.web && !settings.web)
          throw new CoreError('CONFLICT', 'Enciende antes internet para los agentes en Control.');
        const task = await add(
          sql,
          org,
          dutyTask(agent, { origin: 'founder', priority: 1, runAs: actor.userId }),
        );
        if (!task) throw new CoreError('CONFLICT', 'Ya tiene ese trabajo en marcha.');
        return { id: task };
      }),

    /** Todo el departamento revisa lo suyo y, al acabar, el responsable hace el informe. */
    review: (actor: Actor, org: string, department: string) =>
      manage(actor, org, async (sql) => {
        const team = departments.find((d) => d.id === department);
        if (!team) throw notFound();
        const settings = await mustBeOn(sql);
        const lead = knownAgent(leadOf(department));
        const able = team.agents.filter((a) => {
          const tool = dutyTool(a);
          return a !== lead && tool && (!tool.web || settings.web);
        });
        const needs: string[] = [];
        for (const a of able) {
          const task = dutyTask(a, { origin: 'founder', priority: 1, runAs: actor.userId });
          const id =
            (await add(sql, org, task)) ??
            (
              await sql<{ id: string }>(
                "SELECT id FROM agents.tasks WHERE dedupe = $1 AND status IN ('queued', 'running', 'waiting')",
                [task.dedupe],
              )
            )[0]?.id;
          if (id) needs.push(id);
        }
        const id = await add(sql, org, {
          ...dutyTask(lead, { origin: 'founder', priority: 1, runAs: actor.userId }),
          title: `Informe de ${team.name}`,
          dedupe: `review:${department}`,
          needs,
        });
        if (!id) throw new CoreError('CONFLICT', 'Esa revisión ya está en marcha.');
        return { id, tasks: needs.length };
      }),

    decide: (actor: Actor, org: string, id: string, approve: boolean) =>
      manage(actor, org, async (sql) => {
        const [task] = await sql<{ agent: string; title: string }>(
          `UPDATE agents.tasks SET status = $2, run_as = $3, available_at = $4, finished_at = CASE WHEN $2 = 'cancelled' THEN $4::timestamptz END
           WHERE id = $1 AND status = 'waiting' RETURNING agent, title`,
          [uuid(id), approve ? 'queued' : 'cancelled', actor.userId, now()],
        );
        if (!task) throw notFound();
        await log(
          sql,
          org,
          task.agent,
          approve ? 'task.approved' : 'task.rejected',
          task.title,
          id,
        );
        await audit(sql, {
          actor: actor.userId,
          org,
          action: approve ? 'agents.approved' : 'agents.rejected',
          target: id,
        });
      }),

    cancel: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const [task] = await sql<{ agent: string; title: string }>(
          "UPDATE agents.tasks SET status = 'cancelled', finished_at = $2 WHERE id = $1 AND status IN ('queued', 'running', 'waiting') RETURNING agent, title",
          [uuid(id), now()],
        );
        if (!task) throw notFound();
        await log(sql, org, task.agent, 'task.cancelled', task.title, id);
      }),

    retry: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        await mustBeOn(sql);
        const [task] = await sql<{ agent: string; title: string }>(
          `UPDATE agents.tasks t SET status = 'queued', attempts = 0, available_at = $2, finished_at = NULL, run_as = $3
           WHERE id = $1 AND status = 'failed' AND NOT EXISTS (SELECT 1 FROM agents.tasks o
             WHERE o.dedupe = t.dedupe AND o.status IN ('queued', 'running', 'waiting')) RETURNING agent, title`,
          [uuid(id), now(), actor.userId],
        );
        if (!task) throw notFound();
        await log(sql, org, task.agent, 'task.created', `Otra vez: ${task.title}`, id);
      }),

    findings: (actor: Actor, org: string) =>
      look(actor, org, (sql) =>
        sql<{
          id: string;
          agent: string;
          severity: string;
          title: string;
          detail: string;
          href: string;
          seen: number;
          task: string | null;
          firstAt: Date;
          lastAt: Date;
        }>(
          `SELECT id, agent, severity, title, detail, href, seen, task, first_at AS "firstAt", last_at AS "lastAt"
           FROM agents.findings WHERE status = 'open' ORDER BY severity = 'info', severity = 'medium', last_at DESC LIMIT 200`,
        ),
      ),
    dismiss: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const rows = await sql(
          "UPDATE agents.findings SET status = 'dismissed' WHERE id = $1 AND status = 'open' RETURNING id",
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
      }),

    activity: (actor: Actor, org: string, agent: string | null = null) =>
      look(actor, org, (sql) =>
        sql<{ id: number; agent: string; type: string; body: string; at: Date }>(
          'SELECT id::int AS id, agent, type, body, at FROM agents.events WHERE $1::text IS NULL OR agent = $1 ORDER BY agents.events.id DESC LIMIT 60',
          [agent],
        ),
      ),

    async profile(actor: Actor, org: string, id: string) {
      const agent = knownAgent(id);
      const { agents: list } = await office(actor, org);
      return {
        ...contract(agent),
        tools: toolsOf(agent)
          .flatMap((t) => tools.get(t) ?? [])
          .map(({ does, risk }) => ({ does, risk })),
        follows: agent.duty?.tool === 'feeds.watch' ? FEEDS[agent.duty.on ?? ''] : null,
        live: list.find((a) => a.id === id),
        tasks: await tasks(actor, org, { agent: id }),
      };
    },

    sources: (actor: Actor, org: string) =>
      look(actor, org, (sql) =>
        sql<{
          id: string;
          url: string;
          title: string;
          summary: string;
          level: string;
          origin: string;
          agent: string;
          suspicious: boolean;
          alive: boolean | null;
          publishedAt: Date | null;
          retrievedAt: Date;
        }>(
          `SELECT id, url, title, summary, level, origin, agent, suspicious, alive, published_at AS "publishedAt", retrieved_at AS "retrievedAt"
           FROM agents.sources ORDER BY coalesce(published_at, retrieved_at) DESC LIMIT 200`,
        ),
      ),
    feeds: (actor: Actor, org: string) =>
      look(actor, org, async (sql) => [
        ...agents
          .filter((a) => a.duty?.tool === 'feeds.watch')
          .map((a) => ({
            id: a.duty?.on ?? '',
            agent: a.id,
            own: false,
            ...(FEEDS[a.duty?.on ?? ''] as { title: string; url: string }),
          })),
        ...(
          await sql<{ id: string; agent: string; title: string; url: string }>(
            'SELECT id, agent, title, url FROM agents.feeds ORDER BY title',
          )
        ).map((f) => ({ ...f, own: true })),
      ]),
    addFeed: (
      actor: Actor,
      org: string,
      input: { title: unknown; url: unknown; agent?: unknown },
    ) =>
      manage(actor, org, async (sql) => {
        let url: string;
        try {
          url = checkUrl(String(input.url)).href;
        } catch (error) {
          throw invalid((error as Error).message);
        }
        const agent = knownAgent(input.agent ?? 'ONE-AI-LAB-002');
        if (agent.duty?.tool !== 'feeds.watch') throw invalid('Ese agente no sigue fuentes.');
        const [count] = await sql<{ n: number }>(
          'SELECT count(*)::int AS n FROM agents.feeds WHERE agent = $1',
          [agent.id],
        );
        if ((count?.n ?? 0) >= 10) throw invalid('Ese agente ya sigue 10 fuentes tuyas.');
        const [row] = await sql<{ id: string }>(
          'INSERT INTO agents.feeds(organization_id, title, url, agent) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id',
          [org, text(input.title, 'Nombre', 100), url, agent.id],
        );
        if (!row) throw new CoreError('CONFLICT', 'Ya sigues esa fuente.');
        return row;
      }),
    removeFeed: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const rows = await sql('DELETE FROM agents.feeds WHERE id = $1 RETURNING id', [uuid(id)]);
        if (rows.length === 0) throw notFound();
      }),

    /** Un paso del motor. Devuelve cuántos trabajos ha hecho; sin trabajo, no hace nada. */
    async work(): Promise<number> {
      await clean();
      const orgs = await db.system((sql) =>
        sql<{ id: string }>(
          `SELECT o.id FROM agents.settings s JOIN core.organizations o ON o.id = s.organization_id
           WHERE s.enabled AND o.status = 'active' ORDER BY s.worked_at NULLS FIRST`,
        ),
      );
      let done = 0;
      for (const { id } of orgs) {
        const next = await plan(id);
        if (!next) continue;
        await Promise.all(next.tasks.map((task) => run(id, next.settings, task)));
        done += next.tasks.length;
      }
      return done;
    },

    handlers: {
      ...Object.fromEntries(
        ['member.joined', 'member.removed', 'member.role_changed', 'organization.transferred'].map(
          (type): [string, EventHandler] => [
            type,
            async (event, sql) => {
              const agent = byId.get('ONE-SECURITY-LAB-006');
              if (!agent || !event.organizationId || !dutyTool(agent)) return;
              const [on] = await sql(
                `SELECT 1 FROM agents.settings s JOIN agents.states a USING (organization_id)
                 WHERE s.organization_id = $1 AND s.enabled AND a.active AND a.agent = $2`,
                [event.organizationId, agent.id],
              );
              if (on) await add(sql, event.organizationId, dutyTask(agent, { origin: 'event' }));
            },
          ],
        ),
      ),
      'account.deleted': async (event, sql) => {
        await sql('UPDATE agents.settings SET enabled = false WHERE run_by = $1', [
          event.data.userId,
        ]);
      },
    } as Record<string, EventHandler>,
  };
}
export type Agents = ReturnType<typeof createAgents>;
