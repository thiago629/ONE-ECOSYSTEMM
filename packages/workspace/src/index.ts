import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Core } from '@one/core';
import type { Migration } from '@one/database';
import { createAi, type Model } from './ai.ts';
import { createCalendar } from './calendar.ts';
import { createChat } from './chat.ts';
import { createCourses } from './courses.ts';
import { createDevelopers } from './developers.ts';
import { createLearning } from './learning.ts';
import { createNotes, createProjects, createTasks } from './productivity.ts';

export type { Model } from './ai.ts';
export { contrast, renderCard } from './design.ts';

export const workspaceMigrations: Migration[] = [
  '001_workspace',
  '002_projects_courses',
  '003_repeats_appeals',
  '004_reads',
].map((id) => ({
  id: `workspace/${id}`,
  sql: readFileSync(join(import.meta.dirname, `../migrations/${id}.sql`), 'utf8'),
}));

export async function installWorkspace(core: Core): Promise<void> {
  await core.billing.registerProduct({ id: 'workspace', name: 'ONE Workspace' });
  await core.billing.definePlan({
    id: 'one-equipo',
    productId: 'workspace',
    name: 'Equipo',
    features: { 'ai.requests': 200 },
  });
}

/** Sin `model`, la IA solo muestra las fuentes: nunca simula una respuesta. */
export function createWorkspace(core: Core, options: { model?: Model } = {}) {
  const tasks = createTasks(core);
  const notes = createNotes(core);
  return {
    tasks,
    notes,
    calendar: createCalendar(core),
    projects: createProjects(core),
    learning: createLearning(core),
    courses: createCourses(core),
    chat: createChat(core),
    ai: createAi(core, notes, tasks, options.model),
    developers: createDevelopers(core),
  };
}
export type Workspace = ReturnType<typeof createWorkspace>;
