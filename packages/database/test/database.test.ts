import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate, openDatabase } from '../src/index.ts';

const first = {
  id: '001',
  sql: 'CREATE ROLE one_app NOLOGIN; CREATE TABLE notes(id int primary key); GRANT SELECT ON notes TO one_app;',
};

test('las migraciones se aplican una vez y detecta si se editan después', async (t) => {
  const db = await openDatabase();
  t.after(() => db.close());
  assert.deepEqual(await migrate(db, [first]), ['001']);
  assert.deepEqual(await migrate(db, [first]), []);
  await assert.rejects(migrate(db, [{ id: '001', sql: 'SELECT 1' }]), /001.*modificada/);
});

test('una migración que falla no deja cambios a medias', async (t) => {
  const db = await openDatabase();
  t.after(() => db.close());
  await assert.rejects(migrate(db, [{ id: '001', sql: 'CREATE TABLE half(id int); SELECT mal;' }]));
  await assert.rejects(db.system((sql) => sql('SELECT * FROM half')));
});

test('una transacción que falla se deshace y el rol de la app no puede escribir sin permiso', async (t) => {
  const db = await openDatabase();
  t.after(() => db.close());
  await migrate(db, [first]);
  await assert.rejects(
    db.system(async (sql) => {
      await sql('INSERT INTO notes VALUES (1)');
      throw new Error('fallo');
    }),
  );
  assert.deepEqual(await db.system((sql) => sql('SELECT * FROM notes')), []);
  await assert.rejects(
    db.as({}, (sql) => sql('INSERT INTO notes VALUES (2)')),
    /permission denied/,
  );
  await db.system((sql) => sql('INSERT INTO notes VALUES (3)'));
});
