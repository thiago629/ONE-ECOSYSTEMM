import { createHash } from 'node:crypto';
import { chmodSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

// biome-ignore lint/suspicious/noExplicitAny: las filas dependen de cada consulta
export type Row = Record<string, any>;
export type Sql = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;
export interface Scope {
  userId?: string;
  organizationId?: string;
}

/**
 * `as` usa un rol sin privilegios, sujeto a la seguridad por filas: es la vía normal.
 * `system` se la salta: solo para cuentas, tareas internas y migraciones.
 * No llames a la base de datos dentro de otra transacción: usa el `sql` que recibes.
 */
export interface Database {
  as<T>(scope: Scope, work: (sql: Sql) => Promise<T>): Promise<T>;
  system<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  script(text: string, after: (sql: Sql) => Promise<void>): Promise<void>;
  /** Copia completa y coherente, comprimida. */
  dump(): Promise<Buffer>;
  close(): Promise<void>;
}

/**
 * Windows marca muchas carpetas como «solo lectura» sin que lo sean. PGlite se lo cree y, tras un
 * corte, no puede quitar su archivo de bloqueo ni arrancar.
 */
function clearReadOnly(directory: string): void {
  if (process.platform !== 'win32' || !existsSync(directory)) return;
  chmodSync(directory, 0o777);
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true }))
    if (entry.isDirectory()) chmodSync(join(entry.parentPath, entry.name), 0o777);
}

/** Sin carpeta, la base vive en memoria. `copy` es el resultado de `dump` y exige una carpeta nueva. */
export async function openDatabase(directory?: string, copy?: Buffer): Promise<Database> {
  if (directory) clearReadOnly(directory);
  const pg = await PGlite.create({
    ...(directory ? { dataDir: directory } : {}),
    ...(copy ? { loadDataDir: new Blob([new Uint8Array(copy)]) } : {}),
  });
  const sqlFor =
    (tx: Transaction): Sql =>
    async <T>(text: string, params: unknown[] = []) =>
      (await tx.query<T>(text, params)).rows;

  return {
    as: (scope, work) =>
      pg.transaction(async (tx) => {
        await tx.query(
          "SELECT set_config('app.user_id', $1, true), set_config('app.organization_id', $2, true)",
          [scope.userId ?? '', scope.organizationId ?? ''],
        );
        await tx.exec('SET LOCAL ROLE one_app');
        return work(sqlFor(tx));
      }),
    system: (work) => pg.transaction((tx) => work(sqlFor(tx))),
    script: (text, after) =>
      pg.transaction(async (tx) => {
        await tx.exec(text);
        await after(sqlFor(tx));
      }),
    dump: async () => Buffer.from(await (await pg.dumpDataDir('gzip')).arrayBuffer()),
    close: () => pg.close(),
  };
}

export interface Migration {
  id: string;
  sql: string;
}

export async function migrate(db: Database, migrations: Migration[]): Promise<string[]> {
  await db.system((sql) =>
    sql(
      'CREATE TABLE IF NOT EXISTS public.migrations(id text PRIMARY KEY, checksum text NOT NULL)',
    ),
  );
  const rows = await db.system((sql) => sql('SELECT id, checksum FROM public.migrations'));
  const applied = new Map(rows.map((row) => [row.id, row.checksum]));
  const done: string[] = [];
  for (const { id, sql: text } of migrations) {
    const checksum = createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');
    const previous = applied.get(id);
    if (previous === checksum) continue;
    if (previous) throw new Error(`La migración ${id} fue modificada después de aplicarse`);
    await db.script(text, async (sql) => {
      await sql('INSERT INTO public.migrations VALUES ($1, $2)', [id, checksum]);
    });
    done.push(id);
  }
  return done;
}
