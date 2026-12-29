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

export interface PlatformConfig {
  dataDir: string;
  /** Dirección pública exacta, por ejemplo `https://app.ejemplo.com`. */
  origin: string;
  /** Falta solo fuera de producción: entonces se crea una clave local. */
  encryptionKey?: Buffer;
  /** Solo mientras se cambia la clave: la que se usaba antes. */
  previousKey?: Buffer;
  /** Cuántos servidores intermedios propios hay delante. */
  trustedProxies: number;
}

export function loadPlatform(
  env: Record<string, string | undefined>,
  config: Config,
): PlatformConfig {
  const problems: string[] = [];
  const production = config.environment === 'production' || config.environment === 'staging';
  const origin = env.PUBLIC_ORIGIN ?? `http://localhost:${config.port}`;
  if (URL.parse(origin)?.origin !== origin || (production && !origin.startsWith('https://')))
    problems.push('PUBLIC_ORIGIN debe ser una dirección sin barra final (https en producción)');
  const key = env.ENCRYPTION_KEY;
  if (key === undefined ? production : !/^[0-9a-f]{64}$/i.test(key))
    problems.push('ENCRYPTION_KEY debe tener 64 caracteres hexadecimales');
  const previous = env.ENCRYPTION_KEY_PREVIOUS;
  if (previous !== undefined && !/^[0-9a-f]{64}$/i.test(previous))
    problems.push('ENCRYPTION_KEY_PREVIOUS debe tener 64 caracteres hexadecimales');
  const proxies = env.TRUSTED_PROXIES ?? '0';
  if (!/^[0-5]$/.test(proxies)) problems.push('TRUSTED_PROXIES debe ser un número de 0 a 5');
  if (problems.length > 0)
    throw new ConfigError(`Configuración no válida:\n- ${problems.join('\n- ')}`);
  return {
    trustedProxies: Number(proxies),
    dataDir: env.DATA_DIR ?? '.data',
    origin,
    ...(key ? { encryptionKey: Buffer.from(key, 'hex') } : {}),
    ...(previous ? { previousKey: Buffer.from(previous, 'hex') } : {}),
  };
}
