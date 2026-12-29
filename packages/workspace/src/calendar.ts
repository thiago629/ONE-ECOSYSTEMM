import { type Actor, type Core, CoreError, minutes, notFound, text, uuid } from '@one/core';

const invalid = (message: string) => new CoreError('INVALID_INPUT', message);
const instant = (value: unknown): Date => {
  const date = new Date(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$/.test(value)
      ? value
      : Number.NaN,
  );
  if (Number.isNaN(date.getTime())) throw invalid('La fecha debe incluir hora y zona horaria.');
  return date;
};
/**
 * Citas de una ventana, con sus repeticiones. Se suman en la hora local de quien la creó:
 * una reunión de las 10 sigue siendo a las 10 cuando cambia el horario de verano.
 */
const OCCURRENCES = `SELECT a.id, a.title, a.repeats, o.at AS "startsAt", o.at + (a.ends_at - a.starts_at) AS "endsAt"
  FROM workspace.appointments a
  CROSS JOIN LATERAL (SELECT CASE a.repeats WHEN 'day' THEN 1 WHEN 'week' THEN 7 ELSE 31 END AS most,
    CASE a.repeats WHEN 'day' THEN 1 WHEN 'week' THEN 7 ELSE 28 END AS least) step
  CROSS JOIN LATERAL (SELECT CASE WHEN a.repeats = 'no' THEN 0 ELSE
      greatest(0, floor(extract(epoch FROM $1::timestamptz - a.ends_at) / 86400 / step.most)::int - 1) END AS low,
    CASE WHEN a.repeats = 'no' THEN 0 ELSE
      ceil(extract(epoch FROM $2::timestamptz - a.starts_at) / 86400 / step.least)::int + 1 END AS high) span
  CROSS JOIN LATERAL (SELECT ((a.starts_at AT TIME ZONE a.zone) + n * ('1 ' || replace(a.repeats, 'no', 'day'))::interval) AT TIME ZONE a.zone AS at
    FROM generate_series(span.low, least(span.high, span.low + 2000)) n) o
  WHERE a.starts_at < $2 AND o.at < $2 AND o.at + (a.ends_at - a.starts_at) > $1
    AND (a.until IS NULL OR o.at <= a.until)`;

export function createCalendar({ access, now }: Core) {
  const window = (actor: Actor, org: string, from: Date, to: Date, max: number) =>
    access.run(actor, org, 'workspace.read', (sql) =>
      sql<{ id: string; title: string; repeats: string; startsAt: Date; endsAt: Date }>(
        `${OCCURRENCES} ORDER BY o.at LIMIT ${max}`,
        [from, to],
      ),
    );
  return {
    /** Guarda la cita aunque coincida con otra, y dice con cuántas. */
    create: (
      actor: Actor,
      org: string,
      input: {
        title: unknown;
        startsAt: unknown;
        endsAt: unknown;
        repeats?: unknown;
        zone?: unknown;
        until?: unknown;
      },
    ) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [title, from, to] = [
          text(input.title, 'Título', 200),
          instant(input.startsAt),
          instant(input.endsAt),
        ];
        if (to <= from) throw invalid('La cita debe terminar después de empezar.');
        const repeats = input.repeats ?? 'no';
        if (!['no', 'day', 'week', 'month'].includes(repeats as string))
          throw invalid('Elige cada cuánto se repite.');
        // La comprueba la misma base que luego hará las cuentas: JavaScript acepta otros nombres.
        const [zone] = await sql('SELECT name FROM pg_timezone_names WHERE name = $1', [
          typeof input.zone === 'string' ? input.zone : input.zone === undefined ? 'UTC' : '',
        ]);
        if (!zone) throw invalid('La zona horaria no es válida.');
        const [cross] = await sql(`SELECT count(*)::int AS n FROM (${OCCURRENCES}) found`, [
          from,
          to,
        ]);
        const [row] = await sql<{ id: string }>(
          `INSERT INTO workspace.appointments(organization_id, title, starts_at, ends_at, repeats, zone, until)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [org, title, from, to, repeats, zone.name, input.until ? instant(input.until) : null],
        );
        return { id: row?.id ?? '', overlaps: cross?.n as number };
      }),
    list: (actor: Actor, org: string, from: unknown, to: unknown) =>
      window(actor, org, instant(from), instant(to), 200),
    /** Borra la cita y todas sus repeticiones. */
    remove: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const rows = await sql('DELETE FROM workspace.appointments WHERE id = $1 RETURNING id', [
          uuid(id),
        ]);
        if (rows.length === 0) throw notFound();
      }),
    /** Archivo iCalendar con el próximo año, para abrirlo en otra agenda. */
    async ics(actor: Actor, org: string) {
      const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, '');
      const clean = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
      const events = await window(actor, org, now(), minutes(now(), 366 * 24 * 60), 2000);
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//ONE//Agenda//ES',
        ...events.flatMap((event) => [
          'BEGIN:VEVENT',
          `UID:${event.id}-${stamp(event.startsAt)}@one`,
          `DTSTAMP:${stamp(now())}`,
          `DTSTART:${stamp(event.startsAt)}`,
          `DTEND:${stamp(event.endsAt)}`,
          `SUMMARY:${clean(event.title)}`,
          'END:VEVENT',
        ]),
        'END:VCALENDAR',
        '',
      ];
      // El formato parte las líneas largas; aquí cada 60 caracteres, sin cortar ninguno.
      const fold = (line: string) => (line.match(/.{1,60}/gu) ?? ['']).join('\r\n ');
      return {
        name: 'agenda.ics',
        type: 'text/calendar',
        data: Buffer.from(lines.map(fold).join('\r\n')),
      };
    },
  };
}
