import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Actor,
  audit,
  type Core,
  CoreError,
  type EventHandler,
  minutes,
  notFound,
  text,
  uuid,
} from '@one/core';
import type { Migration } from '@one/database';
import { answerFrom, type Slots, type Source, splitSteps, understand } from './understand.ts';

export { classify, datasets, evaluate } from './classifier.ts';
export { answerFrom, type Slots, type Source, splitSteps, understand } from './understand.ts';

export const intelligenceMigrations: Migration[] = [
  {
    id: 'intelligence/001_intelligence',
    sql: readFileSync(join(import.meta.dirname, '../migrations/001_intelligence.sql'), 'utf8'),
  },
];

/** Algo que el asistente sabe hacer. Se ejecuta siempre con los permisos de la persona. */
export interface Skill {
  /** Si cambia algo, espera un sí antes de ejecutarse. */
  writes: boolean;
  needs?: (keyof Slots)[];
  describe?: (slots: Slots) => string;
  run: (actor: Actor, org: string, slots: Slots, offset: number) => Promise<string>;
}
export interface Options {
  skills: Record<string, Skill>;
  /** Documentos de la organización que esa persona puede leer y que encajan con la pregunta. */
  knowledge: (actor: Actor, org: string, question: string) => Promise<Source[]>;
  /** Modelo de lenguaje opcional. Si no hay o no sabe, responde el motor propio. */
  generate?: (actor: Actor, org: string, question: string) => Promise<string | null>;
}

const SURE = 0.35;
const missing: Record<string, string> = {
  title: 'el título o el nombre',
  cents: 'el importe, por ejemplo «20 €»',
  day: 'el día',
  time: 'la hora, por ejemplo «a las 10»',
};
const HELP =
  'Puedo crear tareas, notas, citas, proyectos y clientes; apuntar gastos e ingresos; buscar robots; resumir tu día, y responder con lo que dicen tus notas. Antes de cambiar algo te lo enseño y espero tu sí. Prueba: «crea una tarea para llamar al proveedor mañana».';

