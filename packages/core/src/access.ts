import type { Database, Sql } from '@one/database';
import { forbidden, notFound, uuid } from './errors.ts';
import type { Actor } from './shared.ts';

export interface Membership {
  role: string;
  rank: number;
}

export function createAccess(db: Database) {
  return {
    /**
     * Única puerta a los datos de una organización: comprueba pertenencia y permiso,
     * y ejecuta el trabajo con la seguridad por filas activada.
     */
    async run<T>(
      actor: Actor,
      organizationId: string,
      permission: string,
      work: (sql: Sql, me: Membership) => Promise<T>,
    ): Promise<T> {
      return db.as({ userId: actor.userId, organizationId: uuid(organizationId) }, async (sql) => {
        const [me] = await sql(
          `SELECT m.role, r.rank, EXISTS (
             SELECT 1 FROM core.role_permissions p WHERE p.role = m.role AND p.permission = $2
           ) AS allowed
           FROM core.members m JOIN core.roles r ON r.name = m.role WHERE m.user_id = $1`,
          [actor.userId, permission],
        );
        if (!me) throw notFound();
        if (!me.allowed) throw forbidden();
        return work(sql, { role: me.role, rank: me.rank });
      });
    },
  };
}
export type Access = ReturnType<typeof createAccess>;
