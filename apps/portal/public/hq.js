import { svg } from './icons.js';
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
  title,
  toast,
} from './ui.js';

const states = {
  running: 'Trabajando',
  waiting: 'Espera tu decisión',
  queued: 'En cola',
  idle: 'Al día',
  failed: 'Ha fallado',
  blocked: 'Bloqueado',
  offline: 'Necesita internet',
  paused: 'Apagado',
  unavailable: 'Falta un motor',
  completed: 'Hecho, sin verificar',
  verified: 'Verificado',
  cancelled: 'Cancelado',
};
const tone = { verified: 'good', idle: 'good', running: 'good', failed: 'bad', blocked: 'bad' };
const tag = (status) =>
  h(
    'span',
    { class: `tag ${tone[status] ?? (status === 'waiting' ? 'soon' : '')}` },
    states[status],
  );
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const agentLink = (names, id) => h('a', { href: `#/oficina/${id}` }, names.get(id) ?? id);
const base = (org) => `/orgs/${org.id}/agents`;
const names = (office) => new Map(office.agents.map((a) => [a.id, a.name]));

/** Vuelve a preguntar al servidor solo mientras la pantalla se ve. */
function live(node, refresh) {
  let first = true;
  const step = async () => {
    if (!first && !node.isConnected) return;
    first = false;
    if (!document.hidden) await refresh().catch(() => {});
    setTimeout(step, 4000);
  };
  setTimeout(step, 4000);
}

/** Mesa vista desde arriba. La pantalla se enciende y se mueve solo con trabajo real. */
function desk(agent) {
  return h(
    'a',
    { class: 'seat', href: `#/oficina/${agent.id}`, 'data-id': agent.id },
    svg(
      'svg',
      { viewBox: '0 0 48 44', 'aria-hidden': 'true' },
      svg('rect', { class: 'table', x: 3, y: 4, width: 42, height: 20, rx: 3 }),
      svg('rect', { class: 'screen', x: 14, y: 8, width: 20, height: 4, rx: 1.5 }),
      svg('rect', { class: 'keys', x: 17, y: 16, width: 14, height: 4, rx: 1 }),
      svg('path', { class: 'body', d: 'M13 40a11 9 0 0 1 22 0z' }),
      svg('circle', { class: 'head', cx: 24, cy: 31, r: 5.5 }),
    ),
    h('span', null, agent.name),
  );
}
const isFresh = (agent) => agent.lastAt && Date.now() - new Date(agent.lastAt) < 12_000;
function paint(root, office) {
  for (const agent of office.agents)
    for (const node of root.querySelectorAll(`[data-id="${agent.id}"]`)) {
      node.dataset.status = agent.status;
      node.classList.toggle('fresh', Boolean(isFresh(agent)));
      const text = `${agent.name}: ${states[agent.status]}${agent.task ? `, ${agent.task}` : ''}`;
      node.setAttribute('aria-label', text);
      node.title = text;
    }
  const { metrics: m, settings: s } = office;
  const values = {
    working: office.agents.filter((a) => a.status === 'running').length,
    queued: m.queued,
    waiting: m.waiting,
    findings: m.findings,
    runs: `${m.runsToday} / ${s.dailyRuns}`,
    web: s.web ? `${m.requestsToday} / ${s.dailyRequests}` : 'Apagado',
  };
  for (const [key, value] of Object.entries(values)) {
    const node = root.querySelector(`[data-metric="${key}"]`);
    if (node) node.textContent = String(value);
  }
}
const metric = (key, label, href) =>
  h(
    'a',
    { class: 'stat', href: `#/${href}` },
    h('b', { 'data-metric': key }, '…'),
    h('span', null, label),
  );

const switchOn = (org, { reload }) =>
  action(
    'Encender los agentes',
    async () => {
      await api('PUT', base(org), { enabled: true });
      await reload();
    },
    {
      kind: '',
      confirm:
        'Empezarán 10 agentes. Leerán los datos de esta organización con tus permisos, sin salir a internet, y no cambiarán nada sin tu sí. ¿Encender?',
    },
  );

function decisions(org, waiting, who, reload) {
  const decide = (task, approve) => async () => {
    await api('POST', `${base(org)}/tasks/${task.id}/decision`, { approve });
    toast(approve ? 'Aprobado. Lo harán enseguida.' : 'Rechazado.');
    await reload();
  };
  return list(
    waiting,
    (t) => [
      grow(t.title, h('br'), small('Crear esta tarea en tu tablero · ', agentLink(who, t.agent))),
      h(
        'span',
        { class: 'row' },
        action('Aprobar', decide(t, true), { kind: '' }),
        action('Rechazar', decide(t, false)),
      ),
    ],
    'Nada espera tu decisión.',
  );
}

