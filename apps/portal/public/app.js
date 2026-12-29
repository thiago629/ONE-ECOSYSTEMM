import { icon } from './icons.js';
import { enabled, moduleOf, personal } from './modules.js';
import { certificate } from './ops.js';
import { openSearch } from './search.js';
import { action, api, form, get, h, toast } from './ui.js';
import { publicRobot, publicShare, views } from './views.js';

const root = document.getElementById('root');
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

const theme = (next) => {
  document.documentElement.dataset.theme = next;
  localStorage.setItem('theme', next);
};
theme(localStorage.getItem('theme') ?? 'dark');

const brand = (href, note) =>
  h(
    'a',
    { class: 'brand', href },
    h('img', { src: '/logo.png', alt: '' }),
    h('span', null, h('b', null, 'ONE'), ' ECOSYSTEM', note),
  );

function shell(page, content) {
  const org = currentOrg();
  const active = moduleOf(page);
  const link = (id, label, symbol, current) =>
    h('a', { href: `#/${id}`, 'aria-current': current ? 'page' : null }, icon(symbol), label);
  const side = h(
    'aside',
    { class: 'side', id: 'menu' },
    brand('#/inicio'),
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
    h(
      'nav',
      { 'aria-label': 'Principal', onclick: () => side.classList.remove('open') },
      link('inicio', 'Inicio', 'home', page === 'inicio'),
      link('robots', 'Mis robots', 'robot', page === 'robots'),
      h('hr'),
      enabled(me).map((m) => link(m.pages[0][0], m.name, m.id, m === active)),
      h('hr'),
      link('modulos', 'Marketplace', 'market', page === 'modulos'),
      link('planes', 'Planes', 'star', page === 'planes'),
      link(
        'nueva',
        org ? 'Crear otra organización' : 'Crear organización',
        'business',
        page === 'nueva',
      ),
      me.isAdmin && link('admin', 'Administración', 'gear', page === 'admin'),
    ),
  );
  const tool = (label, symbol, onclick, extra = {}) =>
    h(
      'button',
      { type: 'button', class: 'tool', 'aria-label': label, title: label, onclick, ...extra },
      icon(symbol),
    );
  const bar = h(
    'header',
    { class: 'topbar' },
    tool(
      'Menú',
      'menu',
      (event) =>
        event.currentTarget.setAttribute('aria-expanded', String(side.classList.toggle('open'))),
      {
        class: 'tool menu',
        'aria-expanded': 'false',
        'aria-controls': 'menu',
      },
    ),
    h(
      'button',
      { type: 'button', class: 'find', onclick: () => openSearch(org, me) },
      icon('search'),
      h('span', null, 'Buscar en todo'),
      h('kbd', null, 'Ctrl K'),
    ),
    tool('Cambiar entre claro y oscuro', 'sun', () =>
      theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
    ),
    h(
      'a',
      {
        class: 'tool',
        href: '#/avisos',
        'aria-label': me.unread ? `Avisos: ${me.unread} sin leer` : 'Avisos',
      },
      icon('bell'),
      me.unread > 0 && h('b', { class: 'dot' }, String(me.unread)),
    ),
    h(
      'a',
      { class: 'avatar', href: '#/cuenta', 'aria-label': `Mi cuenta: ${me.name}` },
      me.name[0],
    ),
    tool('Salir', 'exit', async () => {
      try {
        await api('POST', '/auth/logout');
        // Nada de esta persona se queda para la siguiente que use el navegador.
        sessionStorage.clear();
        localStorage.removeItem('org');
        me = null;
        location.hash = '';
        render();
      } catch (error) {
        toast(error.message);
      }
    }),
  );
  const tabs =
    active?.pages.length > 1 &&
    h(
      'nav',
      { class: 'tabs', 'aria-label': active.name },
      active.pages.map(([id, label]) =>
        h('a', { href: `#/${id}`, 'aria-current': id === page ? 'page' : null }, label),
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
    h('div', { class: 'frame' }, bar, tabs, content),
  );
}

const center = (...children) =>
  h(
    'main',
    { class: 'center' },
    brand('/', h('small', null, 'Global Technology Company')),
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
        async (data, node) => {
          const { deletionCanceled } = await api('POST', '/auth/login', data).catch((error) => {
            if (error.code === 'CODE_REQUIRED' && !node.elements.code) {
              const code = h('input', {
                name: 'code',
                autocomplete: 'one-time-code',
                required: true,
              });
              node
                .querySelector('button')
                .before(h('label', null, 'Código de tu aplicación, o uno de recuperación', code));
              code.focus();
            }
            throw error;
          });
          if (deletionCanceled) toast('Hemos cancelado el borrado de tu cuenta.');
          if (/^#\/(entrar|crear|olvido|verificar|recuperar)/.test(location.hash)) go('inicio');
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
      h(
        'p',
        { class: 'muted' },
        'Escribe la contraseña que elegiste. Si no te has registrado tú, cierra esta página: la cuenta no se activará.',
      ),
      form(
        [['password', 'Contraseña', { type: 'password', autocomplete: 'current-password' }]],
        'Confirmar',
        async ({ password }) => {
          await api('POST', '/auth/verify', { token, password });
          toast('Correo confirmado. Ya puedes entrar.');
          go('entrar');
        },
      ),
    ),
  certificado: (id) => {
    const box = h('div', null, h('p', { class: 'muted' }, 'Comprobando…'));
    certificate(id).then(
      (card) => box.replaceChildren(card),
      (error) => box.replaceChildren(h('p', { class: 'notice bad', role: 'alert' }, error.message)),
    );
    return center(box, h('p', null, h('a', { href: '#/certificados' }, 'Ir a ONE')));
  },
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
  if (page === 'propietario') {
    // La llave se quita de la dirección y solo se gasta si hace falta.
    history.replaceState(null, '', '/app');
    await get('/me').catch(() => api('POST', '/auth/owner', { key: argument }).catch(() => {}));
    return render();
  }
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
  if (['verificar', 'recuperar', 'certificado'].includes(page))
    return root.replaceChildren(doors[page](argument));

  const id = page in views || page in extra ? page : 'inicio';
  const content = h(
    'main',
    { id: 'contenido', tabindex: '-1' },
    h('p', { class: 'muted' }, 'Cargando…'),
  );
  root.replaceChildren(shell(id, content));
  const org = currentOrg();
  if (!org && !personal.includes(id)) {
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
        ? h('a', { class: 'button', href: '#/planes' }, 'Ver los planes')
        : error.status === 403
          ? h('p', null, 'Pide acceso a quien administra la organización.')
          : action('Reintentar', render),
    );
  }
}

addEventListener('hashchange', render);
addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && me) {
    event.preventDefault();
    openSearch(currentOrg(), me);
  }
});
navigator.serviceWorker?.register('/sw.js').catch(() => {});
render();
