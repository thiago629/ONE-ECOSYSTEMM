import { action, api, form, get, h, panel, stack, title, toast } from './ui.js';

/** Editor de imágenes: todo ocurre en este dispositivo hasta que se guarda. */
async function image(org) {
  const canvas = h('canvas', {
    width: 960,
    height: 540,
    class: 'canvas',
    'aria-label': 'Vista previa',
  });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  let source = null;
  let turns = 0;
  const range = (name, label) => [name, label, { type: 'range', min: -100, max: 100, value: 0 }];
  const controls = form(
    [
      range('light', 'Luz'),
      range('contrast', 'Contraste'),
      range('color', 'Color'),
      [
        'ratio',
        'Recorte',
        {
          options: [
            ['', 'Original'],
            ['1', 'Cuadrado'],
            ['0.5625', 'Vertical 9:16'],
            ['1.7778', 'Horizontal 16:9'],
          ],
        },
      ],
      ['text', 'Texto encima', { optional: true, maxlength: 80 }],
      ['ink', 'Color del texto', { type: 'color', value: '#ffffff' }],
    ],
    'Descargar PNG',
    async () => {
      const url = URL.createObjectURL(await blob());
      h('a', { href: url, download: 'imagen.png' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    },
  );
  const blob = () => {
    if (!source) throw new Error('Elige primero una imagen.');
    return new Promise((done) => canvas.toBlob(done, 'image/png'));
  };
  const draw = () => {
    if (!source) return;
    const v = Object.fromEntries(new FormData(controls));
    const side = turns % 2 === 1;
    const [w, t] = side ? [source.height, source.width] : [source.width, source.height];
    const ratio = Number(v.ratio) || w / t;
    const cut = Math.min(w, t * ratio);
    const scale = Math.min(1, 1600 / Math.max(cut, cut / ratio));
    canvas.width = Math.round(cut * scale);
    canvas.height = Math.round((cut / ratio) * scale);
    pen.translate(canvas.width / 2, canvas.height / 2);
    pen.rotate((turns * Math.PI) / 2);
    pen.scale(scale, scale);
    pen.drawImage(source, -source.width / 2, -source.height / 2);
    pen.resetTransform();
    const [light, contrast, color] = [
      Number(v.light) * 1.2,
      1 + Number(v.contrast) / 100,
      1 + Number(v.color) / 100,
    ];
    if (light || contrast !== 1 || color !== 1) {
      const pixels = pen.getImageData(0, 0, canvas.width, canvas.height);
      const d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const gray = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        for (let k = i; k < i + 3; k++)
          d[k] = (gray + (d[k] - gray) * color - 128) * contrast + 128 + light;
      }
      pen.putImageData(pixels, 0, 0);
    }
    if (v.text) {
      pen.font = `700 ${Math.round(canvas.width / 14)}px system-ui, sans-serif`;
      pen.textAlign = 'center';
      pen.shadowColor = 'rgba(0,0,0,.6)';
      pen.shadowBlur = canvas.width / 60;
      pen.fillStyle = v.ink;
      pen.fillText(v.text, canvas.width / 2, canvas.height * 0.9, canvas.width * 0.92);
      pen.shadowBlur = 0;
    }
  };
  controls.addEventListener('input', draw);
  const load = async (file) => {
    try {
      source = await createImageBitmap(file);
      turns = 0;
      draw();
    } catch {
      toast('No se puede leer esa imagen.');
    }
  };
  const picker = h('input', {
    type: 'file',
    accept: 'image/*',
    onchange: () => picker.files[0] && load(picker.files[0]),
  });
  return [
    title('Editor de imagen', 'La imagen no sale de este dispositivo hasta que la guardas.'),
    h(
      'div',
      { class: 'stack studio' },
      h('div', { class: 'panel' }, h('label', null, 'Imagen', picker), canvas),
      panel(
        'Ajustes',
        controls,
        h(
          'div',
          { class: 'row' },
          action('Girar', async () => {
            turns = (turns + 1) % 4;
            draw();
          }),
          action('Restablecer', async () => {
            controls.reset();
            turns = 0;
            draw();
          }),
          org &&
            action('Guardar en Archivos', async () => {
              await api('POST', `/orgs/${org.id}/files`, await blob(), {
                'x-file-name': encodeURIComponent(
                  `Imagen ${new Date().toLocaleString('es-ES').replace(/[/:]/g, '-')}.png`,
                ),
              });
              toast('Guardada en Archivos.');
            }),
        ),
      ),
    ),
  ];
}

const example =
  'Título de la presentación\nTu nombre\n---\nLa idea principal\nUna frase corta por línea\nOtra frase\n---\nPróximo paso\nQué pides a quien escucha';
const parse = (text) =>
  text
    .split(/^---\s*$/m)
    .map((part) =>
      part
        .trim()
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);
const slide = ([head, ...rest]) =>
  h(
    'section',
    { class: 'slide' },
    h('h2', null, head),
    rest.map((line) => h('p', null, line)),
  );
function present(slides) {
  let at = 0;
  const count = h('span', { class: 'mono', 'aria-live': 'polite' });
  const stage = h('div', { class: 'stage' });
  const show = (to) => {
    at = Math.max(0, Math.min(slides.length - 1, to));
    stage.replaceChildren(slide(slides[at]));
    count.textContent = `${at + 1} / ${slides.length}`;
  };
  const dialog = h(
    'dialog',
    { class: 'present', 'aria-label': 'Presentación' },
    stage,
    h(
      'div',
      { class: 'row' },
      action('Anterior', async () => show(at - 1)),
      count,
      action('Siguiente', async () => show(at + 1)),
      action('Salir', async () => dialog.close()),
    ),
  );
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'PageDown') show(at + 1);
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') show(at - 1);
  });
  dialog.addEventListener('close', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    dialog.remove();
  });
  document.body.append(dialog);
  show(0);
  dialog.showModal();
  dialog.requestFullscreen?.().catch(() => {});
}
async function slides(org, id, { go, reload }) {
  const note = org && id ? await get(`/orgs/${org.id}/assets/${id}`) : null;
  const text = h('textarea', {
    rows: 18,
    'aria-label': 'Texto de la presentación',
    value: note?.body ?? example,
  });
  const preview = h('div', { class: 'slides' });
  const draw = () => preview.replaceChildren(...parse(text.value).map(slide));
  text.addEventListener('input', draw);
  draw();
  return [
    title(
      note ? note.title : 'Presentaciones',
      'La primera línea es el título. Separa las diapositivas con «---».',
    ),
    h(
      'div',
      { class: 'row' },
      action(
        'Presentar',
        async () => {
          const all = parse(text.value);
          if (all.length === 0) throw new Error('Escribe algo primero.');
          present(all);
        },
        { kind: '' },
      ),
      org &&
        action('Guardar', async () => {
          const name = parse(text.value)[0]?.[0] ?? 'Presentación';
          if (note)
            await api('PUT', `/orgs/${org.id}/assets/${id}`, {
              body: text.value,
              version: note.version,
            });
          const saved =
            note ??
            (await api('POST', `/orgs/${org.id}/assets`, {
              title: name.slice(0, 120),
              kind: 'presentation',
              origin: 'own',
              body: text.value,
            }));
          toast('Guardada en Recursos.');
          if (note) reload();
          else go(`presentacion/${saved.id}`);
        }),
    ),
    stack(h('div', { class: 'studio even' }, text, preview)),
  ];
}
export const studioViews = { imagen: image, presentacion: slides };
