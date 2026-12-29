import { type Actor, type Core, CoreError, notFound, text, uuid } from '@one/core';
import type { Sql } from '@one/database';
import { invalid, oneOf, optional, room, whole } from './shared.ts';

const read = 'workspace.read';
const write = 'workspace.write';
const first = (rows: { id: string }[]) => ({ id: rows[0]?.id ?? '' });
const removeFrom =
  ({ access }: Core, table: string) =>
  (actor: Actor, org: string, id: string) =>
    access.run(actor, org, write, async (sql) => {
      const rows = await sql(`DELETE FROM platform.${table} WHERE id = $1 RETURNING id`, [
        uuid(id),
      ]);
      if (rows.length === 0) throw notFound();
    });

export function createKnowledge(core: Core) {
  const { access } = core;
  const all = async (sql: Sql) => ({
    topics: await sql<{ id: string; name: string; notes: string }>(
      'SELECT id, name, notes FROM platform.topics ORDER BY name',
    ),
    links: await sql<{ id: string; from: string; to: string; label: string }>(
      'SELECT id, from_id AS "from", to_id AS "to", label FROM platform.links',
    ),
  });
  return {
    list: (actor: Actor, org: string) => access.run(actor, org, read, all),
    addTopic: (actor: Actor, org: string, input: { name?: unknown; notes?: unknown }) =>
      access.run(actor, org, write, async (sql) => {
        await room(sql, 'topics', 500);
        const rows = await sql<{ id: string }>(
          'INSERT INTO platform.topics(organization_id, name, notes) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id',
          [org, text(input.name, 'Nombre', 80), text(optional(input.notes), 'Notas', 2000, 0)],
        );
        if (rows.length === 0) throw new CoreError('CONFLICT', 'Ese tema ya existe.');
        return first(rows);
      }),
    connect: (
      actor: Actor,
      org: string,
      input: { from?: unknown; to?: unknown; label?: unknown },
    ) =>
      access.run(actor, org, write, async (sql) => {
        const ends = [uuid(input.from), uuid(input.to)];
        if (ends[0] === ends[1]) throw invalid('Elige dos temas distintos.');
        // La clave foránea no mira de qué organización es el tema: aquí sí.
        const known = await sql('SELECT id FROM platform.topics WHERE id = ANY($1::uuid[])', [
          ends,
        ]);
        if (known.length < 2) throw notFound();
        const rows = await sql<{ id: string }>(
          `INSERT INTO platform.links(organization_id, from_id, to_id, label) VALUES ($1, $2, $3, $4)
           ON CONFLICT (from_id, to_id) DO UPDATE SET label = excluded.label RETURNING id`,
          [org, ...ends, text(input.label, 'Relación', 40)],
        );
        return first(rows);
      }),
    /** Camino más corto entre dos temas; vacío si nada los une. */
    path: (actor: Actor, org: string, from: string, to: string) =>
      access.run(actor, org, read, async (sql) => {
        const { topics, links } = await all(sql);
        const byId = new Map(topics.map((topic) => [topic.id, topic.name]));
        if (!byId.has(uuid(from)) || !byId.has(uuid(to))) throw notFound();
        const near = new Map<string, string[]>();
        for (const link of links)
          for (const [a, b] of [
            [link.from, link.to],
            [link.to, link.from],
          ] as const)
            near.set(a, [...(near.get(a) ?? []), b]);
        const previous = new Map([[from, '']]);
        for (const here of previous.keys())
          for (const next of near.get(here) ?? [])
            if (!previous.has(next)) previous.set(next, here);
        const path: string[] = [];
        for (let at = previous.has(to) ? to : ''; at; at = previous.get(at) ?? '')
          path.unshift(byId.get(at) ?? '');
        return path;
      }),
    removeTopic: removeFrom(core, 'topics'),
    removeLink: removeFrom(core, 'links'),
  };
}

