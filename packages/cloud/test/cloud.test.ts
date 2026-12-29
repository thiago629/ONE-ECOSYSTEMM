import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { code, setup } from '@one/core/testing';
import { migrate } from '@one/database';
import {
  cloudMigrations,
  createCloud,
  imagesToPdf,
  installCloud,
  localStore,
} from '../src/index.ts';

const s = await setup({ after });
const directory = await mkdtemp(join(tmpdir(), 'one-cloud-'));
after(() => rm(directory, { recursive: true, force: true }));
await migrate(s.db, cloudMigrations);
await installCloud(s.core);
const store = localStore(directory, randomBytes(32));
const cloud = createCloud(s.core, store);
const { files, records } = cloud;
const boss = { ...(await s.user('admin')).actor, isAdmin: true };

async function company(name: string) {
  const u = await s.user(name);
  const org = (await s.core.orgs.create(u.actor, { name })).id;
  await s.core.billing.subscribe(boss, org, 'cloud-basico', 60);
  return { ...u, org };
}
type Company = Awaited<ReturnType<typeof company>>;
async function employee(c: Company, name: string, role = 'member') {
  const u = await s.user(name);
  await s.core.orgs.invite(c.actor, c.org, { email: u.email, role });
  await s.core.orgs.accept(u.actor, s.lastToken(u.email));
  return { ...u, org: c.org };
}
const put = (c: Company, name: string, body = `contenido de ${name}`, extra = {}) =>
  files.upload(c.actor, c.org, { name, data: Buffer.from(body), ...extra });
const names = async (c: Company, parentId?: string) =>
  (await files.list(c.actor, c.org, { parentId })).map((n) => n.name);

test('subir y descargar: el contenido vuelve igual y en disco está cifrado', async () => {
  const c = await company('sube');
  const { id } = await put(c, 'nota.txt', 'texto confidencial');
  const file = await files.download(c.actor, c.org, id);
  assert.deepEqual(
    [file.name, file.type, file.data.toString()],
    ['nota.txt', 'text/plain', 'texto confidencial'],
  );
  const [blob = ''] = await readdir(join(directory, c.org));
  const path = join(directory, c.org, blob);
  const raw = await readFile(path);
  assert.ok(!raw.includes('confidencial'));
  raw[raw.length - 1] = (raw.at(-1) ?? 0) ^ 1;
  await writeFile(path, raw);
  await assert.rejects(files.download(c.actor, c.org, id), /dañado/);
});

test('aislamiento entre organizaciones, también al mover y al buscar', async () => {
  const [a, b] = [await company('ca'), await company('cb')];
  const { id } = await put(a, 'secreto.txt', 'palabraclave');
  const mine = await put(b, 'mio.txt');
  const folder = await files.createFolder(a.actor, a.org, { name: 'Carpeta' });
  await assert.rejects(files.download(b.actor, a.org, id), code('NOT_FOUND'));
  await assert.rejects(files.download(b.actor, b.org, id), code('NOT_FOUND'));
  await assert.rejects(
    files.move(b.actor, b.org, mine.id, { parentId: folder.id }),
    code('NOT_FOUND'),
  );
  await assert.rejects(put(b, 'x.txt', 'x', { parentId: folder.id }), code('NOT_FOUND'));
  assert.deepEqual(await files.search(b.actor, b.org, 'palabraclave'), []);
  assert.equal((await files.search(a.actor, a.org, 'palabraclave')).length, 1);
  assert.equal(
    (await files.search(a.actor, a.org, 'secre')).length,
    1,
    'también por parte del nombre',
  );
});

test('bóveda: ni la propietaria de la empresa ve la de su empleado', async () => {
  const c = await company('boveda');
  const e = await employee(c, 'empleado');
  const { id } = await put(e, 'dni.txt', 'documento personal', { vault: true });
  assert.deepEqual(await names(c), []);
  assert.deepEqual((await files.list(c.actor, c.org, { vault: true })).length, 0);
  assert.deepEqual((await files.list(e.actor, c.org, { vault: true })).length, 1);
  await assert.rejects(files.download(c.actor, c.org, id), code('NOT_FOUND'));
  assert.deepEqual(await files.search(c.actor, c.org, 'personal'), []);
  assert.ok(!(await files.changes(c.actor, c.org, 0)).some((n) => n.id === id));
  await put(c, 'dni.txt', 'otro', { vault: true });
  await assert.rejects(files.share(e.actor, c.org, id, 1), code('CONFLICT'));
  assert.ok((await files.usage(c.actor, c.org)).used >= 18, 'pero sí cuenta en el espacio');
});

