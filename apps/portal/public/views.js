import { deskViews } from './desk.js';
import { hqViews } from './hq.js';
import { icon } from './icons.js';
import { mediaViews } from './media.js';
import { opsViews, secondFactor } from './ops.js';
import { studioViews } from './studio.js';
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
  onLive,
  panel,
  searchBox,
  size,
  small,
  stack,
  svgImage,
  title,
  toast,
  toJpeg,
} from './ui.js';
import { workViews } from './work.js';

const robotFields = [
  ['brand', 'Marca'],
  ['model', 'Modelo'],
  ['serial', 'Número de serie', { optional: true }],
];
const robotLine = (base) => (robot) => [
  grow(h('a', { href: `#/${base}/${robot.id}` }, `${robot.brand} ${robot.model}`)),
  small(h('span', { class: 'mono' }, robot.serial || 'Sin número de serie')),
];
const code = (value, text) =>
  h('div', { class: 'notice' }, h('p', null, text), h('p', { class: 'code' }, value));

async function plate(robot) {
  const { svg } = await get(`/public/robots/${robot.publicCode}/qr`);
  return h(
    'div',
    { class: 'plate' },
    h(
      'div',
      null,
      h('h1', null, `${robot.brand} ${robot.model}`),
      h('p', { class: 'mono' }, robot.serial || 'Sin número de serie'),
      h('a', { href: `/r/${robot.publicCode}` }, 'Página pública'),
    ),
    svgImage(svg, 'Código QR de la página pública de este robot'),
  );
}
const history = (repairs, photo, correct) =>
  repairs.length === 0
    ? empty('Todavía no hay intervenciones apuntadas.')
    : h(
        'ol',
        { class: 'spine' },
        repairs.map((r) =>
          h(
            'li',
            null,
            h(
              'div',
              { class: 'row' },
              h('strong', null, r.problem),
              r.corrects && h('span', { class: 'tag' }, 'Corrección'),
              h('span', { class: 'small muted push' }, `${r.shopName} · ${day(r.createdAt)}`),
            ),
            h('p', null, r.work),
            r.parts && h('p', { class: 'small muted' }, `Piezas: ${r.parts}`),
            r.hasPhoto &&
              h('img', {
                class: 'photo',
                loading: 'lazy',
                src: photo(r.id),
                alt: `Foto de la intervención: ${r.problem}`,
              }),
            correct?.(r),
          ),
        ),
      );

async function myRobots(_org, id, { go, reload }) {
  if (id) {
    const robot = await get(`/robots/${id}`);
    const shown = h('div');
    const make = (purpose, text) => async () =>
      shown.replaceChildren(
        code((await api('POST', `/robots/${id}/codes`, { purpose })).code, text),
      );
    return [
      await plate(robot),
      stack(
        panel(
          'Quién puede ver la ficha',
          list(
            robot.shops,
            (s) => [
              grow(s.name),
              action(
                'Quitar acceso',
                async () => {
                  await api('DELETE', `/robots/${id}/shops/${s.organizationId}`);
                  reload();
                },
                { kind: 'danger', confirm: `¿Quitar el acceso a ${s.name}?` },
              ),
            ],
            'Ningún taller tiene acceso.',
          ),
          h(
            'p',
            { class: 'row' },
            action(
              'Dar acceso a un taller',
              make('share', 'Enseña este código en el taller. Solo sirve una vez y caduca pronto.'),
            ),
            action(
              'Traspasar el robot',
              make(
                'transfer',
                'Da este código a su nueva persona dueña. Cuando lo use, dejarás de ver la ficha.',
              ),
            ),
          ),
          shown,
        ),
        h('h2', null, 'Historial'),
        history(robot.repairs, (repair) => `/v1/repairs/${repair}/photo`),
      ),
    ];
  }
  return [
    title('Mis robots', 'Gratis para dueños. Vale cualquier marca.'),
    stack(
      list(
        await get('/robots'),
        robotLine('robots'),
        'Aún no tienes robots. Añade el primero aquí abajo.',
      ),
      h(
        'div',
        { class: 'cards' },
        panel(
          'Añadir un robot',
          form(robotFields, 'Añadir', async (data) =>
            go(`robots/${(await api('POST', '/robots', data)).id}`),
          ),
        ),
        panel(
          'Tengo un código',
          h('p', { class: 'small muted' }, 'Del taller o de quien te vende el robot.'),
          form([['code', 'Código', { autocomplete: 'off' }]], 'Recibir robot', async (data) =>
            go(`robots/${(await api('POST', '/robots/receive', data)).id}`),
          ),
        ),
      ),
    ),
  ];
}

