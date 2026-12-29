import { type Actor, type Core, CoreError, notFound, text, uuid } from '@one/core';
import type { Sql } from '@one/database';

const invalid = (message: string) => new CoreError('INVALID_INPUT', message);

export function createTasks({ access }: Core) {
  /** Dentro de una transacción ya autorizada. */
  async function insert(
    sql: Sql,
    actor: Actor,
    org: string,
    input: { title: unknown; dueOn?: unknown; projectId?: unknown },
  ) {
    const dueOn = input.dueOn || null;
    if (
      dueOn !== null &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(String(dueOn)) || Number.isNaN(Date.parse(String(dueOn))))
    )
      throw invalid('La fecha no es válida.');
    const project = input.projectId ? uuid(input.projectId) : null;
    if (project) {
      const known = await sql('SELECT 1 FROM workspace.projects WHERE id = $1', [project]);
      if (known.length === 0) throw notFound();
    }
    const [row] = await sql<{ id: string }>(
      'INSERT INTO workspace.tasks(organization_id, title, due_on, created_by, project_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [org, text(input.title, 'Título', 200), dueOn, actor.userId, project],
    );
    return { id: row?.id ?? '' };
  }
  return {
    insert,
    create: (
      actor: Actor,
      org: string,
      input: { title: unknown; dueOn?: unknown; projectId?: unknown },
    ) => access.run(actor, org, 'workspace.write', (sql) => insert(sql, actor, org, input)),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{
          id: string;
          title: string;
          status: string;
          dueOn: string | null;
          project: string | null;
        }>(
          `SELECT t.id, t.title, t.status, to_char(t.due_on, 'YYYY-MM-DD') AS "dueOn", p.name AS project
           FROM workspace.tasks t LEFT JOIN workspace.projects p ON p.id = t.project_id
           ORDER BY t.status = 'done', t.due_on NULLS LAST, t.seq LIMIT 200`,
        ),
      ),
    setStatus: (actor: Actor, org: string, id: string, status: unknown) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        if (!['todo', 'doing', 'done'].includes(String(status)))
          throw invalid('Ese estado no existe.');
        const rows = await sql(
          'UPDATE workspace.tasks SET status = $2 WHERE id = $1 RETURNING id',
          [uuid(id), status],
        );
        if (rows.length === 0) throw notFound();
      }),
  };
}

export function createProjects({ access }: Core) {
  return {
    create: (actor: Actor, org: string, input: { name: unknown }) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.projects(organization_id, name) VALUES ($1, $2) RETURNING id',
          [org, text(input.name, 'Nombre', 200)],
        );
        return { id: row?.id ?? '' };
      }),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; name: string; closed: boolean; total: number; done: number }>(
          `SELECT p.id, p.name, p.closed, count(t.id)::int AS total,
             count(t.id) FILTER (WHERE t.status = 'done')::int AS done
           FROM workspace.projects p LEFT JOIN workspace.tasks t ON t.project_id = p.id
           GROUP BY p.id ORDER BY p.closed, p.seq DESC LIMIT 100`,
        ),
      ),
    close: (actor: Actor, org: string, id: string, closed: boolean) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const rows = await sql(
          'UPDATE workspace.projects SET closed = $2 WHERE id = $1 RETURNING id',
          [uuid(id), closed],
        );
        if (rows.length === 0) throw notFound();
      }),
  };
}

