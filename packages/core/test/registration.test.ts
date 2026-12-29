import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setup } from './helpers.ts';

const s = await setup({ after });

test('registrar el correo de otra persona no cambia la contraseña que ella eligió', async () => {
  const email = 'eva@ejemplo.test';
  const [hers, theirs] = ['la frase larga de Eva', 'la frase larga del intruso'];
  await s.core.accounts.register({ email, password: hers, name: 'Eva' });
  const link = s.lastToken(email);
  await s.core.accounts.register({ email, password: theirs, name: 'Intruso' });
  const other = s.lastToken(email);
  await s.core.accounts.verifyEmail(link);
  await assert.rejects(s.core.accounts.login({ email, password: theirs }));
  const session = await s.core.accounts.login({ email, password: hers });
  assert.ok(session);
  // El enlace del otro registro deja de valer.
  await assert.rejects(s.core.accounts.verifyEmail(other));
  const [user] = await s.db.system((sql) => sql('SELECT name FROM core.users'));
  assert.equal(user?.name, 'Eva');
});
