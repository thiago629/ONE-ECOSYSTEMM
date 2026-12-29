// Prepara el programa para Windows: incluye Node.js, así que no hay que instalar nada.
// Uso: node scripts/package-windows.ts  →  .release/ONE-Windows.zip
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = join(import.meta.dirname, '..');
const release = join(root, '.release');
const out = join(release, 'ONE');
rmSync(release, { recursive: true, force: true });
mkdirSync(join(out, 'app/migrations'), { recursive: true });

await build({
  entryPoints: [join(root, 'apps/api/src/main.ts')],
  outfile: join(out, 'app/server/main.mjs'),
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['@electric-sql/pglite'],
});
for (const name of [
  'core',
  'vertebra',
  'workspace',
  'cloud',
  'business',
  'intelligence',
  'agents',
  'platform',
]) {
  const from = join(root, 'packages', name, 'migrations');
  for (const file of readdirSync(from)) cpSync(join(from, file), join(out, 'app/migrations', file));
}
for (const name of ['intelligence', 'agents'])
  cpSync(join(root, 'packages', name, 'data'), join(out, 'app/data'), { recursive: true });
cpSync(join(root, 'apps/portal/public'), join(out, 'portal/public'), { recursive: true });

const lite = join(root, 'node_modules/@electric-sql/pglite');
const target = join(out, 'app/node_modules/@electric-sql/pglite');
for (const file of ['package.json', 'LICENSE']) cpSync(join(lite, file), join(target, file));
for (const file of readdirSync(join(lite, 'dist')))
  if (/^(index|chunk-\w+)\.js$|\.(wasm|data)$/.test(file))
    cpSync(join(lite, 'dist', file), join(target, 'dist', file));

cpSync(join(lite, 'dist/fs'), join(target, 'dist/fs'), {
  recursive: true,
  filter: (path) => !/\.(map|cjs|d\.c?ts)$/.test(path),
});

cpSync(process.execPath, join(out, 'node.exe'));
writeFileSync(
  join(out, 'ONE.cmd'),
  [
    '@echo off',
    'chcp 65001 >nul',
    'title ONE - no cierres esta ventana mientras lo uses',
    'set "DATA_DIR=%LOCALAPPDATA%\\ONE"',
    'set "PORT=4870"',
    'set "HOST=127.0.0.1"',
    'set "NODE_ENV=development"',
    'set "PUBLIC_ORIGIN=http://localhost:4870"',
    'set "LOG_LEVEL=error"',
    'echo ONE se abre en tu navegador: http://localhost:4870',
    'echo Para salir, cierra esta ventana.',
    '"%~dp0node.exe" "%~dp0app\\server\\main.mjs" --escritorio --demo',
    'if errorlevel 1 pause',
    '',
  ].join('\r\n'),
);
writeFileSync(
  join(out, 'LEEME.txt'),
  `ONE para Windows: versión de prueba

1. Descomprime la carpeta entera.
2. Abre ONE.cmd. Windows puede avisar de que el autor es desconocido: el programa aún no está firmado.
3. Entra con la cuenta de ejemplo (demo@ejemplo.test / solo-para-pruebas-locales) o crea la tuya.

Funciona sin internet y solo en este ordenador. Los datos están en %LOCALAPPDATA%\\ONE.
Es una versión en pruebas: no guardes en ella datos reales de clientes ni la única copia de un documento.
Para quitarlo, borra esta carpeta y la de los datos.

Incluye software de terceros: Node.js (LICENCIA-NODE.txt), PGlite (Apache-2.0, en app/node_modules)
y qrcode-generator (MIT, Copyright (c) 2009 Kazuhiko Arase).
`.replaceAll('\n', '\r\n'),
);
const license = await fetch(
  `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`,
);
if (!license.ok) throw new Error('No se ha podido incluir la licencia de Node.js');
writeFileSync(join(out, 'LICENCIA-NODE.txt'), await license.text());

const zip = join(release, 'ONE-Windows.zip');
execFileSync(`${process.env.SystemRoot}\\System32\\tar.exe`, [
  '-a',
  '-cf',
  zip,
  '-C',
  release,
  'ONE',
]);
const data = readFileSync(zip);
const info = { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
writeFileSync(join(release, 'info.json'), JSON.stringify(info));
console.log(info);
