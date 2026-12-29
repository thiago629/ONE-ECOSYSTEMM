import type { Sql } from '@one/database';
import { checkPassword, hashPassword, hashToken, newToken } from './crypto.ts';
import { CoreError, email as cleanEmail, notFound, text, uuid } from './errors.ts';
import { createSecondFactor } from './second-factor.ts';
import { type Actor, audit, DAY, type Deps, minutes } from './shared.ts';

const SESSION_DAYS = 30;
const invalidLogin = () =>
  new CoreError('INVALID_LOGIN', 'El correo o la contraseña no son correctos.');
const invalidToken = () => new CoreError('INVALID_TOKEN', 'El enlace no es válido o ha caducado.');

export function createAccounts(deps: Deps) {
  const { db, mailer, now } = deps;
  /** Se cuenta en su propia transacción para que un fallo posterior no borre el intento. */
  async function limit(key: string, max: number, windowMinutes: number): Promise<void> {
    const [row] = await db.system((sql) =>
      sql(
        `INSERT INTO core.rate_limits AS r VALUES ($1, 1, $3)
         ON CONFLICT (key) DO UPDATE SET
           hits = CASE WHEN r.resets_at <= $2 THEN 1 ELSE r.hits + 1 END,
           resets_at = CASE WHEN r.resets_at <= $2 THEN $3 ELSE r.resets_at END
         RETURNING hits`,
        [hashToken(key), now(), minutes(now(), windowMinutes)],
      ),
    );
    if (row?.hits > max)
      throw new CoreError('RATE_LIMITED', 'Demasiados intentos. Espera unos minutos.');
  }

  async function issue(sql: Sql, userId: string, purpose: string, life: number): Promise<string> {
    const token = newToken();
    await sql('DELETE FROM core.tokens WHERE user_id = $1 AND purpose = $2', [userId, purpose]);
    await sql(
      'INSERT INTO core.tokens(hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(token), userId, purpose, minutes(now(), life)],
    );
    return token;
  }

  async function redeem(sql: Sql, token: unknown, purpose: string) {
    const [row] = await sql(
      'DELETE FROM core.tokens WHERE hash = $1 AND purpose = $2 AND expires_at > $3 RETURNING user_id, password_hash, name',
      [hashToken(token), purpose, now()],
    );
    if (!row) throw invalidToken();
    return row as { user_id: string; password_hash: string | null; name: string | null };
  }

  /** Avisa dentro de la app de una entrada desde otro sitio o después de varios fallos. */
  async function warn(sql: Sql, userId: string, userAgent: string): Promise<void> {
    // Sin números: actualizar el navegador no lo convierte en otro dispositivo.
    const fingerprint = hashToken(userAgent.slice(0, 200).replace(/[\d._]+/g, ''));
    const [seen] = await sql(
      `SELECT EXISTS (SELECT 1 FROM core.devices WHERE user_id = $1) AS some,
         (SELECT count(*)::int FROM core.audit_events WHERE actor_id = $1 AND action = 'login.failed' AND id >
           coalesce((SELECT max(id) FROM core.audit_events WHERE actor_id = $1 AND action = 'login.succeeded'), 0)) AS failed`,
      [userId],
    );
    const added = await sql(
      'INSERT INTO core.devices VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING user_id',
      [userId, fingerprint],
    );
    const advice =
      'Si no has sido tú, cambia la contraseña y cierra las demás sesiones en Mi cuenta.';
    const notify = (title: string) =>
      sql(
        'INSERT INTO core.notifications(user_id, title, body, created_at) VALUES ($1, $2, $3, $4)',
        [userId, title, advice, now()],
      );
    if (seen?.some && added.length > 0)
      await notify('Han entrado en tu cuenta desde un sitio nuevo');
    if (seen?.failed >= 3)
      await notify(`Hubo ${seen?.failed} intentos fallidos de entrar en tu cuenta`);
  }

  async function confirmPassword(actor: Actor, password: unknown): Promise<void> {
    await limit(`password:${actor.userId}`, 10, 15);
    const [user] = await db.system((sql) =>
      sql('SELECT password_hash FROM core.users WHERE id = $1', [actor.userId]),
    );
    if (!(await checkPassword(password, user?.password_hash ?? null))) throw invalidLogin();
  }

  const secondFactor = createSecondFactor(deps, confirmPassword, limit);

  return {
    limit,
    confirmPassword,
    secondFactor,

    /** Responde igual exista o no la cuenta. */
    async register(input: { email: unknown; password: unknown; name: unknown }): Promise<void> {
      const email = cleanEmail(input.email);
      const name = text(input.name, 'Nombre', 80);
      const hash = await hashPassword(input.password);
      await limit(`register:${email}`, 5, 60);
      const token = await db.system(async (sql) => {
        const [created] = await sql(
          `INSERT INTO core.users(email, name, created_at) VALUES ($1, $2, $3)
           ON CONFLICT (email) DO UPDATE SET email = excluded.email
             WHERE core.users.status = 'pending'
           RETURNING id`,
          [email, name, now()],
        );
        if (!created) return undefined;
        await audit(sql, { actor: created.id, action: 'account.registered' });
        // Registrarse otra vez no cambia nada de quien lo hizo antes: cada enlace trae lo suyo.
        const token = newToken();
        await sql(
          `INSERT INTO core.tokens(hash, user_id, purpose, expires_at, password_hash, name)
           VALUES ($1, $2, 'verify', $3, $4, $5)`,
          [hashToken(token), created.id, minutes(now(), DAY), hash, name],
        );
        return token;
      });
      await mailer(
        token
          ? { to: email, template: 'verify', token }
          : { to: email, template: 'already-registered' },
      );
    },

    /** Pide también la contraseña: abrir un enlace que no pediste no activa la cuenta de otro. */
    async verifyEmail(token: unknown, password: unknown): Promise<void> {
      await limit(`verify:${hashToken(token)}`, 10, 60);
      const [pending] = await db.system((sql) =>
        sql(
          `SELECT coalesce(t.password_hash, u.password_hash) AS hash FROM core.tokens t
           JOIN core.users u ON u.id = t.user_id
           WHERE t.hash = $1 AND t.purpose = 'verify' AND t.expires_at > $2`,
          [hashToken(token), now()],
        ),
      );
      if (!pending) throw invalidToken();
      if (!(await checkPassword(password, pending.hash)))
        throw new CoreError('INVALID_LOGIN', 'Escribe la contraseña que elegiste al registrarte.');
      await db.system(async (sql) => {
        const { user_id: id, password_hash, name } = await redeem(sql, token, 'verify');
        await sql(
          `UPDATE core.users SET status = 'active', password_hash = coalesce($2, password_hash),
             name = coalesce($3, name) WHERE id = $1 AND status = 'pending'`,
          [id, password_hash, name],
        );
        await sql("DELETE FROM core.tokens WHERE user_id = $1 AND purpose = 'verify'", [id]);
        await audit(sql, { actor: id, action: 'account.verified' });
      });
    },

    /** Abre sesión sin contraseña. Solo para quien ya ha demostrado quién es por otra vía. */
    async openSession(address: unknown, userAgent = ''): Promise<string> {
      const token = newToken();
      await db.system(async (sql) => {
        const [user] = await sql(
          "SELECT id FROM core.users WHERE email = $1 AND status = 'active'",
          [cleanEmail(address)],
        );
        if (!user) throw invalidLogin();
        await sql(
          `INSERT INTO core.sessions(user_id, token_hash, user_agent, created_at, expires_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            user.id,
            hashToken(token),
            userAgent.slice(0, 200),
            now(),
            minutes(now(), SESSION_DAYS * DAY),
          ],
        );
        await audit(sql, { actor: user.id, action: 'login.succeeded' });
      });
      return token;
    },

    async login(input: { email: unknown; password: unknown; code?: unknown; userAgent?: string }) {
      const email = cleanEmail(input.email);
      await limit(`login:${email}`, 10, 15);
      const [user] = await db.system((sql) =>
        sql('SELECT id, name, password_hash, status FROM core.users WHERE email = $1', [email]),
      );
      const correct = await checkPassword(input.password, user?.password_hash ?? null);
      if (!user || !correct || !['active', 'deletion_requested'].includes(user.status)) {
        if (user) await db.system((sql) => audit(sql, { actor: user.id, action: 'login.failed' }));
        throw invalidLogin();
      }
      if (!(await secondFactor.pass(user.id, input.code))) {
        await db.system((sql) => audit(sql, { actor: user.id, action: 'login.failed' }));
        throw new CoreError('INVALID_LOGIN', 'El código no es correcto o ya se ha usado.');
      }
      const token = newToken();
      const restored = user.status === 'deletion_requested';
      await db.system(async (sql) => {
        await warn(sql, user.id, input.userAgent ?? '');
        await sql('DELETE FROM core.rate_limits WHERE key = $1', [hashToken(`login:${email}`)]);
        await sql(
          `INSERT INTO core.sessions(user_id, token_hash, user_agent, created_at, expires_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            user.id,
            hashToken(token),
            (input.userAgent ?? '').slice(0, 200),
            now(),
            minutes(now(), SESSION_DAYS * DAY),
          ],
        );
        if (restored) {
          await sql("UPDATE core.users SET status = 'active', delete_after = NULL WHERE id = $1", [
            user.id,
          ]);
          await audit(sql, { actor: user.id, action: 'account.deletion_canceled' });
        }
        await audit(sql, { actor: user.id, action: 'login.succeeded' });
      });
      return { token, deletionCanceled: restored };
    },

    async authenticate(token: unknown): Promise<Actor | null> {
      const [row] = await db.system((sql) =>
        sql(
          `SELECT s.id AS session_id, u.id, u.email, u.name, u.is_admin
           FROM core.sessions s JOIN core.users u ON u.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > $2 AND u.status = 'active'`,
          [hashToken(token), now()],
        ),
      );
      if (!row) return null;
      return {
        userId: row.id,
        sessionId: row.session_id,
        email: row.email,
        name: row.name,
        isAdmin: row.is_admin,
      };
    },

    /** Mismas condiciones que `authenticate`, para conexiones que duran. */
    async isOpen(actor: Actor): Promise<boolean> {
      const rows = await db.system((sql) =>
        sql(
          `SELECT 1 FROM core.sessions s JOIN core.users u ON u.id = s.user_id
           WHERE s.id = $1 AND s.user_id = $2 AND s.expires_at > $3 AND u.status = 'active'`,
          [actor.sessionId, actor.userId, now()],
        ),
      );
      return rows.length > 0;
    },

    async logout(actor: Actor): Promise<void> {
      await db.system((sql) => sql('DELETE FROM core.sessions WHERE id = $1', [actor.sessionId]));
    },

    listSessions: (actor: Actor) =>
      db.system((sql) =>
        sql<{ id: string; userAgent: string; createdAt: Date; current: boolean }>(
          `SELECT id, user_agent AS "userAgent", created_at AS "createdAt", id = $2 AS current
           FROM core.sessions WHERE user_id = $1 AND expires_at > $3 ORDER BY created_at DESC`,
          [actor.userId, actor.sessionId, now()],
        ),
      ),

    async revokeSession(actor: Actor, id: string): Promise<void> {
      const rows = await db.system((sql) =>
        sql('DELETE FROM core.sessions WHERE id = $1 AND user_id = $2 RETURNING id', [
          uuid(id),
          actor.userId,
        ]),
      );
      if (rows.length === 0) throw notFound();
    },

    async rename(actor: Actor, name: unknown): Promise<void> {
      const clean = text(name, 'Nombre', 80);
      await db.system((sql) =>
        sql('UPDATE core.users SET name = $2 WHERE id = $1', [actor.userId, clean]),
      );
    },

    async changePassword(actor: Actor, current: unknown, next: unknown): Promise<void> {
      await confirmPassword(actor, current);
      const hash = await hashPassword(next);
      await db.system(async (sql) => {
        await sql('UPDATE core.users SET password_hash = $2 WHERE id = $1', [actor.userId, hash]);
        await sql('DELETE FROM core.sessions WHERE user_id = $1 AND id <> $2', [
          actor.userId,
          actor.sessionId,
        ]);
        await audit(sql, { actor: actor.userId, action: 'password.changed' });
      });
    },

    async requestRecovery(address: unknown): Promise<void> {
      const email = cleanEmail(address);
      await limit(`recover:${email}`, 5, 60);
      const token = await db.system(async (sql) => {
        const [user] = await sql(
          "SELECT id FROM core.users WHERE email = $1 AND status = 'active'",
          [email],
        );
        return user && issue(sql, user.id, 'recover', 60);
      });
      // Sin esperar al correo: su tardanza revelaría que la cuenta existe.
      if (token) mailer({ to: email, template: 'recover', token }).catch(() => {});
    },

    async recover(token: unknown, password: unknown): Promise<void> {
      const hash = await hashPassword(password);
      await db.system(async (sql) => {
        const { user_id: id } = await redeem(sql, token, 'recover');
        await sql('UPDATE core.users SET password_hash = $2 WHERE id = $1', [id, hash]);
        await sql('DELETE FROM core.sessions WHERE user_id = $1', [id]);
        await audit(sql, { actor: id, action: 'password.recovered' });
      });
    },
  };
}
