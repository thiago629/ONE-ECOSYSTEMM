import type { Sql } from '@one/database';
import { type Deps, minutes } from './shared.ts';

const MAX_ATTEMPTS = 5;
export interface CoreEvent {
  id: string;
  type: string;
  organizationId: string | null;
  data: Record<string, unknown>;
}
/** Usa solo el `sql` recibido: así su efecto y la marca de «hecho» se guardan juntos. */
export type EventHandler = (event: CoreEvent, sql: Sql) => Promise<void>;

export function createEvents({ db, now }: Deps) {
  return {
    async emit(
      sql: Sql,
      type: string,
      input: { organizationId?: string } & Record<string, unknown> = {},
    ): Promise<void> {
      const { organizationId, ...data } = input;
      await sql(
        'INSERT INTO core.events(type, organization_id, data, available_at) VALUES ($1, $2, $3, $4)',
        [type, organizationId ?? null, JSON.stringify(data), now()],
      );
    },

    async process(handlers: Record<string, EventHandler>): Promise<number> {
      const due = await db.system((sql) =>
        sql(
          "SELECT id FROM core.events WHERE status = 'pending' AND available_at <= $1 ORDER BY seq LIMIT 100",
          [now()],
        ),
      );
      let done = 0;
      for (const { id } of due) {
        try {
          await db.system(async (sql) => {
            const [event] = await sql<CoreEvent>(
              `SELECT id, type, organization_id AS "organizationId", data FROM core.events
               WHERE id = $1 AND status = 'pending' FOR UPDATE SKIP LOCKED`,
              [id],
            );
            if (!event) return;
            await handlers[event.type]?.(event, sql);
            await sql("UPDATE core.events SET status = 'done' WHERE id = $1", [id]);
            done++;
          });
        } catch {
          await db.system((sql) =>
            sql(
              `UPDATE core.events SET attempts = attempts + 1, available_at = $2::timestamptz + (interval '1 minute' * 4 ^ attempts),
                 status = CASE WHEN attempts + 1 >= $3 THEN 'dead' ELSE 'pending' END WHERE id = $1`,
              [id, minutes(now(), 0), MAX_ATTEMPTS],
            ),
          );
        }
      }
      return done;
    },

    async status(): Promise<{ pending: number; dead: number }> {
      const [row] = await db.system((sql) =>
        sql<{ pending: number; dead: number }>(
          "SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending, count(*) FILTER (WHERE status = 'dead')::int AS dead FROM core.events",
        ),
      );
      return row ?? { pending: 0, dead: 0 };
    },
  };
}
export type Events = ReturnType<typeof createEvents>;
