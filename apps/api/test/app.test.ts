import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { localStore } from '@one/cloud';
import type { Mail } from '@one/core';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from '../src/app.ts';
import { backup, lastBackupTime, restore } from '../src/backup.ts';
import { DEMO, seedDemo } from '../src/demo.ts';
import { localModel } from '../src/local-model.ts';

const ORIGIN = 'http://localhost:9999';
const directory = await mkdtemp(join(tmpdir(), 'one-api-'));
const secret = randomBytes(32);
const mails: Mail[] = [];
const lines: string[] = [];
const db = await openDatabase();
const options = {
  origin: ORIGIN,
  logger: createLogger({ level: 'debug', write: (line) => lines.push(line) }),
  mailer: async (mail: Mail) => void mails.push(mail),
};
const app = await createApp({
  ...options,
  db,
  store: localStore(join(directory, 'files'), secret),
});
let base = '';
before(async () => {
  await seedDemo(app);
  await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(async () => {
  app.server.close();
  await db.close();
  await rm(directory, { recursive: true, force: true });
});

// biome-ignore lint/suspicious/noExplicitAny: respuesta de prueba
type Reply = { status: number; body: any; headers: Headers };
function client(cookie = '') {
  let session = cookie;
  return async (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply> => {
    const raw = body instanceof Uint8Array;
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: ORIGIN }),
        ...(body && !raw ? { 'content-type': 'application/json' } : {}),
        ...(session ? { cookie: session } : {}),
        ...headers,
      },
      ...(body ? { body: raw ? new Uint8Array(body) : JSON.stringify(body) } : {}),
    });
    const set = res.headers.get('set-cookie');
    if (set) session = set.split(';')[0] ?? '';
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: /json/.test(res.headers.get('content-type') ?? '') ? JSON.parse(text) : text,
    };
  };
}
async function login() {
  const call = client();
  assert.equal((await call('POST', '/v1/auth/login', DEMO)).status, 200);
  const me = (await call('GET', '/v1/me')).body;
  return {
    call,
    org: me.organizations.find((o: { name: string }) => o.name === 'Taller de ejemplo')
      .id as string,
  };
}

test('recorrido por la API: registro, verificación, entrada segura y salida', async () => {
  const call = client();
  const account = { email: 'api@ejemplo.test', password: 'una frase larga de prueba', name: 'Api' };
  assert.equal((await call('POST', '/v1/auth/register', account)).status, 204);
  assert.equal(
    (
      await call('POST', '/v1/auth/verify', {
        token: mails.at(-1)?.token,
        password: account.password,
      })
    ).status,
    204,
  );
  const entered = await call('POST', '/v1/auth/login', account);
  assert.match(entered.headers.get('set-cookie') ?? '', /HttpOnly; SameSite=Lax/);
  assert.equal((await call('GET', '/v1/me')).body.email, account.email);
  assert.equal((await call('GET', '/v1/admin')).status, 403);
  assert.equal((await call('POST', '/v1/auth/logout')).status, 204);
  assert.equal((await call('GET', '/v1/me')).status, 401);
});

test('todas las rutas privadas rechazan a quien no ha entrado', async () => {
  const { org } = await login();
  for (const path of [
    '/v1/me',
    '/v1/admin',
    '/v1/robots',
    `/v1/orgs/${org}`,
    `/v1/orgs/${org}/files`,
    `/v1/orgs/${org}/audit`,
  ])
    assert.equal((await client()('GET', path)).status, 401, path);
});

test('otra web no puede actuar con tu sesión, y se rechaza el cuerpo mal hecho', async () => {
  const { call } = await login();
  assert.equal(
    (await call('POST', '/v1/orgs', { name: 'x' }, { origin: 'https://malo.test' })).status,
    403,
  );
  assert.equal(
    (await call('POST', '/v1/orgs', { name: 'x' }, { 'content-type': 'text/plain' })).status,
    400,
  );
  assert.equal((await call('POST', '/v1/orgs', { name: 'x'.repeat(200_000) })).status, 400);
  assert.equal((await call('GET', '/v1/orgs/%E0%A4%A')).status, 404);
});

