import { localDay } from './desk.js';
import { icon, svg } from './icons.js';
import {
  action,
  api,
  day,
  empty,
  euros,
  form,
  get,
  grow,
  h,
  list,
  panel,
  searchBox,
  small,
  stack,
  title,
  toast,
} from './ui.js';

const offset = () => new Date().getTimezoneOffset();
const cents = (value) => Math.round(Number(String(value).replace(',', '.')) * 100);
const amount = {
  inputmode: 'decimal',
  pattern: '\\d+([.,]\\d{1,2})?',
  title: 'Por ejemplo 45,50',
  placeholder: '45,50',
};
const badge = (text, kind = '') => h('span', { class: `tag ${kind}` }, text);

const ideas = [
  'Resumen de mi día',
  'Crea una tarea para llamar al proveedor mañana',
  'Apunta un gasto de 45,50 € en baterías',
  '¿Qué citas tengo esta semana?',
  'Recuerda que cerramos los domingos',
  '¿Qué puedes hacer?',
];
async function assistant(org) {
  const base = `/orgs/${org.id}/assistant`;
  const log = h('div', { class: 'talk', role: 'log', 'aria-label': 'Conversación', tabindex: '0' });
  const states = {
    done: ['Hecho', 'good'],
    rejected: ['Descartado', ''],
    failed: ['No se pudo', 'bad'],
    running: ['Sin terminar', 'bad'],
  };
  const bubble = (mine, body, sources = [], actions = []) =>
    h(
      'article',
      { class: `bubble ${mine ? 'mine' : ''}` },
      h('p', null, body),
      actions.map((a) => {
        const row = h('div', { class: 'proposal' });
        const settle = ([text, kind], reply) =>
          row.replaceChildren(grow(a.label), badge(text, kind), reply ? small(reply) : '');
        const decide = (approve) => async () => {
          const { status, reply } = await api('POST', `${base}/actions/${a.id}`, {
            approve,
            offset: offset(),
          });
          settle(states[status], reply);
        };
        if (a.status === 'pending')
          row.append(
            grow(a.label),
            action('Sí, hazlo', decide(true), { kind: '' }),
            action('No', decide(false)),
          );
        else settle(states[a.status]);
        return row;
      }),
      sources.length > 0 &&
        h(
          'p',
          { class: 'small' },
          'Fuente: ',
          sources.map((s, i) => [i > 0 && ', ', h('a', { href: s.href }, s.title)]),
        ),
    );
  const add = (node) => {
    log.append(node);
    log.scrollTop = log.scrollHeight;
  };
  const input = h('input', {
    'aria-label': 'Mensaje',
    placeholder: 'Escribe lo que necesitas',
    maxlength: 1000,
    required: true,
    autocomplete: 'off',
  });
  const send = async (text) => {
    log.querySelector('.ideas')?.remove();
    add(bubble(true, text));
    const wait = h('p', { class: 'thinking', 'aria-label': 'Pensando' }, h('i'), h('i'), h('i'));
    add(wait);
    try {
      const { reply, sources, actions } = await api('POST', base, {
        message: text,
        offset: offset(),
      });
      add(bubble(false, reply, sources, actions));
    } catch (error) {
      add(h('p', { class: 'notice bad', role: 'alert' }, error.message));
    } finally {
      wait.remove();
    }
  };
  const past = await get(base);
  if (past.length > 0) log.append(...past.map((m) => bubble(m.mine, m.body, m.sources, m.actions)));
  else
    log.append(
      h(
        'div',
        { class: 'ideas' },
        icon('ai'),
        h('h2', null, '¿En qué te ayudo?'),
        h(
          'div',
          { class: 'row' },
          ideas.map((idea) => action(idea, () => send(idea))),
        ),
      ),
    );
  requestAnimationFrame(() => {
    log.scrollTop = log.scrollHeight;
    const waiting = sessionStorage.getItem('pregunta');
    sessionStorage.removeItem('pregunta');
    if (waiting) send(waiting);
  });
  return [
    h(
      'div',
      { class: 'row' },
      grow(
        title(
          'Asistente',
          'Motor propio de ONE. Lo que escribes no sale de este servidor, y nada cambia sin tu sí.',
        ),
      ),
      past.length > 0 &&
        action(
          'Borrar conversación',
          async () => {
            await api('DELETE', base);
            log.replaceChildren();
          },
          { confirm: '¿Borrar toda la conversación?' },
        ),
    ),
    log,
    h(
      'form',
      {
        class: 'ask',
        onsubmit: (event) => {
          event.preventDefault();
          const text = input.value.trim();
          input.value = '';
          if (text) send(text);
        },
      },
      icon('ai'),
      input,
      h('button', { type: 'submit', 'aria-label': 'Enviar' }, icon('send')),
    ),
  ];
}
async function memory(org, _id, { reload }) {
  const base = `/orgs/${org.id}/memories`;
  return [
    title('Memoria', 'Lo que has pedido al asistente que recuerde. Solo lo ves tú.'),
    stack(
      list(
        await get(base),
        (m) => [
          grow(m.text),
          small(day(m.createdAt)),
          action(
            'Olvidar',
            async () => {
              await api('DELETE', `${base}/${m.id}`);
              reload();
            },
            { kind: 'danger' },
          ),
        ],
        'Escribe en el asistente «recuerda que…» y aparecerá aquí.',
      ),
    ),
  ];
}

