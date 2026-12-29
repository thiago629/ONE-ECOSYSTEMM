import { join } from 'node:path';
import { agentMigrations, createAgents, type Web } from '@one/agents';
import { businessMigrations, createBusiness } from '@one/business';
import { type BlobStore, cloudMigrations, createCloud, installCloud } from '@one/cloud';
import {
  type Actor,
  CoreError,
  coreMigrations,
  createCore,
  type EventHandler,
  type Mail,
} from '@one/core';
import { type Database, migrate } from '@one/database';
import { createIntelligence, intelligenceMigrations } from '@one/intelligence';
import type { Logger } from '@one/observability';
import { createPlatform, type Post, platformMigrations } from '@one/platform';
import { createVertebra, installVertebra, vertebraMigrations } from '@one/vertebra';
import { createWorkspace, installWorkspace, type Model, workspaceMigrations } from '@one/workspace';
import qrcode from 'qrcode-generator';
import { createAgentTools } from './agent-tools.ts';
import { createLive, type Listener } from './live.ts';
import { describeApi } from './openapi.ts';
import { createOwner, type OwnerOptions } from './owner.ts';
import { loadPages } from './pages.ts';
import { createRoutes } from './routes.ts';
import { createApiServer, type Route } from './server.ts';
import { createSkills } from './skills.ts';

export interface AppOptions {
  db: Database;
  store: BlobStore;
  logger: Logger;
  origin: string;
  mailer: (mail: Mail) => Promise<void>;
  model?: Model;
  now?: () => Date;
  /** Cada cuántos milisegundos se vuelve a comprobar quién escucha los avisos. */
  liveCheck?: number;
  /** Clave de 32 bytes para los secretos de la base de datos. */
  key?: Buffer;
  /** La anterior, mientras se cambia. */
  previousKey?: Buffer;
  trustedProxies?: number;
  requestsPerMinute?: number;
  /** Solo en el ordenador de quien es dueño del programa. */
  owner?: OwnerOptions;
  /** Edición para un solo ordenador: cada organización nueva estrena todos los planes. */
  allPlans?: boolean;
  /** Cuándo se hizo la última copia, si las hay. */
  backupTime?: () => Promise<number>;
  web?: Web;
  /** Cómo se entregan los webhooks. Sin él, no sale nada. */
  post?: Post;
}

