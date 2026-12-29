import {
  type Actor,
  audit,
  type Core,
  CoreError,
  type EventHandler,
  forbidden,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Sql } from '@one/database';
import { oneOf, room, whole } from './shared.ts';

const TARGETS = {
  task: ['workspace.tasks', 'workspace.read', 'workspace.write'],
  note: ['workspace.notes', 'workspace.read', 'workspace.write'],
  project: ['workspace.projects', 'workspace.read', 'workspace.write'],
  deal: ['business.deals', 'business.read', 'business.write'],
  record: ['cloud.records', 'cloud.read', 'cloud.write'],
} as const;
type Kind = keyof typeof TARGETS;
const kinds = Object.keys(TARGETS) as Kind[];
const names = (sql: Sql) =>
  sql<{ id: string; name: string }>(
    'SELECT user_id AS id, name FROM core.member_names() ORDER BY name',
  );

export function createComments({ access, events, now }: Core) {
  const exists = async (sql: Sql, org: string, kind: Kind, target: string) => {
    const rows = await sql(
      `SELECT 1 FROM ${TARGETS[kind][0]} WHERE id = $1 AND organization_id = $2`,
      [uuid(target), org],
    );
    if (rows.length === 0) throw notFound();
  };
  return {
    async add(
      actor: Actor,
      org: string,
      input: { kind?: unknown; target?: unknown; body?: unknown },
    ) {
      const kind = oneOf(input.kind, kinds, 'Dónde');
      const body = text(input.body, 'Comentario', 2000);
      const target = uuid(input.target);
      return access.run(actor, org, TARGETS[kind][2], async (sql) => {
        await exists(sql, org, kind, target);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.comments(organization_id, kind, target, author_id, body, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
          [org, kind, target, actor.userId, body, now()],
        );
        const called = new Set(
          [...body.matchAll(/@([\p{L}\p{N}_-]+)/gu)].map(([, name]) => name?.toLowerCase()),
        );
        const users = (await names(sql))
          .filter(({ id, name }) => {
            const plain = name.toLowerCase();
            return (
              id !== actor.userId &&
              (called.has(plain.split(' ')[0]) || called.has(plain.replaceAll(' ', '')))
            );
          })
          .map(({ id }) => id);
        if (users.length > 0)
          await events.emit(sql, 'comment.mentioned', {
            organizationId: org,
            users,
            by: actor.name,
          });
        return { id: row?.id ?? '' };
      });
    },
    list: (actor: Actor, org: string, kind: unknown, target: string) => {
      const known = oneOf(kind, kinds, 'Dónde');
      return access.run(actor, org, TARGETS[known][1], async (sql) => {
        await exists(sql, org, known, target);
        return sql<{ id: string; author: string; body: string; at: Date; mine: boolean }>(
          `SELECT c.id, coalesce(n.name, 'Ya no está') AS author, c.body, c.created_at AS at, c.author_id = $3 AS mine
           FROM platform.comments c LEFT JOIN core.member_names() n ON n.user_id = c.author_id
           WHERE c.kind = $1 AND c.target = $2 ORDER BY c.seq LIMIT 200`,
          [known, target, actor.userId],
        );
      });
    },
    remove: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const rows = await sql(
          'DELETE FROM platform.comments WHERE id = $1 AND author_id = $2 RETURNING id',
          [uuid(id), actor.userId],
        );
        if (rows.length === 0) throw notFound();
      }),
  };
}

export function createDirects({ access, events, now }: Core) {
  return {
    people: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; name: string; unread: number }>(
          `SELECT n.user_id AS id, n.name, count(d.id)::int AS unread FROM core.member_names() n
           LEFT JOIN platform.directs d ON d.from_id = n.user_id AND d.to_id = $1 AND d.read_at IS NULL
           WHERE n.user_id <> $1 GROUP BY n.user_id, n.name ORDER BY unread DESC, n.name`,
          [actor.userId],
        ),
      ),
    async send(actor: Actor, org: string, to: string, body: unknown): Promise<void> {
      const clean = text(body, 'Mensaje', 4000);
      await access.run(actor, org, 'workspace.write', async (sql) => {
        const found = (await names(sql)).find(({ id }) => id === uuid(to) && id !== actor.userId);
        if (!found) throw notFound();
        const [waiting] = await sql(
          'SELECT 1 FROM platform.directs WHERE from_id = $1 AND to_id = $2 AND read_at IS NULL LIMIT 1',
          [actor.userId, to],
        );
        await sql(
          'INSERT INTO platform.directs(organization_id, from_id, to_id, body, created_at) VALUES ($1, $2, $3, $4, $5)',
          [org, actor.userId, to, clean, now()],
        );
        // Un solo aviso hasta que lo lea, y sin copiar lo que dice.
        if (!waiting)
          await events.emit(sql, 'direct.sent', {
            organizationId: org,
            users: [to],
            by: actor.name,
          });
      });
    },
    read: (actor: Actor, org: string, other: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        await sql(
          'UPDATE platform.directs SET read_at = $3 WHERE from_id = $1 AND to_id = $2 AND read_at IS NULL',
          [uuid(other), actor.userId, now()],
        );
        const rows = await sql<{ mine: boolean; body: string; at: Date }>(
          `SELECT from_id = $1 AS mine, body, created_at AS at FROM platform.directs
           WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1) ORDER BY seq DESC LIMIT 200`,
          [actor.userId, other],
        );
        return rows.reverse();
      }),
  };
}

