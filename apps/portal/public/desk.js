import { icon } from './icons.js';
import { enabled, modules } from './modules.js';
import { api, day, euros, get, grow, h, list, panel, size, small, stack, title } from './ui.js';

/** Un bloque del escritorio no rompe a los demás: si falla o no hay permiso, lo dice. */
const soft = (promise) => promise.catch((error) => ({ failed: error.message }));
const widget = (name, href, data, draw) =>
  h(
    'section',
    { class: 'panel widget' },
    h(
      'header',
      { class: 'row' },
      h('h2', null, name),
      h('a', { class: 'push small', href: `#/${href}` }, 'Abrir'),
    ),
    data?.failed ? h('p', { class: 'small muted' }, data.failed) : draw(data),
  );
export const localDay = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const time = (value) =>
  new Date(value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

function clock() {
  const face = h('time', { class: 'clock' });
  const tick = () => {
    face.textContent = time(new Date());
    if (face.isConnected) setTimeout(tick, 60_000 - (Date.now() % 60_000));
  };
  tick();
  requestAnimationFrame(tick);
  return face;
}
function month(appointments) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const total = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const busy = new Set(appointments.map((a) => localDay(new Date(a.startsAt))));
  const cells = Array.from({ length: total }, (_, i) => {
    const date = localDay(new Date(now.getFullYear(), now.getMonth(), i + 1));
    const cell = h(
      'span',
      {
        class: `${i + 1 === now.getDate() ? 'today' : ''} ${busy.has(date) ? 'busy' : ''}`,
        'aria-label': busy.has(date) ? `${i + 1}, con citas` : null,
      },
      String(i + 1),
    );
    if (i === 0) cell.style.gridColumnStart = ((first.getDay() + 6) % 7) + 1;
    return cell;
  });
  return h(
    'div',
    { class: 'month' },
    ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h('b', { 'aria-hidden': 'true' }, d)),
    cells,
  );
}

