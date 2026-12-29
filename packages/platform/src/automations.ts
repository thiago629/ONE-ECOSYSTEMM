import { type Actor, type Core, CoreError, type CoreEvent, notFound, text, uuid } from '@one/core';
import type { Sql } from '@one/database';
import { EVENTS, invalid, oneOf, room, systemActor } from './shared.ts';

const PERIODS = { hour: "interval '1 hour'", day: "interval '1 day'", week: "interval '7 days'" };
const DAILY = 100;
export type Create = (actor: Actor, org: string, text: string) => Promise<{ id: string }>;

export function createAutomations(core: Core, actions: { task: Create; note: Create }) {
  const { access, db, now } = core;
  const manage = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'automation.manage', work);
  const fill = (template: string, title: string) =>
    template
      .replace(/\{\{\s*titulo\s*\}\}/g, () => title)
      .replace(/\{\{\s*fecha\s*\}\}/g, () => now().toISOString().slice(0, 10))
      .slice(0, 200);

  async function queue(
    sql: Sql,
    rule: { id: string; org: string; text: string; approval: boolean },
    key: string,
    title: string,
  ) {
    const [today] = await sql(
      "SELECT count(*)::int AS n FROM platform.runs WHERE rule_id = $1 AND created_at > $2::timestamptz - interval '1 day'",
      [rule.id, now()],
    );
    if (today?.n >= DAILY) return;
    await sql(
      `INSERT INTO platform.runs(organization_id, rule_id, key, text, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [
        rule.org,
        rule.id,
        key,
        fill(rule.text, title),
        rule.approval ? 'waiting' : 'pending',
        now(),
      ],
    );
  }

  async function perform(run: {
    id: string;
    org: string;
    text: string;
    action: 'task' | 'note' | 'notice';
    author: string;
    rule: string;
    name: string;
  }) {
    try {
      const actor = await systemActor(core, run.author);
      // Los permisos se miran ahora, no cuando se creó la regla.
      if (actor) await manage(actor, run.org, async () => {});
      else throw notFound();
      if (run.action === 'notice') {
        await db.system((sql) =>
          core.notifications.send(sql, run.author, { title: run.text, body: `Regla: ${run.name}` }),
        );
        return { result: null, error: '' };
      }
      return { result: (await actions[run.action](actor, run.org, run.text)).id, error: '' };
    } catch (error) {
      return {
        result: null,
        error: error instanceof CoreError ? error.message : 'No se ha podido completar.',
      };
    }
  }

  return {
    async create(actor: Actor, org: string, input: Record<string, unknown>) {
      const trigger = oneOf(input.trigger, ['schedule', ...EVENTS], 'Cuándo');
      const every =
        trigger === 'schedule' ? oneOf(input.every, ['hour', 'day', 'week'], 'Cada cuánto') : null;
      const values = [
        org,
        text(input.name, 'Nombre', 80),
        trigger,
        text(input.contains ?? '', 'Que contenga', 80, 0),
        every,
        oneOf(input.action, ['task', 'note', 'notice'], 'Qué hacer'),
        text(input.text, 'Texto', 200),
        input.approval === true || input.approval === 'on',
        actor.userId,
        now(),
      ];
      return manage(actor, org, async (sql) => {
        await room(sql, 'rules', 50);
        const [row] = await sql<{ id: string }>(
          `INSERT INTO platform.rules(organization_id, name, trigger, contains, every, action, text, approval, created_by, next_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz + ${every ? PERIODS[every] : 'NULL::interval'}) RETURNING id`,
          values,
        );
        return { id: row?.id ?? '' };
      });
    },
    list: (actor: Actor, org: string) =>
      manage(actor, org, (sql) =>
        sql(
          `SELECT id, name, trigger, contains, every, next_at AS "nextAt", action, text, approval, enabled
           FROM platform.rules ORDER BY seq DESC`,
        ),
      ),
    setEnabled: (actor: Actor, org: string, id: string, enabled: unknown) =>
      manage(actor, org, async (sql) => {
        const rows = await sql(
          `UPDATE platform.rules SET enabled = $2, next_at = $3::timestamptz + CASE every
             WHEN 'hour' THEN ${PERIODS.hour} WHEN 'day' THEN ${PERIODS.day} WHEN 'week' THEN ${PERIODS.week} END
           WHERE id = $1 RETURNING id`,
          [uuid(id), enabled === true, now()],
        );
        if (rows.length === 0) throw notFound();
      }),
    remove: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const rows = await sql('DELETE FROM platform.rules WHERE id = $1 RETURNING id', [uuid(id)]);
        if (rows.length === 0) throw notFound();
      }),
    runs: (actor: Actor, org: string) =>
      manage(actor, org, (sql) =>
        sql<{ id: string; rule: string; text: string; status: string; error: string; at: Date }>(
          `SELECT r.id, u.name AS rule, r.text, r.status, r.error, r.created_at AS at
           FROM platform.runs r JOIN platform.rules u ON u.id = r.rule_id
           ORDER BY r.status = 'waiting' DESC, r.seq DESC LIMIT 100`,
        ),
      ),
    decide: (actor: Actor, org: string, id: string, approve: unknown) =>
      manage(actor, org, async (sql) => {
        if (typeof approve !== 'boolean') throw invalid('Responde sí o no.');
        const rows = await sql(
          "UPDATE platform.runs SET status = $2, decided_by = $3 WHERE id = $1 AND status = 'waiting' RETURNING id",
          [uuid(id), approve ? 'pending' : 'rejected', actor.userId],
        );
        if (rows.length === 0) throw notFound();
      }),

    async onEvent(event: CoreEvent, sql: Sql): Promise<void> {
      const title = String(event.data.title ?? '');
      // Lo que ha creado una regla no despierta a otra: así no hay bucles.
      const [own] = await sql('SELECT 1 FROM platform.runs WHERE result_id = $1', [event.data.id]);
      if (own && event.type.endsWith('.created')) return;
      const rules = await sql(
        `SELECT id, organization_id AS org, text, approval, contains FROM platform.rules
         WHERE organization_id = $1 AND trigger = $2 AND enabled`,
        [event.organizationId, event.type],
      );
      for (const rule of rules)
        if (title.toLowerCase().includes(rule.contains.toLowerCase()))
          await queue(sql, rule as Parameters<typeof queue>[1], event.id, title);
    },
    async work(): Promise<void> {
      await db.system(async (sql) => {
        // Quedó a medias al cerrarse el programa: no se repite, porque quizá sí llegó a hacerse.
        await sql(
          "UPDATE platform.runs SET status = 'failed', error = 'Se interrumpió a medias. Compruébalo.' WHERE status = 'running'",
        );
        const due = await sql(
          `SELECT id, organization_id AS org, text, approval, every, next_at AS at FROM platform.rules
           WHERE enabled AND next_at <= $1 LIMIT 100`,
          [now()],
        );
        for (const rule of due) {
          await queue(sql, rule as Parameters<typeof queue>[1], rule.at.toISOString(), '');
          await sql(
            `UPDATE platform.rules SET next_at = $2::timestamptz + ${PERIODS[rule.every as 'day']} WHERE id = $1`,
            [rule.id, now()],
          );
        }
        await sql(
          "DELETE FROM platform.runs WHERE status <> 'waiting' AND created_at < $1::timestamptz - interval '30 days'",
          [now()],
        );
      });
      const pending = await db.system((sql) =>
        sql(
          `UPDATE platform.runs r SET status = 'running' FROM platform.rules u WHERE u.id = r.rule_id AND r.id IN (
             SELECT id FROM platform.runs WHERE status = 'pending' ORDER BY seq LIMIT 50)
           RETURNING r.id, r.organization_id AS org, r.text, u.action, u.created_by AS author, u.id AS rule, u.name`,
        ),
      );
      for (const run of pending) {
        const { result, error } = await perform(run as Parameters<typeof perform>[0]);
        await db.system((sql) =>
          sql('UPDATE platform.runs SET status = $2, result_id = $3, error = $4 WHERE id = $1', [
            run.id,
            error ? 'failed' : 'done',
            result,
            error,
          ]),
        );
      }
    },
  };
}
