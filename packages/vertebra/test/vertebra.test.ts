import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, PASSWORD, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import { createVertebra, installVertebra, vertebraMigrations } from '../src/index.ts';

const s = await setup({ after });
await migrate(s.db, vertebraMigrations);
await installVertebra(s.core);
const v = createVertebra(s.core);
const robot = { brand: 'Marca Demo', model: 'R-1', serial: 'SN-001' };
const repair = { problem: 'No carga', work: 'Cambio de batería', parts: 'Batería' };

const boss = await s.user('admin');
await s.db.system((sql) => sql('UPDATE core.users SET is_admin = true WHERE id = $1', [boss.id]));
async function shop(name: string, paid = true) {
  const u = await s.user(name);
  const org = (await s.core.orgs.create(u.actor, { name: `Taller ${name}` })).id;
  if (paid)
    await s.core.billing.subscribe({ ...boss.actor, isAdmin: true }, org, 'vertebra-taller', 30);
  return { ...u, org };
}

test('recorrido completo: taller registra, cliente reclama, otro taller continúa, y se vende', async () => {
  const [t1, t2, ana, luis] = [
    await shop('uno'),
    await shop('dos'),
    await s.user('ana'),
    await s.user('luis'),
  ];
  const { id, claimCode } = await v.registerInShop(t1.actor, t1.org, robot);
  await v.addRepair(t1.actor, t1.org, id, repair);
  await v.receive(ana.actor, claimCode);
  await assert.rejects(v.receive(luis.actor, claimCode), code('INVALID_TOKEN'));
  assert.equal((await v.myRobots(ana.actor))[0]?.id, id);

  await assert.rejects(v.shopRobot(t2.actor, t2.org, id), code('NOT_FOUND'));
  const share = await v.createCode(ana.actor, id, 'share');
  await assert.rejects(v.receive(luis.actor, share.code), code('INVALID_TOKEN'));
  await v.connectShop(t2.actor, t2.org, share.code.toLowerCase());
  await v.addRepair(t2.actor, t2.org, id, { ...repair, problem: 'Rueda rota' });
  const seen = await v.shopRobot(t2.actor, t2.org, id);
  assert.deepEqual(
    seen.repairs.map((r) => [r.shopName, r.problem]),
    [
      ['Taller dos', 'Rueda rota'],
      ['Taller uno', 'No carga'],
    ],
  );
  assert.ok(!JSON.stringify(seen).includes(ana.email) && !JSON.stringify(seen).includes(ana.id));

  await v.receive(luis.actor, (await v.createCode(ana.actor, id, 'transfer')).code);
  assert.deepEqual(await v.myRobots(ana.actor), []);
  await assert.rejects(v.myRobot(ana.actor, id), code('NOT_FOUND'));
  assert.equal(
    (await v.myRobot(luis.actor, id)).repairs.length,
    2,
    'el historial viaja con el robot',
  );
  await assert.rejects(v.shopRobot(t1.actor, t1.org, id), code('NOT_FOUND'));
});

test('ataques: nadie ajeno ve, comparte ni escribe', async () => {
  const [t, spy, owner, thief] = [
    await shop('bueno'),
    await shop('espia'),
    await s.user('duenio'),
    await s.user('ladron'),
  ];
  const { id } = await v.addRobot(owner.actor, robot);
  await assert.rejects(v.myRobot(thief.actor, id), code('NOT_FOUND'));
  await assert.rejects(v.createCode(thief.actor, id, 'transfer'), code('NOT_FOUND'));
  await assert.rejects(v.addRepair(spy.actor, spy.org, id, repair), code('NOT_FOUND'));
  await assert.rejects(v.connectShop(spy.actor, t.org, 'AAAA-AAAA-AAAA'), code('NOT_FOUND'));
  const share = await v.createCode(owner.actor, id, 'share');
  await v.connectShop(t.actor, t.org, share.code);
  await assert.rejects(
    v.createCode(t.actor, id, 'transfer'),
    code('NOT_FOUND'),
    'el taller no puede regalar el robot',
  );
  await assert.rejects(
    v.addRepair(t.actor, t.org, id, { ...repair, corrects: crypto.randomUUID() }),
    code('NOT_FOUND'),
  );
  await v.removeShop(owner.actor, id, t.org);
  await assert.rejects(v.shopRobot(t.actor, t.org, id), code('NOT_FOUND'));
});

test('los códigos caducan y no se pueden probar sin límite', async () => {
  const [owner, x] = [await s.user('caduca'), await s.user('prueba')];
  const { id } = await v.addRobot(owner.actor, robot);
  const { code: late } = await v.createCode(owner.actor, id, 'transfer');
  s.advance(60 * 25);
  await assert.rejects(v.receive(x.actor, late), code('INVALID_TOKEN'));
  for (let i = 0; i < 10; i++) await v.receive(x.actor, 'AAAA-AAAA-AAAA').catch(() => {});
  await assert.rejects(v.receive(x.actor, 'AAAA-AAAA-AAAA'), code('RATE_LIMITED'));
});

test('un taller sin plan puede consultar, pero no registrar', async () => {
  const t = await shop('gratis', false);
  await assert.rejects(v.registerInShop(t.actor, t.org, robot), code('NOT_ENTITLED'));
  assert.deepEqual(await v.shopRobots(t.actor, t.org), []);
});

test('una reparación se corrige añadiendo otra, y la página pública no da datos privados', async () => {
  const t = await shop('corrige');
  const { id } = await v.registerInShop(t.actor, t.org, { ...robot, serial: 'SECRETO-9' });
  const first = await v.addRepair(t.actor, t.org, id, repair);
  await v.addRepair(t.actor, t.org, id, {
    ...repair,
    work: 'Cambio de cargador',
    corrects: first.id,
  });
  assert.equal((await v.shopRobot(t.actor, t.org, id)).repairs.length, 2);
  await assert.rejects(
    s.db.as({ userId: t.id, organizationId: t.org }, (sql) => sql('DELETE FROM vertebra.repairs')),
    /permission denied/,
  );
  const [listed] = await v.shopRobots(t.actor, t.org, 'secreto');
  const page = await v.publicPage(listed?.publicCode ?? '');
  assert.deepEqual(page, { brand: 'Marca Demo', model: 'R-1', repairs: 2 });
  await assert.rejects(v.publicPage('nada'), code('NOT_FOUND'));
});

test('al borrar una cuenta, su robot queda sin dueño', async () => {
  const u = await s.user('seva');
  const { id } = await v.addRobot(u.actor, robot);
  await s.core.privacy.requestDeletion(u.actor, PASSWORD);
  s.advance(60 * 24 * 31);
  await s.core.privacy.purge();
  for (let i = 0; i < 3; i++) await s.core.events.process(v.handlers);
  const [row] = await s.db.system((sql) =>
    sql('SELECT owner_id FROM vertebra.robots WHERE id = $1', [id]),
  );
  assert.equal(row?.owner_id, null);
});
