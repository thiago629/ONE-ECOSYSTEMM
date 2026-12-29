import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import { createIntelligence, intelligenceMigrations } from '../src/index.ts';

const s = await setup({ after });
await migrate(s.db, intelligenceMigrations);
const done: string[] = [];
const ai = createIntelligence(s.core, {
  skills: {
    tarea_crear: {
      writes: true,
      needs: ['title'],
      describe: (r) => `Crear la tarea «${r.title}»`,
      run: async (_a, _o, r) => {
        if (r.title === 'Falla') throw new Error('detalle interno');
        done.push(r.title);
        return 'Tarea creada.';
      },
    },
    tareas_ver: { writes: false, run: async () => 'Tienes 1 tarea.' },
  },
  knowledge: async () => [
    { title: 'Garantía', body: 'La garantía dura tres meses.', href: '#/notas/1' },
  ],
});
async function person(name: string) {
  const u = await s.user(name);
  return { ...u, org: (await s.core.orgs.create(u.actor, { name })).id };
}

test('lo que consulta lo responde; lo que cambia algo espera un sí', async () => {
  const a = await person('ana');
  assert.equal((await ai.chat(a.actor, a.org, 'qué tareas tengo')).reply, 'Tienes 1 tarea.');
  const { actions } = await ai.chat(a.actor, a.org, 'crea una tarea para pedir ruedas');
  assert.deepEqual(done, []);
  assert.equal(actions[0]?.label, 'Crear la tarea «Pedir ruedas»');
  const id = actions[0]?.id ?? '';
  const b = await person('berta');
  await assert.rejects(ai.decide(b.actor, b.org, id, true), code('NOT_FOUND'));
  assert.equal((await ai.decide(a.actor, a.org, id, true)).reply, 'Tarea creada.');
  await assert.rejects(ai.decide(a.actor, a.org, id, true), code('CONFLICT'));
  assert.deepEqual(done, ['Pedir ruedas']);
});

test('planifica dos pasos y permite rechazar uno', async () => {
  const a = await person('paula');
  const { actions } = await ai.chat(
    a.actor,
    a.org,
    'crea una tarea barrer y añade una tarea fregar',
  );
  assert.equal(actions.length, 2);
  await ai.decide(a.actor, a.org, actions[0]?.id ?? '', false);
  assert.ok(!done.includes('Barrer'));
});

test('si falta un dato lo pide, y si algo falla no enseña el detalle interno', async () => {
  const a = await person('carla');
  const missing = await ai.chat(a.actor, a.org, 'crea una tarea');
  assert.equal(missing.actions.length, 0);
  assert.match(missing.reply, /título/);
  const { actions } = await ai.chat(a.actor, a.org, 'crea una tarea falla');
  const result = await ai.decide(a.actor, a.org, actions[0]?.id ?? '', true);
  assert.doesNotMatch(result.reply, /interno/);
});

test('contesta con la fuente delante', async () => {
  const a = await person('dora');
  const { reply, sources } = await ai.chat(a.actor, a.org, 'cuánto dura la garantía');
  assert.match(reply, /tres meses/);
  assert.equal(sources[0]?.href, '#/notas/1');
});

test('memoria: es de cada persona, se ve y se borra', async () => {
  const a = await person('eva');
  await ai.chat(a.actor, a.org, 'recuerda que mi proveedor es Baterías Sur');
  const [memory] = await ai.memories(a.actor, a.org);
  assert.equal(memory?.text, 'Mi proveedor es Baterías Sur');
  assert.match((await ai.chat(a.actor, a.org, 'quién es mi proveedor')).reply, /Baterías Sur/);
  const mate = await s.user('fina');
  await s.core.orgs.invite(a.actor, a.org, { email: mate.email, role: 'admin' });
  await s.core.orgs.accept(mate.actor, s.lastToken(mate.email));
  assert.deepEqual(await ai.memories(mate.actor, a.org), []);
  assert.deepEqual(await ai.history(mate.actor, a.org), []);
  await assert.rejects(ai.forget(mate.actor, a.org, memory?.id ?? ''), code('NOT_FOUND'));
  await ai.forget(a.actor, a.org, memory?.id ?? '');
  assert.deepEqual(await ai.memories(a.actor, a.org), []);
});

test('la conversación se guarda, se exporta, se borra y desaparece con la cuenta', async () => {
  const a = await person('gema');
  await ai.chat(a.actor, a.org, 'recuerda que uso guantes');
  assert.equal((await ai.history(a.actor, a.org)).length, 2);
  assert.equal((await ai.exportMine(a.actor)).memories.length, 1);
  await ai.clear(a.actor, a.org);
  assert.deepEqual(await ai.history(a.actor, a.org), []);
  await s.db.system(async (sql) => {
    await ai.handlers['account.deleted']?.({ data: { userId: a.id } } as never, sql);
  });
  assert.equal((await ai.exportMine(a.actor)).memories.length, 0);
});
