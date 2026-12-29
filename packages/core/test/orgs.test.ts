import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { code, setup } from './helpers.ts';

const s = await setup({ after });
const { orgs, access } = s.core;
type User = Awaited<ReturnType<typeof s.user>>;

async function join(owner: User, org: string, user: User, role: string) {
  await orgs.invite(owner.actor, org, { email: user.email, role });
  await orgs.accept(user.actor, s.lastToken(user.email));
}

test('una organización no puede ver ni tocar datos de otra', async () => {
  const [a, b] = [await s.user('a'), await s.user('b')];
  const orgA = (await orgs.create(a.actor, { name: 'A' })).id;
  const orgB = (await orgs.create(b.actor, { name: 'B' })).id;
  assert.deepEqual(
    (await orgs.list(a.actor)).map((o) => o.id),
    [orgA],
  );
  for (const attack of [
    () => orgs.get(a.actor, orgB),
    () => orgs.rename(a.actor, orgB, 'robada'),
    () => orgs.members(a.actor, orgB),
    () => orgs.invite(a.actor, orgB, { email: a.email, role: 'admin' }),
    () => orgs.removeMember(a.actor, orgB, b.id),
    () => orgs.transfer(a.actor, orgB, a.id),
    () => s.core.audit.list(a.actor, orgB),
    () => orgs.get(a.actor, 'no-es-un-id'),
  ])
    await assert.rejects(attack, code('NOT_FOUND'));

  // Aunque el código olvidase filtrar, la base de datos no entrega nada ajeno.
  await access.run(a.actor, orgA, 'org.read', async (sql) => {
    assert.deepEqual(
      (await sql('SELECT id FROM core.organizations')).map((r) => r.id),
      [orgA],
    );
    assert.ok((await sql('SELECT * FROM core.members')).every((r) => r.organization_id === orgA));
    assert.equal(
      (await sql('UPDATE core.organizations SET name = $1 WHERE id = $2 RETURNING id', ['x', orgB]))
        .length,
      0,
    );
  });
  const forced = await s.db.as({ userId: a.id, organizationId: orgB }, (sql) =>
    sql('SELECT * FROM core.members'),
  );
  assert.deepEqual(forced, []);
  await assert.rejects(
    s.db.as({ userId: a.id, organizationId: orgA }, (sql) => sql('SELECT * FROM core.users')),
    /permission denied/,
  );
});

test('invitaciones: rol, correo correcto, un uso, caducidad y cancelación', async () => {
  const [o, m, x] = [await s.user('duena'), await s.user('miembro'), await s.user('ajeno')];
  const org = (await orgs.create(o.actor, { name: 'Taller' })).id;
  await orgs.invite(o.actor, org, { email: m.email, role: 'member' });
  const token = s.lastToken(m.email);
  await assert.rejects(orgs.accept(x.actor, token), code('INVALID_TOKEN'));
  await orgs.accept(m.actor, token);
  await assert.rejects(orgs.accept(m.actor, token), code('INVALID_TOKEN'));
  await assert.rejects(
    orgs.invite(m.actor, org, { email: x.email, role: 'member' }),
    code('FORBIDDEN'),
  );
  await assert.rejects(
    orgs.invite(o.actor, org, { email: x.email, role: 'owner' }),
    code('INVALID_INPUT'),
  );

  await orgs.invite(o.actor, org, { email: x.email, role: 'guest' });
  s.advance(60 * 24 * 8);
  await assert.rejects(orgs.accept(x.actor, s.lastToken(x.email)), code('INVALID_TOKEN'));
  const { id } = await orgs.invite(o.actor, org, { email: x.email, role: 'guest' });
  await orgs.cancelInvitation(o.actor, org, id);
  await assert.rejects(orgs.accept(x.actor, s.lastToken(x.email)), code('INVALID_TOKEN'));
});

test('jerarquía: un administrador no puede crear ni quitar administradores', async () => {
  const [o, a1, a2, m] = [
    await s.user('o1'),
    await s.user('adm1'),
    await s.user('adm2'),
    await s.user('m1'),
  ];
  const org = (await orgs.create(o.actor, { name: 'J' })).id;
  await join(o, org, a1, 'admin');
  await join(o, org, a2, 'admin');
  await join(a1, org, m, 'member');
  await assert.rejects(orgs.changeRole(a1.actor, org, m.id, 'admin'), code('FORBIDDEN'));
  await assert.rejects(orgs.removeMember(a1.actor, org, a2.id), code('FORBIDDEN'));
  await assert.rejects(
    orgs.invite(a1.actor, org, { email: 'z@ejemplo.test', role: 'admin' }),
    code('FORBIDDEN'),
  );
  await orgs.changeRole(a1.actor, org, m.id, 'guest');
  await orgs.removeMember(a1.actor, org, m.id);
  await assert.rejects(orgs.get(m.actor, org), code('NOT_FOUND'));
});

test('siempre hay exactamente un propietario', async () => {
  const [o, n] = [await s.user('o2'), await s.user('n2')];
  const org = (await orgs.create(o.actor, { name: 'P' })).id;
  await assert.rejects(orgs.removeMember(o.actor, org, o.id), code('CONFLICT'));
  await assert.rejects(orgs.transfer(o.actor, org, n.id), code('NOT_FOUND'));
  await join(o, org, n, 'member');
  await assert.rejects(orgs.transfer(n.actor, org, n.id), code('FORBIDDEN'));
  await orgs.transfer(o.actor, org, n.id);
  assert.equal((await orgs.get(n.actor, org)).role, 'owner');
  assert.equal((await orgs.get(o.actor, org)).role, 'admin');
  await assert.rejects(
    s.db.system((sql) =>
      sql("DELETE FROM core.members WHERE organization_id = $1 AND role = 'owner'", [org]),
    ),
    /propietario/,
  );
  await orgs.removeMember(o.actor, org, o.id);
  assert.deepEqual(await orgs.list(o.actor), []);
});

test('un permiso retirado en la base de datos deja de valer', async () => {
  const o = await s.user('o3');
  const org = (await orgs.create(o.actor, { name: 'R' })).id;
  await orgs.rename(o.actor, org, 'R2');
  await s.db.system((sql) =>
    sql("DELETE FROM core.role_permissions WHERE role = 'owner' AND permission = 'org.update'"),
  );
  await assert.rejects(orgs.rename(o.actor, org, 'R3'), code('FORBIDDEN'));
  await assert.rejects(
    access.run(o.actor, org, 'permiso.inventado', async () => 1),
    code('FORBIDDEN'),
  );
});
