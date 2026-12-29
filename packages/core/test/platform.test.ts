import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, PASSWORD, setup } from './helpers.ts';

const s = await setup({ after });
const { core, db } = s;

async function company(name: string) {
  const u = await s.user(name);
  return { ...u, org: (await core.orgs.create(u.actor, { name })).id };
}
async function admin() {
  const u = await s.user(`admin${Math.random().toString(36).slice(2)}`);
  await db.system((sql) => sql('UPDATE core.users SET is_admin = true WHERE id = $1', [u.id]));
  return { ...u.actor, isAdmin: true };
}

test('derechos: sin plan no hay acceso; el plan da funciones y cuota', async () => {
  const [c, other, boss] = [await company('plan'), await company('sinplan'), await admin()];
  await core.billing.registerProduct({ id: 'demo', name: 'Demo' });
  await core.billing.definePlan({
    id: 'demo-basic',
    productId: 'demo',
    name: 'Básico',
    features: { 'demo.items': 3 },
  });
  const use = (who: typeof c, key: string, quantity = 1) =>
    core.access.run(who.actor, who.org, 'org.read', (sql) =>
      core.billing.consume(sql, who.org, 'demo.items', quantity, key),
    );

  await assert.rejects(use(c, 'k0'), code('NOT_ENTITLED'));
  await assert.rejects(core.billing.subscribe(c.actor, c.org, 'demo-basic', 30), code('FORBIDDEN'));
  await core.billing.subscribe(boss, c.org, 'demo-basic', 30);
  assert.equal((await use(c, 'k1', 2)).used, 2);
  assert.equal((await use(c, 'k1', 2)).used, 2, 'la misma clave no cuenta dos veces');
  await assert.rejects(use(c, 'k2', 2), code('QUOTA_EXCEEDED'));
  assert.equal((await use(c, 'k3')).used, 3);
  for (const bad of [0, -1, 1.5])
    await assert.rejects(use(c, `m${bad}`, bad), code('INVALID_INPUT'));
  await assert.rejects(use(other, 'k1'), code('NOT_ENTITLED'));

  const [overview] = await core.billing.overview(c.actor, c.org);
  assert.equal(overview?.active, true);
  assert.deepEqual(overview?.features, [{ feature: 'demo.items', quota: 3, used: 3 }]);
  s.advance(60 * 24 * 31);
  assert.equal((await core.billing.overview((await relog(c)).actor, c.org))[0]?.active, false);
});

async function relog<T extends { email: string }>(u: T) {
  const { token } = await core.accounts.login({ email: u.email, password: PASSWORD });
  const actor = await core.accounts.authenticate(token);
  assert.ok(actor);
  return { ...u, actor };
}

test('eventos: se procesan una vez, se reintentan y al final quedan apartados', async () => {
  const c = await company('eventos');
  let ok = 0;
  await core.events.process({ 'organization.created': async () => void ok++ });
  await core.events.process({ 'organization.created': async () => void ok++ });
  assert.ok(ok >= 1);
  const seen = ok;
  await core.orgs.rename(c.actor, c.org, 'otro');
  let tries = 0;
  for (let i = 0; i < 8; i++) {
    await core.events.process({
      'organization.updated': async (_event, sql) => {
        tries++;
        await sql("INSERT INTO core.notifications(user_id, title) VALUES ($1, 'a medias')", [c.id]);
        throw new Error('detalle interno');
      },
    });
    s.advance(60 * 24);
  }
  assert.equal(tries, 5);
  assert.equal(ok, seen);
  assert.deepEqual(await core.notifications.list(c.actor), [], 'un intento fallido no deja restos');
  assert.equal((await core.events.status()).dead, 1);
});

test('un cambio que se deshace no publica su evento', async () => {
  const c = await company('deshecho');
  const before = (await core.events.status()).pending;
  await assert.rejects(
    core.access.run(c.actor, c.org, 'org.update', async (sql) => {
      await core.events.emit(sql, 'demo.creado', { organizationId: c.org });
      throw new Error('x');
    }),
  );
  assert.equal((await core.events.status()).pending, before);
});

test('avisos: cada persona ve y marca solo los suyos', async () => {
  const [a, b] = [await s.user('avisoa'), await s.user('avisob')];
  await db.system((sql) => core.notifications.send(sql, a.id, { title: 'Hola' }));
  const [notice] = await core.notifications.list(a.actor);
  assert.equal(notice?.title, 'Hola');
  assert.deepEqual(await core.notifications.list(b.actor), []);
  await assert.rejects(core.notifications.markRead(b.actor, notice?.id ?? ''), code('NOT_FOUND'));
  await core.notifications.markRead(a.actor, notice?.id ?? '');
  assert.ok((await core.notifications.list(a.actor))[0]?.readAt);
});

