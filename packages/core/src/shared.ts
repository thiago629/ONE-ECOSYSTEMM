import type { Database, Sql } from '@one/database';
import type { Vault } from './vault.ts';

export interface Actor {
  userId: string;
  sessionId: string;
  email: string;
  name: string;
  isAdmin: boolean;
}
export interface Mail {
  to: string;
  template: 'verify' | 'recover' | 'already-registered' | 'invite';
  token?: string;
}
export interface Deps {
  db: Database;
  mailer: (mail: Mail) => Promise<void>;
  now: () => Date;
  vault: Vault;
}

export const minutes = (from: Date, amount: number): Date =>
  new Date(from.getTime() + amount * 60_000);
export const DAY = 60 * 24;

export async function audit(
  sql: Sql,
  entry: { actor?: string; org?: string; action: string; target?: string },
): Promise<void> {
  await sql(
    'INSERT INTO core.audit_events(actor_id, organization_id, action, target) VALUES ($1, $2, $3, $4)',
    [entry.actor ?? null, entry.org ?? null, entry.action, entry.target ?? ''],
  );
}
