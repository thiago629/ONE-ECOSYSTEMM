import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { isIP } from 'node:net';
import { type Actor, CoreError } from '@one/core';
import { type HealthCheck, type Logger, runHealthChecks } from '@one/observability';
import type { Listener } from './live.ts';

export interface Context {
  actor: Actor;
  params: Record<string, string>;
  query: URLSearchParams;
  body: Record<string, unknown>;
  raw: Buffer;
  header(name: string): string;
  ip: string;
  /** Con texto abre la sesión; con `null` la cierra. */
  session(token: string | null): void;
}
export interface FileReply {
  name: string;
  type: string;
  data: Uint8Array;
}
export interface Route {
  /** Por ejemplo `GET /v1/orgs/:org`. */
  path: string;
  /** Se puede usar sin cuenta. */
  open?: boolean;
  /** También admite una clave de API, solo para leer. */
  key?: boolean;
  /** Tamaño máximo cuando el cuerpo es un archivo y no JSON. */
  rawLimit?: number;
  file?: boolean;
  /** Deja la conexión abierta; `run` devuelve cómo apuntarse. */
  stream?: boolean;
  run(context: Context): Promise<unknown>;
}
export interface Page {
  type: string;
  data: Buffer;
  gzip?: Buffer;
}
export interface ApiOptions {
  logger: Logger;
  checks: Record<string, HealthCheck>;
  origin?: string;
  routes?: Route[];
  pages?: (path: string) => Page | undefined;
  /** Después de cada cambio que ha salido bien. */
  onChange?: (path: string, org: string | undefined) => void;
  /** Servidores intermedios propios delante de este. Cada uno añade una dirección al final. */
  trustedProxies?: number;
  /** Tope de peticiones por conexión. */
  requestsPerMinute?: number;
  clock?: () => number;
  authenticate?: (token: string) => Promise<Actor | null>;
  authenticateKey?: (secret: string) => Promise<{ actor: Actor; organizationId: string } | null>;
}

/** Se cuenta desde el final: lo que escriba quien llama queda antes y no se mira. */
function addressOf(req: IncomingMessage, proxies: number): string {
  const listed = String(req.headers['x-forwarded-for'] ?? '').split(',');
  const claimed = proxies > 0 ? (listed.at(-proxies)?.trim() ?? '') : '';
  return isIP(claimed) ? claimed : (req.socket.remoteAddress ?? '');
}

const COOKIE = 'one_session';
const JSON_LIMIT = 100_000;
const INLINE = ['image/png', 'image/jpeg', 'image/webp'];
const nobody: Actor = { userId: '', sessionId: '', email: '', name: '', isAdmin: false };
const pageHeaders = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
  'cache-control': 'no-cache',
};

