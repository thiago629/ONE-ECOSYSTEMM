import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Core, DAY, type EventHandler, minutes } from '@one/core';
import type { Migration } from '@one/database';
import { createFiles } from './files.ts';
import { createRecords } from './records.ts';
import type { BlobStore } from './store.ts';

export { imagesToPdf } from './content.ts';
export { MAX_FILE } from './files.ts';
export { type BlobStore, localStore } from './store.ts';

export const cloudMigrations: Migration[] = [
  {
    id: 'cloud/001_cloud',
    sql: readFileSync(join(import.meta.dirname, '../migrations/001_cloud.sql'), 'utf8'),
  },
];

export async function installCloud(core: Core): Promise<void> {
  await core.billing.registerProduct({ id: 'cloud', name: 'ONE CLOUD' });
  // Límite de prueba: el definitivo depende del coste real del proveedor.
  await core.billing.definePlan({
    id: 'cloud-basico',
    productId: 'cloud',
    name: 'Básico',
    features: { 'cloud.bytes': 1_000_000_000 },
  });
}

export function createCloud(core: Core, store: BlobStore) {
  const { db, now } = core;
  const handlers: Record<string, EventHandler> = {
    // La bóveda de una cuenta borrada no la puede abrir nadie: va a la limpieza siguiente.
    'account.deleted': async (event, sql) => {
      await sql(
        `UPDATE cloud.nodes n SET trashed_at = 'epoch', trashed_with = coalesce(trashed_with, id) FROM core.organizations o
         WHERE o.id = n.organization_id AND (o.status = 'deleted' OR (n.vault AND n.created_by = $1))`,
        [event.data.userId],
      );
    },
  };
  return {
    files: createFiles(core, store),
    records: createRecords(core),
    handlers,

    /** Borra para siempre lo que lleva 30 días en la papelera y los contenidos que ya nadie usa. */
    async clean(): Promise<void> {
      await db.system(async (sql) => {
        const old = [minutes(now(), -30 * DAY)];
        const ids = (await sql('SELECT id FROM cloud.nodes WHERE trashed_at <= $1', old)).map(
          (row) => row.id,
        );
        for (const table of ['shares', 'record_files', 'versions'])
          await sql(`DELETE FROM cloud.${table} WHERE node_id = ANY($1::uuid[])`, [ids]);
        await sql('DELETE FROM cloud.nodes WHERE id = ANY($1::uuid[])', [ids]);
      });
      const limit = minutes(now(), -60); // no tocar lo que se está subiendo ahora mismo
      const used = new Set(
        (
          await db.system((sql) =>
            sql("SELECT DISTINCT organization_id || '/' || sha256 AS key FROM cloud.versions"),
          )
        ).map((row) => row.key),
      );
      for (const blob of await store.list())
        if (!used.has(blob.key) && blob.modifiedAt < limit) await store.remove(blob.key);
    },

    /** Avisa una vez cuando faltan 30 días o menos para que caduque un documento. */
    async remind(): Promise<number> {
      return db.system(async (sql) => {
        const due = await sql(
          `UPDATE cloud.records SET reminded = true WHERE NOT reminded AND status <> 'archived' AND expires_on <= $1::timestamptz
           RETURNING title, number, created_by, to_char(expires_on, 'DD/MM/YYYY') AS day`,
          [minutes(now(), 30 * DAY)],
        );
        for (const record of due)
          await core.notifications.send(sql, record.created_by, {
            title: `«${record.title}» caduca el ${record.day}`,
            body: `Expediente ${record.number}`,
          });
        return due.length;
      });
    },
  };
}
export type Cloud = ReturnType<typeof createCloud>;
