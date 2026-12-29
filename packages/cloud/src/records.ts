import { type Actor, audit, type Core, CoreError, notFound, text, uuid } from '@one/core';

/** Paso permitido → estados desde los que se puede dar. Decidir exige `cloud.approve`. */
const steps: Record<string, { from: string[]; permission: string }> = {
  review: { from: ['registered', 'rejected'], permission: 'cloud.write' },
  approved: { from: ['review'], permission: 'cloud.approve' },
  rejected: { from: ['review'], permission: 'cloud.approve' },
  archived: { from: ['registered', 'approved', 'rejected'], permission: 'cloud.approve' },
};
function day(value: unknown): string | null {
  if (!value) return null;
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value))
  )
    throw new CoreError('INVALID_INPUT', 'La fecha no es válida.');
  return value;
}

export interface RecordInput {
  type: unknown;
  title: unknown;
  notes?: unknown;
  expiresOn?: unknown;
  retainUntil?: unknown;
  fileIds?: unknown;
}

/** Registro interno de la organización. No es un registro oficial ni da validez legal. */
export function createRecords({ access, now }: Core) {
  return {
    create: (actor: Actor, org: string, input: RecordInput) =>
      access.run(actor, org, 'cloud.write', async (sql) => {
        const year = now().getUTCFullYear();
        const files = Array.isArray(input.fileIds)
          ? [...new Set(input.fileIds)].slice(0, 50).map(uuid)
          : [];
        const found = await sql(
          'SELECT id FROM cloud.nodes WHERE id = ANY($1::uuid[]) AND NOT folder AND NOT vault AND trashed_at IS NULL',
          [files],
        );
        if (found.length !== files.length) throw notFound();
        const [counter] = await sql(
          `INSERT INTO cloud.counters AS c VALUES ($1, $2, 1)
           ON CONFLICT (organization_id, year) DO UPDATE SET last = c.last + 1 RETURNING last`,
          [org, year],
        );
        const number = `${year}-${String(counter?.last).padStart(5, '0')}`;
        const [row] = await sql<{ id: string }>(
          `INSERT INTO cloud.records(organization_id, number, type, title, notes, expires_on, retain_until, created_by, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [
            org,
            number,
            text(input.type, 'Tipo', 60),
            text(input.title, 'Título', 200),
            text(input.notes ?? '', 'Notas', 5000, 0),
            day(input.expiresOn),
            day(input.retainUntil),
            actor.userId,
            now(),
          ],
        );
        const id = row?.id ?? '';
        for (const file of files)
          await sql('INSERT INTO cloud.record_files VALUES ($1, $2, $3)', [id, file, org]);
        await audit(sql, { actor: actor.userId, org, action: 'record.registered', target: id });
        return { id, number };
      }),

    list: (actor: Actor, org: string, search = '') =>
      access.run(actor, org, 'cloud.read', (sql) =>
        sql<{
          id: string;
          number: string;
          type: string;
          title: string;
          notes: string;
          status: string;
          expiresOn: string | null;
          retainUntil: string | null;
          files: { id: string; name: string }[];
        }>(
          `SELECT r.id, r.number, r.type, r.title, r.notes, r.status, to_char(r.expires_on, 'YYYY-MM-DD') AS "expiresOn",
             to_char(r.retain_until, 'YYYY-MM-DD') AS "retainUntil",
             coalesce((SELECT json_agg(json_build_object('id', n.id, 'name', n.name)) FROM cloud.record_files f
               JOIN cloud.nodes n ON n.id = f.node_id WHERE f.record_id = r.id AND n.trashed_at IS NULL), '[]') AS files
           FROM cloud.records r WHERE strpos(lower(r.number || ' ' || r.type || ' ' || r.title), lower($1)) > 0
           ORDER BY r.number DESC LIMIT 200`,
          [search.slice(0, 100)],
        ),
      ),

    setStatus(actor: Actor, org: string, id: string, status: unknown) {
      const step = Object.hasOwn(steps, String(status)) ? steps[String(status)] : undefined;
      if (!step) throw new CoreError('INVALID_INPUT', 'Ese estado no existe.');
      return access.run(actor, org, step.permission, async (sql) => {
        const [record] = await sql('SELECT status FROM cloud.records WHERE id = $1 FOR UPDATE', [
          uuid(id),
        ]);
        if (!record) throw notFound();
        if (!step.from.includes(record.status))
          throw new CoreError('CONFLICT', 'El expediente no puede pasar a ese estado.');
        await sql('UPDATE cloud.records SET status = $2 WHERE id = $1', [id, status]);
        await audit(sql, { actor: actor.userId, org, action: `record.${status}`, target: id });
      });
    },
  };
}
