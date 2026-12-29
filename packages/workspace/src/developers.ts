import { type Actor, audit, type Core, hashToken, newToken, notFound, text, uuid } from '@one/core';

export function createDevelopers({ access, db }: Core) {
  return {
    /** El secreto solo se devuelve aquí; después no se puede recuperar. */
    createKey: (actor: Actor, org: string, name: unknown) =>
      access.run(actor, org, 'developer.manage', async (sql) => {
        const secret = `one_${newToken()}`;
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.api_keys(organization_id, name, hint, hash, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, text(name, 'Nombre', 60), secret.slice(-4), hashToken(secret), actor.userId],
        );
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'api_key.created',
          target: row?.id ?? '',
        });
        return { id: row?.id ?? '', secret };
      }),

    listKeys: (actor: Actor, org: string) =>
      access.run(actor, org, 'developer.manage', (sql) =>
        sql<{ id: string; name: string; hint: string }>(
          'SELECT id, name, hint FROM workspace.api_keys WHERE NOT revoked ORDER BY name',
        ),
      ),

    revokeKey: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'developer.manage', async (sql) => {
        const rows = await sql(
          'UPDATE workspace.api_keys SET revoked = true WHERE id = $1 AND NOT revoked RETURNING id',
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
        await audit(sql, { actor: actor.userId, org, action: 'api_key.revoked', target: id });
      }),

    /** La clave actúa en nombre de quien la creó: nunca puede más que esa persona. */
    async authenticate(secret: unknown): Promise<{ actor: Actor; organizationId: string } | null> {
      const [row] = await db.system((sql) =>
        sql(
          `SELECT k.organization_id, u.id, u.email, u.name FROM workspace.api_keys k
           JOIN core.users u ON u.id = k.created_by AND u.status = 'active'
           JOIN core.members m ON m.organization_id = k.organization_id AND m.user_id = u.id
           WHERE k.hash = $1 AND NOT k.revoked`,
          [hashToken(secret)],
        ),
      );
      if (!row) return null;
      return {
        organizationId: row.organization_id,
        actor: { userId: row.id, sessionId: '', email: row.email, name: row.name, isAdmin: false },
      };
    },
  };
}
