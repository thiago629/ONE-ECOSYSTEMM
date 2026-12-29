import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createVault, type Vault } from '@one/core';
import type { Database } from '@one/database';

const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex');
interface Manifest {
  database: string;
  /** Las copias antiguas no lo llevan: su base va sin cifrar. */
  encrypted?: boolean;
  files: { key: string; sha256: string }[];
}

/**
 * Guarda la base de datos y los archivos, cifrados. La clave de cifrado NO se copia:
 * guárdala aparte o los archivos no se podrán abrir.
 */
export async function backup(
  db: Database,
  files: string,
  target: string,
  now: Date,
  vault?: Vault,
): Promise<string> {
  const name = now.toISOString().replace(/[:.]/g, '-');
  const folder = join(target, name);
  await mkdir(folder, { recursive: true });
  // Primero la base: todo archivo que mencione ya existe en el disco.
  const plain = await db.dump();
  const dump = vault?.active ? vault.sealBytes(plain, 'copia') : plain;
  await writeFile(join(folder, 'database.tar.gz'), dump);
  const manifest: Manifest = {
    database: sha(dump),
    encrypted: vault?.active ?? false,
    files: [],
  };
  for (const org of await readdir(files).catch(() => [])) {
    for (const file of await readdir(join(files, org))) {
      if (!/^[0-9a-f]{64}$/.test(file)) continue;
      const key = `${org}/${file}`;
      const data = await readFile(join(files, key));
      const sha256 = sha(data);
      // Se guardan una sola vez y se comparten entre copias.
      const saved = join(target, 'files', sha256);
      await mkdir(dirname(saved), { recursive: true });
      await writeFile(saved, data, { flag: 'wx' }).catch((error) => {
        if (error.code !== 'EEXIST') throw error;
      });
      manifest.files.push({ key, sha256 });
    }
  }
  // El índice se escribe al final: sin él, la copia no se da por buena.
  await writeFile(join(folder, 'manifest.tmp'), JSON.stringify(manifest));
  await rename(join(folder, 'manifest.tmp'), join(folder, 'manifest.json'));
  return name;
}

/** Comprueba cada archivo y restaura en una carpeta vacía; nunca encima de datos existentes. */
export async function restore(
  target: string,
  name: string,
  destination: string,
  vault?: Vault,
): Promise<{ database: Buffer }> {
  if ((await readdir(destination).catch(() => [])).length > 0)
    throw new Error('La carpeta de destino debe estar vacía');
  const manifest: Manifest = JSON.parse(
    await readFile(join(target, name, 'manifest.json'), 'utf8'),
  );
  const saved = await readFile(join(target, name, 'database.tar.gz'));
  if (sha(saved) !== manifest.database) throw new Error('La copia de la base de datos está dañada');
  const database = manifest.encrypted ? (vault ?? createVault()).openBytes(saved, 'copia') : saved;
  for (const { key, sha256 } of manifest.files) {
    const source = join(target, 'files', sha256);
    if (sha(await readFile(source)) !== sha256) throw new Error(`La copia de ${key} está dañada`);
    await mkdir(dirname(join(destination, key)), { recursive: true });
    await copyFile(source, join(destination, key));
  }
  return { database };
}

/** Momento de la última copia completa; 0 si no hay ninguna. */
export async function lastBackupTime(target: string): Promise<number> {
  const times = await Promise.all(
    (await readdir(target).catch(() => [])).map((name) =>
      stat(join(target, name, 'manifest.json')).then(
        (file) => file.mtimeMs,
        () => 0,
      ),
    ),
  );
  return Math.max(0, ...times);
}

/** Conserva las últimas `keep` copias y la primera de cada mes. No toca nada que no haya hecho ella. */
export async function rotate(target: string, keep = 14): Promise<number> {
  const copies: string[] = [];
  for (const name of (await readdir(target).catch(() => [])).sort())
    if (
      /^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(name) &&
      (await stat(join(target, name, 'manifest.json')).catch(() => null))
    )
      copies.push(name);
  const recent = new Set(copies.slice(-keep));
  const months = new Set<string>();
  const old = copies.filter((name) => {
    const first = !months.has(name.slice(0, 7));
    months.add(name.slice(0, 7));
    return !first && !recent.has(name);
  });
  if (old.length === 0) return 0;
  // Antes de borrar nada se leen todos los índices que quedan: si uno falla, no se borra.
  const used = new Set<string>();
  for (const name of copies.filter((copy) => !old.includes(copy))) {
    const text = await readFile(join(target, name, 'manifest.json'), 'utf8');
    for (const file of (JSON.parse(text) as Manifest).files) used.add(file.sha256);
  }
  for (const name of old) await rm(join(target, name), { recursive: true });
  for (const file of await readdir(join(target, 'files')).catch(() => []))
    if (/^[0-9a-f]{64}$/.test(file) && !used.has(file)) await rm(join(target, 'files', file));
  return old.length;
}
