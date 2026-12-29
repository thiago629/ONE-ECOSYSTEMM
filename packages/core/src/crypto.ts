import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { CoreError } from './errors.ts';

const derive = promisify(argon2);
const cost = { parallelism: 1, tagLength: 32, memory: 19_456, passes: 2 };

const hashWith = (password: string, nonce: Buffer): Promise<Buffer> =>
  derive('argon2id', { ...cost, message: password.normalize('NFC'), nonce });

export async function hashPassword(password: unknown): Promise<string> {
  if (typeof password !== 'string' || password.length < 12 || password.length > 200)
    throw new CoreError('INVALID_INPUT', 'La contraseña debe tener entre 12 y 200 caracteres.');
  const nonce = randomBytes(16);
  return `argon2id$${nonce.toString('hex')}$${(await hashWith(password, nonce)).toString('hex')}`;
}

/** Sin cuenta también calcula: así el tiempo de respuesta no delata si el correo existe. */
export async function checkPassword(password: unknown, stored: string | null): Promise<boolean> {
  const [, nonce, tag] = (stored ?? `x$${'0'.repeat(32)}$${'0'.repeat(64)}`).split('$');
  const input = typeof password === 'string' ? password.slice(0, 201) : '';
  const actual = await hashWith(input, Buffer.from(nonce ?? '', 'hex'));
  return timingSafeEqual(actual, Buffer.from(tag ?? '', 'hex')) && stored !== null;
}

export const newToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: unknown): string =>
  createHash('sha256').update(String(token)).digest('hex');
