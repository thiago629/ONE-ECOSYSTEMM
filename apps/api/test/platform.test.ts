import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { post } from '@one/agents';
import { localStore } from '@one/cloud';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from '../src/app.ts';
import { rotate } from '../src/backup.ts';
import { DEMO, seedDemo } from '../src/demo.ts';

const directory = await mkdtemp(join(tmpdir(), 'one-platform-'));
const db = await openDatabase();
const origin = 'http://localhost:9997';
const sent: string[] = [];
const app = await createApp({
  db,
  origin,
  store: localStore(directory, Buffer.alloc(32, 7)),
  logger: createLogger({ level: 'error', write: () => {} }),
  mailer: async () => {},
  allPlans: true,
  post: async (_url, _headers, body) => {
    sent.push(body);
    return 204;
  },
});
await seedDemo(app);
await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
const root = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
const headers: Record<string, string> = { origin, 'content-type': 'application/json' };
after(async () => {
  app.server.close();
  await db.close();
  await rm(directory, { recursive: true, force: true });
});
async function call(method: string, path: string, body?: unknown, extra = headers) {
  const res = await fetch(`${root}/v1${path}`, {
    method,
    headers: extra,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  assert.ok(res.status !== 500, `${method} ${path}: ${text}`);
  // biome-ignore lint/suspicious/noExplicitAny: respuesta de prueba
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any, res };
}
const good = async (method: string, path: string, body?: unknown) => {
  const reply = await call(method, path, body);
  assert.ok(reply.status < 300, `${method} ${path}: ${JSON.stringify(reply.body)}`);
  return reply.body;
};
const login = await call('POST', '/auth/login', DEMO);
headers.cookie = login.res.headers.get('set-cookie')?.split(';')[0] ?? '';
const { id: org } = await good('POST', '/orgs', { name: 'Plataforma' });
const at = `/orgs/${org}`;

test('de una tarea nueva nacen una automatización, un aviso firmado y un total', async () => {
  const rule = await good('POST', `${at}/automations`, {
    name: 'Seguir',
    trigger: 'task.created',
    action: 'note',
    text: 'Nota de {{titulo}}',
    approval: true,
  });
  const hook = await good('POST', `${at}/webhooks`, {
    url: 'https://destino.example/x',
    events: ['task.created'],
  });
  assert.match(hook.secret, /^whsec_/);
  await good('POST', `${at}/tasks`, { title: 'Pintar' });
  await app.tick();
  await app.platform.webhooks.work();
  assert.equal(JSON.parse(sent[0] ?? '{}').data.title, 'Pintar');
  const [run] = await good('GET', `${at}/automations/runs`);
  await good('POST', `${at}/automations/runs/${run.id}/decision`, { approve: true });
  await app.tick();
  assert.equal((await good('GET', `${at}/notes?q=Pintar`)).length, 1);
  assert.ok((await good('GET', `${at}/analytics`)).length >= 1);
  assert.equal((await good('GET', `${at}/webhooks/${hook.id}/deliveries`))[0].status, 'done');
  await good('POST', `${at}/webhooks/${hook.id}/ping`);
  assert.equal((await good('GET', `${at}/webhooks`)).length, 1);
  assert.equal((await call('POST', `${at}/webhooks/deliveries/${hook.id}/retry`)).status, 404);
  await good('PATCH', `${at}/automations/${rule.id}`, { enabled: false });
  assert.equal((await good('GET', `${at}/automations`))[0].enabled, false);
  await good('DELETE', `${at}/automations/${rule.id}`);
  await good('DELETE', `${at}/webhooks/${hook.id}`);
});

test('comentarios, mensajes, soporte, metas e incidencias por la API', async () => {
  const { id: task } = await good('POST', `${at}/tasks`, { title: 'Comentada' });
  const { id: comment } = await good('POST', `${at}/comments`, {
    kind: 'task',
    target: task,
    body: 'Hola',
  });
  assert.equal((await good('GET', `${at}/comments/task/${task}`)).length, 1);
  await good('DELETE', `${at}/comments/${comment}`);
  assert.deepEqual(await good('GET', `${at}/directs`), []);
  assert.deepEqual(await good('GET', `${at}/directs/${task}`), []);
  assert.equal((await call('POST', `${at}/directs/${task}`, { body: 'x' })).status, 404);

  const { id: ticket } = await good('POST', `${at}/support`, { subject: 'Duda', body: '¿Cómo?' });
  await good('POST', `${at}/support/${ticket}/messages`, { body: 'Más datos' });
  assert.equal((await good('GET', `${at}/support/${ticket}`)).messages.length, 2);
  assert.equal((await good('GET', `${at}/support`)).length, 1);
  await good('POST', `${at}/support/${ticket}/close`);
  assert.equal((await call('POST', `/admin/support/${ticket}`, { body: 'x' })).status, 404);
  assert.ok((await call('GET', '/admin/support')).status < 404);
  assert.ok((await call('GET', `/admin/support/${ticket}`)).status < 404);

  const { id: goal } = await good('POST', `${at}/goals`, {
    title: 'Leer',
    kind: 'habit',
    target: 3,
  });
  await good('POST', `${at}/goals/${goal}/mark`);
  assert.equal((await good('GET', `${at}/goals`))[0].streak, 1);
  assert.equal((await call('PATCH', `${at}/goals/${goal}`, { progress: 2 })).status, 404);
  await good('DELETE', `${at}/goals/${goal}`);

  const { id: incident } = await good('POST', `${at}/incidents`, {
    title: 'Aviso',
    severity: 'low',
  });
  await good('POST', `${at}/incidents/${incident}/notes`, { body: 'Revisado' });
  await good('POST', `${at}/incidents/${incident}/close`, { lesson: 'Avisar antes' });
  assert.equal((await good('GET', `${at}/incidents`))[0].status, 'closed');
  assert.ok((await good('GET', '/me/export')).platform.support.length > 0);
});

test('temas, fuentes, recursos, instrucciones y certificados por la API', async () => {
  const [a, b] = [
    await good('POST', `${at}/topics`, { name: 'Uno' }),
    await good('POST', `${at}/topics`, { name: 'Dos' }),
  ];
  const { id: link } = await good('POST', `${at}/topics/links`, {
    from: a.id,
    to: b.id,
    label: 'lleva a',
  });
  assert.deepEqual(await good('GET', `${at}/topics/path?from=${a.id}&to=${b.id}`), ['Uno', 'Dos']);
  await good('DELETE', `${at}/topics/links/${link}`);
  await good('DELETE', `${at}/topics/${b.id}`);
  assert.equal((await good('GET', `${at}/topics`)).topics.length, 1);
  const { id: source } = await good('POST', `${at}/sources`, { title: 'Libro' });
  assert.equal((await good('GET', `${at}/sources`)).length, 1);
  await good('DELETE', `${at}/sources/${source}`);
  const { id: asset } = await good('POST', `${at}/assets`, {
    title: 'Charla',
    kind: 'presentation',
    origin: 'own',
    body: 'Uno\n---\nDos',
  });
  await good('PUT', `${at}/assets/${asset}`, { body: 'Otra', version: 1 });
  assert.equal((await good('GET', `${at}/assets/${asset}`)).version, 2);
  assert.equal((await good('GET', `${at}/assets`)).length, 1);
  await good('PUT', `${at}/brand`, { main: '#112233', accent: '#445566' });
  assert.equal((await good('GET', `${at}/brand`)).accent, '#445566');
  await good('DELETE', `${at}/assets/${asset}`);
  const { id: prompt } = await good('POST', `${at}/prompts`, { name: 'P', body: 'Hola {{quien}}' });
  assert.equal(
    (await good('POST', `${at}/prompts/${prompt}/fill`, { quien: 'Ana' })).text,
    'Hola Ana',
  );
  await good('POST', `${at}/prompts/${prompt}/use`, { version: 1 });
  assert.equal((await good('GET', `${at}/prompts`)).length, 1);
  await good('DELETE', `${at}/prompts/${prompt}`);

  const { id: course } = await good('POST', `${at}/courses`, { title: 'Curso', summary: '' });
  await good('POST', `${at}/courses/${course}/lessons`, {
    title: 'L',
    body: 'B',
    question: '¿?',
    options: ['sí', 'no'],
    correct: 0,
  });
  const { lessons } = await good('GET', `${at}/courses/${course}`);
  await good('POST', `${at}/lessons/${lessons[0].id}/answer`, { option: 0 });
  const { id: certificate } = await good('POST', `${at}/certificates`, { course });
  assert.equal((await good('GET', `${at}/certificates`)).length, 1);
  const open = await call('GET', `/public/certificates/${certificate}`, undefined, {});
  assert.deepEqual([open.status, open.body.valid], [200, true]);
  await good('POST', `${at}/certificates/${certificate}/revoke`);
});

test('segundo factor por la API', async () => {
  const { password } = DEMO;
  assert.deepEqual(await good('GET', '/me/second-factor'), { enabled: false, left: 0 });
  assert.match((await good('POST', '/me/second-factor', { password })).svg, /^<svg/);
  assert.equal((await call('POST', '/me/second-factor/confirm', { code: '1' })).status, 400);
  await good('POST', '/me/second-factor/disable', { password });
});

test('el portal documenta solo lo que existe y el cliente de JavaScript lo usa', async () => {
  const { body: doc } = await call('GET', '/openapi.json', undefined, {});
  assert.equal(doc.openapi, '3.1.0');
  const paths = Object.keys(doc.paths);
  assert.ok(paths.includes('/v1/orgs/{org}/tasks'));
  assert.ok(!paths.some((path) => /finance|directs|support/.test(path)));
  for (const path of paths) assert.ok(doc.paths[path].get.summary, `${path} no explica qué hace`);

  const { secret } = await good('POST', `${at}/keys`, { name: 'SDK' });
  const source = join(import.meta.dirname, '../../portal/public/one-sdk.js');
  const { One } = await import(pathToFileURL(source).href);
  const one = new One({ url: root, key: secret, organization: org });
  assert.ok((await one.tasks()).some((t: { title: string }) => t.title === 'Comentada'));
  await assert.rejects(new One({ url: root, key: 'mala', organization: org }).tasks(), /sesión/);
});

test('un webhook real nunca llega a este ordenador', async () => {
  await assert.rejects(post(new URL('https://localhost/'), {}, '{}'));
  await assert.rejects(post(new URL('http://a.example/'), {}, '{}'));
});

test('copias: conserva las últimas y una por mes; borra el resto y sus archivos sueltos', async () => {
  const target = join(directory, 'copias');
  const make = async (day: string, sha: string) => {
    const folder = join(target, `${day}T10-00-00-000Z`);
    await mkdir(folder, { recursive: true });
    await mkdir(join(target, 'files'), { recursive: true });
    await writeFile(join(target, 'files', sha), 'x');
    await writeFile(
      join(folder, 'manifest.json'),
      JSON.stringify({ database: '', files: [{ key: 'a', sha256: sha }] }),
    );
  };
  const sha = (n: number) => String(n).padStart(64, '0');
  await make('2026-11-01', sha(1));
  await make('2026-11-02', sha(2));
  await make('2026-12-01', sha(3));
  await make('2026-12-02', sha(4));
  await make('2026-12-03', sha(4));
  await mkdir(join(target, 'mis cosas'));
  assert.equal(await rotate(target, 1), 2);
  assert.deepEqual((await readdir(target)).map((name) => name.slice(0, 10)).sort(), [
    '2026-11-01',
    '2026-12-01',
    '2026-12-03',
    'files',
    'mis cosas',
  ]);
  assert.deepEqual(await readdir(join(target, 'files')), [sha(1), sha(3), sha(4)]);
  assert.equal(await rotate(join(directory, 'nada'), 1), 0);
});