/** Tablero por columnas. Los botones hacen lo mismo que arrastrar, también con teclado. */
function board(columns, items, card, move) {
  return h(
    'div',
    { class: 'board' },
    columns.map(([id, name], index) => {
      const own = items.filter((item) => item.column === id);
      const column = h(
        'section',
        {
          class: 'column',
          'aria-label': name,
          ondragover: (event) => {
            event.preventDefault();
            column.classList.add('over');
          },
          ondragleave: () => column.classList.remove('over'),
          ondrop: (event) => {
            event.preventDefault();
            column.classList.remove('over');
            const item = items.find((x) => x.id === event.dataTransfer.getData('text'));
            if (item && item.column !== id)
              move(item.id, id).catch((error) => toast(error.message));
          },
        },
        h('h2', null, name, ' ', small(String(own.length))),
        own.map((item) =>
          h(
            'article',
            {
              class: 'ticket',
              draggable: 'true',
              ondragstart: (event) => event.dataTransfer.setData('text', item.id),
            },
            card(item),
            h(
              'div',
              { class: 'row' },
              index > 0 &&
                action(`← ${columns[index - 1][1]}`, () => move(item.id, columns[index - 1][0])),
              columns[index + 1] &&
                action(`${columns[index + 1][1]} →`, () => move(item.id, columns[index + 1][0])),
            ),
          ),
        ),
        own.length === 0 && h('p', { class: 'small muted' }, 'Vacía'),
      );
      return column;
    }),
  );
}
async function tasks(org, _id, { reload }) {
  const base = `/orgs/${org.id}`;
  const [items, projects] = await Promise.all([get(`${base}/tasks`), get(`${base}/projects`)]);
  const today = localDay();
  return [
    title('Tareas'),
    stack(
      form(
        [
          ['title', 'Qué hay que hacer'],
          ['dueOn', 'Para el', { type: 'date', optional: true }],
          [
            'projectId',
            'Proyecto',
            {
              optional: true,
              options: [
                ['', 'Ninguno'],
                ...projects.filter((p) => !p.closed).map((p) => [p.id, p.name]),
              ],
            },
          ],
        ],
        'Añadir',
        async (data) => {
          await api('POST', `${base}/tasks`, {
            title: data.title,
            dueOn: data.dueOn || undefined,
            projectId: data.projectId || undefined,
          });
          reload();
        },
        { inline: true },
      ),
      board(
        [
          ['todo', 'Por hacer'],
          ['doing', 'En marcha'],
          ['done', 'Hecha'],
        ],
        items.map((t) => ({ ...t, column: t.status })),
        (t) => [
          h('strong', null, t.title),
          h(
            'p',
            { class: 'small' },
            h('a', { href: `#/comentarios/task-${t.id}` }, 'Comentar'),
            ' ',
            t.project && [badge(t.project), ' '],
            t.dueOn &&
              h(
                'span',
                { class: t.dueOn < today && t.status !== 'done' ? 'late' : 'muted' },
                day(t.dueOn),
              ),
          ),
        ],
        async (id, status) => {
          await api('PATCH', `${base}/tasks/${id}`, { status });
          reload();
        },
      ),
    ),
  ];
}
async function projects(org, _id, { reload }) {
  const base = `/orgs/${org.id}/projects`;
  const all = await get(base);
  return [
    title('Proyectos', 'Agrupa tareas y mira cuánto falta.'),
    stack(
      form(
        [['name', 'Nombre del proyecto']],
        'Crear',
        async (data) => {
          await api('POST', base, data);
          reload();
        },
        { inline: true },
      ),
      all.length === 0
        ? empty('Crea el primero y asígnale tareas.')
        : h(
            'div',
            { class: 'cards' },
            all.map((p) =>
              panel(
                p.name,
                h('progress', {
                  class: 'bar',
                  max: p.total || 1,
                  value: p.done,
                  'aria-label': `Avance de ${p.name}`,
                }),
                h(
                  'p',
                  { class: 'small muted' },
                  p.total ? `${p.done} de ${p.total} tareas hechas` : 'Sin tareas todavía',
                ),
                h(
                  'div',
                  { class: 'row' },
                  p.closed && badge('Cerrado'),
                  action(p.closed ? 'Reabrir' : 'Cerrar', async () => {
                    await api('PATCH', `${base}/${p.id}`, { closed: !p.closed });
                    reload();
                  }),
                ),
              ),
            ),
          ),
    ),
  ];
}
async function courses(org, id, { go, reload }) {
  const base = `/orgs/${org.id}`;
  if (id) {
    const course = await get(`${base}/courses/${id}`);
    const lesson = (l, i) =>
      panel(
        `${i + 1}. ${l.title}`,
        l.passed && badge('Superada', 'good'),
        h('p', { class: 'prose' }, l.body),
        !l.passed &&
          h(
            'fieldset',
            null,
            h('legend', null, l.question),
            l.options.map((option, n) =>
              action(option, async () => {
                const { passed } = await api('POST', `${base}/lessons/${l.id}/answer`, {
                  option: n,
                });
                toast(passed ? '¡Correcto!' : 'No es esa. Repasa el texto y prueba otra vez.');
                if (passed) reload();
              }),
            ),
          ),
        !l.passed &&
          action('Dame una pista', async () => {
            const { text, discard } = await api('POST', `${base}/lessons/${l.id}/hint`);
            toast(
              [
                text
                  ? `Fíjate en esto: «${text}»`
                  : 'No encuentro una pista segura. Repasa el texto.',
                discard !== null && `No es «${l.options[discard]}».`,
              ]
                .filter(Boolean)
                .join(' '),
            );
          }),
      );
    return [
      title(course.title, course.summary),
      stack(
        course.lessons.map(lesson),
        h(
          'details',
          { class: 'panel' },
          h('summary', null, 'Añadir lección'),
          form(
            [
              ['title', 'Título'],
              ['body', 'Texto', { type: 'textarea', rows: 6 }],
              ['question', 'Pregunta'],
              [
                'options',
                'Respuestas, una por línea. La primera es la correcta',
                { type: 'textarea' },
              ],
            ],
            'Guardar lección',
            async (data) => {
              const [right, ...rest] = data.options
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean);
              const correct = Math.floor(Math.random() * (rest.length + 1));
              await api('POST', `${base}/courses/${id}/lessons`, {
                ...data,
                options: right ? rest.toSpliced(correct, 0, right) : [],
                correct,
              });
              reload();
            },
          ),
        ),
        h('a', { href: '#/cursos' }, 'Volver a los cursos'),
      ),
    ];
  }
  const all = await get(`${base}/courses`);
  return [
    title('Cursos', 'Enseña a tu equipo con lecciones cortas y una pregunta al final.'),
    stack(
      all.length === 0
        ? empty('Crea el primer curso aquí abajo.')
        : h(
            'div',
            { class: 'cards' },
            all.map((c) =>
              h(
                'a',
                { class: 'panel stat', href: `#/cursos/${c.id}` },
                icon('learn'),
                h('strong', null, c.title),
                small(c.summary),
                h('progress', {
                  class: 'bar',
                  max: c.lessons || 1,
                  value: c.passed,
                  'aria-label': 'Avance',
                }),
                small(`${c.passed} de ${c.lessons} lecciones`),
              ),
            ),
          ),
      panel(
        'Nuevo curso',
        form(
          [
            ['title', 'Título'],
            ['summary', 'De qué va', { optional: true }],
          ],
          'Crear curso',
          async (data) => go(`cursos/${(await api('POST', `${base}/courses`, data)).id}`),
        ),
      ),
    ),
  ];
}

