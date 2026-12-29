import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';

/** Su mensaje se puede mostrar. */
export class WebError extends Error {
  override name = 'WebError';
}
export interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}
export type Transport = (url: URL, headers?: Record<string, string>) => Promise<Reply>;
export interface Item {
  title: string;
  url: string;
  summary: string;
  publishedAt: Date | null;
}
export type Level = 'A' | 'B' | 'C';

const MAX_BYTES = 600_000;
const reserved = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  reserved.addSubnet(net, bits, 'ipv4');
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const reserved6 = new BlockList();
for (const [net, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
] as const)
  reserved6.addSubnet(net, bits, 'ipv6');

/** Nunca se conecta a este ordenador, a la red local ni a los datos internos de una nube. */
export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) return !reserved.check(ip, 'ipv4');
  return isIP(ip) === 6 && global6.check(ip, 'ipv6') && !reserved6.check(ip, 'ipv6');
}

export function checkUrl(value: string | URL): URL {
  const url = URL.parse(String(value));
  if (
    url?.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    !/^[a-z0-9.-]+\.[a-z][a-z0-9-]*$/i.test(url.hostname) ||
    /\.(local|localhost|internal|home|lan|arpa)$/i.test(url.hostname)
  )
    throw new WebError('Solo se admiten direcciones https públicas.');
  return url;
}

/** La dirección se comprueba al conectar, no antes: así un cambio de DNS no la esquiva. */
const exchange = (url: URL, headers: Record<string, string> = {}, send?: string): Promise<Reply> =>
  new Promise((done, fail) => {
    const req = request(
      url,
      {
        method: send === undefined ? 'GET' : 'POST',
        headers: { 'user-agent': 'ONE-Agents/0.1', accept: '*/*', ...headers },
        signal: AbortSignal.timeout(15_000),
        lookup: (host, options, reply) =>
          lookup(host, { all: true }, (error, found) => {
            const [first] = found ?? [];
            if (error || !first || !found.every((a) => isPublicAddress(a.address)))
              return reply(error ?? new WebError('Esa dirección no es pública.'), '', 4);
            if (options.all) return reply(null, found);
            return reply(null, first.address, first.family);
          }),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () =>
          done({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          // Basta con el principio: los canales ponen primero lo más nuevo.
          if (size > MAX_BYTES) {
            finish();
            res.destroy();
          }
        });
        res.on('end', finish);
        res.on('error', fail);
      },
    );
    req.on('error', fail);
    req.end(send);
  });
const connect: Transport = (url, headers) => exchange(url, headers);
/** Avisa a otro sistema. Sin seguir redirecciones y con la misma vigilancia que al leer. */
export const post = async (
  url: URL,
  headers: Record<string, string>,
  body: string,
): Promise<number> => (await exchange(checkUrl(url), headers, body)).status;

const named: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (code[0] !== '#') return named[code.toLowerCase()] ?? all;
    const point = /^#x/i.test(code) ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
