export type HealthCheck = () => Promise<void>;
type Status = 'ok' | 'error';
export interface HealthReport {
  status: Status;
  checks: Record<string, Status>;
}

async function runOne(check: HealthCheck, timeoutMs: number): Promise<Status> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    });
    await Promise.race([check(), timeout]);
    return 'ok';
  } catch {
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}

/** Dice qué dependencia falla, nunca por qué: el motivo puede contener datos internos. */
export async function runHealthChecks(
  checks: Record<string, HealthCheck>,
  timeoutMs = 2000,
): Promise<HealthReport> {
  const results = await Promise.all(
    Object.entries(checks).map(
      async ([name, check]) => [name, await runOne(check, timeoutMs)] as const,
    ),
  );
  return {
    status: results.every(([, status]) => status === 'ok') ? 'ok' : 'error',
    checks: Object.fromEntries(results),
  };
}