async function shopRobots(org, id, { go, reload }) {
  const base = `/orgs/${org.id}`;
  if (id) {
    const robot = await get(`${base}/robots/${id}`);
    const claim = sessionStorage.getItem(`claim:${id}`);
    const repairForm = (corrects) =>
      form(
        [
          ['problem', 'Problema'],
          ['work', 'Trabajo realizado', { type: 'textarea' }],
          ['parts', 'Piezas', { optional: true }],
          ['photo', 'Foto', { type: 'file', accept: 'image/*', optional: true }],
        ],
        corrects ? 'Guardar corrección' : 'Guardar en el historial',
        async ({ photo, ...data }) => {
          const photoId =
            photo.size > 0
              ? (
                  await api('POST', `${base}/photos`, await toJpeg(photo), {
                    'x-file-name': 'foto.jpg',
                  })
                ).id
              : undefined;
          await api('POST', `${base}/robots/${id}/repairs`, { ...data, photoId, corrects });
          toast('Guardado en el historial.');
          reload();
        },
      );
    const correct = (repair) => {
      const box = h(
        'details',
        null,
        h('summary', null, 'Corregir'),
        h('p', { class: 'small muted' }, 'Lo ya escrito no se borra: se añade una corrección.'),
        repairForm(repair.id),
      );
      return box;
    };
    return [
      await plate(robot),
      stack(
        claim &&
          code(
            claim,
            'Da este código a tu cliente para que tenga la ficha en su cuenta. Dura 30 días y no se vuelve a mostrar al cerrar esta pestaña.',
          ),
        panel('Apuntar una intervención', repairForm()),
        h('h2', null, 'Historial'),
        history(robot.repairs, (repair) => `/v1${base}/repairs/${repair}/photo`, correct),
      ),
    ];
  }
  const results = h(
    'div',
    null,
    list(await get(`${base}/robots`), robotLine('taller'), 'Todavía no hay robots en este taller.'),
  );
  return [
    title('Robots del taller'),
    stack(
      searchBox('Marca, modelo o número de serie', async (q) =>
        results.replaceChildren(
          list(
            await get(`${base}/robots?q=${encodeURIComponent(q)}`),
            robotLine('taller'),
            'Nada coincide con la búsqueda.',
          ),
        ),
      ),
      results,
      h(
        'div',
        { class: 'cards' },
        panel(
          'Registrar en el mostrador',
          form(robotFields, 'Registrar', async (data) => {
            const created = await api('POST', `${base}/robots`, data);
            sessionStorage.setItem(`claim:${created.id}`, created.claimCode);
            go(`taller/${created.id}`);
          }),
        ),
        panel(
          'Mi cliente ya tiene ficha',
          form(
            [['code', 'Código del cliente', { autocomplete: 'off' }]],
            'Abrir ficha',
            async (data) => go(`taller/${(await api('POST', `${base}/robots/connect`, data)).id}`),
          ),
        ),
      ),
    ),
  ];
}

