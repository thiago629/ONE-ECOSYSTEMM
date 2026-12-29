import { randomBytes, timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { type Actor, type Core, CoreError } from '@one/core';

export interface OwnerOptions {
  email: string;
  name: string;
  /** Dentro de la carpeta de Windows del propietario: solo su sesión puede leerla. */
  keyFile: string;
}

/** Entrada sin contraseña para quien es dueño de este ordenador. Cada llave abre una sola vez. */
export function createOwner(
  core: Core,
  { email, name, keyFile }: OwnerOptions,
  createOrg: (actor: Actor, name: string) => Promise<unknown>,
) {
  let current = Buffer.alloc(0);
  const renew = async () => {
    const key = randomBytes(32).toString('base64url');
    await writeFile(keyFile, key, { mode: 0o600 });
    current = Buffer.from(key);
  };
  return {
    async prepare(): Promise<void> {
      const exists = () =>
        core.db.system((sql) => sql('SELECT 1 FROM core.users WHERE email = $1', [email]));
      if ((await exists()).length === 0) {
        // Contraseña al azar que nadie conoce; se puede poner otra con «recuperar».
        const password = randomBytes(32).toString('base64url');
        await core.accounts.register({ email, name, password });
        await core.db.system((sql) =>
          sql("UPDATE core.users SET status = 'active', is_admin = true WHERE email = $1", [email]),
        );
      }
      const actor = await core.accounts.authenticate(await core.accounts.openSession(email));
      if (!actor) throw new Error('No se ha podido preparar la cuenta del propietario');
      if ((await core.orgs.list(actor)).length === 0) await createOrg(actor, 'ONE ECOSYSTEM');
      await core.accounts.logout(actor);
      await renew();
    },
    async enter(key: unknown, userAgent = ''): Promise<string> {
      const given = Buffer.from(typeof key === 'string' ? key : '');
      const valid =
        current.length > 0 && given.length === current.length && timingSafeEqual(given, current);
      if (!valid) throw new CoreError('UNAUTHENTICATED', 'Inicia sesión para continuar.');
      // Se gasta antes de abrir: dos peticiones a la vez no entran con la misma.
      current = Buffer.alloc(0);
      await renew();
      return core.accounts.openSession(email, userAgent);
    },
  };
}
