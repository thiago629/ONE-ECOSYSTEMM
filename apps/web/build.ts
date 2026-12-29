// Prepara la web en apps/web/dist. Con --serve, además la muestra en http://localhost:4173.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BuildOptions, build, context } from 'esbuild';

const here = import.meta.dirname;
const dist = join(here, 'dist');
const release = join(here, '../../.release');
if (!existsSync(join(release, 'info.json')))
  throw new Error('Falta el programa: ejecuta antes npm run package:windows');

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'descargas'), { recursive: true });
cpSync(join(here, 'public'), dist, { recursive: true });
cpSync(join(release, 'ONE-Instalar.exe'), join(dist, 'descargas/ONE-Instalar.exe'));
cpSync(join(here, 'vercel.json'), join(dist, 'vercel.json'));

const info = JSON.parse(readFileSync(join(release, 'info.json'), 'utf8')) as {
  bytes: number;
  sha256: string;
};
const html = readFileSync(join(here, 'src/index.html'), 'utf8');
writeFileSync(
  join(dist, 'index.html'),
  html.replace('{{MB}}', String(Math.round(info.bytes / 1e6))).replace('{{SHA}}', info.sha256),
);

const options: BuildOptions = {
  entryPoints: ['main.js', 'style.css', 'movil/app.js', 'movil/app.css'].map((file) =>
    join(here, 'src', file),
  ),
  outbase: join(here, 'src'),
  outdir: dist,
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2022'],
  legalComments: 'linked',
};
await build(options);
if (process.argv.includes('--serve')) {
  const watcher = await context(options);
  await watcher.watch();
  await watcher.serve({ servedir: dist, port: 4173, host: '127.0.0.1' });
}
