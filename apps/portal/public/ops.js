import {
  action,
  api,
  day,
  empty,
  form,
  get,
  grow,
  h,
  list,
  moment,
  panel,
  small,
  stack,
  svgImage,
  title,
  toast,
} from './ui.js';

const badge = (text, kind = '') => h('span', { class: `tag ${kind}` }, text);
const names = {
  'task.created': 'Tarea nueva',
  'task.done': 'Tarea terminada',
  'note.created': 'Nota nueva',
  'appointment.created': 'Cita nueva',
  'contact.created': 'Cliente nuevo',
  'deal.created': 'Venta nueva',
  'deal.won': 'Venta ganada',
  'file.created': 'Archivo nuevo (menos la bóveda)',
  'record.created': 'Expediente nuevo',
  'repair.created': 'Reparación apuntada',
};
const events = Object.entries(names);
const drop = (path, reload, question, label = 'Borrar') =>
  action(
    label,
    async () => {
      await api('DELETE', path);
      reload();
    },
    { kind: 'danger', confirm: question },
  );
/** Formulario que guarda y vuelve a pintar la pantalla. */
const adder = (heading, fields, submit, path, reload, shape = (data) => data) =>
  panel(
    heading,
    form(fields, submit, async (data) => {
      await api('POST', path, shape(data));
      reload();
    }),
  );

const actions = { task: 'Crear una tarea', note: 'Crear una nota', notice: 'Avisarme' };
const periods = { hour: 'Cada hora', day: 'Cada día', week: 'Cada semana' };
const states = {
  waiting: ['Espera tu permiso', 'soon'],
  pending: ['En cola', ''],
  running: ['En marcha', ''],
  done: ['Hecho', 'good'],
  failed: ['Ha fallado', 'bad'],
  rejected: ['Rechazado', ''],
};
async function automations(org, _id, { reload }) {
  const base = `/orgs/${org.id}/automations`;
  const [rules, runs] = await Promise.all([get(base), get(`${base}/runs`)]);
  return [
    title(
      'Automatizaciones',
      'Cuando pase algo, que se haga otra cosa. Lo delicado te pide permiso.',
    ),
    stack(
      panel(
        'Tus reglas',
        list(
          rules,
          (r) => [
            grow(
              h('strong', null, r.name),
              h('br'),
              small(
                `${r.every ? periods[r.every] : names[r.trigger]}${r.contains ? ` con «${r.contains}»` : ''} → ${actions[r.action]}: ${r.text}`,
              ),
            ),
            r.approval && badge('Con permiso'),
            badge(r.enabled ? 'Encendida' : 'Apagada', r.enabled ? 'good' : ''),
            action(r.enabled ? 'Apagar' : 'Encender', async () => {
              await api('PATCH', `${base}/${r.id}`, { enabled: !r.enabled });
              reload();
            }),
            drop(`${base}/${r.id}`, reload, `¿Borrar la regla «${r.name}» y su historial?`),
          ],
          'Todavía no hay reglas.',
        ),
      ),
      panel(
        'Qué ha pasado',
        list(
          runs,
          (r) => [
            grow(r.text, h('br'), small(`${r.rule} · ${moment(r.at)}`, r.error && ` · ${r.error}`)),
            badge(...states[r.status]),
            r.status === 'waiting' &&
              [true, false].map((approve) =>
                action(
                  approve ? 'Permitir' : 'Rechazar',
                  async () => {
                    await api('POST', `${base}/runs/${r.id}/decision`, { approve });
                    reload();
                  },
                  { kind: approve ? '' : 'quiet' },
                ),
              ),
          ],
          'Aquí aparecerá cada vez que actúe una regla.',
        ),
      ),
      adder(
        'Nueva regla',
        [
          ['name', 'Nombre'],
          [
            'when',
            'Cuándo',
            { options: [...events, ...Object.entries(periods).map(([k, v]) => [`every:${k}`, v])] },
          ],
          ['contains', 'Solo si el título contiene', { optional: true }],
          ['action', 'Qué hacer', { options: Object.entries(actions) }],
          [
            'text',
            'Texto. {{titulo}} y {{fecha}} se rellenan solos',
            { value: 'Revisar: {{titulo}}' },
          ],
          ['approval', 'Pedirme permiso cada vez', { type: 'checkbox' }],
        ],
        'Crear regla',
        base,
        reload,
        ({ when, ...data }) => ({
          ...data,
          ...(when.startsWith('every:')
            ? { trigger: 'schedule', every: when.slice(6) }
            : { trigger: when }),
        }),
      ),
    ),
  ];
}

