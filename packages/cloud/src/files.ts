import { createHash } from 'node:crypto';
import {
  type Actor,
  audit,
  type Core,
  CoreError,
  hashToken,
  minutes,
  newToken,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Sql } from '@one/database';
import { detect, extractText } from './content.ts';
import type { BlobStore } from './store.ts';

export const MAX_FILE = 25_000_000;
const FEATURE = 'cloud.bytes';
const conflict = (message: string) => new CoreError('CONFLICT', message);

export interface Node {
  id: string;
  name: string;
  folder: boolean;
  vault: boolean;
  parentId: string | null;
  version: number;
  size: number;
  type: string | null;
  updatedAt: Date;
  trashedAt: Date | null;
  seq: number;
}
const SELECT = `SELECT n.id, n.name, n.folder, n.vault, n.parent_id AS "parentId", n.version, coalesce(v.size, 0)::int AS size,
  v.type, n.updated_at AS "updatedAt", n.trashed_at AS "trashedAt", n.seq::int AS seq
  FROM cloud.nodes n LEFT JOIN cloud.versions v ON v.node_id = n.id AND v.version = n.version`;
/** La carpeta y todo lo que contiene. */
const TREE = `WITH RECURSIVE tree AS (SELECT id FROM cloud.nodes WHERE id = $1
  UNION SELECT c.id FROM cloud.nodes c JOIN tree ON c.parent_id = tree.id)`;

function fileName(value: unknown): string {
  const name = text(value, 'Nombre', 200);
  if (/[\\/\p{Cc}]/u.test(name) || /^\.+$/.test(name))
    throw new CoreError('INVALID_INPUT', 'Ese nombre no es válido.');
  return name;
}

