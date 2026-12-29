import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Core, EventHandler } from '@one/core';
import type { Migration } from '@one/database';
import { type Create, createAutomations } from './automations.ts';
import { createAssets, createKnowledge, createPrompts, createResearch } from './knowledge.ts';
import {
  createComments,
  createDirects,
  createExport,
  createGoals,
  createSupport,
  peopleHandlers,
} from './people.ts';
import { EVENTS } from './shared.ts';
import { createShield } from './shield.ts';
import { createAnalytics, createCertificates, createIncidents, createPosture } from './trust.ts';
import { createWebhooks, type Post } from './webhooks.ts';

export { EVENTS } from './shared.ts';
export type { Post } from './webhooks.ts';

/** Vigila tablas de los otros módulos: va siempre después de sus migraciones. */
export const platformMigrations: Migration[] = ['001_platform', '002_shield'].map((id) => ({
  id: `platform/${id}`,
  sql: readFileSync(join(import.meta.dirname, `../migrations/${id}.sql`), 'utf8'),
}));
export { stateOf } from './shield.ts';

export function createPlatform(
  core: Core,
  options: { post: Post; actions: { task: Create; note: Create } },
) {
  const automations = createAutomations(core, options.actions);
  const webhooks = createWebhooks(core, options.post);
  const analytics = createAnalytics(core);
  const announced: EventHandler = async (event, sql) => {
    await analytics.onEvent(event, sql);
    await automations.onEvent(event, sql);
    await webhooks.onEvent(event, sql);
    // Ya repartido: la cola no necesita recordar títulos ni nombres.
    await sql("UPDATE core.events SET data = '{}' WHERE id = $1", [event.id]);
  };
  const handlers: Record<string, EventHandler> = {
    ...peopleHandlers(core),
    ...Object.fromEntries(EVENTS.map((type) => [type, announced])),
  };
  return {
    automations,
    webhooks,
    analytics,
    comments: createComments(core),
    directs: createDirects(core),
    support: createSupport(core),
    goals: createGoals(core),
    certificates: createCertificates(core),
    incidents: createIncidents(core),
    posture: createPosture(core),
    shield: createShield(core),
    knowledge: createKnowledge(core),
    research: createResearch(core),
    assets: createAssets(core),
    prompts: createPrompts(core),
    exportMine: createExport(core),
    handlers,
    async work(): Promise<void> {
      await automations.work();
      await webhooks.work();
    },
  };
}
export type Platform = ReturnType<typeof createPlatform>;