export function createSupport({ access, accounts, db, notifications, now }: Core) {
  const say = (sql: Sql, org: string, ticket: string, staff: boolean, body: string) =>
    sql(
      'INSERT INTO platform.ticket_messages(organization_id, ticket_id, staff, body, created_at) VALUES ($1, $2, $3, $4, $5)',
      [org, ticket, staff, body, now()],
    );
  async function read(sql: Sql, id: string) {
    const [ticket] = await sql<{ id: string; subject: string; status: string }>(
      'SELECT id, subject, status FROM platform.tickets WHERE id = $1',
      [uuid(id)],
    );
    if (!ticket) throw notFound();
    const messages = await sql<{ staff: boolean; body: string; at: Date }>(
      'SELECT staff, body, created_at AS at FROM platform.ticket_messages WHERE ticket_id = $1 ORDER BY seq',
      [id],
    );
    return { ...ticket, messages };
  }
  const staffOnly = (actor: Actor) => {
    if (!actor.isAdmin) throw forbidden();
  };
  return {
    async open(actor: Actor, org: string, input: { subject?: unknown; body?: unknown }) {
      const subject = text(input.subject, 'Asunto', 120);
      const body = text(input.body, 'Qué ocurre', 4000);
      await accounts.limit(`support:${actor.userId}`, 10, 60);
      return access.run(actor, org, 'org.read', async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.tickets(organization_id, subject, created_by, created_at) VALUES ($1, $2, $3, $4) RETURNING id',
          [org, subject, actor.userId, now()],
        );
        const id = row?.id ?? '';
        await say(sql, org, id, false, body);
        return { id };
      });
    },
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'org.read', (sql) =>
        sql(
          'SELECT id, subject, status, created_at AS at FROM platform.tickets ORDER BY seq DESC LIMIT 100',
        ),
      ),
    get: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'org.read', (sql) => read(sql, id)),
    async reply(actor: Actor, org: string, id: string, input: unknown): Promise<void> {
      const body = text(input, 'Mensaje', 4000);
      await accounts.limit(`support-reply:${actor.userId}`, 60, 60);
      await access.run(actor, org, 'org.read', async (sql) => {
        if ((await read(sql, id)).status === 'closed')
          throw new CoreError('CONFLICT', 'Esta consulta está cerrada. Abre otra.');
        await say(sql, org, id, false, body);
        await sql("UPDATE platform.tickets SET status = 'open' WHERE id = $1", [id]);
      });
    },
    close: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'org.read', async (sql) => {
        const rows = await sql(
          "UPDATE platform.tickets SET status = 'closed' WHERE id = $1 RETURNING id",
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
      }),
    /** Lo que ve quien atiende: la consulta, nunca los datos de la organización. */
    async inbox(actor: Actor) {
      staffOnly(actor);
      return db.system((sql) =>
        sql(
          `SELECT id, subject, status, created_at AS at FROM platform.tickets
           WHERE status <> 'closed' ORDER BY status = 'open' DESC, seq LIMIT 100`,
        ),
      );
    },
    async inspect(actor: Actor, id: string) {
      staffOnly(actor);
      return db.system(async (sql) => {
        await audit(sql, { actor: actor.userId, action: 'support.read', target: uuid(id) });
        return read(sql, id);
      });
    },
    async answer(actor: Actor, id: string, input: unknown): Promise<void> {
      staffOnly(actor);
      const body = text(input, 'Respuesta', 4000);
      await db.system(async (sql) => {
        const [ticket] = await sql(
          "UPDATE platform.tickets SET status = 'answered' WHERE id = $1 AND status <> 'closed' RETURNING organization_id AS org, created_by AS author, subject",
          [uuid(id)],
        );
        if (!ticket) throw notFound();
        await say(sql, ticket.org, id, true, body);
        await notifications.send(sql, ticket.author, {
          title: 'Soporte te ha respondido',
          body: ticket.subject,
        });
        await audit(sql, { actor: actor.userId, action: 'support.answered', target: id });
      });
    },
  };
}

