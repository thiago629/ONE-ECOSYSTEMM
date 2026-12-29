import type { Business } from '@one/business';
import { type Actor, type Core, CoreError } from '@one/core';
import type { Options, Skill, Slots } from '@one/intelligence';
import type { Vertebra } from '@one/vertebra';
import type { Workspace } from '@one/workspace';

export interface Modules {
  core: Core;
  vertebra: Vertebra;
  workspace: Workspace;
  business: Business;
}
const euros = (cents: number) =>
  (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const day = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString('es-ES', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
const lines = (items: string[], none: string) =>
  items.length === 0
    ? none
    : items
        .slice(0, 12)
        .map((item) => `• ${item}`)
        .join('\n');
const categories: [string, RegExp][] = [
  ['Transporte', /gasolina|gasoil|taxi|env[ií]o|transporte|tren|parking|peaje/i],
  ['Suministros', /\bluz\b|agua|internet|tel[eé]fono|electricidad/i],
  ['Alquiler', /alquiler|renta/i],
  ['Material', /pieza|bater[ií]a|cepillo|tornillo|herramienta|material|filtro|rueda|pintura/i],
  ['Comida', /comida|cena|almuerzo|caf[eé]/i],
];
/** Lo que falta por plan o por permiso no estropea un resumen: se omite. */
export async function optional<T>(work: Promise<T>, fallback: T): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof CoreError && ['NOT_ENTITLED', 'FORBIDDEN'].includes(error.code))
      return fallback;
    throw error;
  }
}

