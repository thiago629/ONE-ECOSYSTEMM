import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Engine, renderCatalog, validateCatalog } from '../scripts/catalog.ts';
import { findBoundaryErrors, findBrokenLinks, findSecrets } from '../scripts/check-repo.ts';

const engine = (id: string, extra: Partial<Engine> = {}): Engine => ({
  id,
  name: id,
  owner: 'CORE',
  phase: 2,
  origin: 'A',
  does: 'algo',
  needs: [],
  absorbs: [],
  state: 'hecho',
  missing: '',
  ...extra,
});

test('catálogo: acepta motores correctos', () => {
  assert.deepEqual(validateCatalog([engine('a'), engine('b', { needs: ['a'] })]), []);
});

test('catálogo: detecta duplicados, dependencias que no existen, ciclos y fases imposibles', () => {
  assert.match(validateCatalog([engine('a'), engine('a')]).join(), /repetido/);
  assert.match(
    validateCatalog([engine('a', { absorbs: ['X'] }), engine('b', { absorbs: ['x'] })]).join(),
    /repetido/,
  );
  assert.match(validateCatalog([engine('a', { needs: ['z'] })]).join(), /no existe/);
  assert.match(
    validateCatalog([engine('a', { needs: ['b'] }), engine('b', { needs: ['a'] })]).join(),
    /ciclo/,
  );
  assert.match(
    validateCatalog([engine('a', { needs: ['b'] }), engine('b', { phase: 5 })]).join(),
    /fase posterior/,
  );
});

test('catálogo: el documento generado incluye cada motor', () => {
  assert.match(renderCatalog([engine('motor-x')]), /motor-x/);
});

test('enlaces: detecta los rotos e ignora web y anclas', () => {
  const md = '[a](./si.md) [b](no.md) [c](https://x.es) [d](#e) [f](si.md#parte)';
  assert.deepEqual(
    findBrokenLinks('docs/x.md', md, (p) => p === 'docs/si.md'),
    ['docs/x.md: enlace roto → no.md'],
  );
});

test('secretos: detecta claves reales y no confunde ejemplos vacíos', () => {
  const key = `sk_${'live'}_${'a1B2'.repeat(6)}`;
  assert.equal(findSecrets('a.ts', `const k = "${key}"`).length, 1);
  assert.doesNotMatch(findSecrets('a.ts', key).join(), new RegExp(key));
  assert.equal(findSecrets('a.pem', `-----BEGIN ${'PRIVATE'} KEY-----`).length, 1);
  assert.deepEqual(findSecrets('.env.example', 'API_KEY='), []);
});

test('fronteras: un paquete no importa apps ni el interior de otro paquete', () => {
  const bad = (file: string, code: string) => findBoundaryErrors(file, code).length;
  assert.equal(bad('packages/config/src/a.ts', "import x from '@one/api'"), 1);
  assert.equal(bad('packages/config/src/a.ts', "import x from '../../observability/src/i.ts'"), 1);
  assert.equal(bad('apps/api/src/a.ts', "export * from '@one/config/src/index.ts'"), 1);
  assert.equal(bad('apps/api/src/a.ts', "await import('@one/config/src/x.ts')"), 1);
  assert.equal(bad('apps/api/src/a.ts', "import x from '@one/config'; import y from './b.ts'"), 0);
});
