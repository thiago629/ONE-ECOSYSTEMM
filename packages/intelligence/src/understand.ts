import { classify } from './classifier.ts';
import { plain, terms } from './words.ts';

export interface Slots {
  title: string;
  day?: string;
  time?: string;
  cents?: number;
}
const DAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTHS =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' ',
  );
const NUMBERS = 'cero una dos tres cuatro cinco seis siete ocho nueve diez once doce'.split(' ');

const iso = (date: Date) => date.toISOString().slice(0, 10);
const plus = (now: Date, days: number) => iso(new Date(now.getTime() + days * 86_400_000));
/** El próximo día con esa fecha; `undefined` si no existe, como el 31 de febrero. */
function next(now: Date, day: number, month: number, year?: number): string | undefined {
  for (const y of year ? [year] : [now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
    const date = new Date(Date.UTC(y, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) continue;
    if (year || iso(date) >= iso(now)) return iso(date);
  }
  return undefined;
}

/** Busca datos y devuelve el texto sin ellos. `plain` conserva la longitud de cada carácter NFC. */
function extract(input: string, now: Date) {
  let rest = input.normalize('NFC');
  const slots: Omit<Slots, 'title'> = {};
  const take = (pattern: RegExp, read: (m: RegExpExecArray) => boolean) => {
    const flat = plain(rest);
    const found = pattern.exec(flat);
    if (flat.length === rest.length && found && read(found))
      rest = `${rest.slice(0, found.index)} ${rest.slice(found.index + found[0].length)}`;
  };
  const set = (day: string | undefined): boolean => {
    if (!day || slots.day) return false;
    slots.day = day;
    return true;
  };
  take(
    /(?<![\d.,])(?:de\s+)?(\d{1,3}(?:\.\d{3})+|\d{1,9})(?:[.,](\d{1,2}))?\s*(?:€|euros?\b|eur\b)/,
    (m) => {
      slots.cents = Number(m[1]?.replaceAll('.', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
      return true;
    },
  );
  take(
    /\b(?:para |sobre )?a las? (\d{1,2}|[a-z]+)(?:[:.](\d{2})| y (media|cuarto))?(?:\s*(?:h|horas?)\b)?(?:\s*de la (manana|tarde|noche))?/,
    (m) => {
      let hour = /\d/.test(m[1] ?? '') ? Number(m[1]) : NUMBERS.indexOf(m[1] ?? '');
      const minute = m[3] === 'media' ? 30 : m[3] === 'cuarto' ? 15 : Number(m[2] ?? 0);
      if ((m[4] === 'tarde' || m[4] === 'noche') && hour < 12) hour += 12;
      if (hour < 0 || hour > 23 || minute > 59) return false;
      slots.time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      return true;
    },
  );
  take(/\b(?:para )?pasado manana\b/, () => set(plus(now, 2)));
  take(/(?<!la )\b(?:para )?manana\b/, () => set(plus(now, 1)));
  take(/\b(?:para )?hoy\b/, () => set(iso(now)));
  take(/\b(?:dentro de|en) (\d{1,3}) (dia|semana)s?\b/, (m) =>
    set(plus(now, Number(m[1]) * (m[2] === 'semana' ? 7 : 1))),
  );
  take(
    new RegExp(
      `\\b(?:para )?(?:el )?(?:dia )?(\\d{1,2}) de (${MONTHS.join('|')})(?: de (\\d{4}))?\\b`,
    ),
    (m) =>
      set(next(now, Number(m[1]), MONTHS.indexOf(m[2] ?? '') + 1, m[3] ? Number(m[3]) : undefined)),
  );
  take(/\b(?:para )?(?:el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/, (m) =>
    set(next(now, Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined)),
  );
  take(new RegExp(`(?<!los )\\b(?:para )?(?:el )?(?:proximo )?(${DAYS.join('|')})\\b`), (m) =>
    set(plus(now, ((DAYS.indexOf(m[1] ?? '') - now.getUTCDay() + 6) % 7) + 1)),
  );
  return { slots, rest };
}

const end = '(?=[\\s:,]|$)';
const polite = /^(?:por favor|oye|hola|vale)[\s,]+/i;
const verbs = new RegExp(
  `^(?:quiero que recuerdes|no olvides|ten en cuenta|ten presente|acuérdate|recuerda|memoriza|aprende|recuérdame|` +
    `apúntame|agéndame|créame|crea|añade|agrega|apunta|anota|registra|guarda|ponme|pon|agenda|programa|reserva|` +
    `convoca|hazme|haz|escribe|redacta|toma|nuev[oa]|abre|inicia|empieza|arranca|monta|da de alta|tengo que|hay que|` +
    `necesito|quiero|(?:he|hemos) (?:gastado|pagado|cobrado|comprado|vendido|recibido)|nos han pagado|nos pagó|` +
    `gasté|pagué|cobré|compré|vendí)${end}[\\s:,]*`,
  'i',
);
const nouns = new RegExp(
  `^(?:(?:como|un[oa]?|el|la|los|las|esta|a la lista de|al?|en el|en las) )*(?:tareas?|notas?|cita|gasto|ingreso|cobro|pago|` +
    `compra|client[ea]s?|contactos?|proveedor|proyecto|calendario|agenda|pendientes)${end}[\\s:,]*`,
  'i',
);
const links = new RegExp(
  `^(?:que se llama|llamad[oa]|de que|con nombre|que|de|para|por|en|sobre|al?|una?|:|-)${end}[\\s:,]*`,
  'i',
);
const tail = /\s+(?:como (?:client[ea]|proveedor|contacto|tarea)|a los (?:contactos|clientes))$/i;

function cleanTitle(rest: string, intent: string): string {
  let text = rest
    .replace(/\s+/g, ' ')
    .replace(/ ([,.])/g, '$1')
    .trim();
  text = text.replace(polite, '');
  const start = text.replace(verbs, '');
  if (intent === 'recordar') text = start.replace(/^(?:de )?(?:que|esto)[\s:,]+/i, '');
  else {
    text = start;
    for (let before = ''; before !== text; ) {
      before = text;
      text = text.replace(nouns, '').replace(links, '');
    }
    text = text.replace(tail, '');
  }
  text = text.replace(/^[\s:,.-]+|[\s:,.¿?-]+$/g, '').slice(0, 200);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `now` es la hora local de quien escribe, expresada como si fuera UTC. */
export function understand(input: string, now: Date) {
  const { intent, confidence } = classify(input);
  const { slots, rest } = extract(input, now);
  // En una nota o un recuerdo, la fecha forma parte de lo que se quiere guardar.
  const whole = intent === 'recordar' || intent === 'nota_crear';
  const title = cleanTitle(whole ? input : rest, intent);
  return { intent, confidence, title, slots: { ...slots, title } as Slots };
}

const command =
  'crea|añade|agrega|apunta|anota|registra|guarda|pon|ponme|agenda|programa|recuérdame|recuerda|dime|muéstrame|enséñame|busca';
/** Parte «haz esto y haz lo otro» solo cuando detrás de la «y» empieza otra orden. */
export const splitSteps = (input: string): string[] =>
  input
    .normalize('NFC')
    .split(
      new RegExp(
        `\\s*(?:[;\\n]|,?\\s+(?:y\\s+)?(?:luego|después|también)|,|\\s+y)\\s+(?=(?:${command})\\s)`,
        'i',
      ),
    )
    .map((step) => step.trim())
    .filter(Boolean)
    .slice(0, 5);

export interface Source {
  title: string;
  body: string;
  href: string;
}
/** Elige la frase que mejor responde. No redacta: si ninguna encaja, devuelve `null`. */
export function answerFrom(question: string, sources: Source[]) {
  const wanted = terms(question);
  let best: { text: string; source: Source; score: number } | null = null;
  if (wanted.length === 0) return null;
  for (const source of sources) {
    const heading = new Set(terms(source.title));
    for (const text of source.body.split(/(?<=[.!?])\s+|\n+/).slice(0, 400)) {
      const own = new Set(terms(text));
      const direct = wanted.filter((t) => own.has(t)).length;
      if (direct === 0) continue;
      const covered = wanted.filter((t) => own.has(t) || heading.has(t)).length / wanted.length;
      const score = covered + direct / wanted.length / 10 - own.size / 1000;
      if (covered >= 0.6 && score > (best?.score ?? 0))
        best = { text: text.trim().slice(0, 600), source, score };
    }
  }
  return best;
}
