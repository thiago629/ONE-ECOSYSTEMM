import { mesh, normal, toObj, toSrt, toStl } from './mesh.js';
import { action, api, form, get, grow, h, list, panel, small, stack, title, toast } from './ui.js';

function save(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(
    content instanceof Blob ? content : new Blob([content], { type }),
  );
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Recorta y pone subtítulos dentro del navegador. El vídeo no se sube a ningún sitio. */
async function video() {
  const player = h('video', { controls: true, playsinline: true, class: 'player' });
  const from = h('input', { type: 'number', min: 0, step: 0.1, value: 0 });
  const to = h('input', { type: 'number', min: 0, step: 0.1, value: 0 });
  const state = h('p', { class: 'small muted', 'aria-live': 'polite' });
  const lines = h('div');
  const tools = h('div', { class: 'stack', hidden: true });
  let subtitles = [];
  let name = 'video';
  let source;
  let sound;

  const paint = () =>
    lines.replaceChildren(
      list(
        subtitles,
        (line) => [
          grow(line.text, h('br'), small(`${line.from} – ${line.to} s`)),
          action('Quitar', () => {
            subtitles = subtitles.filter((other) => other !== line);
            paint();
          }),
        ],
        'Sin subtítulos.',
      ),
    );
  const pick = h('input', {
    type: 'file',
    accept: 'video/*',
    onchange: () => {
      const [file] = pick.files;
      if (!file) return;
      URL.revokeObjectURL(source);
      source = URL.createObjectURL(file);
      name = file.name.replace(/\.\w+$/, '');
      player.src = source;
    },
  });
  player.addEventListener('loadedmetadata', () => {
    from.value = 0;
    to.value = Number.isFinite(player.duration) ? player.duration.toFixed(1) : 0;
    tools.hidden = false;
  });
  player.addEventListener('error', () => {
    if (player.src) toast('El navegador no puede abrir ese vídeo.');
  });

  async function render() {
    const [start, end] = [Number(from.value), Number(to.value)];
    if (!(end > start)) throw new Error('El final debe ir después del principio.');
    if (!globalThis.MediaRecorder) throw new Error('Este navegador no sabe grabar vídeo.');
    const canvas = h('canvas', { width: player.videoWidth, height: player.videoHeight });
    const pen = canvas.getContext('2d');
    if (!sound) {
      const audio = new AudioContext();
      const input = audio.createMediaElementSource(player);
      const output = audio.createMediaStreamDestination();
      input.connect(output);
      input.connect(audio.destination);
      sound = { audio, output };
    }
    await sound.audio.resume();
    player.pause();
    player.currentTime = start;
    await new Promise((done) => player.addEventListener('seeked', done, { once: true }));
    const stream = canvas.captureStream(30);
    for (const track of sound.output.stream.getAudioTracks()) stream.addTrack(track);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const parts = [];
    recorder.addEventListener('dataavailable', (event) => parts.push(event.data));
    const stopped = new Promise((done) => recorder.addEventListener('stop', done, { once: true }));
    const size = Math.max(14, Math.round(canvas.height / 16));
    recorder.start(1000);
    await player.play();
    await new Promise((done) => {
      const frame = () => {
        const now = player.currentTime;
        pen.drawImage(player, 0, 0, canvas.width, canvas.height);
        const line = subtitles.find((s) => now >= s.from && now < s.to);
        if (line) {
          pen.font = `600 ${size}px system-ui, sans-serif`;
          pen.textAlign = 'center';
          pen.lineWidth = size / 5;
          pen.strokeStyle = '#000';
          pen.fillStyle = '#fff';
          const at = [canvas.width / 2, canvas.height - size, canvas.width * 0.94];
          pen.strokeText(line.text, ...at);
          pen.fillText(line.text, ...at);
        }
        state.textContent = `Grabando: ${Math.round(((now - start) / (end - start)) * 100)} %. No cambies de pestaña.`;
        if (now >= end || player.ended || !player.isConnected) done();
        else requestAnimationFrame(frame);
      };
      frame();
    });
    player.pause();
    recorder.stop();
    await stopped;
    state.textContent = '';
    if (player.isConnected) save(`${name}-recortado.webm`, new Blob(parts, { type: 'video/webm' }));
  }

  paint();
  tools.append(
    player,
    panel(
      'Recorte',
      h(
        'div',
        { class: 'row' },
        h('label', null, 'Desde (segundos)', from),
        h('label', null, 'Hasta (segundos)', to),
        action('Usar este punto como principio', () => {
          from.value = player.currentTime.toFixed(1);
        }),
        action('Usar este punto como final', () => {
          to.value = player.currentTime.toFixed(1);
        }),
      ),
    ),
    panel(
      'Subtítulos',
      lines,
      form(
        [
          ['text', 'Texto', { maxlength: 90 }],
          ['from', 'Desde', { type: 'number', min: 0, step: 0.1 }],
          ['to', 'Hasta', { type: 'number', min: 0, step: 0.1 }],
        ],
        'Añadir',
        (data, node) => {
          const line = { text: data.text, from: Number(data.from), to: Number(data.to) };
          if (line.to <= line.from) throw new Error('El final debe ir después del principio.');
          subtitles = [...subtitles, line].sort((a, b) => a.from - b.from);
          node.reset();
          paint();
        },
        { inline: true },
      ),
    ),
    h(
      'div',
      { class: 'row' },
      action('Crear vídeo', render, { kind: '', done: 'Vídeo guardado en Descargas.' }),
      action('Guardar subtítulos (.srt)', () => save(`${name}.srt`, toSrt(subtitles))),
    ),
    state,
  );
  return [
    title(
      'Vídeo',
      'Recorta y pon subtítulos. Todo ocurre en este dispositivo; tarda lo que dura el vídeo.',
    ),
    stack(panel('', h('label', null, 'Elige un vídeo', pick)), tools),
  ];
}

const kinds = { box: 'Caja', cylinder: 'Cilindro', cone: 'Cono', sphere: 'Esfera' };
const sizes = [
  ['w', 'Ancho'],
  ['d', 'Fondo'],
  ['h', 'Alto'],
  ['x', 'Posición X'],
  ['y', 'Posición Y'],
  ['z', 'Altura desde el suelo'],
  ['turn', 'Giro en grados'],
];
async function modeling(org, id, { go }) {
  const base = `/orgs/${org.id}/assets`;
  const asset = id && (await get(`${base}/${id}`));
  let pieces = asset
    ? JSON.parse(asset.body)
    : [{ kind: 'box', x: 0, y: 0, z: 0, w: 40, d: 40, h: 20, turn: 0, color: '#5b8def' }];
  let chosen = 0;
  const view = { turn: 0.7, tilt: 0.5, zoom: 1 };
  const canvas = h('canvas', {
    width: 900,
    height: 520,
    class: 'scene',
    tabindex: 0,
    role: 'img',
    'aria-label': 'Vista en 3D. Flechas para girar, más y menos para acercar.',
  });
  const side = h('div', { class: 'stack' });

  function draw() {
    const pen = canvas.getContext('2d');
    pen.clearRect(0, 0, canvas.width, canvas.height);
    const solids = pieces.map(mesh);
    const all = solids.flatMap((solid) => solid.points);
    const middle = [0, 1, 2].map((axis) => {
      const values = all.map((p) => p[axis]);
      return values.length ? (Math.min(...values) + Math.max(...values)) / 2 : 0;
    });
    const reach = Math.max(1, ...all.map((p) => Math.hypot(...p.map((v, i) => v - middle[i]))));
    const scale = ((canvas.height * 0.42) / reach) * view.zoom;
    const [ct, st, cl, sl] = [
      Math.cos(view.turn),
      Math.sin(view.turn),
      Math.cos(view.tilt),
      Math.sin(view.tilt),
    ];
    const place = (p) => {
      const [x, y, z] = p.map((v, i) => v - middle[i]);
      const [rx, ry] = [x * ct - y * st, x * st + y * ct];
      return [rx, ry * sl + z * cl, ry * cl - z * sl];
    };
    // Cada punto guarda lo más cercano: así una pieza tapa a otra aunque se atraviesen.
    const { width, height } = canvas;
    const picture = pen.createImageData(width, height);
    const near = new Float32Array(width * height).fill(Number.POSITIVE_INFINITY);
    const owner = new Uint8Array(width * height);
    const paint = (color, at) => {
      picture.data.set(color, at * 4);
      picture.data[at * 4 + 3] = 255;
    };
    for (const [index, solid] of solids.entries()) {
      const base = [1, 3, 5].map((n) => Number.parseInt(pieces[index].color.slice(n, n + 2), 16));
      const placed = solid.points.map(place);
      for (const face of solid.faces) {
        const corners = face.map((n) => placed[n]);
        // En pantalla la profundidad crece hacia dentro: las caras quedan en espejo.
        const light = normal(corners.toReversed());
        if (light[2] > 0) continue;
        const shade = Math.min(1, Math.max(0.3, 0.4 + 0.45 * light[1] - 0.35 * light[2]));
        const color = base.map((value) => value * shade);
        const flat = corners.map(([x, y, z]) => [width / 2 + x * scale, height / 2 - y * scale, z]);
        for (let n = 1; n + 1 < flat.length; n++)
          fill([flat[0], flat[n], flat[n + 1]], (at, depth) => {
            if (depth >= near[at]) return;
            near[at] = depth;
            owner[at] = index + 1;
            paint(color, at);
          });
      }
    }
    // Contorno de la pieza elegida.
    for (let at = width; at < owner.length - width; at++)
      if (
        owner[at] === chosen + 1 &&
        [at - 1, at + 1, at - width, at + width].some((next) => owner[next] !== chosen + 1)
      )
        paint([255, 179, 71], at);
    pen.putImageData(picture, 0, 0);
  }
  /** Recorre los puntos de un triángulo con su profundidad. */
  function fill([a, b, c], each) {
    const { width, height } = canvas;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const span = (axis, limit) => [
      Math.max(0, Math.floor(Math.min(a[axis], b[axis], c[axis]))),
      Math.min(limit - 1, Math.ceil(Math.max(a[axis], b[axis], c[axis]))),
    ];
    const [left, right] = span(0, width);
    const [top, bottom] = span(1, height);
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
        const w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        each(y * width + x, a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]));
      }
  }
  function controls() {
    const piece = pieces[chosen];
    const change = (key, value) => {
      piece[key] = value;
      draw();
    };
    side.replaceChildren(
      panel(
        'Piezas',
        h(
          'div',
          { class: 'row' },
          pieces.map((p, i) =>
            action(
              `${i + 1}. ${kinds[p.kind]}`,
              () => {
                chosen = i;
                controls();
                draw();
              },
              { kind: i === chosen ? '' : 'quiet' },
            ),
          ),
        ),
        h(
          'div',
          { class: 'row' },
          Object.entries(kinds).map(([kind, label]) =>
            action(`+ ${label}`, () => {
              if (pieces.length >= 60) throw new Error('Máximo, 60 piezas.');
              const top = Math.max(0, ...pieces.map((p) => p.z + p.h));
              pieces.push({
                kind,
                x: 0,
                y: 0,
                z: top,
                w: 20,
                d: 20,
                h: 20,
                turn: 0,
                color: '#5b8def',
              });
              chosen = pieces.length - 1;
              controls();
              draw();
            }),
          ),
        ),
      ),
      piece
        ? panel(
            `Pieza ${chosen + 1}, en milímetros`,
            h(
              'div',
              { class: 'row' },
              sizes.map(([key, label]) =>
                h(
                  'label',
                  null,
                  label,
                  h('input', {
                    type: 'number',
                    value: piece[key],
                    step: 1,
                    min: ['w', 'd', 'h'].includes(key) ? 0.1 : -5000,
                    max: 5000,
                    oninput: ({ target }) => {
                      if (target.value !== '' && target.validity.valid !== false)
                        change(key, Number(target.value));
                    },
                  }),
                ),
              ),
              h(
                'label',
                null,
                'Color',
                h('input', {
                  type: 'color',
                  value: piece.color,
                  oninput: ({ target }) => change('color', target.value),
                }),
              ),
            ),
            action(
              'Quitar pieza',
              () => {
                pieces = pieces.filter((p) => p !== piece);
                chosen = 0;
                controls();
                draw();
              },
              { kind: 'danger' },
            ),
          )
        : '',
    );
  }
  let grab;
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    grab = [event.clientX, event.clientY];
  });
  canvas.addEventListener('pointerup', () => {
    grab = undefined;
  });
  const tilt = (amount) => {
    view.tilt = Math.max(-1.5, Math.min(1.5, view.tilt + amount));
  };
  canvas.addEventListener('pointermove', (event) => {
    if (!grab) return;
    view.turn += (event.clientX - grab[0]) / 150;
    tilt((event.clientY - grab[1]) / 150);
    grab = [event.clientX, event.clientY];
    draw();
  });
  canvas.addEventListener('keydown', (event) => {
    const moves = {
      ArrowLeft: () => (view.turn -= 0.1),
      ArrowRight: () => (view.turn += 0.1),
      ArrowUp: () => tilt(0.1),
      ArrowDown: () => tilt(-0.1),
      '+': () => (view.zoom = Math.min(5, view.zoom * 1.1)),
      '-': () => (view.zoom = Math.max(0.2, view.zoom / 1.1)),
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    moves[event.key]();
    draw();
  });
  controls();
  draw();
  return [
    title(
      asset ? asset.title : 'Modelado 3D',
      'Une piezas sencillas y sácalas para imprimir. Arrastra para girar.',
    ),
    stack(
      canvas,
      side,
      h(
        'div',
        { class: 'row' },
        action('Descargar STL', () => save('modelo.stl', toStl(pieces), 'model/stl')),
        action('Descargar OBJ', () => save('modelo.obj', toObj(pieces), 'model/obj')),
        asset &&
          action(
            'Guardar cambios',
            async () => {
              await api('PUT', `${base}/${id}`, {
                body: JSON.stringify(pieces),
                version: asset.version,
              });
              asset.version += 1;
            },
            { kind: '', done: 'Guardado.' },
          ),
      ),
      !asset &&
        form(
          [['title', 'Nombre', { maxlength: 100 }]],
          'Guardar en Recursos',
          async (data) => {
            const saved = await api('POST', base, {
              title: `3D: ${data.title}`,
              kind: 'other',
              origin: 'own',
              body: JSON.stringify(pieces),
            });
            go(`modelado/${saved.id}`);
          },
          { inline: true },
        ),
    ),
  ];
}

export const mediaViews = { video, modelado: modeling };