export function createGoals({ access, now }: Core) {
  const today = () => now().toISOString().slice(0, 10);
  const before = (day: string) => new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);
  /** Días seguidos hasta hoy; si hoy aún no toca, hasta ayer. */
  function streak(days: string[]): number {
    const marked = new Set(days);
    let day = marked.has(today()) ? today() : before(today());
    let total = 0;
    for (; marked.has(day); day = before(day)) total++;
    return total;
  }
  const mine = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'workspace.read', work);
  const change = (actor: Actor, org: string, query: string, params: unknown[]) =>
    mine(actor, org, async (sql) => {
      if ((await sql(`${query} RETURNING id`, params)).length === 0) throw notFound();
    });
  return {
    create: (
      actor: Actor,
      org: string,
      input: { title?: unknown; kind?: unknown; target?: unknown },
    ) =>
      mine(actor, org, async (sql) => {
        const kind = oneOf(input.kind, ['goal', 'habit'], 'Tipo');
        const target = whole(input.target, 'Objetivo', 1, kind === 'habit' ? 7 : 1_000_000);
        await room(sql, 'goals', 100);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.goals(organization_id, user_id, title, kind, target) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, actor.userId, text(input.title, 'Título', 120), kind, target],
        );
        return { id: row?.id ?? '' };
      }),
    list: (actor: Actor, org: string) =>
      mine(actor, org, async (sql) => {
        const rows = await sql<{
          id: string;
          title: string;
          kind: string;
          target: number;
          progress: number;
          days: string[];
        }>(
          'SELECT id, title, kind, target, progress, days::text[] AS days FROM platform.goals ORDER BY seq',
        );
        const week = Date.parse(today()) - 6 * 86_400_000;
        return rows.map(({ days, ...goal }) => ({
          ...goal,
          streak: streak(days),
          week: days.filter((day) => Date.parse(day) >= week).length,
          today: days.includes(today()),
        }));
      }),
    mark: (actor: Actor, org: string, id: string) =>
      change(
        actor,
        org,
        "UPDATE platform.goals SET days = CASE WHEN $2::date = ANY(days) THEN days ELSE days || $2::date END WHERE id = $1 AND kind = 'habit'",
        [uuid(id), today()],
      ),
    progress: (actor: Actor, org: string, id: string, value: unknown) =>
      change(
        actor,
        org,
        "UPDATE platform.goals SET progress = $2 WHERE id = $1 AND kind = 'goal'",
        [uuid(id), whole(value, 'Avance', 0, 1_000_000)],
      ),
    remove: (actor: Actor, org: string, id: string) =>
      change(actor, org, 'DELETE FROM platform.goals WHERE id = $1', [uuid(id)]),
  };
}

export function peopleHandlers({ notifications }: Core): Record<string, EventHandler> {
  const notify =
    (title: (by: string) => string): EventHandler =>
    async ({ data }, sql) => {
      for (const user of data.users as string[])
        await notifications.send(sql, user, { title: title(String(data.by)) });
    };
  return {
    'comment.mentioned': notify((by) => `${by} te menciona en un comentario`),
    'direct.sent': notify((by) => `${by} te ha escrito un mensaje privado`),
    'account.deleted': async ({ data }, sql) => {
      const id = data.userId;
      await sql('DELETE FROM platform.goals WHERE user_id = $1', [id]);
      await sql('DELETE FROM platform.directs WHERE $1 IN (from_id, to_id)', [id]);
      await sql('DELETE FROM platform.tickets WHERE created_by = $1', [id]);
      await sql('DELETE FROM platform.certificates WHERE user_id = $1', [id]);
      await sql('DELETE FROM platform.comments WHERE author_id = $1', [id]);
      await sql('UPDATE platform.rules SET enabled = false WHERE created_by = $1', [id]);
    },
  };
}

export function createExport({ db }: Core) {
  return (actor: Actor) =>
    db.system(async (sql) => {
      const mine = (query: string) => sql(query, [actor.userId]);
      return {
        goals: await mine(
          'SELECT title, kind, target, progress, days::text[] AS days FROM platform.goals WHERE user_id = $1',
        ),
        messages: await mine(
          'SELECT from_id = $1 AS mine, body, created_at FROM platform.directs WHERE $1 IN (from_id, to_id) ORDER BY seq',
        ),
        comments: await mine(
          'SELECT kind, body, created_at FROM platform.comments WHERE author_id = $1 ORDER BY seq',
        ),
        support: await mine(
          'SELECT t.subject, m.staff, m.body, m.created_at FROM platform.tickets t JOIN platform.ticket_messages m ON m.ticket_id = t.id WHERE t.created_by = $1 ORDER BY m.seq',
        ),
        certificates: await mine(
          'SELECT id, course, issued_at, revoked FROM platform.certificates WHERE user_id = $1',
        ),
      };
    });
}
