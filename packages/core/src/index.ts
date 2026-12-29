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

export { hashToken, newToken } from './crypto.ts';
export { CoreError, forbidden, notFound, text, uuid } from './errors.ts';
export type { CoreEvent, EventHandler } from './events.ts';
export { type Actor, audit, DAY, type Mail, minutes } from './shared.ts';

export const coreMigrations: Migration[] = ['001_core', '002_preferences', '003_second_factor'].map(
  (id) => ({
    id: `core/${id}`,
    sql: readFileSync(join(import.meta.dirname, `../migrations/${id}.sql`), 'utf8'),
  }),
);

export function createCore(options: {
  db: Database;
  mailer: (mail: Mail) => Promise<void>;
  now?: () => Date;
}) {
  const deps: Deps = { now: () => new Date(), ...options };
  const access = createAccess(deps.db);
  const events = createEvents(deps);
  const accounts = createAccounts(deps);
  return {
    db: deps.db,
    now: deps.now,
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
