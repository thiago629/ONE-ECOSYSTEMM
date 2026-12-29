import { type Actor, type Core, CoreError, notFound, text, uuid } from '@one/core';
import { words } from './shared.ts';

/** Cursos con lecciones. Una lección se aprueba respondiendo bien a su pregunta. */
export function createCourses({ access, now }: Core) {
  return {
    create: (actor: Actor, org: string, input: { title: unknown; summary: unknown }) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const [row] = await sql<{ id: string }>(
          'INSERT INTO workspace.courses(organization_id, title, summary) VALUES ($1, $2, $3) RETURNING id',
          [org, text(input.title, 'Título', 200), text(input.summary ?? '', 'Resumen', 500, 0)],
        );
        return { id: row?.id ?? '' };
      }),
    list: (actor: Actor, org: string) =>
      access.run(actor, org, 'workspace.read', (sql) =>
        sql<{ id: string; title: string; summary: string; lessons: number; passed: number }>(
          `SELECT c.id, c.title, c.summary, count(l.id)::int AS lessons, count(p.lesson_id)::int AS passed
           FROM workspace.courses c LEFT JOIN workspace.lessons l ON l.course_id = c.id
           LEFT JOIN workspace.lesson_passes p ON p.lesson_id = l.id GROUP BY c.id ORDER BY c.seq DESC LIMIT 100`,
        ),
      ),
    addLesson: (
      actor: Actor,
      org: string,
      course: string,
      input: {
        title: unknown;
        body: unknown;
        question: unknown;
        options: unknown;
        correct: unknown;
      },
    ) =>
      access.run(actor, org, 'workspace.write', async (sql) => {
        const options = Array.isArray(input.options)
          ? input.options.map((option) => text(option, 'Opción', 200))
          : [];
        if (options.length < 2 || options.length > 6)
          throw new CoreError('INVALID_INPUT', 'Escribe entre 2 y 6 opciones.');
        if (
          !Number.isInteger(input.correct) ||
          (input.correct as number) < 0 ||
          (input.correct as number) >= options.length
        )
          throw new CoreError('INVALID_INPUT', 'Indica cuál es la opción correcta.');
        const known = await sql('SELECT 1 FROM workspace.courses WHERE id = $1', [uuid(course)]);
        if (known.length === 0) throw notFound();
        const [row] = await sql<{ id: string }>(
          `INSERT INTO workspace.lessons(organization_id, course_id, title, body, question, options, correct)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [
            org,
            course,
            text(input.title, 'Título', 200),
            text(input.body, 'Texto', 20_000),
            text(input.question, 'Pregunta', 500),
            JSON.stringify(options),
            input.correct,
          ],
        );
        return { id: row?.id ?? '' };
      }),
    get: (actor: Actor, org: string, id: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [course] = await sql<{ id: string; title: string; summary: string }>(
          'SELECT id, title, summary FROM workspace.courses WHERE id = $1',
          [uuid(id)],
        );
        if (!course) throw notFound();
        const lessons = await sql<{
          id: string;
          title: string;
          body: string;
          question: string;
          options: string[];
          passed: boolean;
        }>(
          `SELECT l.id, l.title, l.body, l.question, l.options, p.lesson_id IS NOT NULL AS passed
           FROM workspace.lessons l LEFT JOIN workspace.lesson_passes p ON p.lesson_id = l.id
           WHERE l.course_id = $1 ORDER BY l.seq`,
          [id],
        );
        return { ...course, lessons };
      }),
    /** Pista: una frase de la propia lección y una opción que no es. Si no la hay, lo dice. */
    hint: (actor: Actor, org: string, lesson: string) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [row] = await sql<{
          body: string;
          question: string;
          options: string[];
          correct: number;
        }>('SELECT body, question, options, correct FROM workspace.lessons WHERE id = $1', [
          uuid(lesson),
        ]);
        if (!row) throw notFound();
        // Una palabra de la respuesta basta; de la pregunta hacen falta dos.
        const answer = words(row.options[row.correct] ?? '');
        const wanted = new Set([...words(row.question), ...answer]);
        let best = { text: null as string | null, hits: 1 };
        for (const sentence of row.body.match(/[^.!?\n]+[.!?]?/g) ?? []) {
          const hits = [...new Set(words(sentence))].reduce(
            (sum, word) => sum + (answer.includes(word) ? 2 : wanted.has(word) ? 1 : 0),
            0,
          );
          if (hits > best.hits) best = { text: sentence.trim(), hits };
        }
        const wrong = row.options.findIndex((_, index) => index !== row.correct);
        return { text: best.text, discard: row.options.length > 2 ? wrong : null };
      }),
    answer: (actor: Actor, org: string, lesson: string, option: unknown) =>
      access.run(actor, org, 'workspace.read', async (sql) => {
        const [row] = await sql('SELECT correct FROM workspace.lessons WHERE id = $1', [
          uuid(lesson),
        ]);
        if (!row) throw notFound();
        const passed = row.correct === option;
        if (passed)
          await sql(
            'INSERT INTO workspace.lesson_passes VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
            [lesson, actor.userId, org, now()],
          );
        return { passed };
      }),
  };
}
