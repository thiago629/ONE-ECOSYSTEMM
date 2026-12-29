import type { Sql } from '@one/database';
import type { Access } from './access.ts';
import type { createAccounts } from './accounts.ts';
import { CoreError, forbidden, notFound, text, uuid } from './errors.ts';
import type { Events } from './events.ts';
import { type Actor, audit, DAY, type Deps, minutes } from './shared.ts';

export function createNotifications({ db, now }: Deps) {
  return {
    async send(sql: Sql, userId: string, notice: { title: string; body?: string }): Promise<void> {
      await sql(
        'INSERT INTO core.notifications(user_id, title, body, created_at) VALUES ($1, $2, $3, $4)',
        [userId, notice.title, notice.body ?? '', now()],
      );
    },
    list: (actor: Actor) =>
      db.as({ userId: actor.userId }, (sql) =>
        sql<{ id: string; title: string; body: string; createdAt: Date; readAt: Date | null }>(
          'SELECT id, title, body, created_at AS "createdAt", read_at AS "readAt" FROM core.notifications ORDER BY created_at DESC LIMIT 50',
        ),
      ),
    async markRead(actor: Actor, id: string): Promise<void> {
      const rows = await db.as({ userId: actor.userId }, (sql) =>
        sql('UPDATE core.notifications SET read_at = $2 WHERE id = $1 RETURNING id', [
          uuid(id),
          now(),
        ]),
      );
      if (rows.length === 0) throw notFound();
    },
  };
}

export function createAudit(access: Access) {
  return {
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'audit.read', (sql) =>
        sql<{ action: string; actorId: string | null; target: string; occurredAt: Date }>(
          'SELECT action, actor_id AS "actorId", target, occurred_at AS "occurredAt" FROM core.audit_events ORDER BY id DESC LIMIT 100',
        ),
      ),
  };
}

const MAX_FILE = 5_000_000;
/** Se fía del contenido, no de la extensión ni del tipo que diga el navegador. */
function detectType(data: Buffer): string | undefined {
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp';
  if (data.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return undefined;
}

export function createFiles(access: Access) {
  return {
    async upload(
      actor: Actor,
      org: string,
      file: { name: unknown; data: Buffer },
    ): Promise<{ id: string }> {
      const name = text(String(file.name).split(/[\\/]/).at(-1), 'Nombre del archivo', 120).replace(
        /[^\p{L}\p{N}._ -]/gu,
        '_',
      );
      const type = detectType(file.data);
      if (!type)
        throw new CoreError(
          'INVALID_INPUT',
          'Solo se admiten imágenes PNG, JPG o WebP y documentos PDF.',
        );
      if (file.data.length > MAX_FILE)
        throw new CoreError('INVALID_INPUT', 'El archivo no puede superar 5 MB.');
      return access.run(actor, org, 'files.write', async (sql) => {
        const [row] = await sql(
          'INSERT INTO core.files(organization_id, name, type, data, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, name, type, file.data, actor.userId],
        );
        return { id: row?.id };
      });
    },
    read: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'files.read', async (sql) => {
        const [file] = await sql<{ name: string; type: string; data: Uint8Array }>(
          'SELECT name, type, data FROM core.files WHERE id = $1',
          [uuid(id)],
        );
        if (!file) throw notFound();
        return file;
      }),
  };
}

