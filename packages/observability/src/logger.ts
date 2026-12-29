const order = { debug: 0, info: 1, warn: 2, error: 3 } as const;
const sensitive =
  /pass(word|wd)|contrase|secret|token|authorization|cookie|api[-_]?key|private[-_]?key|e-?mail|correo|phone|tel[eé]fono/i;

export type LogLevel = keyof typeof order;
type Log = (message: string, data?: Record<string, unknown>) => void;
export type Logger = Record<LogLevel, Log>;

export interface LoggerOptions {
  level: LogLevel;
  write?: (line: string) => void;
}

/**
 * Oculta por NOMBRE de campo. No detecta un secreto escrito dentro de un texto libre:
 * nunca pongas datos sensibles en `message` ni en el mensaje de un error.
 */
function clean(value: unknown, parents: readonly object[] = []): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'object' || value === null) return value;
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value instanceof Date) return value;
  if (parents.includes(value)) return '[ciclo]';
  const path = [...parents, value];
  if (Array.isArray(value)) return value.map((item) => clean(item, path));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      sensitive.test(key) ? '[oculto]' : clean(item, path),
    ]),
  );
}

export function createLogger({ level, write = console.log }: LoggerOptions): Logger {
  const at =
    (current: LogLevel): Log =>
    (message, data) => {
      if (order[current] < order[level]) return;
      const time = new Date().toISOString();
      write(JSON.stringify({ time, level: current, message, data: clean(data) }));
    };
  return { debug: at('debug'), info: at('info'), warn: at('warn'), error: at('error') };
}