async function files(org, folder, { reload }) {
  const base = `/orgs/${org.id}`;
  const vault = folder === 'boveda' || folder?.startsWith('b-');
  const parentId = folder && folder !== 'boveda' ? folder.replace(/^b-/, '') : null;
  const where = `${parentId ? `folder=${parentId}&` : ''}${vault ? 'vault=1' : ''}`;
  const [items, usage, shares] = await Promise.all([
    get(`${base}/files?${where}`),
    get(`${base}/storage`),
    get(`${base}/shares`),
  ]);
  const shown = h('div');
  const upload = (path, body, name) =>
    api('POST', `${base}/${path}?${where}`, body, { 'x-file-name': encodeURIComponent(name) });
  const line = (f) => {
    if (f.folder)
      return [
        icon('folder'),
        grow(h('a', { href: `#/archivos/${f.vault ? 'b-' : ''}${f.id}` }, f.name)),
        rename(f),
        trash(f),
      ];
    return [
      icon('file'),
      grow(h('a', { href: `/v1${base}/files/${f.id}/content`, download: f.name }, f.name)),
      small(`${size(f.size)} · ${day(f.updatedAt)} · versión ${f.version}`),
      newVersion(f),
      !f.vault &&
        action('Compartir 24 h', async () => {
          const { token } = await api('POST', `${base}/files/${f.id}/share`, { hours: 24 });
          shown.replaceChildren(
            code(
              `${location.origin}/s#${token}`,
              `Quien tenga este enlace podrá descargar «${f.name}» durante 24 horas. No se vuelve a mostrar.`,
            ),
          );
          shown.scrollIntoView({ block: 'center' });
        }),
      rename(f),
      trash(f),
    ];
  };
  const rename = (f) =>
    action('Renombrar', async () => {
      const name = prompt('Nuevo nombre', f.name);
      if (!name || name === f.name) return;
      await api('PATCH', `${base}/files/${f.id}`, { name });
      reload();
    });
  const trash = (f) =>
    action(
      'Papelera',
      async () => {
        await api('DELETE', `${base}/files/${f.id}`);
        reload();
      },
      { kind: 'danger', done: `«${f.name}» está en la papelera durante 30 días.` },
    );
  const newVersion = (f) => {
    const input = h('input', {
      type: 'file',
      hidden: true,
      'aria-label': `Nueva versión de ${f.name}`,
    });
    input.addEventListener('change', async () => {
      try {
        const saved = await api('PUT', `${base}/files/${f.id}/content`, input.files[0], {
          'x-base-version': String(f.version),
        });
        toast(
          saved.conflict
            ? 'Alguien lo cambió antes: tu versión está en una copia aparte.'
            : 'Nueva versión guardada.',
        );
        reload();
      } catch (error) {
        toast(error.message);
      }
    });
    return h(
      'span',
      null,
      action('Nueva versión', async () => input.click()),
      input,
    );
  };
  const folders = items.filter((f) => f.folder);
  const contents = () => [
    folders.length > 0 &&
      h(
        'div',
        { class: 'folders' },
        folders.map((f) =>
          h(
            'article',
            { class: 'folder' },
            h('a', { href: `#/archivos/${f.vault ? 'b-' : ''}${f.id}` }, icon('folder'), f.name),
            h('div', { class: 'row' }, rename(f), trash(f)),
          ),
        ),
      ),
    list(
      items.filter((f) => !f.folder),
      line,
      'No hay archivos en esta carpeta.',
    ),
  ];
  const results = h('div', { class: 'stack' }, contents().filter(Boolean));
  const send = async (files) => {
    for (const file of files) await upload('files', file, file.name);
    reload();
  };
  const picker = h('input', { type: 'file', multiple: true, hidden: true });
  picker.addEventListener('change', () =>
    send(picker.files).catch((error) => toast(error.message)),
  );
  const drop = h(
    'div',
    {
      class: 'drop',
      ondragover: (event) => {
        event.preventDefault();
        drop.classList.add('over');
      },
      ondragleave: () => drop.classList.remove('over'),
      ondrop: (event) => {
        event.preventDefault();
        drop.classList.remove('over');
        send(event.dataTransfer.files).catch((error) => toast(error.message));
      },
    },
    icon('upload'),
    h('p', null, 'Arrastra archivos aquí, hasta 25 MB cada uno'),
    action('Elegir archivos', async () => picker.click(), { kind: '' }),
    picker,
  );
  return [
    title(
      vault ? 'Bóveda personal' : 'Archivos',
      vault
        ? 'Solo la ves tú, ni siquiera quien dirige la organización. El servidor guarda la clave de cifrado, así que no es un sistema de conocimiento cero.'
        : null,
    ),
    h(
      'p',
      { class: 'row' },
      h('a', { href: '#/archivos' }, 'Archivos'),
      ' · ',
      h('a', { href: '#/archivos/boveda' }, 'Bóveda personal'),
    ),
    stack(
      shown,
      drop,
      searchBox('Buscar por nombre o por texto', async (q) =>
        results.replaceChildren(
          ...(q
            ? [
                list(
                  await get(`${base}/files?q=${encodeURIComponent(q)}`),
                  line,
                  'Nada coincide con la búsqueda.',
                ),
              ]
            : contents().filter(Boolean)),
        ),
      ),
      results,
      h(
        'div',
        { class: 'cards' },
        panel(
          'Escanear papel',
          h('p', { class: 'small muted' }, 'Haz una foto por página. Se guardan como un PDF.'),
          form(
            [
              ['name', 'Nombre del documento'],
              ['pages', 'Páginas', { type: 'file', accept: 'image/*', multiple: true }],
            ],
            'Crear PDF',
            async ({ name }, node) => {
              const parts = [];
              for (const page of node.elements.pages.files) {
                const jpeg = await toJpeg(page);
                const length = new DataView(new ArrayBuffer(4));
                length.setUint32(0, jpeg.size);
                parts.push(length.buffer, jpeg);
              }
              await upload('scans', new Blob(parts), `${name}.pdf`);
              reload();
            },
          ),
        ),
        panel(
          'Nueva carpeta',
          form([['name', 'Nombre']], 'Crear carpeta', async ({ name }) => {
            await api('POST', `${base}/folders`, { name, parentId, vault });
            reload();
          }),
        ),
      ),
      panel(
        'Espacio',
        h(
          'p',
          null,
          usage.quota === null ? size(usage.used) : `${size(usage.used)} de ${size(usage.quota)}`,
        ),
        usage.quota !== null &&
          h('progress', {
            class: 'bar',
            max: usage.quota,
            value: usage.used,
            'aria-label': 'Espacio usado',
          }),
      ),
      shares.length > 0 &&
        panel(
          'Enlaces activos',
          list(
            shares,
            (s) => [
              grow(s.name),
              small(`Caduca ${moment(s.expiresAt)} · abierto ${s.opened} veces`),
              action(
                'Anular',
                async () => {
                  await api('DELETE', `${base}/shares/${s.id}`);
                  reload();
                },
                { kind: 'danger' },
              ),
            ],
            '',
          ),
        ),
    ),
  ];
}
async function trashView(org, _id, { reload }) {
  const base = `/orgs/${org.id}`;
  return [
    title('Papelera', 'Pasados 30 días se borra para siempre.'),
    stack(
      list(
        await get(`${base}/trash`),
        (f) => [
          grow(f.name),
          small(`Desde ${day(f.trashedAt)}`),
          action('Recuperar', async () => {
            await api('POST', `${base}/trash/${f.id}/restore`);
            reload();
          }),
        ],
        'La papelera está vacía.',
      ),
      h('a', { href: '#/archivos' }, 'Volver a archivos'),
    ),
  ];
}

