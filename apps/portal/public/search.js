import { enabled } from './modules.js';
import { get, h } from './ui.js';

/** Buscador general (Ctrl+K): páginas del menú y contenido que esa persona puede ver. */
export function openSearch(org, me) {
  if (document.querySelector('dialog.search')) return;
  const pages = [
    ['inicio', 'Inicio'],
    ['robots', 'Mis robots'],
    ['avisos', 'Avisos'],
    ['modulos', 'Marketplace'],
    ['planes', 'Planes'],
    ...enabled(me).flatMap((m) => m.pages),
  ];
  const input = h('input', {
    type: 'search',
    'aria-label': 'Buscar en todo',
    placeholder: 'Robots, notas, tareas, clientes, archivos…',
    autocomplete: 'off',
  });
  const results = h('div', { class: 'results', 'aria-live': 'polite' });
  const dialog = h('dialog', { class: 'search', 'aria-label': 'Buscar en todo' }, input, results);
  const row = ({ kind, title, href }) =>
    h(
      'a',
      { href: `#/${href}`, onclick: () => dialog.close() },
      title,
      h('span', { class: 'small muted' }, kind),
    );
  let turn = 0;
  const run = async () => {
    const mine = ++turn;
    const q = input.value.trim();
    const near = pages
      .filter(([, name]) => name.toLowerCase().includes(q.toLowerCase()))
      .slice(0, q ? 4 : 8)
      .map(([href, title]) => ({ kind: 'Página', title, href }));
    results.replaceChildren(...near.map(row));
    if (q.length < 2 || !org) return;
    await new Promise((done) => setTimeout(done, 180));
    if (mine !== turn) return;
    try {
      const found = await get(`/orgs/${org.id}/search?q=${encodeURIComponent(q)}`);
      if (mine !== turn) return;
      const all = [...near, ...found];
      results.replaceChildren(
        ...(all.length > 0
          ? all.map(row)
          : [h('p', { class: 'muted' }, 'Nada coincide con la búsqueda.')]),
      );
    } catch (error) {
      if (mine === turn) results.append(h('p', { class: 'late' }, error.message));
    }
  };
  input.addEventListener('input', run);
  dialog.addEventListener('keydown', (event) => {
    const links = [...results.querySelectorAll('a')];
    const at = links.indexOf(document.activeElement);
    if (event.key === 'Enter' && document.activeElement === input) links[0]?.click();
    const to = { ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    (links[to] ?? input).focus();
  });
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  run();
}
