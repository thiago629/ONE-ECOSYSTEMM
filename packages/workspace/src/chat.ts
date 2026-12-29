import { type Actor, audit, type Core, CoreError, notFound, text, uuid } from '@one/core';
import { words } from './shared.ts';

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
        sql<{ id: string; name: string; rules: string }>(
          'SELECT id, name, rules FROM workspace.channels ORDER BY name',
        ),
      ),

    setRules: (actor: Actor, org: string, channel: string, rules: unknown) =>
      access.run(actor, org, 'workspace.moderate', async (sql) => {
        const rows = await sql(
          'UPDATE workspace.channels SET rules = $2 WHERE id = $1 RETURNING id',
          [uuid(channel), text(rules, 'Normas', 2000, 0)],
        );
        if (rows.length === 0) throw notFound();
      }),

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

    /** Apunta hasta dónde ha leído. Nunca retrocede ni pasa del último mensaje. */
    seen: (actor: Actor, org: string, channel: string, seq: unknown) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        if (!Number.isSafeInteger(seq) || Number(seq) < 0)
          throw new CoreError('INVALID_INPUT', 'Mensaje no válido.');
        const found = await sql('SELECT 1 FROM workspace.channels WHERE id = $1', [uuid(channel)]);
        if (found.length === 0) throw notFound();
        await sql(
          `INSERT INTO workspace.channel_reads AS r (organization_id, channel_id, user_id, seq)
           SELECT $1, $2, $3, least($4::bigint, coalesce(max(seq), 0))
           FROM workspace.messages WHERE channel_id = $2
           ON CONFLICT (channel_id, user_id) DO UPDATE SET seq = greatest(r.seq, excluded.seq)`,
          [org, channel, actor.userId, seq],
        );
      }),

    /** Hasta dónde ha leído cada una de las demás personas. */
    readers: (actor: Actor, org: string, channel: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ name: string; seq: number }>(
          `SELECT n.name, r.seq::int AS seq FROM workspace.channel_reads r
           JOIN core.member_names() n ON n.user_id = r.user_id
           WHERE r.channel_id = $1 AND r.user_id <> $2 ORDER BY n.name`,
          [uuid(channel), actor.userId],
        ),
      ),

    /** Elige frases reales del canal. No redacta ni envía nada fuera. */
    summary: (actor: Actor, org: string, channel: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const rows = await sql<{ body: string; author: string }>(
          `SELECT m.body, coalesce(n.name, 'Persona que ya no está') AS author
           FROM workspace.messages m LEFT JOIN core.member_names() n ON n.user_id = m.author_id
           WHERE m.channel_id = $1 AND NOT m.removed ORDER BY m.seq DESC LIMIT 100`,
          [uuid(channel)],
        );
        rows.reverse();
        const uses = new Map<string, number>();
        for (const row of rows)
          for (const word of new Set(words(row.body))) uses.set(word, (uses.get(word) ?? 0) + 1);
        const score = (body: string) =>
          [...new Set(words(body))].reduce((sum, word) => sum + (uses.get(word) ?? 0) - 1, 0);
        const questions = rows.filter((row) => row.body.trim().endsWith('?')).slice(-5);
        const best = rows
          .filter((row) => !questions.includes(row) && score(row.body) > 0)
          .sort((a, b) => score(b.body) - score(a.body))
          .slice(0, 5);
        return {
          messages: rows.length,
          points: rows.filter((row) => best.includes(row)),
          questions,
        };
      }),

    /** Mis mensajes retirados y en qué quedó la apelación. */
    removedMine: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; body: string; appealed: boolean; decision: string | null }>(
          `SELECT m.id, m.body, a.id IS NOT NULL AS appealed, a.decision FROM workspace.messages m
           LEFT JOIN workspace.appeals a ON a.message_id = m.id
           WHERE m.author_id = $1 AND m.removed ORDER BY m.seq DESC LIMIT 50`,
          [actor.userId],
        ),
      ),
    appeal: (actor: Actor, org: string, message: string, reason: unknown) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const found = await sql(
          'SELECT 1 FROM workspace.messages WHERE id = $1 AND author_id = $2 AND removed',
          [uuid(message), actor.userId],
        );
        if (found.length === 0) throw notFound();
        const rows = await sql(
          'INSERT INTO workspace.appeals(organization_id, message_id, author_id, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id',
          [org, message, actor.userId, text(reason, 'Motivo', 500)],
        );
        if (rows.length === 0) throw new CoreError('CONFLICT', 'Ya has apelado por este mensaje.');
      }),
    appeals: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.moderate', (sql) =>
        sql<{ id: string; reason: string; body: string }>(
          `SELECT a.id, a.reason, m.body FROM workspace.appeals a JOIN workspace.messages m ON m.id = a.message_id
           WHERE a.decision IS NULL ORDER BY a.seq`,
        ),
      ),
    /** Nadie decide su propia apelación. */
    resolve: (actor: Actor, org: string, id: string, decision: unknown) =>
      access.run(actor, org, 'workspace.moderate', async (sql) => {
        if (decision !== 'accept' && decision !== 'reject')
          throw new CoreError('INVALID_INPUT', 'Elige aceptar o rechazar.');
        const [found] = await sql(
          'SELECT author_id, message_id FROM workspace.appeals WHERE id = $1 AND decision IS NULL',
          [uuid(id)],
        );
        if (!found) throw notFound();
        if (found.author_id === actor.userId)
          throw new CoreError('FORBIDDEN', 'Tu apelación la tiene que decidir otra persona.');
        // Quien retiró el mensaje no revisa su propia decisión, salvo que no haya nadie más.
        const [conflict] = await sql(
          `SELECT 1 FROM workspace.reports r WHERE r.message_id = $1 AND r.decision = 'remove' AND r.decided_by = $2
             AND EXISTS (SELECT 1 FROM core.members m JOIN core.role_permissions p ON p.role = m.role
               WHERE m.organization_id = $3 AND p.permission = 'workspace.moderate' AND m.user_id NOT IN ($2, $4))`,
          [found.message_id, actor.userId, org, found.author_id],
        );
        if (conflict)
          throw new CoreError(
            'FORBIDDEN',
            'Retiraste tú el mensaje: lo tiene que revisar otra persona.',
          );
        await sql('UPDATE workspace.appeals SET decision = $2, decided_by = $3 WHERE id = $1', [
          id,
          decision,
          actor.userId,
        ]);
        if (decision === 'accept')
          await sql('UPDATE workspace.messages SET removed = false WHERE id = $1', [
            found.message_id,
          ]);
        await audit(sql, {
          actor: actor.userId,
          org,
          action: `appeal.${decision}`,
          target: found.message_id,
        });
      }),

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
        const [own] = await sql(
          'SELECT 1 FROM workspace.reports r JOIN workspace.messages m ON m.id = r.message_id WHERE r.id = $1 AND m.author_id = $2',
          [uuid(id), actor.userId],
        );
        if (own)
          throw new CoreError('FORBIDDEN', 'Es tu mensaje: lo tiene que decidir otra persona.');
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
