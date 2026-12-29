import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { add, empty, load, remove, save, toggle } = await import(
  pathToFileURL(join(import.meta.dirname, '../src/movil/store.js')).href
);

test('añadir, marcar, guardar, recuperar y borrar', () => {
  let data = add(empty(), 'tareas', { title: ' Llamar ', day: '2027-01-02' });
  data = add(data, 'contactos', { title: 'Ana de ejemplo', phone: '600' });
  const id = data.tareas[0].id;
  data = toggle(data, id);
  const back = load(save(data));
  assert.deepEqual(back, data);
  assert.equal(back.tareas[0].title, 'Llamar');
  assert.equal(back.tareas[0].done, true);
  assert.equal(remove(back, 'tareas', id).tareas.length, 0);
  assert.throws(() => add(data, 'notas', { title: ' ' }), /Escribe/);
});

test('una copia que no es de ONE se rechaza y los campos raros se descartan', () => {
  for (const raw of ['', 'x', '{}', 'null', '[]'])
    assert.throws(() => load(raw), /no es una copia/);
  const odd = {
    app: 'one-movil',
    notas: [{ title: 'a', extra: 1, body: 5 }, null, {}],
    tareas: 'x',
  };
  const data = load(JSON.stringify(odd));
  assert.deepEqual(Object.keys(data.notas[0]).sort(), ['body', 'done', 'id', 'title']);
  assert.equal(data.notas.length, 1);
  assert.deepEqual(data.tareas, []);
});
