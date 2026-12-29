import type { Agents } from '@one/agents';
import type { Business } from '@one/business';
import { type Cloud, imagesToPdf, MAX_FILE } from '@one/cloud';
import { type Core, CoreError } from '@one/core';
import type { Intelligence } from '@one/intelligence';
import type { Platform } from '@one/platform';
import type { Vertebra } from '@one/vertebra';
import { renderCard, type Workspace } from '@one/workspace';
import type { Context, Route } from './server.ts';
import { optional } from './skills.ts';

export interface Services {
  core: Core;
  vertebra: Vertebra;
  workspace: Workspace;
  cloud: Cloud;
  business: Business;
  ai: Intelligence;
  agents: Agents;
  platform: Platform;
  backupTime?: (() => Promise<number>) | undefined;
  /** Dibuja un código QR. */
  drawCode: (text: string) => string;
}
type Run = (context: Context, org: string) => Promise<unknown>;

/** Páginas escaneadas: cada una precedida de su tamaño en 4 bytes. */
function splitPages(raw: Buffer): Buffer[] {
  const pages: Buffer[] = [];
  for (let at = 0; at + 4 <= raw.length; ) {
    const size = raw.readUInt32BE(at);
    if (at + 4 + size > raw.length)
      throw new CoreError('INVALID_INPUT', 'El envío está incompleto.');
    pages.push(raw.subarray(at + 4, at + 4 + size));
    at += 4 + size;
  }
  return pages;
}
const integer = (value: string | null): number => {
  const number = Number(value ?? 0);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
};
const fileName = (c: Context): string => {
  try {
    return decodeURIComponent(c.header('x-file-name'));
  } catch {
    throw new CoreError('INVALID_INPUT', 'Ese nombre no es válido.');
  }
};

