import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, test } from 'node:test';
import type { Actor } from '@one/core';
import { code, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import { createPlatform, type Post, platformMigrations } from '../src/index.ts';

const s = await setup({ after });
// Las tablas de otros módulos que el motor vigila, con lo mínimo.
await s.db.script(
  `CREATE SCHEMA workspace; CREATE SCHEMA business; CREATE SCHEMA cloud; CREATE SCHEMA vertebra;
   GRANT USAGE ON SCHEMA workspace, business, cloud, vertebra TO one_app;
   INSERT INTO core.permissions VALUES ('workspace.read', ''), ('workspace.write', ''), ('workspace.moderate', ''), ('developer.manage', '');
   INSERT INTO core.role_permissions SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
     WHERE (p.name = 'workspace.read') OR (p.name = 'workspace.write' AND r.rank >= 2) OR (p.name = 'workspace.moderate' AND r.rank >= 3) OR (p.name = 'developer.manage' AND r.rank >= 4);
   CREATE TABLE workspace.tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, title text, status text DEFAULT 'todo');
   CREATE TABLE workspace.notes (LIKE workspace.tasks INCLUDING ALL); CREATE TABLE workspace.projects (id uuid DEFAULT gen_random_uuid(), organization_id uuid, name text);
   CREATE TABLE workspace.appointments (LIKE workspace.tasks INCLUDING ALL);
   CREATE TABLE workspace.courses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, title text);
   CREATE TABLE workspace.lessons (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, course_id uuid);
   CREATE TABLE workspace.lesson_passes (lesson_id uuid, user_id uuid, organization_id uuid);
   CREATE TABLE business.contacts (LIKE workspace.projects INCLUDING ALL); CREATE TABLE business.deals (LIKE workspace.tasks INCLUDING ALL); ALTER TABLE business.deals ADD stage text DEFAULT 'new';
   CREATE TABLE cloud.nodes (id uuid DEFAULT gen_random_uuid(), organization_id uuid, name text, folder boolean, vault boolean); CREATE TABLE cloud.records (LIKE workspace.tasks INCLUDING ALL);
   CREATE TABLE vertebra.repairs (id uuid DEFAULT gen_random_uuid(), organization_id uuid, problem text);
   GRANT ALL ON ALL TABLES IN SCHEMA workspace, business, cloud, vertebra TO one_app;`,
  async () => {},
);
await migrate(s.db, platformMigrations);

const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
let answer = 200;
const post: Post = async (url, headers, body) => {
  sent.push({ url: url.href, headers, body });
  return answer;
};
const addTask = (actor: Actor, org: string, title: string) =>
  s.core.access.run(actor, org, 'workspace.write', async (sql) => {
    const [row] = await sql<{ id: string }>(
      'INSERT INTO workspace.tasks(organization_id, title) VALUES ($1, $2) RETURNING id',
      [org, title],
    );
    return { id: row?.id ?? '' };
  });
const p = createPlatform(s.core, { post, actions: { task: addTask, note: addTask } });
const titles = async (org: string) =>
  (
    await s.db.system((sql) =>
      sql('SELECT title FROM workspace.tasks WHERE organization_id = $1', [org]),
    )
  ).map((t) => t.title);
async function turn() {
  await s.core.events.process(p.handlers);
  await p.work();
}
async function company(name: string) {
  const u = await s.user(name);
  return { ...u, org: (await s.core.orgs.create(u.actor, { name })).id };
}
async function join(org: string, boss: Actor, name: string, role: string) {
  const u = await s.user(name);
  await s.core.orgs.invite(boss, org, { email: u.email, role });
  await s.core.orgs.accept(u.actor, s.lastToken(u.email));
  return u;
}

test('una regla crea su tarea una vez, no se dispara a sí misma y no toca a otras empresas', async () => {
  const [a, b] = [await company('reglas'), await company('ajena')];
  await p.automations.create(a.actor, a.org, {
    name: 'Seguimiento',
    trigger: 'task.created',
    contains: 'batería',
    action: 'task',
    text: 'Revisar batería: {{titulo}}',
  });
  await addTask(a.actor, a.org, 'Cambiar Batería');
  await addTask(a.actor, a.org, 'Barrer');
  await addTask(b.actor, b.org, 'Otra batería');
  for (let i = 0; i < 4; i++) await turn();
  assert.deepEqual((await titles(a.org)).sort(), [
    'Barrer',
    'Cambiar Batería',
    'Revisar batería: Cambiar Batería',
  ]);
  assert.equal((await titles(b.org)).length, 1);
  await assert.rejects(p.automations.list(b.actor, a.org), code('NOT_FOUND'));
});

test('con aprobación espera un sí; el no deja constancia y no hace nada', async () => {
  const a = await company('permiso');
  await p.automations.create(a.actor, a.org, {
    name: 'Con permiso',
    trigger: 'task.done',
    action: 'note',
    text: 'Hecho: {{titulo}}',
    approval: true,
  });
  for (const title of ['uno', 'dos']) {
    const { id } = await addTask(a.actor, a.org, title);
    await s.core.access.run(a.actor, a.org, 'workspace.write', (sql) =>
      sql("UPDATE workspace.tasks SET status = 'done' WHERE id = $1", [id]),
    );
  }
  await turn();
  assert.equal((await titles(a.org)).length, 2);
  const waiting = (await p.automations.runs(a.actor, a.org)).filter((r) => r.status === 'waiting');
  assert.equal(waiting.length, 2);
  await p.automations.decide(a.actor, a.org, waiting[0]?.id ?? '', true);
  await p.automations.decide(a.actor, a.org, waiting[1]?.id ?? '', false);
  await assert.rejects(
    p.automations.decide(a.actor, a.org, waiting[1]?.id ?? '', true),
    code('NOT_FOUND'),
  );
  await turn();
  assert.equal((await titles(a.org)).length, 3);
});

test('horarios: se ejecuta a su hora, una sola vez aunque el programa haya estado cerrado', async () => {
  const a = await company('horario');
  const { id } = await p.automations.create(a.actor, a.org, {
    name: 'Diaria',
    trigger: 'schedule',
    every: 'day',
    action: 'task',
    text: 'Cerrar caja',
  });
  await turn();
  assert.equal((await titles(a.org)).length, 0);
  s.advance(60 * 24 * 5);
  await turn();
  await turn();
  assert.deepEqual(await titles(a.org), ['Cerrar caja']);
  await p.automations.setEnabled(a.actor, a.org, id, false);
  s.advance(60 * 24 * 2);
  await turn();
  assert.equal((await titles(a.org)).length, 1);
  await assert.rejects(
    p.automations.create(a.actor, a.org, { name: 'x', trigger: 'nada', action: 'task', text: 'x' }),
    code('INVALID_INPUT'),
  );
});

test('si quien creó la regla pierde su puesto, la regla deja de actuar', async () => {
  const a = await company('puesto');
  const m = await join(a.org, a.actor, 'encargada', 'manager');
  await p.automations.create(m.actor, a.org, {
    name: 'De la encargada',
    trigger: 'task.created',
    action: 'task',
    text: 'Copia',
  });
  await s.core.orgs.changeRole(a.actor, a.org, m.id, 'member');
  await addTask(a.actor, a.org, 'nueva');
  await turn();
  assert.deepEqual(await titles(a.org), ['nueva']);
});

test('webhooks: firma comprobable, reintentos con espera y apagado tras fallar mucho', async () => {
  const a = await company('ganchos');
  const { id, secret } = await p.webhooks.create(a.actor, a.org, {
    url: 'https://destino.example/entrada',
    events: ['task.created'],
  });
  sent.length = 0;
  await addTask(a.actor, a.org, 'Avisar');
  await turn();
  const [first] = sent;
  assert.ok(first);
  const signed = `${first.headers['webhook-id']}.${first.headers['webhook-timestamp']}.${first.body}`;
  const key = Buffer.from(secret.replace('whsec_', ''), 'base64');
  assert.equal(
    first.headers['webhook-signature'],
    `v1,${createHmac('sha256', key).update(signed).digest('base64')}`,
  );
  assert.equal(JSON.parse(first.body).data.title, 'Avisar');
  await turn();
  assert.equal(sent.length, 1);

  answer = 500;
  await addTask(a.actor, a.org, 'Fallará');
  await turn();
  await turn();
  assert.equal(sent.length, 2, 'no insiste sin esperar');
  for (let i = 0; i < 8; i++) {
    s.advance(60 * 24);
    await turn();
  }
  answer = 200;
  const [last] = await p.webhooks.deliveries(a.actor, a.org, id);
  assert.deepEqual([last?.status, last?.attempts], ['dead', 6]);
  await p.webhooks.retry(a.actor, a.org, last?.id ?? '');
  await turn();
  assert.equal((await p.webhooks.deliveries(a.actor, a.org, id))[0]?.status, 'done');
  assert.ok(!JSON.stringify(await p.webhooks.list(a.actor, a.org)).includes(secret));
});

test('webhooks: rechaza destinos internos y a quien no administra', async () => {
  const a = await company('interno');
  for (const url of [
    'http://a.example',
    'https://localhost/x',
    'https://10.0.0.1/',
    'https://nas.local/',
    'https://a.example:8443/',
  ])
    await assert.rejects(
      p.webhooks.create(a.actor, a.org, { url, events: ['task.created'] }),
      code('INVALID_INPUT'),
    );
  const m = await join(a.org, a.actor, 'miembro', 'member');
  await assert.rejects(p.webhooks.list(m.actor, a.org), code('FORBIDDEN'));
});

test('la bóveda nunca sale en un evento', async () => {
  const a = await company('boveda');
  await s.db.system((sql) =>
    sql(
      "INSERT INTO cloud.nodes(organization_id, name, folder, vault) VALUES ($1, 'secreto', false, true), ($1, 'normal', false, false)",
      [a.org],
    ),
  );
  const events = await s.db.system((sql) =>
    sql("SELECT data FROM core.events WHERE organization_id = $1 AND type = 'file.created'", [
      a.org,
    ]),
  );
  assert.deepEqual(
    events.map((e) => e.data.title),
    ['normal'],
  );
});

test('comentarios: solo sobre algo que existe, y avisan a quien se menciona', async () => {
  const [a, b] = [await company('comenta'), await company('comentab')];
  const m = await join(a.org, a.actor, 'lucia', 'member');
  const { id } = await addTask(a.actor, a.org, 'Pintar');
  await p.comments.add(a.actor, a.org, { kind: 'task', target: id, body: '@lucia mira esto' });
  await turn();
  assert.match((await s.core.notifications.list(m.actor))[0]?.title ?? '', /menciona/);
  assert.equal((await p.comments.list(m.actor, a.org, 'task', id))[0]?.author, 'comenta');
  await assert.rejects(
    p.comments.add(b.actor, b.org, { kind: 'task', target: id, body: 'hola' }),
    code('NOT_FOUND'),
  );
});

test('mensajes privados: solo los leen las dos personas, ni siquiera quien manda', async () => {
  const a = await company('jefa');
  const [x, y] = [
    await join(a.org, a.actor, 'equis', 'member'),
    await join(a.org, a.actor, 'igriega', 'member'),
  ];
  await p.directs.send(x.actor, a.org, y.id, 'hola');
  assert.equal((await p.directs.people(y.actor, a.org)).find((q) => q.id === x.id)?.unread, 1);
  assert.equal((await p.directs.read(y.actor, a.org, x.id))[0]?.body, 'hola');
  assert.equal((await p.directs.people(y.actor, a.org)).find((q) => q.id === x.id)?.unread, 0);
  assert.deepEqual(await p.directs.read(a.actor, a.org, x.id), []);
  const outside = await s.user('fuera');
  await assert.rejects(p.directs.send(x.actor, a.org, outside.id, 'hola'), code('NOT_FOUND'));
});

test('soporte: la persona pregunta, el equipo de ONE responde y nadie más lo ve', async () => {
  const [a, b] = [await company('pide'), await company('cotilla')];
  const { id } = await p.support.open(a.actor, a.org, { subject: 'No carga', body: 'Ayuda' });
  await assert.rejects(p.support.answer(b.actor, id, 'hola'), code('FORBIDDEN'));
  await assert.rejects(p.support.get(b.actor, b.org, id), code('NOT_FOUND'));
  const staff = { ...b.actor, isAdmin: true };
  assert.equal((await p.support.inbox(staff)).length, 1);
  await p.support.answer(staff, id, 'Prueba a reiniciar');
  const ticket = await p.support.get(a.actor, a.org, id);
  assert.deepEqual(
    [ticket.status, ticket.messages.map((m) => m.staff)],
    ['answered', [false, true]],
  );
  await p.support.close(a.actor, a.org, id);
  await assert.rejects(p.support.reply(a.actor, a.org, id, 'otra'), code('CONFLICT'));
});

test('certificados: solo con el curso completo; se comprueban y se anulan', async () => {
  const a = await company('titulo');
  const [course] = await s.db.system((sql) =>
    sql(
      "INSERT INTO workspace.courses(organization_id, title) VALUES ($1, 'Taller') RETURNING id",
      [a.org],
    ),
  );
  await assert.rejects(p.certificates.issue(a.actor, a.org, course?.id), code('CONFLICT'));
  await s.db.system(async (sql) => {
    const [lesson] = await sql(
      'INSERT INTO workspace.lessons(organization_id, course_id) VALUES ($1, $2) RETURNING id',
      [a.org, course?.id],
    );
    await sql('INSERT INTO workspace.lesson_passes VALUES ($1, $2, $3)', [lesson?.id, a.id, a.org]);
  });
  const { id } = await p.certificates.issue(a.actor, a.org, course?.id);
  assert.equal((await p.certificates.issue(a.actor, a.org, course?.id)).id, id);
  assert.deepEqual((await p.certificates.check(id)).course, 'Taller');
  await p.certificates.revoke(a.actor, a.org, id);
  assert.equal((await p.certificates.check(id)).valid, false);
  await assert.rejects(p.certificates.check('nada'), code('NOT_FOUND'));
});

test('temas: encuentra el camino más corto entre dos ideas', async () => {
  const a = await company('grafo');
  const ids: string[] = [];
  for (const name of ['Batería', 'Carga', 'Base', 'Suelta'])
    ids.push((await p.knowledge.addTopic(a.actor, a.org, { name })).id);
  const [battery = '', charge = '', dock = '', alone = ''] = ids;
  await p.knowledge.connect(a.actor, a.org, { from: battery, to: charge, label: 'necesita' });
  await p.knowledge.connect(a.actor, a.org, { from: dock, to: charge, label: 'da' });
  assert.deepEqual(await p.knowledge.path(a.actor, a.org, battery, dock), [
    'Batería',
    'Carga',
    'Base',
  ]);
  assert.deepEqual(await p.knowledge.path(a.actor, a.org, battery, alone), []);
  await assert.rejects(p.knowledge.addTopic(a.actor, a.org, { name: 'batería' }), code('CONFLICT'));
});

test('bibliografía: no inventa lo que falta, lo señala', async () => {
  const a = await company('biblio');
  await p.research.add(a.actor, a.org, {
    title: 'Baterías de litio',
    authors: 'Pérez, A.',
    year: '2021',
    url: 'https://a.example/x',
  });
  await p.research.add(a.actor, a.org, { title: 'Sin datos' });
  const list = await p.research.list(a.actor, a.org);
  assert.equal(
    list.find((x) => x.year)?.citation,
    'Pérez, A. (2021). Baterías de litio. https://a.example/x',
  );
  const bare = list.find((x) => !x.year);
  assert.deepEqual(
    [bare?.citation, bare?.missing],
    ['Sin datos. (s. f.).', ['autoría', 'año', 'editorial o enlace']],
  );
  await assert.rejects(
    p.research.add(a.actor, a.org, { title: 'x', url: 'javascript:alert(1)' }),
    code('INVALID_INPUT'),
  );
});

test('recursos: origen obligatorio, versiones sin pisarse y marca de la empresa', async () => {
  const a = await company('recursos');
  const base = { title: 'Portada', kind: 'presentation', body: 'v1' };
  await assert.rejects(p.assets.create(a.actor, a.org, base), code('INVALID_INPUT'));
  await assert.rejects(
    p.assets.create(a.actor, a.org, { ...base, origin: 'licensed' }),
    code('INVALID_INPUT'),
    'un recurso con licencia debe decir cuál',
  );
  const { id } = await p.assets.create(a.actor, a.org, { ...base, origin: 'own' });
  await p.assets.save(a.actor, a.org, id, { body: 'v2', version: 1 });
  await assert.rejects(
    p.assets.save(a.actor, a.org, id, { body: 'v3', version: 1 }),
    code('CONFLICT'),
  );
  const asset = await p.assets.get(a.actor, a.org, id);
  assert.deepEqual([asset.body, asset.history.length], ['v2', 2]);
  await p.assets.setBrand(a.actor, a.org, { main: '#112233', accent: '#ffaa00', voice: 'Cercana' });
  assert.equal((await p.assets.brand(a.actor, a.org))?.main, '#112233');
  await assert.rejects(
    p.assets.setBrand(a.actor, a.org, { main: 'rojo', accent: '#ffaa00' }),
    code('INVALID_INPUT'),
  );
});

test('instrucciones: versiones, vuelta atrás y huecos sin rellenar', async () => {
  const a = await company('prompts');
  const { id } = await p.prompts.save(a.actor, a.org, { name: 'Saludo', body: 'Hola {{nombre}}' });
  await p.prompts.save(a.actor, a.org, { name: 'Saludo', body: 'Buenas {{nombre}}' });
  assert.equal(await p.prompts.fill(a.actor, a.org, id, { nombre: 'Ana' }), 'Buenas Ana');
  await p.prompts.use(a.actor, a.org, id, 1);
  assert.equal(await p.prompts.fill(a.actor, a.org, id, { nombre: '$& Ana' }), 'Hola $& Ana');
  await assert.rejects(p.prompts.fill(a.actor, a.org, id, {}), code('INVALID_INPUT'));
});

test('metas y hábitos: privados y con racha real', async () => {
  const a = await company('habitos');
  const m = await join(a.org, a.actor, 'otra', 'member');
  const { id } = await p.goals.create(a.actor, a.org, { title: 'Leer', kind: 'habit', target: 5 });
  await p.goals.mark(a.actor, a.org, id);
  await p.goals.mark(a.actor, a.org, id);
  s.advance(60 * 24);
  await p.goals.mark(a.actor, a.org, id);
  assert.equal((await p.goals.list(a.actor, a.org))[0]?.streak, 2);
  assert.deepEqual(await p.goals.list(m.actor, a.org), []);
  const goal = await p.goals.create(a.actor, a.org, { title: 'Ventas', kind: 'goal', target: 10 });
  await p.goals.progress(a.actor, a.org, goal.id, 4);
  assert.equal((await p.goals.list(a.actor, a.org)).find((g) => g.id === goal.id)?.progress, 4);
  await assert.rejects(p.goals.progress(m.actor, a.org, goal.id, 9), code('NOT_FOUND'));
});

test('incidencias: no se cierran sin escribir qué se aprendió', async () => {
  const a = await company('susto');
  const { id } = await p.incidents.open(a.actor, a.org, {
    title: 'Portátil perdido',
    severity: 'high',
  });
  await p.incidents.note(a.actor, a.org, id, 'Sesiones cerradas');
  await assert.rejects(p.incidents.close(a.actor, a.org, id, ''), code('INVALID_INPUT'));
  await p.incidents.close(a.actor, a.org, id, 'Cifrar los portátiles');
  const [incident] = await p.incidents.list(a.actor, a.org);
  assert.deepEqual([incident?.status, incident?.notes.length], ['closed', 1]);
});

test('analítica: cuenta por día sin guardar quién', async () => {
  const a = await company('cuentas');
  await addTask(a.actor, a.org, 'uno');
  await addTask(a.actor, a.org, 'dos');
  await turn();
  const [row] = await p.analytics.list(a.actor, a.org);
  assert.deepEqual([row?.type, row?.total], ['task.created', 2]);
  const columns = await s.db.system((sql) =>
    sql("SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'activity'"),
  );
  assert.ok(!columns.some(({ c }) => c.includes('user')));
});

test('al borrar una cuenta desaparecen sus datos personales; antes se pueden exportar', async () => {
  const a = await company('adios');
  const m = await join(a.org, a.actor, 'sevaya', 'member');
  await p.goals.create(m.actor, a.org, { title: 'Correr', kind: 'habit', target: 3 });
  await p.directs.send(m.actor, a.org, a.id, 'privado');
  const mine = await p.exportMine(m.actor);
  assert.deepEqual([mine.goals.length, mine.messages.length], [1, 1]);
  await s.db.system((sql) => s.core.events.emit(sql, 'account.deleted', { userId: m.id }));
  await turn();
  const after = await p.exportMine(m.actor);
  assert.deepEqual([after.goals.length, after.messages.length], [0, 0]);
});

test('webhooks: al perder el permiso quien lo creó, no sale nada más', async () => {
  const a = await company('saliente');
  const m = await join(a.org, a.actor, 'quesale', 'admin');
  await p.webhooks.create(m.actor, a.org, {
    url: 'https://destino.example/entrada',
    events: ['task.created'],
  });
  await addTask(a.actor, a.org, 'Antes');
  await s.core.events.process(p.handlers);
  sent.length = 0;
  await s.db.system((sql) =>
    sql("UPDATE core.members SET role = 'member' WHERE user_id = $1", [m.actor.userId]),
  );
  await p.webhooks.work();
  await addTask(a.actor, a.org, 'Después');
  await s.core.events.process(p.handlers);
  await p.webhooks.work();
  assert.equal(sent.length, 0);
});
