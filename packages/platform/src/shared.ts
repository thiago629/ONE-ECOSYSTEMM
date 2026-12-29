import { type Actor, type Core, CoreError } from '@one/core';
import type { Sql } from '@one/database';

export const invalid = (message: string) => new CoreError('INVALID_INPUT', message);
export const EVENTS = [
  'task.created',
  'task.done',
  'note.created',
  'appointment.created',
  'contact.created',
  'deal.created',
  'deal.won',
  'file.created',
  'record.created',
  'repair.created',
] as const;

export function oneOf<T extends string>(value: unknown, options: readonly T[], field: string): T {
  const found = options.find((option) => option === value);
  if (!found) throw invalid(`${field}: elige una opción de la lista.`);
  return found;
}
export function whole(value: unknown, field: string, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max)
    throw invalid(`${field}: escribe un número entero entre ${min} y ${max}.`);
  return number;
}
export const optional = (value: unknown): unknown => value ?? '';
/** Tope por organización, para que nadie llene la base sin querer. Los nombres son siempre fijos. */
export async function room(sql: Sql, table: string, max: number): Promise<void> {
  const [row] = await sql(`SELECT count(*)::int AS n FROM platform.${table}`);
  if (row?.n >= max) throw new CoreError('QUOTA_EXCEEDED', `Has llegado al máximo de ${max}.`);
}
export const systemActor = async (core: Core, userId: string): Promise<Actor | undefined> => {
  const [user] = await core.db.system((sql) =>
    sql("SELECT email, name FROM core.users WHERE id = $1 AND status = 'active'", [userId]),
  );
  // Nunca como administración: la regla puede solo lo que pueda su autor en su organización.
  return user && { userId, sessionId: '', email: user.email, name: user.name, isAdmin: false };
};