export function createResearch(core: Core) {
  const { access } = core;
  return {
    add: (actor: Actor, org: string, input: Record<string, unknown>) =>
      access.run(actor, org, write, async (sql) => {
        const link = text(optional(input.url), 'Enlace', 500, 0);
        if (link && !/^https?:$/.test(URL.parse(link)?.protocol ?? ''))
          throw invalid('El enlace debe empezar por https://');
        await room(sql, 'sources', 2000);
        return first(
          await sql(
            'INSERT INTO platform.sources(organization_id, title, authors, year, publisher, url, notes) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
            [
              org,
              text(input.title, 'Título', 300),
              text(optional(input.authors), 'Autoría', 300, 0),
              input.year ? whole(input.year, 'Año', 1000, core.now().getUTCFullYear() + 1) : null,
              text(optional(input.publisher), 'Editorial', 200, 0),
              link,
              text(optional(input.notes), 'Notas', 10_000, 0),
            ],
          ),
        );
      }),
    /** Cita en estilo autor-año. Lo que falta se dice, nunca se rellena. */
    list: (actor: Actor, org: string) =>
      access.run(actor, org, read, async (sql) => {
        const rows = await sql<{
          id: string;
          title: string;
          authors: string;
          year: number | null;
          publisher: string;
          url: string;
          notes: string;
        }>(
          'SELECT id, title, authors, year, publisher, url, notes FROM platform.sources ORDER BY lower(authors), year, title',
        );
        const stop = (part: string) => (/[.?!]$/.test(part) ? part : `${part}.`);
        return rows.map((row) => {
          const year = `(${row.year ?? 's. f.'}).`;
          const head = row.authors ? [row.authors, year, stop(row.title)] : [stop(row.title), year];
          return {
            ...row,
            citation: [...head, row.publisher && stop(row.publisher), row.url]
              .filter(Boolean)
              .join(' '),
            missing: [
              !row.authors && 'autoría',
              !row.year && 'año',
              !row.publisher && !row.url && 'editorial o enlace',
            ].filter((part) => part !== false),
          };
        });
      }),
    remove: removeFrom(core, 'sources'),
  };
}

export function createAssets(core: Core) {
  const { access, now } = core;
  const color = (value: unknown, field: string) => {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
      throw invalid(`${field}: elige un color.`);
    return value.toLowerCase();
  };
  const keep = (sql: Sql, actor: Actor, org: string, id: string, version: number, body: unknown) =>
    sql('INSERT INTO platform.asset_versions VALUES ($1, $2, $3, $4, $5, $6)', [
      id,
      version,
      org,
      text(body, 'Contenido', 90_000),
      actor.userId,
      now(),
    ]);
  return {
    create: (actor: Actor, org: string, input: Record<string, unknown>) =>
      access.run(actor, org, write, async (sql) => {
        const origin = oneOf(input.origin, ['own', 'ai', 'licensed', 'public'], 'Origen');
        const license = text(optional(input.license), 'Licencia', 200, 0);
        if (origin === 'licensed' && !license) throw invalid('Escribe qué licencia tiene.');
        await room(sql, 'assets', 1000);
        const { id } = first(
          await sql(
            'INSERT INTO platform.assets(organization_id, title, kind, origin, license, author) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
            [
              org,
              text(input.title, 'Título', 120),
              oneOf(input.kind, ['presentation', 'text', 'image', 'other'], 'Tipo'),
              origin,
              license,
              text(input.author || actor.name, 'Autoría', 120),
            ],
          ),
        );
        await keep(sql, actor, org, id, 1, input.body);
        return { id };
      }),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, read, (sql) =>
        sql<{
          id: string;
          title: string;
          kind: string;
          origin: string;
          license: string;
          author: string;
        }>(
          'SELECT id, title, kind, origin, license, author, version FROM platform.assets ORDER BY seq DESC LIMIT 200',
        ),
      ),
    get: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, read, async (sql) => {
        const [asset] = await sql<{
          id: string;
          title: string;
          kind: string;
          version: number;
          body: string;
        }>(
          `SELECT a.id, a.title, a.kind, a.origin, a.license, a.author, a.version, v.body FROM platform.assets a
           JOIN platform.asset_versions v ON v.asset_id = a.id AND v.version = a.version WHERE a.id = $1`,
          [uuid(id)],
        );
        if (!asset) throw notFound();
        const history = await sql<{ version: number; at: Date }>(
          'SELECT version, created_at AS at FROM platform.asset_versions WHERE asset_id = $1 ORDER BY version DESC',
          [id],
        );
        return { ...asset, history };
      }),
    save: (actor: Actor, org: string, id: string, input: { body?: unknown; version?: unknown }) =>
      access.run(actor, org, write, async (sql) => {
        const [asset] = await sql('SELECT version FROM platform.assets WHERE id = $1 FOR UPDATE', [
          uuid(id),
        ]);
        if (!asset) throw notFound();
        if (asset.version !== input.version)
          throw new CoreError('CONFLICT', 'Alguien lo ha cambiado antes. Ábrelo de nuevo.');
        await keep(sql, actor, org, id, asset.version + 1, input.body);
        await sql('UPDATE platform.assets SET version = version + 1 WHERE id = $1', [id]);
        return { version: asset.version + 1 };
      }),
    remove: removeFrom(core, 'assets'),
    brand: (actor: Actor, org: string) =>
      access.run(actor, org, read, async (sql) => {
        const [row] = await sql<{ main: string; accent: string; voice: string }>(
          'SELECT main, accent, voice FROM platform.brands',
        );
        return row ?? null;
      }),
    setBrand: (actor: Actor, org: string, input: Record<string, unknown>) =>
      access.run(actor, org, 'workspace.moderate', async (sql) => {
        await sql(
          `INSERT INTO platform.brands VALUES ($1, $2, $3, $4) ON CONFLICT (organization_id)
           DO UPDATE SET main = excluded.main, accent = excluded.accent, voice = excluded.voice`,
          [
            org,
            color(input.main, 'Color principal'),
            color(input.accent, 'Color de acento'),
            text(optional(input.voice), 'Tono', 500, 0),
          ],
        );
      }),
  };
}

