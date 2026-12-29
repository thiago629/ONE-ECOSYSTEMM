import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stateOf } from '../src/index.ts';

test('un activo nunca aparece protegido sin pruebas: el estado sale de lo que hay', () => {
  const now = new Date('2027-06-01T00:00:00Z');
  const recent = new Date('2027-05-01T00:00:00Z');
  assert.equal(stateOf({ reviewedAt: null, open: 0, serious: 0 }, now), 'unknown');
  assert.equal(stateOf({ reviewedAt: recent, open: 0, serious: 0 }, now), 'reviewed');
  assert.equal(stateOf({ reviewedAt: recent, open: 1, serious: 0 }, now), 'partial');
  assert.equal(stateOf({ reviewedAt: recent, open: 2, serious: 1 }, now), 'vulnerable');
  // Un fallo grave pesa aunque nadie haya revisado el activo.
  assert.equal(stateOf({ reviewedAt: null, open: 1, serious: 1 }, now), 'vulnerable');
  assert.equal(
    stateOf({ reviewedAt: new Date('2026-01-01T00:00:00Z'), open: 0, serious: 0 }, now),
    'review',
  );
});
