import type { Sql } from '@one/database';
import type { Access } from './access.ts';
import { CoreError, forbidden, uuid } from './errors.ts';
import { type Actor, audit, DAY, type Deps, minutes } from './shared.ts';

/** Planes, derechos y consumo. No cobra: un administrador activa las suscripciones a mano. */
export function createBilling({ db, now }: Deps, access: Access) {
  const usedThisMonth = async (sql: Sql, org: string, feature: string): Promise<number> => {
    const month = new Date(Date.UTC(now().getUTCFullYear(), now().getUTCMonth(), 1));
    const [row] = await sql(
      'SELECT coalesce(sum(quantity), 0)::int AS used FROM core.usage_records WHERE organization_id = $1 AND feature = $2 AND occurred_at >= $3',
      [org, feature, month],
    );
    return row?.used ?? 0;
  };

  /** Cuota del plan activo; `null` significa sin límite. */
  async function requireFeature(sql: Sql, org: string, feature: string): Promise<number | null> {
    const [row] = await sql(
      `SELECT f.quota::int AS quota FROM core.subscriptions s JOIN core.plan_features f ON f.plan_id = s.plan_id
       WHERE s.organization_id = $1 AND f.feature = $2 AND s.ends_at > $3`,
      [org, feature, now()],
    );
    if (!row) throw new CoreError('NOT_ENTITLED', 'Tu plan no incluye esta función.');
    return row.quota;
  }

  return {
    requireFeature,

    async registerProduct(product: { id: string; name: string }): Promise<void> {
      await db.system((sql) =>
        sql(
          'INSERT INTO core.products(id, name) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET name = $2',
          [product.id, product.name],
        ),
      );
    },

    async definePlan(plan: {
      id: string;
      productId: string;
      name: string;
      features: Record<string, number | null>;
    }): Promise<void> {
      await db.system(async (sql) => {
        await sql(
          'INSERT INTO core.plans VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $3',
          [plan.id, plan.productId, plan.name],
        );
        await sql('DELETE FROM core.plan_features WHERE plan_id = $1', [plan.id]);
        for (const [feature, quota] of Object.entries(plan.features))
          await sql('INSERT INTO core.plan_features VALUES ($1, $2, $3)', [
            plan.id,
            feature,
            quota,
          ]);
      });
    },

    products: () =>
      db.system((sql) => sql('SELECT id, name, status FROM core.products ORDER BY name')),

    async subscribe(actor: Actor, org: string, planId: string, days: number): Promise<void> {
      if (!actor.isAdmin) throw forbidden();
      if (!Number.isInteger(days) || days < 1 || days > 366)
        throw new CoreError('INVALID_INPUT', 'Indica entre 1 y 366 días.');
      await db.system(async (sql) => {
        const rows = await sql(
          `INSERT INTO core.subscriptions(organization_id, product_id, plan_id, ends_at)
           SELECT o.id, p.product_id, p.id, $3 FROM core.plans p, core.organizations o WHERE p.id = $2 AND o.id = $1
           ON CONFLICT (organization_id, product_id) DO UPDATE SET plan_id = excluded.plan_id, ends_at = excluded.ends_at, canceled_at = NULL
           RETURNING plan_id`,
          [uuid(org), planId, minutes(now(), days * DAY)],
        );
        if (rows.length === 0)
          throw new CoreError('NOT_FOUND', 'No existe esa organización o ese plan.');
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'subscription.activated',
          target: planId,
        });
      });
    },

    /** Mientras todo sea gratis, nadie pierde el acceso por el paso del tiempo. */
    renewFree: () =>
      db.system(async (sql) => {
        await sql(
          'UPDATE core.subscriptions SET ends_at = $1 WHERE ends_at < $2 AND canceled_at IS NULL',
          [minutes(now(), 366 * DAY), minutes(now(), 30 * DAY)],
        );
      }),

    overview: (actor: Actor, org: string) =>
      access.run(actor, org, 'billing.read', async (sql) => {
        const plans = await sql(
          `SELECT s.product_id AS product, p.id, p.name, s.ends_at, s.ends_at > $1 AS active
           FROM core.subscriptions s JOIN core.plans p ON p.id = s.plan_id`,
          [now()],
        );
        return Promise.all(
          plans.map(async (plan) => {
            const features = await sql(
              'SELECT feature, quota::int AS quota FROM core.plan_features WHERE plan_id = $1 ORDER BY feature',
              [plan.id],
            );
            return {
              product: plan.product as string,
              plan: plan.name as string,
              endsAt: plan.ends_at as Date,
              active: plan.active as boolean,
              features: await Promise.all(
                features.map(async (f) => ({
                  feature: f.feature,
                  quota: f.quota,
                  used: await usedThisMonth(sql, org, f.feature),
                })),
              ),
            };
          }),
        );
      }),

    /** Llámalo dentro de `access.run`. Repetir la misma clave no vuelve a contar. */
    async consume(
      sql: Sql,
      org: string,
      feature: string,
      quantity: number,
      key: string,
    ): Promise<{ used: number }> {
      if (!Number.isSafeInteger(quantity) || quantity <= 0)
        throw new CoreError('INVALID_INPUT', 'La cantidad debe ser un entero positivo.');
      const quota = await requireFeature(sql, org, feature);
      await sql('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${org}:${feature}`]);
      const used = await usedThisMonth(sql, org, feature);
      const known = await sql(
        'SELECT 1 FROM core.usage_records WHERE organization_id = $1 AND feature = $2 AND idempotency_key = $3',
        [org, feature, key],
      );
      if (known.length > 0) return { used };
      if (quota !== null && used + quantity > quota)
        throw new CoreError('QUOTA_EXCEEDED', 'Has llegado al límite de tu plan este mes.');
      await sql(
        'INSERT INTO core.usage_records(organization_id, idempotency_key, feature, quantity, occurred_at) VALUES ($1, $2, $3, $4, $5)',
        [org, key, feature, quantity, now()],
      );
      return { used: used + quantity };
    },
  };
}