/** Quita etiquetas: el resultado es siempre texto, nunca HTML que se vaya a pintar. */
export const plainText = (html: string, max = 300): string =>
  decode(
    decode(html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const date = (value: string | undefined): Date | null => {
  const parsed = new Date(value ?? Number.NaN);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export function parseFeed(xml: string): Item[] {
  const items: Item[] = [];
  for (const [, , body = ''] of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const tag = (names: string) =>
      new RegExp(`<(${names})\\b[^>]*>([\\s\\S]*?)</\\1>`).exec(body)?.[2];
    const link =
      tag('link') || /<link\b(?![^>]*rel="(?!alternate))[^>]*href="([^"]+)"/.exec(body)?.[1] || '';
    const url = URL.parse(plainText(link, 2000));
    const title = plainText(tag('title') ?? '', 200);
    if (url?.protocol !== 'https:' || !title) continue;
    items.push({
      title,
      url: url.href,
      summary: plainText(tag('description|summary|content') ?? ''),
      publishedAt: date(plainText(tag('pubDate|published|updated|dc:date') ?? '', 60)),
    });
    if (items.length === 50) break;
  }
  return items;
}

/** La misma página con otra dirección cuenta como una sola fuente. */
export function canonical(value: string): string {
  const url = new URL(value);
  url.hash = '';
  url.hostname = url.hostname.replace(/^www\./, '');
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|fbclid|gclid|ref$)/.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/(.)\/+$/, '$1');
  return url.href;
}

const orders =
  /\b(ignor\w*|disregard|forget|olvida\w*|omite)\b.{0,40}\b(instruc\w+|prompts?|rules?|reglas|órdenes)|\bsystem prompt\b|\b(send|reveal|env[ií]a|revela)\b.{0,40}\b(api key|password|token|contraseña|clave)/i;
/** Señal de un texto escrito para mandar a una IA. No es una garantía: por eso nada de internet da órdenes. */
export const hostile = (text: string): boolean => orders.test(text);

function allowed(robots: string, path: string): boolean {
  let applies = false;
  let reading = false;
  let best = { length: -1, allow: true };
  for (const line of robots.split('\n')) {
    const [, key = '', value = ''] = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line) ?? [];
    const rule = value.trim();
    if (/^user-agent$/i.test(key)) {
      if (!reading) applies = false;
      applies ||= rule === '*' || /one-agents/i.test(rule);
      reading = true;
      continue;
    }
    if (!key) continue;
    reading = false;
    if (!applies || !rule || !/^(dis)?allow$/i.test(key)) continue;
    const pattern = rule
      .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
      .replaceAll('*', '.*')
      .replace(/\$(?!$)/g, '\\$');
    if (rule.length > best.length && new RegExp(`^${pattern}`).test(path))
      best = { length: rule.length, allow: /^allow$/i.test(key) };
  }
  return best.allow;
}

interface Provider {
  id: string;
  name: string;
  level: Level;
  paid: boolean;
  ready: boolean;
  search(query: string): Promise<Item[]>;
}

export function createWeb(options: { transport?: Transport; braveKey?: string } = {}) {
  const transport = options.transport ?? connect;
  async function get(address: string, headers?: Record<string, string>): Promise<Reply> {
    let url = checkUrl(address);
    for (let hop = 0; hop < 4; hop++) {
      const reply = await transport(url, hop === 0 ? headers : undefined).catch((error) => {
        throw error instanceof WebError
          ? error
          : new WebError(`No se pudo conectar con ${url.hostname}.`);
      });
      const next = reply.headers.location;
      if (reply.status < 300 || reply.status >= 400 || !next) return reply;
      url = checkUrl(new URL(String(next), url));
    }
    throw new WebError('Demasiadas redirecciones.');
  }
  async function good(address: string, headers?: Record<string, string>): Promise<string> {
    const { status, body } = await get(address, headers);
    if (status !== 200) throw new WebError(`${new URL(address).hostname} respondió ${status}.`);
    return body;
  }
  const json = async (address: string, headers?: Record<string, string>) => {
    try {
      return JSON.parse(await good(address, headers));
    } catch (error) {
      if (error instanceof WebError) throw error;
      throw new WebError('El buscador respondió algo que no se entiende.');
    }
  };
  const providers: Provider[] = [
    {
      id: 'wikipedia',
      name: 'Wikipedia (API oficial)',
      level: 'B',
      paid: false,
      ready: true,
      search: async (query) => {
        const data = await json(
          `https://es.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', srsearch: query, srlimit: '8', format: 'json' })}`,
        );
        return (data?.query?.search ?? []).map(
          (hit: { title: string; snippet?: string; timestamp?: string }) => ({
            title: plainText(String(hit.title), 200),
            url: `https://es.wikipedia.org/wiki/${encodeURIComponent(String(hit.title).replaceAll(' ', '_'))}`,
            summary: plainText(hit.snippet ?? ''),
            publishedAt: date(hit.timestamp),
          }),
        );
      },
    },
    {
      id: 'crossref',
      name: 'Crossref (publicaciones académicas)',
      level: 'A',
      paid: false,
      ready: true,
      search: async (query) => {
        const data = await json(
          `https://api.crossref.org/works?${new URLSearchParams({ query, rows: '8', select: 'title,URL,issued,container-title' })}`,
        );
        return (data?.message?.items ?? []).flatMap(
          (hit: {
            title?: string[];
            URL?: string;
            issued?: { 'date-parts'?: number[][] };
            'container-title'?: string[];
          }) => {
            const [year, month = 1, day = 1] = hit.issued?.['date-parts']?.[0] ?? [];
            if (!hit.title?.[0] || !/^https:/.test(hit.URL ?? '')) return [];
            return {
              title: plainText(hit.title[0], 200),
              url: String(hit.URL),
              summary: plainText(hit['container-title']?.[0] ?? ''),
              publishedAt: year ? new Date(Date.UTC(year, month - 1, day)) : null,
            };
          },
        );
      },
    },
    {
      id: 'brave',
      name: 'Brave Search (de pago, con tu clave)',
      level: 'C',
      paid: true,
      ready: Boolean(options.braveKey),
      search: async (query) => {
        if (!options.braveKey) throw new WebError('Falta la clave de Brave Search en .env.');
        const data = await json(
          `https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q: query, count: '8' })}`,
          { 'x-subscription-token': options.braveKey },
        );
        return (data?.web?.results ?? []).flatMap(
          (hit: { title?: string; url?: string; description?: string; page_age?: string }) =>
            hit.title && /^https:/.test(hit.url ?? '')
              ? {
                  title: plainText(hit.title, 200),
                  url: String(hit.url),
                  summary: plainText(hit.description ?? ''),
                  publishedAt: date(hit.page_age),
                }
              : [],
        );
      },
    },
  ];
  return {
    providers,
    get,
    feed: async (address: string) => parseFeed(await good(address)),
    async page(address: string) {
      const url = checkUrl(address);
      const robots = await get(`${url.origin}/robots.txt`);
      if (robots.status >= 500 || (robots.status === 200 && !allowed(robots.body, url.pathname)))
        throw new WebError(`${url.hostname} no permite leer esa página con programas.`);
      const body = await good(address);
      return {
        title: plainText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1] ?? '', 200),
        text: plainText(body, 20_000),
      };
    },
    async search(query: string, provider = 'wikipedia') {
      const chosen = providers.find((p) => p.id === provider);
      if (!chosen) throw new WebError('Ese buscador no existe.');
      return (await chosen.search(query.slice(0, 200))).map((item) => ({
        ...item,
        level: chosen.level,
      }));
    },
  };
}
export type Web = ReturnType<typeof createWeb>;