async function goals(org, _id, { reload }) {
  const base = `/orgs/${org.id}/goals`;
  const all = await get(base);
  return [
    title('Metas y hábitos', 'Solo los ves tú, tengas el puesto que tengas.'),
    stack(
      panel(
        'En marcha',
        list(
          all,
          (g) => [
            grow(
              h('strong', null, g.title),
              h('progress', {
                class: 'bar',
                max: g.target,
                value: Math.min(g.target, g.kind === 'habit' ? g.week : g.progress),
                'aria-label': `Avance de ${g.title}`,
              }),
              small(
                g.kind === 'habit'
                  ? `${g.week} de ${g.target} días esta semana · racha de ${g.streak}`
                  : `${g.progress} de ${g.target}`,
              ),
            ),
            g.kind === 'habit'
              ? g.today
                ? badge('Hoy, hecho', 'good')
                : action('Hecho hoy', async () => {
                    await api('POST', `${base}/${g.id}/mark`);
                    reload();
                  })
              : form(
                  [['progress', 'Llevo', { type: 'number', min: 0, value: g.progress }]],
                  'Guardar',
                  async (data) => {
                    await api('PATCH', `${base}/${g.id}`, data);
                    reload();
                  },
                  { inline: true },
                ),
            drop(`${base}/${g.id}`, reload, `¿Borrar «${g.title}»?`),
          ],
          'Empieza con una meta pequeña.',
        ),
      ),
      adder(
        'Nueva',
        [
          ['title', 'Qué quieres conseguir'],
          [
            'kind',
            'Tipo',
            {
              options: [
                ['habit', 'Hábito: días por semana'],
                ['goal', 'Meta: una cantidad'],
              ],
            },
          ],
          ['target', 'Objetivo', { type: 'number', min: 1, value: 3 }],
        ],
        'Añadir',
        base,
        reload,
      ),
    ),
  ];
}

const kinds = {
  task: 'tareas',
  project: 'proyectos',
  deal: 'ventas',
  record: 'expedientes',
  note: 'notas',
};
async function comments(org, argument = '', { reload }) {
  const [, kind, target] = /^(\w+)-(.+)$/.exec(argument) ?? [];
  const base = `/orgs/${org.id}/comments`;
  const all = await get(`${base}/${kind}/${target}`);
  return [
    title('Comentarios', 'Escribe @nombre para avisar a alguien.'),
    stack(
      panel(
        '',
        list(
          all,
          (c) => [
            grow(
              h('strong', null, c.author),
              ' ',
              small(moment(c.at)),
              h('p', { class: 'prose' }, c.body),
            ),
            c.mine && drop(`${base}/${c.id}`, reload, '¿Borrar tu comentario?'),
          ],
          'Nadie ha comentado todavía.',
        ),
      ),
      adder(
        '',
        [['body', 'Tu comentario', { type: 'textarea' }]],
        'Comentar',
        base,
        reload,
        (data) => ({
          ...data,
          kind,
          target,
        }),
      ),
      h('a', { href: `#/${kinds[kind]}` }, 'Volver'),
    ),
  ];
}

async function directs(org, id, { reload }) {
  const base = `/orgs/${org.id}/directs`;
  const people = await get(base);
  if (id) {
    const person = people.find((p) => p.id === id);
    const all = await get(`${base}/${id}`);
    return [
      title(person?.name ?? 'Ya no está en el equipo', 'Esta conversación solo la veis vosotros.'),
      stack(
        panel(
          '',
          list(
            all,
            (m) => [
              grow(h('p', { class: 'prose' }, m.body), small(moment(m.at))),
              m.mine && badge('Tú'),
            ],
            'Escribe el primer mensaje.',
          ),
        ),
        person &&
          adder('', [['body', 'Mensaje', { type: 'textarea' }]], 'Enviar', `${base}/${id}`, reload),
        h('a', { href: '#/privados' }, 'Volver'),
      ),
    ];
  }
  return [
    title('Mensajes privados', 'Ni quien administra la organización puede leerlos aquí.'),
    panel(
      'Tu equipo',
      list(
        people,
        (p) => [
          grow(h('a', { href: `#/privados/${p.id}` }, p.name)),
          p.unread > 0 && badge(`${p.unread} sin leer`, 'good'),
        ],
        'Invita a alguien desde Equipo para poder escribirle.',
      ),
    ),
  ];
}

