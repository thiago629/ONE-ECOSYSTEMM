import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createWeb, post } from '@one/agents';
import { localStore } from '@one/cloud';
import { loadConfig, loadPlatform } from '@one/config';
import type { Mail } from '@one/core';
import { openDatabase } from '@one/database';
import { createLogger } from '@one/observability';
import { createApp } from './app.ts';
import { backup, lastBackupTime, rotate } from './backup.ts';
import { seedDemo } from './demo.ts';
import { localModel } from './local-model.ts';

const config = loadConfig(process.env);
const platform = loadPlatform(process.env, config);
const logger = createLogger({ level: config.logLevel });
if (config.environment === 'production')
  throw new Error('Falta conectar un proveedor de correo antes de abrir en producción.');

// Programa descargado: un solo ordenador, abre el navegador y también los enlaces de correo.
const desktop = process.argv.includes('--escritorio');
if (desktop && config.environment !== 'development') throw new Error('--escritorio es solo local.');
// El lanzador de Windows ya enseña la ventana: aquí solo se abren los enlaces de correo.
const windowed = process.argv.includes('--ventana');
function show(url: string): void {
  if (desktop && process.platform === 'win32')
    spawn('rundll32', ['url.dll,FileProtocolHandler', url], {
      detached: true,
      stdio: 'ignore',
    }).unref();
}
// Dos programas sobre la misma base de datos la dañarían: si ya está abierto, solo se muestra.
if (desktop && (await fetch(`${platform.origin}/health/live`).catch(() => null))?.ok) {
  show(platform.origin);
  process.exit(0);
}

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

/** Este archivo solo existe en el ordenador del propietario: lo crea él, nunca el instalador. */
function readOwner() {
  if (!desktop) return {};
  let raw: string;
  try {
    raw = readFileSync(inData('propietario.json'), 'utf8');
  } catch {
    return {};
  }
  const { email, name } = JSON.parse(raw) as { email: string; name: string };
  return { owner: { email, name, keyFile: inData('entrada-propietario.txt') } };
}
const own = readOwner();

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
    `Para: ${mail.to}\n${link}\nSi no lo has pedido tú, no abras el enlace e ignora este mensaje.\n`,
  );
  if (link.startsWith('http')) show(link);
}

const key = platform.encryptionKey ?? localKey();
const store = localStore(inData('files'), key, platform.previousKey);
const db = await openDatabase(inData('database'));
const app = await createApp({
  db,
  key,
  logger,
  origin: platform.origin,
  store,
  trustedProxies: platform.trustedProxies,
  ...(platform.previousKey ? { previousKey: platform.previousKey } : {}),
  mailer: localMail,
  // Primera etapa: todo gratis. Los planes de pago llegarán en 2028.
  allPlans: true,
  ...own,
  backupTime: () => lastBackupTime(inData('backups')),
  post,
  web: createWeb(
    process.env.BRAVE_SEARCH_API_KEY ? { braveKey: process.env.BRAVE_SEARCH_API_KEY } : {},
  ),
  ...(process.env.ONE_AI_MODEL ? { model: localModel(process.env.ONE_AI_MODEL) } : {}),
});
if (platform.previousKey) logger.info('clave de cifrado cambiada', { files: await store.renew() });
// Con propietario no hay cuenta de ejemplo: su contraseña es pública y dejaría entrar a cualquiera.
if (process.argv.includes('--demo') && !('owner' in own)) {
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
        name: await backup(db, inData('files'), inData('backups'), new Date(), app.core.vault),
        removed: await rotate(inData('backups')),
      });
    } catch (error) {
      logger.error('copia de seguridad fallida', { name: (error as Error).name });
    }
  });
}, 10_000);

// Aparte de las tareas de fondo: una consulta lenta a internet no retrasa lo demás.
let working: Promise<void> | null = null;
const workTimer = setInterval(() => {
  working ??= Promise.allSettled([app.agents.work(), app.platform.webhooks.work()])
    .then((results) => {
      for (const result of results)
        if (result.status === 'rejected')
          logger.error('agentes o avisos han fallado', { name: (result.reason as Error).name });
    })
    .finally(() => {
      working = null;
    });
}, 5_000);

app.server.on('error', (error) => {
  logger.error('el servidor no pudo arrancar', { error });
  process.exit(1);
});
app.server.listen(config.port, config.host, () => {
  logger.info('servidor en marcha', { origin: platform.origin });
  if (!windowed) show(platform.origin);
});
let stopping = false;
function stop(): void {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  clearInterval(workTimer);
  app.live.close();
  app.server.close(() => void Promise.all([running, working]).then(() => db.close()));
  app.server.closeIdleConnections();
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, stop);
// Windows no envía esas señales: el lanzador cierra la entrada, y también se cierra si él falla.
if (windowed) process.stdin.once('end', stop).once('error', stop).resume();
