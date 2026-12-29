import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, loadConfig } from '@one/config';

test('usa valores seguros por defecto: solo escucha en este ordenador', () => {
  assert.deepEqual(loadConfig({}), {
    environment: 'development',
    host: '127.0.0.1',
    port: 3000,
    logLevel: 'info',
  });
});

test('acepta una configuración completa', () => {
  const c = loadConfig({ NODE_ENV: 'test', HOST: '0.0.0.0', PORT: '8080', LOG_LEVEL: 'error' });
  assert.deepEqual(c, { environment: 'test', host: '0.0.0.0', port: 8080, logLevel: 'error' });
});

for (const PORT of ['abc', '-1', '65536', '80.5', '', ' 80', '0x50', '1e3']) {
  test(`rechaza el puerto ${JSON.stringify(PORT)}`, () => {
    assert.throws(() => loadConfig({ PORT }), ConfigError);
  });
}

test('informa de todos los fallos a la vez y no muestra los valores recibidos', () => {
  assert.throws(
    () =>
      loadConfig({ NODE_ENV: 'valor-privado', PORT: 'valor-privado', LOG_LEVEL: 'x', HOST: '' }),
    (error: unknown) => {
      assert.ok(error instanceof ConfigError);
      for (const key of ['NODE_ENV', 'PORT', 'LOG_LEVEL', 'HOST'])
        assert.match(error.message, new RegExp(key));
      assert.doesNotMatch(error.message, /valor-privado/);
      return true;
    },
  );
});
