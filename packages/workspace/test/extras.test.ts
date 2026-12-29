import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import { createWorkspace, installWorkspace, workspaceMigrations } from '../src/index.ts';

const s = await setup({ after });
await migrate(s.db, workspaceMigrations);
await installWorkspace(s.core);
const w = createWorkspace(s.core);
const boss = { ...(await s.user('admin')).actor, isAdmin: true };
const { actor: ana } = await s.user('ana');
const org = (await s.core.orgs.create(ana, { name: 'Taller' })).id;
await s.core.billing.subscribe(boss, org, 'one-equipo', 60);
const luis = await s.user('luis');
await s.core.orgs.invite(ana, org, { email: luis.email, role: 'member' });
await s.core.orgs.accept(luis.actor, s.lastToken(luis.email));
const other = await s.user('otra');

test('agenda: las citas se repiten a la misma hora local aunque cambie el horario', async () => {
  const { id } = await w.calendar.create(ana, org, {
    title: 'Reunión; semanal',
    startsAt: '2027-03-22T09:00:00Z',
    endsAt: '2027-03-22T10:00:00Z',
    repeats: 'week',
    zone: 'Europe/Madrid',
    until: '2027-04-06T00:00:00Z',
  });
  const list = await w.calendar.list(ana, org, '2027-03-01T00:00:00Z', '2027-06-01T00:00:00Z');
  assert.deepEqual(
    list.map((a) => a.startsAt.toISOString()),
    ['2027-03-22T09:00:00.000Z', '2027-03-29T08:00:00.000Z', '2027-04-05T08:00:00.000Z'],
  );
  const { overlaps } = await w.calendar.create(ana, org, {
    title: 'Choca',
    startsAt: '2027-03-29T08:30:00Z',
    endsAt: '2027-03-29T09:30:00Z',
  });
  assert.equal(overlaps, 1);
  const monthly = {
    title: 'Mes',
    startsAt: '2027-01-31T10:00:00Z',
    endsAt: '2027-01-31T11:00:00Z',
  };
  await w.calendar.create(ana, org, { ...monthly, repeats: 'month', zone: 'UTC' });
  const far = await w.calendar.list(ana, org, '2037-02-01T00:00:00Z', '2037-04-01T00:00:00Z');
  assert.deepEqual(
    far.map((a) => a.startsAt.toISOString().slice(0, 10)),
    ['2037-02-28', '2037-03-31'],
  );
  for (const bad of [
    { repeats: 'siempre' },
    { repeats: 'day', zone: 'Luna/Mar' },
    { zone: '+05:00' },
    { zone: 5 },
  ])
    await assert.rejects(
      w.calendar.create(ana, org, { ...monthly, ...bad }),
      code('INVALID_INPUT'),
    );

  s.advance(60 * 24 * 60);
  const file = await w.calendar.ics(ana, org);
  assert.equal(file.type, 'text/calendar');
  const text = file.data.toString();
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /SUMMARY:Reunión\\; semanal\r\n/);
  assert.match(text, /DTSTART:20270329T080000Z\r\n/);
  await assert.rejects(w.calendar.remove(other.actor, org, id), code('NOT_FOUND'));
  await w.calendar.remove(ana, org, id);
  await assert.rejects(w.calendar.remove(ana, org, id), code('NOT_FOUND'));
});