async function office(org, id, tools) {
  if (id) return id.startsWith('ONE-') ? profile(org, id, tools) : office(org, '', tools);
  const [data, waiting] = await Promise.all([
    get(base(org)),
    get(`${base(org)}/tasks?status=waiting`),
  ]);
  const who = names(data);
  const room = (department) => {
    const team = data.agents.filter((a) => a.department === department.id);
    const able = team.filter((a) => a.status !== 'unavailable');
    const active = team.filter((a) => a.state === 'active').length;
    return h(
      'section',
      { class: `room ${department.id === 'ONE-CENTRAL' ? 'central' : ''}` },
      h(
        'header',
        null,
        h('h2', null, department.name),
        small(`${active} de ${able.length} encendidos`),
      ),
      h('div', { class: 'desks' }, team.map(desk)),
      data.settings.enabled &&
        h(
          'div',
          { class: 'row' },
          active < able.length
            ? action('Encender', async () => {
                const { unavailable } = await api('PUT', `${base(org)}/${department.id}/state`, {
                  state: 'active',
                });
                toast(
                  unavailable
                    ? `Encendidos. ${plural(unavailable, 'agente espera', 'agentes esperan')} un motor que aún no existe.`
                    : 'Encendidos.',
                );
                await tools.reload();
              })
            : action('Pausar', async () => {
                await api('PUT', `${base(org)}/${department.id}/state`, { state: 'paused' });
                await tools.reload();
              }),
          action(
            'Revisar ahora',
            async () => {
              await api('POST', `${base(org)}/${department.id}/review`);
            },
            { done: 'En marcha: el responsable hará un informe al terminar.' },
          ),
        ),
    );
  };
  const floor = h(
    'div',
    { class: 'floor' },
    room(data.departments[0]),
    h(
      'section',
      { class: 'room meeting' },
      h('header', null, h('h2', null, 'Sala de decisiones')),
      decisions(org, waiting, who, tools.reload),
    ),
    data.departments.slice(1).map(room),
  );
  const root = h(
    'div',
    { class: 'stack hq' },
    h(
      'div',
      { class: 'tiles' },
      metric('working', 'Trabajando ahora', 'encargos'),
      metric('queued', 'En cola', 'encargos'),
      metric('waiting', 'Esperan tu sí', 'oficina'),
      metric('findings', 'Hallazgos por mirar', 'hallazgos'),
      metric('runs', 'Trabajos hoy', 'control'),
      metric('web', 'Consultas a internet hoy', 'control'),
    ),
    floor,
    h(
      'p',
      { class: 'legend small muted' },
      ['running', 'waiting', 'queued', 'idle', 'failed', 'offline', 'paused', 'unavailable'].map(
        (s) => h('span', { 'data-status': s }, h('i'), states[s]),
      ),
    ),
  );
  paint(root, data);
  live(root, async () => paint(root, await get(base(org))));
  return [
    h(
      'div',
      { class: 'row' },
      title('Oficina', 'Cada mesa muestra el estado real del agente en el servidor.'),
      !data.settings.enabled && switchOn(org, tools),
    ),
    !data.settings.enabled &&
      h('p', { class: 'notice' }, 'Los agentes están apagados: no leen nada ni gastan nada.'),
    root,
  ];
}

const taskLine = (org, who, reload) => (t) => [
  h(
    'details',
    { class: 'grow' },
    h(
      'summary',
      null,
      t.title,
      ' ',
      tag(t.status),
      h('br'),
      small(who.get(t.agent) ?? t.agent, ' · ', moment(t.finishedAt ?? t.createdAt)),
    ),
    t.summary && h('p', { class: 'prewrap' }, t.summary),
    t.evidence.length > 0 &&
      h(
        'ul',
        { class: 'small' },
        t.evidence.map((e) => h('li', null, e)),
      ),
    h('p', null, h('a', { href: `#/oficina/${t.agent}` }, 'Ver al agente')),
  ),
  ['queued', 'running'].includes(t.status) &&
    action('Cancelar', async () => {
      await api('DELETE', `${base(org)}/tasks/${t.id}`);
      await reload();
    }),
  t.status === 'failed' &&
    action('Reintentar', async () => {
      await api('POST', `${base(org)}/tasks/${t.id}/retry`);
      await reload();
    }),
];

