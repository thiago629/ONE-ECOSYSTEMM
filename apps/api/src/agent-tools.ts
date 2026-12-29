import { statfs } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import type { Finding, Outcome, Tool, ToolContext } from '@one/agents';
import type { Business } from '@one/business';
import { type Cloud, imagesToPdf } from '@one/cloud';
import type { Core } from '@one/core';
import type { Sql } from '@one/database';
import { classify, datasets, evaluate, type Intelligence, understand } from '@one/intelligence';
import type { Platform } from '@one/platform';
import { contrast, type Model, renderCard, type Workspace } from '@one/workspace';
import { describeApi } from './openapi.ts';
import type { Route } from './server.ts';

interface Services {
  core: Core;
  workspace: Workspace;
  cloud: Cloud;
  business: Business;
  ai: Intelligence;
  platform: Platform;
  routes: () => Route[];
  style: string;
  backupTime?: (() => Promise<number>) | undefined;
  model?: Model | undefined;
  webSearchKey: boolean;
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const megabytes = (bytes: number) => `${Math.round(bytes / 1e6).toLocaleString('es-ES')} MB`;
const day = (date: Date) => date.toISOString().slice(0, 10);
const DAY = 86_400_000;

/** Datos delicados que no deberían estar en una nota. Nunca se devuelve el dato, solo su tipo. */
function sensitive(text: string): string[] {
  const card = [...text.matchAll(/\b(?:\d[ -]?){15,16}\b/g)].some(([number]) => {
    const digits = number.replace(/\D/g, '');
    const sum = [...digits].reverse().reduce((total, digit, i) => {
      const value = Number(digit) * (i % 2 ? 2 : 1);
      return total + (value > 9 ? value - 9 : value);
    }, 0);
    return sum % 10 === 0;
  });
  return [
    card && 'tarjeta',
    /\b[A-Z]{2}\d{2}(?: ?\d{4}){5}\b/.test(text) && 'cuenta bancaria',
    /\b\d{8}-?[A-HJ-NP-TV-Z]\b/.test(text) && 'DNI',
    /\b(contraseña|password)\s*[:=]\s*\S+/i.test(text) && 'contraseña',
  ].filter((kind) => kind !== false);
}

/** Comprobaciones sobre datos reales. Todas pasan por los permisos de quien encendió los agentes. */
export function createAgentTools(services: Services): Tool[] {
  const { core, workspace: w, cloud, business, ai, platform, routes, style, model } = services;
  const read = (
    id: string,
    does: string,
    run: (context: ToolContext) => Promise<Outcome>,
  ): Tool => ({ id, does, risk: 'read', run });
  const query = async <T extends object>(c: ToolContext, sql: string, params: unknown[] = []) =>
    core.access.run(c.actor, c.org, 'workspace.read', (run: Sql) => run<T>(sql, params));
  /** Un hallazgo que agrupa: «3 tareas con retraso», con los nombres en el detalle. */
  const group = (
    names: string[],
    severity: Finding['severity'],
    [one, many]: [string, string],
    href: string,
  ): Finding[] =>
    names.length === 0
      ? []
      : [
          {
            key: one,
            severity,
            title: count(names.length, one, many),
            detail: names.slice(0, 8).join(', '),
            href,
          },
        ];

  return [
    // IA
    read('model.check', 'Comprobar el modelo de lenguaje local', async () => {
      if (!model)
        return {
          summary:
            'No hay ningún modelo de lenguaje conectado. El asistente propio funciona sin él.',
          evidence: ['Configuración revisada: ONE_AI_MODEL está vacío'],
        };
      const start = performance.now();
      const reply = await model('Responde solo: sí').catch(() => null);
      const ms = Math.round(performance.now() - start);
      return {
        summary:
          reply === null ? 'El modelo local no responde.' : `El modelo responde en ${ms} ms.`,
        evidence: [`1 petición de prueba, ${ms} ms`],
        findings:
          reply === null
            ? [{ key: 'down', severity: 'medium', title: 'El modelo local no responde' }]
            : [],
      };
    }),
    read('quota.ai', 'Revisar la cuota de peticiones de IA', async ({ actor, org }) => {
      const features = (await core.billing.overview(actor, org)).flatMap((p) => p.features);
      const found = features.find((f) => f.feature === 'ai.requests');
      const quota = found?.quota ? { used: found.used, quota: found.quota } : null;
      return {
        summary: quota
          ? `${quota.used} de ${quota.quota} peticiones de IA usadas.`
          : 'Este plan no incluye peticiones a un modelo.',
        evidence: [`${features.length} límites del plan leídos`],
        findings:
          quota && quota.used > quota.quota * 0.8
            ? [
                {
                  key: 'quota',
                  severity: 'medium',
                  title: 'Queda menos del 20 % de peticiones de IA',
                  href: 'planes',
                },
              ]
            : [],
      };
    }),
    read('ai.orders', 'Probar órdenes habituales del asistente', async ({ now }) => {
      const cases: [string, string, (s: ReturnType<typeof understand>['slots']) => boolean][] = [
        ['crea una tarea para pedir ruedas mañana', 'tarea_crear', (s) => Boolean(s.day)],
        ['tengo que revisar el motor mañana', 'tarea_crear', (s) => Boolean(s.day)],
        ['apunta un gasto de 45 euros en gasolina', 'gasto', (s) => s.cents === 4500],
      ];
      const wrong = cases.filter(([text, intent, check]) => {
        const guess = classify(text).intent;
        return guess !== intent || !check(understand(text, now).slots);
      });
      return {
        summary: `${cases.length - wrong.length} de ${cases.length} órdenes entendidas bien.`,
        evidence: cases.map((c) => `${wrong.includes(c) ? 'MAL' : 'Bien'}: ${c[0]}`),
        findings: group(
          wrong.map(([text]) => text),
          'medium',
          ['orden mal entendida', 'órdenes mal entendidas'],
          'asistente',
        ),
      };
    }),
    read('ai.memories', 'Buscar recuerdos repetidos', async ({ actor, org }) => {
      const memories = await ai.memories(actor, org);
      const unique = new Set(memories.map((m) => m.text.trim().toLowerCase()));
      const repeated = memories.length - unique.size;
      return {
        summary: `${count(memories.length, 'recuerdo', 'recuerdos')}, ${repeated} repetidos.`,
        evidence: [`${memories.length} recuerdos comparados`],
        findings: repeated
          ? [
              {
                key: 'repeated',
                severity: 'info',
                title: count(repeated, 'recuerdo repetido', 'recuerdos repetidos'),
                href: 'memoria',
              },
            ]
          : [],
      };
    }),
    read('ai.evaluate', 'Medir el acierto del asistente', async () => {
      const { total, accuracy, misses } = evaluate(datasets().unseen);
      const percent = Math.round(accuracy * 1000) / 10;
      return {
        summary: `Acierta el ${percent.toLocaleString('es-ES')} % de ${total} frases que no ha visto.`,
        evidence: [`${total} frases de evaluación`, ...misses.slice(0, 8)],
        findings:
          accuracy < 0.85
            ? [{ key: 'low', severity: 'high', title: 'El asistente baja del 85 % de acierto' }]
            : [],
      };
    }),
    read('ai.dataset', 'Revisar los datos de entrenamiento', async () => {
      const { training, unseen } = datasets();
      const known = new Set(Object.values(training).flat());
      const leaked = Object.values(unseen)
        .flat()
        .filter((phrase) => known.has(phrase));
      const poor = Object.entries(training).filter(([, list]) => list.length < 8);
      return {
        summary: `${known.size} frases en ${Object.keys(training).length} órdenes. ${poor.length} con pocos ejemplos y ${leaked.length} repetidas en la evaluación.`,
        evidence: [`${known.size} frases de entrenamiento leídas`],
        findings: [
          ...group(
            poor.map(([name]) => name),
            'info',
            ['orden con pocos ejemplos', 'órdenes con pocos ejemplos'],
            'asistente',
          ),
          ...group(leaked, 'high', ['frase filtrada', 'frases filtradas'], 'asistente'),
        ],
      };
    }),
    read('notes.retrieval', 'Comprobar que las notas se encuentran', async (c) => {
      const notes = await query<{ id: string; title: string }>(
        c,
        "SELECT id, title FROM workspace.notes WHERE title <> '' ORDER BY random() LIMIT 5",
      );
      const lost: string[] = [];
      for (const note of notes) {
        const found = await w.notes.search(c.actor, c.org, note.title, 10);
        if (!found.some((f) => f.id === note.id)) lost.push(note.title);
      }
      return {
        summary: `${notes.length - lost.length} de ${notes.length} notas encontradas por su título.`,
        evidence: [`${notes.length} búsquedas hechas`],
        findings: group(
          lost,
          'info',
          ['nota que no aparece al buscarla', 'notas que no aparecen al buscarlas'],
          'notas',
        ),
      };
    }),

    // Nube
    read('system.capacity', 'Medir memoria y disco', async () => {
      const disk = await statfs('.');
      const free = disk.bavail * disk.bsize;
      const memory = freemem() / totalmem();
      return {
        summary: `Memoria libre: ${Math.round(memory * 100)} %. Disco libre: ${megabytes(free)}.`,
        evidence: [`El programa usa ${megabytes(process.memoryUsage().rss)} de memoria`],
        findings: [
          ...(memory < 0.05
            ? [
                {
                  key: 'memory',
                  severity: 'medium' as const,
                  title: 'Queda menos del 5 % de memoria',
                },
              ]
            : []),
          ...(free < 2e9
            ? [{ key: 'disk', severity: 'high' as const, title: 'Quedan menos de 2 GB de disco' }]
            : []),
        ],
      };
    }),
    read('storage.review', 'Revisar el espacio de archivos', async ({ actor, org }) => {
      const { used, quota: limit } = await cloud.files.usage(actor, org);
      const quota = limit ?? Number.POSITIVE_INFINITY;
      return {
        summary: `${megabytes(used)} usados${limit ? ` de ${megabytes(limit)}` : ', sin límite'}.`,
        evidence: ['Espacio medido en la base de datos'],
        findings:
          used > quota * 0.8
            ? [
                {
                  key: 'full',
                  severity: 'high',
                  title: 'Los archivos ocupan más del 80 % del espacio',
                  href: 'archivos',
                },
              ]
            : [],
      };
    }),
    read('db.review', 'Revisar la base de datos', async () =>
      core.db.system(async (sql) => {
        const [row] = await sql<{ size: number; tables: number; migrations: number }>(
          `SELECT pg_database_size(current_database())::float8 AS size,
             (SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema'))::int AS tables,
             (SELECT count(*) FROM public.migrations)::int AS migrations`,
        );
        return {
          summary: `La base ocupa ${megabytes(row?.size ?? 0)}, con ${row?.tables} tablas.`,
          evidence: [`${row?.migrations} cambios de estructura aplicados`],
        };
      }),
    ),
    read('backup.review', 'Comprobar la última copia de seguridad', async ({ now }) => {
      const last = (await services.backupTime?.()) ?? 0;
      const hours = Math.round((now.getTime() - last) / 3_600_000);
      return {
        summary: last ? `Última copia: hace ${Math.max(0, hours)} horas.` : 'No hay ninguna copia.',
        evidence: ['Carpeta de copias revisada. No se ha probado a restaurarla'],
        findings:
          !last || hours > 48
            ? [
                {
                  key: 'old',
                  severity: 'high',
                  title: 'No hay una copia de seguridad de los últimos dos días',
                },
              ]
            : [],
      };
    }),
    read('events.review', 'Vigilar la cola de eventos', async () => {
      const { pending, dead } = await core.events.status();
      return {
        summary: `${pending} eventos pendientes y ${dead} fallidos.`,
        evidence: ['Cola de eventos leída'],
        findings: dead
          ? [
              {
                key: 'dead',
                severity: 'medium',
                title: count(dead, 'evento interno ha fallado', 'eventos internos han fallado'),
              },
            ]
          : [],
      };
    }),
    read('perf.review', 'Medir los tiempos de respuesta', async ({ actor, org }) => {
      const probes: [string, () => Promise<unknown>][] = [
        ['Tareas', () => w.tasks.list(actor, org)],
        ['Notas', () => w.notes.search(actor, org, 'taller', 10)],
        ['Archivos', () => cloud.files.list(actor, org)],
        ['Clientes', () => business.contacts.list(actor, org)],
      ];
      const times: [string, number][] = [];
      for (const [name, run] of probes) {
        const start = performance.now();
        await run();
        times.push([name, Math.round(performance.now() - start)]);
      }
      return {
        summary: `El módulo más lento tarda ${Math.max(...times.map(([, ms]) => ms))} ms.`,
        evidence: times.map(([name, ms]) => `${name}: ${ms} ms`),
        findings: group(
          times.filter(([, ms]) => ms > 1000).map(([name]) => name),
          'medium',
          ['módulo tarda más de un segundo', 'módulos tardan más de un segundo'],
          'oficina',
        ),
      };
    }),
    read('trash.review', 'Ver qué hay en la papelera', async ({ actor, org }) => {
      const trash = await cloud.files.listTrash(actor, org);
      return {
        summary: `${count(trash.length, 'elemento', 'elementos')} en la papelera.`,
        evidence: ['Papelera leída'],
        findings:
          trash.length >= 20
            ? [
                {
                  key: 'trash',
                  severity: 'info',
                  title: 'La papelera tiene muchos elementos',
                  href: 'papelera',
                },
              ]
            : [],
      };
    }),

    // Seguridad
    read('audit.review', 'Resumir la actividad registrada', async ({ actor, org, now }) => {
      const recent = (await core.audit.list(actor, org)).filter(
        (e) => now.getTime() - e.occurredAt.getTime() < DAY,
      );
      const people = new Set(recent.map((e) => e.actorId)).size;
      return {
        summary: `${count(recent.length, 'acción registrada', 'acciones registradas')} en 24 horas, de ${count(people, 'persona', 'personas')}.`,
        evidence: ['Últimos 100 registros leídos'],
      };
    }),
    read('audit.anomalies', 'Buscar picos de actividad', async (c) => {
      const peaks = await core.access.run(c.actor, c.org, 'audit.read', (sql) =>
        sql<{ action: string; n: number }>(
          `SELECT action, count(*)::int AS n FROM core.audit_events WHERE occurred_at > $1 AND action NOT LIKE 'agents.%'
           GROUP BY action, actor_id, date_trunc('hour', occurred_at) HAVING count(*) >= 50 ORDER BY 2 DESC LIMIT 5`,
          [new Date(c.now.getTime() - DAY)],
        ),
      );
      return {
        summary: peaks.length
          ? `${count(peaks.length, 'pico', 'picos')} de actividad.`
          : 'Sin picos de actividad en 24 horas.',
        evidence: ['Registro de 24 horas agrupado por persona y hora'],
        findings: peaks.map((p) => ({
          key: `${p.action}-${day(c.now)}`,
          severity: 'medium',
          title: `Alguien ha repetido «${p.action}» ${p.n} veces en una hora`,
          href: 'ajustes',
        })),
      };
    }),
    read('isolation.review', 'Comprobar el aislamiento entre empresas', async () => {
      const tables = await core.db.system((sql) =>
        sql<{ name: string; safe: boolean }>(
          `SELECT n.nspname || '.' || c.relname AS name, c.relrowsecurity AS safe FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE c.relkind = 'r' AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'organization_id')
           ORDER BY 1`,
        ),
      );
      const open = tables.filter((t) => !t.safe).map((t) => t.name);
      return {
        summary: `${tables.length - open.length} de ${tables.length} tablas con datos de empresa están aisladas.`,
        evidence: [`${tables.length} tablas revisadas`],
        findings: group(open, 'high', ['tabla sin aislar', 'tablas sin aislar'], 'seguridad'),
      };
    }),
    read('members.review', 'Revisar puestos e invitaciones', async ({ actor, org, now }) => {
      const { members, invitations } = await core.orgs.members(actor, org);
      const admins = members.filter((m) => m.role === 'admin' || m.role === 'owner');
      const old = invitations.filter((i) => i.expiresAt < now);
      return {
        summary: `${count(members.length, 'persona', 'personas')}, ${admins.length} con todos los permisos. ${invitations.length} invitaciones sin aceptar.`,
        evidence: [`${members.length} puestos revisados`],
        findings: [
          ...(admins.length > 3
            ? [
                {
                  key: 'admins',
                  severity: 'medium' as const,
                  title: `${admins.length} personas tienen permisos de administración`,
                  href: 'equipo',
                },
              ]
            : []),
          ...(old.length
            ? [
                {
                  key: 'old',
                  severity: 'info' as const,
                  title: count(old.length, 'invitación caducada', 'invitaciones caducadas'),
                  href: 'equipo',
                },
              ]
            : []),
        ],
      };
    }),
    read('privacy.review', 'Buscar datos personales en notas', async (c) => {
      const notes = await query<{ title: string; body: string }>(
        c,
        'SELECT title, body FROM workspace.notes ORDER BY seq DESC LIMIT 500',
      );
      const kinds = notes
        .map((n) => sensitive(`${n.title}\n${n.body}`))
        .filter((found) => found.length > 0);
      return {
        summary: `${notes.length} notas revisadas, ${kinds.length} con datos delicados.`,
        evidence: [`${notes.length} notas leídas dentro del servidor`],
        findings: kinds.length
          ? [
              {
                key: 'personal',
                severity: 'high',
                title: count(
                  kinds.length,
                  'nota contiene datos personales delicados',
                  'notas contienen datos personales delicados',
                ),
                detail: `Tipo: ${[...new Set(kinds.flat())].join(', ')}. Guárdalos en la bóveda.`,
                href: 'notas',
              },
            ]
          : [],
      };
    }),
    read('access.review', 'Intentar entrar sin permiso', async ({ actor, org }) => {
      const refused = (work: Promise<unknown>) =>
        work.then(
          (value) => value === null,
          () => true,
        );
      const tests: [string, boolean][] = [
        ['Una sesión inventada', await refused(core.accounts.authenticate('inventada'))],
        ['Una clave de API inventada', await refused(w.developers.authenticate('inventada'))],
        ['Una empresa ajena', await refused(w.tasks.list(actor, crypto.randomUUID()))],
        [
          'Una persona que no es del equipo',
          await refused(w.tasks.list({ ...actor, userId: crypto.randomUUID() }, org)),
        ],
      ];
      const open = tests.filter(([, ok]) => !ok).map(([name]) => name);
      return {
        summary: `${tests.length - open.length} de ${tests.length} intentos rechazados.`,
        evidence: tests.map(([name, ok]) => `${ok ? 'Rechazado' : 'HA ENTRADO'}: ${name}`),
        findings: group(open, 'high', ['puerta abierta', 'puertas abiertas'], 'seguridad'),
      };
    }),

    // Productividad
    read('usage.review', 'Ver qué módulos se usan', async (c) => {
      const tables = {
        Tareas: 'workspace.tasks',
        Notas: 'workspace.notes',
        Agenda: 'workspace.appointments',
        Cursos: 'workspace.courses',
        Mensajes: 'workspace.messages',
        Archivos: 'cloud.nodes',
        Clientes: 'business.contacts',
        Ventas: 'business.deals',
      };
      const rows = await query<{ name: string; n: number }>(
        c,
        Object.entries(tables)
          .map(([name, table]) => `SELECT '${name}' AS name, count(*)::int AS n FROM ${table}`)
          .join(' UNION ALL '),
      );
      const used = rows.filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
      return {
        summary: `${used.length} de ${rows.length} módulos tienen datos.`,
        evidence: rows.map((r) => `${r.name}: ${r.n}`),
      };
    }),
    read('tasks.review', 'Buscar tareas con retraso o sin fecha', async ({ actor, org, now }) => {
      const open = (await w.tasks.list(actor, org)).filter((t) => t.status !== 'done');
      const late = open.filter((t) => t.dueOn && t.dueOn < day(now));
      const undated = open.filter((t) => !t.dueOn);
      return {
        summary: `${open.length} tareas abiertas: ${late.length} con retraso y ${undated.length} sin fecha.`,
        evidence: [`${open.length} tareas leídas`],
        findings: group(
          late.map((t) => t.title),
          'high',
          ['tarea con retraso', 'tareas con retraso'],
          'tareas',
        ),
      };
    }),
    read('calendar.review', 'Buscar citas que se pisan en la agenda', async (c) => {
      const list = (
        await w.calendar.list(
          c.actor,
          c.org,
          c.now.toISOString(),
          new Date(c.now.getTime() + 14 * DAY).toISOString(),
        )
      ).toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      const clashes = list.flatMap((a, i) =>
        list
          .slice(i + 1)
          .filter((b) => b.startsAt < a.endsAt)
          .map((b) => `${a.title} y ${b.title}`),
      );
      return {
        summary: `${count(list.length, 'cita', 'citas')} en 14 días, ${clashes.length} que se pisan.`,
        evidence: [`${list.length} citas comparadas`],
        findings: group(
          clashes,
          'high',
          ['par de citas que se pisan', 'pares de citas que se pisan'],
          'agenda',
        ),
      };
    }),
    read('notes.review', 'Buscar notas vacías o repetidas', async (c) => {
      const [row] = await query<{ total: number; empty: number; twins: number }>(
        c,
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE length(trim(body)) < 3)::int AS empty,
           (count(*) - count(DISTINCT lower(trim(title))))::int AS twins FROM workspace.notes`,
      );
      const { total = 0, empty = 0, twins = 0 } = row ?? {};
      return {
        summary: `${total} notas: ${empty} vacías y ${twins} con el título repetido.`,
        evidence: [`${total} notas revisadas`],
        findings:
          empty + twins > 0
            ? [
                {
                  key: 'tidy',
                  severity: 'info',
                  title: `Notas por ordenar: ${empty} vacías y ${twins} repetidas`,
                  href: 'notas',
                },
              ]
            : [],
      };
    }),
    read('projects.review', 'Buscar proyectos vacíos o terminados', async ({ actor, org }) => {
      const open = (await w.projects.list(actor, org)).filter((p) => !p.closed);
      return {
        summary: `${open.length} proyectos abiertos.`,
        evidence: [`${open.length} proyectos revisados`],
        findings: [
          ...group(
            open.filter((p) => p.total === 0).map((p) => p.name),
            'info',
            ['proyecto sin tareas', 'proyectos sin tareas'],
            'proyectos',
          ),
          ...group(
            open.filter((p) => p.total > 0 && p.done === p.total).map((p) => p.name),
            'info',
            ['proyecto listo para cerrar', 'proyectos listos para cerrar'],
            'proyectos',
          ),
        ],
      };
    }),
    read('day.brief', 'Preparar lo que toca hoy', async ({ actor, org, now }) => {
      const today = day(now);
      const tasks = (await w.tasks.list(actor, org)).filter(
        (t) => t.status !== 'done' && t.dueOn && t.dueOn <= today,
      );
      const dates = await w.calendar.list(
        actor,
        org,
        `${today}T00:00:00.000Z`,
        `${today}T23:59:59.999Z`,
      );
      return {
        summary: `Hoy: ${count(tasks.length, 'tarea', 'tareas')} y ${count(dates.length, 'cita', 'citas')}.`,
        evidence: [
          `Tareas y agenda del ${today}`,
          ...tasks.slice(0, 10).map((t) => `Tarea: ${t.title}`),
          ...dates.slice(0, 10).map((a) => `Cita: ${a.title}`),
        ],
      };
    }),
    read('tasks.repeated', 'Buscar tareas que se repiten', async (c) => {
      const rows = await query<{ title: string; n: number }>(
        c,
        'SELECT min(title) AS title, count(*)::int AS n FROM workspace.tasks GROUP BY lower(trim(title)) HAVING count(*) >= 3 ORDER BY 2 DESC LIMIT 10',
      );
      return {
        summary: `${count(rows.length, 'tarea se repite', 'tareas se repiten')} tres veces o más.`,
        evidence: ['Títulos de tareas comparados'],
        findings: rows.map((r) => ({
          key: r.title.toLowerCase(),
          severity: 'info',
          title: `«${r.title}» se ha creado ${r.n} veces: se podría automatizar`,
          href: 'tareas',
        })),
      };
    }),
    read('portal.contrast', 'Medir el contraste de la aplicación', async () => {
      const themes = [...style.matchAll(/:root(?:\[data-theme="light"\])?\s*\{([^}]*)\}/g)].map(
        ([, body = '']) =>
          Object.fromEntries(
            [...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})/gi)].map(([, name, value]) => [
              name,
              value,
            ]),
          ),
      );
      const full = (hex: string) =>
        hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
      const measured = themes.flatMap((theme, i) =>
        (
          [
            ['ink', 'ground'],
            ['muted', 'ground'],
            ['brand-ink', 'brand'],
          ] as const
        ).flatMap(([text, back]) => {
          const [a, b] = [theme[text], theme[back] ?? themes[0]?.[back]];
          if (!a || !b) return [];
          return {
            name: `${i ? 'Claro' : 'Oscuro'}: ${text} sobre ${back}`,
            value: contrast(full(a), full(b)),
          };
        }),
      );
      return {
        summary: `${measured.length} parejas de color medidas; la más justa, ${Math.min(...measured.map((m) => m.value))}.`,
        evidence: measured.map((m) => `${m.name}: ${m.value}`),
        findings: group(
          measured.filter((m) => m.value < 4.5).map((m) => `${m.name} (${m.value})`),
          'medium',
          ['pareja de color con poco contraste', 'parejas de color con poco contraste'],
          'oficina',
        ),
      };
    }),
    read('business.review', 'Revisar clientes, ventas y gastos', async ({ actor, org, now }) => {
      const contacts = await business.contacts.list(actor, org);
      const deals = await business.deals.list(actor, org);
      const { categories } = await business.finance.summary(actor, org, day(now).slice(0, 7));
      return {
        summary: `${contacts.length} contactos y ${deals.length} ventas revisadas.`,
        evidence: [
          `${contacts.length} contactos, ${deals.length} ventas, ${categories.length} categorías`,
        ],
        findings: [
          ...group(
            contacts.filter((c) => !c.email && !c.phone).map((c) => c.name),
            'info',
            ['contacto sin correo ni teléfono', 'contactos sin correo ni teléfono'],
            'clientes',
          ),
          ...group(
            categories.filter((c) => c.limit && c.cents > c.limit).map((c) => c.category),
            'high',
            ['categoría pasa de su tope de gasto', 'categorías pasan de su tope de gasto'],
            'finanzas',
          ),
        ],
      };
    }),

    // Educación
    read('courses.review', 'Buscar cursos sin lecciones', async ({ actor, org }) => {
      const courses = await w.courses.list(actor, org);
      return {
        summary: `${count(courses.length, 'curso revisado', 'cursos revisados')}.`,
        evidence: [`${courses.length} cursos leídos`],
        findings: group(
          courses.filter((c) => c.lessons === 0).map((c) => c.title),
          'info',
          ['curso sin lecciones', 'cursos sin lecciones'],
          'cursos',
        ),
      };
    }),
    read('lessons.review', 'Medir la extensión de las lecciones', async (c) => {
      const rows = await query<{ title: string; size: number }>(
        c,
        'SELECT title, length(body)::int AS size FROM workspace.lessons ORDER BY seq LIMIT 1000',
      );
      return {
        summary: `${count(rows.length, 'lección medida', 'lecciones medidas')}.`,
        evidence: [`${rows.length} lecciones medidas`],
        findings: [
          ...group(
            rows.filter((r) => r.size < 80).map((r) => r.title),
            'info',
            ['lección demasiado corta', 'lecciones demasiado cortas'],
            'cursos',
          ),
          ...group(
            rows.filter((r) => r.size > 8000).map((r) => r.title),
            'info',
            ['lección demasiado larga', 'lecciones demasiado largas'],
            'cursos',
          ),
        ],
      };
    }),
    read('courses.progress', 'Ver cursos empezados sin terminar', async ({ actor, org }) => {
      const courses = await w.courses.list(actor, org);
      const half = courses.filter((c) => c.passed > 0 && c.passed < c.lessons);
      return {
        summary: `${half.length} cursos empezados y sin terminar.`,
        evidence: [`Avance de ${courses.length} cursos. Solo el de quien encendió los agentes`],
        findings: group(
          half.map((c) => c.title),
          'info',
          ['curso a medias', 'cursos a medias'],
          'cursos',
        ),
      };
    }),
    read('questions.review', 'Revisar las preguntas de las lecciones', async (c) => {
      const rows = await query<{ title: string; options: string[] }>(
        c,
        'SELECT title, options FROM workspace.lessons ORDER BY seq LIMIT 1000',
      );
      const bad = rows.filter((r) => {
        const options = r.options.map((o) => String(o).trim().toLowerCase());
        return options.length < 3 || new Set(options).size < options.length;
      });
      return {
        summary: `${rows.length} preguntas revisadas, ${bad.length} mejorables.`,
        evidence: [`${rows.length} preguntas leídas`],
        findings: group(
          bad.map((r) => r.title),
          'info',
          [
            'pregunta con opciones escasas o repetidas',
            'preguntas con opciones escasas o repetidas',
          ],
          'cursos',
        ),
      };
    }),
    read('cards.quality', 'Medir el acierto en las tarjetas', async ({ actor, org }) => {
      const { answers, correct } = await w.learning.progress(actor, org);
      const percent = answers ? Math.round((correct / answers) * 100) : 0;
      return {
        summary: answers
          ? `${percent} % de acierto en ${answers} respuestas.`
          : 'Aún no hay respuestas.',
        evidence: [`${answers} respuestas contadas`],
        findings:
          answers >= 20 && percent < 60
            ? [
                {
                  key: 'low',
                  severity: 'info',
                  title: 'Las tarjetas se fallan mucho: conviene simplificarlas',
                  href: 'estudio',
                },
              ]
            : [],
      };
    }),
    read('cards.due', 'Contar tarjetas por repasar', async ({ actor, org }) => {
      const due = await w.learning.due(actor, org);
      return {
        summary: `${count(due.length, 'tarjeta toca', 'tarjetas tocan')} hoy.`,
        evidence: ['Calendario de repaso leído'],
        findings: due.length
          ? [
              {
                key: 'due',
                severity: 'info',
                title: `Tarjetas por repasar: ${due.length}`,
                href: 'estudio',
              },
            ]
          : [],
      };
    }),

    // Creatividad
    read('images.review', 'Buscar imágenes demasiado pesadas', async (c) => {
      const rows = await query<{ name: string; size: number }>(
        c,
        `SELECT n.name, v.size::float8 AS size FROM cloud.nodes n JOIN cloud.versions v ON v.node_id = n.id AND v.version = n.version
         WHERE NOT n.vault AND n.trashed_at IS NULL AND v.type LIKE 'image/%' LIMIT 1000`,
      );
      return {
        summary: `${count(rows.length, 'imagen revisada', 'imágenes revisadas')}.`,
        evidence: [`${rows.length} imágenes medidas`],
        findings: group(
          rows.filter((r) => r.size > 5e6).map((r) => r.name),
          'info',
          ['imagen de más de 5 MB', 'imágenes de más de 5 MB'],
          'archivos',
        ),
      };
    }),
    read('design.review', 'Comprobar que las piezas se leen', async () => {
      const draw = (background: string, color: string) => {
        try {
          return renderCard({ title: 'Prueba', background, color }).startsWith('<svg');
        } catch {
          return false;
        }
      };
      const tests: [string, boolean][] = [
        ['Dibuja una pieza legible', draw('#0b0d14', '#eceefa')],
        ['Dibuja una pieza clara', draw('#ffffff', '#171a2b')],
        ['Rechaza colores que se confunden', !draw('#777777', '#808080')],
      ];
      const broken = tests.filter(([, ok]) => !ok).map(([name]) => name);
      return {
        summary: `${tests.length - broken.length} de ${tests.length} pruebas de piezas correctas.`,
        evidence: tests.map(([name, ok]) => `${ok ? 'Bien' : 'MAL'}: ${name}`),
        findings: group(broken, 'high', ['fallo en las piezas', 'fallos en las piezas'], 'diseno'),
      };
    }),
    read('export.review', 'Probar la creación de PDF', async () => {
      // JPG mínimo de 1 × 1: basta para comprobar la estructura del documento.
      const jpeg = Buffer.from(
        '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==',
        'base64',
      );
      const pdf = imagesToPdf([jpeg, jpeg]).toString('latin1');
      const good = pdf.startsWith('%PDF-') && pdf.includes('/Count 2') && /%%EOF\s*$/.test(pdf);
      return {
        summary: good ? 'El PDF de prueba se genera bien.' : 'El PDF de prueba está mal formado.',
        evidence: [`PDF de 2 páginas generado: ${pdf.length} bytes`],
        findings: good
          ? []
          : [
              {
                key: 'pdf',
                severity: 'high',
                title: 'Los PDF no se generan bien',
                href: 'archivos',
              },
            ],
      };
    }),

    // Comunicación
    read('channels.review', 'Buscar canales sin uso', async (c) => {
      const rows = await query<{ name: string; last: Date | null }>(
        c,
        'SELECT c.name, max(m.created_at) AS last FROM workspace.channels c LEFT JOIN workspace.messages m ON m.channel_id = c.id GROUP BY c.id, c.name',
      );
      const limit = c.now.getTime() - 30 * DAY;
      return {
        summary: `${count(rows.length, 'canal revisado', 'canales revisados')}, sin leer sus mensajes.`,
        evidence: ['Solo se mira la fecha del último mensaje'],
        findings: group(
          rows.filter((r) => !r.last || r.last.getTime() < limit).map((r) => r.name),
          'info',
          ['canal sin mensajes en 30 días', 'canales sin mensajes en 30 días'],
          'mensajes',
        ),
      };
    }),
    read('reports.review', 'Contar denuncias por decidir', async ({ actor, org }) => {
      const reports = await w.chat.reports(actor, org);
      return {
        summary: `${count(reports.length, 'denuncia espera', 'denuncias esperan')} decisión.`,
        evidence: ['Denuncias contadas, sin copiar su contenido'],
        findings: reports.length
          ? [
              {
                key: 'pending',
                severity: 'high',
                title: count(reports.length, 'denuncia sin decidir', 'denuncias sin decidir'),
                href: 'mensajes',
              },
            ]
          : [],
      };
    }),
    read('notices.review', 'Ver avisos sin leer', async ({ actor }) => {
      const list = await core.notifications.list(actor);
      const unread = list.filter((n) => !n.readAt).length;
      return {
        summary: `${unread} avisos sin leer de los últimos ${list.length}.`,
        evidence: [`${list.length} avisos contados`],
        findings:
          unread >= 20
            ? [
                {
                  key: 'unread',
                  severity: 'info',
                  title: 'Se acumulan avisos sin leer',
                  href: 'avisos',
                },
              ]
            : [],
      };
    }),
    read('search.review', 'Comprobar la búsqueda de archivos', async ({ actor, org }) => {
      const files = (await cloud.files.list(actor, org)).filter((f) => !f.folder).slice(0, 5);
      const lost: string[] = [];
      for (const file of files) {
        const found = await cloud.files.search(actor, org, file.name);
        if (!found.some((f) => f.id === file.id)) lost.push(file.name);
      }
      return {
        summary: `${files.length - lost.length} de ${files.length} archivos encontrados por su nombre.`,
        evidence: [`${files.length} búsquedas hechas fuera de la bóveda`],
        findings: group(
          lost,
          'medium',
          ['archivo que no aparece al buscarlo', 'archivos que no aparecen al buscarlos'],
          'archivos',
        ),
      };
    }),
    read('shares.review', 'Vigilar los enlaces públicos', async ({ actor, org, now }) => {
      const shares = await cloud.files.shares(actor, org);
      const long = shares.filter((s) => s.expiresAt.getTime() - now.getTime() > 7 * DAY);
      return {
        summary: `${count(shares.length, 'enlace público abierto', 'enlaces públicos abiertos')}.`,
        evidence: [`${shares.length} enlaces revisados`],
        findings: group(
          long.map((s) => s.name),
          'medium',
          ['enlace público abierto más de 7 días', 'enlaces públicos abiertos más de 7 días'],
          'seguridad',
        ),
      };
    }),

    // Desarrolladores
    read('api.contract', 'Revisar el contrato de la API', async () => {
      const list = routes();
      const repeated = list.length - new Set(list.map((r) => r.path)).size;
      const unversioned = list.filter((r) => !/^[A-Z]+ \/v\d+\//.test(r.path)).map((r) => r.path);
      const open = list.filter((r) => r.open);
      const unsafe = open.filter((r) => !/ \/v1\/(auth|public|shares?)\b/.test(r.path));
      const writable = list.filter((r) => r.key && !r.path.startsWith('GET ')).map((r) => r.path);
      return {
        summary: `${list.length} rutas: ${open.length} abiertas y ${repeated} repetidas.`,
        evidence: [`${list.length} rutas leídas`, ...open.map((r) => `Abierta: ${r.path}`)],
        findings: [
          ...group(unversioned, 'medium', ['ruta sin versión', 'rutas sin versión'], 'oficina'),
          ...group(
            unsafe.map((r) => r.path),
            'medium',
            ['ruta abierta fuera de lo previsto', 'rutas abiertas fuera de lo previsto'],
            'oficina',
          ),
          ...group(
            writable,
            'high',
            ['ruta de escritura abierta a claves', 'rutas de escritura abiertas a claves'],
            'oficina',
          ),
        ],
      };
    }),
    read('services.review', 'Ver conexiones externas', async () => {
      const list: [string, boolean][] = [
        ['Modelo de lenguaje local', Boolean(model)],
        ['Buscador de pago (Brave)', services.webSearchKey],
        ['Envío de correos', false],
        ['Cobros', false],
      ];
      return {
        summary: `${list.filter(([, on]) => on).length} de ${list.length} servicios conectados.`,
        evidence: list.map(([name, on]) => `${on ? 'Conectado' : 'Sin conectar'}: ${name}`),
      };
    }),
    read('keys.review', 'Revisar las claves de la API', async ({ actor, org }) => {
      const keys = await w.developers.listKeys(actor, org);
      return {
        summary: `${count(keys.length, 'clave activa', 'claves activas')}. Solo pueden leer.`,
        evidence: [`${keys.length} claves revisadas, sin ver su valor`],
        findings:
          keys.length > 5
            ? [
                {
                  key: 'many',
                  severity: 'medium',
                  title: 'Hay muchas claves activas: retira las que no uses',
                  href: 'ajustes',
                },
              ]
            : [],
      };
    }),
    read('modules.review', 'Ver módulos encendidos', async ({ actor }) => {
      const chosen = await core.preferences.modules(actor);
      return {
        summary: chosen ? `${chosen.length} módulos encendidos.` : 'Todos los módulos encendidos.',
        evidence: ['Preferencias de quien encendió los agentes'],
      };
    }),
    read('support.review', 'Revisar tus consultas a soporte', async ({ actor, org }) => {
      const all = await platform.support.list(actor, org);
      const waiting = all.filter((t) => t.status === 'answered').map((t) => String(t.subject));
      return {
        summary: `${count(all.length, 'consulta', 'consultas')} de quien encendió los agentes.`,
        evidence: [`${all.length} consultas revisadas`],
        findings: group(
          waiting,
          'info',
          ['consulta con respuesta sin cerrar', 'consultas con respuesta sin cerrar'],
          'soporte',
        ),
      };
    }),
    read('slides.review', 'Revisar presentaciones guardadas', async ({ actor, org }) => {
      const all = (await platform.assets.list(actor, org)).filter((a) => a.kind === 'presentation');
      const crowded: string[] = [];
      for (const { id, title } of all.slice(0, 50)) {
        const slides = (await platform.assets.get(actor, org, id)).body.split(/^---\s*$/m);
        if (slides.some((slide) => slide.trim().split('\n').length > 7)) crowded.push(title);
      }
      return {
        summary: `${count(all.length, 'presentación guardada', 'presentaciones guardadas')}.`,
        evidence: [`${Math.min(all.length, 50)} presentaciones leídas`],
        findings: group(
          crowded,
          'info',
          ['presentación con demasiado texto', 'presentaciones con demasiado texto'],
          'recursos',
        ),
      };
    }),
    read('portal.review', 'Comprobar que toda la API pública está explicada', async () => {
      const { paths } = describeApi(routes(), '') as {
        paths: Record<string, { get: { summary: string } }>;
      };
      const silent = Object.keys(paths).filter((path) => !paths[path]?.get.summary);
      return {
        summary: `${count(Object.keys(paths).length, 'ruta pública', 'rutas públicas')} documentadas.`,
        evidence: ['Documento OpenAPI hecho con las rutas reales'],
        findings: group(
          silent,
          'medium',
          ['ruta sin explicar', 'rutas sin explicar'],
          'desarrollo',
        ),
      };
    }),
    read('webhooks.review', 'Vigilar la entrega de webhooks', async ({ actor, org }) => {
      const hooks = await platform.webhooks.list(actor, org);
      const failing = hooks
        .filter((w) => !w.enabled || w.failed > 0)
        .map((w) => new URL(w.url).host);
      return {
        summary: `${count(hooks.length, 'webhook', 'webhooks')}, ${failing.length} con fallos.`,
        evidence: [`${hooks.length} destinos revisados, sin ver sus claves`],
        findings: group(
          failing,
          'high',
          ['webhook que no se entrega', 'webhooks que no se entregan'],
          'desarrollo',
        ),
      };
    }),
    read('api.health', 'Comprobar que el servidor responde', async () => {
      const start = performance.now();
      await core.db.system((sql) => sql('SELECT 1'));
      const ms = Math.round(performance.now() - start);
      return {
        summary: `Servidor listo: la base responde en ${ms} ms.`,
        evidence: [`En marcha desde hace ${Math.round(process.uptime() / 60)} minutos`],
      };
    }),
    {
      id: 'workspace.task',
      does: 'Crear una tarea en el tablero, con tu permiso',
      risk: 'write',
      run: async ({ actor, org, on }) => {
        await w.tasks.create(actor, org, { title: on });
        return { summary: `Tarea creada: ${on}`, evidence: ['1 tarea en el tablero'] };
      },
    },
  ];
}
