import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { totp } from '../src/totp.ts';
import { code, PASSWORD, setup } from './helpers.ts';

const s = await setup({ after });
const { accounts } = s.core;
const decode = (secret: string) => {
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
};
const current = (secret: string) =>
  totp(decode(secret), Math.floor(s.core.now().getTime() / 30_000));
async function protect(name: string) {
  const u = await s.user(name);
  const { secret, uri } = await accounts.secondFactor.start(u.actor, PASSWORD);
  assert.match(uri, /^otpauth:\/\/totp\/ONE/);
  const { recoveryCodes } = await accounts.secondFactor.confirm(u.actor, current(secret));
  s.advance(1);
  return { ...u, secret, recoveryCodes };
}

test('los códigos coinciden con los ejemplos oficiales del RFC 6238', () => {
  const key = Buffer.from('12345678901234567890');
  for (const [time, expected] of [
    [59, '287082'],
    [1111111109, '081804'],
    [2000000000, '279037'],
  ] as const)
    assert.equal(totp(key, Math.floor(time / 30)), expected);
});

test('con segundo factor, la contraseña sola no basta y un código no vale dos veces', async () => {
  const u = await protect('doble');
  const login = (extra: object) =>
    accounts.login({ email: u.email, password: PASSWORD, ...extra });
  await assert.rejects(login({}), code('CODE_REQUIRED'));
  await assert.rejects(login({ code: '000000' }), code('INVALID_LOGIN'));
  // Con la contraseña mal no se dice si hay segundo factor.
  await assert.rejects(
    accounts.login({ email: u.email, password: 'otra frase muy larga' }),
    code('INVALID_LOGIN'),
  );
  const good = current(u.secret);
  assert.ok((await login({ code: good })).token);
  await assert.rejects(login({ code: good }), code('INVALID_LOGIN'));
});

test('cada código de recuperación sirve una vez; al apagarlo, vuelve a bastar la contraseña', async () => {
  const u = await protect('rescate');
  assert.equal(new Set(u.recoveryCodes).size, 8);
  const [first] = u.recoveryCodes;
  const login = (extra: object) =>
    accounts.login({ email: u.email, password: PASSWORD, ...extra });
  assert.ok((await login({ code: first })).token);
  await assert.rejects(login({ code: first }), code('INVALID_LOGIN'));
  assert.deepEqual(await accounts.secondFactor.status(u.actor), { enabled: true, left: 7 });
  await assert.rejects(
    accounts.secondFactor.disable(u.actor, 'otra frase muy larga'),
    code('INVALID_LOGIN'),
  );
  await accounts.secondFactor.disable(u.actor, PASSWORD);
  assert.ok((await login({})).token);
});

test('sin confirmar no se activa, y no se puede reemplazar uno activo', async () => {
  const u = await s.user('medias');
  await accounts.secondFactor.start(u.actor, PASSWORD);
  await assert.rejects(accounts.secondFactor.confirm(u.actor, '123'), code('INVALID_INPUT'));
  assert.ok((await accounts.login({ email: u.email, password: PASSWORD })).token);
  const p = await protect('activo');
  await assert.rejects(accounts.secondFactor.start(p.actor, PASSWORD), code('CONFLICT'));
});
