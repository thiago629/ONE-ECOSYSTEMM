import { type Actor, audit, type Core, CoreError, notFound, text, uuid } from '@one/core';

export function createChat({ access, now }: Core) {
  return {
    createChannel: (actor: Actor, org: string, name: unknown) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.channels(organization_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id',
          [org, text(name, 'Nombre', 60)],
        );
        if (!row) throw new CoreError('CONFLICT', 'Ya existe un canal con ese nombre.');
        return row;
      }),

    channels: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; name: string }>('SELECT id, name FROM workspace.channels ORDER BY name'),
      ),

    send: (actor: Actor, org: string, channel: string, body: unknown) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const found = await sql('SELECT 1 FROM workspace.channels WHERE id = $1', [uuid(channel)]);
        if (found.length === 0) throw notFound();
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.messages(organization_id, channel_id, author_id, body, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [org, channel, actor.userId, text(body, 'Mensaje', 4000), now()],
        );
        return { id: row?.id ?? '' };
      }),

    /** Los 100 últimos, o los posteriores a `since`. */
    read: (actor: Actor, org: string, channel: string, since = 0) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{
          id: string;
          seq: number;
          body: string;
          removed: boolean;
          author: string;
          createdAt: Date;
        }>(
          `SELECT * FROM (
             SELECT m.id, m.seq::int AS seq, CASE WHEN m.removed THEN '' ELSE m.body END AS body, m.removed,
               coalesce(n.name, 'Persona que ya no está') AS author, m.created_at AS "createdAt"
             FROM workspace.messages m LEFT JOIN core.member_names() n ON n.user_id = m.author_id
             WHERE m.channel_id = $1 AND m.seq > $2 ORDER BY m.seq DESC LIMIT 100) latest ORDER BY seq`,
          [uuid(channel), since],
        ),
      ),

    report: (actor: Actor, org: string, message: string, reason: unknown) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const found = await sql('SELECT 1 FROM workspace.messages WHERE id = $1', [uuid(message)]);
        if (found.length === 0) throw notFound();
        await sql(
          'INSERT INTO workspace.reports(organization_id, message_id, reporter_id, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
          [org, message, actor.userId, text(reason, 'Motivo', 500)],
        );
      }),

    reports: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.moderate', (sql) =>
        sql<{ id: string; reason: string; body: string }>(
          `SELECT r.id, r.reason, m.body FROM workspace.reports r JOIN workspace.messages m ON m.id = r.message_id
           WHERE r.decision IS NULL ORDER BY m.seq`,
        ),
      ),

    decide: (actor: Actor, org: string, id: string, decision: unknown) =>
      access.run(actor, org, 'workspace.moderate', async (sql) => {
        if (decision !== 'keep' && decision !== 'remove')
          throw new CoreError('INVALID_INPUT', 'Elige mantener o retirar.');
        const [report] = await sql(
          'UPDATE workspace.reports SET decision = $2, decided_by = $3 WHERE id = $1 AND decision IS NULL RETURNING message_id',
          [uuid(id), decision, actor.userId],
        );
        if (!report) throw notFound();
        if (decision === 'remove')
          await sql('UPDATE workspace.messages SET removed = true WHERE id = $1', [
            report.message_id,
          ]);
        await audit(sql, {
          actor: actor.userId,
          org,
          action: `message.${decision}`,
          target: report.message_id,
        });
      }),
  };
}
