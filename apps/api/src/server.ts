import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { type HealthCheck, type Logger, runHealthChecks } from '@one/observability';

export interface ApiOptions {
  logger: Logger;
  checks: Record<string, HealthCheck>;
}

type Result = { status: number; body: unknown };

export function createApiServer({ logger, checks }: ApiOptions): Server {
  const routes = new Map<string, () => Promise<Result>>([
    ['/health/live', async () => ({ status: 200, body: { status: 'ok' } })],
    [
      '/health/ready',
      async () => {
        const report = await runHealthChecks(checks);
        return { status: report.status === 'ok' ? 200 : 503, body: report };
      },
    ],
  ]);

  return createServer(async (req, res) => {
    const requestId = randomUUID();
    const started = performance.now();
    const path = (req.url ?? '/').split('?', 1)[0] ?? '/';
    const fail = (status: number, code: string, message: string): Result => ({
      status,
      body: { error: { code, message, requestId } },
    });

    const route = routes.get(path);
    let result: Result;
    if (!route) {
      result = fail(404, 'NOT_FOUND', 'Esta ruta no existe.');
    } else if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('allow', 'GET, HEAD');
      result = fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
    } else {
      result = await route();
    }

    res.writeHead(result.status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-request-id': requestId,
    });
    res.end(JSON.stringify(result.body));
    // Solo se registra la ruta si es conocida: una desconocida puede llevar datos personales.
    logger.info('petición', {
      requestId,
      method: req.method,
      path: route ? path : '[desconocida]',
      status: result.status,
      ms: Math.round(performance.now() - started),
    });
  });
}
