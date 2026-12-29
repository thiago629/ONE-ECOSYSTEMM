/** Crea elementos sin interpretar HTML: lo que escriben las personas siempre es texto. */
export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(
    ...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
  );
  return node;
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(method, path, body, headers = {}) {
  const raw = body instanceof Blob;
  let response;
  try {
    response = await fetch(`/v1${path}`, {
      method,
      headers: { ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...headers },
      body: raw ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'No hay conexión. Comprueba tu red y vuelve a intentarlo.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      response.status,
      data?.error?.code,
      data?.error?.message ?? 'Algo ha fallado. Inténtalo de nuevo.',
    );
  return data;
}
export const get = (path) => api('GET', path);

let hide;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  clearTimeout(hide);
  hide = setTimeout(() => {
    box.textContent = '';
  }, 6000);
}

/** Botón que se bloquea mientras trabaja y cuenta qué ha pasado. */
export function action(label, run, { kind = 'quiet', confirm: question, done } = {}) {
  const button = h('button', { type: 'button', class: kind }, label);
  button.addEventListener('click', async () => {
    if (question && !confirm(question)) return;
    button.disabled = true;
    try {
      await run();
      if (done) toast(done);
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

/** `fields`: [nombre, etiqueta, propiedades]. `type: 'textarea'` y `options` cambian el control. */
export function form(fields, submit, run, { inline = false } = {}) {
  const problem = h('p', { class: 'notice bad', role: 'alert', hidden: true });
  const button = h('button', { type: 'submit' }, submit);
  const controls = fields.map(([name, label, props = {}]) => {
    const { options, type = 'text', optional, ...rest } = props;
    const common = { name, required: !optional && type !== 'checkbox', ...rest };
    if (type === 'checkbox')
      return h('label', { class: 'check' }, h('input', { ...common, type }), label);
    const control = options
      ? h(
          'select',
          common,
          options.map(([value, text]) => h('option', { value }, text)),
        )
      : type === 'textarea'
        ? h('textarea', { rows: 4, ...common })
        : h('input', { ...common, type });
    return h('label', null, optional && type !== 'search' ? `${label} (opcional)` : label, control);
  });
  const node = h('form', { class: inline ? 'inline' : '' }, controls, button, problem);
  node.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    problem.hidden = true;
    try {
      const data = Object.fromEntries(new FormData(node));
      await run(data, node);
    } catch (error) {
      problem.textContent = error.message;
      problem.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
  return node;
}

export const empty = (message) => h('p', { class: 'empty' }, message);
export const list = (items, render, none) =>
  items.length === 0
    ? empty(none)
    : h(
        'ul',
        { class: 'list' },
        items.map((item) => h('li', null, render(item))),
      );
export const panel = (title, ...children) =>
  h('section', { class: 'panel' }, title && h('h2', null, title), children);
export const stack = (...children) => h('div', { class: 'stack' }, children);
export const title = (text, note) =>
  h('div', null, h('h1', null, text), note && h('p', { class: 'muted' }, note));
export const searchBox = (label, run) =>
  form([['q', label, { type: 'search', optional: true }]], 'Buscar', ({ q }) => run(q), {
    inline: true,
  });
export const euros = (cents) =>
  (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
export const grow = (...children) => h('span', { class: 'grow' }, children);
export const small = (...children) => h('span', { class: 'small muted' }, children);
export const day = (value) =>
  new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
export const moment = (value) =>
  new Date(value).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export function size(bytes) {
  if (bytes < 1000) return `${bytes} B`;
  const unit = bytes < 1e6 ? ['KB', 1e3] : bytes < 1e9 ? ['MB', 1e6] : ['GB', 1e9];
  return `${(bytes / unit[1]).toLocaleString('es-ES', { maximumFractionDigits: 1 })} ${unit[0]}`;
}
export const svgImage = (svg, alt) =>
  h('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt });

/** Reduce una foto a JPG. Al redibujarla se pierden los datos ocultos, como la ubicación. */
export async function toJpeg(file, max = 2000) {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('No se puede leer esa imagen.');
  });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', {
    width: Math.round(bitmap.width * scale),
    height: Math.round(bitmap.height * scale),
  });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((done, fail) =>
    canvas.toBlob(
      (blob) => (blob ? done(blob) : fail(new Error('No se puede leer esa imagen.'))),
      'image/jpeg',
      0.85,
    ),
  );
}

/**
 * Llama a `run` cuando el servidor avisa de un cambio, mientras `node` siga en pantalla.
 * Con la pestaña oculta cierra la conexión: el navegador solo permite unas pocas a la vez.
 */
export function onLive(org, topic, node, run) {
  let source;
  let shown = false;
  const quiet = () => run().catch(() => {});
  const sync = () => {
    if (node.isConnected) shown = true;
    else if (shown) {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    }
    if (document.hidden || (shown && !node.isConnected)) {
      source?.close();
      source = undefined;
    } else if (!source || source.readyState === EventSource.CLOSED) {
      source = new EventSource(`/v1/orgs/${org}/live`);
      source.addEventListener('open', quiet);
      source.addEventListener(topic, quiet);
    }
  };
  const timer = setInterval(sync, 3000);
  document.addEventListener('visibilitychange', sync);
  sync();
}
