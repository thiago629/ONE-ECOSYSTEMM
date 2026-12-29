import { type Actor, type Core, DAY, minutes, notFound, text, uuid } from '@one/core';

/** Repaso espaciado sencillo: 1 día, 3 días y después 2,5 veces más; un fallo vuelve a 1 día. */
const nextInterval = (previous: number, correct: boolean): number => {
  if (!correct || previous === 0) return 1;
  return previous === 1 ? 3 : Math.min(365, Math.round(previous * 2.5));
};

export function createLearning({ access, now }: Core) {
  return {
    createCard: (actor: Actor, org: string, input: { question: unknown; answer: unknown }) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.cards(organization_id, question, answer) VALUES ($1, $2, $3) RETURNING id',
          [org, text(input.question, 'Pregunta', 500), text(input.answer, 'Respuesta', 1000)],
        );
        return { id: row?.id ?? '' };
      }),

    due: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; question: string; answer: string }>(
          `SELECT c.id, c.question, c.answer FROM workspace.cards c LEFT JOIN workspace.reviews r ON r.card_id = c.id
           WHERE r.due_at IS NULL OR r.due_at <= $1 ORDER BY r.due_at NULLS LAST, c.seq LIMIT 50`,
          [now()],
        ),
      ),

    answer: (actor: Actor, org: string, id: string, correct: boolean) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [card] = await sql(
          'SELECT r.interval_days FROM workspace.cards c LEFT JOIN workspace.reviews r ON r.card_id = c.id WHERE c.id = $1',
          [uuid(id)],
        );
        if (!card) throw notFound();
        const intervalDays = nextInterval(card.interval_days ?? 0, correct);
        await sql(
          `INSERT INTO workspace.reviews AS r VALUES ($1, $2, $3, $4, $5, 1, $6)
           ON CONFLICT (card_id, user_id) DO UPDATE SET interval_days = excluded.interval_days, due_at = excluded.due_at,
             total = r.total + 1, correct = r.correct + excluded.correct`,
          [
            id,
            actor.userId,
            org,
            intervalDays,
            minutes(now(), intervalDays * DAY),
            correct ? 1 : 0,
          ],
        );
        return { intervalDays };
      }),

    progress: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [row] = await sql<{ cards: number; answers: number; correct: number }>(
          `SELECT (SELECT count(*) FROM workspace.cards)::int AS cards,
             coalesce(sum(total), 0)::int AS answers, coalesce(sum(correct), 0)::int AS correct FROM workspace.reviews`,
        );
        return { cards: row?.cards ?? 0, answers: row?.answers ?? 0, correct: row?.correct ?? 0 };
      }),
  };
}
