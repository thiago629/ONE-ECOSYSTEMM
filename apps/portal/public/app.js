import { action, api, form, get, h, toast } from './ui.js';
import { publicRobot, publicShare, views } from './views.js';

const root = document.getElementById('root');
const personal = [
  ['robots', 'Mis robots'],
  ['avisos', 'Avisos'],
  ['cuenta', 'Mi cuenta'],
];
const work = [
  ['taller', 'Robots del taller'],
  ['archivos', 'Archivos'],
  ['expedientes', 'Expedientes'],
  ['tareas', 'Tareas'],
  ['notas', 'Notas'],
  ['agenda', 'Agenda'],
  ['mensajes', 'Mensajes'],
  ['asistente', 'Asistente'],
  ['estudio', 'Tarjetas de estudio'],
  ['diseno', 'Diseño'],
  ['equipo', 'Equipo'],
  ['ajustes', 'Plan y ajustes'],
];
let me = null;
let turn = 0;

const currentOrg = () => {
  const saved = localStorage.getItem('org');
  return me.organizations.find((o) => o.id === saved) ?? me.organizations[0];
};
const go = (path) => {
  if (location.hash === `#/${path}`) render();
  else location.hash = `/${path}`;
};

function shell(page, content) {
  const org = currentOrg();
  const link = ([id, label]) =>
    h(
      'a',
      { href: `#/${id}`, 'aria-current': id === page ? 'page' : null },
      id === 'avisos' && me.unread ? `${label} (${me.unread})` : label,
    );
  const side = h(
    'div',
    { class: 'side' },
    h(
      'div',
      { class: 'top' },
      h('a', { class: 'brand', href: '/' }, 'ONE'),
      h(
        'button',
        {
          class: 'menu quiet',
          type: 'button',
          'aria-expanded': 'false',
          onclick: (event) =>
            event.currentTarget.setAttribute(
              'aria-expanded',
              String(side.classList.toggle('open')),
            ),
        },
        'Menú',
      ),
    ),
    h(
      'nav',
      { 'aria-label': 'Principal' },
      personal.map(link),
      h('h2', null, 'Organización'),
      org &&
        h(
          'select',
          {
            'aria-label': 'Organización',
            onchange: (event) => {
              localStorage.setItem('org', event.target.value);
              render();
            },
          },
          me.organizations.map((o) =>
            h('option', { value: o.id, selected: o.id === org.id }, o.name),
          ),
        ),
      org ? work.map(link) : null,
      link(['nueva', org ? 'Crear otra' : 'Crear organización']),
      me.isAdmin && link(['admin', 'Administración']),
      action('Salir', async () => {
        await api('POST', '/auth/logout');
        me = null;
        location.hash = '';
        render();
      }),
    ),
  );
  return h(
    'div',
    { class: 'shell' },
    h(
      'a',
      {
        class: 'skip',
        href: '#contenido',
        onclick: (e) => {
          e.preventDefault();
          content.focus();
        },
      },
      'Ir al contenido',
    ),
    side,
    content,
  );
}

const center = (...children) =>
  h(
    'main',
    { class: 'center' },
    h('p', null, h('a', { class: 'brand', href: '/' }, 'ONE')),
    children,
  );
const email = ['email', 'Correo', { type: 'email', autocomplete: 'email' }];
const newPassword = [
  'password',
  'Contraseña (12 caracteres o más)',
  { type: 'password', minlength: 12, autocomplete: 'new-password' },
];
const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? ' En este ordenador no se envían correos: el enlace se abre solo o queda en la carpeta «correo» de los datos.'
  : '';

