import type { Sql } from '@one/database';
import type { Access } from './access.ts';
import { hashToken, newToken } from './crypto.ts';
import { CoreError, email as cleanEmail, forbidden, notFound, text, uuid } from './errors.ts';
import type { Events } from './events.ts';
import { type Actor, audit, DAY, type Deps, minutes } from './shared.ts';

const conflict = (message: string) => new CoreError('CONFLICT', message);

export function createOrgs({ db, mailer, now }: Deps, access: Access, events: Events) {
  async function record(sql: Sql, actor: Actor, org: string, action: string, target = '') {
    await audit(sql, { actor: actor.userId, org, action, target });
    await events.emit(sql, action, { organizationId: org, target });
  }
  async function rankOf(sql: Sql, role: unknown): Promise<number> {
    const [row] = await sql("SELECT rank FROM core.roles WHERE name = $1 AND name <> 'owner'", [
      String(role),
    ]);
    if (!row) throw new CoreError('INVALID_INPUT', 'Ese rol no se puede asignar.');
    return row.rank;
  }
  async function memberRank(sql: Sql, userId: string): Promise<number> {
    const [row] = await sql(
      'SELECT r.rank FROM core.members m JOIN core.roles r ON r.name = m.role WHERE m.user_id = $1',
      [uuid(userId)],
    );
    if (!row) throw notFound();
    return row.rank;
  }

  return {
    async create(actor: Actor, input: { name: unknown }): Promise<{ id: string }> {
      const name = text(input.name, 'Nombre', 80);
      return db.system(async (sql) => {
        const [count] = await sql(
          "SELECT count(*)::int AS n FROM core.members WHERE user_id = $1 AND role = 'owner'",
          [actor.userId],
        );
        if (count?.n >= 10) throw conflict('Puedes tener 10 organizaciones como máximo.');
        const [org] = await sql(
          'INSERT INTO core.organizations(name, created_at) VALUES ($1, $2) RETURNING id',
          [name, now()],
        );
        await sql("INSERT INTO core.members VALUES ($1, $2, 'owner', $3)", [
          org?.id,
          actor.userId,
          now(),
        ]);
        await record(sql, actor, org?.id, 'organization.created');
        return { id: org?.id };
      });
    },

    list: (actor: Actor) =>
      db.system((sql) =>
        sql<{ id: string; name: string; role: string }>(
          `SELECT o.id, o.name, m.role FROM core.organizations o JOIN core.members m ON m.organization_id = o.id
           WHERE m.user_id = $1 AND o.status = 'active' ORDER BY o.name`,
          [actor.userId],
        ),
      ),

    get: (actor: Actor, org: string) =>
      access.run(actor, org, 'org.read', async (sql, me) => {
        const [row] = await sql(
          'SELECT id, name, created_at AS "createdAt" FROM core.organizations',
        );
        const permissions = await sql(
          'SELECT permission FROM core.role_permissions WHERE role = $1',
          [me.role],
        );
        return {
          id: row?.id,
          name: row?.name,
          role: me.role,
          permissions: permissions.map((p) => p.permission),
        };
      }),

    async rename(actor: Actor, org: string, name: unknown): Promise<void> {
      const clean = text(name, 'Nombre', 80);
      await access.run(actor, org, 'org.update', async (sql) => {
        await sql('UPDATE core.organizations SET name = $1', [clean]);
        await record(sql, actor, org, 'organization.updated');
      });
    },

    members: (actor: Actor, org: string) =>
      access.run(actor, org, 'members.read', async (sql) => ({
        members: await sql(
          `SELECT m.user_id AS "userId", n.name, n.email, m.role FROM core.members m
           JOIN core.member_names() n ON n.user_id = m.user_id ORDER BY m.joined_at`,
        ),
        invitations: await sql(
          'SELECT id, email, role, expires_at AS "expiresAt" FROM core.invitations WHERE expires_at > $1',
          [now()],
        ),
      })),

    async invite(
      actor: Actor,
      org: string,
      input: { email: unknown; role: unknown },
    ): Promise<{ id: string }> {
      const email = cleanEmail(input.email);
      const token = newToken();
      const id = await access.run(actor, org, 'members.manage', async (sql, me) => {
        if ((await rankOf(sql, input.role)) >= me.rank) throw forbidden();
        const known = await sql('SELECT 1 FROM core.member_names() WHERE email = $1', [email]);
        if (known.length > 0) throw conflict('Esa persona ya está en la organización.');
        await sql('DELETE FROM core.invitations WHERE email = $1', [email]);
        const [row] = await sql(
          'INSERT INTO core.invitations(organization_id, email, role, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, email, input.role, hashToken(token), minutes(now(), 7 * DAY)],
        );
        await record(sql, actor, org, 'member.invited', row?.id);
        return row?.id as string;
      });
      await mailer({ to: email, template: 'invite', token });
      return { id };
    },

    async cancelInvitation(actor: Actor, org: string, id: string): Promise<void> {
      await access.run(actor, org, 'members.manage', async (sql) => {
        const rows = await sql('DELETE FROM core.invitations WHERE id = $1 RETURNING id', [
          uuid(id),
        ]);
        if (rows.length === 0) throw notFound();
        await record(sql, actor, org, 'invitation.canceled', id);
      });
    },

    async accept(actor: Actor, token: unknown): Promise<{ id: string }> {
      return db.system(async (sql) => {
        const [invitation] = await sql(
          `DELETE FROM core.invitations i USING core.organizations o
           WHERE i.token_hash = $1 AND i.email = $2 AND i.expires_at > $3
             AND o.id = i.organization_id AND o.status = 'active'
           RETURNING i.organization_id, i.role`,
          [hashToken(token), actor.email, now()],
        );
        if (!invitation)
          throw new CoreError(
            'INVALID_TOKEN',
            'La invitación no es válida, ha caducado o es para otro correo.',
          );
        const org = invitation.organization_id;
        await sql('INSERT INTO core.members VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [
          org,
          actor.userId,
          invitation.role,
          now(),
        ]);
        await record(sql, actor, org, 'member.joined', actor.userId);
        return { id: org };
      });
    },

    async changeRole(actor: Actor, org: string, userId: string, role: unknown): Promise<void> {
      await access.run(actor, org, 'members.manage', async (sql, me) => {
        if ((await rankOf(sql, role)) >= me.rank || (await memberRank(sql, userId)) >= me.rank)
          throw forbidden();
        await sql('UPDATE core.members SET role = $2 WHERE user_id = $1', [userId, role]);
        await record(sql, actor, org, 'member.role_changed', userId);
      });
    },

    /** Uno mismo puede salir siempre, salvo el propietario. */
    async removeMember(actor: Actor, org: string, userId: string): Promise<void> {
      const leaving = userId === actor.userId;
      await access.run(actor, org, leaving ? 'org.read' : 'members.manage', async (sql, me) => {
        if (leaving && me.role === 'owner')
          throw conflict('Cede antes la propiedad a otra persona.');
        if (!leaving && (await memberRank(sql, userId)) >= me.rank) throw forbidden();
        await record(sql, actor, org, 'member.removed', userId);
        await sql('DELETE FROM core.members WHERE user_id = $1', [userId]);
      });
    },

    async transfer(actor: Actor, org: string, userId: string): Promise<void> {
      await access.run(actor, org, 'org.transfer', async (sql) => {
        await memberRank(sql, userId);
        if (userId === actor.userId) throw conflict('Ya eres la persona propietaria.');
        await sql("UPDATE core.members SET role = 'admin' WHERE user_id = $1", [actor.userId]);
        await sql("UPDATE core.members SET role = 'owner' WHERE user_id = $1", [userId]);
        await record(sql, actor, org, 'organization.transferred', userId);
      });
    },
  };
}