test('archivos por la API: nombre con acentos, descarga aislada y enlace público', async () => {
  const { call, org } = await login();
  const name = encodeURIComponent('Año «ñ» (1).txt');
  const up = await call('POST', `/v1/orgs/${org}/files`, Buffer.from('<script>alert(1)</script>'), {
    'x-file-name': name,
  });
  assert.equal(up.status, 200);
  const down = await call('GET', `/v1/orgs/${org}/files/${up.body.id}/content`);
  assert.equal(down.body, '<script>alert(1)</script>');
  assert.match(down.headers.get('content-disposition') ?? '', /^attachment/);
  assert.match(down.headers.get('content-security-policy') ?? '', /sandbox/);
  const { body: share } = await call('POST', `/v1/orgs/${org}/files/${up.body.id}/share`, {
    hours: 1,
  });
  assert.equal((await client()('GET', `/v1/public/shares/${share.token}`)).status, 200);
  assert.ok(!lines.join('').includes(share.token), 'el enlace no queda en los registros');
  assert.equal((await call('GET', '/v1/me')).status, 200);
});

test('clave de API: solo lee, solo su organización y solo las rutas permitidas', async () => {
  const { call, org } = await login();
  const { body: key } = await call('POST', `/v1/orgs/${org}/keys`, { name: 'Prueba' });
  const { body: other } = await call('POST', '/v1/orgs', { name: 'Segunda' });
  const auth = { authorization: `Bearer ${key.secret}` };
  const use = (method: string, path: string) => client()(method, path, undefined, auth);
  assert.equal((await use('GET', `/v1/orgs/${org}/tasks`)).status, 200);
  for (const [method, path] of [
    ['GET', `/v1/orgs/${other.id}/tasks`],
    ['POST', `/v1/orgs/${org}/tasks`],
    ['GET', `/v1/orgs/${org}/files`],
    ['GET', '/v1/me'],
    ['GET', '/v1/admin'],
  ] as const)
    assert.equal((await use(method, path)).status, 401, path);
});

test('página pública del robot, QR y tareas de fondo', async () => {
  const { call } = await login();
  const [robot] = (await call('GET', '/v1/robots')).body;
  const page = await client()('GET', `/v1/public/robots/${robot.publicCode}`);
  assert.deepEqual(Object.keys(page.body).sort(), ['brand', 'model', 'repairs']);
  assert.match(
    (await client()('GET', `/v1/public/robots/${robot.publicCode}/qr`)).body.svg,
    /^<svg/,
  );
  assert.equal((await client()('GET', '/v1/public/robots/nada/qr')).status, 404);
  await app.tick();
  assert.deepEqual(await app.core.events.status(), { pending: 0, dead: 0 });
  assert.ok(!lines.some((line) => line.includes('tarea de fondo fallida')));
});

test('copia de seguridad: se restaura entera en otro sitio y detecta daños', async () => {
  const { call, org } = await login();
  const { body, status } = await call(
    'POST',
    `/v1/orgs/${org}/files`,
    Buffer.from('dato importante'),
    {
      'x-file-name': 'importante.txt',
    },
  );
  assert.equal(status, 200, JSON.stringify(body));
  const [target, destination] = [join(directory, 'backups'), join(directory, 'restored')];
  const name = await backup(db, join(directory, 'files'), target, new Date());
  await call('DELETE', `/v1/orgs/${org}/files/${body.id}`);

  assert.equal(await lastBackupTime(join(directory, 'nada')), 0);
  assert.ok((await lastBackupTime(target)) > 0);

  const { database } = await restore(target, name, destination);
  await assert.rejects(restore(target, name, destination), /vacía/);
  const copy = await openDatabase(undefined, database);
  try {
    const again = await createApp({ ...options, db: copy, store: localStore(destination, secret) });
    const { token } = await again.core.accounts.login(DEMO);
    const actor = await again.core.accounts.authenticate(token);
    assert.ok(actor);
    assert.equal(
      (await again.cloud.files.download(actor, org, body.id)).data.toString(),
      'dato importante',
    );
  } finally {
    await copy.close();
  }
  await writeFile(join(target, name, 'database.tar.gz'), 'rota');
  await assert.rejects(restore(target, name, join(directory, 'other')), /dañada/);
});

test('páginas: se sirven comprimidas, con política estricta y sin poder salir de la carpeta', async () => {
  for (const path of ['/', '/app', '/r/cualquiera', '/s', '/sw.js', '/manifest.webmanifest']) {
    const page = await client()('GET', path);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get('content-security-policy') ?? '', /script-src 'self';/);
  }
  assert.equal((await fetch(`${base}/app.js`)).headers.get('content-encoding'), 'gzip');
  for (const path of [
    '/../package.json',
    '/%2e%2e/package.json',
    '/..%2f..%2fpackage.json',
    '/.env',
    '/otro.js',
  ])
    assert.equal((await client()('GET', path)).status, 404, path);
});

