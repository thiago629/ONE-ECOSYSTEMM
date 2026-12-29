import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createCore, createVault } from '../src/index.ts';
import { fromBase32, totp } from '../src/totp.ts';
import { PASSWORD, setup } from './helpers.ts';

const s = await setup({ after });

test('caja fuerte: cierra, abre y no se deja cambiar de sitio', () => {
  const vault = createVault(Buffer.alloc(32, 1));
  const sealed = vault.seal('secreto', 'a');
  assert.doesNotMatch(sealed, /secreto/);
  assert.notEqual(sealed, vault.seal('secreto', 'a'));
  assert.equal(vault.open(sealed, 'a'), 'secreto');
  assert.throws(() => vault.open(sealed, 'b'), /clave de cifrado/);
  assert.throws(() => createVault(Buffer.alloc(32, 2)).open(sealed, 'a'), /clave de cifrado/);
  assert.throws(() => createVault().open(sealed, 'a'), /clave de cifrado/);
  // Lo guardado antes de tener caja fuerte sigue valiendo.
  assert.equal(vault.open('ANTIGUO', 'a'), 'ANTIGUO');
  assert.equal(createVault().seal('x', 'a'), 'x');
  const data = vault.sealBytes(Buffer.from('copia'), 'c');
  assert.equal(vault.openBytes(data, 'c').toString(), 'copia');
  assert.throws(() => createVault(Buffer.alloc(5)), /32/);
});

test('la clave del segundo factor se guarda cifrada, también la que ya existía', async () => {
  const { actor, email } = await s.user('ana');
  const old = await s.core.accounts.secondFactor.start(actor, PASSWORD);
  const stored = async () =>
    (await s.db.system((sql) => sql('SELECT secret FROM core.second_factors')))[0]?.secret;
  assert.equal(await stored(), old.secret);
  const now = () => new Date('2027-01-10T10:00:00Z');
  const core = createCore({ db: s.db, mailer: async () => {}, now, key: Buffer.alloc(32, 3) });
  await core.accounts.secondFactor.protect();
  assert.match(await stored(), /^v1\./);
  const code = totp(fromBase32(old.secret), Math.floor(now().getTime() / 30_000));
  assert.equal((await core.accounts.secondFactor.confirm(actor, code)).recoveryCodes.length, 8);
  await core.accounts.secondFactor.protect();
  await core.accounts.secondFactor.disable(actor, PASSWORD);
  const { secret } = await core.accounts.secondFactor.start(actor, PASSWORD);
  assert.notEqual(await stored(), secret);
  assert.ok(email);
});

test('avisa al entrar desde un dispositivo nuevo o tras varios fallos', async () => {
  const { actor, email } = await s.user('eva');
  const notices = async () =>
    (await s.core.notifications.list(actor)).map((n: { title: string }) => n.title);
  const enter = (userAgent: string, password = PASSWORD) =>
    s.core.accounts.login({ email, password, userAgent });
  assert.deepEqual(await notices(), []);
  await enter('Firefox/120.0');
  assert.equal((await notices()).length, 1);
  await enter('Firefox/121.0');
  assert.equal((await notices()).length, 1, 'actualizar el navegador no es otro dispositivo');
  for (let i = 0; i < 3; i++) await assert.rejects(enter('Firefox/121.0', 'no es esta frase'));
  await enter('Firefox/121.0');
  assert.match((await notices()).join(), /3 intentos fallidos/);
  await enter('Firefox/121.0');
  assert.equal((await notices()).length, 2);
});

test('cambiar la clave: lo cerrado con la anterior se abre y se vuelve a cerrar con la nueva', () => {
  const [before, after] = [Buffer.alloc(32, 3), Buffer.alloc(32, 4)];
  const old = createVault(before).seal('secreto', 'a');
  const vault = createVault(after, before);
  assert.equal(vault.open(old, 'a'), 'secreto');
  const renewed = vault.renew(old, 'a') ?? '';
  assert.equal(createVault(after).open(renewed, 'a'), 'secreto');
  assert.equal(vault.renew(renewed, 'a'), null);
  assert.equal(vault.open(vault.renew('ANTIGUO', 'a') ?? '', 'a'), 'ANTIGUO');
  assert.equal(createVault().renew('ANTIGUO', 'a'), null);
  assert.throws(() => createVault(after).renew(old, 'a'), /clave de cifrado/);
});
