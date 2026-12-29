import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

/** Almacén de contenidos. Cambiar de proveedor es escribir otro objeto con estas cuatro funciones. */
export interface BlobStore {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  list(): Promise<{ key: string; modifiedAt: Date }[]>;
}

/** Disco local con cifrado AES-256-GCM. La clave del objeto se autentica: no se pueden intercambiar archivos. */
export function localStore(
  directory: string,
  secret: Buffer,
  previous?: Buffer,
): BlobStore & { renew(): Promise<number> } {
  if (secret.length !== 32 || (previous && previous.length !== 32))
    throw new Error('La clave de cifrado debe tener 32 bytes');
  const path = (key: string): string => {
    if (!/^[0-9a-f-]{36}\/[0-9a-f]{64}$/.test(key)) throw new Error('Clave de archivo no válida');
    return join(directory, key);
  };
  const open = (key: string, raw: Buffer, secret: Buffer): Buffer => {
    try {
      const decipher = createDecipheriv('aes-256-gcm', secret, raw.subarray(0, 12), {
        authTagLength: 16,
      });
      decipher.setAAD(Buffer.from(key)).setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    } catch {
      throw new Error('El archivo guardado está dañado o la clave de cifrado no es la correcta');
    }
  };
  /** El contenido y si estaba cerrado con la clave anterior. */
  const read = async (key: string): Promise<{ data: Buffer; old: boolean }> => {
    const raw = await readFile(path(key));
    try {
      return { data: open(key, raw, secret), old: false };
    } catch (error) {
      if (!previous) throw error;
      return { data: open(key, raw, previous), old: true };
    }
  };
  const store: BlobStore = {
    async put(key, data) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', secret, iv).setAAD(Buffer.from(key));
      const body = Buffer.concat([cipher.update(data), cipher.final()]);
      await mkdir(dirname(path(key)), { recursive: true });
      // Escribir aparte y renombrar evita dejar un archivo a medias si se corta la luz.
      const temporary = `${path(key)}.${randomBytes(4).toString('hex')}`;
      await writeFile(temporary, Buffer.concat([iv, cipher.getAuthTag(), body]));
      for (let attempt = 1; ; attempt++) {
        try {
          return await rename(temporary, path(key));
        } catch (error) {
          // Windows no deja reemplazar un archivo que otra petición tiene abierto: dura un instante.
          const { code = '' } = error as { code?: string };
          if (attempt === 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(code)) {
            await rm(temporary, { force: true });
            throw error;
          }
          await setTimeout(attempt * 10);
        }
      }
    },
    get: async (key) => (await read(key)).data,
    remove: (key) => rm(path(key), { force: true }),
    async list() {
      const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(
        () => [],
      );
      return Promise.all(
        entries
          .filter((entry) => entry.isFile() && /^[0-9a-f]{64}$/.test(entry.name))
          .map(async (entry) => ({
            key: `${entry.parentPath.split(/[\\/]/).at(-1)}/${entry.name}`,
            modifiedAt: (await stat(join(entry.parentPath, entry.name))).mtime,
          })),
      );
    },
  };
  return {
    ...store,
    /** Vuelve a cerrar con la clave de ahora lo que tuviera la anterior. Se puede repetir si se corta. */
    async renew() {
      let renewed = 0;
      for (const { key } of await store.list()) {
        const { data, old } = await read(key);
        if (!old) continue;
        await store.put(key, data);
        renewed++;
      }
      return renewed;
    },
  };
}