test('carpetas: nombres únicos, sin bucles, papelera y recuperación completas', async () => {
  const c = await company('carpetas');
  const a = await files.createFolder(c.actor, c.org, { name: 'A' });
  const b = await files.createFolder(c.actor, c.org, { name: 'B', parentId: a.id });
  await put(c, 'dentro.txt', 'busca esto', { parentId: b.id });
  await assert.rejects(files.createFolder(c.actor, c.org, { name: 'a' }), code('CONFLICT'));
  await assert.rejects(files.move(c.actor, c.org, a.id, { parentId: b.id }), code('CONFLICT'));
  await files.trash(c.actor, c.org, a.id);
  assert.deepEqual(await names(c), []);
  assert.deepEqual(await files.search(c.actor, c.org, 'busca'), []);
  assert.deepEqual(
    (await files.listTrash(c.actor, c.org)).map((n) => n.name),
    ['A'],
  );
  await files.restore(c.actor, c.org, a.id);
  assert.deepEqual(await names(c, b.id), ['dentro.txt']);
  for (const bad of ['', '..', 'a/b', 'con\u0000nulo'])
    await assert.rejects(put(c, bad), code('INVALID_INPUT'));
});

test('sincronizar: una edición antigua no pisa la nueva, crea una copia en conflicto', async () => {
  const c = await company('sync');
  const { id } = await put(c, 'plan.txt', 'v1');
  const since = Math.max(...(await files.changes(c.actor, c.org, 0)).map((n) => n.seq));
  assert.deepEqual(
    await files.saveVersion(c.actor, c.org, id, { data: Buffer.from('v2'), baseVersion: 1 }),
    { id, version: 2, conflict: false },
  );
  const late = await files.saveVersion(c.actor, c.org, id, {
    data: Buffer.from('otra v2'),
    baseVersion: 1,
  });
  assert.equal(late.conflict, true);
  assert.equal((await files.download(c.actor, c.org, id)).data.toString(), 'v2');
  assert.equal((await files.download(c.actor, c.org, late.id)).data.toString(), 'otra v2');
  assert.equal((await files.changes(c.actor, c.org, since)).length, 2);
  assert.equal((await files.download(c.actor, c.org, id, 1)).data.toString(), 'v1');
  assert.equal((await files.versions(c.actor, c.org, id)).length, 2);
});

test('cuota y archivos peligrosos se frenan en el servidor', async () => {
  const c = await company('cuota');
  await s.db.system((sql) =>
    sql("UPDATE core.plan_features SET quota = 30 WHERE feature = 'cloud.bytes'"),
  );
  await put(c, 'a.txt', 'x'.repeat(20));
  await assert.rejects(put(c, 'b.txt', 'x'.repeat(11)), code('QUOTA_EXCEEDED'));
  await s.db.system((sql) =>
    sql("UPDATE core.plan_features SET quota = 1000000 WHERE feature = 'cloud.bytes'"),
  );
  await assert.rejects(put(c, 'foto.png', 'MZ\u0000ejecutable'), code('INVALID_INPUT'));
});

test('compartir: enlace que caduca, se revoca y muere con el archivo', async () => {
  const c = await company('comparte');
  const { id } = await put(c, 'oferta.txt', 'precio');
  const link = await files.share(c.actor, c.org, id, 24);
  assert.equal((await files.openShare(link.token)).data.toString(), 'precio');
  assert.equal((await files.shares(c.actor, c.org))[0]?.opened, 1);
  await files.revokeShare(c.actor, c.org, link.id);
  await assert.rejects(files.openShare(link.token), code('NOT_FOUND'));
  const second = await files.share(c.actor, c.org, id, 24);
  s.advance(60 * 25);
  await assert.rejects(files.openShare(second.token), code('NOT_FOUND'));
  const third = await files.share(c.actor, c.org, id, 24);
  await files.trash(c.actor, c.org, id);
  await assert.rejects(files.openShare(third.token), code('NOT_FOUND'));
  await assert.rejects(files.openShare('inventado'), code('NOT_FOUND'));
});

