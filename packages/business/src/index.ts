import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Actor, type Core, CoreError, notFound, text, uuid } from '@one/core';
import type { Migration } from '@one/database';

export const businessMigrations: Migration[] = [
  {
    id: 'business/001_business',
    sql: readFileSync(join(import.meta.dirname, '../migrations/001_business.sql'), 'utf8'),
  },
];

const invalid = (message: string) => new CoreError('INVALID_INPUT', message);
/** El dinero se guarda en céntimos enteros: sin errores de redondeo. */
function money(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 1e10)
    throw invalid('Escribe un importe mayor que cero.');
  return value as number;
}
function oneOf<T extends string>(value: unknown, options: readonly T[], message: string): T {
  if (!options.includes(value as T)) throw invalid(message);
  return value as T;
}
function date(value: unknown, fallback: Date): string {
  if (value === undefined || value === null || value === '')
    return fallback.toISOString().slice(0, 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(String(value)))
    throw invalid('La fecha no es válida.');
  return String(value);
}

function createFinance({ access, now }: Core) {
  return {
    add: (
      actor: Actor,
      org: string,
      input: { kind: unknown; concept: unknown; cents: unknown; category?: unknown; day?: unknown },
    ) =>
      access.run(actor, org, 'finance.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          `INSERT INTO business.movements(organization_id, kind, concept, category, cents, day, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [
            org,
            oneOf(input.kind, ['income', 'expense'], 'Elige ingreso o gasto.'),
            text(input.concept, 'Concepto', 200),
            text(input.category || 'General', 'Categoría', 60),
            money(input.cents),
            date(input.day, now()),
            actor.userId,
          ],
        );
        return { id: row?.id ?? '' };
      }),

    remove: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'finance.write', async (sql) => {
        const rows = await sql('DELETE FROM business.movements WHERE id = $1 RETURNING id', [
          uuid(id),
        ]);
        if (rows.length === 0) throw notFound();
      }),

    /** Tope mensual de una categoría de gasto. */
    setLimit: (actor: Actor, org: string, input: { category: unknown; cents: unknown }) =>
      access.run(actor, org, 'finance.write', async (sql) => {
        await sql(
          `INSERT INTO business.limits VALUES ($1, $2, $3)
           ON CONFLICT (organization_id, category) DO UPDATE SET cents = excluded.cents`,
          [org, text(input.category, 'Categoría', 60), money(input.cents)],
        );
      }),

    summary: (actor: Actor, org: string, month: unknown = null) =>
      access.run(actor, org, 'finance.read', async (sql) => {
        const chosen = month || now().toISOString().slice(0, 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(chosen))) throw invalid('Ese mes no es válido.');
        const first = [`${chosen}-01`];
        const months = await sql<{ month: string; income: number; expense: number }>(
          `SELECT to_char(m, 'YYYY-MM') AS month,
             coalesce(sum(cents) FILTER (WHERE kind = 'income'), 0)::float8 AS income,
             coalesce(sum(cents) FILTER (WHERE kind = 'expense'), 0)::float8 AS expense
           FROM generate_series($1::date - interval '5 months', $1::date, interval '1 month') m
           LEFT JOIN business.movements v ON v.day >= m AND v.day < m + interval '1 month'
           GROUP BY m ORDER BY m`,
          first,
        );
        const categories = await sql<{ category: string; cents: number; limit: number | null }>(
          `SELECT v.category, sum(v.cents)::float8 AS cents, max(l.cents)::float8 AS "limit"
           FROM business.movements v LEFT JOIN business.limits l ON l.category = v.category
           WHERE v.kind = 'expense' AND v.day >= $1::date AND v.day < $1::date + interval '1 month'
           GROUP BY v.category ORDER BY 2 DESC LIMIT 50`,
          first,
        );
        const movements = await sql<{
          id: string;
          kind: string;
          concept: string;
          category: string;
          cents: number;
          day: string;
        }>(
          `SELECT id, kind, concept, category, cents::float8 AS cents, to_char(day, 'YYYY-MM-DD') AS day
           FROM business.movements WHERE day >= $1::date AND day < $1::date + interval '1 month'
           ORDER BY business.movements.day DESC, seq DESC LIMIT 500`,
          first,
        );
        const { income = 0, expense = 0 } = months.at(-1) ?? {};
        return {
          month: String(chosen),
          income,
          expense,
          balance: income - expense,
          months,
          categories,
          movements,
        };
      }),
  };
}