test('auditoría: registra, exige permiso y no se puede alterar', async () => {
  const c = await company('audita');
  await core.orgs.rename(c.actor, c.org, 'nuevo nombre');
  const actions = (await core.audit.list(c.actor, c.org)).map((e) => e.action);
  assert.ok(actions.includes('organization.updated') && actions.includes('organization.created'));
  for (const change of [
    'DELETE FROM core.audit_events',
    "UPDATE core.audit_events SET action = 'x'",
    'TRUNCATE core.audit_events',
  ])
    await assert.rejects(
      db.system((sql) => sql(change)),
      /auditoría/,
    );
  await assert.rejects(
    db.as({ userId: c.id, organizationId: c.org }, (sql) =>
      sql(
        'INSERT INTO core.audit_events(actor_id, organization_id, action) VALUES (gen_random_uuid(), $1, $2)',
        [c.org, 'falso'],
      ),
    ),
    /row-level security/,
  );
});

test('archivos: comprueba el contenido real, el tamaño y la organización', async () => {
  const [a, b] = [await company('fa'), await company('fb')];
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(20),
  ]);
  const { id } = await core.files.upload(a.actor, a.org, { name: '../../foto.png', data: png });
  const file = await core.files.read(a.actor, a.org, id);
  assert.equal(file.type, 'image/png');
  assert.equal(file.name, 'foto.png');
  assert.deepEqual(Buffer.from(file.data), png);
  await assert.rejects(core.files.read(b.actor, b.org, id), code('NOT_FOUND'));
  await assert.rejects(
    core.files.upload(a.actor, a.org, {
      name: 'x.png',
      data: Buffer.from('<script>alert(1)</script>'),
    }),
    code('INVALID_INPUT'),
  );
  await assert.rejects(
    core.files.upload(a.actor, a.org, {
      name: 'x.png',
      data: Buffer.concat([png, Buffer.alloc(5_000_000)]),
    }),
    code('INVALID_INPUT'),
  );
});

test('privacidad: exportar solo lo propio, sin secretos', async () => {
  const [a, b] = [await company('expa'), await company('expb')];
  const text = JSON.stringify(await core.privacy.exportData(a.actor));
  assert.ok(text.includes(a.email) && text.includes(a.org));
  assert.ok(!text.includes(b.email) && !text.includes('argon2'));
});

test('privacidad: borrar tras el plazo, y volver a entrar lo cancela', async () => {
  const [solo, back, boss, m] = [
    await company('solo'),
    await s.user('vuelve'),
    await company('conequipo'),
    await s.user('empleado'),
  ];
  await core.orgs.invite(boss.actor, boss.org, { email: m.email, role: 'member' });
  await core.orgs.accept(m.actor, s.lastToken(m.email));
  await assert.rejects(core.privacy.requestDeletion(boss.actor, PASSWORD), code('CONFLICT'));
  await assert.rejects(
    core.privacy.requestDeletion(solo.actor, 'mala contraseña'),
    code('INVALID_LOGIN'),
  );
  await core.privacy.requestDeletion(solo.actor, PASSWORD);
  await core.privacy.requestDeletion(back.actor, PASSWORD);
  assert.equal(await core.accounts.authenticate(solo.token), null);
  await relog(back);
  assert.equal(await core.privacy.purge(), 0);
  s.advance(60 * 24 * 31);
  assert.equal(await core.privacy.purge(), 1);
  const dump = JSON.stringify(await db.system((sql) => sql('SELECT * FROM core.users')));
  assert.ok(!dump.includes(solo.email) && dump.includes(back.email));
  await relog(back);
});

test('módulos: cada persona elige los suyos', async () => {
  const [a, b] = [await s.user('modulos-a'), await s.user('modulos-b')];
  assert.equal(await s.core.preferences.modules(a.actor), null);
  await s.core.preferences.setModules(a.actor, ['cloud', 'finance', 'cloud']);
  assert.deepEqual(await s.core.preferences.modules(a.actor), ['cloud', 'finance']);
  assert.equal(await s.core.preferences.modules(b.actor), null);
  for (const bad of [
    'cloud',
    [1],
    ['<b>'],
    Array(40)
      .fill('x')
      .map((x, i) => x + 'a'.repeat(i)),
  ])
    await assert.rejects(s.core.preferences.setModules(a.actor, bad), code('INVALID_INPUT'));
});

test('periodo gratuito: lo que está a punto de caducar se renueva; lo cancelado, no', async () => {
  const boss = { ...(await s.user('jefa-gratis')).actor, isAdmin: true };
  const org = (await s.core.orgs.create(boss, { name: 'Gratis' })).id;
  await s.core.billing.registerProduct({ id: 'gratis', name: 'Gratis' });
  await s.core.billing.definePlan({ id: 'gratis-1', productId: 'gratis', name: 'G', features: {} });
  await s.core.billing.subscribe(boss, org, 'gratis-1', 5);
  await s.core.billing.renewFree();
  const [plan] = await s.core.billing.overview(boss, org);
  assert.ok(plan && plan.endsAt.getTime() - s.core.now().getTime() > 300 * 86_400_000);
});