export function createPrivacy(
  { db, now }: Deps,
  accounts: ReturnType<typeof createAccounts>,
  events: Events,
) {
  return {
    exportData: (actor: Actor) =>
      db.system(async (sql) => {
        const mine = (query: string) => sql(query, [actor.userId]);
        const [account] = await mine(
          'SELECT id, email, name, status, created_at FROM core.users WHERE id = $1',
        );
        await audit(sql, { actor: actor.userId, action: 'privacy.exported' });
        return {
          account,
          organizations: await mine(
            'SELECT o.id, o.name, m.role, m.joined_at FROM core.members m JOIN core.organizations o ON o.id = m.organization_id WHERE m.user_id = $1',
          ),
          sessions: await mine(
            'SELECT user_agent, created_at, expires_at FROM core.sessions WHERE user_id = $1',
          ),
          notifications: await mine(
            'SELECT title, body, created_at FROM core.notifications WHERE user_id = $1',
          ),
          activity: await mine(
            'SELECT action, occurred_at FROM core.audit_events WHERE actor_id = $1 ORDER BY id',
          ),
        };
      }),

    async requestDeletion(actor: Actor, password: unknown): Promise<void> {
      await accounts.confirmPassword(actor, password);
      await db.system(async (sql) => {
        const blocked = await sql(
          `SELECT 1 FROM core.members me JOIN core.members other USING (organization_id)
           WHERE me.user_id = $1 AND me.role = 'owner' AND other.user_id <> $1 LIMIT 1`,
          [actor.userId],
        );
        if (blocked.length > 0)
          throw new CoreError(
            'CONFLICT',
            'Tienes una organización con más personas. Cede antes la propiedad.',
          );
        await sql(
          "UPDATE core.users SET status = 'deletion_requested', delete_after = $2 WHERE id = $1",
          [actor.userId, minutes(now(), 30 * DAY)],
        );
        await sql('DELETE FROM core.sessions WHERE user_id = $1', [actor.userId]);
        await audit(sql, { actor: actor.userId, action: 'account.deletion_requested' });
      });
    },

    /** Anonimiza las cuentas cuyo plazo ha pasado. La auditoría conserva solo el identificador. */
    async purge(): Promise<number> {
      return db.system(async (sql) => {
        const due = await sql(
          "SELECT id, email FROM core.users WHERE status = 'deletion_requested' AND delete_after <= $1",
          [now()],
        );
        for (const { id, email } of due) {
          await sql(
            "UPDATE core.organizations SET status = 'deleted', name = 'Eliminada' WHERE id IN (SELECT organization_id FROM core.members WHERE user_id = $1 AND role = 'owner')",
            [id],
          );
          await sql('DELETE FROM core.members WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.notifications WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.preferences WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.tokens WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.recovery_codes WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.devices WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.second_factors WHERE user_id = $1', [id]);
          await sql('DELETE FROM core.invitations WHERE email = $1', [email]);
          await sql(
            "UPDATE core.users SET status = 'deleted', email = 'eliminada-' || id, name = 'Cuenta eliminada', password_hash = NULL, is_admin = false WHERE id = $1",
            [id],
          );
          await audit(sql, { action: 'account.deleted', target: id });
          await events.emit(sql, 'account.deleted', { userId: id });
        }
        return due.length;
      });
    },
  };
}

export function createAdmin({ db }: Deps) {
  async function change(actor: Actor, action: string, id: string, query: string): Promise<void> {
    if (!actor.isAdmin) throw forbidden();
    await db.system(async (sql) => {
      const rows = await sql(`${query} RETURNING id`, [uuid(id)]);
      if (rows.length === 0) throw notFound();
      if (action === 'admin.user_suspended')
        await sql('DELETE FROM core.sessions WHERE user_id = $1', [id]);
      await audit(sql, { actor: actor.userId, action, target: id });
    });
  }
  return {
    suspendUser: (actor: Actor, id: string) =>
      change(
        actor,
        'admin.user_suspended',
        id,
        "UPDATE core.users SET status = 'suspended' WHERE id = $1 AND status = 'active'",
      ),
    reactivateUser: (actor: Actor, id: string) =>
      change(
        actor,
        'admin.user_reactivated',
        id,
        "UPDATE core.users SET status = 'active' WHERE id = $1 AND status = 'suspended'",
      ),
    suspendOrg: (actor: Actor, id: string) =>
      change(
        actor,
        'admin.org_suspended',
        id,
        "UPDATE core.organizations SET status = 'suspended' WHERE id = $1 AND status = 'active'",
      ),
    reactivateOrg: (actor: Actor, id: string) =>
      change(
        actor,
        'admin.org_reactivated',
        id,
        "UPDATE core.organizations SET status = 'active' WHERE id = $1 AND status = 'suspended'",
      ),
    async overview(actor: Actor) {
      if (!actor.isAdmin) throw forbidden();
      return db.system(async (sql) => {
        await audit(sql, { actor: actor.userId, action: 'admin.overview_viewed' });
        return {
          organizations: await sql(
            `SELECT o.id, o.name, o.status, count(m.*)::int AS members FROM core.organizations o
             LEFT JOIN core.members m ON m.organization_id = o.id GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100`,
          ),
          plans: await sql('SELECT id, name, product_id AS product FROM core.plans ORDER BY id'),
          events: await sql(
            'SELECT status, count(*)::int AS total FROM core.events GROUP BY status',
          ),
        };
      });
    },
  };
}