test('expedientes: numeración, aprobación con permiso y conservación obligatoria', async () => {
  const c = await company('registro');
  const e = await employee(c, 'administrativo');
  const file = await put(e, 'contrato.txt');
  const first = await records.create(e.actor, c.org, {
    type: 'Contrato',
    title: 'Alquiler',
    fileIds: [file.id],
    retainUntil: '2030-01-01',
    expiresOn: '2027-02-05',
  });
  const next = await records.create(e.actor, c.org, { type: 'Factura', title: 'Luz' });
  assert.match(first.number, /^\d{4}-00001$/);
  assert.match(next.number, /-00002$/);
  await assert.rejects(files.trash(c.actor, c.org, file.id), code('CONFLICT'));
  await records.setStatus(e.actor, c.org, first.id, 'review');
  await assert.rejects(records.setStatus(e.actor, c.org, first.id, 'approved'), code('FORBIDDEN'));
  await records.setStatus(c.actor, c.org, first.id, 'approved');
  await assert.rejects(records.setStatus(c.actor, c.org, first.id, 'review'), code('CONFLICT'));
  const [found] = await records.list(c.actor, c.org, 'alquiler');
  assert.deepEqual(
    [found?.status, found?.files.map((f) => f.name)],
    ['approved', ['contrato.txt']],
  );
  assert.equal(await cloud.remind(), 1);
  assert.equal(await cloud.remind(), 0);
  assert.match((await s.core.notifications.list(e.actor))[0]?.title ?? '', /Alquiler/);
  const outsider = await company('fuera');
  await assert.rejects(
    records.setStatus(outsider.actor, outsider.org, first.id, 'archived'),
    code('NOT_FOUND'),
  );
});

test('limpieza: borra lo que lleva 30 días en la papelera y conserva lo demás', async () => {
  const c = await company('limpia');
  const [gone, kept] = [await put(c, 'fuera.txt', 'igual'), await put(c, 'queda.txt', 'igual')];
  const alone = await put(c, 'solo.txt', 'unico');
  await files.trash(c.actor, c.org, gone.id);
  await files.trash(c.actor, c.org, alone.id);
  assert.equal(
    (await readdir(join(directory, c.org))).length,
    2,
    'dos archivos iguales ocupan una vez',
  );
  await cloud.clean();
  assert.equal((await files.listTrash(c.actor, c.org)).length, 2);
  s.advance(60 * 24 * 31);
  await cloud.clean();
  const { token } = await s.core.accounts.login({
    email: c.email,
    password: 'una frase larga de prueba',
  });
  assert.ok(token);
  assert.equal((await files.listTrash(c.actor, c.org)).length, 0);
  assert.equal((await files.download(c.actor, c.org, kept.id)).data.toString(), 'igual');
  assert.equal((await readdir(join(directory, c.org))).length, 1);
});

test('escanear: une fotos JPG en un PDF válido y rechaza lo que no lo es', () => {
  const jpeg = Buffer.from('ffd8ffc0000b080002000301011100ffd9', 'hex');
  const pdf = imagesToPdf([jpeg, jpeg]).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF'));
  assert.match(pdf, /\/Count 2/);
  assert.match(pdf, /\/Width 3 \/Height 2/);
  const start = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
  assert.equal(pdf.slice(start, start + 4), 'xref');
  assert.throws(() => imagesToPdf([Buffer.from('no')]), code('INVALID_INPUT'));
  assert.throws(() => imagesToPdf([]), code('INVALID_INPUT'));
});

test('guardar lo mismo muchas veces a la vez funciona y no deja restos', async () => {
  const { actor, org } = await company('simultanea');
  const names = Array.from({ length: 25 }, (_, i) => `igual-${i}.txt`);
  await Promise.all(
    names.map((name) => files.upload(actor, org, { name, data: Buffer.from('lo mismo') })),
  );
  const stored = await readdir(join(directory, org));
  assert.equal(stored.length, 1, stored.join());
});

test('si el destino no existe, no se escribe nada en el disco', async () => {
  const { actor, org } = await company('destino');
  const nowhere = '00000000-0000-4000-8000-000000000000';
  const data = Buffer.from('relleno para llenar el disco');
  await assert.rejects(
    files.saveVersion(actor, org, nowhere, { data, baseVersion: 1 }),
    code('NOT_FOUND'),
  );
  await assert.rejects(files.upload(actor, org, { name: 'a.txt', data, parentId: nowhere }));
  const folder = await files.createFolder(actor, org, { name: 'Carpeta' });
  await assert.rejects(files.saveVersion(actor, org, folder.id, { data, baseVersion: 1 }));
  assert.deepEqual(await readdir(join(directory, org)).catch(() => []), []);
  // Un nombre repetido tampoco deja el contenido suelto, fuera de la cuota.
  await files.upload(actor, org, { name: 'uno.txt', data });
  const other = Buffer.from('otro relleno distinto');
  await assert.rejects(files.upload(actor, org, { name: 'uno.txt', data: other }));
  assert.equal((await readdir(join(directory, org))).length, 1);
});