async function profile(org, id, { reload }) {
  const a = await get(`${base(org)}/${encodeURIComponent(id)}`);
  const facts = [
    ['Estado', tag(a.live.status)],
    ['Identificador', h('span', { class: 'mono' }, a.id)],
    [
      'Horario',
      a.schedule ? `Cada ${plural(a.schedule.everyHours, 'hora', 'horas')}` : 'Sin horario',
    ],
    ['Próximo turno', a.live.nextAt ? moment(a.live.nextAt) : 'Ninguno'],
    ['Trabajos hechos', `${a.live.done}, con ${plural(a.live.failed, 'fallo', 'fallos')}`],
    ['Tiempo medio', a.live.done ? `${a.live.ms} ms` : 'Sin datos'],
    [
      'Internet',
      ['Sin acceso', 'Solo buscar', 'Buscar y leer fuentes', 'Buscar y fuentes especializadas'][
        a.webLevel
      ],
    ],
    ['Límites', `${a.timeoutSeconds} segundos y ${a.maxAttempts} intentos por trabajo`],
  ];
  return [
    h('p', null, h('a', { href: '#/oficina' }, '← Oficina')),
    title(a.name, `${a.mission}.`),
    a.needs && h('p', { class: 'notice' }, `Todavía no puede trabajar. Le falta: ${a.needs}.`),
    h(
      'div',
      { class: 'row' },
      a.schedule &&
        action('Trabajar ahora', async () => {
          await api('POST', `${base(org)}/${id}/run`);
          toast('En cola.');
          setTimeout(reload, 6000);
        }),
      a.schedule &&
        action(a.live.state === 'active' ? 'Pausar' : 'Encender', async () => {
          await api('PUT', `${base(org)}/${id}/state`, {
            state: a.live.state === 'active' ? 'paused' : 'active',
          });
          await reload();
        }),
    ),
    panel(
      'Ficha',
      h(
        'dl',
        { class: 'facts' },
        facts.map(([name, value]) => [h('dt', null, name), h('dd', null, value)]),
      ),
    ),
    panel('Instrucciones', h('p', { class: 'prewrap' }, a.instructions)),
    panel(
      'Herramientas',
      list(
        a.tools,
        (t) => [
          grow(t.does),
          small(
            { read: 'Solo lee', web: 'Sale a internet', write: 'Pide permiso', model: 'Borrador' }[
              t.risk
            ],
          ),
        ],
        'Ninguna todavía.',
      ),
      a.follows && h('p', { class: 'small' }, `Sigue: ${a.follows.title}`),
    ),
    panel(
      'Trabajos',
      list(a.tasks, taskLine(org, new Map([[a.id, a.name]]), reload), 'Aún no ha hecho nada.'),
    ),
  ];
}

async function tasks(org, filter, { reload, go }) {
  const [data, items] = await Promise.all([
    get(base(org)),
    get(`${base(org)}/tasks${filter ? `?status=${encodeURIComponent(filter)}` : ''}`),
  ]);
  return [
    title('Trabajos', 'Pide algo y lo hará el agente que tenga la herramienta adecuada.'),
    data.settings.enabled
      ? panel(
          'Nuevo encargo',
          form(
            [
              [
                'title',
                'Qué necesitas',
                { maxlength: 200, placeholder: 'Investiga robots aspiradores' },
              ],
              [
                'department',
                'Quién',
                {
                  optional: true,
                  options: [
                    ['', 'El más adecuado'],
                    ...data.departments.map((d) => [d.id, d.name]),
                  ],
                },
              ],
              ['urgent', 'Es urgente', { type: 'checkbox' }],
            ],
            'Encargar',
            async (input) => {
              const task = await api('POST', `${base(org)}/tasks`, {
                title: input.title,
                urgent: Boolean(input.urgent),
                ...(input.department ? { department: input.department } : {}),
              });
              toast(
                task.status === 'blocked'
                  ? task.reason
                  : `Se lo queda: ${names(data).get(task.agent)}`,
              );
              await reload();
            },
          ),
        )
      : h('p', null, switchOn(org, { reload })),
    panel(
      'Registro',
      h(
        'label',
        null,
        'Mostrar',
        h(
          'select',
          { onchange: (e) => go(e.target.value ? `encargos/${e.target.value}` : 'encargos') },
          ['', 'running', 'queued', 'waiting', 'failed', 'blocked', 'verified', 'cancelled'].map(
            (s) => h('option', { value: s, selected: s === (filter ?? '') }, states[s] ?? 'Todos'),
          ),
        ),
      ),
      list(items, taskLine(org, names(data), reload), 'No hay trabajos.'),
    ),
  ];
}