async function contacts(org, _id, { reload }) {
  const base = `/orgs/${org.id}/contacts`;
  const draw = (items, none) =>
    list(
      items,
      (c) => [
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, c.name[0]),
        grow(
          h('strong', null, c.name),
          h('br'),
          small([c.phone, c.email, c.notes].filter(Boolean).join(' · ') || 'Sin datos de contacto'),
        ),
        badge(c.kind === 'client' ? 'Cliente' : 'Proveedor'),
        action(
          'Borrar',
          async () => {
            await api('DELETE', `${base}/${c.id}`);
            reload();
          },
          { kind: 'danger', confirm: `¿Borrar a «${c.name}»? No se puede deshacer.` },
        ),
      ],
      none,
    );
  const results = h('div', null, draw(await get(base), 'Añade el primer contacto aquí abajo.'));
  return [
    title('Clientes y proveedores'),
    stack(
      searchBox('Buscar por nombre, correo o teléfono', async (q) =>
        results.replaceChildren(
          draw(await get(`${base}?q=${encodeURIComponent(q)}`), 'Nadie coincide con la búsqueda.'),
        ),
      ),
      results,
      panel(
        'Nuevo contacto',
        form(
          [
            ['name', 'Nombre'],
            [
              'kind',
              'Tipo',
              {
                options: [
                  ['client', 'Cliente'],
                  ['supplier', 'Proveedor'],
                ],
              },
            ],
            ['email', 'Correo', { type: 'email', optional: true }],
            ['phone', 'Teléfono', { type: 'tel', optional: true }],
            ['notes', 'Notas', { optional: true }],
          ],
          'Guardar',
          async (data) => {
            await api('POST', base, data);
            reload();
          },
          { inline: true },
        ),
      ),
    ),
  ];
}
async function deals(org, _id, { reload }) {
  const base = `/orgs/${org.id}`;
  const [items, people] = await Promise.all([get(`${base}/deals`), get(`${base}/contacts`)]);
  const open = items
    .filter((d) => ['new', 'offer'].includes(d.stage))
    .reduce((sum, d) => sum + d.cents, 0);
  return [
    title('Ventas', `${euros(open)} en ventas abiertas`),
    stack(
      board(
        [
          ['new', 'Nueva'],
          ['offer', 'Oferta enviada'],
          ['won', 'Ganada'],
          ['lost', 'Perdida'],
        ],
        items.map((d) => ({ ...d, column: d.stage })),
        (d) => [
          h('strong', null, d.title),
          h('p', { class: 'small muted' }, [euros(d.cents), d.contact].filter(Boolean).join(' · ')),
        ],
        async (id, stage) => {
          await api('PATCH', `${base}/deals/${id}`, { stage });
          reload();
        },
      ),
      panel(
        'Nueva venta',
        form(
          [
            ['title', 'Qué se vende'],
            ['amount', 'Importe (€)', amount],
            [
              'contactId',
              'Cliente',
              { optional: true, options: [['', 'Ninguno'], ...people.map((p) => [p.id, p.name])] },
            ],
          ],
          'Añadir',
          async (data) => {
            await api('POST', `${base}/deals`, {
              title: data.title,
              cents: cents(data.amount),
              contactId: data.contactId || undefined,
            });
            reload();
          },
          { inline: true },
        ),
      ),
    ),
  ];
}