async function home(org, _id, { me, go, reload }) {
  const now = new Date();
  const hour = now.getHours();
  const hello =
    hour < 6 || hour > 20 ? 'Buenas noches' : hour < 14 ? 'Buenos días' : 'Buenas tardes';
  const on = enabled(me).map((m) => m.id);
  const top = h(
    'div',
    { class: 'hello' },
    h(
      'div',
      null,
      h('h1', null, `${hello}, ${me.name.split(' ')[0]}`),
      h(
        'p',
        { class: 'muted' },
        now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }),
      ),
    ),
    clock(),
  );
  if (!org)
    return [
      top,
      stack(
        h(
          'div',
          { class: 'cards' },
          panel(
            'Tu organización',
            h('p', null, 'Crea un espacio para tu taller, tu tienda o tu equipo. Es gratis.'),
            h('a', { class: 'button', href: '#/nueva' }, 'Crear organización'),
          ),
          panel(
            'Tus robots',
            h('p', null, 'Guarda el historial de los robots de tu casa, de cualquier marca.'),
            h('a', { class: 'button quiet', href: '#/robots' }, 'Ver mis robots'),
          ),
        ),
      ),
    ];
  const base = `/orgs/${org.id}`;
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 8);
  const when = (id, path) => (on.includes(id) ? soft(get(`${base}/${path}`)) : null);
  const [tasks, dates, money, storage, robots] = await Promise.all([
    when('workspace', 'tasks'),
    when('workspace', `appointments?from=${start.toISOString()}&to=${end.toISOString()}`),
    when('finance', 'finance'),
    when('cloud', 'storage'),
    when('business', 'robots'),
  ]);
  const today = localDay();
  const ask = h('input', {
    name: 'message',
    'aria-label': 'Pide algo al asistente',
    placeholder: 'Crea una tarea para llamar al proveedor mañana',
    maxlength: 1000,
    autocomplete: 'off',
  });
  const next = Array.isArray(dates)
    ? dates.filter((d) => new Date(d.endsAt) >= now).slice(0, 4)
    : [];
  return [
    top,
    !me.modules &&
      h(
        'p',
        { class: 'notice row' },
        grow('Tienes todos los módulos a la vista. Quédate solo con los que uses.'),
        h('a', { class: 'button quiet', href: '#/modulos' }, 'Elegir módulos'),
      ),
    h(
      'div',
      { class: 'desk' },
      h(
        'div',
        { class: 'stack' },
        on.includes('ai') &&
          h(
            'form',
            {
              class: 'ask',
              onsubmit: (event) => {
                event.preventDefault();
                const text = ask.value.trim();
                if (text) sessionStorage.setItem('pregunta', text);
                go('asistente');
              },
            },
            icon('ai'),
            ask,
            h('button', { type: 'submit', 'aria-label': 'Enviar al asistente' }, icon('send')),
          ),
        h(
          'div',
          { class: 'cards' },
          tasks &&
            widget('Tareas', 'tareas', tasks, (all) =>
              list(
                all.filter((t) => t.status !== 'done').slice(0, 5),
                (t) => [
                  h('input', {
                    type: 'checkbox',
                    'aria-label': `Hecha: ${t.title}`,
                    onchange: async () => {
                      await api('PATCH', `${base}/tasks/${t.id}`, { status: 'done' });
                      reload();
                    },
                  }),
                  grow(t.title),
                  t.dueOn &&
                    h(
                      'span',
                      { class: `small ${t.dueOn < today ? 'late' : 'muted'}` },
                      day(t.dueOn),
                    ),
                ],
                'Todo hecho.',
              ),
            ),
          money &&
            widget('Finanzas del mes', 'finanzas', money, (f) => [
              h('p', { class: `figure ${f.balance < 0 ? 'late' : ''}` }, euros(f.balance)),
              h(
                'p',
                { class: 'small muted' },
                `${euros(f.income)} de ingresos · ${euros(f.expense)} de gastos`,
              ),
            ]),
          robots &&
            widget('Robots del taller', 'taller', robots, (all) =>
              list(
                all.slice(0, 4),
                (r) => [
                  icon('robot'),
                  grow(h('a', { href: `#/taller/${r.id}` }, `${r.brand} ${r.model}`)),
                ],
                'Registra el primer robot del taller.',
              ),
            ),
          storage &&
            widget('Espacio', 'archivos', storage, (s) => [
              h('p', { class: 'figure' }, size(s.used)),
              s.quota !== null &&
                h('progress', {
                  class: 'bar',
                  max: s.quota,
                  value: s.used,
                  'aria-label': 'Espacio usado',
                }),
              h(
                'p',
                { class: 'small muted' },
                s.quota === null ? 'Sin límite de espacio' : `de ${size(s.quota)}`,
              ),
            ]),
        ),
        h(
          'nav',
          { class: 'tiles', 'aria-label': 'Módulos' },
          enabled(me).map((m) =>
            h(
              'a',
              { href: `#/${m.pages[0][0]}`, class: 'tile' },
              icon(m.id),
              h('strong', null, m.name),
              small(m.note),
            ),
          ),
        ),
      ),
      dates &&
        h(
          'aside',
          { class: 'rail' },
          widget(
            now.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }),
            'agenda',
            dates,
            (all) => [
              month(all),
              h('h3', null, 'Próximas citas'),
              list(
                next,
                (a) => [
                  h('span', { class: 'mono small' }, time(a.startsAt)),
                  grow(a.title),
                  small(day(a.startsAt)),
                ],
                'No hay citas cerca.',
              ),
            ],
          ),
        ),
    ),
  ];
}

async function market(_org, _id, { me, reload }) {
  const on = new Set(enabled(me).map((m) => m.id));
  const change = (id) => async () => {
    if (!on.delete(id)) on.add(id);
    await api('PUT', '/me/modules', { modules: [...on] });
    reload();
  };
  return [
    title(
      'Marketplace',
      'Enciende solo lo que uses. Apagar un módulo lo quita de tu menú; no borra nada.',
    ),
    h(
      'div',
      { class: 'stack cards' },
      modules.map((m) =>
        h(
          'section',
          { class: `panel module ${on.has(m.id) ? 'on' : ''}` },
          icon(m.id),
          h('h2', null, m.name),
          h('p', { class: 'muted' }, m.note),
          h('button', {
            type: 'button',
            class: 'switch',
            role: 'switch',
            'aria-checked': String(on.has(m.id)),
            'aria-label': m.name,
            onclick: change(m.id),
          }),
        ),
      ),
    ),
    h(
      'p',
      { class: 'small muted' },
      'La tienda de aplicaciones de otras empresas está en desarrollo.',
    ),
  ];
}