export function createPrompts(core: Core) {
  const { access, now } = core;
  return {
    /** Guardar con un nombre que ya existe crea otra versión: la anterior no se pierde. */
    save: (actor: Actor, org: string, input: { name?: unknown; body?: unknown }) =>
      access.run(actor, org, write, async (sql) => {
        await room(sql, 'prompts', 200);
        const { id } = first(
          await sql(
            `INSERT INTO platform.prompts(organization_id, name) VALUES ($1, $2)
             ON CONFLICT (organization_id, name) DO UPDATE SET name = excluded.name RETURNING id`,
            [org, text(input.name, 'Nombre', 80)],
          ),
        );
        const [last] = await sql(
          'SELECT coalesce(max(version), 0)::int AS version FROM platform.prompt_versions WHERE prompt_id = $1',
          [id],
        );
        const version = (last?.version ?? 0) + 1;
        await sql('INSERT INTO platform.prompt_versions VALUES ($1, $2, $3, $4, $5, $6)', [
          id,
          version,
          org,
          text(input.body, 'Instrucción', 10_000),
          actor.userId,
          now(),
        ]);
        await sql('UPDATE platform.prompts SET version = $2 WHERE id = $1', [id, version]);
        return { id, version };
      }),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, read, (sql) =>
        sql<{ id: string; name: string; version: number; versions: number; body: string }>(
          `SELECT p.id, p.name, p.version, v.body,
             (SELECT count(*)::int FROM platform.prompt_versions x WHERE x.prompt_id = p.id) AS versions
           FROM platform.prompts p JOIN platform.prompt_versions v ON v.prompt_id = p.id AND v.version = p.version ORDER BY p.name`,
        ),
      ),
    use: (actor: Actor, org: string, id: string, version: unknown) =>
      access.run(actor, org, write, async (sql) => {
        const rows = await sql(
          `UPDATE platform.prompts p SET version = $2 WHERE id = $1
             AND EXISTS (SELECT 1 FROM platform.prompt_versions v WHERE v.prompt_id = p.id AND v.version = $2) RETURNING id`,
          [uuid(id), whole(version, 'Versión', 1, 100_000)],
        );
        if (rows.length === 0) throw notFound();
      }),
    fill: (actor: Actor, org: string, id: string, values: Record<string, unknown>) =>
      access.run(actor, org, read, async (sql) => {
        const [row] = await sql(
          'SELECT v.body FROM platform.prompts p JOIN platform.prompt_versions v ON v.prompt_id = p.id AND v.version = p.version WHERE p.id = $1',
          [uuid(id)],
        );
        if (!row) throw notFound();
        return String(row.body).replace(
          /\{\{\s*([\p{L}\p{N}_]+)\s*\}\}/gu,
          (_all, name: string) => {
            if (!Object.hasOwn(values, name)) throw invalid(`Falta rellenar «${name}».`);
            return text(values[name], name, 5000);
          },
        );
      }),
    remove: removeFrom(core, 'prompts'),
  };
}