function chart(months) {
  const top = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const bar = (value, x, kind, name) => {
    const height = Math.max(value > 0 ? 2 : 0, (value / top) * 130);
    return svg(
      'rect',
      { x, y: 150 - height, width: 22, height, rx: 3, class: kind },
      svg('title', {}, `${name}: ${euros(value)}`),
    );
  };
  return h(
    'figure',
    { class: 'chart' },
    svg(
      'svg',
      {
        viewBox: '0 0 480 175',
        role: 'img',
        'aria-label': `Ingresos y gastos de seis meses. ${months.map((m) => `${m.month}: ${euros(m.income)} y ${euros(m.expense)}`).join('; ')}`,
      },
      svg('line', { x1: 0, x2: 480, y1: 150, y2: 150, class: 'axis' }),
      months.map((m, i) => [
        bar(m.income, i * 80 + 16, 'income', 'Ingresos'),
        bar(m.expense, i * 80 + 42, 'expense', 'Gastos'),
        svg(
          'text',
          { x: i * 80 + 40, y: 168, 'text-anchor': 'middle' },
          new Date(`${m.month}-02`).toLocaleDateString('es-ES', { month: 'short' }),
        ),
      ]),
    ),
    h(
      'figcaption',
      { class: 'small muted' },
      h('i', { class: 'income' }),
      'Ingresos ',
      h('i', { class: 'expense' }),
      'Gastos',
    ),
  );
}
async function finance(org, month, { go, reload }) {
  const base = `/orgs/${org.id}/finance`;
  const f = await get(`${base}${month ? `?month=${encodeURIComponent(month)}` : ''}`);
  const stat = (name, value, kind = '') =>
    h(
      'div',
      { class: 'panel stat' },
      h('span', { class: 'muted' }, name),
      h('strong', { class: `figure ${kind}` }, euros(value)),
    );
  return [
    h(
      'div',
      { class: 'row' },
      grow(
        title(
          'Finanzas',
          'Registro propio de ingresos y gastos. No mueve dinero ni sustituye a la contabilidad oficial.',
        ),
      ),
      h(
        'label',
        null,
        'Mes',
        h('input', {
          type: 'month',
          value: f.month,
          onchange: (event) => event.target.value && go(`finanzas/${event.target.value}`),
        }),
      ),
    ),
    stack(
      h(
        'div',
        { class: 'cards' },
        stat('Ingresos', f.income),
        stat('Gastos', f.expense),
        stat('Balance', f.balance, f.balance < 0 ? 'late' : ''),
      ),
      h(
        'div',
        { class: 'cards wide' },
        panel('Seis meses', chart(f.months)),
        panel(
          'Gasto por categoría',
          f.categories.length === 0
            ? h('p', { class: 'muted' }, 'Sin gastos este mes.')
            : f.categories.map((c) =>
                h(
                  'div',
                  { class: 'category' },
                  h(
                    'div',
                    { class: 'row' },
                    grow(c.category),
                    h(
                      'span',
                      { class: c.limit && c.cents > c.limit ? 'late' : '' },
                      euros(c.cents),
                    ),
                    c.limit && small(`de ${euros(c.limit)}`),
                  ),
                  h('progress', {
                    class: c.limit && c.cents > c.limit ? 'bar over' : 'bar',
                    max: c.limit ?? f.expense,
                    value: Math.min(c.cents, c.limit ?? f.expense),
                    'aria-label': c.category,
                  }),
                ),
              ),
          h(
            'details',
            null,
            h('summary', null, 'Poner un tope mensual'),
            form(
              [
                ['category', 'Categoría'],
                ['amount', 'Tope (€)', amount],
              ],
              'Guardar tope',
              async (data) => {
                await api('PUT', `${base}/limits`, {
                  category: data.category,
                  cents: cents(data.amount),
                });
                reload();
              },
            ),
          ),
        ),
      ),
      panel(
        'Apuntar',
        form(
          [
            [
              'kind',
              'Tipo',
              {
                options: [
                  ['expense', 'Gasto'],
                  ['income', 'Ingreso'],
                ],
              },
            ],
            ['concept', 'Concepto'],
            ['amount', 'Importe (€)', amount],
            ['category', 'Categoría', { optional: true }],
            ['day', 'Fecha', { type: 'date', value: localDay() }],
          ],
          'Guardar',
          async ({ amount: value, ...data }) => {
            await api('POST', base, { ...data, cents: cents(value) });
            reload();
          },
          { inline: true },
        ),
      ),
      list(
        f.movements,
        (m) => [
          small(day(m.day)),
          grow(m.concept, ' ', badge(m.category)),
          h('strong', { class: m.kind }, `${m.kind === 'income' ? '+' : '−'}${euros(m.cents)}`),
          action(
            'Borrar',
            async () => {
              await api('DELETE', `${base}/${m.id}`);
              reload();
            },
            { kind: 'danger', confirm: `¿Borrar «${m.concept}»? No se puede deshacer.` },
          ),
        ],
        'No hay movimientos este mes.',
      ),
    ),
  ];
}

export const workViews = {
  asistente: assistant,
  memoria: memory,
  tareas: tasks,
  proyectos: projects,
  cursos: courses,
  clientes: contacts,
  ventas: deals,
  finanzas: finance,
};