const soon = h('span', { class: 'tag soon' }, 'En desarrollo · disponible en 2028');
const offers = [
  [
    'FREE',
    'Todo lo que funciona hoy, sin pagar.',
    [
      'Los nueve módulos',
      'Asistente propio con memoria',
      'Archivos cifrados y bóveda',
      'Historial de robots',
      'Finanzas, clientes y proyectos',
    ],
    null,
  ],
  [
    'PRO',
    'Para quien trabaja con ONE a diario.',
    [
      'Asistente con más capacidad',
      'Más espacio de archivos',
      'Imagen, voz y vídeo con IA',
      'Automatizaciones',
    ],
    soon,
  ],
  [
    'BUSINESS / ENTERPRISE',
    'Para equipos y empresas.',
    [
      'Administración avanzada',
      'Seguridad e inicio de sesión de empresa',
      'Agentes que trabajan en equipo',
      'Soporte y acuerdos a medida',
    ],
    soon,
  ],
];
async function plans() {
  return [
    title(
      'Planes',
      'Hoy todo es gratis. Los planes de pago se están desarrollando; todavía no tienen precio ni se pueden contratar.',
    ),
    h(
      'div',
      { class: 'stack cards offers' },
      offers.map(([name, note, items, later]) =>
        h(
          'section',
          { class: `panel offer ${later ? '' : 'now'}` },
          h('h2', null, name),
          later ? later.cloneNode(true) : h('span', { class: 'tag good' }, 'Disponible ahora'),
          h('p', { class: 'muted' }, note),
          later && h('p', { class: 'small' }, 'Previsto:'),
          h(
            'ul',
            { class: 'ticks' },
            items.map((item) => h('li', null, icon('check'), item)),
          ),
        ),
      ),
    ),
  ];
}

const badge = (text, kind = '') => h('span', { class: `tag ${kind}` }, text);
async function security(org) {
  const base = `/orgs/${org.id}`;
  const [sessions, shares, keys, team, log, controls] = await Promise.all([
    soft(get('/me/sessions')),
    soft(get(`${base}/shares`)),
    soft(get(`${base}/keys`)),
    soft(get(`${base}/members`)),
    soft(get(`${base}/audit`)),
    soft(get(`${base}/posture`)),
  ]);
  const card = (name, data, href, note) =>
    h(
      'a',
      { class: 'panel stat', href: `#/${href}` },
      h('span', { class: 'muted' }, name),
      h('strong', { class: 'figure' }, data.failed ? '—' : String(data.length)),
      small(data.failed ?? note),
    );
  return [
    title('Seguridad', 'Qué está abierto ahora mismo y quién tiene acceso.'),
    stack(
      h(
        'div',
        { class: 'cards' },
        card('Sesiones tuyas', sessions, 'cuenta', 'Cierra las que no reconozcas'),
        card('Enlaces compartidos', shares, 'archivos', 'Caducan solos'),
        card('Claves de API', keys, 'ajustes', 'Solo pueden leer'),
        card('Personas con acceso', team, 'equipo', 'Revisa sus puestos'),
      ),
      !controls.failed &&
        panel(
          'Controles',
          list(
            controls,
            (c) => [
              grow(c.name, h('br'), small(c.detail)),
              badge(c.ok ? 'Bien' : 'Revisar', c.ok ? 'good' : ''),
            ],
            '',
          ),
          small('Lo que el programa comprueba por sí mismo. No sustituye a una auditoría.'),
        ),
      panel(
        'Actividad reciente',
        log.failed
          ? h('p', { class: 'muted' }, log.failed)
          : list(
              log.slice(0, 12),
              (e) => [
                grow(h('span', { class: 'mono' }, e.action)),
                small(new Date(e.occurredAt).toLocaleString('es-ES')),
              ],
              'Sin actividad.',
            ),
      ),
      panel(
        'Lo que todavía no hay',
        h(
          'p',
          { class: 'muted' },
          'Inicio de sesión de empresa, antivirus y una auditoría externa. Están en desarrollo: no guardes aquí nada que no puedas perder sin tener otra copia.',
        ),
      ),
    ),
  ];
}

export const deskViews = { inicio: home, modulos: market, planes: plans, seguridad: security };
