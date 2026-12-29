import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, setup } from './helpers.ts';

const s = await setup({ after });

test('registrar el correo de otra persona no cambia la contraseña que ella eligió', async () => {
  const email = 'eva@ejemplo.test';
  const [hers, theirs] = ['la frase larga de Eva', 'la frase larga del intruso'];
  await s.core.accounts.register({ email, password: hers, name: 'Eva' });
  const link = s.lastToken(email);
  await s.core.accounts.register({ email, password: theirs, name: 'Intruso' });
  const other = s.lastToken(email);
  await s.core.accounts.verifyEmail(link, hers);
  await assert.rejects(s.core.accounts.login({ email, password: theirs }));
  const session = await s.core.accounts.login({ email, password: hers });
  assert.ok(session);
  // El enlace del otro registro deja de valer.
  await assert.rejects(s.core.accounts.verifyEmail(other, theirs));
  const [user] = await s.db.system((sql) => sql('SELECT name FROM core.users'));
  assert.equal(user?.name, 'Eva');
});

test('abrir un enlace que no pediste no activa la cuenta de quien te registró', async () => {
  const email = 'olga@ejemplo.test';
  await s.core.accounts.register({ email, password: 'la frase larga del intruso', name: 'X' });
  const link = s.lastToken(email);
  await assert.rejects(s.core.accounts.verifyEmail(link, undefined), code('INVALID_LOGIN'));
  await assert.rejects(
    s.core.accounts.verifyEmail(link, 'la frase larga de Olga'),
    code('INVALID_LOGIN'),
  );
  // Equivocarse no gasta el enlace, pero hay un tope de intentos.
  for (let i = 0; i < 8; i++) await assert.rejects(s.core.accounts.verifyEmail(link, 'mal'));
  await assert.rejects(s.core.accounts.verifyEmail(link, 'mal'), code('RATE_LIMITED'));
  const [user] = await s.db.system((sql) =>
    sql('SELECT status FROM core.users WHERE email = $1', [email]),
  );
  assert.equal(user?.status, 'pending');
});
