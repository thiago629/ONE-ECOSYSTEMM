/** Mapa del escritorio. Cada persona enciende solo lo que usa; los permisos los decide el servidor. */
export const modules = [
  [
    'hq',
    'Agentes',
    'Una plantilla de agentes que revisa tu empresa y te pide permiso antes de cambiar algo.',
    [
      ['oficina', 'Oficina'],
      ['encargos', 'Trabajos'],
      ['hallazgos', 'Hallazgos'],
      ['investigacion', 'Investigación'],
      ['control', 'Control'],
    ],
  ],
  [
    'ai',
    'AI',
    'Asistente propio que busca, recuerda y propone acciones.',
    [
      ['asistente', 'Asistente'],
      ['memoria', 'Memoria'],
    ],
  ],
  [
    'workspace',
    'Workspace',
    'Tareas, proyectos, notas y agenda.',
    [
      ['tareas', 'Tareas'],
      ['proyectos', 'Proyectos'],
      ['notas', 'Notas'],
      ['agenda', 'Agenda'],
    ],
  ],
  [
    'cloud',
    'Cloud',
    'Archivos cifrados, versiones, bóveda y expedientes.',
    [
      ['archivos', 'Archivos'],
      ['expedientes', 'Expedientes'],
      ['papelera', 'Papelera'],
    ],
  ],
  [
    'business',
    'Business',
    'Robots del taller, clientes, ventas y equipo.',
    [
      ['taller', 'Robots'],
      ['clientes', 'Clientes'],
      ['ventas', 'Ventas'],
      ['equipo', 'Equipo'],
    ],
  ],
  ['finance', 'Finance', 'Ingresos, gastos y topes por categoría.', [['finanzas', 'Finanzas']]],
  [
    'create',
    'Create',
    'Imágenes, presentaciones y piezas para redes.',
    [
      ['imagen', 'Imagen'],
      ['presentacion', 'Presentaciones'],
      ['diseno', 'Piezas'],
    ],
  ],
  [
    'learn',
    'Learn',
    'Cursos con preguntas y tarjetas de repaso.',
    [
      ['cursos', 'Cursos'],
      ['estudio', 'Tarjetas'],
    ],
  ],
  ['connect', 'Connect', 'Canales y mensajes del equipo.', [['mensajes', 'Mensajes']]],
  [
    'security',
    'Security',
    'Sesiones, enlaces, claves y registro de actividad.',
    [
      ['seguridad', 'Revisión'],
      ['ajustes', 'Claves y actividad'],
      ['cuenta', 'Mi cuenta'],
    ],
  ],
].map(([id, name, note, pages]) => ({ id, name, note, pages }));
export const enabled = (me) => modules.filter((m) => !me.modules || me.modules.includes(m.id));
export const moduleOf = (page) => modules.find((m) => m.pages.some(([id]) => id === page));
/** Páginas que no necesitan una organización. */
export const personal = [
  'inicio',
  'robots',
  'avisos',
  'cuenta',
  'modulos',
  'planes',
  'imagen',
  'presentacion',
  'nueva',
  'invitacion',
  'admin',
  'diseno',
];