export function createRoutes(services: Services): Route[] {
  const { core, vertebra: v, workspace: w, cloud, business, ai, agents, platform: p } = services;
  const factor = core.accounts.secondFactor;
  const { finance, contacts, deals } = business;
  const { accounts, orgs, billing, notifications, audit, files, privacy, admin } = core;
  const mine = (
    path: string,
    run: (c: Context) => Promise<unknown>,
    extra: Partial<Route> = {},
  ): Route => ({ path, run, ...extra });
  /** Ruta dentro de una organización. */
  const inOrg = (path: string, run: Run, extra: Partial<Route> = {}): Route => ({
    path: path.replace(' ', ' /v1/orgs/:org'),
    run: (c) => run(c, c.params.org ?? ''),
    ...extra,
  });
  /** Ruta abierta: además del límite por cuenta, uno por conexión. */
  const open = (
    path: string,
    run: (c: Context) => Promise<unknown>,
    extra: Partial<Route> = {},
  ): Route => ({
    path,
    open: true,
    run: async (c) => {
      await accounts.limit(`ip:${c.ip}`, 300, 15);
      return run(c);
    },
    ...extra,
  });
  const id = (c: Context) => c.params.id ?? '';

  return [
    open('POST /v1/auth/register', (c) => accounts.register(c.body as never)),
    open('POST /v1/auth/verify', (c) => accounts.verifyEmail(c.body.token, c.body.password)),
    open('POST /v1/auth/login', async (c) => {
      const { token, deletionCanceled } = await accounts.login({
        ...(c.body as { email: unknown; password: unknown }),
        userAgent: c.header('user-agent'),
      });
      c.session(token);
      return { deletionCanceled };
    }),
    open('POST /v1/auth/recovery', (c) => accounts.requestRecovery(c.body.email)),
    open('POST /v1/auth/recover', (c) => accounts.recover(c.body.token, c.body.password)),
    mine('POST /v1/auth/logout', async (c) => {
      await accounts.logout(c.actor);
      c.session(null);
    }),

    mine('GET /v1/me', async ({ actor }) => ({
      name: actor.name,
      email: actor.email,
      isAdmin: actor.isAdmin,
      organizations: await orgs.list(actor),
      modules: await core.preferences.modules(actor),
      unread: (await notifications.list(actor)).filter((n) => !n.readAt).length,
    })),
    mine('PUT /v1/me/modules', (c) => core.preferences.setModules(c.actor, c.body.modules)),
    mine('PATCH /v1/me', (c) => accounts.rename(c.actor, c.body.name)),
    mine('POST /v1/me/password', (c) =>
      accounts.changePassword(c.actor, c.body.current, c.body.next),
    ),
    mine('GET /v1/me/sessions', (c) => accounts.listSessions(c.actor)),
    mine('DELETE /v1/me/sessions/:id', (c) => accounts.revokeSession(c.actor, id(c))),
    mine('GET /v1/me/export', async (c) => ({
      ...(await privacy.exportData(c.actor)),
      assistant: await ai.exportMine(c.actor),
      platform: await p.exportMine(c.actor),
    })),
    mine('POST /v1/me/deletion', async (c) => {
      await privacy.requestDeletion(c.actor, c.body.password);
      c.session(null);
    }),
    mine('GET /v1/me/notifications', (c) => notifications.list(c.actor)),
    mine('POST /v1/me/notifications/:id/read', (c) => notifications.markRead(c.actor, id(c))),
    mine('POST /v1/invitations/accept', (c) => orgs.accept(c.actor, c.body.token)),
    mine('GET /v1/products', () => billing.products()),

    mine('POST /v1/orgs', (c) => orgs.create(c.actor, { name: c.body.name })),
    inOrg('GET ', (c, org) => orgs.get(c.actor, org)),
    inOrg('PATCH ', (c, org) => orgs.rename(c.actor, org, c.body.name)),
    inOrg('GET /members', (c, org) => orgs.members(c.actor, org)),
    inOrg('PATCH /members/:id', (c, org) => orgs.changeRole(c.actor, org, id(c), c.body.role)),
    inOrg('DELETE /members/:id', (c, org) => orgs.removeMember(c.actor, org, id(c))),
    inOrg('POST /invitations', (c, org) =>
      orgs.invite(c.actor, org, { email: c.body.email, role: c.body.role }),
    ),
    inOrg('DELETE /invitations/:id', (c, org) => orgs.cancelInvitation(c.actor, org, id(c))),
    inOrg('POST /transfer', (c, org) => orgs.transfer(c.actor, org, String(c.body.userId))),
    inOrg('GET /billing', (c, org) => billing.overview(c.actor, org)),
    inOrg('GET /audit', (c, org) => audit.list(c.actor, org)),
    inOrg(
      'POST /photos',
      (c, org) => files.upload(c.actor, org, { name: fileName(c), data: c.raw }),
      { rawLimit: 5_100_000 },
    ),

    // Vértebra
    open('GET /v1/public/robots/:id', (c) => v.publicPage(id(c))),
    mine('GET /v1/robots', (c) => v.myRobots(c.actor)),
    mine('POST /v1/robots', (c) => v.addRobot(c.actor, c.body as never)),
    mine('POST /v1/robots/receive', (c) => v.receive(c.actor, c.body.code)),
    mine('GET /v1/robots/:id', (c) => v.myRobot(c.actor, id(c))),
    mine('POST /v1/robots/:id/codes', (c) =>
      v.createCode(c.actor, id(c), c.body.purpose === 'transfer' ? 'transfer' : 'share'),
    ),
    mine('DELETE /v1/robots/:id/shops/:shop', (c) =>
      v.removeShop(c.actor, id(c), c.params.shop ?? ''),
    ),
    mine('GET /v1/repairs/:id/photo', (c) => v.photo(c.actor, undefined, id(c)), { file: true }),
    inOrg('GET /robots', (c, org) => v.shopRobots(c.actor, org, c.query.get('q') ?? ''), {
      key: true,
    }),
    inOrg('POST /robots', (c, org) => v.registerInShop(c.actor, org, c.body as never)),
    inOrg('POST /robots/connect', (c, org) => v.connectShop(c.actor, org, c.body.code)),
    inOrg('GET /robots/:id', (c, org) => v.shopRobot(c.actor, org, id(c)), { key: true }),
    inOrg('POST /robots/:id/repairs', (c, org) =>
      v.addRepair(c.actor, org, id(c), c.body as never),
    ),
    inOrg('GET /repairs/:id/photo', (c, org) => v.photo(c.actor, org, id(c)), { file: true }),

    // Productividad, educación, comunicación, IA, diseño y desarrolladores
    inOrg('GET /tasks', (c, org) => w.tasks.list(c.actor, org), { key: true }),
    inOrg('POST /tasks', (c, org) => w.tasks.create(c.actor, org, c.body as never)),
    inOrg('PATCH /tasks/:id', (c, org) => w.tasks.setStatus(c.actor, org, id(c), c.body.status)),
    inOrg('GET /notes', (c, org) => w.notes.search(c.actor, org, c.query.get('q') ?? ''), {
      key: true,
    }),
    inOrg('POST /notes', (c, org) => w.notes.create(c.actor, org, c.body as never)),
    inOrg('GET /notes/:id', (c, org) => w.notes.get(c.actor, org, id(c)), { key: true }),
    inOrg('PUT /notes/:id', (c, org) => w.notes.update(c.actor, org, id(c), c.body as never)),
    inOrg('GET /appointments', (c, org) =>
      w.calendar.list(c.actor, org, c.query.get('from'), c.query.get('to')),
    ),
    inOrg('DELETE /appointments/:id', (c, org) => w.calendar.remove(c.actor, org, id(c))),
    inOrg('GET /agenda.ics', (c, org) => w.calendar.ics(c.actor, org), { file: true }),
    inOrg('POST /appointments', (c, org) => w.calendar.create(c.actor, org, c.body as never)),
    inOrg('GET /cards', async (c, org) => ({
      due: await w.learning.due(c.actor, org),
      progress: await w.learning.progress(c.actor, org),
    })),
    inOrg('POST /cards', (c, org) => w.learning.createCard(c.actor, org, c.body as never)),
    inOrg('POST /cards/:id/answer', (c, org) =>
      w.learning.answer(c.actor, org, id(c), c.body.correct === true),
    ),
    inOrg('GET /channels', (c, org) => w.chat.channels(c.actor, org)),
    inOrg('POST /channels', (c, org) => w.chat.createChannel(c.actor, org, c.body.name)),
    inOrg('GET /channels/:id/messages', (c, org) =>
      w.chat.read(c.actor, org, id(c), integer(c.query.get('since'))),
    ),
    inOrg('POST /channels/:id/messages', (c, org) => w.chat.send(c.actor, org, id(c), c.body.body)),
    inOrg('POST /messages/:id/report', (c, org) =>
      w.chat.report(c.actor, org, id(c), c.body.reason),
    ),
    inOrg('PUT /channels/:id/rules', (c, org) =>
      w.chat.setRules(c.actor, org, id(c), c.body.rules),
    ),
    inOrg('POST /channels/:id/seen', (c, org) => w.chat.seen(c.actor, org, id(c), c.body.seq)),
    inOrg('GET /channels/:id/seen', (c, org) => w.chat.readers(c.actor, org, id(c))),
    inOrg('GET /channels/:id/summary', (c, org) => w.chat.summary(c.actor, org, id(c))),
    inOrg('GET /removed', (c, org) => w.chat.removedMine(c.actor, org)),
    inOrg('POST /messages/:id/appeal', (c, org) =>
      w.chat.appeal(c.actor, org, id(c), c.body.reason),
    ),
    inOrg('GET /appeals', (c, org) => w.chat.appeals(c.actor, org)),
    inOrg('POST /appeals/:id', (c, org) => w.chat.resolve(c.actor, org, id(c), c.body.decision)),
    inOrg('GET /reports', (c, org) => w.chat.reports(c.actor, org)),
    inOrg('POST /reports/:id', (c, org) => w.chat.decide(c.actor, org, id(c), c.body.decision)),
    inOrg('POST /ai/ask', async (c, org) => ({
      enabled: w.ai.enabled,
      ...(await w.ai.ask(c.actor, org, c.body.question)),
    })),
    inOrg('POST /ai/proposals', (c, org) => w.ai.propose(c.actor, org, c.body.request)),
    inOrg('GET /ai/proposals', (c, org) => w.ai.proposals(c.actor, org)),
    inOrg('POST /ai/proposals/:id', (c, org) =>
      w.ai.decide(c.actor, org, id(c), c.body.approve === true),
    ),
    mine('POST /v1/design/card', async (c) => ({ svg: renderCard(c.body as never) })),
    inOrg('GET /keys', (c, org) => w.developers.listKeys(c.actor, org)),
    inOrg('POST /keys', (c, org) => w.developers.createKey(c.actor, org, c.body.name)),
    inOrg('DELETE /keys/:id', (c, org) => w.developers.revokeKey(c.actor, org, id(c))),

    // Proyectos, cursos, clientes, ventas y finanzas
    inOrg('GET /projects', (c, org) => w.projects.list(c.actor, org), { key: true }),
    inOrg('POST /projects', (c, org) => w.projects.create(c.actor, org, c.body as never)),
    inOrg('PATCH /projects/:id', (c, org) =>
      w.projects.close(c.actor, org, id(c), c.body.closed === true),
    ),
    inOrg('GET /courses', (c, org) => w.courses.list(c.actor, org)),
    inOrg('POST /courses', (c, org) => w.courses.create(c.actor, org, c.body as never)),
    inOrg('GET /courses/:id', (c, org) => w.courses.get(c.actor, org, id(c))),
    inOrg('POST /courses/:id/lessons', (c, org) =>
      w.courses.addLesson(c.actor, org, id(c), c.body as never),
    ),
    inOrg('POST /lessons/:id/hint', (c, org) => w.courses.hint(c.actor, org, id(c))),
    inOrg('POST /lessons/:id/answer', (c, org) =>
      w.courses.answer(c.actor, org, id(c), c.body.option),
    ),
    inOrg('GET /contacts', (c, org) => contacts.list(c.actor, org, c.query.get('q') ?? ''), {
      key: true,
    }),
    inOrg('POST /contacts', (c, org) => contacts.create(c.actor, org, c.body as never)),
    inOrg('DELETE /contacts/:id', (c, org) => contacts.remove(c.actor, org, id(c))),
    inOrg('GET /deals', (c, org) => deals.list(c.actor, org), { key: true }),
    inOrg('POST /deals', (c, org) => deals.create(c.actor, org, c.body as never)),
    inOrg('PATCH /deals/:id', (c, org) => deals.move(c.actor, org, id(c), c.body.stage)),
    inOrg('GET /finance', (c, org) => finance.summary(c.actor, org, c.query.get('month'))),
    inOrg('POST /finance', (c, org) => finance.add(c.actor, org, c.body as never)),
    inOrg('PUT /finance/limits', (c, org) => finance.setLimit(c.actor, org, c.body as never)),
    inOrg('DELETE /finance/:id', (c, org) => finance.remove(c.actor, org, id(c))),

    // Asistente: motor propio, con memoria y acciones que esperan un sí
    inOrg('GET /assistant', (c, org) => ai.history(c.actor, org)),
    inOrg('POST /assistant', async (c, org) => {
      await accounts.limit(`ai:${c.actor.userId}`, 40, 1);
      return ai.chat(c.actor, org, c.body.message, c.body.offset);
    }),
    inOrg('DELETE /assistant', (c, org) => ai.clear(c.actor, org)),
    inOrg('POST /assistant/actions/:id', (c, org) =>
      ai.decide(c.actor, org, id(c), c.body.approve === true, Number(c.body.offset) || 0),
    ),
    inOrg('GET /memories', (c, org) => ai.memories(c.actor, org)),
    inOrg('DELETE /memories/:id', (c, org) => ai.forget(c.actor, org, id(c))),

    /** Búsqueda en todo lo que esa persona puede ver. */
    inOrg('GET /search', async (c, org) => {
      await core.access.run(c.actor, org, 'workspace.read', async () => {});
      const q = (c.query.get('q') ?? '').trim().slice(0, 100);
      if (q.length < 2) return [];
      const has = (value: string) => value.toLowerCase().includes(q.toLowerCase());
      const hit = (kind: string, title: string, href: string) => ({ kind, title, href });
      const found = [
        (await optional(v.shopRobots(c.actor, org, q), [])).map((r) =>
          hit('Robot', `${r.brand} ${r.model}`, `taller/${r.id}`),
        ),
        (await w.notes.search(c.actor, org, q, 6)).map((n) =>
          hit('Nota', n.title, `notas/${n.id}`),
        ),
        (await w.tasks.list(c.actor, org))
          .filter((t) => has(t.title))
          .map((t) => hit('Tarea', t.title, 'tareas')),
        (await w.projects.list(c.actor, org))
          .filter((p) => has(p.name))
          .map((p) => hit('Proyecto', p.name, 'proyectos')),
        (await optional(contacts.list(c.actor, org, q), [])).map((x) =>
          hit('Contacto', x.name, 'clientes'),
        ),
        (await optional(cloud.files.search(c.actor, org, q), [])).map((f) =>
          hit('Archivo', f.name, 'archivos'),
        ),
      ];
      return found.flatMap((group) => group.slice(0, 6));
    }),

    // ONE CLOUD
    open('GET /v1/public/shares/:id', (c) => cloud.files.openShare(id(c)), { file: true }),
    inOrg('GET /files', (c, org) => {
      const search = c.query.get('q');
      if (search) return cloud.files.search(c.actor, org, search);
      return cloud.files.list(c.actor, org, {
        parentId: c.query.get('folder'),
        vault: c.query.get('vault') === '1',
      });
    }),
    inOrg(
      'POST /files',
      (c, org) =>
        cloud.files.upload(c.actor, org, {
          name: fileName(c),
          data: c.raw,
          parentId: c.query.get('folder'),
          vault: c.query.get('vault') === '1',
        }),
      { rawLimit: MAX_FILE + 1 },
    ),
    inOrg(
      'POST /scans',
      (c, org) =>
        cloud.files.upload(c.actor, org, {
          name: fileName(c),
          data: imagesToPdf(splitPages(c.raw)),
          parentId: c.query.get('folder'),
          vault: c.query.get('vault') === '1',
        }),
      { rawLimit: MAX_FILE },
    ),
    inOrg('POST /folders', (c, org) => cloud.files.createFolder(c.actor, org, c.body as never)),
    inOrg(
      'GET /files/:id/content',
      (c, org) =>
        cloud.files.download(c.actor, org, id(c), integer(c.query.get('version')) || undefined),
      { file: true },
    ),
    inOrg(
      'PUT /files/:id/content',
      (c, org) =>
        cloud.files.saveVersion(c.actor, org, id(c), {
          data: c.raw,
          baseVersion: integer(c.header('x-base-version')),
        }),
      { rawLimit: MAX_FILE + 1 },
    ),
    inOrg('GET /files/:id/versions', (c, org) => cloud.files.versions(c.actor, org, id(c))),
    inOrg('PATCH /files/:id', (c, org) => cloud.files.move(c.actor, org, id(c), c.body)),
    inOrg('DELETE /files/:id', (c, org) => cloud.files.trash(c.actor, org, id(c))),
    inOrg('POST /files/:id/share', (c, org) =>
      cloud.files.share(c.actor, org, id(c), c.body.hours),
    ),
    inOrg('GET /trash', (c, org) => cloud.files.listTrash(c.actor, org)),
    inOrg('POST /trash/:id/restore', (c, org) => cloud.files.restore(c.actor, org, id(c))),
    inOrg('GET /changes', (c, org) =>
      cloud.files.changes(c.actor, org, integer(c.query.get('since'))),
    ),
    inOrg('GET /storage', (c, org) => cloud.files.usage(c.actor, org)),
    inOrg('GET /shares', (c, org) => cloud.files.shares(c.actor, org)),
    inOrg('DELETE /shares/:id', (c, org) => cloud.files.revokeShare(c.actor, org, id(c))),
    inOrg('GET /records', (c, org) => cloud.records.list(c.actor, org, c.query.get('q') ?? '')),
    inOrg('POST /records', (c, org) => cloud.records.create(c.actor, org, c.body as never)),
    inOrg('POST /records/:id/status', (c, org) =>
      cloud.records.setStatus(c.actor, org, id(c), c.body.status),
    ),

    // Agentes
    inOrg('GET /agents', (c, org) => agents.office(c.actor, org)),
    inOrg('PUT /agents', async (c, org) => {
      await agents.configure(c.actor, org, c.body);
      return agents.office(c.actor, org);
    }),
    inOrg('GET /agents/tasks', (c, org) =>
      agents.tasks(c.actor, org, { agent: c.query.get('agent'), status: c.query.get('status') }),
    ),
    inOrg('POST /agents/tasks', async (c, org) => {
      await accounts.limit(`agents:${c.actor.userId}`, 60, 60);
      return agents.assign(c.actor, org, c.body as never);
    }),
    inOrg('DELETE /agents/tasks/:id', (c, org) => agents.cancel(c.actor, org, id(c))),
    inOrg('POST /agents/tasks/:id/decision', (c, org) =>
      agents.decide(c.actor, org, id(c), c.body.approve === true),
    ),
    inOrg('POST /agents/tasks/:id/retry', (c, org) => agents.retry(c.actor, org, id(c))),
    inOrg('GET /agents/findings', (c, org) => agents.findings(c.actor, org)),
    inOrg('DELETE /agents/findings/:id', (c, org) => agents.dismiss(c.actor, org, id(c))),
    inOrg('GET /agents/activity', (c, org) => agents.activity(c.actor, org, c.query.get('agent'))),
    inOrg('GET /agents/sources', (c, org) => agents.sources(c.actor, org)),
    inOrg('GET /agents/feeds', (c, org) => agents.feeds(c.actor, org)),
    inOrg('POST /agents/feeds', (c, org) => agents.addFeed(c.actor, org, c.body as never)),
    inOrg('DELETE /agents/feeds/:id', (c, org) => agents.removeFeed(c.actor, org, id(c))),
    inOrg('GET /agents/:id', (c, org) => agents.profile(c.actor, org, id(c))),
    inOrg('PUT /agents/:id/state', (c, org) => agents.setState(c.actor, org, id(c), c.body.state)),
    inOrg('POST /agents/:id/run', (c, org) => agents.runNow(c.actor, org, id(c))),
    inOrg('POST /agents/:id/review', (c, org) => agents.review(c.actor, org, id(c))),

    // Segundo factor
    mine('GET /v1/me/second-factor', (c) => factor.status(c.actor)),
    mine('POST /v1/me/second-factor', async (c) => {
      const { secret, uri } = await factor.start(c.actor, c.body.password);
      return { secret, svg: services.drawCode(uri) };
    }),
    mine('POST /v1/me/second-factor/confirm', (c) => factor.confirm(c.actor, c.body.code)),
    mine('POST /v1/me/second-factor/disable', (c) => factor.disable(c.actor, c.body.password)),

    // Automatizaciones, webhooks y analítica
    inOrg('GET /automations', (c, org) => p.automations.list(c.actor, org)),
    inOrg('POST /automations', (c, org) => p.automations.create(c.actor, org, c.body)),
    inOrg('GET /automations/runs', (c, org) => p.automations.runs(c.actor, org)),
    inOrg('POST /automations/runs/:id/decision', (c, org) =>
      p.automations.decide(c.actor, org, id(c), c.body.approve),
    ),
    inOrg('PATCH /automations/:id', (c, org) =>
      p.automations.setEnabled(c.actor, org, id(c), c.body.enabled),
    ),
    inOrg('DELETE /automations/:id', (c, org) => p.automations.remove(c.actor, org, id(c))),
    inOrg('GET /webhooks', (c, org) => p.webhooks.list(c.actor, org)),
    inOrg('POST /webhooks', (c, org) => p.webhooks.create(c.actor, org, c.body)),
    inOrg('DELETE /webhooks/:id', (c, org) => p.webhooks.remove(c.actor, org, id(c))),
    inOrg('POST /webhooks/:id/ping', (c, org) => p.webhooks.ping(c.actor, org, id(c))),
    inOrg('GET /webhooks/:id/deliveries', (c, org) => p.webhooks.deliveries(c.actor, org, id(c))),
    inOrg('POST /webhooks/deliveries/:id/retry', (c, org) => p.webhooks.retry(c.actor, org, id(c))),
    inOrg('GET /analytics', (c, org) => p.analytics.list(c.actor, org)),

    // Comentarios, mensajes privados, metas y soporte
    inOrg('POST /comments', (c, org) => p.comments.add(c.actor, org, c.body)),
    inOrg('GET /comments/:kind/:id', (c, org) =>
      p.comments.list(c.actor, org, c.params.kind, id(c)),
    ),
    inOrg('DELETE /comments/:id', (c, org) => p.comments.remove(c.actor, org, id(c))),
    inOrg('GET /directs', (c, org) => p.directs.people(c.actor, org)),
    inOrg('GET /directs/:id', (c, org) => p.directs.read(c.actor, org, id(c))),
    inOrg('POST /directs/:id', (c, org) => p.directs.send(c.actor, org, id(c), c.body.body)),
    inOrg('GET /goals', (c, org) => p.goals.list(c.actor, org)),
    inOrg('POST /goals', (c, org) => p.goals.create(c.actor, org, c.body)),
    inOrg('POST /goals/:id/mark', (c, org) => p.goals.mark(c.actor, org, id(c))),
    inOrg('PATCH /goals/:id', (c, org) => p.goals.progress(c.actor, org, id(c), c.body.progress)),
    inOrg('DELETE /goals/:id', (c, org) => p.goals.remove(c.actor, org, id(c))),
    inOrg('GET /support', (c, org) => p.support.list(c.actor, org)),
    inOrg('POST /support', (c, org) => p.support.open(c.actor, org, c.body)),
    inOrg('GET /support/:id', (c, org) => p.support.get(c.actor, org, id(c))),
    inOrg('POST /support/:id/messages', (c, org) =>
      p.support.reply(c.actor, org, id(c), c.body.body),
    ),
    inOrg('POST /support/:id/close', (c, org) => p.support.close(c.actor, org, id(c))),

    // Conocimiento, recursos, instrucciones, certificados e incidencias
    inOrg('GET /topics', (c, org) => p.knowledge.list(c.actor, org)),
    inOrg('POST /topics', (c, org) => p.knowledge.addTopic(c.actor, org, c.body)),
    inOrg('GET /topics/path', (c, org) =>
      p.knowledge.path(c.actor, org, c.query.get('from') ?? '', c.query.get('to') ?? ''),
    ),
    inOrg('POST /topics/links', (c, org) => p.knowledge.connect(c.actor, org, c.body)),
    inOrg('DELETE /topics/links/:id', (c, org) => p.knowledge.removeLink(c.actor, org, id(c))),
    inOrg('DELETE /topics/:id', (c, org) => p.knowledge.removeTopic(c.actor, org, id(c))),
    inOrg('GET /sources', (c, org) => p.research.list(c.actor, org)),
    inOrg('POST /sources', (c, org) => p.research.add(c.actor, org, c.body)),
    inOrg('DELETE /sources/:id', (c, org) => p.research.remove(c.actor, org, id(c))),
    inOrg('GET /assets', (c, org) => p.assets.list(c.actor, org)),
    inOrg('POST /assets', (c, org) => p.assets.create(c.actor, org, c.body)),
    inOrg('GET /assets/:id', (c, org) => p.assets.get(c.actor, org, id(c))),
    inOrg('PUT /assets/:id', (c, org) => p.assets.save(c.actor, org, id(c), c.body)),
    inOrg('DELETE /assets/:id', (c, org) => p.assets.remove(c.actor, org, id(c))),
    inOrg('GET /brand', (c, org) => p.assets.brand(c.actor, org)),
    inOrg('PUT /brand', (c, org) => p.assets.setBrand(c.actor, org, c.body)),
    inOrg('GET /prompts', (c, org) => p.prompts.list(c.actor, org)),
    inOrg('POST /prompts', (c, org) => p.prompts.save(c.actor, org, c.body)),
    inOrg('POST /prompts/:id/fill', async (c, org) => ({
      text: await p.prompts.fill(c.actor, org, id(c), c.body),
    })),
    inOrg('POST /prompts/:id/use', (c, org) => p.prompts.use(c.actor, org, id(c), c.body.version)),
    inOrg('DELETE /prompts/:id', (c, org) => p.prompts.remove(c.actor, org, id(c))),
    inOrg('GET /certificates', (c, org) => p.certificates.list(c.actor, org)),
    inOrg('POST /certificates', (c, org) => p.certificates.issue(c.actor, org, c.body.course)),
    inOrg('POST /certificates/:id/revoke', (c, org) => p.certificates.revoke(c.actor, org, id(c))),
    open('GET /v1/public/certificates/:id', (c) => p.certificates.check(id(c))),
    inOrg('GET /shield/assets', (c, org) => p.shield.assets(c.actor, org)),
    inOrg('POST /shield/assets', (c, org) => p.shield.addAsset(c.actor, org, c.body)),
    inOrg('POST /shield/assets/:id/review', (c, org) =>
      p.shield.review(c.actor, org, id(c), c.body.evidence),
    ),
    inOrg('GET /shield/findings', (c, org) => p.shield.findings(c.actor, org)),
    inOrg('POST /shield/findings', (c, org) => p.shield.addFinding(c.actor, org, c.body)),
    inOrg('POST /shield/findings/:id/resolve', (c, org) =>
      p.shield.resolve(c.actor, org, id(c), c.body),
    ),
    inOrg('GET /posture', async (c, org) =>
      p.posture.list(c.actor, org, (await services.backupTime?.()) ?? 0),
    ),
    inOrg('GET /incidents', (c, org) => p.incidents.list(c.actor, org)),
    inOrg('POST /incidents', (c, org) => p.incidents.open(c.actor, org, c.body)),
    inOrg('POST /incidents/:id/notes', (c, org) =>
      p.incidents.note(c.actor, org, id(c), c.body.body),
    ),
    inOrg('POST /incidents/:id/close', (c, org) =>
      p.incidents.close(c.actor, org, id(c), c.body.lesson),
    ),

    // Administración interna
    mine('GET /v1/admin/support', (c) => p.support.inbox(c.actor)),
    mine('GET /v1/admin/support/:id', (c) => p.support.inspect(c.actor, id(c))),
    mine('POST /v1/admin/support/:id', (c) => p.support.answer(c.actor, id(c), c.body.body)),
    mine('GET /v1/admin', (c) => admin.overview(c.actor)),
    mine('POST /v1/admin/orgs/:id/plan', (c) =>
      billing.subscribe(c.actor, id(c), String(c.body.plan), Number(c.body.days)),
    ),
    mine('POST /v1/admin/orgs/:id/suspend', (c) => admin.suspendOrg(c.actor, id(c))),
    mine('POST /v1/admin/orgs/:id/reactivate', (c) => admin.reactivateOrg(c.actor, id(c))),
  ];
}