const statusNames = {
  registered: 'Registrado',
  review: 'En revisión',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  archived: 'Archivado',
};
const nextSteps = {
  registered: [['review', 'Enviar a revisión']],
  review: [
    ['approved', 'Aprobar'],
    ['rejected', 'Rechazar'],
  ],
  rejected: [['review', 'Volver a revisar']],
  approved: [['archived', 'Archivar']],
  archived: [],
};
async function records(org, _id, { reload }) {
  const base = `/orgs/${org.id}`;
  const [items, available] = await Promise.all([get(`${base}/records`), get(`${base}/files`)]);
  const line = (r) => [
    h('span', { class: 'mono' }, r.number),
    grow(
      h('strong', null, r.title),
      h('br'),
      small(
        [
          r.type,
          r.expiresOn && `caduca ${day(r.expiresOn)}`,
          r.retainUntil && `conservar hasta ${day(r.retainUntil)}`,
          ...r.files.map((f) => f.name),
        ]
          .filter(Boolean)
          .join(' · '),
      ),
    ),
    h(
      'span',
      { class: `tag ${{ approved: 'good', rejected: 'bad' }[r.status] ?? ''}` },
      statusNames[r.status],
    ),
    nextSteps[r.status].map(([status, label]) =>
      action(label, async () => {
        await api('POST', `${base}/records/${r.id}/status`, { status });
        reload();
      }),
    ),
  ];
  const results = h('div', null, list(items, line, 'Todavía no hay expedientes.'));
  return [
    title(
      'Expedientes',
      'Registro interno de tu organización. No es un registro oficial ni una firma legal.',
    ),
    stack(
      searchBox('Número, tipo o título', async (q) =>
        results.replaceChildren(
          list(
            await get(`${base}/records?q=${encodeURIComponent(q)}`),
            line,
            'Nada coincide con la búsqueda.',
          ),
        ),
      ),
      results,
      panel(
        'Registrar un documento',
        form(
          [
            ['type', 'Tipo (factura, contrato…)'],
            ['title', 'Título'],
            [
              'file',
              'Archivo',
              {
                optional: true,
                options: [
                  ['', 'Ninguno'],
                  ...available.filter((f) => !f.folder).map((f) => [f.id, f.name]),
                ],
              },
            ],
            ['expiresOn', 'Caduca el', { type: 'date', optional: true }],
            ['retainUntil', 'Conservar hasta', { type: 'date', optional: true }],
            ['notes', 'Notas', { type: 'textarea', optional: true }],
          ],
          'Registrar',
          async ({ file, ...data }) => {
            const { number } = await api('POST', `${base}/records`, {
              ...data,
              fileIds: file ? [file] : [],
            });
            toast(`Registrado con el número ${number}.`);
            reload();
          },
        ),
      ),
    ),
  ];
}

const noteFields = (note = {}) => [
  ['title', 'Título', { value: note.title }],
  ['body', 'Texto', { type: 'textarea', rows: 12, optional: true, value: note.body }],
];
async function notes(org, id, { go, reload }) {
  const base = `/orgs/${org.id}/notes`;
  if (id === 'nueva')
    return [
      title('Nota nueva'),
      stack(
        form(noteFields(), 'Guardar', async (data) =>
          go(`notas/${(await api('POST', base, data)).id}`),
        ),
      ),
    ];
  if (id) {
    const note = await get(`${base}/${id}`);
    return [
      title('Nota', `Versión ${note.version}. Las anteriores se conservan.`),
      stack(
        form(noteFields(note), 'Guardar', async (data) => {
          await api('PUT', `${base}/${id}`, { ...data, version: note.version });
          toast('Nota guardada.');
          reload();
        }),
        h(
          'div',
          { class: 'row' },
          h('a', { href: '#/notas' }, 'Volver a notas'),
          h('a', { href: `#/presentacion/${id}` }, 'Usar como presentación'),
        ),
      ),
    ];
  }
  const line = (n) =>
    grow(h('a', { href: `#/notas/${n.id}` }, n.title), h('br'), small(n.body.slice(0, 140)));
  const results = h('div', null, list(await get(base), line, 'Todavía no hay notas.'));
  return [
    title('Notas'),
    stack(
      h('p', null, h('a', { class: 'button', href: '#/notas/nueva' }, 'Escribir nota')),
      searchBox('Buscar en las notas', async (q) =>
        results.replaceChildren(
          list(
            await get(`${base}?q=${encodeURIComponent(q)}`),
            line,
            'Nada coincide con la búsqueda.',
          ),
        ),
      ),
      results,
    ),
  ];
}
const repeats = { no: 'No', day: 'Cada día', week: 'Cada semana', month: 'Cada mes' };
async function calendar(org, _id, { reload }) {
  const base = `/orgs/${org.id}/appointments`;
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 60 * 86_400_000);
  return [
    title('Agenda', 'Próximos 60 días, en la hora de este dispositivo.'),
    stack(
      form(
        [
          ['title', 'Cita'],
          ['startsAt', 'Empieza', { type: 'datetime-local' }],
          ['endsAt', 'Termina', { type: 'datetime-local' }],
          ['repeats', 'Se repite', { options: Object.entries(repeats) }],
          ['until', 'Repetir hasta', { type: 'date', optional: true }],
        ],
        'Añadir',
        async (data) => {
          const { overlaps } = await api('POST', base, {
            title: data.title,
            startsAt: new Date(data.startsAt).toISOString(),
            endsAt: new Date(data.endsAt).toISOString(),
            repeats: data.repeats,
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...(data.until ? { until: new Date(`${data.until}T23:59:59`).toISOString() } : {}),
          });
          toast(
            overlaps > 0 ? `Cita guardada. Coincide con otras: ${overlaps}.` : 'Cita guardada.',
          );
          reload();
        },
        { inline: true },
      ),
      list(
        await get(`${base}?from=${from.toISOString()}&to=${to.toISOString()}`),
        (a) => [
          grow(a.title),
          a.repeats !== 'no' && small(repeats[a.repeats]),
          small(`${moment(a.startsAt)} – ${moment(a.endsAt)}`),
          action(
            'Borrar',
            async () => {
              await api('DELETE', `${base}/${a.id}`);
              reload();
            },
            {
              kind: 'danger',
              confirm: `¿Borrar «${a.title}»${a.repeats === 'no' ? '' : ' y todas sus repeticiones'}?`,
            },
          ),
        ],
        'No hay citas en los próximos 60 días.',
      ),
      h(
        'a',
        { href: `/v1/orgs/${org.id}/agenda.ics`, download: 'agenda.ics' },
        'Llevar a otra agenda (.ics)',
      ),
    ),
  ];
}

