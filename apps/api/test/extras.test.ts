import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { localStore } from '@one/cloud';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from '../src/app.ts';
import { backup, restore } from '../src/backup.ts';
import { DEMO, seedDemo } from '../src/demo.ts';

const directory = await mkdtemp(join(tmpdir(), 'one-extras-'));
const db = await openDatabase();
const origin = 'http://localhost:9996';
const key = Buffer.alloc(32, 7);
const sent: Record<string, string>[] = [];
const app = await createApp({
  db,
  key,
  origin,
  store: localStore(directory, key),
  logger: createLogger({ level: 'error', write: () => {} }),
  mailer: async () => {},
  allPlans: true,
  liveCheck: 50,
  post: async (_url, headers) => {
    sent.push(headers);
    return 204;
  },
});
await seedDemo(app);
await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
const root = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/v1`;
const headers: Record<string, string> = { origin, 'content-type': 'application/json' };
after(async () => {
  app.live.close();
  app.server.close();
  await db.close();
  await rm(directory, { recursive: true, force: true });
});
const call = (method: string, path: string, body?: unknown, extra = headers) =>
  fetch(root + path, { method, headers: extra, ...(body ? { body: JSON.stringify(body) } : {}) });
// biome-ignore lint/suspicious/noExplicitAny: respuesta de prueba
const good = async (method: string, path: string, body?: unknown): Promise<any> => {
  const res = await call(method, path, body);
  const text = await res.text();
  assert.ok(res.ok, `${method} ${path}: ${text}`);
  return text ? JSON.parse(text) : null;
};
const entry = await call('POST', '/auth/login', DEMO);
headers.cookie = entry.headers.get('set-cookie')?.split(';')[0] ?? '';
const org = (await good('GET', '/me')).organizations[0].id;
const at = `/orgs/${org}`;

test('avisos al instante: solo dicen qué ha cambiado y solo a quien es de la organización', async () => {
  assert.equal((await call('GET', `${at}/live`, undefined, { origin })).status, 401);
  const stranger = '00000000-0000-4000-8000-000000000000';
  assert.equal((await call('GET', `/orgs/${stranger}/live`)).status, 404);
  const stream = await call('GET', `${at}/live`);
  assert.equal(stream.headers.get('content-type'), 'text/event-stream');
  const reader = stream.body?.getReader();
  let text = '';
  const until = async (wanted: string) => {
    while (!text.includes(wanted)) {
      const part = await reader?.read();
      if (!part || part.done) break;
      text += Buffer.from(part.value).toString();
    }
  };
  await good('POST', `${at}/tasks`, { title: 'Título privado' });
  await until('event: tasks');
  assert.match(text, /event: tasks\ndata: \{\}\n\n/);
  assert.doesNotMatch(text, /privado/);
  await reader?.cancel();
});

test('avisos al instante: caducar la sesión los corta y desconectarse de golpe no rompe nada', async () => {
  const { headers: reply } = await call('POST', '/auth/login', DEMO);
  const cookie = reply.get('set-cookie')?.split(';')[0] ?? '';
  const mine = { origin, cookie };
  const cancel = new AbortController();
  await fetch(`${root}${at}/live`, { headers: mine, signal: cancel.signal });
  cancel.abort();
  // Doce pantallas: las más antiguas se cierran y las demás siguen.
  const streams = await Promise.all(
    Array.from({ length: 12 }, () => call('GET', `${at}/live`, undefined, mine)),
  );
  await good('POST', `${at}/tasks`, { title: 'Sigue en pie' });
  await db.system((sql) =>
    sql(
      'UPDATE core.sessions SET expires_at = now() WHERE id = (SELECT id FROM core.sessions ORDER BY created_at DESC LIMIT 1)',
    ),
  );
  // Solo termina de leerse si el servidor las ha cerrado todas.
  await Promise.all(streams.map((stream) => stream.text()));
  assert.equal((await call('GET', `${at}/tasks`)).status, 200);
});

test('agenda, canales y pista por la API', async () => {
  const date = { startsAt: '2027-05-03T08:00:00Z', endsAt: '2027-05-03T09:00:00Z' };
  const cita = await good('POST', `${at}/appointments`, {
    title: 'Diaria',
    ...date,
    repeats: 'day',
    zone: 'Europe/Madrid',
  });
  const span = 'from=2027-05-03T00:00:00Z&to=2027-05-06T00:00:00Z';
  assert.equal((await good('GET', `${at}/appointments?${span}`)).length, 3);
  assert.equal(
    (await call('GET', `${at}/agenda.ics`)).headers.get('content-type'),
    'text/calendar',
  );
  await good('DELETE', `${at}/appointments/${cita.id}`);
  const [channel] = await good('GET', `${at}/channels`);
  await good('PUT', `${at}/channels/${channel.id}/rules`, { rules: 'Con respeto.' });
  await good('POST', `${at}/channels/${channel.id}/messages`, { body: 'Hola equipo' });
  assert.equal((await good('GET', `${at}/channels/${channel.id}/summary`)).messages, 1);
  assert.deepEqual(await good('GET', `${at}/appeals`), []);
  assert.deepEqual(await good('GET', `${at}/removed`), []);
  const none = '00000000-0000-4000-8000-000000000000';
  assert.equal((await call('POST', `${at}/messages/${none}/appeal`, { reason: 'x' })).status, 404);
  assert.equal((await call('POST', `${at}/appeals/${none}`, { decision: 'accept' })).status, 404);
  const [course] = await good('GET', `${at}/courses`);
  const { lessons } = await good('GET', `${at}/courses/${course.id}`);
  assert.match((await good('POST', `${at}/lessons/${lessons[0].id}/hint`)).text, /batería/);
});

test('entorno de pruebas: otra organización, con su clave y datos inventados', async () => {
  const sandbox = await good('POST', '/sandbox');
  assert.notEqual(sandbox.id, org);
  const auth = { authorization: `Bearer ${sandbox.secret}` };
  const tasks = await call('GET', `/orgs/${sandbox.id}/tasks`, undefined, auth);
  assert.ok(((await tasks.json()) as unknown[]).length > 0);
  assert.equal((await call('GET', `${at}/tasks`, undefined, auth)).status, 401);
  assert.equal((await call('POST', '/sandbox')).status, 409);
});

test('la clave de los webhooks y la copia de la base se guardan cifradas', async () => {
  const hook = await good('POST', `${at}/webhooks`, {
    url: 'https://destino.example/x',
    events: ['task.created'],
  });
  const [row] = await db.system((sql) => sql('SELECT secret FROM platform.webhooks'));
  assert.match(row?.secret, /^v1\./);
  await db.system((sql) => sql('UPDATE platform.webhooks SET secret = $1', [hook.secret]));
  await app.platform.webhooks.protect();
  const [sealed] = await db.system((sql) => sql('SELECT secret FROM platform.webhooks'));
  assert.match(sealed?.secret, /^v1\./);
  await good('POST', `${at}/webhooks/${hook.id}/ping`);
  await app.platform.webhooks.work();
  assert.match(sent[0]?.['webhook-signature'] ?? '', /^v1,/);

  const target = join(directory, 'copias');
  const vault = app.core.vault;
  const name = await backup(db, join(directory, 'nada'), target, new Date(), vault);
  const saved = await readFile(join(target, name, 'database.tar.gz'));
  assert.notEqual(saved.subarray(0, 2).toString('hex'), '1f8b');
  await assert.rejects(restore(target, name, join(directory, 'a')), /clave de cifrado/);
  const { database } = await restore(target, name, join(directory, 'a'), vault);
  assert.equal(database.subarray(0, 2).toString('hex'), '1f8b');
});