const doors = {
  entrar: () =>
    center(
      h('h1', null, 'Entrar'),
      form(
        [email, ['password', 'Contraseña', { type: 'password', autocomplete: 'current-password' }]],
        'Entrar',
        async (data) => {
          const { deletionCanceled } = await api('POST', '/auth/login', data);
          if (deletionCanceled) toast('Hemos cancelado el borrado de tu cuenta.');
          if (/^#\/(entrar|crear|olvido|verificar|recuperar)/.test(location.hash)) go('robots');
          else await render();
        },
      ),
      h(
        'p',
        null,
        h('a', { href: '#/crear' }, 'Crear cuenta'),
        ' · ',
        h('a', { href: '#/olvido' }, 'He olvidado la contraseña'),
      ),
    ),
  crear: () =>
    center(
      h('h1', null, 'Crear cuenta'),
      form(
        [['name', 'Nombre', { autocomplete: 'name' }], email, newPassword],
        'Crear cuenta',
        async (data, node) => {
          await api('POST', '/auth/register', data);
          node.replaceWith(
            h(
              'p',
              { class: 'notice' },
              `Abre el enlace que hemos preparado para ${data.email}.${local}`,
            ),
          );
        },
      ),
      h('p', null, h('a', { href: '#/entrar' }, 'Ya tengo cuenta')),
    ),
  olvido: () =>
    center(
      h('h1', null, 'Recuperar la cuenta'),
      form([email], 'Pedir enlace', async (data, node) => {
        await api('POST', '/auth/recovery', data);
        node.replaceWith(
          h(
            'p',
            { class: 'notice' },
            `Si hay una cuenta con ese correo, recibirá un enlace.${local}`,
          ),
        );
      }),
      h('p', null, h('a', { href: '#/entrar' }, 'Volver')),
    ),
  verificar: (token) =>
    center(
      h('h1', null, 'Confirmar tu correo'),
      form([], 'Confirmar', async () => {
        await api('POST', '/auth/verify', { token });
        toast('Correo confirmado. Ya puedes entrar.');
        go('entrar');
      }),
    ),
  recuperar: (token) =>
    center(
      h('h1', null, 'Nueva contraseña'),
      form([newPassword], 'Guardar', async ({ password }) => {
        await api('POST', '/auth/recover', { token, password });
        toast('Contraseña cambiada. Entra con la nueva.');
        go('entrar');
      }),
    ),
};

const extra = {
  nueva: async () => [
    h('h1', null, 'Crear organización'),
    h('p', null, 'Para un taller, una tienda o un equipo. Podrás invitar a otras personas.'),
    form([['name', 'Nombre']], 'Crear', async (data) => {
      const { id } = await api('POST', '/orgs', data);
      localStorage.setItem('org', id);
      go('equipo');
    }),
  ],
  invitacion: async (_org, token) => [
    h('h1', null, 'Tienes una invitación'),
    form([], 'Aceptar invitación', async () => {
      await api('POST', '/invitations/accept', { token });
      toast('Ya formas parte del equipo.');
      go('taller');
    }),
  ],
};

async function render() {
  const mine = ++turn;
  if (location.pathname.startsWith('/r/'))
    return root.replaceChildren(await publicRobot(location.pathname.slice(3)));
  if (/^\/s\/?$/.test(location.pathname))
    return root.replaceChildren(publicShare(location.hash.slice(1)));

  const [page = '', argument] = location.hash.replace(/^#\/?/, '').split('/');
  try {
    me = await get('/me');
  } catch (error) {
    if (mine !== turn) return;
    if (error.status !== 401) {
      root.replaceChildren(
        center(
          h('p', { class: 'notice bad', role: 'alert' }, error.message),
          action('Reintentar', render),
        ),
      );
      return;
    }
    root.replaceChildren((doors[page] ?? doors.entrar)(argument));
    return;
  }
  if (mine !== turn) return;
  if (page === 'verificar' || page === 'recuperar')
    return root.replaceChildren(doors[page](argument));

  const id = page in views || page in extra ? page : 'robots';
  const content = h(
    'main',
    { id: 'contenido', tabindex: '-1' },
    h('p', { class: 'muted' }, 'Cargando…'),
  );
  root.replaceChildren(shell(id, content));
  const org = currentOrg();
  if (!org && work.some(([name]) => name === id)) {
    content.replaceChildren(
      h('p', { class: 'notice' }, 'Primero crea una organización. '),
      h('a', { class: 'button', href: '#/nueva' }, 'Crear organización'),
    );
    return;
  }
  try {
    const parts = await (views[id] ?? extra[id])(org, argument, { me, go, reload: render });
    if (mine === turn) {
      content.replaceChildren(...parts.filter(Boolean));
      document.title = `${content.querySelector('h1')?.textContent ?? 'ONE'} · ONE`;
    }
  } catch (error) {
    if (mine !== turn) return;
    content.replaceChildren(
      h('p', { class: 'notice bad', role: 'alert' }, error.message),
      error.code === 'NOT_ENTITLED'
        ? h('a', { class: 'button', href: '#/ajustes' }, 'Ver mi plan')
        : error.status === 403
          ? h('p', null, 'Pide acceso a quien administra la organización.')
          : action('Reintentar', render),
    );
  }
}

addEventListener('hashchange', render);
navigator.serviceWorker?.register('/sw.js').catch(() => {});
render();
