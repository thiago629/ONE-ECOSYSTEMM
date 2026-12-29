import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, loadConfig, loadPlatform } from '@one/config';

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

test('plataforma: en producción exige https y clave de cifrado, sin mostrar valores', () => {
  const local = loadConfig({});
  assert.deepEqual(loadPlatform({}, local), {
    dataDir: '.data',
    origin: 'http://localhost:3000',
    trustedProxies: 0,
  });
  const live = loadConfig({ NODE_ENV: 'production' });
  assert.throws(
    () => loadPlatform({ PUBLIC_ORIGIN: 'http://a.test' }, live),
    /PUBLIC_ORIGIN[\s\S]*ENCRYPTION_KEY/,
  );
  assert.throws(
    () => loadPlatform({ ENCRYPTION_KEY: 'valor-secreto' }, local),
    (error: Error) => !error.message.includes('valor-secreto'),
  );
  const ok = loadPlatform(
    { PUBLIC_ORIGIN: 'https://a.test', ENCRYPTION_KEY: 'ab'.repeat(32) },
    live,
  );
  assert.equal(ok.encryptionKey?.length, 32);
});

test('clave anterior y servidores intermedios: se comprueban', () => {
  const config = loadConfig({});
  const good = loadPlatform(
    { ENCRYPTION_KEY_PREVIOUS: 'ab'.repeat(32), TRUSTED_PROXIES: '2' },
    config,
  );
  assert.equal(good.previousKey?.length, 32);
  assert.equal(good.trustedProxies, 2);
  assert.equal(loadPlatform({}, config).trustedProxies, 0);
  for (const bad of [{ ENCRYPTION_KEY_PREVIOUS: 'corta' }, { TRUSTED_PROXIES: 'todos' }])
    assert.throws(() => loadPlatform(bad, config), ConfigError);
});