const tickets = {
  open: ['Esperando', 'soon'],
  answered: ['Respondida', 'good'],
  closed: ['Cerrada', ''],
};
async function support(org, id, { me, reload, go }) {
  const base = `/orgs/${org.id}/support`;
  if (id) {
    const staff = id.startsWith('atender-');
    const path = staff ? `/admin/support/${id.slice(8)}` : `${base}/${id}`;
    const ticket = await get(path);
    return [
      title(ticket.subject),
      stack(
        badge(...tickets[ticket.status]),
        panel(
          '',
          list(ticket.messages, (m) => [
            grow(h('p', { class: 'prose' }, m.body), small(moment(m.at))),
            m.staff && badge('Soporte', 'good'),
          ]),
        ),
        ticket.status !== 'closed' &&
          adder(
            '',
            [['body', 'Mensaje', { type: 'textarea' }]],
            'Enviar',
            staff ? path : `${path}/messages`,
            reload,
          ),
        !staff &&
          ticket.status !== 'closed' &&
          action('Ya está resuelto', async () => {
            await api('POST', `${path}/close`);
            go('soporte');
          }),
        h('a', { href: '#/soporte' }, 'Volver'),
      ),
    ];
  }
  const [mine, waiting] = await Promise.all([get(base), me.isAdmin ? get('/admin/support') : []]);
  const table = (items, prefix) =>
    list(
      items,
      (t) => [
        grow(h('a', { href: `#/soporte/${prefix}${t.id}` }, t.subject)),
        small(day(t.at)),
        badge(...tickets[t.status]),
      ],
      'No hay consultas.',
    );
  return [
    title('Soporte', 'Tus consultas al equipo de ONE. Solo las veis tú y quien atiende.'),
    stack(
      me.isAdmin && panel('Por atender', table(waiting, 'atender-')),
      panel('Mis consultas', table(mine, '')),
      adder(
        'Nueva consulta',
        [
          ['subject', 'Asunto'],
          ['body', 'Qué ocurre. No escribas contraseñas', { type: 'textarea' }],
        ],
        'Enviar',
        base,
        reload,
      ),
    ),
  ];
}

async function topics(org, _id, { reload }) {
  const base = `/orgs/${org.id}/topics`;
  const { topics: all, links } = await get(base);
  const name = Object.fromEntries(all.map((t) => [t.id, t.name]));
  const options = all.map((t) => [t.id, t.name]);
  const answer = h('p', { 'aria-live': 'polite' });
  return [
    title('Temas', 'Ideas de tu equipo y cómo se relacionan.'),
    stack(
      panel(
        'Todos',
        list(
          all,
          (t) => [
            grow(
              h('strong', null, t.name),
              t.notes && [h('br'), small(t.notes)],
              links
                .filter((l) => l.from === t.id)
                .map((l) => [h('br'), small(`${l.label} → ${name[l.to]}`)]),
            ),
            drop(`${base}/${t.id}`, reload, `¿Borrar «${t.name}» y sus relaciones?`),
          ],
          'Añade el primer tema.',
        ),
      ),
      h(
        'div',
        { class: 'cards' },
        adder(
          'Nuevo tema',
          [
            ['name', 'Nombre'],
            ['notes', 'Notas', { type: 'textarea', optional: true }],
          ],
          'Añadir',
          base,
          reload,
        ),
        all.length > 1 &&
          adder(
            'Relacionar',
            [
              ['from', 'De', { options }],
              ['label', 'Relación', { placeholder: 'necesita, causa, incluye…' }],
              ['to', 'A', { options }],
            ],
            'Relacionar',
            `${base}/links`,
            reload,
          ),
        all.length > 1 &&
          panel(
            'Qué une dos temas',
            form(
              [
                ['from', 'De', { options }],
                ['to', 'A', { options }],
              ],
              'Buscar camino',
              async (data) => {
                const path = await get(`${base}/path?${new URLSearchParams(data)}`);
                answer.textContent = path.length ? path.join(' → ') : 'Nada los une todavía.';
              },
            ),
            answer,
          ),
      ),
    ),
  ];
}