/** Une el asistente con los módulos. Cada acción pasa por los permisos de quien la pide. */
export function createSkills({ core, vertebra, workspace: w, business: b }: Modules): Options {
  const localDay = (offset: number, plus = 0) =>
    new Date(core.now().getTime() - offset * 60_000 + plus * 86_400_000).toISOString().slice(0, 10);
  const instant = (date: string, time: string, offset: number) =>
    new Date(Date.parse(`${date}T${time}:00Z`) + offset * 60_000);
  const agenda = async (actor: Actor, org: string, from: string, to: string, offset: number) =>
    (
      await w.calendar.list(
        actor,
        org,
        instant(from, '00:00', offset).toISOString(),
        instant(to, '23:59', offset).toISOString(),
      )
    ).map((a) => {
      const local = new Date(a.startsAt.getTime() - offset * 60_000).toISOString();
      return `${day(local.slice(0, 10))}, ${local.slice(11, 16)} · ${a.title}`;
    });
  const open = async (actor: Actor, org: string) =>
    (await w.tasks.list(actor, org)).filter((t) => t.status !== 'done');
  const movement = (kind: 'income' | 'expense', word: string): Skill => ({
    writes: true,
    needs: ['cents'],
    describe: (s) => `Apuntar un ${word} de ${euros(s.cents ?? 0)}: ${s.title || word}`,
    run: async (actor, org, s, offset) => {
      const concept = s.title || (kind === 'income' ? 'Ingreso' : 'Gasto');
      await b.finance.add(actor, org, {
        kind,
        concept,
        cents: s.cents,
        category:
          kind === 'income' ? 'Ventas' : (categories.find(([, p]) => p.test(concept))?.[0] ?? ''),
        day: s.day ?? localDay(offset),
      });
      return `Apuntado: ${word} de ${euros(s.cents ?? 0)}.`;
    },
  });
  const when = (s: Slots) => (s.day ? ` para el ${day(s.day)}` : '');

  const skills: Record<string, Skill> = {
    tarea_crear: {
      writes: true,
      needs: ['title'],
      describe: (s) => `Crear la tarea «${s.title}»${when(s)}`,
      run: async (actor, org, s) => {
        await w.tasks.create(actor, org, { title: s.title, dueOn: s.day });
        return `Tarea creada: «${s.title}».`;
      },
    },
    nota_crear: {
      writes: true,
      needs: ['title'],
      describe: (s) => `Guardar la nota «${s.title}»`,
      run: async (actor, org, s) => {
        await w.notes.create(actor, org, { title: s.title.slice(0, 80), body: s.title });
        return 'Nota guardada. Puedes ampliarla en «Notas».';
      },
    },
    cita_crear: {
      writes: true,
      needs: ['day', 'time'],
      describe: (s) =>
        `Crear la cita «${s.title || 'Cita'}» el ${day(s.day ?? '')} a las ${s.time} (una hora)`,
      run: async (actor, org, s, offset) => {
        const start = instant(s.day ?? '', s.time ?? '', offset);
        const { overlaps } = await w.calendar.create(actor, org, {
          title: s.title || 'Cita',
          startsAt: start.toISOString(),
          endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
        });
        return overlaps > 0 ? 'Cita creada. Ojo: coincide con otra.' : 'Cita creada.';
      },
    },
    cliente_crear: {
      writes: true,
      needs: ['title'],
      describe: (s) => `Añadir el contacto «${s.title}»`,
      run: async (actor, org, s) => {
        await b.contacts.create(actor, org, { name: s.title });
        return `Contacto añadido: ${s.title}.`;
      },
    },
    proyecto_crear: {
      writes: true,
      needs: ['title'],
      describe: (s) => `Crear el proyecto «${s.title}»`,
      run: async (actor, org, s) => {
        await w.projects.create(actor, org, { name: s.title });
        return `Proyecto creado: ${s.title}.`;
      },
    },
    gasto: movement('expense', 'gasto'),
    ingreso: movement('income', 'ingreso'),
    tareas_ver: {
      writes: false,
      run: async (actor, org) => {
        const tasks = await open(actor, org);
        return lines(
          tasks.map((t) => t.title + (t.dueOn ? ` (${day(t.dueOn)})` : '')),
          'No tienes tareas pendientes.',
        );
      },
    },
    agenda_ver: {
      writes: false,
      run: async (actor, org, s, offset) =>
        lines(
          await agenda(actor, org, s.day ?? localDay(offset), s.day ?? localDay(offset, 7), offset),
          s.day ? `No hay citas el ${day(s.day)}.` : 'No hay citas en los próximos siete días.',
        ),
    },
    finanzas_ver: {
      writes: false,
      run: async (actor, org, _s, offset) => {
        const f = await b.finance.summary(actor, org, localDay(offset).slice(0, 7));
        const top = f.categories[0];
        return `Este mes: ${euros(f.income)} de ingresos y ${euros(f.expense)} de gastos. Balance: ${euros(f.balance)}.${top ? ` Donde más se gasta: ${top.category} (${euros(top.cents)}).` : ''}`;
      },
    },
    clientes_ver: {
      writes: false,
      run: async (actor, org, s) => {
        const all = await b.contacts.list(actor, org);
        const wanted = s.title.toLowerCase().split(/\s+/);
        const match = all.filter((c) =>
          wanted.some((x) => x.length > 2 && c.name.toLowerCase().includes(x)),
        );
        return lines(
          (match.length > 0 ? match : all).map((c) =>
            [c.name, c.phone, c.email].filter(Boolean).join(' · '),
          ),
          'Todavía no hay contactos.',
        );
      },
    },
    robot_buscar: {
      writes: false,
      run: async (actor, org, s) => {
        const all = await vertebra.shopRobots(actor, org, '');
        const wanted = s.title.toLowerCase().split(/\s+/);
        const match = all.filter((r) =>
          wanted.some(
            (x) => x.length > 1 && `${r.model} ${r.serial}`.toLowerCase().split(/\s+/).includes(x),
          ),
        );
        return lines(
          (match.length > 0 ? match : all).map(
            (r) => `${r.brand} ${r.model}${r.serial ? ` · ${r.serial}` : ''}`,
          ),
          'No hay robots registrados.',
        );
      },
    },
    resumen: {
      writes: false,
      run: async (actor, org, _s, offset) => {
        const today = localDay(offset);
        const tasks = await open(actor, org);
        const late = tasks.filter((t) => t.dueOn && t.dueOn < today).length;
        const appointments = await agenda(actor, org, today, today, offset);
        const money = await optional(b.finance.summary(actor, org, today.slice(0, 7)), null);
        return [
          `Tareas pendientes: ${tasks.length}${late > 0 ? `, ${late} con retraso` : ''}.`,
          appointments.length > 0 ? `Hoy:\n${lines(appointments, '')}` : 'Hoy no tienes citas.',
          money && `Balance del mes: ${euros(money.balance)}.`,
        ]
          .filter(Boolean)
          .join('\n');
      },
    },
  };
  return {
    skills,
    knowledge: async (actor, org, question) =>
      (await w.notes.search(actor, org, question, 8)).map((n) => ({
        title: n.title,
        body: `${n.title}.\n${n.body}`,
        href: `#/notas/${n.id}`,
      })),
    ...(w.ai.enabled
      ? { generate: async (actor, org, q) => (await w.ai.ask(actor, org, q)).answer }
      : {}),
  };
}
