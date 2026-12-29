import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { type TestContext, test } from 'node:test';
import { createLogger, type HealthCheck } from '@one/observability';
import { createApiServer } from '../src/server.ts';

async function start(t: TestContext, checks: Record<string, HealthCheck> = {}) {
  const lines: string[] = [];
  const logger = createLogger({ level: 'debug', write: (line) => lines.push(line) });
  const server = createApiServer({ logger, checks });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, lines };
}

test('GET /health/live responde aunque una dependencia falle', async (t) => {
  const { url } = await start(t, {
    db: async () => {
      throw new Error('caída');
    },
  });
  const res = await fetch(`${url}/health/live`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('GET /health/ready da 503 si falla una dependencia y no revela el motivo', async (t) => {
  const { url } = await start(t, {
    db: async () => {
      throw new Error('clave-interna');
    },
  });
  const res = await fetch(`${url}/health/ready`);
  const body = await res.text();
  assert.equal(res.status, 503);
  assert.deepEqual(JSON.parse(body), { status: 'error', checks: { db: 'error' } });
  assert.doesNotMatch(body, /clave-interna/);
});

test('GET /health/ready da 200 si todo va bien', async (t) => {
  const { url } = await start(t, { db: async () => {} });
  assert.equal((await fetch(`${url}/health/ready`)).status, 200);
});

test('una ruta desconocida devuelve el error estándar con su identificador', async (t) => {
  const { url } = await start(t);
  const res = await fetch(`${url}/nada`);
  const body = await res.json();
  assert.equal(res.status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.equal(body.error.requestId, res.headers.get('x-request-id'));
});

test('un método no permitido devuelve 405 e indica los permitidos', async (t) => {
  const { url } = await start(t);
  const res = await fetch(`${url}/health/live`, { method: 'POST' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD');
});

test('pone cabeceras de seguridad y no acepta el identificador del cliente', async (t) => {
  const { url } = await start(t);
  const res = await fetch(`${url}/health/live`, { headers: { 'x-request-id': 'falso' } });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
});

test('el registro guarda la ruta sin los parámetros de la dirección', async (t) => {
  const { url, lines } = await start(t);
  await (await fetch(`${url}/health/live?token=S3creto`)).text();
  assert.match(lines.join(), /health\/live/);
  assert.doesNotMatch(lines.join(), /S3creto/);
});
