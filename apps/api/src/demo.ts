import type { Actor } from '@one/core';
import type { createApp } from './app.ts';

/** Datos inventados para probar en este ordenador. Ninguna persona ni empresa es real. */
export const DEMO = { email: 'demo@ejemplo.test', password: 'solo-para-pruebas-locales' };

export async function seedDemo({
  core,
  vertebra,
  workspace,
  cloud,
  business,
}: Awaited<ReturnType<typeof createApp>>): Promise<void> {
  const existing = await core.db.system((sql) =>
    sql('SELECT 1 FROM core.users WHERE email = $1', [DEMO.email]),
  );
  if (existing.length > 0) return;
  await core.accounts.register({ ...DEMO, name: 'Persona de ejemplo' });
  await core.db.system((sql) =>
    sql(
      `UPDATE core.users u SET status = 'active', is_admin = true, password_hash = t.password_hash
       FROM core.tokens t WHERE t.user_id = u.id AND u.email = $1`,
      [DEMO.email],
    ),
  );
  const { token } = await core.accounts.login(DEMO);
  const actor = (await core.accounts.authenticate(token)) as Actor;
  await core.accounts.logout(actor);

  const { id: org } = await core.orgs.create(actor, { name: 'Taller de ejemplo' });
  for (const plan of ['vertebra-taller', 'one-equipo', 'cloud-basico'])
    await core.billing.subscribe(actor, org, plan, 366);
  const { id: robot } = await vertebra.registerInShop(actor, org, {
    brand: 'Marca de ejemplo',
    model: 'Aspirador R1',
    serial: 'EJEMPLO-001',
  });
  await vertebra.addRepair(actor, org, robot, {
    problem: 'No vuelve a la base (ejemplo)',
    work: 'Limpieza de sensores y prueba de carga',
    parts: '',
  });
  await vertebra.addRobot(actor, {
    brand: 'Marca de ejemplo',
    model: 'Cortacésped C2',
    serial: 'EJEMPLO-002',
  });
  await workspace.tasks.create(actor, org, { title: 'Pedir baterías (ejemplo)' });
  await workspace.notes.create(actor, org, {
    title: 'Garantía (ejemplo)',
    body: 'La garantía de las reparaciones dura tres meses.',
  });
  await workspace.learning.createCard(actor, org, {
    question: '¿Qué se comprueba primero si un robot no carga?',
    answer: 'Los contactos de la base y del robot.',
  });
  await workspace.chat.createChannel(actor, org, 'general');
  const { id: project } = await workspace.projects.create(actor, org, {
    name: 'Reordenar el almacén (ejemplo)',
  });
  for (const title of ['Contar piezas (ejemplo)', 'Etiquetar cajas (ejemplo)'])
    await workspace.tasks.create(actor, org, { title, projectId: project });
  const { id: course } = await workspace.courses.create(actor, org, {
    title: 'Primeros pasos en el taller (ejemplo)',
    summary: 'Una lección corta para probar los cursos.',
  });
  await workspace.courses.addLesson(actor, org, course, {
    title: 'Antes de abrir un robot',
    body: 'Apaga el robot y desconecta la batería antes de tocar nada.',
    question: '¿Qué se hace primero?',
    options: ['Quitar los tornillos', 'Apagar y desconectar la batería'],
    correct: 1,
  });
  const { id: client } = await business.contacts.create(actor, org, {
    name: 'Clienta de ejemplo',
    email: 'clienta@ejemplo.test',
  });
  await business.deals.create(actor, org, {
    title: 'Revisión anual (ejemplo)',
    cents: 9000,
    contactId: client,
  });
  for (const [kind, concept, category, cents] of [
    ['income', 'Reparación (ejemplo)', 'Ventas', 12_000],
    ['expense', 'Baterías (ejemplo)', 'Material', 4550],
    ['expense', 'Envío (ejemplo)', 'Transporte', 990],
  ])
    await business.finance.add(actor, org, { kind, concept, category, cents });
  const file = await cloud.files.upload(actor, org, {
    name: 'factura-ejemplo.txt',
    data: Buffer.from('Factura inventada, sin validez.'),
  });
  await cloud.records.create(actor, org, {
    type: 'Factura',
    title: 'Factura de ejemplo',
    fileIds: [file.id],
  });
}
