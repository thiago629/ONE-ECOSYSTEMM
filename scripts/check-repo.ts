import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { DOCUMENT, readCatalog, renderCatalog, validateCatalog } from './catalog.ts';

export function findBrokenLinks(
  file: string,
  markdown: string,
  exists: (path: string) => boolean,
): string[] {
  return [...markdown.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1] ?? '')
    .filter((link) => !/^([a-z]+:|#)/i.test(link))
    .filter((link) => {
      const target = decodeURIComponent(link.split('#', 1)[0] ?? '');
      return !exists(posix.join(posix.dirname(file), target));
    })
    .map((link) => `${file}: enlace roto → ${link}`);
}

const secretPatterns: Record<string, RegExp> = {
  'clave privada': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  Stripe: /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/,
  GitHub: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/,
  AWS: /\bAKIA[0-9A-Z]{16}\b/,
  'proveedor de IA': /\bsk-[A-Za-z0-9_-]{24,}/,
  Google: /\bAIza[0-9A-Za-z_-]{35}/,
  'conexión con contraseña': /\b[a-z]+:\/\/[^\s:/@]+:[^\s:/@]+@/,
};

/** Red de seguridad para formatos conocidos; no garantiza que no haya otros secretos. */
export function findSecrets(file: string, text: string): string[] {
  return Object.entries(secretPatterns)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => `${file}: posible secreto (${kind})`);
}

export function findBoundaryErrors(file: string, code: string): string[] {
  const root = file.split('/').slice(0, 2).join('/');
  const apps = new Set(['@one/api']);
  return [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map((match) => match[1] ?? '')
    .filter((target) => {
      if (target.startsWith('.'))
        return !posix.join(posix.dirname(file), target).startsWith(`${root}/`);
      if (
        !target.startsWith('@one/') ||
        (target === '@one/core/testing' && file.includes('/test/'))
      )
        return false;
      return target.split('/').length > 2 || (file.startsWith('packages/') && apps.has(target));
    })
    .map((target) => `${file}: cruza una frontera → ${target}`);
}

if (import.meta.main) {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter((file) => file && existsSync(file));
  const engines = readCatalog();
  const errors = validateCatalog(engines);
  // Se normaliza el fin de línea: Git en Windows puede convertirlo.
  const current = existsSync(DOCUMENT)
    ? readFileSync(DOCUMENT, 'utf8').replaceAll('\r\n', '\n')
    : '';
  if (current !== renderCatalog(engines))
    errors.push(`${DOCUMENT} no está al día: ejecuta npm run catalog`);
  if (files.some((file) => /(^|\/)\.env($|\.(?!example$))/.test(file)))
    errors.push('hay un archivo .env que Git guardaría');

  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    errors.push(...findSecrets(file, text));
    if (file.endsWith('.md')) errors.push(...findBrokenLinks(file, text, existsSync));
    if (/^(packages|apps)\/.*\.ts$/.test(file)) errors.push(...findBoundaryErrors(file, text));
  }
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log(`Repositorio correcto: ${files.length} archivos, ${engines.length} motores.`);
}
