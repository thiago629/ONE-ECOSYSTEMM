import type { TestContext } from 'node:test';
import { migrate, openDatabase } from '@one/database';
import { type Actor, type Core, coreMigrations, createCore, type Mail } from '../src/index.ts';

export const PASSWORD = 'una frase larga de prueba';

export async function setup(t: Pick<TestContext, 'after'>) {
  const db = await openDatabase();
  t.after(() => db.close());
  await migrate(db, coreMigrations);
  const mails: Mail[] = [];
  const clock = { now: new Date('2027-01-10T10:00:00Z') };
  const core = createCore({ db, mailer: async (m) => void mails.push(m), now: () => clock.now });
  const lastToken = (to: string): string => mails.findLast((m) => m.to === to && m.token)?.token ?? '';
  return {
    db,
    core,
    mails,
    lastToken,
    advance: (minutes: number) => {
      clock.now = new Date(clock.now.getTime() + minutes * 60_000);
    },
    user: (name: string) => createUser(core, lastToken, name),
  };
}

async function createUser(core: Core, lastToken: (to: string) => string, name: string) {
  const email = `${name}@ejemplo.test`;
  await core.accounts.register({ email, password: PASSWORD, name });
  await core.accounts.verifyEmail(lastToken(email));
  const { token } = await core.accounts.login({ email, password: PASSWORD });
  const actor = (await core.accounts.authenticate(token)) as Actor;
  return { email, token, actor, id: actor.userId };
}

export const code = (expected: string) => (error: unknown) =>
  (error as { code?: string }).code === expected;
