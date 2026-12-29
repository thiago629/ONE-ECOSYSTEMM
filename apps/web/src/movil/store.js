// Los datos de ONE para móvil: una lista por sección, guardada solo en este teléfono.
export const SECTIONS = {
  tareas: {
    name: 'Tareas',
    one: 'Tarea nueva',
    fields: [
      ['title', 'Qué hay que hacer'],
      ['day', 'Para cuándo', 'date'],
    ],
  },
  notas: {
    name: 'Notas',
    one: 'Nota nueva',
    fields: [
      ['title', 'Título'],
      ['body', 'Texto', 'long'],
    ],
  },
  contactos: {
    name: 'Contactos',
    one: 'Contacto nuevo',
    fields: [
      ['title', 'Nombre'],
      ['phone', 'Teléfono', 'tel'],
      ['email', 'Correo', 'email'],
    ],
  },
};
const LIMIT = 5000;
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export const empty = () => ({ tareas: [], notas: [], contactos: [] });

/** Solo pasan los campos conocidos: una copia manipulada no puede colar nada más. */
function clean(section, item) {
  const result = { id: text(item?.id, 40) || crypto.randomUUID(), done: item?.done === true };
  for (const [field] of SECTIONS[section].fields)
    result[field] = text(item?.[field], field === 'body' ? 20_000 : 200);
  return result.title ? result : null;
}
export function add(data, section, input) {
  const item = clean(section, input);
  if (!item) throw new Error('Escribe al menos la primera casilla.');
  if (data[section].length >= LIMIT) throw new Error('Esta lista está llena.');
  return { ...data, [section]: [item, ...data[section]] };
}
export const toggle = (data, id) => ({
  ...data,
  tareas: data.tareas.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
});
export const remove = (data, section, id) => ({
  ...data,
  [section]: data[section].filter((item) => item.id !== id),
});
export const save = (data) => JSON.stringify({ app: 'one-movil', version: 1, ...data });
export function load(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {}
  if (value?.app !== 'one-movil') throw new Error('Ese archivo no es una copia de ONE para móvil.');
  const result = empty();
  for (const section of Object.keys(result))
    if (Array.isArray(value[section]))
      result[section] = value[section]
        .slice(0, LIMIT)
        .map((item) => clean(section, item))
        .filter(Boolean);
  return result;
}
