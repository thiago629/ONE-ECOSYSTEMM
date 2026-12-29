import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { Page } from './server.ts';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

/** Se cargan al arrancar: solo existe lo que hay en la carpeta, así que no se puede pedir otro archivo. */
export function loadPages(directory: string): (path: string) => Page | undefined {
  const pages = new Map<string, Page>();
  const add = (path: string, type: string, data: Buffer) =>
    pages.set(path, { type, data, ...(type === 'image/png' ? {} : { gzip: gzipSync(data) }) });
  for (const name of readdirSync(directory)) {
    const type = types[extname(name)];
    if (type) add(`/${name}`, type, readFileSync(join(directory, name)));
  }
  const three = fileURLToPath(new URL('.', import.meta.resolve('three')));
  for (const name of ['three.module.js', 'three.core.js'])
    add(`/vendor/${name}`, types['.js'] ?? '', readFileSync(join(three, name)));
  return (path) => {
    if (path === '/') return pages.get('/index.html');
    if (/^\/(app|r|s)(\/|$)/.test(path)) return pages.get('/app.html');
    return pages.get(path);
  };
}
