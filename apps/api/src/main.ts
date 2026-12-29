import { loadConfig } from '@one/config';
import { createLogger } from '@one/observability';
import { createApiServer } from './server.ts';

const config = loadConfig(process.env);
const logger = createLogger({ level: config.logLevel });
const server = createApiServer({ logger, checks: {} });

server.on('error', (error) => {
  logger.error('el servidor no pudo arrancar', { error });
  process.exitCode = 1;
});
server.listen(config.port, config.host, () => {
  logger.info('servidor en marcha', { host: config.host, port: config.port });
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close());
