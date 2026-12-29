import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { checkUrl, WebError } from '@one/agents';
import { type Actor, audit, type Core, type CoreEvent, notFound, uuid } from '@one/core';
import type { Sql } from '@one/database';
import { EVENTS, invalid, oneOf, room } from './shared.ts';

const MAX_ATTEMPTS = 6;
const DAY = 24 * 60;
/** Envía y devuelve el código de respuesta. Quien lo implementa vigila que el destino sea público. */
export type Post = (url: URL, headers: Record<string, string>, body: string) => Promise<number>;

/** Firma de Standard Webhooks: quien recibe puede comprobar que el aviso es nuestro y reciente. */
export const sign = (secret: string, id: string, timestamp: number, body: string): string =>
  `v1,${createHmac('sha256', Buffer.from(secret.replace('whsec_', ''), 'base64'))
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64')}`;

/** Quien lo creó sigue dentro y con permiso. Si no, no sale nada. */
const ALLOWED = `EXISTS (SELECT 1 FROM core.members m JOIN core.role_permissions p ON p.role = m.role
  JOIN core.users u ON u.id = m.user_id AND u.status = 'active'
  WHERE m.organization_id = w.organization_id AND m.user_id = w.created_by AND p.permission = 'developer.manage')`;

export function createWebhooks(core: Core, post: Post) {
  const { access, db, now, vault } = core;
  const place = (org: string) => `webhook:${org}`;
  const manage = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'developer.manage', work);
  const insert = (
    sql: Sql,
    hook: { id: string; org: string },
    event: string,
    type: string,
    data: object,
  ) =>
    sql(
      `INSERT INTO platform.deliveries(organization_id, webhook_id, event_id, type, body, next_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT DO NOTHING`,
      [
        hook.org,
        hook.id,
        event,
        type,
        JSON.stringify({ type, timestamp: now().toISOString(), data }),
        now(),
      ],
    );

  return {
    /** Cierra con la clave de ahora lo que estuviera sin cifrar o con la anterior. */
    async protect(): Promise<void> {
      await db.system(async (sql) => {
        for (const { id, org, secret } of await sql(
          'SELECT id, organization_id AS org, secret FROM platform.webhooks FOR UPDATE',
        )) {
          const renewed = vault.renew(secret, place(org));
          if (renewed)
            await sql('UPDATE platform.webhooks SET secret = $2 WHERE id = $1', [id, renewed]);
        }
      });
    },
    async create(actor: Actor, org: string, input: { url?: unknown; events?: unknown }) {
      let url: URL;
      try {
        url = checkUrl(String(input.url ?? ''));
      } catch (error) {
        throw error instanceof WebError ? invalid(error.message) : error;
      }
      const events = Array.isArray(input.events) ? input.events : [];
      if (events.length === 0) throw invalid('Elige al menos un aviso.');
      const chosen = [...new Set(events.map((event) => oneOf(event, EVENTS, 'Avisos')))];
      const secret = `whsec_${randomBytes(24).toString('base64')}`;
      return manage(actor, org, async (sql) => {
        await room(sql, 'webhooks', 20);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.webhooks(organization_id, url, events, secret, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, url.href, chosen, vault.seal(secret, place(org)), actor.userId],
        );
        await audit(sql, { actor: actor.userId, org, action: 'webhook.created', target: url.host });
        return { id: row?.id ?? '', secret };
      });
    },
    list: (actor: Actor, org: string) =>
      manage(actor, org, (sql) =>
        sql<{ id: string; url: string; events: string[]; enabled: boolean; failed: number }>(
          `SELECT w.id, w.url, w.events, w.enabled,
             (SELECT count(*)::int FROM platform.deliveries d WHERE d.webhook_id = w.id AND d.status = 'dead') AS failed
           FROM platform.webhooks w ORDER BY w.seq`,
        ),
      ),
    remove: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const rows = await sql('DELETE FROM platform.webhooks WHERE id = $1 RETURNING id', [
          uuid(id),
        ]);
        if (rows.length === 0) throw notFound();
        await audit(sql, { actor: actor.userId, org, action: 'webhook.removed', target: id });
      }),
    ping: (actor: Actor, org: string, id: string) =>
      manage(actor, org, async (sql) => {
        const [hook] = await sql('SELECT id FROM platform.webhooks WHERE id = $1', [uuid(id)]);
        if (!hook) throw notFound();
        await insert(sql, { id, org }, randomUUID(), 'webhook.test', {});
      }),
    deliveries: (actor: Actor, org: string, id: string) =>
      manage(actor, org, (sql) =>
        sql<{
          id: string;
          type: string;
          status: string;
          attempts: number;
          response: number | null;
          at: Date;
        }>(
          `SELECT id, type, status, attempts, response, created_at AS at FROM platform.deliveries
           WHERE webhook_id = $1 ORDER BY seq DESC LIMIT 50`,
          [uuid(id)],
        ),
      ),
    /** Vuelve a intentarlo y enciende de nuevo el destino si se había apagado solo. */
    retry: (actor: Actor, org: string, delivery: string) =>
      manage(actor, org, async (sql) => {
        const [row] = await sql(
          "UPDATE platform.deliveries SET status = 'pending', attempts = 0, next_at = $2 WHERE id = $1 AND status = 'dead' RETURNING webhook_id",
          [uuid(delivery), now()],
        );
        if (!row) throw notFound();
        await sql('UPDATE platform.webhooks SET enabled = true WHERE id = $1', [row.webhook_id]);
      }),

    async onEvent(event: CoreEvent, sql: Sql): Promise<void> {
      const hooks = await sql(
        `SELECT w.id, w.organization_id AS org FROM platform.webhooks w
         WHERE w.organization_id = $1 AND w.enabled AND $2 = ANY(w.events) AND ${ALLOWED}`,
        [event.organizationId, event.type],
      );
      for (const hook of hooks)
        await insert(sql, hook as { id: string; org: string }, event.id, event.type, event.data);
    },
    async work(): Promise<void> {
      const due = await db.system(async (sql) => {
        await sql(
          "DELETE FROM platform.deliveries WHERE status <> 'pending' AND created_at < $1::timestamptz - interval '30 days'",
          [now()],
        );
        return sql(
          `SELECT d.id, d.body, d.attempts, w.url, w.secret, w.organization_id AS org, w.id AS hook, w.created_by AS author
           FROM platform.deliveries d JOIN platform.webhooks w ON w.id = d.webhook_id
             JOIN core.organizations o ON o.id = d.organization_id AND o.status = 'active'
           WHERE d.status = 'pending' AND w.enabled AND ${ALLOWED} AND d.next_at <= $1 ORDER BY d.seq LIMIT 20`,
          [now()],
        );
      });
      // Varios a la vez, para que un destino lento no haga esperar a los demás.
      await Promise.all(
        due.map(async (item) => {
          const timestamp = Math.floor(now().getTime() / 1000);
          const response = await post(
            new URL(item.url),
            {
              'content-type': 'application/json',
              'webhook-id': item.id,
              'webhook-timestamp': String(timestamp),
              'webhook-signature': sign(
                vault.open(item.secret, place(item.org)),
                item.id,
                timestamp,
                item.body,
              ),
            },
            item.body,
          ).catch(() => 0);
          const good = response >= 200 && response < 300;
          const attempts = item.attempts + 1;
          const dead = !good && attempts >= MAX_ATTEMPTS;
          await db.system(async (sql) => {
            await sql(
              `UPDATE platform.deliveries SET attempts = $2, response = $3, status = $4,
                 next_at = $5::timestamptz + $6 * interval '1 minute' WHERE id = $1`,
              [
                item.id,
                attempts,
                response || null,
                good ? 'done' : dead ? 'dead' : 'pending',
                now(),
                Math.min(5 ** attempts, DAY),
              ],
            );
            if (!dead) return;
            await sql('UPDATE platform.webhooks SET enabled = false WHERE id = $1', [item.hook]);
            await core.notifications.send(sql, item.author, {
              title: 'Hemos apagado un webhook que no responde',
              body: new URL(item.url).host,
            });
          });
        }),
      );
    },
  };
}
