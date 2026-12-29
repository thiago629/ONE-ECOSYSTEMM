import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agents, contract, departments, FEEDS, problems } from '../src/index.ts';

test('la plantilla tiene 106 agentes: 10 centrales y 12 en cada uno de los 8 departamentos', () => {
  assert.equal(agents.length, 106);
  assert.deepEqual(
    departments.map((d) => d.agents.length),
    [10, 12, 12, 12, 12, 12, 12, 12, 12],
  );
  assert.equal(new Set(agents.map((a) => a.id)).size, 106);
});

test('cada agente tiene ficha propia, completa y distinta', () => {
  const contracts = agents.map((a) => contract(a));
  assert.equal(new Set(contracts.map((c) => c.instructions)).size, 106);
  for (const c of contracts) assert.deepEqual(problems(c), [], c.id);
  const first = contracts[0];
  assert.ok(first && problems({ ...first, mission: '', timeoutSeconds: 9999 }).length === 2);
});

test('dos agentes nunca tienen asignado el mismo trabajo', () => {
  const work = agents.flatMap((a) =>
    a.duty
      ? [
          `${a.duty.tool}:${a.duty.on ?? ''}:${a.duty.tool === 'report.department' ? a.department : ''}`,
        ]
      : [],
  );
  assert.equal(new Set(work).size, work.length);
  for (const a of agents) {
    assert.ok(Boolean(a.duty) !== Boolean(a.needs), a.id);
    if (a.duty?.tool === 'feeds.watch') assert.ok(FEEDS[a.duty.on ?? ''], a.id);
    if (['feeds.watch', 'web.search'].includes(a.duty?.tool ?? '')) assert.ok(a.web >= 2, a.id);
  }
});