export function createFiles({ access, billing, db, now }: Core, store: BlobStore) {
  /** Abre la transacción autorizada y traduce los nombres repetidos a un error claro. */
  async function run<T>(
    actor: Actor,
    org: string,
    permission: string,
    work: (sql: Sql) => Promise<T>,
  ): Promise<T> {
    try {
      return await access.run(actor, org, permission, work);
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw conflict('Ya hay algo con ese nombre en esta carpeta.');
      throw error;
    }
  }
  /** Los cambios de una organización van en fila: así la cuota y el árbol no se pueden burlar a la vez. */
  const lock = (sql: Sql, org: string) =>
    sql('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))', [org]);

  async function find(sql: Sql, id: unknown): Promise<Node> {
    const [node] = await sql<Node>(`${SELECT} WHERE n.id = $1 AND n.trashed_at IS NULL`, [
      uuid(id),
    ]);
    if (!node) throw notFound();
    return node;
  }
  async function parentOf(sql: Sql, parentId: unknown, vault: boolean): Promise<string | null> {
    if (!parentId) return null;
    const parent = await find(sql, parentId);
    if (!parent.folder) throw notFound();
    if (parent.vault !== vault)
      throw conflict('No se puede mezclar la bóveda con los archivos normales.');
    return parent.id;
  }
  async function checkQuota(sql: Sql, org: string, extra: number): Promise<void> {
    const quota = await billing.requireFeature(sql, org, FEATURE);
    const [row] = await sql('SELECT cloud.used_bytes($1)::float8 AS used', [org]);
    if (quota !== null && row?.used + extra > quota)
      throw new CoreError('QUOTA_EXCEEDED', 'No queda espacio en tu plan.');
  }
  /** `target` comprueba el destino antes de escribir: si no existe, nada ocupa disco fuera de la cuota. */
  async function saveBlob(
    actor: Actor,
    org: string,
    data: Buffer,
    target: (sql: Sql) => Promise<unknown>,
  ) {
    if (data.length > MAX_FILE)
      throw new CoreError('INVALID_INPUT', 'El archivo no puede superar 25 MB.');
    const type = detect(data);
    await run(actor, org, 'cloud.write', async (sql) => {
      await target(sql);
      await checkQuota(sql, org, data.length);
    });
    const sha256 = createHash('sha256').update(data).digest('hex');
    await store.put(`${org}/${sha256}`, data);
    return { sha256, type, size: data.length, content: extractText(data, type) };
  }
  type Blob = Awaited<ReturnType<typeof saveBlob>>;
  const addVersion = (
    sql: Sql,
    actor: Actor,
    org: string,
    id: string,
    version: number,
    blob: Blob,
  ) =>
    sql('INSERT INTO cloud.versions VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [
      id,
      version,
      org,
      blob.sha256,
      blob.size,
      blob.type,
      actor.userId,
      now(),
    ]);

  async function insert(
    sql: Sql,
    actor: Actor,
    org: string,
    node: { name: string; parent: string | null; vault: boolean; blob?: Blob },
  ): Promise<string> {
    const [row] = await sql<{ id: string }>(
      `INSERT INTO cloud.nodes(organization_id, parent_id, folder, vault, name, content, version, created_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        org,
        node.parent,
        !node.blob,
        node.vault,
        node.name,
        node.blob?.content.replaceAll('\0', '') ?? '',
        node.blob ? 1 : 0,
        actor.userId,
        now(),
      ],
    );
    const id = row?.id ?? '';
    if (node.blob) await addVersion(sql, actor, org, id, 1, node.blob);
    return id;
  }
  async function readVersion(sql: Sql, org: string, node: Node, version = node.version) {
    const [row] = await sql(
      'SELECT sha256, type FROM cloud.versions WHERE node_id = $1 AND version = $2',
      [node.id, version],
    );
    if (!row) throw notFound();
    return { key: `${org}/${row.sha256}`, name: node.name, type: row.type as string };
  }

  return {
    createFolder: (
      actor: Actor,
      org: string,
      input: { name: unknown; parentId?: unknown; vault?: unknown },
    ) =>
      run(actor, org, 'cloud.write', async (sql) => {
        await billing.requireFeature(sql, org, FEATURE);
        const vault = input.vault === true;
        return {
          id: await insert(sql, actor, org, {
            name: fileName(input.name),
            parent: await parentOf(sql, input.parentId, vault),
            vault,
          }),
        };
      }),

    async upload(
      actor: Actor,
      org: string,
      input: { name: unknown; data: Buffer; parentId?: unknown; vault?: unknown },
    ) {
      const name = fileName(input.name);
      const vault = input.vault === true;
      const blob = await saveBlob(actor, org, input.data, (sql) =>
        parentOf(sql, input.parentId, vault),
      );
      return run(actor, org, 'cloud.write', async (sql) => {
        await lock(sql, org);
        await checkQuota(sql, org, blob.size);
        const id = await insert(sql, actor, org, {
          name,
          vault,
          blob,
          parent: await parentOf(sql, input.parentId, vault),
        });
        await audit(sql, { actor: actor.userId, org, action: 'file.uploaded', target: id });
        return { id };
      });
    },

    /** `baseVersion` es la versión que se editó. Si ya hay otra más nueva, se guarda una copia aparte. */
    async saveVersion(
      actor: Actor,
      org: string,
      id: string,
      input: { data: Buffer; baseVersion: unknown },
    ) {
      const blob = await saveBlob(actor, org, input.data, (sql) => find(sql, id));
      return run(actor, org, 'cloud.write', async (sql) => {
        await lock(sql, org);
        await checkQuota(sql, org, blob.size);
        const node = await find(sql, id);
        if (node.folder) throw notFound();
        if (node.version !== input.baseVersion) {
          const mark = ` (copia en conflicto ${newToken().slice(0, 5).replace(/[_-]/g, 'x')})`;
          const dot = node.name.lastIndexOf('.');
          const at = dot > 0 ? dot : node.name.length;
          const name = `${node.name.slice(0, at)}${mark}${node.name.slice(at)}`;
          return {
            id: await insert(sql, actor, org, {
              name,
              parent: node.parentId,
              vault: node.vault,
              blob,
            }),
            version: 1,
            conflict: true,
          };
        }
        const version = node.version + 1;
        await addVersion(sql, actor, org, id, version, blob);
        await sql(
          "UPDATE cloud.nodes SET version = $2, content = $3, updated_at = $4, seq = nextval('cloud.change') WHERE id = $1",
          [id, version, blob.content, now()],
        );
        return { id, version, conflict: false };
      });
    },

    list: (actor: Actor, org: string, input: { parentId?: unknown; vault?: boolean } = {}) =>
      run(actor, org, 'cloud.read', async (sql) => {
        const parent = input.parentId ? (await find(sql, input.parentId)).id : null;
        return sql<Node>(
          `${SELECT} WHERE n.parent_id IS NOT DISTINCT FROM $1 AND n.trashed_at IS NULL AND ($1::uuid IS NOT NULL OR n.vault = $2)
           ORDER BY n.folder DESC, lower(n.name) LIMIT 1000`,
          [parent, input.vault === true],
        );
      }),

    search: (actor: Actor, org: string, query: string) =>
      run(actor, org, 'cloud.read', (sql) =>
        sql<Node>(
          `${SELECT} WHERE n.trashed_at IS NULL AND (strpos(lower(n.name), lower($1)) > 0 OR n.search @@ plainto_tsquery('spanish', $1))
           ORDER BY n.updated_at DESC LIMIT 100`,
          [query.trim().slice(0, 200)],
        ),
      ),

    async download(actor: Actor, org: string, id: string, version?: number) {
      const file = await run(actor, org, 'cloud.read', async (sql) => {
        const found = await readVersion(sql, org, await find(sql, id), version);
        await audit(sql, { actor: actor.userId, org, action: 'file.downloaded', target: id });
        return found;
      });
      return { name: file.name, type: file.type, data: await store.get(file.key) };
    },

    versions: (actor: Actor, org: string, id: string) =>
      run(actor, org, 'cloud.read', async (sql) => {
        await find(sql, id);
        return sql<{ version: number; size: number; createdAt: Date }>(
          'SELECT version, size::int AS size, created_at AS "createdAt" FROM cloud.versions WHERE node_id = $1 ORDER BY version DESC',
          [id],
        );
      }),

    /** Renombrar, mover o ambas cosas. `parentId: null` lleva a la raíz. */
    move: (actor: Actor, org: string, id: string, input: { name?: unknown; parentId?: unknown }) =>
      run(actor, org, 'cloud.write', async (sql) => {
        await lock(sql, org);
        const node = await find(sql, id);
        const parent =
          input.parentId === undefined
            ? node.parentId
            : await parentOf(sql, input.parentId, node.vault);
        const inside = await sql(`${TREE} SELECT 1 FROM tree WHERE id = $2`, [id, parent]);
        if (inside.length > 0) throw conflict('Una carpeta no se puede meter dentro de sí misma.');
        const name = input.name === undefined ? node.name : fileName(input.name);
        await sql(
          "UPDATE cloud.nodes SET name = $2, parent_id = $3, updated_at = $4, seq = nextval('cloud.change') WHERE id = $1",
          [id, name, parent, now()],
        );
      }),

    trash: (actor: Actor, org: string, id: string) =>
      run(actor, org, 'cloud.write', async (sql) => {
        await lock(sql, org);
        await find(sql, id);
        const kept = await sql(
          `${TREE} SELECT 1 FROM tree JOIN cloud.record_files f ON f.node_id = tree.id JOIN cloud.records r ON r.id = f.record_id
           WHERE r.retain_until > $2::timestamptz LIMIT 1`,
          [id, now()],
        );
        if (kept.length > 0) throw conflict('Un expediente obliga a conservar este archivo.');
        await sql(
          `${TREE} UPDATE cloud.nodes n SET trashed_at = $2, trashed_with = $1, seq = nextval('cloud.change')
           FROM tree WHERE n.id = tree.id AND n.trashed_at IS NULL`,
          [id, now()],
        );
        await audit(sql, { actor: actor.userId, org, action: 'file.trashed', target: id });
      }),

    listTrash: (actor: Actor, org: string) =>
      run(actor, org, 'cloud.read', (sql) =>
        sql<Node>(`${SELECT} WHERE n.trashed_with = n.id ORDER BY n.trashed_at DESC LIMIT 500`),
      ),

    restore: (actor: Actor, org: string, id: string) =>
      run(actor, org, 'cloud.write', async (sql) => {
        await lock(sql, org);
        // Si su carpeta ya no está, vuelve a la raíz.
        const rows = await sql(
          `UPDATE cloud.nodes n SET parent_id = (SELECT p.id FROM cloud.nodes p WHERE p.id = n.parent_id AND p.trashed_at IS NULL)
           WHERE n.id = $1 AND n.trashed_with = n.id RETURNING id`,
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
        await sql(
          "UPDATE cloud.nodes SET trashed_at = NULL, trashed_with = NULL, seq = nextval('cloud.change') WHERE trashed_with = $1",
          [id],
        );
        await audit(sql, { actor: actor.userId, org, action: 'file.restored', target: id });
      }),

    /** Novedades desde un punto, incluidas las que han ido a la papelera. */
    changes: (actor: Actor, org: string, since: number) =>
      run(actor, org, 'cloud.read', (sql) =>
        sql<Node>(`${SELECT} WHERE n.seq > $1 ORDER BY n.seq LIMIT 1000`, [since]),
      ),

    usage: (actor: Actor, org: string) =>
      run(actor, org, 'cloud.read', async (sql) => {
        const quota = await billing.requireFeature(sql, org, FEATURE);
        const [row] = await sql<{ used: number }>('SELECT cloud.used_bytes($1)::float8 AS used', [
          org,
        ]);
        return { used: row?.used ?? 0, quota };
      }),

    share: (actor: Actor, org: string, id: string, hours: unknown) =>
      run(actor, org, 'cloud.write', async (sql) => {
        if (typeof hours !== 'number' || !(hours >= 1 && hours <= 720))
          throw new CoreError('INVALID_INPUT', 'Elige entre 1 hora y 30 días.');
        const node = await find(sql, id);
        if (node.folder) throw conflict('De momento solo se pueden compartir archivos.');
        if (node.vault) throw conflict('Lo que hay en la bóveda no se puede compartir.');
        const token = newToken();
        const expiresAt = minutes(now(), hours * 60);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO cloud.shares(organization_id, node_id, token_hash, created_by, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, id, hashToken(token), actor.userId, expiresAt],
        );
        await audit(sql, { actor: actor.userId, org, action: 'file.shared', target: id });
        return { id: row?.id ?? '', token, expiresAt };
      }),

    shares: (actor: Actor, org: string) =>
      run(actor, org, 'cloud.read', (sql) =>
        sql<{ id: string; name: string; expiresAt: Date; opened: number }>(
          `SELECT s.id, n.name, s.expires_at AS "expiresAt", s.opened FROM cloud.shares s JOIN cloud.nodes n ON n.id = s.node_id
           WHERE NOT s.revoked AND s.expires_at > $1 AND n.trashed_at IS NULL ORDER BY s.expires_at`,
          [now()],
        ),
      ),

    revokeShare: (actor: Actor, org: string, id: string) =>
      run(actor, org, 'cloud.write', async (sql) => {
        const rows = await sql(
          'UPDATE cloud.shares SET revoked = true WHERE id = $1 RETURNING node_id',
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'share.revoked',
          target: rows[0]?.node_id,
        });
      }),

    /** Sin cuenta: basta el enlace. Deja de valer si quien lo creó sale de la organización. */
    async openShare(token: unknown) {
      const file = await db.system(async (sql) => {
        const [share] = await sql(
          `UPDATE cloud.shares s SET opened = s.opened + 1 FROM cloud.nodes n, core.organizations o, core.members m
           WHERE s.token_hash = $1 AND NOT s.revoked AND s.expires_at > $2 AND n.id = s.node_id AND n.trashed_at IS NULL
             AND o.id = s.organization_id AND o.status = 'active' AND m.organization_id = o.id AND m.user_id = s.created_by
           RETURNING s.node_id, s.organization_id`,
          [hashToken(token), now()],
        );
        if (!share) throw notFound();
        await audit(sql, {
          org: share.organization_id,
          action: 'share.opened',
          target: share.node_id,
        });
        return readVersion(sql, share.organization_id, await find(sql, share.node_id));
      });
      return { name: file.name, type: file.type, data: await store.get(file.key) };
    },
  };
}