test('canales: normas, resumen sin inventar y apelación que decide otra persona', async () => {
  const { id: channel } = await w.chat.createChannel(ana, org, 'general');
  await w.chat.setRules(ana, org, channel, 'Con respeto.');
  assert.equal((await w.chat.channels(luis.actor, org))[0]?.rules, 'Con respeto.');
  await assert.rejects(w.chat.setRules(luis.actor, org, channel, 'x'), code('FORBIDDEN'));

  for (const body of [
    'El robot de la entrada no carga la batería.',
    'Hola',
    'La batería del robot está gastada y hay que pedir otra batería.',
    '¿Quién pide la batería?',
  ])
    await w.chat.send(luis.actor, org, channel, body);
  const summary = await w.chat.summary(ana, org, channel);
  assert.equal(summary.messages, 4);
  assert.ok(summary.points.some((p) => p.body.includes('gastada') && p.author === 'luis'));
  assert.ok(!summary.points.some((p) => p.body === 'Hola'));
  assert.deepEqual(
    summary.questions.map((q) => q.body),
    ['¿Quién pide la batería?'],
  );

  const [first] = await w.chat.read(ana, org, channel);
  const message = first?.id ?? '';
  await assert.rejects(w.chat.appeal(luis.actor, org, message, 'No'), code('NOT_FOUND'));
  await w.chat.report(ana, org, message, 'Prueba');
  const [report] = await w.chat.reports(ana, org);
  await w.chat.decide(ana, org, report?.id ?? '', 'remove');
  assert.equal((await w.chat.removedMine(luis.actor, org)).length, 1);
  assert.equal((await w.chat.removedMine(ana, org)).length, 0);
  await assert.rejects(w.chat.appeal(ana, org, message, 'No es mío'), code('NOT_FOUND'));
  await w.chat.appeal(luis.actor, org, message, 'Era información útil');
  await assert.rejects(w.chat.appeal(luis.actor, org, message, 'Otra vez'), code('CONFLICT'));
  await assert.rejects(w.chat.appeals(luis.actor, org), code('FORBIDDEN'));
  const [appeal] = await w.chat.appeals(ana, org);
  assert.equal(appeal?.reason, 'Era información útil');
  await w.chat.resolve(ana, org, appeal?.id ?? '', 'accept');
  assert.equal((await w.chat.read(ana, org, channel))[0]?.removed, false);

  const own = await w.chat.send(ana, org, channel, 'Mensaje de Ana');
  await w.chat.report(luis.actor, org, own.id, 'Prueba');
  const [again] = await w.chat.reports(ana, org);
  await assert.rejects(w.chat.decide(ana, org, again?.id ?? '', 'keep'), code('FORBIDDEN'));
  const eva = await s.user('eva');
  await s.core.orgs.invite(ana, org, { email: eva.email, role: 'manager' });
  await s.core.orgs.accept(eva.actor, s.lastToken(eva.email));
  await w.chat.decide(eva.actor, org, again?.id ?? '', 'remove');
  await w.chat.appeal(ana, org, own.id, 'Es mío');
  const [mine] = await w.chat.appeals(ana, org);
  await assert.rejects(w.chat.resolve(ana, org, mine?.id ?? '', 'accept'), code('FORBIDDEN'));

  // Quien retira no revisa su propia decisión si hay otra persona que pueda hacerlo.
  const next = await w.chat.send(luis.actor, org, channel, 'Otro mensaje');
  await w.chat.report(luis.actor, org, next.id, 'Prueba');
  const [third] = await w.chat.reports(ana, org);
  await w.chat.decide(ana, org, third?.id ?? '', 'remove');
  await w.chat.appeal(luis.actor, org, next.id, 'Vale');
  const last = (await w.chat.appeals(ana, org)).find((a) => a.reason === 'Vale')?.id ?? '';
  await assert.rejects(w.chat.resolve(ana, org, last, 'accept'), code('FORBIDDEN'));
  await w.chat.resolve(eva.actor, org, last, 'accept');
});

test('tutor: da una pista de la lección y reconoce cuando no la tiene', async () => {
  const { id: course } = await w.courses.create(ana, org, { title: 'C', summary: '' });
  const add = (body: string) =>
    w.courses.addLesson(ana, org, course, {
      title: 'L',
      body,
      question: '¿Qué se desconecta antes de abrir el robot?',
      options: ['La batería', 'La pantalla', 'El altavoz'],
      correct: 0,
    });
  const good = await add('Lávate las manos. Antes de abrir el robot, desconecta la batería. Fin.');
  const hint = await w.courses.hint(luis.actor, org, good.id);
  assert.equal(hint.text, 'Antes de abrir el robot, desconecta la batería.');
  assert.ok(hint.discard === 1 || hint.discard === 2);
  const none = await add('Texto sobre otra cosa.');
  assert.equal((await w.courses.hint(luis.actor, org, none.id)).text, null);
  await assert.rejects(w.courses.hint(other.actor, org, good.id), code('NOT_FOUND'));
});
