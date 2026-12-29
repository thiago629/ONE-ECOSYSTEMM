import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database, Migration } from '@one/database';
import { createAccess } from './access.ts';
import { createAccounts } from './accounts.ts';
import { createBilling } from './billing.ts';
import { createEvents } from './events.ts';
import { createOrgs } from './orgs.ts';
import { createPreferences } from './preferences.ts';
import {
  createAdmin,
  createAudit,
  createFiles,
  createNotifications,
  createPrivacy,
} from './services.ts';
import type { Deps, Mail } from './shared.ts';
import { createVault } from './vault.ts';

export { hashPassword, hashToken, newToken } from './crypto.ts';
export { CoreError, forbidden, notFound, text, uuid } from './errors.ts';
export type { CoreEvent, EventHandler } from './events.ts';
export { type Actor, audit, DAY, type Mail, minutes } from './shared.ts';
export { createVault, type Vault } from './vault.ts';

export const coreMigrations: Migration[] = [
  '001_core',
  '002_preferences',
  '003_second_factor',
  '004_devices',
  '005_registration',
].map((id) => ({
  id: `core/${id}`,
  sql: readFileSync(join(import.meta.dirname, `../migrations/${id}.sql`), 'utf8'),
}));

export function createCore(options: {
  db: Database;
  mailer: (mail: Mail) => Promise<void>;
  now?: () => Date;
  /** 32 bytes. Cifra los secretos que se guardan en la base. */
  key?: Buffer;
  /** La clave anterior, mientras se cambia por la nueva. */
  previousKey?: Buffer;
}) {
  const { key, previousKey, ...given } = options;
  const deps: Deps = { now: () => new Date(), ...given, vault: createVault(key, previousKey) };
  const access = createAccess(deps.db);
  const events = createEvents(deps);
  const accounts = createAccounts(deps);
  return {
    db: deps.db,
    now: deps.now,
    vault: deps.vault,
    access,
    accounts,
    events,
    orgs: createOrgs(deps, access, events),
    billing: createBilling(deps, access),
    notifications: createNotifications(deps),
    preferences: createPreferences(deps),
    audit: createAudit(access),
    files: createFiles(access),
    privacy: createPrivacy(deps, accounts, events),
    admin: createAdmin(deps),
  };
}
export type Core = ReturnType<typeof createCore>;
