import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { localStore } from '../src/index.ts';

const directory = await mkdtemp(join(tmpdir(), 'one-clave-'));
after(() => rm(directory, { recursive: true, force: true }));

test('cambiar la clave de los archivos: se puede repetir y al final basta la nueva', async () => {
  const [before, now] = [Buffer.alloc(32, 1), Buffer.alloc(32, 2)];
  const key = `00000000-0000-4000-8000-000000000000/${'a'.repeat(64)}`;
  await localStore(directory, before).put(key, Buffer.from('hola'));
  const store = localStore(directory, now, before);
  assert.equal((await store.get(key)).toString(), 'hola');
  assert.equal(await store.renew(), 1);
  assert.equal(await store.renew(), 0);
  assert.equal((await localStore(directory, now).get(key)).toString(), 'hola');
  await assert.rejects(localStore(directory, before).get(key), /clave de cifrado/);
  await assert.rejects(localStore(directory, before).renew(), /clave de cifrado/);
});
