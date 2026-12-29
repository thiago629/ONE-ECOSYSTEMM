import type { Actor } from '@one/core';
import type { createApp } from './app.ts';

/** Datos inventados para probar en este ordenador. Ninguna persona ni empresa es real. */
export const DEMO = { email: 'demo@ejemplo.test', password: 'solo-para-pruebas-locales' };

export async function seedDemo({
  core,
  vertebra,
  workspace,
  cloud,
}: Awaited<ReturnType<typeof createApp>>): Promise<void> {
  const existing = await core.db.system((sql) =>
    sql('SELECT 1 FROM core.users WHERE email = $1', [DEMO.email]),
  );
  if (existing.length > 0) return;
  await core.accounts.register({ ...DEMO, name: 'Persona de ejemplo' });
  await core.db.system((sql) =>
    sql("UPDATE core.users SET status = 'active', is_admin = true WHERE email = $1", [DEMO.email]),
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