async function findings(org, _id, { reload }) {
  const [data, items] = await Promise.all([get(base(org)), get(`${base(org)}/findings`)]);
  const who = names(data);
  const line = (f) => [
    grow(
      f.href ? h('a', { href: `#/${f.href}` }, f.title) : f.title,
      ' ',
      f.severity === 'high' && h('span', { class: 'tag bad' }, 'Importante'),
      f.task && h('span', { class: 'tag' }, 'Con tarea propuesta'),
      h('br'),
      f.detail && small(f.detail, h('br')),
      small(
        agentLink(who, f.agent),
        ' · ',
        moment(f.lastAt),
        f.seen > 1 && ` · visto ${f.seen} veces`,
      ),
    ),
    action('Descartar', async () => {
      await api('DELETE', `${base(org)}/findings/${f.id}`);
      await reload();
    }),
  ];
  const important = items.filter((f) => f.severity !== 'info');
  return [
    title('Hallazgos', 'Se cierran solos cuando el problema desaparece.'),
    panel('Por mirar', list(important, line, 'Nada importante ahora mismo.')),
    panel(
      'Para tu información',
      list(
        items.filter((f) => f.severity === 'info'),
        line,
        'Sin novedades.',
      ),
    ),
  ];
}

async function research(org, _id, { reload }) {
  const [data, sources, feeds] = await Promise.all([
    get(base(org)),
    get(`${base(org)}/sources`),
    get(`${base(org)}/feeds`),
  ]);
  const who = names(data);
  const levels = { A: 'Oficial o académica', B: 'Contrastar', C: 'Sin valorar' };
  return [
    title(
      'Investigación',
      'Fuentes públicas con su fecha y su fiabilidad. Nada sale de tu empresa.',
    ),
    !data.settings.web &&
      h(
        'p',
        { class: 'notice' },
        'Los agentes no salen a internet. Puedes permitirlo en ',
        h('a', { href: '#/control' }, 'Control'),
        '.',
      ),
    data.settings.web &&
      panel(
        'Investigar un tema',
        form(
          [['topic', 'Tema', { maxlength: 150 }]],
          'Investigar',
          async ({ topic }) => {
            await api('POST', `${base(org)}/tasks`, { title: `Investiga ${topic}` });
            toast('En marcha. Los resultados aparecerán aquí.');
            setTimeout(reload, 7000);
          },
          { inline: true },
        ),
        small('El tema se envía al buscador: no escribas datos privados.'),
      ),
    panel(
      'Fuentes guardadas',
      list(
        sources,
        (s) => [
          grow(
            h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title),
            ' ',
            s.suspicious && h('span', { class: 'tag bad' }, 'Sospechosa'),
            s.alive === false && h('span', { class: 'tag bad' }, 'Enlace roto'),
            h('br'),
            small(
              s.publishedAt ? `Publicado: ${day(s.publishedAt)}` : 'Sin fecha de publicación',
              ` · ${levels[s.level]} · `,
              agentLink(who, s.agent),
            ),
          ),
        ],
        'Todavía no hay fuentes.',
      ),
    ),
    panel(
      'Fuentes que se siguen',
      form(
        [
          ['title', 'Nombre', { maxlength: 100 }],
          ['url', 'Dirección del canal RSS o Atom', { type: 'url', placeholder: 'https://' }],
          [
            'agent',
            'Agente',
            {
              options: feeds.filter((f) => !f.own).map((f) => [f.agent, who.get(f.agent)]),
            },
          ],
        ],
        'Añadir',
        async (input) => {
          await api('POST', `${base(org)}/feeds`, input);
          await reload();
        },
        { inline: true },
      ),
      list(
        feeds,
        (f) => [
          grow(f.title, h('br'), small(agentLink(who, f.agent))),
          f.own &&
            action('Quitar', async () => {
              await api('DELETE', `${base(org)}/feeds/${f.id}`);
              await reload();
            }),
        ],
        '',
      ),
    ),
  ];
}