async function sources(org, _id, { reload }) {
  const base = `/orgs/${org.id}/sources`;
  const all = await get(base);
  return [
    title('Fuentes', 'Tu bibliografía. Lo que falta se señala; nunca se inventa.'),
    stack(
      panel(
        'Bibliografía',
        list(
          all,
          (s) => [
            grow(
              s.citation,
              s.missing.length > 0 && [h('br'), small(`Falta: ${s.missing.join(', ')}`)],
              s.notes && h('p', { class: 'prose small' }, s.notes),
            ),
            drop(`${base}/${s.id}`, reload, `¿Borrar «${s.title}»?`),
          ],
          'Guarda aquí libros, artículos y páginas.',
        ),
        all.length > 0 &&
          action(
            'Copiar todo',
            () => navigator.clipboard.writeText(all.map((s) => s.citation).join('\n')),
            {
              done: 'Copiado.',
            },
          ),
      ),
      adder(
        'Nueva fuente',
        [
          ['title', 'Título'],
          ['authors', 'Autoría (Apellido, N.)', { optional: true }],
          ['year', 'Año', { type: 'number', optional: true }],
          ['publisher', 'Editorial o revista', { optional: true }],
          ['url', 'Enlace', { type: 'url', optional: true }],
          ['notes', 'Notas', { type: 'textarea', optional: true }],
        ],
        'Guardar',
        base,
        reload,
      ),
    ),
  ];
}

async function certificates(org, _id, { reload }) {
  const base = `/orgs/${org.id}/certificates`;
  const [all, courses] = await Promise.all([get(base), get(`/orgs/${org.id}/courses`)]);
  const ready = courses.filter((c) => c.lessons > 0 && c.passed === c.lessons);
  return [
    title('Certificados', 'Constancia interna de tu organización. No son títulos oficiales.'),
    stack(
      ready.length > 0 &&
        adder(
          'Pedir el mío',
          [['course', 'Curso terminado', { options: ready.map((c) => [c.id, c.title]) }]],
          'Crear certificado',
          base,
          reload,
        ),
      panel(
        'Emitidos',
        list(
          all,
          (c) => [
            grow(
              h('a', { href: `#/certificado/${c.id}` }, c.course),
              h('br'),
              small(`${c.person} · ${day(c.at)}`),
            ),
            c.revoked
              ? badge('Anulado', 'bad')
              : action(
                  'Anular',
                  async () => {
                    await api('POST', `${base}/${c.id}/revoke`);
                    reload();
                  },
                  { kind: 'danger', confirm: '¿Anular este certificado? No se puede deshacer.' },
                ),
          ],
          'Termina todas las lecciones de un curso para tener el tuyo.',
        ),
      ),
    ),
  ];
}
/** Lo puede abrir cualquiera que tenga el enlace. */
export async function certificate(id) {
  const c = await get(`/public/certificates/${encodeURIComponent(id)}`);
  return h(
    'div',
    { class: 'plate' },
    h(
      'div',
      null,
      badge(c.valid ? 'Válido' : 'Anulado', c.valid ? 'good' : 'bad'),
      h('h1', null, c.course),
      h('p', null, `${c.person} terminó este curso en ${c.organization}.`),
      h('p', { class: 'small muted' }, `${day(c.issuedAt)} · Código ${id}`),
      h('p', { class: 'small muted' }, 'Constancia interna. No es un título oficial.'),
    ),
  );
}

