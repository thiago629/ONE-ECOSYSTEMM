import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogger, runHealthChecks } from '@one/observability';

const capture = (level: 'debug' | 'info' | 'warn' | 'error' = 'debug') => {
  const lines: string[] = [];
  return { lines, log: createLogger({ level, write: (line) => lines.push(line) }) };
};

test('escribe una línea JSON con fecha, nivel, mensaje y datos', () => {
  const { lines, log } = capture();
  log.info('hola', { requestId: 'r1' });
  const entry = JSON.parse(lines[0] ?? '');
  assert.equal(entry.level, 'info');
  assert.equal(entry.message, 'hola');
  assert.equal(entry.data.requestId, 'r1');
  assert.ok(!Number.isNaN(Date.parse(entry.time)));
});

test('respeta el nivel mínimo', () => {
  const { lines, log } = capture('warn');
  log.debug('a');
  log.info('b');
  log.warn('c');
  log.error('d');
  assert.equal(lines.length, 2);
});

test('oculta secretos y datos personales, también dentro de listas y objetos', () => {
  const { lines, log } = capture();
  log.info('x', {
    password: 'S3creto',
    user: { Email: 'S3creto', apiKey: 'S3creto', id: 'u1' },
    list: [{ access_token: 'S3creto', 'Set-Cookie': 'S3creto', Authorization: 'S3creto' }],
  });
  assert.doesNotMatch(lines[0] ?? '', /S3creto/);
  assert.match(lines[0] ?? '', /u1/);
});

test('un error se registra sin romper y los ciclos no bloquean el registro', () => {
  const { lines, log } = capture();
  const loop: Record<string, unknown> = {};
  loop.self = loop;
  log.error('fallo', { error: new TypeError('roto'), loop, big: 10n });
  const { data } = JSON.parse(lines[0] ?? '');
  assert.deepEqual(data.error, { name: 'TypeError', message: 'roto' });
  assert.equal(data.loop.self, '[ciclo]');
  assert.equal(data.big, '10');
});

test('salud: correcta solo si todas las comprobaciones pasan', async () => {
  assert.deepEqual(await runHealthChecks({ a: async () => {} }), {
    status: 'ok',
    checks: { a: 'ok' },
  });
  assert.deepEqual(await runHealthChecks({}), { status: 'ok', checks: {} });
  const failed = await runHealthChecks({
    a: async () => {},
    b: () => {
      throw new Error('detalle interno');
    },
  });
  assert.deepEqual(failed, { status: 'error', checks: { a: 'ok', b: 'error' } });
});

test('salud: una comprobación colgada falla por tiempo', async () => {
  const result = await runHealthChecks({ lenta: () => new Promise(() => {}) }, 20);
  assert.deepEqual(result, { status: 'error', checks: { lenta: 'error' } });
});