function createContacts({ access }: Core) {
  const mail = (value: unknown): string => {
    const clean = text(value ?? '', 'Correo', 254, 0);
    if (clean && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(clean))
      throw invalid('Escribe un correo válido.');
    return clean;
  };
  return {
    create: (
      actor: Actor,
      org: string,
      input: { name: unknown; kind?: unknown; email?: unknown; phone?: unknown; notes?: unknown },
    ) =>
      access.run(actor, org, 'business.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          `INSERT INTO business.contacts(organization_id, name, kind, email, phone, notes)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [
            org,
            text(input.name, 'Nombre', 200),
            oneOf(input.kind || 'client', ['client', 'supplier'], 'Elige cliente o proveedor.'),
            mail(input.email),
            text(input.phone ?? '', 'Teléfono', 40, 0),
            text(input.notes ?? '', 'Notas', 2000, 0),
          ],
        );
        return { id: row?.id ?? '' };
      }),
    list: (actor: Actor, org: string, query = '') =>
      access.run(actor, org, 'business.read', (sql) =>
        sql<{
          id: string;
          name: string;
          kind: string;
          email: string;
          phone: string;
          notes: string;
        }>(
          `SELECT id, name, kind, email, phone, notes FROM business.contacts
           WHERE position(lower($1) IN lower(name || ' ' || email || ' ' || phone)) > 0 OR $1 = ''
           ORDER BY lower(name) LIMIT 200`,
          [query.slice(0, 200)],
        ),
      ),
    remove: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'business.write', async (sql) => {
        const rows = await sql('DELETE FROM business.contacts WHERE id = $1 RETURNING id', [
          uuid(id),
        ]);
        if (rows.length === 0) throw notFound();
      }),
  };
}

const STAGES = ['new', 'offer', 'won', 'lost'] as const;
function createDeals({ access }: Core) {
  return {
    create: (
      actor: Actor,
      org: string,
      input: { title: unknown; cents: unknown; contactId?: unknown },
    ) =>
      access.run(actor, org, 'business.write', async (sql) => {
        const contact = input.contactId ? uuid(input.contactId) : null;
        // La clave ajena no mira la organización: se comprueba aquí con la seguridad por filas.
        if (contact) {
          const known = await sql('SELECT 1 FROM business.contacts WHERE id = $1', [contact]);
          if (known.length === 0) throw notFound();
        }
        const [row] = await sql<{ id: string }>(
          'INSERT INTO business.deals(organization_id, title, cents, contact_id) VALUES ($1, $2, $3, $4) RETURNING id',
          [org, text(input.title, 'Título', 200), money(input.cents), contact],
        );
        return { id: row?.id ?? '' };
      }),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'business.read', (sql) =>
        sql<{ id: string; title: string; cents: number; stage: string; contact: string | null }>(
          `SELECT d.id, d.title, d.cents::float8 AS cents, d.stage, c.name AS contact
           FROM business.deals d LEFT JOIN business.contacts c ON c.id = d.contact_id
           ORDER BY d.seq DESC LIMIT 300`,
        ),
      ),
    move: (actor: Actor, org: string, id: string, stage: unknown) =>
      access.run(actor, org, 'business.write', async (sql) => {
        const rows = await sql('UPDATE business.deals SET stage = $2 WHERE id = $1 RETURNING id', [
          uuid(id),
          oneOf(stage, STAGES, 'Esa fase no existe.'),
        ]);
        if (rows.length === 0) throw notFound();
      }),
  };
}

export function createBusiness(core: Core) {
  return {
    finance: createFinance(core),
    contacts: createContacts(core),
    deals: createDeals(core),
  };
}
export type Business = ReturnType<typeof createBusiness>;
