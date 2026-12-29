import { CoreError } from './errors.ts';
import type { Actor, Deps } from './shared.ts';

/** Lo que cada persona quiere ver. No da ni quita permisos: solo ordena su escritorio. */
export function createPreferences({ db }: Deps) {
  return {
    /** `null` si nunca ha elegido: la aplicación enseña entonces los módulos de serie. */
    modules: (actor: Actor): Promise<string[] | null> =>
      db.system(async (sql) => {
        const [row] = await sql('SELECT modules FROM core.preferences WHERE user_id = $1', [
          actor.userId,
        ]);
        return (row?.modules as string[] | undefined) ?? null;
      }),
    async setModules(actor: Actor, input: unknown): Promise<void> {
      if (
        !Array.isArray(input) ||
        input.length > 30 ||
        !input.every((id) => typeof id === 'string' && /^[a-z]{1,30}$/.test(id))
      )
        throw new CoreError('INVALID_INPUT', 'Esa selección de módulos no es válida.');
      await db.system((sql) =>
        sql(
          'INSERT INTO core.preferences VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET modules = excluded.modules',
          [actor.userId, [...new Set(input)]],
        ),
      );
    },
  };
}