/** Une los módulos. Cada uno sigue sin conocer a los demás. */
export async function createApp(options: AppOptions) {
  const { db, store, logger, origin, mailer, model, now, key } = options;
  await migrate(db, [
    ...coreMigrations,
    ...vertebraMigrations,
    ...workspaceMigrations,
    ...cloudMigrations,
    ...businessMigrations,
    ...intelligenceMigrations,
    ...agentMigrations,
    ...platformMigrations,
  ]);
  const core = createCore({
    db,
    mailer,
    ...(now ? { now } : {}),
    ...(key ? { key } : {}),
    ...(options.previousKey ? { previousKey: options.previousKey } : {}),
  });
  for (const install of [installVertebra, installWorkspace, installCloud]) await install(core);
  const vertebra = createVertebra(core);
  const workspace = createWorkspace(core, model ? { model } : {});
  const cloud = createCloud(core, store);

  const business = createBusiness(core);
  const ai = createIntelligence(core, createSkills({ core, vertebra, workspace, business }));

  const platform = createPlatform(core, {
    post:
      options.post ??
      (async () => {
        throw new Error('Sin conexión a internet configurada');
      }),
    actions: {
      task: (actor, org, title) => workspace.tasks.create(actor, org, { title }),
      note: (actor, org, title) => workspace.notes.create(actor, org, { title, body: title }),
    },
  });

  await core.accounts.secondFactor.protect();
  await platform.webhooks.protect();

  const live = createLive();
  const pages = loadPages(join(import.meta.dirname, '../../portal/public'));
  const routes: Route[] = [];
  const agents = createAgents(core, {
    ...(options.web ? { web: options.web } : {}),
    ...(model ? { model } : {}),
    tools: createAgentTools({
      core,
      workspace,
      cloud,
      business,
      ai,
      platform,
      routes: () => routes,
      style: pages('/style.css')?.data.toString('utf8') ?? '',
      backupTime: options.backupTime,
      model,
      webSearchKey: options.web?.providers.some((p) => p.paid && p.ready) ?? false,
    }),
  });

  const handlers: Record<string, EventHandler> = {};
  for (const [type, handler] of [vertebra, cloud, ai, agents, platform].flatMap((module) =>
    Object.entries(module.handlers),
  )) {
    const previous = handlers[type];
    handlers[type] = async (event, sql) => {
      await previous?.(event, sql);
      await handler(event, sql);
    };
  }

  const drawCode = (text: string): string => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    return code.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
  };
  const qr: Route = {
    path: 'GET /v1/public/robots/:id/qr',
    open: true,
    run: async ({ params }) => {
      await vertebra.publicPage(params.id ?? '');
      return { svg: drawCode(`${origin}/r/${params.id}`) };
    },
  };
  const createOrg = async (actor: Actor, name: unknown) => {
    await core.accounts.limit(`orgs:${actor.userId}`, 15, 24 * 60);
    const org = await core.orgs.create(actor, { name });
    for (const plan of ['vertebra-taller', 'one-equipo', 'cloud-basico'])
      await core.billing.subscribe({ ...actor, isAdmin: true }, org.id, plan, 366);
    return org;
  };
  const createWithPlans: Route = {
    path: 'POST /v1/orgs',
    run: ({ actor, body }) => createOrg(actor, body.name),
  };
  /** Otra organización, con datos inventados y su propia clave: probar no toca lo real. */
  const sandbox: Route = {
    path: 'POST /v1/sandbox',
    run: async ({ actor }) => {
      const name = 'Entorno de pruebas';
      const [taken] = await db.system((sql) =>
        sql(
          `SELECT 1 FROM core.organizations o JOIN core.members m ON m.organization_id = o.id
           WHERE m.user_id = $1 AND m.role = 'owner' AND o.name = $2`,
          [actor.userId, name],
        ),
      );
      if (taken) throw new CoreError('CONFLICT', 'Ya tienes un entorno de pruebas.');
      const { id } = await createOrg(actor, name);
      await workspace.tasks.create(actor, id, { title: 'Tarea inventada' });
      await workspace.notes.create(actor, id, {
        title: 'Nota inventada',
        body: 'Solo para probar.',
      });
      await business.contacts.create(actor, id, { name: 'Cliente inventado' });
      const { secret } = await workspace.developers.createKey(actor, id, 'Pruebas');
      return { id, secret };
    },
  };
  routes.push(
    ...(options.allPlans ? [createWithPlans, sandbox] : []),
    ...createRoutes({
      core,
      vertebra,
      workspace,
      cloud,
      business,
      ai,
      agents,
      platform,
      drawCode,
      backupTime: options.backupTime,
    }),
    qr,
    { path: 'GET /v1/openapi.json', open: true, run: async () => describeApi(routes, origin) },
  );
  routes.push({
    path: 'GET /v1/orgs/:org/live',
    stream: true,
    run: async ({ actor, params: { org = '' } }) => {
      const check = () => core.access.run(actor, org, 'workspace.read', async () => {});
      await check();
      return (listener: Listener) => {
        const leave = live.join(org, actor.userId, listener);
        // Quien sale de la organización o cierra la sesión deja de recibir avisos.
        const timer = setInterval(async () => {
          try {
            if (!(await core.accounts.isOpen(actor))) return listener.close();
            await check();
            listener.send('ping');
          } catch {
            // Ante la duda, fuera: la pantalla volverá a pedir permiso al conectarse.
            listener.close();
          }
        }, options.liveCheck ?? 25_000);
        timer.unref();
        return () => {
          clearInterval(timer);
          leave();
        };
      };
    },
  });
  const owner = options.owner && createOwner(core, options.owner, createOrg);
  if (owner) {
    await owner.prepare();
    routes.push({
      path: 'POST /v1/auth/owner',
      open: true,
      run: async (c) => {
        await core.accounts.limit(`ip:${c.ip}`, 300, 15);
        c.session(await owner.enter(c.body.key, c.header('user-agent')));
      },
    });
  }
  const server = createApiServer({
    trustedProxies: options.trustedProxies ?? 0,
    ...(options.requestsPerMinute ? { requestsPerMinute: options.requestsPerMinute } : {}),
    logger,
    origin,
    checks: { database: async () => void (await db.system((sql) => sql('SELECT 1'))) },
    routes,
    pages,
    onChange: live.publish,
    authenticate: core.accounts.authenticate,
    authenticateKey: workspace.developers.authenticate,
  });

  return {
    server,
    routes,
    prepareOwner: async () => owner?.prepare(),
    live,
    core,
    vertebra,
    workspace,
    cloud,
    business,
    ai,
    agents,
    platform,
    /** Tareas de fondo. Un fallo en una no impide las demás. */
    async tick(): Promise<void> {
      const jobs = {
        events: () => core.events.process(handlers),
        automations: () => platform.automations.work(),
        purge: () => core.privacy.purge(),
        remind: () => cloud.remind(),
        clean: () => cloud.clean(),
        ...(options.allPlans ? { renew: () => core.billing.renewFree() } : {}),
      };
      for (const [job, run] of Object.entries(jobs)) {
        try {
          await run();
        } catch (error) {
          logger.error('tarea de fondo fallida', { job, name: (error as Error).name });
        }
      }
    },
  };
}
