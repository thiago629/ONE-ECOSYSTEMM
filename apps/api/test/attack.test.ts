import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { localStore } from '@one/cloud';
import type { Mail } from '@one/core';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from '../src/app.ts';
import { DEMO, seedDemo } from '../src/demo.ts';
import { createApiServer } from '../src/server.ts';

/** Se hace pasar por alguien que ataca. Solo contra este servidor, creado aquí y con datos inventados. */
const directory = await mkdtemp(join(tmpdir(), 'one-ataque-'));
const db = await openDatabase();
const origin = 'http://localhost:9995';
const mails: Mail[] = [];
const logger = createLogger({ level: 'error', write: () => {} });
const app = await createApp({
  db,
  origin,
  key: Buffer.alloc(32, 5),
  store: localStore(directory, Buffer.alloc(32, 5)),
  logger,
  mailer: async (mail) => void mails.push(mail),
  allPlans: true,
  requestsPerMinute: 1_000_000,
  post: async () => 204,
});
await seedDemo(app);
await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
app.server.keepAliveTimeout = 60_000;
const root = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
after(async () => {
  app.live.close();
  app.server.close();
  app.server.closeAllConnections();
  await db.close();
  await rm(directory, { recursive: true, force: true });
});

function visitor() {
  let cookie = '';
  return async (method: string, path: string, body?: unknown) => {
    const reply = await fetch(root + path, {
      method,
      headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      ...(body && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
    });
    cookie = reply.headers.get('set-cookie')?.split(';')[0] || cookie;
    return { status: reply.status, headers: reply.headers, text: await reply.text() };
  };
}
const victim = visitor();
await victim('POST', '/v1/auth/login', DEMO);
const home = JSON.parse((await victim('GET', '/v1/me')).text).organizations[0].id as string;
for (const [path, body] of [
  ['contacts', { name: 'Contacto secreto' }],
  ['incidents', { title: 'Incidencia secreta', severity: 'low' }],
  ['shield/assets', { name: 'Activo secreto', kind: 'web', exposure: 'public', data: 'internal' }],
] as const)
  await victim('POST', `/v1/orgs/${home}/${path}`, body);

const attacker = visitor();
const account = { email: 'ataque@ejemplo.test', password: 'una frase larga de ataque', name: 'X' };
await attacker('POST', '/v1/auth/register', account);
await attacker('POST', '/v1/auth/verify', {
  token: mails.at(-1)?.token,
  password: account.password,
});
await attacker('POST', '/v1/auth/login', account);
await attacker('POST', '/v1/orgs', { name: 'Atacante' });
const own = JSON.parse((await attacker('GET', '/v1/me')).text).organizations[0].id as string;

const routes = app.routes.map(
  (route) => [...(route.path.split(' ') as [string, string]), route.open === true] as const,
);
const inOrg = routes.filter(([, path]) => path.includes('/orgs/:org') && !path.endsWith('/live'));
/** Datos que valen para casi todo: así la petición llega hasta la comprobación de permisos. */
const guess = {
  title: 'x',
  name: 'x',
  body: 'x',
  text: 'x',
  reason: 'x',
  question: 'x',
  answer: 'x',
  lesson: 'x',
  role: 'member',
  email: 'x@ejemplo.test',
  decision: 'keep',
  status: 'done',
  stage: 'won',
  seq: 1,
  option: 0,
  version: 1,
  kind: 'other',
  severity: 'low',
  evidence: 'x',
  enabled: false,
  rules: 'x',
};

const tables = await db.system((sql) =>
  sql<{ name: string; id: boolean }>(
    `SELECT format('%I.%I', c.table_schema, c.table_name) AS name,
       EXISTS (SELECT 1 FROM information_schema.columns i WHERE i.table_schema = c.table_schema
         AND i.table_name = c.table_name AND i.column_name = 'id' AND i.data_type = 'uuid') AS id
     FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
     WHERE c.column_name = 'organization_id' AND t.table_type = 'BASE TABLE' ORDER BY 1`,
  ),
);
/** Una huella de todo lo que tiene la víctima. */
const snapshot = () =>
  db.system(async (sql) => {
    const found: Record<string, unknown> = {};
    for (const { name } of tables) {
      const [row] = await sql(
        `SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS hash FROM ${name} t WHERE organization_id = $1`,
        [home],
      );
      found[name] = row?.hash;
    }
    return found;
  });
const stolen: string[] = [];
await db.system(async (sql) => {
  for (const { name } of tables.filter((t) => t.id)) {
    const [row] = await sql(`SELECT id FROM ${name} WHERE organization_id = $1 LIMIT 1`, [home]);
    if (row) stolen.push(row.id);
  }
});
const fill = (path: string, org: string, id: string) =>
  path.replace(':org', org).replace(/:\w+/g, id);

test('sin entrar, ninguna ruta privada responde', async () => {
  const nobody = visitor();
  assert.ok(routes.length > 150, String(routes.length));
  for (const [method, path, open] of routes) {
    if (open) continue;
    const { status } = await nobody(method, fill(path, home, randomUUID()), guess);
    assert.equal(status, 401, `${method} ${path}`);
  }
});

test('desde otra organización, ninguna ruta deja leer ni cambiar nada', async () => {
  const before = await snapshot();
  const holes: string[] = [];
  for (const [method, path] of inOrg) {
    const { status, text } = await attacker(method, fill(path, home, stolen[0] ?? ''), guess);
    if (![400, 403, 404].includes(status))
      holes.push(`${method} ${path}: ${status} ${text.slice(0, 80)}`);
  }
  assert.deepEqual(holes, []);
  assert.deepEqual(await snapshot(), before);
});

test('en su organización, usar identificadores robados no da ni cambia nada ajeno', async () => {
  const before = await snapshot();
  assert.ok(stolen.length >= 15, String(stolen.length));
  const targets = inOrg.filter(([, path]) => (path.match(/:/g)?.length ?? 0) > 1);
  const holes: string[] = [];
  for (const [method, path] of targets) {
    const unknown = await attacker(method, fill(path, own, randomUUID()), guess);
    if (unknown.status >= 500) holes.push(`${method} ${path}: ${unknown.status}`);
    // En tandas: abrir decenas de conexiones de golpe agota las del ordenador que prueba.
    const replies: (typeof unknown)[] = [];
    for (let i = 0; i < stolen.length; i += 8)
      replies.push(
        ...(await Promise.all(
          stolen.slice(i, i + 8).map((id) => attacker(method, fill(path, own, id), guess)),
        )),
      );
    // Un identificador ajeno responde igual que uno inventado: ni siquiera confirma que existe.
    const same = (reply: (typeof replies)[number]) =>
      reply.status === unknown.status &&
      (method !== 'GET' || reply.status !== 200 || reply.text === unknown.text);
    const odd = replies.find((reply) => !same(reply));
    if (odd)
      holes.push(`${method} ${path}: ${unknown.status} → ${odd.status} ${odd.text.slice(0, 90)}`);
  }
  assert.deepEqual(holes, []);
  assert.deepEqual(await snapshot(), before);
});

test('una cuenta normal no llega a la administración general', async () => {
  const admin = routes.filter(([, path]) => path.startsWith('/v1/admin'));
  assert.ok(admin.length > 0);
  for (const [method, path] of admin)
    assert.equal(
      (await attacker(method, fill(path, '', stolen[0] ?? ''), guess)).status,
      403,
      path,
    );
});

test('texto con código o SQL se guarda y vuelve como texto', async () => {
  const nasty = `'); DROP TABLE core.users; -- <img src=x onerror=alert(1)> {{titulo}} \${1}`;
  assert.ok((await attacker('POST', `/v1/orgs/${own}/tasks`, { title: nasty })).status < 300);
  const reply = await attacker('GET', `/v1/orgs/${own}/tasks`);
  assert.equal(JSON.parse(reply.text)[0].title, nasty);
  assert.match(reply.headers.get('content-type') ?? '', /json/);
  assert.equal((await attacker('GET', '/v1/me')).status, 200);
});

test('todas las respuestas llevan las cabeceras de protección', async () => {
  for (const path of ['/', '/app', '/v1/me', '/no-existe', '/health/live']) {
    const { headers } = await attacker('GET', path);
    assert.match(headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, path);
    assert.equal(headers.get('x-frame-options'), 'DENY', path);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
    assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin', path);
    assert.equal(headers.get('cross-origin-opener-policy'), 'same-origin', path);
  }
});

test('un aluvión de peticiones se frena por conexión y se pasa solo', async () => {
  let clock = 0;
  const server = createApiServer({ logger, checks: {}, requestsPerMinute: 5, clock: () => clock });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const hit = async () => (await fetch(`http://127.0.0.1:${port}/health/live`)).status;
  for (let i = 0; i < 5; i++) assert.equal(await hit(), 200);
  assert.equal(await hit(), 429);
  clock += 60_000;
  assert.equal(await hit(), 200);
  server.close();
  server.closeAllConnections();
});

test('crear organizaciones sin parar tiene un tope', async () => {
  let blocked = false;
  for (let i = 0; i < 25 && !blocked; i++)
    blocked = (await attacker('POST', '/v1/orgs', { name: `Relleno ${i}` })).status === 429;
  assert.ok(blocked);
});

test('un empleado sin permisos de gestión no llega a claves, seguridad ni registro', async () => {
  const email = 'empleado@ejemplo.test';
  const worker = visitor();
  const access = { email, password: 'una frase larga de empleado', name: 'Empleado' };
  await worker('POST', '/v1/auth/register', access);
  await worker('POST', '/v1/auth/verify', { ...access, token: mails.at(-1)?.token });
  await worker('POST', '/v1/auth/login', access);
  await victim('POST', `/v1/orgs/${home}/invitations`, { email, role: 'member' });
  const joined = await worker('POST', '/v1/invitations/accept', { token: mails.at(-1)?.token });
  assert.ok(joined.status < 300, joined.text);
  assert.equal((await worker('GET', `/v1/orgs/${home}/tasks`)).status, 200);
  for (const [method, path] of [
    ['GET', 'audit'],
    ['GET', 'posture'],
    ['GET', 'webhooks'],
    ['GET', 'shield/assets'],
    ['GET', 'shield/findings'],
    ['POST', 'shield/assets'],
    ['POST', 'invitations'],
  ] as const) {
    const reply = await worker(method, `/v1/orgs/${home}/${path}`, { ...guess, role: 'admin' });
    assert.equal(reply.status, 403, `${method} ${path}: ${reply.text}`);
  }
});