const origins = {
  own: 'Hecho por nosotros',
  ai: 'Hecho con IA',
  licensed: 'Con licencia',
  public: 'Dominio público',
};
async function assets(org, _id, { reload }) {
  const at = `/orgs/${org.id}`;
  const [all, brand] = await Promise.all([get(`${at}/assets`), get(`${at}/brand`)]);
  return [
    title('Recursos', 'De dónde sale cada pieza y qué licencia tiene.'),
    stack(
      panel(
        'Biblioteca',
        list(
          all,
          (a) => [
            grow(
              a.kind === 'presentation' || a.title.startsWith('3D: ')
                ? h(
                    'a',
                    {
                      href: `#/${a.kind === 'presentation' ? 'presentacion' : 'modelado'}/${a.id}`,
                    },
                    a.title,
                  )
                : h('strong', null, a.title),
              h('br'),
              small(`${a.author} · versión ${a.version}${a.license ? ` · ${a.license}` : ''}`),
            ),
            badge(origins[a.origin]),
            drop(`${at}/assets/${a.id}`, reload, `¿Borrar «${a.title}» y todas sus versiones?`),
          ],
          'Guarda una presentación o apunta un recurso.',
        ),
      ),
      h(
        'div',
        { class: 'cards' },
        adder(
          'Apuntar recurso',
          [
            ['title', 'Título'],
            [
              'kind',
              'Tipo',
              {
                options: [
                  ['image', 'Imagen'],
                  ['text', 'Texto'],
                  ['other', 'Otro'],
                ],
              },
            ],
            ['origin', 'Origen', { options: Object.entries(origins) }],
            ['license', 'Licencia', { optional: true }],
            ['author', 'Autoría', { optional: true }],
            ['body', 'Contenido, o dónde está guardado', { type: 'textarea' }],
          ],
          'Guardar',
          `${at}/assets`,
          reload,
        ),
        panel(
          'Marca de la organización',
          form(
            [
              ['main', 'Color principal', { type: 'color', value: brand?.main ?? '#1b2a41' }],
              ['accent', 'Color de acento', { type: 'color', value: brand?.accent ?? '#2f80ed' }],
              [
                'voice',
                'Cómo hablamos',
                { type: 'textarea', optional: true, value: brand?.voice ?? '' },
              ],
            ],
            'Guardar marca',
            async (data) => {
              await api('PUT', `${at}/brand`, data);
              toast('Marca guardada.');
            },
          ),
        ),
      ),
    ),
  ];
}

async function prompts(org, _id, { reload }) {
  const base = `/orgs/${org.id}/prompts`;
  const all = await get(base);
  const card = (p) => {
    const result = h('p', { class: 'prose', 'aria-live': 'polite' });
    const holes = [
      ...new Set([...p.body.matchAll(/\{\{\s*([\p{L}\p{N}_]+)\s*\}\}/gu)].map((m) => m[1])),
    ];
    return panel(
      p.name,
      h('p', { class: 'prose' }, p.body),
      small(`Versión ${p.version} de ${p.versions}`),
      form(
        holes.map((hole) => [hole, hole]),
        'Rellenar y copiar',
        async (data) => {
          const { text } = await api('POST', `${base}/${p.id}/fill`, data);
          result.textContent = text;
          await navigator.clipboard.writeText(text).catch(() => {});
        },
      ),
      result,
      h(
        'div',
        { class: 'row' },
        p.version > 1 &&
          action('Volver a la anterior', async () => {
            await api('POST', `${base}/${p.id}/use`, { version: p.version - 1 });
            reload();
          }),
        drop(`${base}/${p.id}`, reload, `¿Borrar «${p.name}» y sus versiones?`),
      ),
    );
  };
  return [
    title('Instrucciones', 'Textos que repites. Pon {{huecos}} y rellénalos al usarlos.'),
    stack(
      all.length === 0
        ? empty('Guarda la primera aquí abajo.')
        : h('div', { class: 'cards' }, all.map(card)),
      adder(
        'Guardar instrucción',
        [
          ['name', 'Nombre. Si ya existe, se guarda como versión nueva'],
          ['body', 'Texto', { type: 'textarea', rows: 6 }],
        ],
        'Guardar',
        base,
        reload,
      ),
    ),
  ];
}

async function analytics(org) {
  const rows = await get(`/orgs/${org.id}/analytics`);
  const totals = {};
  for (const { type, total } of rows) totals[type] = (totals[type] ?? 0) + total;
  const top = Object.entries(totals).sort(([, a], [, b]) => b - a);
  return [
    title('Analítica', 'Cuánto se ha creado en los últimos 30 días. No guarda quién.'),
    panel(
      'Por tipo',
      list(
        top,
        ([type, total]) => [
          grow(
            names[type],
            h('progress', {
              class: 'bar',
              max: top[0][1],
              value: total,
              'aria-label': names[type],
            }),
          ),
          h('strong', null, String(total)),
        ],
        'Aparecerá en cuanto el equipo empiece a crear cosas.',
      ),
    ),
  ];
}