export function createIntelligence({ access, db, now }: Core, options: Options) {
  const { skills, knowledge, generate } = options;
  const failure = (error: unknown) =>
    error instanceof CoreError ? error.message : 'Ha fallado algo. Inténtalo otra vez.';

  const memories = (actor: Actor, org: string) =>
    access.run(actor, org, 'ai.use', (sql) =>
      sql<{ id: string; text: string; createdAt: Date }>(
        'SELECT id, body AS text, created_at AS "createdAt" FROM ai.memories ORDER BY seq DESC LIMIT 200',
      ),
    );
  const remember = (actor: Actor, org: string, body: string) =>
    access.run(actor, org, 'ai.use', async (sql) => {
      const [count] = await sql('SELECT count(*)::int AS n FROM ai.memories');
      if (count?.n >= 200)
        throw new CoreError('CONFLICT', 'Mi memoria está llena. Borra algo en «Memoria».');
      await sql(
        'INSERT INTO ai.memories(organization_id, user_id, body, created_at) VALUES ($1, $2, $3, $4)',
        [org, actor.userId, text(body, 'Recuerdo', 200), now()],
      );
    });

  async function answer(actor: Actor, org: string, question: string) {
    const known = (await memories(actor, org)).map((m) => ({
      title: 'Tu memoria',
      body: m.text,
      href: '#/memoria',
    }));
    const written = await generate?.(actor, org, question).catch(() => null);
    const documents = await knowledge(actor, org, question);
    if (written) return { reply: written, sources: documents };
    const found = answerFrom(question, [...known, ...documents]);
    return found
      ? { reply: found.text, sources: [found.source] }
      : {
          reply:
            'No lo encuentro en tus notas ni en lo que me has contado, y prefiero no inventarlo.',
          sources: [],
        };
  }

  return {
    memories,

    async chat(actor: Actor, org: string, input: unknown, offset: unknown = 0) {
      const message = text(input, 'Mensaje', 1000);
      const shift =
        Number.isInteger(offset) && Math.abs(offset as number) <= 900 ? (offset as number) : 0;
      const local = minutes(now(), -shift);
      await access.run(actor, org, 'ai.use', async () => undefined);
      const replies: string[] = [];
      const sources: Source[] = [];
      const plan: { intent: string; label: string; slots: Slots }[] = [];

      for (const step of splitSteps(message)) {
        const { intent, confidence, slots } = understand(step, local);
        const skill =
          confidence >= SURE && Object.hasOwn(skills, intent) ? skills[intent] : undefined;
        try {
          if (skill) {
            const gap = (skill.needs ?? []).find((name) => !slots[name]);
            if (gap) replies.push(`Me falta ${missing[gap]}. Escríbelo todo en una frase.`);
            else if (skill.writes)
              plan.push({ intent, slots, label: skill.describe?.(slots) ?? slots.title });
            else replies.push(await skill.run(actor, org, slots, shift));
          } else if (confidence >= SURE && intent === 'recordar' && slots.title) {
            await remember(actor, org, slots.title);
            replies.push(`Lo recordaré: «${slots.title}». Puedes borrarlo en «Memoria».`);
          } else if (confidence >= SURE && intent === 'memoria_ver') {
            const list = await memories(actor, org);
            replies.push(
              list.length > 0
                ? `Esto es lo que recuerdo:\n${list
                    .slice(0, 20)
                    .map((m) => `• ${m.text}`)
                    .join('\n')}`
                : 'Todavía no me has pedido que recuerde nada.',
            );
          } else if (confidence >= SURE && intent === 'ayuda') replies.push(HELP);
          else if (confidence >= SURE && intent === 'saludo')
            replies.push(`Hola, ${actor.name}. ¿Qué necesitas?`);
          else {
            const found = await answer(actor, org, step);
            replies.push(found.reply);
            sources.push(...found.sources);
          }
        } catch (error) {
          replies.push(failure(error));
        }
      }
      if (plan.length > 0)
        replies.push(plan.length === 1 ? '¿Lo hago?' : `Son ${plan.length} pasos. ¿Cuáles hago?`);
      const reply = replies.join('\n\n');
      const cited = sources.map(({ title, href }) => ({ title, href }));

      const actions = await access.run(actor, org, 'ai.use', async (sql) => {
        const save = async (mine: boolean, body: string, from: unknown[]) => {
          const [row] = await sql<{ id: string }>(
            'INSERT INTO ai.messages(organization_id, user_id, mine, body, sources, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
            [org, actor.userId, mine, body, JSON.stringify(from), now()],
          );
          return row?.id;
        };
        await save(true, message, []);
        const id = await save(false, reply, cited);
        const saved: { id: string; label: string; status: string }[] = [];
        for (const [step, { intent, label, slots }] of plan.entries()) {
          const [row] = await sql<{ id: string }>(
            'INSERT INTO ai.actions(organization_id, user_id, message_id, step, intent, label, slots) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
            [org, actor.userId, id, step, intent, label, JSON.stringify(slots)],
          );
          saved.push({ id: row?.id ?? '', label, status: 'pending' });
        }
        return saved;
      });
      return { reply, sources: cited, actions };
    },

    /** Un sí ejecuta la acción una sola vez, aunque se pulse dos. */
    async decide(actor: Actor, org: string, id: string, approve: boolean, offset = 0) {
      const mark = (status: string) =>
        access.run(actor, org, 'ai.use', (sql) =>
          sql('UPDATE ai.actions SET status = $2 WHERE id = $1', [id, status]),
        );
      const action = await access.run(actor, org, 'ai.use', async (sql) => {
        const [row] = await sql<{ intent: string; slots: Slots; label: string }>(
          "UPDATE ai.actions SET status = $2 WHERE id = $1 AND status = 'pending' RETURNING intent, slots, label",
          [uuid(id), approve ? 'running' : 'rejected'],
        );
        if (row) return row;
        const known = await sql('SELECT 1 FROM ai.actions WHERE id = $1', [id]);
        if (known.length === 0) throw notFound();
        throw new CoreError('CONFLICT', 'Eso ya estaba decidido.');
      });
      if (!approve) return { status: 'rejected', reply: 'De acuerdo, no lo hago.' };
      try {
        const skill = Object.hasOwn(skills, action.intent) ? skills[action.intent] : undefined;
        if (!skill) throw notFound();
        const reply = await skill.run(actor, org, action.slots, offset);
        await mark('done');
        await access.run(actor, org, 'ai.use', (sql) =>
          audit(sql, { actor: actor.userId, org, action: `ai.${action.intent}`, target: id }),
        );
        return { status: 'done', reply };
      } catch (error) {
        await mark('failed');
        return { status: 'failed', reply: failure(error) };
      }
    },

    history: (actor: Actor, org: string) =>
      access.run(actor, org, 'ai.use', async (sql) => {
        const rows = await sql<{
          id: string;
          mine: boolean;
          body: string;
          sources: { title: string; href: string }[];
          actions: { id: string; label: string; status: string }[];
        }>(
          `SELECT m.id, m.mine, m.body, m.sources, coalesce((SELECT jsonb_agg(jsonb_build_object(
             'id', a.id, 'label', a.label, 'status', a.status) ORDER BY a.step)
             FROM ai.actions a WHERE a.message_id = m.id), '[]') AS actions
           FROM ai.messages m ORDER BY m.seq DESC LIMIT 60`,
        );
        return rows.reverse();
      }),
    clear: (actor: Actor, org: string) =>
      access.run(actor, org, 'ai.use', async (sql) => void (await sql('DELETE FROM ai.messages'))),
    forget: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'ai.use', async (sql) => {
        const rows = await sql('DELETE FROM ai.memories WHERE id = $1 RETURNING id', [uuid(id)]);
        if (rows.length === 0) throw notFound();
      }),

    exportMine: (actor: Actor) =>
      db.system(async (sql) => ({
        memories: await sql(
          'SELECT body, created_at FROM ai.memories WHERE user_id = $1 ORDER BY seq',
          [actor.userId],
        ),
        messages: await sql(
          'SELECT mine, body, created_at FROM ai.messages WHERE user_id = $1 ORDER BY seq',
          [actor.userId],
        ),
      })),
    handlers: {
      'account.deleted': async (event, sql) => {
        for (const table of ['messages', 'memories'])
          await sql(`DELETE FROM ai.${table} WHERE user_id = $1`, [event.data.userId]);
      },
    } as Record<string, EventHandler>,
  };
}
export type Intelligence = ReturnType<typeof createIntelligence>;
