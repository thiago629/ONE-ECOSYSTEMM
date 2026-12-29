// Prepara el programa para Windows: incluye Node.js, así que no hay que instalar nada.
// Uso: node scripts/package-windows.ts  →  .release/ONE-Instalar.exe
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
  join(out, 'LEEME.txt'),
  `ONE para Windows: versión de prueba

1. Abre ONE con el icono del escritorio o del menú Inicio.
2. Para cerrarlo del todo: icono de ONE junto al reloj, botón derecho, Salir.
3. Entra con la cuenta de ejemplo (demo@ejemplo.test / solo-para-pruebas-locales) o crea la tuya.

Funciona sin internet y solo en este ordenador. Los datos están en %LOCALAPPDATA%\\ONE.
Es una versión en pruebas: no guardes en ella datos reales de clientes ni la única copia de un documento.
Para quitarlo: Configuración de Windows, Aplicaciones, ONE. Los datos no se borran; si no los quieres, borra su carpeta.

Incluye software de terceros: Node.js (LICENCIA-NODE.txt), PGlite (Apache-2.0, en app/node_modules)
y qrcode-generator (MIT, Copyright (c) 2009 Kazuhiko Arase).
`.replaceAll('\n', '\r\n'),
);
const license = await fetch(
  `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`,
);
if (!license.ok) throw new Error('No se ha podido incluir la licencia de Node.js');
writeFileSync(join(out, 'LICENCIA-NODE.txt'), await license.text());

// Iconos y ejecutables, con las herramientas que ya trae Windows.
const windows = String(process.env.SystemRoot);
const icon = join(release, 'one.ico');
execFileSync(join(windows, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
  '-NoProfile',
  '-ExecutionPolicy',
  'Bypass',
  '-File',
  join(root, 'apps/desktop/icono.ps1'),
  join(root, 'apps/web/public/icon-512.png'),
  icon,
]);
const compile = (source: string, output: string, extra: string[] = []) =>
  execFileSync(
    join(windows, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    [
      '/nologo',
      '/target:winexe',
      '/platform:x64',
      '/optimize+',
      '/codepage:65001',
      `/win32icon:${icon}`,
      '/r:System.Windows.Forms.dll,System.Drawing.dll,Microsoft.CSharp.dll,System.Core.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll',
      ...extra,
      `/out:${output}`,
      join(root, 'apps/desktop', source),
    ],
    { stdio: 'inherit' },
  );
compile('ONE.cs', join(out, 'ONE.exe'));
// El mismo instalador, sin el programa dentro, es el que lo quita.
compile('Instalar.cs', join(out, 'Quitar.exe'));

const zip = join(release, 'programa.zip');
execFileSync(join(windows, 'System32/tar.exe'), ['-a', '-cf', zip, '-C', out, ...readdirSync(out)]);
const installer = join(release, 'ONE-Instalar.exe');
compile('Instalar.cs', installer, [`/resource:${zip},programa.zip`]);
const data = readFileSync(installer);
const info = { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
writeFileSync(join(release, 'info.json'), JSON.stringify(info));
console.log(info);
