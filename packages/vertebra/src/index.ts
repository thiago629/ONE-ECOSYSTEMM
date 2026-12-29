import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Actor,
  audit,
  type Core,
  CoreError,
  type EventHandler,
  hashToken,
  minutes,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Migration, Sql } from '@one/database';

export const vertebraMigrations: Migration[] = [
  {
    id: 'vertebra/001_vertebra',
    sql: readFileSync(join(import.meta.dirname, '../migrations/001_vertebra.sql'), 'utf8'),
  },
];

const FEATURE = 'vertebra.repairs';
export async function installVertebra(core: Core): Promise<void> {
  await core.billing.registerProduct({ id: 'vertebra', name: 'Vértebra' });
  await core.billing.definePlan({
    id: 'vertebra-taller',
    productId: 'vertebra',
    name: 'Taller',
    features: { [FEATURE]: null },
  });
}

// Sin letras ni números que se confundan al leerlos (I, L, O, 0, 1).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomCode = (length: number) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const hashCode = (code: unknown) =>
  hashToken(
    String(code)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, ''),
  );

interface RobotInput {
  brand: unknown;
  model: unknown;
  serial?: unknown;
}
interface RepairInput {
  problem: unknown;
  work: unknown;
  parts?: unknown;
  corrects?: string;
  photoId?: string;
}
interface Repair {
  id: string;
  shopName: string;
  problem: string;
  work: string;
  parts: string;
  corrects: string | null;
  hasPhoto: boolean;
  createdAt: Date;
}
interface Robot {
  id: string;
  brand: string;
  model: string;
  serial: string;
  publicCode: string;
}

const ROBOT = 'r.id, r.brand, r.model, r.serial, r.public_code AS "publicCode"';

