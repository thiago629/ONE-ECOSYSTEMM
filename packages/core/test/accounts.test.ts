import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, PASSWORD, setup } from './helpers.ts';

const s = await setup({ after });
const { accounts } = s.core;

test('sin verificar el correo no se puede entrar; el token sirve una sola vez', async () => {
  const email = 'nueva@ejemplo.test';
  await accounts.register({ email: '  Nueva@Ejemplo.test ', password: PASSWORD, name: 'Nueva' });
  await assert.rejects(accounts.login({ email, password: PASSWORD }), code('INVALID_LOGIN'));
  const token = s.lastToken(email);
  await accounts.verifyEmail(token, PASSWORD);
  await assert.rejects(accounts.verifyEmail(token, PASSWORD), code('INVALID_TOKEN'));
  assert.ok((await accounts.login({ email, password: PASSWORD })).token);
});

test('registrar un correo existente no lo revela ni cambia la contraseña', async () => {
  const ana = await s.user('ana');
  await accounts.register({ email: ana.email, password: 'otra contraseña distinta', name: 'X' });
  assert.equal(s.mails.at(-1)?.template, 'already-registered');
  assert.ok(await accounts.login({ email: ana.email, password: PASSWORD }));
});

test('valida los datos de entrada', async () => {
  const base = { email: 'v@ejemplo.test', password: PASSWORD, name: 'V' };
  for (const bad of [
    { email: 'no-es-correo' },
    { password: 'corta' },
    { name: ' ' },
    { password: 'a'.repeat(300) },
  ])
    await assert.rejects(accounts.register({ ...base, ...bad }), code('INVALID_INPUT'));
});

test('el mismo error con cuenta inexistente y con contraseña incorrecta', async () => {
  const { email } = await s.user('beto');
  const messages = [];
  for (const attempt of [
    { email, password: 'incorrecta 12345' },
    { email: 'nadie@ejemplo.test', password: PASSWORD },
  ])
    messages.push(await accounts.login(attempt).catch((e) => `${e.code} ${e.message}`));
  assert.equal(messages[0], messages[1]);
});

test('bloquea tras demasiados intentos y se recupera con el tiempo', async () => {
  const { email } = await s.user('fuerza');
  for (let i = 0; i < 10; i++)
    await accounts.login({ email, password: 'incorrecta 12345' }).catch(() => {});
  await assert.rejects(accounts.login({ email, password: PASSWORD }), code('RATE_LIMITED'));
  s.advance(16);
  assert.ok(await accounts.login({ email, password: PASSWORD }));
});

test('cerrar, revocar y caducar sesiones', async () => {
  const u = await s.user('carla');
  const other = await accounts.login({ email: u.email, password: PASSWORD });
  assert.equal((await accounts.listSessions(u.actor)).length, 2);
  const stranger = await s.user('intruso');
  const otherActor = await accounts.authenticate(other.token);
  await assert.rejects(
    accounts.revokeSession(stranger.actor, otherActor?.sessionId ?? ''),
    code('NOT_FOUND'),
  );
  await accounts.revokeSession(u.actor, otherActor?.sessionId ?? '');
  assert.equal(await accounts.authenticate(other.token), null);
  await accounts.logout(u.actor);
  assert.equal(await accounts.authenticate(u.token), null);
  s.advance(60 * 24 * 31);
  assert.equal(await accounts.authenticate(stranger.token), null);
  assert.equal(await accounts.authenticate('inventado'), null);
});

test('recuperar contraseña: caduca, un solo uso y cierra las sesiones', async () => {
  const u = await s.user('dario');
  await accounts.requestRecovery('nadie2@ejemplo.test');
  await accounts.requestRecovery(u.email);
  const expired = s.lastToken(u.email);
  s.advance(61);
  await assert.rejects(accounts.recover(expired, 'contraseña nueva 1'), code('INVALID_TOKEN'));
  await accounts.requestRecovery(u.email);
  const token = s.lastToken(u.email);
  await assert.rejects(accounts.verifyEmail(token, PASSWORD), code('INVALID_TOKEN'));
  await accounts.recover(token, 'contraseña nueva 1');
  await assert.rejects(accounts.recover(token, 'contraseña nueva 2'), code('INVALID_TOKEN'));
  assert.equal(await accounts.authenticate(u.token), null);
  assert.ok(await accounts.login({ email: u.email, password: 'contraseña nueva 1' }));
});

test('cambiar la contraseña exige la actual y cierra las otras sesiones', async () => {
  const u = await s.user('elena');
  const other = await accounts.login({ email: u.email, password: PASSWORD });
  await assert.rejects(
    accounts.changePassword(u.actor, 'no es esta', 'contraseña nueva 1'),
    code('INVALID_LOGIN'),
  );
  await accounts.changePassword(u.actor, PASSWORD, 'contraseña nueva 1');
  assert.equal(await accounts.authenticate(other.token), null);
  assert.ok(await accounts.authenticate(u.token));
});

test('la base de datos no guarda contraseñas ni tokens legibles', async () => {
  const u = await s.user('hash');
  const dump = JSON.stringify(
    await s.db.system(async (sql) => [
      await sql('SELECT * FROM core.users'),
      await sql('SELECT * FROM core.sessions'),
      await sql('SELECT * FROM core.tokens'),
    ]),
  );
  for (const secret of [PASSWORD, u.token, s.lastToken(u.email)]) assert.ok(!dump.includes(secret));
});

test('solo un administrador global puede suspender una cuenta', async () => {
  const u = await s.user('victima');
  const boss = await s.user('jefa');
  await assert.rejects(s.core.admin.suspendUser(boss.actor, u.id), code('FORBIDDEN'));
  await s.db.system((sql) => sql('UPDATE core.users SET is_admin = true WHERE id = $1', [boss.id]));
  const actor = await accounts.authenticate(boss.token);
  assert.ok(actor);
  await s.core.admin.suspendUser(actor, u.id);
  assert.equal(await accounts.authenticate(u.token), null);
  await assert.rejects(
    accounts.login({ email: u.email, password: PASSWORD }),
    code('INVALID_LOGIN'),
  );
  await s.core.admin.reactivateUser(actor, u.id);
  assert.ok(await accounts.login({ email: u.email, password: PASSWORD }));
});
