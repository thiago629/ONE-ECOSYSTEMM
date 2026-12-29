import { join } from 'node:path';
import { agentMigrations, createAgents, type Web } from '@one/agents';
import { businessMigrations, createBusiness } from '@one/business';
import { type BlobStore, cloudMigrations, createCloud, installCloud } from '@one/cloud';
import { coreMigrations, createCore, type EventHandler, type Mail } from '@one/core';
import { type Database, migrate } from '@one/database';
import { createIntelligence, intelligenceMigrations } from '@one/intelligence';
import type { Logger } from '@one/observability';
import { createVertebra, installVertebra, vertebraMigrations } from '@one/vertebra';
import { createWorkspace, installWorkspace, type Model, workspaceMigrations } from '@one/workspace';
import qrcode from 'qrcode-generator';
import { createAgentTools } from './agent-tools.ts';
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
  /** Edición para un solo ordenador: cada organización nueva estrena todos los planes. */
  allPlans?: boolean;
  /** Cuándo se hizo la última copia, si las hay. */
  backupTime?: () => Promise<number>;
  web?: Web;
}

/** Une los módulos. Cada uno sigue sin conocer a los demás. */
export async function createApp(options: AppOptions) {
  const { db, store, logger, origin, mailer, model, now } = options;
  await migrate(db, [
    ...coreMigrations,
    ...vertebraMigrations,
    ...workspaceMigrations,
    ...cloudMigrations,
    ...businessMigrations,
    ...intelligenceMigrations,
    ...agentMigrations,
  ]);
  const core = createCore({ db, mailer, ...(now ? { now } : {}) });
  for (const install of [installVertebra, installWorkspace, installCloud]) await install(core);
  const vertebra = createVertebra(core);
  const workspace = createWorkspace(core, model ? { model } : {});
  const cloud = createCloud(core, store);

  const business = createBusiness(core);
  const ai = createIntelligence(core, createSkills({ core, vertebra, workspace, business }));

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
      routes: () => routes,
      style: pages('/style.css')?.data.toString('utf8') ?? '',
      backupTime: options.backupTime,
      model,
      webSearchKey: options.web?.providers.some((p) => p.paid && p.ready) ?? false,
    }),
  });

  const handlers: Record<string, EventHandler> = {};
  for (const [type, handler] of [vertebra, cloud, ai, agents].flatMap((module) =>
    Object.entries(module.handlers),
  )) {
    const previous = handlers[type];
    handlers[type] = async (event, sql) => {
      await previous?.(event, sql);
      await handler(event, sql);
    };
  }

  const qr: Route = {
    path: 'GET /v1/public/robots/:id/qr',
    open: true,
    run: async ({ params }) => {
      await vertebra.publicPage(params.id ?? '');
      const code = qrcode(0, 'M');
      code.addData(`${origin}/r/${params.id}`);
      code.make();
      return { svg: code.createSvgTag({ cellSize: 6, margin: 24, scalable: true }) };
    },
  };
  const createWithPlans: Route = {
    path: 'POST /v1/orgs',
    run: async ({ actor, body }) => {
      const org = await core.orgs.create(actor, { name: body.name });
      for (const plan of ['vertebra-taller', 'one-equipo', 'cloud-basico'])
        await core.billing.subscribe({ ...actor, isAdmin: true }, org.id, plan, 366);
      return org;
    },
  };
  routes.push(
    ...(options.allPlans ? [createWithPlans] : []),
    ...createRoutes({ core, vertebra, workspace, cloud, business, ai, agents }),
    qr,
  );
  const server = createApiServer({
    logger,
    origin,
    checks: { database: async () => void (await db.system((sql) => sql('SELECT 1'))) },
    routes,
    pages,
    authenticate: core.accounts.authenticate,
    authenticateKey: workspace.developers.authenticate,
  });

  return {
    server,
    core,
    vertebra,
    workspace,
    cloud,
    business,
    ai,
    agents,
    /** Tareas de fondo. Un fallo en una no impide las demás. */
    async tick(): Promise<void> {
      const jobs = {
        events: () => core.events.process(handlers),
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