interface NoteInput {
  title: unknown;
  body: unknown;
}
export function createNotes({ access }: Core) {
  const clean = (input: NoteInput) =>
    [text(input.title, 'Título', 200), text(input.body, 'Texto', 50_000, 0)] as const;
  const saveVersion = (
    sql: Sql,
    actor: Actor,
    org: string,
    id: string,
    version: number,
    title: string,
    body: string,
  ) =>
    sql('INSERT INTO workspace.note_versions VALUES ($1, $2, $3, $4, $5, $6)', [
      id,
      version,
      org,
      title,
      body,
      actor.userId,
    ]);

  return {
    create: (actor: Actor, org: string, input: NoteInput) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [title, body] = clean(input);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.notes(organization_id, title, body) VALUES ($1, $2, $3) RETURNING id',
          [org, title, body],
        );
        const id = row?.id ?? '';
        await saveVersion(sql, actor, org, id, 1, title, body);
        return { id };
      }),

    /** Hay que enviar la versión que se estaba leyendo: si ya cambió, no se pisa. */
    update: (actor: Actor, org: string, id: string, input: NoteInput & { version: unknown }) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [title, body] = clean(input);
        const [found] = await sql('SELECT version FROM workspace.notes WHERE id = $1 FOR UPDATE', [
          uuid(id),
        ]);
        if (!found) throw notFound();
        if (found.version !== input.version)
          throw new CoreError(
            'CONFLICT',
            'Otra persona cambió la nota. Vuelve a abrirla antes de guardar.',
          );
        const version = found.version + 1;
        await sql('UPDATE workspace.notes SET title = $2, body = $3, version = $4 WHERE id = $1', [
          id,
          title,
          body,
          version,
        ]);
        await saveVersion(sql, actor, org, id, version, title, body);
        return { version };
      }),

    get: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [note] = await sql<{ id: string; title: string; body: string; version: number }>(
          'SELECT id, title, body, version FROM workspace.notes WHERE id = $1',
          [uuid(id)],
        );
        if (!note) throw notFound();
        const history = await sql<{ version: number; title: string; body: string }>(
          'SELECT version, title, body FROM workspace.note_versions WHERE note_id = $1 ORDER BY version DESC LIMIT 50',
          [id],
        );
        return { ...note, history };
      }),

    /** Sin texto, devuelve las últimas. Basta con que coincida una palabra; primero, las más parecidas. */
    search: (actor: Actor, org: string, query = '', limit = 50) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; title: string; body: string }>(
          `WITH q AS (SELECT replace(plainto_tsquery('spanish', $1)::text, '&', '|')::tsquery AS query)
           SELECT id, title, body FROM workspace.notes, q WHERE $1 = '' OR search @@ query
           ORDER BY ts_rank(search, query) DESC, seq DESC LIMIT $2`,
          [query.slice(0, 500), limit],
        ),
      ),
  };
}

export function createCalendar({ access }: Core) {
  const instant = (value: unknown): Date => {
    const date = new Date(
      typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$/.test(value)
        ? value
        : Number.NaN,
    );
    if (Number.isNaN(date.getTime())) throw invalid('La fecha debe incluir hora y zona horaria.');
    return date;
  };
  return {
    create: (
      actor: Actor,
      org: string,
      input: { title: unknown; startsAt: unknown; endsAt: unknown },
    ) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [title, from, to] = [
          text(input.title, 'Título', 200),
          instant(input.startsAt),
          instant(input.endsAt),
        ];
        if (to <= from) throw invalid('La cita debe terminar después de empezar.');
        const [cross] = await sql(
          'SELECT count(*)::int AS n FROM workspace.appointments WHERE starts_at < $2 AND ends_at > $1',
          [from, to],
        );
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.appointments(organization_id, title, starts_at, ends_at) VALUES ($1, $2, $3, $4) RETURNING id',
          [org, title, from, to],
        );
        return { id: row?.id ?? '', overlaps: cross?.n as number };
      }),
    list: (actor: Actor, org: string, from: unknown, to: unknown) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; title: string; startsAt: Date; endsAt: Date }>(
          `SELECT id, title, starts_at AS "startsAt", ends_at AS "endsAt" FROM workspace.appointments
           WHERE starts_at < $2 AND ends_at > $1 ORDER BY starts_at LIMIT 200`,
          [instant(from), instant(to)],
        ),
      ),
  };
}