async function chat(org, id, { go }) {
  const base = `/orgs/${org.id}`;
  const channels = await get(`${base}/channels`);
  const create = form(
    [['name', 'Canal nuevo']],
    'Crear canal',
    async (data) => go(`mensajes/${(await api('POST', `${base}/channels`, data)).id}`),
    { inline: true },
  );
  const channel = channels.find((c) => c.id === id) ?? channels[0];
  if (!channel)
    return [title('Mensajes'), stack(empty('Crea el primer canal para empezar.'), create)];
  const box = h('ul', {
    class: 'list chat',
    'aria-live': 'polite',
    'aria-label': `Mensajes de ${channel.name}`,
  });
  const readers = h('p', { class: 'small muted' });
  let since = 0;
  const more = async () => {
    const news = (await get(`${base}/channels/${channel.id}/messages?since=${since}`)).filter(
      (m) => m.seq > since,
    );
    for (const m of news) {
      since = m.seq;
      box.append(
        h(
          'li',
          null,
          grow(
            h('strong', null, m.author),
            ' ',
            small(moment(m.createdAt)),
            h('br'),
            m.removed ? h('em', { class: 'muted' }, 'Mensaje retirado') : m.body,
          ),
          !m.removed &&
            action('Denunciar', async () => {
              const reason = prompt('¿Qué problema tiene este mensaje?');
              if (reason) {
                await api('POST', `${base}/messages/${m.id}/report`, { reason });
                toast('Denuncia enviada a quien administra.');
              }
            }),
        ),
      );
    }
    const seen = `${base}/channels/${channel.id}/seen`;
    if (news.length > 0) {
      box.scrollTop = box.scrollHeight;
      if (!document.hidden) await api('POST', seen, { seq: since });
    }
    const names = (await get(seen)).filter((r) => r.seq >= since).map((r) => r.name);
    readers.textContent = since > 0 && names.length > 0 ? `Leído por ${names.join(', ')}` : '';
  };
  await more();
  onLive(org.id, 'channels', box, more);
  const allowed = (path) =>
    get(`${base}/${path}`).catch((error) => {
      if (error.status === 403) return null;
      throw error;
    });
  const [appeals, removed] = await Promise.all([allowed('appeals'), get(`${base}/removed`)]);
  const summary = h('div', { 'aria-live': 'polite' });
  const reports = await get(`${base}/reports`).catch((error) => {
    if (error.status === 403) return [];
    throw error;
  });
  return [
    title(`Mensajes: ${channel.name}`, channel.rules && `Normas: ${channel.rules}`),
    h(
      'p',
      { class: 'row' },
      channels.map((c) =>
        h(
          'a',
          { class: c.id === channel.id ? 'button' : 'button quiet', href: `#/mensajes/${c.id}` },
          c.name,
        ),
      ),
    ),
    stack(
      box,
      readers,
      form(
        [['body', 'Mensaje', { maxlength: 4000, autocomplete: 'off' }]],
        'Enviar',
        async (data, node) => {
          await api('POST', `${base}/channels/${channel.id}/messages`, data);
          node.reset();
          await more();
        },
        { inline: true },
      ),
      h(
        'div',
        { class: 'row' },
        action('Resumir', async () => {
          const s = await get(`${base}/channels/${channel.id}/summary`);
          const quotes = (items, none) =>
            list(items, (m) => [grow(h('strong', null, m.author), ' ', m.body)], none);
          summary.replaceChildren(
            panel(
              `Resumen de ${s.messages} mensajes`,
              small('Son frases tal como se escribieron. No se ha enviado nada fuera.'),
              quotes(s.points, 'No hay un tema que se repita.'),
              s.questions.length > 0 && [h('h3', null, 'Preguntas'), quotes(s.questions, '')],
            ),
          );
        }),
      ),
      summary,
      create,
      appeals &&
        h(
          'details',
          { class: 'panel' },
          h('summary', null, 'Normas del canal'),
          form(
            [['rules', 'Normas', { type: 'textarea', optional: true, value: channel.rules }]],
            'Guardar normas',
            async (data) => {
              await api('PUT', `${base}/channels/${channel.id}/rules`, data);
              toast('Normas guardadas.');
            },
          ),
        ),
      removed.length > 0 &&
        panel(
          'Mensajes tuyos retirados',
          list(removed, (m) => [
            grow(m.body),
            m.decision === 'reject'
              ? small('Apelación rechazada')
              : m.appealed
                ? small('Apelación en revisión')
                : action('Apelar', async () => {
                    const reason = prompt('¿Por qué debería volver?');
                    if (!reason) return;
                    await api('POST', `${base}/messages/${m.id}/appeal`, { reason });
                    toast('Enviada. La decidirá otra persona.');
                  }),
          ]),
        ),
      appeals?.length > 0 &&
        panel(
          'Apelaciones por decidir',
          list(appeals, (a) => [
            grow(a.body, h('br'), small(`Motivo: ${a.reason}`)),
            ['accept', 'reject'].map((decision) =>
              action(decision === 'accept' ? 'Devolver mensaje' : 'Rechazar', async () => {
                await api('POST', `${base}/appeals/${a.id}`, { decision });
                go(`mensajes/${channel.id}`);
              }),
            ),
          ]),
        ),
      reports.length > 0 &&
        panel(
          'Denuncias por revisar',
          list(
            reports,
            (r) => {
              const decide = (decision, label, kind) =>
                action(
                  label,
                  async () => {
                    await api('POST', `${base}/reports/${r.id}`, { decision });
                    go(`mensajes/${channel.id}`);
                  },
                  { kind },
                );
              return [
                grow(r.body, h('br'), small(`Motivo: ${r.reason}`)),
                decide('remove', 'Retirar mensaje', 'danger'),
                decide('keep', 'Dejarlo'),
              ];
            },
            '',
          ),
        ),
    ),
  ];
}
async function study(org, _id, { reload }) {
  const base = `/orgs/${org.id}/cards`;
  const { due, progress } = await get(base);
  const [card] = due;
  const reply = (correct) => async () => {
    const { intervalDays } = await api('POST', `${base}/${card.id}/answer`, { correct });
    toast(`Volverá a salir en ${intervalDays} día${intervalDays === 1 ? '' : 's'}.`);
    reload();
  };
  return [
    title(
      'Tarjetas de estudio',
      `${progress.cards} tarjetas · ${progress.correct} de ${progress.answers} respuestas acertadas`,
    ),
    stack(
      card
        ? panel(
            card.question,
            h(
              'details',
              null,
              h('summary', null, 'Ver respuesta'),
              h('p', null, card.answer),
              h(
                'div',
                { class: 'row' },
                action('La sabía', reply(true)),
                action('No la sabía', reply(false)),
              ),
            ),
          )
        : empty(
            progress.cards
              ? 'Hoy no te toca repasar nada más.'
              : 'Crea la primera tarjeta aquí abajo.',
          ),
      panel(
        'Nueva tarjeta',
        form(
          [
            ['question', 'Pregunta'],
            ['answer', 'Respuesta', { type: 'textarea' }],
          ],
          'Crear',
          async (data) => {
            await api('POST', base, data);
            reload();
          },
        ),
      ),
    ),
  ];
}
async function design() {
  const result = h('div', { 'aria-live': 'polite' });
  return [
    title(
      'Diseño',
      'Una pieza cuadrada para redes o el mostrador. Se rechazan los colores que no se leerían bien.',
    ),
    stack(
      form(
        [
          ['title', 'Título'],
          ['subtitle', 'Texto', { optional: true }],
          ['background', 'Fondo', { type: 'color', value: '#1b1f3b' }],
          ['color', 'Letra', { type: 'color', value: '#ffffff' }],
        ],
        'Crear pieza',
        async (data) => {
          const { svg } = await api('POST', '/design/card', data);
          const image = svgImage(svg, `Pieza: ${data.title}`);
          image.className = 'photo';
          result.replaceChildren(
            image,
            h(
              'p',
              null,
              h('a', { class: 'button', download: 'pieza.svg', href: image.src }, 'Descargar SVG'),
            ),
          );
        },
      ),
      result,
    ),
  ];
}

