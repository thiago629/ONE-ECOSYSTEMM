import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { mesh, toObj, toSrt, toStl, volume } = await import(
  pathToFileURL(join(import.meta.dirname, '../public/mesh.js')).href
);
const piece = { x: 5, y: -3, z: 2, w: 10, d: 20, h: 30, turn: 30, color: '#ffffff' };

test('las piezas son sólidos cerrados, hacia fuera y con su volumen', () => {
  const close = (kind: string, expected: number) => {
    const value = volume(mesh({ ...piece, kind }));
    assert.ok(Math.abs(value / expected - 1) < 0.03, `${kind}: ${value}`);
  };
  close('box', 6000);
  close('cylinder', 6000 * (Math.PI / 4));
  close('cone', (6000 * Math.PI) / 12);
  close('sphere', (6000 * Math.PI) / 6);
  // Cada arista la comparten dos caras, en sentidos contrarios.
  for (const kind of ['box', 'cylinder', 'cone', 'sphere']) {
    const edges = new Set<string>();
    for (const face of mesh({ ...piece, kind }).faces)
      for (const [i, a] of face.entries()) edges.add(`${a}-${face[(i + 1) % face.length]}`);
    for (const edge of edges) assert.ok(edges.has(edge.split('-').reverse().join('-')), kind);
  }
});

test('archivos: STL, OBJ y subtítulos', () => {
  const pieces = [
    { ...piece, kind: 'box' },
    { ...piece, kind: 'box' },
  ];
  assert.equal(toStl(pieces).match(/endfacet/g)?.length, 32);
  assert.equal(toObj(pieces).match(/^v /gm)?.length, 20);
  assert.match(toObj(pieces), /^f 1[1-9] /m);
  assert.equal(
    toSrt([
      { from: 61.5, to: 3661, text: 'Dos' },
      { from: 0, to: 1, text: 'Uno' },
    ]),
    '1\r\n00:00:00,000 --> 00:00:01,000\r\nUno\r\n\r\n2\r\n00:01:01,500 --> 01:01:01,000\r\nDos\r\n',
  );
});
