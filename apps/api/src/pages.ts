import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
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
  for (const name of readdirSync(directory)) {
    const type = types[extname(name)];
    if (type) pages.set(`/${name}`, { type, data: readFileSync(join(directory, name)) });
  }
  return (path) => {
    if (path === '/') return pages.get('/index.html');
    if (/^\/(app|r|s)(\/|$)/.test(path)) return pages.get('/app.html');
    return pages.get(path);
  };
}
