import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { chmodSync, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../src/index.ts';

const windowsOnly = process.platform !== 'win32' && 'solo ocurre en Windows';

test('tras un corte, abre aunque Windows marque la carpeta como solo lectura', {
  skip: windowsOnly,
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'one-reopen-'));
  const data = join(directory, 'data');
  try {
    const child = fork(join(import.meta.dirname, 'crash.fixture.ts'), [data]);
    await new Promise((done) => child.once('message', done));
    child.kill('SIGKILL');
    await new Promise((done) => child.once('exit', done));
    assert.ok(existsSync(join(data, 'postmaster.pid')), 'el corte deja el archivo de bloqueo');
    chmodSync(data, 0o444);

    const db = await openDatabase(data);
    assert.deepEqual(await db.system((sql) => sql('SELECT x FROM prueba')), [{ x: 1 }]);
    await db.close();
  } finally {
    chmodSync(data, 0o777);
    await rm(directory, { recursive: true, force: true });
  }
});
