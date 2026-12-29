import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createWeb, agents as roster } from '@one/agents';
import { localStore } from '@one/cloud';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from '../src/app.ts';
import { DEMO, seedDemo } from '../src/demo.ts';

const directory = await mkdtemp(join(tmpdir(), 'one-agents-'));
const db = await openDatabase();
const asked: string[] = [];
const origin = 'http://localhost:9998';
const app = await createApp({
  db,
  origin,
  store: localStore(directory, Buffer.alloc(32, 7)),
  logger: createLogger({ level: 'error', write: () => {} }),
  mailer: async () => {},
  allPlans: true,
  backupTime: async () => 0,
  web: createWeb({
    transport: async (url) => {
      asked.push(url.href);
      return {
        status: 200,
        headers: {},
        body:
          url.hostname === 'api.crossref.org'
            ? '{"message":{"items":[]}}'
            : '<rss><item><title>Novedad</title><link>https://nodejs.org/es</link></item></rss>',
      };
    },
  }),
});
await seedDemo(app);
// El trabajo de los agentes dura más que los 5 segundos que se guarda una conexión libre.
app.server.keepAliveTimeout = 60_000;
await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
const at = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/v1`;
const headers: Record<string, string> = { origin, 'content-type': 'application/json' };
after(async () => {
  app.server.close();
  await db.close();
  await rm(directory, { recursive: true, force: true });
});
async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(at + path, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  // biome-ignore lint/suspicious/noExplicitAny: respuesta de prueba
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}
const login = await fetch(`${at}/auth/login`, {
  method: 'POST',
  headers,
  body: JSON.stringify(DEMO),
});
headers.cookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';
const { body: org } = await call('POST', '/orgs', { name: 'Plantilla' });
const hq = `/orgs/${org.id}/agents`;
const drain = async () => {
  for (let i = 0; i < 60 && (await app.agents.work()) > 0; i++);
};

test('todos los agentes con trabajo lo hacen de verdad con las herramientas reales', async () => {
  assert.equal((await call('PUT', hq, { enabled: true, web: true })).status, 200);
  for (const [path, body] of [
    ['tasks', { title: 'Tarea vieja', dueOn: '2020-01-01' }],
    ['notes', { title: 'Cuenta', body: 'El IBAN es ES91 2100 0418 4502 0005 1332' }],
  ] as const)
    assert.equal((await call('POST', `/orgs/${org.id}/${path}`, body)).status, 200, path);
  const { body: state } = await call('PUT', `${hq}/all/state`, { state: 'active' });
  const able = roster.filter((a) => a.duty);
  assert.deepEqual([state.changed, state.unavailable], [able.length, roster.length - able.length]);
  await drain();
  const { body: office } = await call('GET', hq);
  const wrong = office.agents.filter(
    (a: { status: string }) => !['idle', 'waiting', 'unavailable'].includes(a.status),
  );
  const { body: tasks } = await call('GET', `${hq}/tasks`);
  assert.deepEqual(
    wrong.map((a: { id: string }) => [
      a.id,
      tasks.find((t: { agent: string }) => t.agent === a.id)?.summary,
    ]),
    [],
  );
  assert.equal(office.metrics.verified, able.length);
  assert.ok(asked.length > 0 && asked.every((url) => !url.includes(org.id)));
});

test('encuentran problemas reales, sin copiar datos personales en el aviso', async () => {
  const { body: found } = await call('GET', `${hq}/findings`);
  const text = JSON.stringify(found);
  assert.match(text, /1 tarea con retraso/);
  assert.match(text, /datos personales/);
  assert.match(text, /copia de seguridad/i);
  assert.ok(!text.includes('2100'));
});

test('ficha, encargo, aprobación, fuentes y departamento por la API', async () => {
  const profile = await call('GET', `${hq}/ONE-LIFE-LAB-004`);
  assert.equal(profile.body.live.status, 'idle');
  assert.ok(profile.body.instructions.includes('Límite'));
  assert.equal((await call('GET', `${hq}/NADIE`)).status, 404);
  const task = await call('POST', `${hq}/tasks`, { title: 'Investiga robots aspiradores' });
  assert.equal(task.body.tool, 'web.search');
  assert.equal((await call('DELETE', `${hq}/tasks/${task.body.id}`)).status, 204);
  const waiting = await call('GET', `${hq}/tasks?status=waiting`);
  assert.ok(waiting.body.length > 0);
  await call('POST', `${hq}/tasks/${waiting.body[0].id}/decision`, { approve: true });
  await drain();
  const { body: board } = await call('GET', `/orgs/${org.id}/tasks`);
  assert.ok(board.some((t: { title: string }) => t.title === waiting.body[0].title));
  const feed = await call('POST', `${hq}/feeds`, { title: 'Mía', url: 'https://nodejs.org/x' });
  assert.equal(feed.status, 200);
  assert.equal((await call('DELETE', `${hq}/feeds/${feed.body.id}`)).status, 204);
  assert.ok((await call('GET', `${hq}/sources`)).body.length > 0);
  assert.equal((await call('POST', `${hq}/ONE-LIFE-LAB/review`)).status, 200);
  assert.equal((await call('POST', `${hq}/ONE-LIFE-LAB-004/run`)).status, 409);
  await drain();
  assert.ok((await call('GET', `${hq}/activity`)).body.length > 10);
});

test('sin sesión o desde otra organización no se ve nada', async () => {
  const cookie = headers.cookie ?? '';
  delete headers.cookie;
  assert.equal((await call('GET', hq)).status, 401);
  headers.cookie = cookie;
  assert.equal((await call('GET', `/orgs/${crypto.randomUUID()}/agents`)).status, 404);
});
