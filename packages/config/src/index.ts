const environments = ['development', 'test', 'staging', 'production'] as const;
const logLevels = ['debug', 'info', 'warn', 'error'] as const;

export interface Config {
  environment: (typeof environments)[number];
  host: string;
  port: number;
  logLevel: (typeof logLevels)[number];
}

/** Lista solo los nombres de las variables: los valores podrían ser secretos. */
export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const problems: string[] = [];

  function oneOf<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
    const raw = env[key];
    if (raw === undefined) return fallback;
    const match = allowed.find((option) => option === raw);
    if (match === undefined) problems.push(`${key} debe ser uno de: ${allowed.join(', ')}`);
    return match ?? fallback;
  }

  const rawPort = env.PORT ?? '3000';
  const port = /^\d{1,5}$/.test(rawPort) ? Number(rawPort) : Number.NaN;
  if (!(port <= 65535)) problems.push('PORT debe ser un número entero entre 0 y 65535');

  const host = env.HOST ?? '127.0.0.1';
  if (host.trim() === '') problems.push('HOST no puede estar vacío');

  const config: Config = {
    environment: oneOf('NODE_ENV', environments, 'development'),
    host,
    port,
    logLevel: oneOf('LOG_LEVEL', logLevels, 'info'),
  };
  if (problems.length > 0)
    throw new ConfigError(`Configuración no válida:\n- ${problems.join('\n- ')}`);
  return config;
}