interface Compiled extends Route {
  method: string;
  pattern: RegExp;
}
function compile(route: Route): Compiled {
  const [method = '', path = ''] = route.path.split(' ');
  return { ...route, method, pattern: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`) };
}

async function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  // Sin destruir la conexión: así el error llega a quien envió de más.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new CoreError('INVALID_INPUT', 'Lo que envías es demasiado grande.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function parseJson(raw: Buffer, type: string): Record<string, unknown> {
  if (raw.length === 0) return {};
  try {
    const value = type.startsWith('application/json') ? JSON.parse(raw.toString('utf8')) : null;
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw new CoreError('INVALID_INPUT', 'El contenido debe ser un objeto JSON.');
}

/** Cuenta en memoria, por minuto: frena un aluvión antes de tocar la base de datos. */
function createGate(max: number, clock: () => number) {
  let started = clock();
  let hits = new Map<string, number>();
  return (ip: string): boolean => {
    if (clock() - started >= 60_000) {
      started = clock();
      hits = new Map();
    }
    const count = (hits.get(ip) ?? 0) + 1;
    hits.set(ip, count);
    return count <= max;
  };
}

export function createApiServer(options: ApiOptions): Server {
  const { logger, checks, origin = '' } = options;
  const routes = [
    { path: 'GET /health/live', open: true, run: async () => ({ status: 'ok' }) },
    ...(options.routes ?? []),
  ].map(compile);

  async function actorFor(
    req: IncomingMessage,
    route: Compiled,
    params: Record<string, string>,
  ): Promise<Actor> {
    const secret = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (secret) {
      const access = route.key ? await options.authenticateKey?.(secret) : null;
      if (access && access.organizationId === params.org) return access.actor;
    } else {
      const token = new RegExp(`(?:^|; )${COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? '')?.[1];
      const actor = token && (await options.authenticate?.(token));
      if (actor) return actor;
    }
    throw new CoreError('UNAUTHENTICATED', 'Inicia sesión para continuar.');
  }

  const allowed = createGate(options.requestsPerMinute ?? 1200, options.clock ?? Date.now);
  // Quien abre conexiones y no termina de enviar no las retiene.
  const limits = { headersTimeout: 15_000, requestTimeout: 120_000 };
  return createServer(limits, async (req, res) => {
    const requestId = randomUUID();
    const started = performance.now();
    const url = URL.parse(req.url ?? '/', 'http://interno') ?? new URL('http://interno/no-valida');
    const method = req.method === 'HEAD' ? 'GET' : (req.method ?? 'GET');
    let known = '[desconocida]';
    res.setHeader('x-request-id', requestId);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('cross-origin-resource-policy', 'same-origin');
    res.setHeader('cross-origin-opener-policy', 'same-origin');
    if (origin.startsWith('https:')) res.setHeader('strict-transport-security', 'max-age=31536000');

    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    const fail = (status: number, code: string, message: string) =>
      json(status, { error: { code, message, requestId } });

    try {
      if (!allowed(addressOf(req, options.trustedProxies ?? 0))) {
        res.setHeader('retry-after', '60');
        return fail(429, 'RATE_LIMITED', 'Demasiadas peticiones. Espera un minuto.');
      }
      if (url.pathname === '/health/ready' && method === 'GET') {
        known = url.pathname;
        const report = await runHealthChecks(checks);
        return json(report.status === 'ok' ? 200 : 503, report);
      }
      const matching = routes.filter((route) => route.pattern.test(url.pathname));
      const route = matching.find((candidate) => candidate.method === method);
      if (!route) {
        const page = options.pages?.(url.pathname);
        if (page && method === 'GET') {
          known = '[página]';
          const packed = /\bgzip\b/.test(String(req.headers['accept-encoding'])) && page.gzip;
          res.writeHead(200, {
            ...pageHeaders,
            'content-type': page.type,
            vary: 'accept-encoding',
            ...(packed ? { 'content-encoding': 'gzip' } : {}),
          });
          return res.end(packed || page.data);
        }
        if (matching.length === 0 && url.pathname !== '/health/ready' && !page)
          return fail(404, 'NOT_FOUND', 'Esta ruta no existe.');
        const methods =
          matching.length > 0
            ? matching.map((r) => r.method.replace('GET', 'GET, HEAD'))
            : ['GET, HEAD'];
        res.setHeader('allow', methods.join(', '));
        return fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
      }
      known = route.path.split(' ')[1] ?? '';
      // Los navegadores siempre envían Origin al escribir: así otra web no puede actuar en tu nombre.
      if (method !== 'GET' && req.headers.origin !== origin)
        return fail(403, 'BAD_ORIGIN', 'Petición de otro sitio web.');

      const params: Record<string, string> = {};
      for (const [name, value] of Object.entries(route.pattern.exec(url.pathname)?.groups ?? {})) {
        try {
          params[name] = decodeURIComponent(value);
        } catch {
          return fail(404, 'NOT_FOUND', 'Esta ruta no existe.');
        }
      }
      const actor = route.open ? nobody : await actorFor(req, route, params);
      const raw =
        method === 'GET' ? Buffer.alloc(0) : await readBody(req, route.rawLimit ?? JSON_LIMIT);
      const result = await route.run({
        actor,
        params,
        raw,
        query: url.searchParams,
        body: route.rawLimit ? {} : parseJson(raw, req.headers['content-type'] ?? ''),
        header: (name) => String(req.headers[name] ?? ''),
        ip: addressOf(req, options.trustedProxies ?? 0),
        session: (token) => {
          const life = token ? 60 * 60 * 24 * 30 : 0;
          const secure = origin.startsWith('https:') ? '; Secure' : '';
          res.setHeader(
            'set-cookie',
            `${COOKIE}=${token ?? ''}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${life}${secure}`,
          );
        },
      });
      if (route.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (req.method === 'HEAD') return res.end();
        res.write(': abierto\n\n');
        let leave = () => {};
        let open = true;
        const end = () => {
          if (!open) return;
          open = false;
          leave();
          res.end();
        };
        res.once('close', end);
        res.once('error', end);
        if (res.destroyed) return;
        leave = (result as (listener: Listener) => () => void)({
          send(topic) {
            if (!open || res.write(`event: ${topic}\ndata: {}\n\n`)) return;
            // No lee lo que se le envía: se corta en vez de acumularlo en memoria.
            end();
            res.destroy();
          },
          close: end,
        });
        return;
      }
      if (method !== 'GET') options.onChange?.(known, params.org);
      if (route.file) {
        const file = result as FileReply;
        const inline = INLINE.includes(file.type) ? 'inline' : 'attachment';
        res.writeHead(200, {
          'content-type': file.type === 'text/plain' ? 'text/plain; charset=utf-8' : file.type,
          'content-disposition': `${inline}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
          'content-security-policy': "default-src 'none'; frame-ancestors 'none'; sandbox",
        });
        return res.end(file.data);
      }
      if (result === undefined) return res.writeHead(204).end();
      return json(200, result);
    } catch (error) {
      if (!req.complete) {
        res.setHeader('connection', 'close');
        req.resume();
      }
      if (error instanceof CoreError) return fail(error.status, error.code, error.message);
      // Solo el tipo: el mensaje de la base de datos podría incluir datos personales.
      const { name, code } = error as { name?: string; code?: string };
      logger.error('fallo inesperado', { requestId, path: known, name, code });
      return fail(500, 'INTERNAL', 'Algo ha fallado. Inténtalo de nuevo.');
    } finally {
      logger.info('petición', {
        requestId,
        method: req.method,
        path: known,
        status: res.statusCode,
        ms: Math.round(performance.now() - started),
      });
    }
  });
}
