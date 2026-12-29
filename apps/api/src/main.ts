import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localStore } from '@one/cloud';
import { loadConfig, loadPlatform } from '@one/config';
import type { Mail } from '@one/core';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from './app.ts';
import { backup, lastBackupTime } from './backup.ts';
import { seedDemo } from './demo.ts';

const config = loadConfig(process.env);
const platform = loadPlatform(process.env, config);
const logger = createLogger({ level: config.logLevel });
if (config.environment === 'production')
  throw new Error('Falta conectar un proveedor de correo antes de abrir en producción.');

const inData = (...parts: string[]) => join(platform.dataDir, ...parts);
mkdirSync(platform.dataDir, { recursive: true });

function localKey(): Buffer {
  try {
    writeFileSync(inData('clave-local.txt'), randomBytes(32).toString('hex'), {
      flag: 'wx',
      mode: 0o600,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  return Buffer.from(readFileSync(inData('clave-local.txt'), 'utf8').trim(), 'hex');
}

const pages = { verify: 'verificar', recover: 'recuperar', invite: 'invitacion' };
/** Correo de desarrollo: no envía nada, lo guarda en una carpeta para poder abrir el enlace. */
async function localMail(mail: Mail): Promise<void> {
  const link =
    mail.template === 'already-registered'
      ? 'Ya tenías una cuenta con este correo.'
      : `${platform.origin}/app#/${pages[mail.template]}/${mail.token}`;
  await mkdir(inData('correo'), { recursive: true });
  await writeFile(
    inData('correo', `${Date.now()}-${mail.template}.txt`),
    `Para: ${mail.to}\n${link}\n`,
  );
}

const db = await openDatabase(inData('database'));
const app = await createApp({
  db,
  logger,
  origin: platform.origin,
  store: localStore(inData('files'), platform.encryptionKey ?? localKey()),
  mailer: localMail,
});
if (process.argv.includes('--demo')) {
  if (config.environment !== 'development') throw new Error('--demo solo vale en desarrollo.');
  await seedDemo(app);
}

let running: Promise<void> = Promise.resolve();
// Si ya hay una copia de hoy, no se repite al reiniciar.
let lastBackup = await lastBackupTime(inData('backups'));
const timer = setInterval(() => {
  running = running.then(async () => {
    await app.tick();
    if (Date.now() - lastBackup < 24 * 60 * 60_000) return;
    lastBackup = Date.now();
    try {
      logger.info('copia de seguridad hecha', {
        name: await backup(db, inData('files'), inData('backups'), new Date()),
      });
    } catch (error) {
      logger.error('copia de seguridad fallida', { name: (error as Error).name });
    }
  });
}, 10_000);

app.server.on('error', (error) => {
  logger.error('el servidor no pudo arrancar', { error });
  process.exit(1);
});
app.server.listen(config.port, config.host, () => {
  logger.info('servidor en marcha', { origin: platform.origin });
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    clearInterval(timer);
    app.server.close(() => void running.then(() => db.close()));
    app.server.closeIdleConnections();
  });
