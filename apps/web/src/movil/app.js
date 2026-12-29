import { add, empty, load, remove, SECTIONS, save, toggle } from './store.js';

const KEY = 'one-movil';
const root = document.querySelector('#app');
const installed = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const asked = new URLSearchParams(location.search).get('en');
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
let platform = ['iphone', 'android'].includes(asked) ? asked : apple ? 'iphone' : 'android';
let section = 'tareas';
let browsing = false;
let notice = '';
let prompt = null;
let data = empty();
let broken = false;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) data = load(raw);
} catch (error) {
  // No se pisa lo que no se ha podido leer.
  broken = true;
  notice = `No se han podido abrir tus datos: ${error.message}`;
}

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {}))
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(name, value === true ? '' : value);
  node.append(...children.flat().filter((child) => child || child === 0));
  return node;
}
function change(next) {
  try {
    if (broken) throw new Error('Restaura primero una copia.');
    localStorage.setItem(KEY, save(next));
    data = next;
    notice = '';
  } catch (error) {
    notice = `No se ha guardado: ${error.message}`;
  }
  draw();
}

function installScreen() {
  const steps =
    platform === 'iphone'
      ? [
          'Abre esta página en Safari.',
          'Pulsa Compartir, el cuadrado con la flecha hacia arriba.',
          'Elige «Añadir a pantalla de inicio» y pulsa «Añadir».',
        ]
      : [
          'Abre esta página en Chrome.',
          'Abre el menú de los tres puntos.',
          'Elige «Añadir a pantalla de inicio» o «Instalar aplicación».',
        ];
  const pick = (id, name) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': String(platform === id),
        onclick: () => {
          platform = id;
          draw();
        },
      },
      name,
    );
  return h(
    'main',
    { class: 'install' },
    h('img', { src: '/icon-512.png', width: 96, height: 96, alt: '' }),
    h('h1', null, 'ONE para móvil'),
    h('p', null, 'Tareas, notas y contactos en tu teléfono. Funciona sin internet y sin cuenta.'),
    h('div', { class: 'pick' }, pick('iphone', 'iPhone'), pick('android', 'Android')),
    platform === 'android' &&
      prompt &&
      h(
        'button',
        {
          type: 'button',
          class: 'main',
          onclick: async () => {
            const p = prompt;
            prompt = null;
            await p.prompt();
            draw();
          },
        },
        'Instalar ahora',
      ),
    h(
      'ol',
      null,
      steps.map((step) => h('li', null, step)),
    ),
    h(
      'p',
      { class: 'muted' },
      'Es una primera versión. No se conecta con el ONE de tu ordenador y los datos se quedan solo en este teléfono.',
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'plain',
        onclick: () => {
          browsing = true;
          draw();
        },
      },
      'Usar sin instalar',
    ),
    h('p', null, h('a', { href: '/' }, 'Volver a la web')),
  );
}

const day = (value) =>
  /^\d{4}-\d\d-\d\d$/.test(value)
    ? new Date(`${value}T12:00`).toLocaleDateString('es', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';
function row(item) {
  const erase = h(
    'button',
    {
      type: 'button',
      class: 'plain',
      'aria-label': `Borrar ${item.title}`,
      onclick: () => {
        if (confirm(`¿Borrar «${item.title}»?`)) change(remove(data, section, item.id));
      },
    },
    'Borrar',
  );
  const name = h('strong', { class: item.done ? 'done' : '' }, item.title);
  const details = [
    item.day && h('span', { class: 'muted' }, day(item.day)),
    item.body && h('span', { class: 'body' }, item.body),
    item.phone && h('a', { href: `tel:${item.phone.replace(/[^\d+]/g, '')}` }, item.phone),
    item.email && h('a', { href: `mailto:${encodeURIComponent(item.email)}` }, item.email),
  ];
  const check =
    section === 'tareas' &&
    h('input', {
      type: 'checkbox',
      checked: item.done,
      'aria-label': `Hecha: ${item.title}`,
      onchange: () => change(toggle(data, item.id)),
    });
  return h('li', null, check, h('div', null, name, details), erase);
}
function sectionScreen() {
  const { fields, name, one } = SECTIONS[section];
  const list = data[section];
  const form = h(
    'form',
    {
      onsubmit: (event) => {
        event.preventDefault();
        try {
          change(add(data, section, Object.fromEntries(new FormData(event.target))));
        } catch (error) {
          notice = error.message;
          draw();
        }
      },
    },
    fields.map(([id, label, kind = 'text'], index) =>
      h(
        'label',
        null,
        label,
        kind === 'long'
          ? h('textarea', { name: id, rows: 4, maxlength: 20000 })
          : h('input', {
              name: id,
              type: kind,
              maxlength: kind === 'date' ? null : 200,
              required: index === 0,
            }),
      ),
    ),
    h('button', { class: 'main' }, 'Guardar'),
  );
  return [
    h('h1', null, name),
    h('details', { open: list.length === 0 }, h('summary', null, one), form),
    list.length
      ? h('ul', null, [...list].sort((a, b) => a.done - b.done).map(row))
      : h('p', { class: 'muted' }, 'Todavía no hay nada.'),
  ];
}
async function copyOut() {
  const file = new File([save(data)], `one-movil-${new Date().toISOString().slice(0, 10)}.json`, {
    type: 'application/json',
  });
  if (navigator.canShare?.({ files: [file] }))
    return navigator.share({ files: [file] }).catch(() => {});
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
function copyScreen() {
  return [
    h('h1', null, 'Copia'),
    h(
      'p',
      null,
      'Tus datos están solo en este teléfono y sin contraseña propia. Si borras la aplicación o los datos del navegador, se pierden.',
    ),
    h('button', { type: 'button', class: 'main', onclick: copyOut }, 'Guardar una copia'),
    h(
      'label',
      null,
      'Restaurar una copia',
      h('input', {
        type: 'file',
        accept: '.json,application/json',
        onchange: async (event) => {
          try {
            const next = load(await event.target.files[0].text());
            if (!confirm('Se cambiará todo lo que hay ahora por lo de la copia. ¿Seguir?'))
              return draw();
            broken = false;
            change(next);
            if (!notice) notice = 'Copia restaurada.';
          } catch (error) {
            notice = error.message;
          }
          draw();
        },
      }),
    ),
  ];
}
function draw() {
  if (!installed() && !browsing) return root.replaceChildren(installScreen());
  const tab = (id, name) =>
    h(
      'button',
      {
        type: 'button',
        'aria-current': section === id ? 'page' : null,
        onclick: () => {
          section = id;
          notice = '';
          draw();
        },
      },
      name,
    );
  root.replaceChildren(
    h(
      'main',
      null,
      notice && h('p', { class: 'notice', role: 'alert' }, notice),
      section === 'copia' ? copyScreen() : sectionScreen(),
    ),
    h(
      'nav',
      { 'aria-label': 'Secciones' },
      Object.entries(SECTIONS).map(([id, s]) => tab(id, s.name)),
      tab('copia', 'Copia'),
    ),
  );
}
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  prompt = event;
  if (!browsing) draw();
});
addEventListener('appinstalled', () => {
  prompt = null;
});
navigator.serviceWorker?.register('/movil/sw.js', { scope: '/movil/' });
draw();
