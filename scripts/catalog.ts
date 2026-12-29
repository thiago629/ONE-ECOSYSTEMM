import { readFileSync, writeFileSync } from 'node:fs';

export interface Engine {
  id: string;
  name: string;
  owner: string;
  phase: number;
  origin: string;
  does: string;
  needs: string[];
  absorbs: string[];
  /** Lo que de verdad funciona hoy, no lo previsto. */
  state: 'hecho' | 'parcial' | 'pendiente';
  missing: string;
}

export const CATALOG = 'catalog/engines.json';
export const DOCUMENT = 'docs/master/ENGINE-MASTER-CATALOG.md';

export function validateCatalog(engines: Engine[]): string[] {
  const errors: string[] = [];
  const byId = new Map(engines.map((engine) => [engine.id, engine]));
  const names = new Map<string, string>();

  for (const engine of engines) {
    if ((engine.state === 'hecho') !== (engine.missing === ''))
      errors.push(`${engine.id}: di qué falta, o márcalo como hecho`);
    const own = new Set([engine.id, engine.name, ...engine.absorbs].map((n) => n.toLowerCase()));
    for (const name of own) {
      const previous = names.get(name);
      if (previous) errors.push(`"${name}" repetido en ${previous} y ${engine.id}`);
      names.set(name, engine.id);
    }
    for (const need of engine.needs) {
      const target = byId.get(need);
      if (!target) errors.push(`${engine.id} necesita "${need}", que no existe`);
      else if (target.phase > engine.phase)
        errors.push(`${engine.id} necesita ${need}, que es de una fase posterior`);
    }
  }

  const done = new Set<string>();
  const visit = (id: string, path: string[]): void => {
    if (path.includes(id)) {
      errors.push(`ciclo: ${[...path, id].join(' → ')}`);
      return;
    }
    if (done.has(id)) return;
    for (const need of byId.get(id)?.needs ?? []) visit(need, [...path, id]);
    done.add(id);
  };
  for (const engine of engines) visit(engine.id, []);
  return errors;
}

export function renderCatalog(engines: Engine[]): string {
  const merged = engines.reduce((total, engine) => total + engine.absorbs.length, 0);
  const count = (state: Engine['state']) => engines.filter((e) => e.state === state).length;
  const lines = [
    '# Catálogo maestro de motores',
    '',
    `> Generado desde \`${CATALOG}\` con \`npm run catalog\`. No lo edites a mano.`,
    '',
    `**${engines.length} motores** con un único dueño cada uno. Reúnen otros ${merged} nombres de los prompts que eran repetidos o partes del mismo trabajo.`,
    '',
    'Un motor es un módulo, no un servidor. El estado dice lo que funciona hoy en un solo ordenador, no lo previsto.',
    '',
    `Estado: **${count('hecho')} hechos**, **${count('parcial')} a medias** y **${count('pendiente')} pendientes**.`,
    '',
    'Origen: **A** propio · **B** propio sobre código abierto · **C** servicio externo integrado · **D** infraestructura alquilada · **E** investigación futura.',
  ];
  for (const owner of new Set(engines.map((engine) => engine.owner))) {
    lines.push('', `## ${owner}`, '');
    lines.push(
      '| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |',
      '|---|---|---|---|---|---|---|---|',
    );
    for (const e of engines.filter((engine) => engine.owner === owner))
      lines.push(
        `| **${e.name}** \`${e.id}\` | ${e.does} | ${e.state} | ${e.missing || '—'} | ${String(e.phase).padStart(2, '0')} | ${e.origin} | ${e.needs.join(', ') || '—'} | ${e.absorbs.join(', ') || '—'} |`,
      );
  }
  return `${lines.join('\n')}\n`;
}

export const readCatalog = (): Engine[] => JSON.parse(readFileSync(CATALOG, 'utf8'));

if (import.meta.main) {
  const engines = readCatalog();
  const errors = validateCatalog(engines);
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else if (process.argv.includes('--write')) {
    writeFileSync(DOCUMENT, renderCatalog(engines));
    console.log(`${engines.length} motores escritos en ${DOCUMENT}`);
  }
}
