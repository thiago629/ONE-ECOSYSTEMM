import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const PREFIX = 'v1.';
const wrong = () => new Error('Dato dañado o clave de cifrado incorrecta');

/**
 * Cifra con AES-256-GCM los secretos que hay que volver a leer. `context` dice de quién es el dato:
 * si alguien lo copia a otra fila, no se abre. Sin clave guarda tal cual; solo es para pruebas.
 * `previous` es la clave anterior: solo sirve para abrir mientras se cambia.
 */
export function createVault(key?: Buffer, previous?: Buffer) {
  if ((key && key.length !== 32) || (previous && previous.length !== 32))
    throw new Error('La clave de cifrado debe tener 32 bytes');
  // Una clave propia, derivada: la de los archivos no se reutiliza para otra cosa.
  const derive = (from: Buffer) =>
    Buffer.from(hkdfSync('sha256', from, '', 'one/base-de-datos', 32));
  const secret = key && derive(key);
  const older = previous && derive(previous);
  const sealBytes = (data: Buffer, context: string): Buffer => {
    if (!secret) return data;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', secret, iv).setAAD(Buffer.from(context));
    const body = Buffer.concat([cipher.update(data), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  };
  const openWith = (secret: Buffer | undefined, data: Buffer, context: string): Buffer => {
    if (!secret) throw wrong();
    try {
      const decipher = createDecipheriv('aes-256-gcm', secret, data.subarray(0, 12), {
        authTagLength: 16,
      });
      decipher.setAAD(Buffer.from(context)).setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    } catch {
      throw wrong();
    }
  };
  const openBytes = (data: Buffer, context: string): Buffer => {
    try {
      return openWith(secret, data, context);
    } catch (error) {
      if (!older) throw error;
      return openWith(older, data, context);
    }
  };
  const seal = (plain: string, context: string): string =>
    secret ? PREFIX + sealBytes(Buffer.from(plain), context).toString('base64') : plain;
  const raw = (stored: string) => Buffer.from(stored.slice(PREFIX.length), 'base64');
  return {
    active: secret !== undefined,
    sealBytes,
    openBytes,
    sealed: (stored: string): boolean => stored.startsWith(PREFIX),
    seal,
    /** Lo guardado, cerrado con la clave de ahora. `null` si ya lo estaba. */
    renew(stored: string, context: string): string | null {
      if (!secret) return null;
      if (!stored.startsWith(PREFIX)) return seal(stored, context);
      try {
        openWith(secret, raw(stored), context);
        return null;
      } catch {
        return seal(openWith(older, raw(stored), context).toString(), context);
      }
    },
    /** Lo guardado antes de existir la caja fuerte se devuelve igual. */
    open: (stored: string, context: string): string =>
      stored.startsWith(PREFIX) ? openBytes(raw(stored), context).toString() : stored,
  };
}
export type Vault = ReturnType<typeof createVault>;
