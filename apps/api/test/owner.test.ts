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
import { DEMO, seedDemo } from '../src/demo.ts';

const directory = await mkdtemp(join(tmpdir(), 'one-propietario-'));
after(() => rm(directory, { recursive: true, force: true }));
const origin = 'http://localhost:9996';
const keyFile = join(directory, 'entrada.txt');

async function start(owner?: { email: string; name: string; keyFile: string }) {
  const db = await openDatabase();
  const app = await createApp({
    db,
    origin,
    key: Buffer.alloc(32, 6),
    store: localStore(directory, Buffer.alloc(32, 6)),
    logger: createLogger({ level: 'error', write: () => {} }),
    mailer: async () => {},
    allPlans: true,
    ...(owner ? { owner } : {}),
  });
  await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
  after(async () => {
    app.live.close();
    app.server.close();
    app.server.closeAllConnections();
    await db.close();
  });
  const root = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  return {
    app,
    enter: (key: unknown, from = origin) =>
      fetch(`${root}/v1/auth/owner`, {
        method: 'POST',
        headers: { origin: from, 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      }),
    me: async (cookie: string) => (await fetch(`${root}/v1/me`, { headers: { cookie } })).json(),
  };
}

test('el propietario entra sin contraseña con la llave de su carpeta, que vale una vez', async () => {
  const s = await start({ email: 'propietario@one.local', name: 'Dueño', keyFile });
  const key = await readFile(keyFile, 'utf8');
  assert.equal((await s.enter(key, 'https://malo.test')).status, 403);
  const reply = await s.enter(key);
  assert.equal(reply.status, 204);
  const cookie = reply.headers.get('set-cookie') ?? '';
  assert.match(cookie, /HttpOnly/);
  const me = await s.me(cookie.split(';')[0] ?? '');
  assert.equal(me.name, 'Dueño');
  assert.equal(me.isAdmin, true);
  assert.equal(me.organizations.length, 1);
  assert.equal((await s.enter(key)).status, 401);
  const next = await readFile(keyFile, 'utf8');
  assert.notEqual(next, key);
  assert.equal((await s.enter(next)).status, 204);
  // Al arrancar otra vez no se duplica nada.
  await s.app.prepareOwner();
  const [count] = await s.app.core.db.system((sql) =>
    sql(
      'SELECT (SELECT count(*) FROM core.users)::int AS u, (SELECT count(*) FROM core.organizations)::int AS o',
    ),
  );
  assert.deepEqual(count, { u: 1, o: 1 });
});

test('si ya estaba la cuenta de ejemplo, deja de abrir', async () => {
  const s = await start({ email: 'propietario@one.local', name: 'Dueño', keyFile });
  await seedDemo(s.app);
  const { token } = await s.app.core.accounts.login(DEMO);
  const demo = await s.app.core.accounts.authenticate(token);
  assert.ok(demo);
  const org = (await s.app.core.orgs.list(demo))[0]?.id ?? '';
  const { developers } = s.app.workspace;
  const { secret } = await developers.createKey(demo, org, 'Clave antigua');
  assert.ok(await developers.authenticate(secret));
  await s.app.prepareOwner();
  await assert.rejects(s.app.core.accounts.login(DEMO));
  assert.equal(await developers.authenticate(secret), null);
  const [left] = await s.app.core.db.system((sql) =>
    sql(
      'SELECT count(*)::int AS n FROM core.sessions s JOIN core.users u ON u.id = s.user_id WHERE u.email = $1',
      [DEMO.email],
    ),
  );
  assert.equal(left?.n, 0);
});

test('una llave inventada o vacía no abre', async () => {
  const s = await start({ email: 'propietario@one.local', name: 'Dueño', keyFile });
  for (const key of ['', undefined, null, 'x', 'a'.repeat(43)])
    assert.equal((await s.enter(key)).status, 401);
});

test('en el programa de los demás esta entrada no existe', async () => {
  assert.equal((await (await start()).enter('x')).status, 404);
});
