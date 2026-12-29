import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import { businessMigrations, createBusiness } from '../src/index.ts';

const s = await setup({ after });
await migrate(s.db, businessMigrations);
const { finance, contacts, deals } = createBusiness(s.core);
async function company(name: string) {
  const u = await s.user(name);
  return { ...u, org: (await s.core.orgs.create(u.actor, { name })).id };
}
const expense = { kind: 'expense', concept: 'Baterías', category: 'Material', cents: 2050 };

test('finanzas: suma por mes y categoría, sin mezclar organizaciones', async () => {
  const [a, b] = [await company('a'), await company('b')];
  await finance.add(a.actor, a.org, { ...expense, day: '2027-01-05' });
  await finance.add(a.actor, a.org, { ...expense, cents: 950, day: '2027-01-31' });
  await finance.add(a.actor, a.org, { ...expense, day: '2026-12-31' });
  await finance.add(a.actor, a.org, { kind: 'income', concept: 'Arreglo', cents: 8000 });
  await finance.add(b.actor, b.org, { ...expense, cents: 99 });
  const summary = await finance.summary(a.actor, a.org, '2027-01');
  assert.deepEqual([summary.income, summary.expense, summary.balance], [8000, 3000, 5000]);
  assert.deepEqual(summary.categories, [{ category: 'Material', cents: 3000, limit: null }]);
  assert.deepEqual(summary.months.at(-2), { month: '2026-12', income: 0, expense: 2050 });
  assert.equal(summary.months.length, 6);
  assert.equal(summary.movements.length, 3);
  await assert.rejects(finance.summary(b.actor, a.org), code('NOT_FOUND'));
});

test('finanzas: presupuesto por categoría y borrado de un apunte', async () => {
  const a = await company('c');
  const { id } = await finance.add(a.actor, a.org, expense);
  await finance.setLimit(a.actor, a.org, { category: 'Material', cents: 1000 });
  assert.equal((await finance.summary(a.actor, a.org)).categories[0]?.limit, 1000);
  await finance.remove(a.actor, a.org, id);
  await assert.rejects(finance.remove(a.actor, a.org, id), code('NOT_FOUND'));
});

test('finanzas: rechaza importes y fechas que no valen; el equipo sin permiso no las ve', async () => {
  const a = await company('d');
  for (const cents of [0, -5, 1.5, 1e12, '20', Number.NaN])
    await assert.rejects(finance.add(a.actor, a.org, { ...expense, cents }), code('INVALID_INPUT'));
  for (const day of ['2027-02-30', 'ayer'])
    await assert.rejects(finance.add(a.actor, a.org, { ...expense, day }), code('INVALID_INPUT'));
  await assert.rejects(
    finance.add(a.actor, a.org, { ...expense, kind: 'x' }),
    code('INVALID_INPUT'),
  );
  await assert.rejects(finance.summary(a.actor, a.org, '2027-13'), code('INVALID_INPUT'));
  const mate = await s.user('empleada');
  await s.core.orgs.invite(a.actor, a.org, { email: mate.email, role: 'member' });
  await s.core.orgs.accept(mate.actor, s.lastToken(mate.email));
  await assert.rejects(finance.summary(mate.actor, a.org), code('FORBIDDEN'));
});

test('clientes y ventas: buscar, avanzar de fase y aislamiento', async () => {
  const [a, b] = [await company('e'), await company('f')];
  const { id } = await contacts.create(a.actor, a.org, {
    name: 'Ana Ruiz',
    email: 'ana@ejemplo.test',
  });
  await contacts.create(a.actor, a.org, { name: 'Piezas Sur', kind: 'supplier' });
  assert.equal((await contacts.list(a.actor, a.org, 'ruiz')).length, 1);
  assert.equal((await contacts.list(a.actor, a.org, '%')).length, 0);
  await assert.rejects(
    contacts.create(a.actor, a.org, { name: 'X', email: 'mal' }),
    code('INVALID_INPUT'),
  );
  const deal = await deals.create(a.actor, a.org, {
    title: 'Revisión',
    cents: 5000,
    contactId: id,
  });
  await deals.move(a.actor, a.org, deal.id, 'won');
  assert.deepEqual(
    (await deals.list(a.actor, a.org)).map((d) => [d.stage, d.contact]),
    [['won', 'Ana Ruiz']],
  );
  await assert.rejects(deals.move(a.actor, a.org, deal.id, 'x'), code('INVALID_INPUT'));
  await assert.rejects(deals.move(b.actor, b.org, deal.id, 'won'), code('NOT_FOUND'));
  await assert.rejects(
    deals.create(b.actor, b.org, { title: 'x', cents: 1, contactId: id }),
    code('NOT_FOUND'),
  );
  await contacts.remove(a.actor, a.org, id);
  assert.equal((await deals.list(a.actor, a.org))[0]?.contact, null);
});