const severities = { low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' };
const assetKinds = {
  web: 'Web',
  app: 'Aplicación',
  api: 'API',
  server: 'Servidor',
  database: 'Base de datos',
  storage: 'Almacenamiento',
  repository: 'Repositorio',
  account: 'Cuenta de un servicio',
  integration: 'Integración',
  agent: 'Agente de IA',
  device: 'Dispositivo',
};
const dataClasses = {
  public: 'Públicos',
  internal: 'Internos',
  confidential: 'Confidenciales',
  sensitive: 'Sensibles',
  critical: 'Críticos',
};
const assetStates = {
  vulnerable: ['Fallo grave abierto', 'bad'],
  partial: ['Con fallos menores', 'soon'],
  review: ['Toca revisarlo otra vez', 'soon'],
  unknown: ['Sin revisar', ''],
  reviewed: ['Revisado, sin fallos abiertos', 'good'],
};
async function shield(org, _id, { reload }) {
  const base = `/orgs/${org.id}/shield`;
  const [assets, findings] = await Promise.all([get(`${base}/assets`), get(`${base}/findings`)]);
  const open = findings.filter((f) => f.status === 'open');
  const send = (path) => async (data) => {
    await api('POST', `${base}/${path}`, data);
    reload();
  };
  const figure = (name, value) =>
    h(
      'div',
      { class: 'panel stat' },
      h('span', { class: 'muted' }, name),
      h('strong', { class: 'figure' }, String(value)),
    );
  return [
    title('ONE SHIELD', 'Qué hay que proteger, qué falla y con qué prueba se corrigió.'),
    stack(
      h(
        'div',
        { class: 'cards' },
        figure('Activos', assets.length),
        figure('Sin revisar', assets.filter((a) => a.state === 'unknown').length),
        figure('Fallos abiertos', open.length),
        figure('Graves', open.filter((f) => ['high', 'critical'].includes(f.severity)).length),
      ),
      assets.length === 0
        ? empty('Apunta lo primero que quieras proteger: tu web, tu correo, tu servidor…')
        : assets.map((a) =>
            panel(
              a.name,
              badge(...assetStates[a.state]),
              h(
                'p',
                { class: 'small muted' },
                `${assetKinds[a.kind]} · ${a.exposure === 'public' ? 'Abierto a internet' : 'Privado'} · Datos: ${dataClasses[a.data].toLowerCase()} · Responsable: ${a.owner}`,
              ),
              a.evidence && small(`Última revisión, ${moment(a.reviewedAt)}: ${a.evidence}`),
              h(
                'details',
                null,
                h('summary', null, 'Revisar'),
                form(
                  [['evidence', 'Qué has comprobado']],
                  'Marcar como revisado',
                  send(`assets/${a.id}/review`),
                ),
              ),
            ),
          ),
      adder(
        'Añadir activo',
        [
          ['name', 'Nombre'],
          ['kind', 'Tipo', { options: Object.entries(assetKinds) }],
          [
            'exposure',
            'Exposición',
            {
              options: [
                ['private', 'Privado'],
                ['public', 'Abierto a internet'],
              ],
            },
          ],
          ['data', 'Datos que guarda', { options: Object.entries(dataClasses) }],
        ],
        'Añadir',
        `${base}/assets`,
        reload,
      ),
      assets.length > 0 &&
        adder(
          'Apuntar un fallo',
          [
            ['asset', 'Activo', { options: assets.map((a) => [a.id, a.name]) }],
            ['title', 'Qué falla'],
            ['severity', 'Gravedad', { options: Object.entries(severities) }],
            ['source', 'Cómo se ha encontrado'],
          ],
          'Apuntar',
          `${base}/findings`,
          reload,
        ),
      findings.map((f) =>
        panel(
          f.title,
          badge(severities[f.severity], ['high', 'critical'].includes(f.severity) ? 'bad' : 'soon'),
          ' ',
          badge(
            { open: 'Abierto', fixed: 'Corregido', accepted: 'Riesgo aceptado' }[f.status],
            f.status === 'fixed' ? 'good' : '',
          ),
          h('p', { class: 'small muted' }, `${f.asset} · ${f.source} · ${moment(f.at)}`),
          f.evidence && h('p', { class: 'notice' }, f.evidence),
          f.status === 'open' &&
            form(
              [
                [
                  'status',
                  'Resultado',
                  {
                    options: [
                      ['fixed', 'Corregido'],
                      ['accepted', 'Aceptamos el riesgo'],
                    ],
                  },
                ],
                ['evidence', 'Prueba repetida o motivo'],
              ],
              'Cerrar',
              send(`findings/${f.id}/resolve`),
            ),
        ),
      ),
    ),
  ];
}
async function incidents(org, _id, { reload }) {
  const base = `/orgs/${org.id}/incidents`;
  const all = await get(base);
  const card = (i) =>
    panel(
      i.title,
      badge(severities[i.severity], ['high', 'critical'].includes(i.severity) ? 'bad' : 'soon'),
      ' ',
      badge(i.status === 'open' ? 'Abierta' : 'Cerrada', i.status === 'open' ? '' : 'good'),
      list(
        i.notes,
        (n) => [grow(n.body, h('br'), small(`${n.author} · ${moment(n.at)}`))],
        'Apunta lo que vas haciendo.',
      ),
      i.lesson && h('p', { class: 'notice' }, `Aprendido: ${i.lesson}`),
      i.status === 'open' && [
        form([['body', 'Qué se ha hecho']], 'Apuntar', async (data) => {
          await api('POST', `${base}/${i.id}/notes`, data);
          reload();
        }),
        form([['lesson', 'Qué hemos aprendido']], 'Cerrar incidencia', async (data) => {
          await api('POST', `${base}/${i.id}/close`, data);
          reload();
        }),
      ],
    );
  return [
    title('Incidencias', 'Qué pasó, qué se hizo y qué cambiar para que no se repita.'),
    stack(
      all.length === 0 ? empty('Ninguna incidencia apuntada.') : all.map(card),
      adder(
        'Abrir incidencia',
        [
          ['title', 'Qué ha pasado'],
          ['severity', 'Gravedad', { options: Object.entries(severities) }],
        ],
        'Abrir',
        base,
        reload,
      ),
    ),
  ];
}

async function developers(org, id, { reload }) {
  const base = `/orgs/${org.id}/webhooks`;
  if (id) {
    const all = await get(`${base}/${id}/deliveries`);
    return [
      title('Entregas'),
      stack(
        panel(
          '',
          list(
            all,
            (d) => [
              grow(
                names[d.type] ?? 'Prueba',
                h('br'),
                small(`${moment(d.at)} · ${d.attempts} intentos`),
              ),
              badge(
                d.status === 'done'
                  ? `Entregado (${d.response})`
                  : d.status === 'dead'
                    ? 'Perdido'
                    : 'En cola',
                { done: 'good', dead: 'bad' }[d.status],
              ),
              d.status === 'dead' &&
                action('Reintentar', async () => {
                  await api('POST', `${base}/deliveries/${d.id}/retry`);
                  reload();
                }),
            ],
            'Todavía no se ha enviado nada.',
          ),
        ),
        h('a', { href: '#/desarrollo' }, 'Volver'),
      ),
    ];
  }
  const [hooks, doc] = await Promise.all([get(base), get('/openapi.json')]);
  const shown = h('div');
  const tests = h('div');
  return [
    title('Desarrolladores', 'Conecta otros programas. Las claves solo leen.'),
    stack(
      panel(
        'API',
        list(Object.entries(doc.paths), ([path, { get: route }]) => [
          grow(route.summary),
          h('code', { class: 'mono small' }, path),
        ]),
        h(
          'p',
          null,
          h('a', { href: '#/ajustes' }, 'Crear una clave'),
          ' · ',
          h('a', { href: '/v1/openapi.json', target: '_blank' }, 'OpenAPI'),
          ' · ',
          h('a', { href: '/one-sdk.js', download: 'one-sdk.js' }, 'Cliente de JavaScript'),
        ),
        h(
          'pre',
          { class: 'mono small' },
          `import { One } from './one-sdk.js';\nconst one = new One({ url: '${location.origin}', key: process.env.ONE_KEY, organization: '${org.id}' });\nconsole.log(await one.tasks());`,
        ),
      ),
      panel(
        'Entorno de pruebas',
        h(
          'p',
          { class: 'small muted' },
          'Otra organización con datos inventados y su propia clave.',
        ),
        action('Crear entorno de pruebas', async () => {
          const { id: sandbox, secret } = await api('POST', '/sandbox');
          tests.replaceChildren(
            h(
              'p',
              { class: 'notice' },
              'Clave de pruebas. Cópiala ahora: no se vuelve a mostrar. ',
              h('code', { class: 'mono' }, secret),
              ' Organización: ',
              h('code', { class: 'mono' }, sandbox),
            ),
          );
        }),
        tests,
      ),
      panel(
        'Webhooks',
        h(
          'p',
          { class: 'small muted' },
          'Avisan a otro programa por https, con firma Standard Webhooks.',
        ),
        shown,
        list(
          hooks,
          (w) => [
            grow(
              h('a', { href: `#/desarrollo/${w.id}` }, w.url),
              h('br'),
              small(w.events.map((e) => names[e]).join(', ')),
            ),
            badge(w.enabled ? 'Encendido' : 'Apagado: no respondía', w.enabled ? 'good' : 'bad'),
            action('Probar', () => api('POST', `${base}/${w.id}/ping`), {
              done: 'Prueba en cola. Mira las entregas en unos segundos.',
            }),
            drop(`${base}/${w.id}`, reload, '¿Borrar este webhook y sus entregas?'),
          ],
          'No hay webhooks.',
        ),
        form(
          [
            ['url', 'Dirección https', { type: 'url' }],
            ...events.map(([event, label]) => [event, label, { type: 'checkbox' }]),
          ],
          'Añadir webhook',
          async ({ url, ...chosen }) => {
            const { secret } = await api('POST', base, { url, events: Object.keys(chosen) });
            shown.replaceChildren(
              h(
                'p',
                { class: 'notice' },
                'Clave de firma. Cópiala ahora: no se vuelve a mostrar. ',
                h('code', { class: 'mono' }, secret),
              ),
            );
          },
        ),
      ),
    ),
  ];
}

/** Panel de «Mi cuenta». */
export async function secondFactor(reload) {
  const { enabled, left } = await get('/me/second-factor');
  const password = [
    'password',
    'Tu contraseña',
    { type: 'password', autocomplete: 'current-password' },
  ];
  const box = h('div');
  if (enabled)
    box.append(
      h('p', null, badge('Activado', 'good'), ` Te quedan ${left} códigos de recuperación.`),
      form([password], 'Desactivar', async (data) => {
        await api('POST', '/me/second-factor/disable', data);
        toast('Segundo factor desactivado.');
        reload();
      }),
    );
  else
    box.append(
      h(
        'p',
        { class: 'small muted' },
        'Además de la contraseña, un código que cambia cada 30 segundos.',
      ),
      form([password], 'Activar', async (data) => {
        const { secret, svg } = await api('POST', '/me/second-factor', data);
        box.replaceChildren(
          h('p', null, 'Escanea el código con tu aplicación de códigos y escribe el que te dé.'),
          h('div', { class: 'qr' }, svgImage(svg, 'Código QR para la aplicación de códigos')),
          h(
            'p',
            { class: 'small' },
            'O escribe esta clave: ',
            h('code', { class: 'mono' }, secret),
          ),
          form(
            [
              [
                'code',
                'Código de 6 cifras',
                { inputmode: 'numeric', autocomplete: 'one-time-code' },
              ],
            ],
            'Confirmar',
            async (input) => {
              const { recoveryCodes } = await api('POST', '/me/second-factor/confirm', input);
              box.replaceChildren(
                h(
                  'p',
                  { class: 'notice' },
                  'Activado. Guarda estos códigos: cada uno sirve una vez si pierdes el teléfono.',
                ),
                h('pre', { class: 'mono' }, recoveryCodes.join('\n')),
              );
            },
          ),
        );
      }),
    );
  return panel('Segundo factor', box);
}

export const opsViews = {
  automatizaciones: automations,
  metas: goals,
  comentarios: comments,
  privados: directs,
  soporte: support,
  temas: topics,
  fuentes: sources,
  certificados: certificates,
  recursos: assets,
  instrucciones: prompts,
  analitica: analytics,
  shield,
  incidencias: incidents,
  desarrollo: developers,
};