const roles = [
  ['guest', 'Invitado'],
  ['member', 'Miembro'],
  ['manager', 'Responsable'],
  ['admin', 'Administrador'],
  ['owner', 'Propietario'],
];
const roleName = (id) => roles.find(([role]) => role === id)?.[1] ?? id;
async function team(org, _id, { me, reload }) {
  const base = `/orgs/${org.id}`;
  const { members, invitations } = await get(`${base}/members`);
  const canManage = ['admin', 'owner'].includes(org.role);
  const line = (m) => {
    const editable = canManage && m.role !== 'owner' && m.email !== me.email;
    return [
      grow(m.name, h('br'), small(m.email)),
      editable
        ? h(
            'select',
            {
              'aria-label': `Puesto de ${m.name}`,
              class: 'push',
              onchange: async (e) => {
                try {
                  await api('PATCH', `${base}/members/${m.userId}`, { role: e.target.value });
                  toast('Puesto cambiado.');
                } catch (error) {
                  toast(error.message);
                }
                reload();
              },
            },
            roles
              .slice(0, 4)
              .map(([id, name]) => h('option', { value: id, selected: id === m.role }, name)),
          )
        : h('span', { class: 'tag' }, roleName(m.role)),
      editable &&
        action(
          'Quitar',
          async () => {
            await api('DELETE', `${base}/members/${m.userId}`);
            reload();
          },
          { kind: 'danger', confirm: `¿Quitar a ${m.name} de la organización?` },
        ),
    ];
  };
  return [
    title('Equipo', org.name),
    stack(
      list(members, line, ''),
      invitations.length > 0 &&
        panel(
          'Invitaciones pendientes',
          list(
            invitations,
            (i) => [
              grow(i.email),
              small(`${roleName(i.role)} · caduca ${day(i.expiresAt)}`),
              canManage &&
                action(
                  'Anular',
                  async () => {
                    await api('DELETE', `${base}/invitations/${i.id}`);
                    reload();
                  },
                  { kind: 'danger' },
                ),
            ],
            '',
          ),
        ),
      canManage &&
        panel(
          'Invitar',
          form(
            [
              ['email', 'Correo', { type: 'email' }],
              ['role', 'Puesto', { options: roles.slice(0, 4), value: 'member' }],
            ],
            'Enviar invitación',
            async (data) => {
              await api('POST', `${base}/invitations`, data);
              toast('Invitación preparada.');
              reload();
            },
            { inline: true },
          ),
        ),
    ),
  ];
}
const featureNames = {
  'vertebra.repairs': 'Fichas de robots',
  'ai.requests': 'Preguntas al asistente este mes',
  'cloud.bytes': 'Espacio para archivos',
};
async function settings(org, _id, { reload }) {
  const base = `/orgs/${org.id}`;
  const allow = (promise) =>
    promise.catch((error) => {
      if (error.status === 403) return null;
      throw error;
    });
  const [plans, keys, events] = await Promise.all([
    allow(get(`${base}/billing`)),
    allow(get(`${base}/keys`)),
    allow(get(`${base}/audit`)),
  ]);
  const shown = h('div');
  const quota = (f) =>
    f.quota === null
      ? 'sin límite'
      : f.feature === 'cloud.bytes'
        ? size(f.quota)
        : `${f.used} de ${f.quota}`;
  return [
    title('Plan y ajustes', org.name),
    stack(
      panel(
        'Plan',
        plans === null
          ? h('p', { class: 'muted' }, 'Tu puesto no permite ver el plan.')
          : list(
              plans,
              (p) => [
                grow(
                  h('strong', null, p.plan),
                  h('br'),
                  small(
                    p.features
                      .map((f) => `${featureNames[f.feature] ?? f.feature}: ${quota(f)}`)
                      .join(' · '),
                  ),
                ),
                h(
                  'span',
                  { class: `tag ${p.active ? 'good' : 'bad'}` },
                  p.active ? `Hasta ${day(p.endsAt)}` : 'Caducado',
                ),
              ],
              'No tienes ningún plan. Todavía no se puede contratar desde aquí: los pagos no están conectados.',
            ),
      ),
      keys &&
        panel(
          'Claves de API',
          h(
            'p',
            { class: 'small muted' },
            'Permiten que otro programa lea robots, tareas y notas. No pueden cambiar nada.',
          ),
          shown,
          list(
            keys,
            (k) => [
              grow(k.name),
              h('span', { class: 'mono small' }, k.hint),
              action(
                'Anular',
                async () => {
                  await api('DELETE', `${base}/keys/${k.id}`);
                  reload();
                },
                {
                  kind: 'danger',
                  confirm: `¿Anular la clave «${k.name}»? Lo que la use dejará de funcionar.`,
                },
              ),
            ],
            'No hay claves.',
          ),
          h('p'),
          form(
            [['name', 'Para qué es']],
            'Crear clave',
            async (data) =>
              shown.replaceChildren(
                code(
                  (await api('POST', `${base}/keys`, data)).secret,
                  'Cópiala ahora: no se vuelve a mostrar.',
                ),
              ),
            { inline: true },
          ),
        ),
      events &&
        panel(
          'Actividad',
          h(
            'details',
            null,
            h('summary', null, `Últimas ${events.length} acciones`),
            list(
              events,
              (e) => [grow(h('span', { class: 'mono' }, e.action)), small(moment(e.occurredAt))],
              'Sin actividad.',
            ),
          ),
        ),
    ),
  ];
}
async function inbox(_org, _id, { reload }) {
  const items = await get('/me/notifications');
  return [
    title('Avisos'),
    stack(
      list(
        items,
        (n) => [
          grow(h('strong', null, n.title), h('br'), n.body, ' ', small(moment(n.createdAt))),
          !n.readAt &&
            action('Marcar como leído', async () => {
              await api('POST', `/me/notifications/${n.id}/read`);
              reload();
            }),
        ],
        'No tienes avisos.',
      ),
    ),
  ];
}
async function account(_org, _id, { me, reload }) {
  const sessions = await get('/me/sessions');
  const device = (agent) =>
    `${/Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : 'Otro programa'} en ${/Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iPhone o iPad' : /Windows/.test(agent) ? 'Windows' : /Mac/.test(agent) ? 'Mac' : 'otro sistema'}`;
  return [
    title('Mi cuenta', me.email),
    stack(
      h(
        'div',
        { class: 'cards' },
        panel(
          'Nombre',
          form([['name', 'Nombre', { value: me.name }]], 'Guardar', async (data) => {
            await api('PATCH', '/me', data);
            toast('Nombre cambiado.');
            reload();
          }),
        ),
        panel(
          'Contraseña',
          form(
            [
              [
                'current',
                'Contraseña actual',
                { type: 'password', autocomplete: 'current-password' },
              ],
              [
                'next',
                'Contraseña nueva',
                { type: 'password', minlength: 12, autocomplete: 'new-password' },
              ],
            ],
            'Cambiar',
            async (data, node) => {
              await api('POST', '/me/password', data);
              node.reset();
              toast('Contraseña cambiada.');
            },
          ),
        ),
      ),
      await secondFactor(reload),
      panel(
        'Sesiones abiertas',
        list(
          sessions,
          (s) => [
            grow(device(s.userAgent)),
            small(day(s.createdAt)),
            s.current
              ? h('span', { class: 'tag good' }, 'Esta')
              : action(
                  'Cerrar',
                  async () => {
                    await api('DELETE', `/me/sessions/${s.id}`);
                    reload();
                  },
                  { kind: 'danger' },
                ),
          ],
          '',
        ),
      ),
      panel(
        'Tus datos',
        h(
          'p',
          null,
          h(
            'a',
            { class: 'button quiet', href: '/v1/me/export', download: 'mis-datos.json' },
            'Descargar mis datos',
          ),
        ),
        h(
          'details',
          null,
          h('summary', null, 'Borrar mi cuenta'),
          h('p', null, 'Se borra pasado un plazo. Si vuelves a entrar antes, se cancela.'),
          form(
            [['password', 'Contraseña', { type: 'password', autocomplete: 'current-password' }]],
            'Pedir el borrado',
            async (data) => {
              await api('POST', '/me/deletion', data);
              reload();
            },
          ),
        ),
      ),
    ),
  ];
}
async function admin(_org, _id, { reload }) {
  const data = await get('/admin');
  return [
    title('Administración', 'Cada vez que se abre esta página queda registrado.'),
    stack(
      list(
        data.organizations,
        (o) => [
          grow(o.name),
          small(`${o.members} personas`),
          h(
            'span',
            { class: `tag ${o.status === 'active' ? 'good' : 'bad'}` },
            o.status === 'active'
              ? 'Activa'
              : o.status === 'suspended'
                ? 'Suspendida'
                : 'Eliminada',
          ),
          o.status !== 'deleted' &&
            (o.status === 'active'
              ? action(
                  'Suspender',
                  async () => {
                    await api('POST', `/admin/orgs/${o.id}/suspend`);
                    reload();
                  },
                  { kind: 'danger', confirm: `¿Suspender ${o.name}? Nadie podrá entrar.` },
                )
              : action('Reactivar', async () => {
                  await api('POST', `/admin/orgs/${o.id}/reactivate`);
                  reload();
                })),
        ],
        'No hay organizaciones.',
      ),
      panel(
        'Activar un plan a mano',
        h('p', { class: 'small muted' }, 'No cobra nada: los pagos no están conectados.'),
        form(
          [
            [
              'org',
              'Organización',
              {
                options: data.organizations
                  .filter((o) => o.status === 'active')
                  .map((o) => [o.id, o.name]),
              },
            ],
            ['plan', 'Plan', { options: data.plans.map((p) => [p.id, `${p.name} (${p.id})`]) }],
            ['days', 'Días', { type: 'number', min: 1, max: 366, value: 30 }],
          ],
          'Activar',
          async ({ org, plan, days }) => {
            await api('POST', `/admin/orgs/${org}/plan`, { plan, days: Number(days) });
            toast('Plan activado.');
          },
          { inline: true },
        ),
      ),
    ),
  ];
}

