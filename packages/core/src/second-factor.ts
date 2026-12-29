import { hashToken } from './crypto.ts';
import { CoreError } from './errors.ts';
import { type Actor, audit, type Deps } from './shared.ts';
import { fromBase32, randomBase32, totp } from './totp.ts';

export function createSecondFactor(
  { db, now, vault }: Deps,
  confirmPassword: (actor: Actor, password: unknown) => Promise<void>,
  limit: (key: string, max: number, windowMinutes: number) => Promise<void>,
) {
  const place = (userId: string) => `segundo-factor:${userId}`;
  /** Admite 30 segundos de reloj desajustado. Devuelve el paso, para no aceptarlo dos veces. */
  function match(userId: string, stored: string, code: string): number | undefined {
    const secret = vault.open(stored, place(userId));
    const step = Math.floor(now().getTime() / 30_000);
    return [step, step - 1, step + 1].find((s) => totp(fromBase32(secret), s) === code);
  }
  const clean = (code: unknown) =>
    typeof code === 'string' ? code.replace(/[\s-]/g, '').toUpperCase().slice(0, 20) : '';

  return {
    /** Cierra con la clave de ahora lo que estuviera sin cifrar o con la anterior. */
    async protect(): Promise<void> {
      await db.system(async (sql) => {
        for (const { user_id, secret } of await sql(
          'SELECT user_id, secret FROM core.second_factors FOR UPDATE',
        )) {
          const renewed = vault.renew(secret, place(user_id));
          if (renewed)
            await sql('UPDATE core.second_factors SET secret = $2 WHERE user_id = $1', [
              user_id,
              renewed,
            ]);
        }
      });
    },
    /** Tras acertar la contraseña. `false` si el código no vale o ya se usó. */
    async pass(userId: string, input: unknown): Promise<boolean> {
      const code = clean(input);
      return db.system(async (sql) => {
        const [factor] = await sql(
          'SELECT secret FROM core.second_factors WHERE user_id = $1 AND enabled',
          [userId],
        );
        if (!factor) return true;
        if (!code)
          throw new CoreError('CODE_REQUIRED', 'Escribe el código de tu aplicación de códigos.');
        const step = match(userId, factor.secret, code);
        const used = step
          ? await sql(
              'UPDATE core.second_factors SET last_step = $2 WHERE user_id = $1 AND last_step < $2 RETURNING user_id',
              [userId, step],
            )
          : await sql(
              'DELETE FROM core.recovery_codes WHERE user_id = $1 AND hash = $2 RETURNING hash',
              [userId, hashToken(code)],
            );
        return used.length > 0;
      });
    },
    async status(actor: Actor): Promise<{ enabled: boolean; left: number }> {
      const [row] = await db.system((sql) =>
        sql(
          `SELECT EXISTS (SELECT 1 FROM core.second_factors WHERE user_id = $1 AND enabled) AS enabled,
             (SELECT count(*)::int FROM core.recovery_codes WHERE user_id = $1) AS left`,
          [actor.userId],
        ),
      );
      return { enabled: row?.enabled ?? false, left: row?.left ?? 0 };
    },
    async start(actor: Actor, password: unknown): Promise<{ secret: string; uri: string }> {
      await confirmPassword(actor, password);
      const secret = randomBase32(32);
      const rows = await db.system((sql) =>
        sql(
          `INSERT INTO core.second_factors AS f(user_id, secret) VALUES ($1, $2)
           ON CONFLICT (user_id) DO UPDATE SET secret = $2 WHERE NOT f.enabled RETURNING user_id`,
          [actor.userId, vault.seal(secret, place(actor.userId))],
        ),
      );
      if (rows.length === 0)
        throw new CoreError('CONFLICT', 'Ya está activado. Apágalo antes de cambiar de teléfono.');
      return {
        secret,
        uri: `otpauth://totp/ONE:${encodeURIComponent(actor.email)}?secret=${secret}&issuer=ONE`,
      };
    },
    /** Se activa solo al demostrar que la aplicación ya da códigos buenos. */
    async confirm(actor: Actor, input: unknown): Promise<{ recoveryCodes: string[] }> {
      await limit(`factor:${actor.userId}`, 10, 15);
      const recoveryCodes = Array.from({ length: 8 }, () => randomBase32(10));
      await db.system(async (sql) => {
        const [factor] = await sql(
          'SELECT secret FROM core.second_factors WHERE user_id = $1 AND NOT enabled',
          [actor.userId],
        );
        const step = factor && match(actor.userId, factor.secret, clean(input));
        if (!step)
          throw new CoreError(
            'INVALID_INPUT',
            'Ese código no es correcto. Prueba con el siguiente.',
          );
        await sql(
          'UPDATE core.second_factors SET enabled = true, last_step = $2 WHERE user_id = $1',
          [actor.userId, step],
        );
        await sql('DELETE FROM core.recovery_codes WHERE user_id = $1', [actor.userId]);
        await sql('INSERT INTO core.recovery_codes SELECT $1, unnest($2::text[])', [
          actor.userId,
          recoveryCodes.map(hashToken),
        ]);
        await sql('DELETE FROM core.sessions WHERE user_id = $1 AND id <> $2', [
          actor.userId,
          actor.sessionId,
        ]);
        await audit(sql, { actor: actor.userId, action: 'second_factor.enabled' });
      });
      return { recoveryCodes: recoveryCodes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) };
    },
    async disable(actor: Actor, password: unknown): Promise<void> {
      await confirmPassword(actor, password);
      await db.system(async (sql) => {
        await sql('DELETE FROM core.recovery_codes WHERE user_id = $1', [actor.userId]);
        await sql('DELETE FROM core.second_factors WHERE user_id = $1', [actor.userId]);
        await audit(sql, { actor: actor.userId, action: 'second_factor.disabled' });
      });
    },
  };
}