export function createVertebra(core: Core) {
  const { db, access, billing, now } = core;

  async function insertRobot(sql: Sql, input: RobotInput, owner: string | null): Promise<string> {
    const [row] = await sql(
      `INSERT INTO vertebra.robots(owner_id, brand, model, serial, public_code, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        owner,
        text(input.brand, 'Marca', 60),
        text(input.model, 'Modelo', 60),
        text(input.serial ?? '', 'Número de serie', 80, 0),
        randomCode(16),
        now(),
      ],
    );
    return row?.id;
  }

  async function issueCode(sql: Sql, robotId: string, purpose: 'share' | 'transfer', life: number) {
    const raw = randomCode(12);
    const expiresAt = minutes(now(), life);
    await sql('DELETE FROM vertebra.codes WHERE robot_id = $1 AND purpose = $2', [
      robotId,
      purpose,
    ]);
    await sql('INSERT INTO vertebra.codes VALUES ($1, $2, $3, $4)', [
      hashToken(raw),
      robotId,
      purpose,
      expiresAt,
    ]);
    return { code: raw.replace(/(.{4})(?=.)/g, '$1-'), expiresAt };
  }

  async function redeemCode(sql: Sql, code: unknown, purpose: string): Promise<string> {
    const [row] = await sql(
      'DELETE FROM vertebra.codes WHERE hash = $1 AND purpose = $2 AND expires_at > $3 RETURNING robot_id',
      [hashCode(code), purpose, now()],
    );
    if (!row) throw new CoreError('INVALID_TOKEN', 'El código no es válido o ha caducado.');
    return row.robot_id;
  }

  /** La base de datos decide si se ve: aquí no se repite la regla. */
  async function detail(sql: Sql, id: string) {
    const [robot] = await sql<Robot>(`SELECT ${ROBOT} FROM vertebra.robots r WHERE r.id = $1`, [
      uuid(id),
    ]);
    if (!robot) throw notFound();
    const repairs = await sql<Repair>(
      `SELECT id, shop_name AS "shopName", problem, work, parts, corrects, photo_id IS NOT NULL AS "hasPhoto",
         created_at AS "createdAt" FROM vertebra.repairs WHERE robot_id = $1 ORDER BY seq DESC`,
      [id],
    );
    return { ...robot, repairs };
  }

  async function shopName(sql: Sql, org: string): Promise<string> {
    const [row] = await sql('SELECT name FROM core.organizations WHERE id = $1', [org]);
    return row?.name;
  }

  async function mustOwn(sql: Sql, actor: Actor, id: string): Promise<void> {
    const rows = await sql(
      'SELECT 1 FROM vertebra.robots WHERE id = $1 AND owner_id = $2 FOR UPDATE',
      [uuid(id), actor.userId],
    );
    if (rows.length === 0) throw notFound();
  }

  const handlers: Record<string, EventHandler> = {
    'account.deleted': async (event, sql) => {
      await sql('UPDATE vertebra.robots SET owner_id = NULL WHERE owner_id = $1', [
        event.data.userId,
      ]);
    },
  };

  return {
    handlers,

    // ---- Dueño: gratis ----
    addRobot: (actor: Actor, input: RobotInput): Promise<{ id: string }> =>
      db.system(async (sql) => {
        const [count] = await sql(
          'SELECT count(*)::int AS n FROM vertebra.robots WHERE owner_id = $1',
          [actor.userId],
        );
        if (count?.n >= 50) throw new CoreError('CONFLICT', 'Puedes tener 50 robots como máximo.');
        return { id: await insertRobot(sql, input, actor.userId) };
      }),

    myRobots: (actor: Actor) =>
      db.as({ userId: actor.userId }, (sql) =>
        sql<Robot>(
          `SELECT ${ROBOT} FROM vertebra.robots r WHERE r.owner_id = $1 ORDER BY r.created_at DESC`,
          [actor.userId],
        ),
      ),

    myRobot: (actor: Actor, id: string) =>
      db.as({ userId: actor.userId }, async (sql) => ({
        ...(await detail(sql, id)),
        shops: await sql<{ organizationId: string; name: string }>(
          'SELECT organization_id AS "organizationId", shop_name AS name FROM vertebra.shops WHERE robot_id = $1',
          [id],
        ),
      })),

    createCode: (actor: Actor, id: string, purpose: 'share' | 'transfer') =>
      db.system(async (sql) => {
        await mustOwn(sql, actor, id);
        await audit(sql, {
          actor: actor.userId,
          action: `robot.${purpose}_code_created`,
          target: id,
        });
        return issueCode(sql, id, purpose, 60 * 24);
      }),

    /** Reclamar una ficha o recibir un robot. Los talleres anteriores pierden el acceso si ya tenía dueño. */
    async receive(actor: Actor, code: unknown): Promise<{ id: string }> {
      await core.accounts.limit(`code:${actor.userId}`, 10, 60);
      return db.system(async (sql) => {
        const id = await redeemCode(sql, code, 'transfer');
        const [robot] = await sql('SELECT owner_id FROM vertebra.robots WHERE id = $1 FOR UPDATE', [
          id,
        ]);
        if (robot?.owner_id) await sql('DELETE FROM vertebra.shops WHERE robot_id = $1', [id]);
        await sql('DELETE FROM vertebra.codes WHERE robot_id = $1', [id]);
        await sql('UPDATE vertebra.robots SET owner_id = $2 WHERE id = $1', [id, actor.userId]);
        if (robot?.owner_id)
          await core.notifications.send(sql, robot.owner_id, {
            title: 'Has cedido un robot',
            body: 'Su ficha ya pertenece a otra persona.',
          });
        await audit(sql, { actor: actor.userId, action: 'robot.received', target: id });
        return { id };
      });
    },

    removeShop: (actor: Actor, id: string, org: string): Promise<void> =>
      db.system(async (sql) => {
        await mustOwn(sql, actor, id);
        await sql('DELETE FROM vertebra.shops WHERE robot_id = $1 AND organization_id = $2', [
          id,
          uuid(org),
        ]);
        await audit(sql, { actor: actor.userId, action: 'robot.shop_removed', target: id });
      }),

    // ---- Taller ----
    shopRobots: (actor: Actor, org: string, search = '') =>
      access.run(actor, org, 'vertebra.read', (sql) =>
        sql<Robot>(
          `SELECT ${ROBOT} FROM vertebra.robots r JOIN vertebra.shops s ON s.robot_id = r.id AND s.organization_id = $1
           WHERE strpos(lower(r.brand || ' ' || r.model || ' ' || r.serial), lower($2)) > 0
           ORDER BY r.created_at DESC LIMIT 100`,
          [org, search.slice(0, 80)],
        ),
      ),

    shopRobot: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'vertebra.read', (sql) => detail(sql, id)),

    /** Crea la ficha en el mostrador y devuelve el código para que el cliente la reclame. */
    async registerInShop(actor: Actor, org: string, input: RobotInput) {
      const name = await access.run(actor, org, 'vertebra.write', async (sql) => {
        await billing.requireFeature(sql, org, FEATURE);
        return shopName(sql, org);
      });
      return db.system(async (sql) => {
        const id = await insertRobot(sql, input, null);
        await sql('INSERT INTO vertebra.shops VALUES ($1, $2, $3)', [id, org, name]);
        await audit(sql, { actor: actor.userId, org, action: 'robot.registered', target: id });
        return { id, claimCode: (await issueCode(sql, id, 'transfer', 60 * 24 * 30)).code };
      });
    },

    async connectShop(actor: Actor, org: string, code: unknown): Promise<{ id: string }> {
      const name = await access.run(actor, org, 'vertebra.write', (sql) => shopName(sql, org));
      await core.accounts.limit(`code:${actor.userId}`, 10, 60);
      return db.system(async (sql) => {
        const id = await redeemCode(sql, code, 'share');
        await sql('INSERT INTO vertebra.shops VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
          id,
          org,
          name,
        ]);
        await audit(sql, { actor: actor.userId, org, action: 'robot.connected', target: id });
        return { id };
      });
    },

    async addRepair(
      actor: Actor,
      org: string,
      id: string,
      input: RepairInput,
    ): Promise<{ id: string }> {
      const values = [
        text(input.problem, 'Problema', 1000),
        text(input.work, 'Trabajo realizado', 2000),
        text(input.parts ?? '', 'Piezas', 500, 0),
      ];
      return access.run(actor, org, 'vertebra.write', async (sql) => {
        await billing.requireFeature(sql, org, FEATURE);
        await detail(sql, id);
        if (input.corrects) {
          const own = await sql(
            'SELECT 1 FROM vertebra.repairs WHERE id = $1 AND robot_id = $2 AND organization_id = $3',
            [uuid(input.corrects), id, org],
          );
          if (own.length === 0) throw notFound();
        }
        if (input.photoId) {
          const photo = await sql(
            "SELECT 1 FROM core.files WHERE id = $1 AND type LIKE 'image/%'",
            [uuid(input.photoId)],
          );
          if (photo.length === 0) throw notFound();
        }
        const [row] = await sql(
          `INSERT INTO vertebra.repairs(robot_id, organization_id, shop_name, problem, work, parts, corrects, photo_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [
            id,
            org,
            await shopName(sql, org),
            ...values,
            input.corrects ?? null,
            input.photoId ?? null,
            now(),
          ],
        );
        await audit(sql, { actor: actor.userId, org, action: 'repair.added', target: id });
        return { id: row?.id };
      });
    },

    /** Quien puede ver la reparación puede ver su foto, aunque el archivo sea de otro taller. */
    async photo(actor: Actor, org: string | undefined, repairId: string) {
      const scope = { userId: actor.userId, ...(org ? { organizationId: uuid(org) } : {}) };
      const [seen] = await db.as(scope, (sql) =>
        sql('SELECT photo_id FROM vertebra.repairs WHERE id = $1 AND photo_id IS NOT NULL', [
          uuid(repairId),
        ]),
      );
      if (!seen) throw notFound();
      const [file] = await db.system((sql) =>
        sql<{ name: string; type: string; data: Uint8Array }>(
          'SELECT name, type, data FROM core.files WHERE id = $1',
          [seen.photo_id],
        ),
      );
      if (!file) throw notFound();
      return file;
    },

    /** Lo que ve cualquiera al leer el QR: sin número de serie, dueño ni detalles. */
    async publicPage(
      publicCode: string,
    ): Promise<{ brand: string; model: string; repairs: number }> {
      const [row] = await db.system((sql) =>
        sql<{ brand: string; model: string; repairs: number }>(
          `SELECT brand, model, (SELECT count(*)::int FROM vertebra.repairs p WHERE p.robot_id = r.id AND p.corrects IS NULL) AS repairs
           FROM vertebra.robots r WHERE public_code = $1`,
          [publicCode],
        ),
      );
      if (!row) throw notFound();
      return row;
    },
  };
}
export type Vertebra = ReturnType<typeof createVertebra>;