export async function publicRobot(id) {
  const box = (...children) =>
    h(
      'main',
      { class: 'center' },
      h('p', null, h('a', { class: 'brand', href: '/' }, 'ONE')),
      children,
    );
  try {
    const robot = await get(`/public/robots/${encodeURIComponent(id)}`);
    return box(
      h(
        'div',
        { class: 'plate' },
        h(
          'div',
          null,
          h('h1', null, `${robot.brand} ${robot.model}`),
          h(
            'p',
            null,
            robot.repairs === 1
              ? '1 intervención apuntada'
              : `${robot.repairs} intervenciones apuntadas`,
          ),
        ),
      ),
      h('p'),
      h(
        'p',
        { class: 'small muted' },
        'Lo apuntan los talleres; no garantiza el estado del robot. Los detalles solo los ve quien tiene el robot y los talleres que elige.',
      ),
      h('a', { class: 'button', href: '/app' }, 'Es mi robot'),
    );
  } catch (error) {
    return box(
      h(
        'p',
        { class: 'notice bad', role: 'alert' },
        error.status === 404 ? 'No hay ningún robot con ese código.' : error.message,
      ),
    );
  }
}
export const publicShare = (token) =>
  h(
    'main',
    { class: 'center' },
    h('h1', null, 'Te han enviado un archivo'),
    h(
      'p',
      null,
      'Descárgalo solo si conoces a quien te ha pasado el enlace. No lo ha revisado ningún antivirus.',
    ),
    action(
      'Descargar',
      async () => {
        const response = await fetch(`/v1/public/shares/${encodeURIComponent(token)}`).catch(
          () => null,
        );
        if (!response?.ok)
          throw new Error(
            response?.status === 404
              ? 'El enlace ya no vale: ha caducado o lo han anulado.'
              : 'No se ha podido descargar. Inténtalo de nuevo.',
          );
        const name = decodeURIComponent(
          response.headers.get('content-disposition')?.split("''")[1] ?? 'archivo',
        );
        const url = URL.createObjectURL(await response.blob());
        h('a', { href: url, download: name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      { kind: '' },
    ),
  );

export const views = {
  ...deskViews,
  ...hqViews,
  ...workViews,
  ...studioViews,
  ...opsViews,
  ...mediaViews,
  robots: myRobots,
  avisos: inbox,
  cuenta: account,
  taller: shopRobots,
  archivos: files,
  papelera: trashView,
  expedientes: records,
  notas: notes,
  agenda: calendar,
  mensajes: chat,
  estudio: study,
  diseno: design,
  equipo: team,
  ajustes: settings,
  admin,
};
