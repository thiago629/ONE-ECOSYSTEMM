const statuses = {
  INVALID_INPUT: 400,
  INVALID_TOKEN: 400,
  INVALID_LOGIN: 401,
  CODE_REQUIRED: 401,
  UNAUTHENTICATED: 401,
  NOT_ENTITLED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  QUOTA_EXCEEDED: 429,
  RATE_LIMITED: 429,
} as const;

/** Error esperado: su mensaje puede mostrarse al usuario. */
export class CoreError extends Error {
  override name = 'CoreError';
  readonly code: keyof typeof statuses;
  readonly status: number;
  constructor(code: keyof typeof statuses, message: string) {
    super(message);
    this.code = code;
    this.status = statuses[code];
  }
}

export const notFound = () => new CoreError('NOT_FOUND', 'No existe o no tienes acceso.');
export const forbidden = () => new CoreError('FORBIDDEN', 'No tienes permiso para hacer esto.');

export function text(value: unknown, field: string, max = 200, min = 1): string {
  const clean = typeof value === 'string' ? value.normalize('NFC').trim() : '';
  if (clean.length < min || clean.length > max)
    throw new CoreError('INVALID_INPUT', `${field}: escribe entre ${min} y ${max} caracteres.`);
  return clean;
}

/** Un identificador mal escrito se trata igual que uno que no existe. */
export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))
    throw notFound();
  return value;
}

export function email(value: unknown): string {
  const clean = typeof value === 'string' ? value.normalize('NFC').trim().toLowerCase() : '';
  if (clean.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(clean))
    throw new CoreError('INVALID_INPUT', 'Escribe un correo válido.');
  return clean;
}