test('edición de escritorio: una organización nueva puede usarlo todo; en la normal, no', async () => {
  const { call } = await login();
  const { body: normal } = await call('POST', '/v1/orgs', { name: 'Sin plan' });
  assert.equal((await call('GET', `/v1/orgs/${normal.id}/storage`)).status, 403);
  const own = await openDatabase();
  const desktop = await createApp({
    ...options,
    db: own,
    allPlans: true,
    store: localStore(join(directory, 'd'), secret),
  });
  try {
    await seedDemo(desktop);
    await new Promise<void>((done) => desktop.server.listen(0, '127.0.0.1', done));
    const at = `http://127.0.0.1:${(desktop.server.address() as AddressInfo).port}/v1`;
    const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json' };
    const send = (path: string, body: unknown) =>
      fetch(at + path, { method: 'POST', headers, body: JSON.stringify(body) });
    headers.cookie =
      (await send('/auth/login', DEMO)).headers.get('set-cookie')?.split(';')[0] ?? '';
    const org = (await (await send('/orgs', { name: 'Nueva' })).json()) as { id: string };
    assert.equal((await fetch(`${at}/orgs/${org.id}/storage`, { headers })).status, 200);
  } finally {
    desktop.server.close();
    await own.close();
  }
});

test('escritorio completo por la API: asistente, búsqueda, módulos y exportación', async () => {
  const { call } = await login();
  const { body: org } = await call('POST', '/v1/orgs', { name: 'Escritorio' });
  const at = `/v1/orgs/${org.id}`;
  const say = (message: string) => call('POST', `${at}/assistant`, { message, offset: -60 });
  const all =
    'crea una tarea pedir ruedas mañana y apunta un gasto de 20 euros en gasolina y agenda una reunión con Marta mañana a las 10';
  const { body: plan } = await say(all);
  assert.equal(plan.actions.length, 3);
  assert.equal((await call('GET', `${at}/tasks`)).body.length, 0);
  for (const { id } of plan.actions)
    assert.equal(
      (await call('POST', `${at}/assistant/actions/${id}`, { approve: true, offset: -60 })).body
        .status,
      'done',
    );
  assert.equal((await call('GET', `${at}/finance`)).body.categories[0].category, 'Transporte');
  for (const order of [
    'crea un cliente llamado Ana Ruiz',
    'crea un proyecto llamado Web',
    'anota que la llave está en el cajón',
    'he cobrado 50 euros por un arreglo',
  ]) {
    const { body } = await say(order);
    const [action] = body.actions;
    assert.ok(action, order);
    await call('POST', `${at}/assistant/actions/${action.id}`, { approve: true });
  }
  const answers: [string, RegExp][] = [
    ['qué tareas tengo', /Pedir ruedas/],
    ['qué citas tengo mañana', /10:00 · Reunión con Marta/],
    ['cómo van las finanzas', /50,00/],
    ['busca el cliente Ana', /Ana Ruiz/],
    ['dónde está la llave', /cajón/],
    ['resumen del día', /Tareas pendientes: 1/],
    ['qué robots hay en el taller', /No hay robots/],
  ];
  for (const [question, expected] of answers)
    assert.match((await say(question)).body.reply, expected, question);
  assert.ok(
    (await call('GET', `${at}/search?q=ruiz`)).body.some(
      (x: { kind: string }) => x.kind === 'Contacto',
    ),
  );
  assert.deepEqual((await call('GET', `${at}/search?q=a`)).body, []);
  assert.equal((await call('PUT', '/v1/me/modules', { modules: ['cloud'] })).status, 204);
  assert.deepEqual((await call('GET', '/v1/me')).body.modules, ['cloud']);
  await say('recuerda que uso guantes');
  assert.equal((await call('GET', '/v1/me/export')).body.assistant.memories.length, 1);
  assert.equal((await call('DELETE', `${at}/assistant`)).status, 204);
  assert.equal((await call('GET', `${at}/assistant`)).body.length, 0);
});

test('modelo local: envía la petición a la máquina y avisa si falla', async () => {
  const seen: string[] = [];
  const fake = createServer((request, response) => {
    seen.push(request.url ?? '');
    response.statusCode = seen.length === 1 ? 200 : 500;
    response.end('{"response":"hola"}');
  });
  await new Promise<void>((done) => fake.listen(0, '127.0.0.1', done));
  const model = localModel('prueba', `http://127.0.0.1:${(fake.address() as AddressInfo).port}`);
  assert.equal(await model('x'), 'hola');
  await assert.rejects(model('x'));
  assert.deepEqual(seen, ['/api/generate', '/api/generate']);
  fake.close();
});
