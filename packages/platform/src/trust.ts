import {
  type Actor,
  audit,
  type Core,
  CoreError,
  type CoreEvent,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Sql } from '@one/database';
import { oneOf } from './shared.ts';

/** Constancia interna de haber terminado un curso. No es un título oficial. */
export function createCertificates({ access, db, now }: Core) {
  return {
    issue: (actor: Actor, org: string, courseId: unknown) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const course = uuid(courseId);
        const [state] = await sql(
          `SELECT c.title, count(l.id)::int AS lessons, count(p.lesson_id)::int AS passed
           FROM workspace.courses c LEFT JOIN workspace.lessons l ON l.course_id = c.id
             LEFT JOIN workspace.lesson_passes p ON p.lesson_id = l.id AND p.user_id = $2
           WHERE c.id = $1 AND c.organization_id = $3 GROUP BY c.id`,
          [course, actor.userId, org],
        );
        if (!state) throw notFound();
        if (state.lessons === 0 || state.passed < state.lessons)
          throw new CoreError('CONFLICT', 'Termina antes todas las lecciones.');
        await sql(
          `INSERT INTO platform.certificates(organization_id, course_id, user_id, person, course, issued_at)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
          [org, course, actor.userId, actor.name, state.title, now()],
        );
        const [row] = await sql<{ id: string }>(
          'SELECT id FROM platform.certificates WHERE course_id = $1 AND user_id = $2',
          [course, actor.userId],
        );
        return { id: row?.id ?? '' };
      }),
    /** Cada persona ve los suyos; quien modera, todos. */
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql, me) =>
        sql(
          `SELECT id, person, course, issued_at AS at, revoked, user_id = $1 AS mine FROM platform.certificates
           WHERE user_id = $1 OR $2 ORDER BY issued_at DESC LIMIT 200`,
          [actor.userId, me.rank >= 3],
        ),
      ),
    revoke: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'workspace.moderate', async (sql) => {
        const rows = await sql(
          'UPDATE platform.certificates SET revoked = true WHERE id = $1 RETURNING id',
          [uuid(id)],
        );
        if (rows.length === 0) throw notFound();
        await audit(sql, { actor: actor.userId, org, action: 'certificate.revoked', target: id });
      }),
    /** Sin cuenta: quien tiene el código comprueba si es verdadero. */
    check: (id: unknown) =>
      db.system(async (sql) => {
        const [row] = await sql<{
          person: string;
          course: string;
          organization: string;
          issuedAt: Date;
          valid: boolean;
        }>(
          `SELECT c.person, c.course, o.name AS organization, c.issued_at AS "issuedAt",
             NOT c.revoked AND o.status = 'active' AS valid
           FROM platform.certificates c JOIN core.organizations o ON o.id = c.organization_id WHERE c.id = $1`,
          [uuid(id)],
        );
        if (!row) throw notFound();
        return row;
      }),
  };
}

export function createIncidents({ access, now }: Core) {
  const manage = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'security.manage', work);
  const open = async (sql: Sql, id: string) => {
    const rows = await sql(
      "SELECT 1 FROM platform.incidents WHERE id = $1 AND status = 'open' FOR UPDATE",
      [uuid(id)],
    );
    if (rows.length === 0) throw notFound();
  };
  return {
    open: (actor: Actor, org: string, input: { title?: unknown; severity?: unknown }) =>
      manage(actor, org, async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.incidents(organization_id, title, severity, opened_at) VALUES ($1, $2, $3, $4) RETURNING id',
          [
            org,
            text(input.title, 'Qué ha pasado', 200),
            oneOf(input.severity, ['low', 'medium', 'high', 'critical'], 'Gravedad'),
            now(),
          ],
        );
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'incident.opened',
          target: row?.id ?? '',
        });
        return { id: row?.id ?? '' };
      }),
    note: (actor: Actor, org: string, id: string, body: unknown) =>
      manage(actor, org, async (sql) => {
        await open(sql, id);
        await sql(
          'INSERT INTO platform.incident_notes(organization_id, incident_id, body, author_id, created_at) VALUES ($1, $2, $3, $4, $5)',
          [org, id, text(body, 'Qué se ha hecho', 2000), actor.userId, now()],
        );
      }),
    close: (actor: Actor, org: string, id: string, lesson: unknown) =>
      manage(actor, org, async (sql) => {
        await open(sql, id);
        await sql(
          "UPDATE platform.incidents SET status = 'closed', lesson = $2, closed_at = $3 WHERE id = $1",
          [id, text(lesson, 'Qué se ha aprendido', 2000), now()],
        );
        await audit(sql, { actor: actor.userId, org, action: 'incident.closed', target: id });
      }),
    list: (actor: Actor, org: string) =>
      manage(actor, org, async (sql) => {
        const notes = await sql<{ incident: string; body: string; author: string; at: Date }>(
          `SELECT i.incident_id AS incident, i.body, coalesce(n.name, 'Ya no está') AS author, i.created_at AS at
           FROM platform.incident_notes i LEFT JOIN core.member_names() n ON n.user_id = i.author_id ORDER BY i.seq`,
        );
        const rows = await sql<{
          id: string;
          title: string;
          severity: string;
          status: string;
          lesson: string;
          at: Date;
        }>(
          `SELECT id, title, severity, status, lesson, opened_at AS at FROM platform.incidents
           ORDER BY status = 'closed', seq DESC LIMIT 100`,
        );
        return rows.map((row) => ({ ...row, notes: notes.filter((n) => n.incident === row.id) }));
      }),
  };
}

export function createAnalytics({ access, now }: Core) {
  return {
    async onEvent(event: CoreEvent, sql: Sql): Promise<void> {
      await sql(
        `INSERT INTO platform.activity AS a VALUES ($1, $2::timestamptz::date, $3, 1)
         ON CONFLICT (organization_id, day, type) DO UPDATE SET total = a.total + 1`,
        [event.organizationId, now(), event.type],
      );
    },
    /** Últimos 30 días. */
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.moderate', (sql) =>
        sql<{ day: string; type: string; total: number }>(
          `SELECT to_char(day, 'YYYY-MM-DD') AS day, type, total FROM platform.activity
           WHERE day > $1::timestamptz::date - 30 ORDER BY day DESC, type`,
          [now()],
        ),
      ),
  };
}

/** Controles que el programa puede comprobar por sí mismo. No sustituye a una auditoría. */
export function createPosture({ access, db, now, vault }: Core) {
  return {
    async list(actor: Actor, org: string, lastBackup: number) {
      const [incidents] = await access.run(actor, org, 'security.manage', (sql) =>
        sql<{ open: number }>(
          "SELECT count(*)::int AS open FROM platform.incidents WHERE status = 'open'",
        ),
      );
      const [people] = await db.system((sql) =>
        sql<{ total: number; safe: number }>(
          `SELECT count(*)::int AS total, count(f.user_id)::int AS safe FROM core.members m
           LEFT JOIN core.second_factors f ON f.user_id = m.user_id AND f.enabled
           WHERE m.organization_id = $1`,
          [org],
        ),
      );
      const [total, safe, open] = [people?.total ?? 0, people?.safe ?? 0, incidents?.open ?? 0];
      const recent = now().getTime() - lastBackup < 48 * 60 * 60_000;
      return [
        {
          id: 'second-factor',
          name: 'Segundo factor',
          ok: total > 0 && safe === total,
          detail: `Lo usan ${safe} de ${total} personas`,
        },
        {
          id: 'incidents',
          name: 'Incidencias',
          ok: open === 0,
          detail: open === 0 ? 'Ninguna abierta' : `Abiertas: ${open}`,
        },
        {
          id: 'encryption',
          name: 'Archivos y secretos cifrados',
          ok: vault.active,
          detail: vault.active ? 'Con la clave de esta instalación' : 'Falta la clave de cifrado',
        },
        {
          id: 'backup',
          name: 'Copia de seguridad',
          ok: recent,
          detail: recent ? 'Hecha en los dos últimos días' : 'No hay ninguna reciente',
        },
      ];
    },
  };
}