async function control(org, _id, tools) {
  const [data, events] = await Promise.all([get(base(org)), get(`${base(org)}/activity`)]);
  const { settings: s, metrics: m } = data;
  const who = names(data);
  const save = async (input) => {
    await api('PUT', base(org), input);
    await tools.reload();
  };
  const all = (state) => async () => {
    const { changed, unavailable } = await api('PUT', `${base(org)}/all/state`, { state });
    toast(
      state === 'active'
        ? `${changed} encendidos. ${unavailable} esperan un motor que aún no existe.`
        : 'Todos en pausa.',
    );
    await tools.reload();
  };
  const verbs = {
    'task.created': 'Trabajo creado',
    'task.started': 'Empieza',
    'task.verified': 'Verificado',
    'task.completed': 'Hecho, sin verificar',
    'task.waiting': 'Pide permiso',
    'task.blocked': 'Bloqueado',
    'task.failed': 'Ha fallado',
    'task.retry': 'Lo reintentará',
    'task.recovered': 'Recuperado',
    'task.approved': 'Aprobado por ti',
    'task.rejected': 'Rechazado por ti',
    'task.cancelled': 'Cancelado',
    'finding.new': 'Hallazgo',
    'policy.denied': 'Uso denegado',
    'limit.reached': 'Límite diario',
    'agent.active': 'Encendido',
    'agent.paused': 'En pausa',
    settings: 'Ajustes',
  };
  return [
    title('Control', 'Enciende, limita o para a los agentes.'),
    panel(
      'Funcionamiento',
      h(
        'ul',
        { class: 'list' },
        h(
          'li',
          null,
          grow(
            'Agentes ',
            h(
              'span',
              { class: `tag ${s.enabled ? 'good' : ''}` },
              s.enabled ? 'Encendidos' : 'Apagados',
            ),
            h('br'),
            small(
              s.workedAt
                ? `Última señal del motor: ${moment(s.workedAt)}`
                : 'El motor aún no ha trabajado aquí.',
            ),
          ),
          s.enabled
            ? action('Parar todo', () => save({ enabled: false }), {
                done: 'Parado. No empezará ningún trabajo nuevo.',
              })
            : switchOn(org, tools),
        ),
        h(
          'li',
          null,
          grow(
            'Internet ',
            h('span', { class: `tag ${s.web ? 'good' : ''}` }, s.web ? 'Permitido' : 'Apagado'),
            h('br'),
            small('Solo lectura de fuentes públicas. Nunca envían datos de tu empresa.'),
          ),
          s.web
            ? action('Apagar', () => save({ web: false }))
            : action('Permitir', () => save({ web: true }), {
                confirm:
                  'Los agentes consultarán fuentes públicas y buscadores gratuitos. El texto de tus búsquedas saldrá de este ordenador. ¿Permitir?',
              }),
        ),
        s.enabled &&
          h(
            'li',
            null,
            grow(
              'Toda la plantilla',
              h('br'),
              small('También puedes ir departamento a departamento.'),
            ),
            h(
              'span',
              { class: 'row' },
              action('Encender todos', all('active')),
              action('Pausar todos', all('paused')),
            ),
          ),
      ),
    ),
    panel(
      'Límites por día',
      form(
        [
          ['dailyRuns', 'Trabajos', { type: 'number', min: 1, max: 2000, value: s.dailyRuns }],
          [
            'dailyRequests',
            'Consultas a internet',
            { type: 'number', min: 0, max: 500, value: s.dailyRequests },
          ],
        ],
        'Guardar',
        async (input) => {
          await save({
            dailyRuns: Number(input.dailyRuns),
            dailyRequests: Number(input.dailyRequests),
          });
          toast('Límites guardados.');
        },
        { inline: true },
      ),
      small(
        `Hoy: ${m.runsToday} trabajos, ${m.requestsToday} consultas a internet, ${m.paidToday} a buscadores de pago y ${m.modelToday} al modelo local.`,
      ),
    ),
    panel(
      'Conexiones',
      list(
        [
          ...data.providers,
          { name: 'Modelo de lenguaje local (Ollama)', ready: data.model, paid: false },
        ],
        (p) => [
          grow(p.name),
          h(
            'span',
            { class: `tag ${p.ready ? 'good' : ''}` },
            p.ready ? 'Lista' : 'Sin configurar',
          ),
        ],
        '',
      ),
    ),
    panel(
      'Actividad',
      events.length === 0
        ? empty('Sin actividad.')
        : list(
            events,
            (e) => [
              grow(
                `${verbs[e.type] ?? e.type}: ${e.body}`,
                h('br'),
                small(agentLink(who, e.agent)),
              ),
              small(moment(e.at)),
            ],
            '',
          ),
      small('Este registro no se puede cambiar desde la aplicación. Se borra a los 90 días.'),
    ),
  ];
}

export const hqViews = {
  oficina: office,
  encargos: tasks,
  hallazgos: findings,
  investigacion: research,
  control,
};
