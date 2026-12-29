/** Geometría de las piezas. En milímetros, con Z hacia arriba. Sin nada del navegador: se prueba sola. */
const round = Array.from({ length: 13 }, (_, i) => {
  const angle = (i / 12 - 0.5) * Math.PI;
  return [i % 12 === 0 ? 0 : Math.cos(angle) / 2, (Math.sin(angle) + 1) / 2];
});
/** Perfil [radio, altura] de abajo arriba, y cuántos lados tiene al girarlo. */
const shapes = {
  box: [
    [
      [0, 0],
      [Math.SQRT1_2, 0],
      [Math.SQRT1_2, 1],
      [0, 1],
    ],
    4,
  ],
  cylinder: [
    [
      [0, 0],
      [0.5, 0],
      [0.5, 1],
      [0, 1],
    ],
    32,
  ],
  cone: [
    [
      [0, 0],
      [0.5, 0],
      [0, 1],
    ],
    32,
  ],
  sphere: [round, 32],
};

export function mesh({ kind, x, y, z, w, d, h, turn }) {
  const [profile, sides] = shapes[kind];
  const spin = (turn * Math.PI) / 180;
  const points = [];
  const rings = profile.map(([radius, height]) => {
    const ring = [];
    for (let i = 0; i < (radius === 0 ? 1 : sides); i++) {
      const angle = ((i + 0.5) / sides) * 2 * Math.PI;
      const [px, py] = [Math.cos(angle) * radius * w, Math.sin(angle) * radius * d];
      ring.push(points.length);
      points.push([
        x + px * Math.cos(spin) - py * Math.sin(spin),
        y + px * Math.sin(spin) + py * Math.cos(spin),
        z + height * h,
      ]);
    }
    return ring;
  });
  const faces = [];
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < sides; j++) {
      const at = (ring, k) => ring[k % ring.length];
      const corners = [
        at(rings[i], j),
        at(rings[i], j + 1),
        at(rings[i + 1], j + 1),
        at(rings[i + 1], j),
      ];
      faces.push([...new Set(corners)]);
    }
  return { points, faces };
}

export const minus = (a, b) => a.map((value, i) => value - b[i]);
export const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
export const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
export function normal([a, b, c]) {
  const n = cross(minus(b, a), minus(c, a));
  const size = Math.hypot(...n) || 1;
  return n.map((value) => value / size);
}
const triangles = ({ points, faces }) =>
  faces.flatMap((face) =>
    face.slice(2).map((last, i) => [points[face[0]], points[face[i + 1]], points[last]]),
  );
export const volume = (solid) =>
  triangles(solid).reduce((sum, [a, b, c]) => sum + dot(a, cross(b, c)) / 6, 0);

const text = (point) => point.map((value) => value.toFixed(4)).join(' ');
export const toStl = (pieces) =>
  [
    'solid one',
    ...pieces.flatMap((piece) =>
      triangles(mesh(piece)).map(
        (t) =>
          `facet normal ${text(normal(t))}\nouter loop\n${t.map((p) => `vertex ${text(p)}`).join('\n')}\nendloop\nendfacet`,
      ),
    ),
    'endsolid one\n',
  ].join('\n');
export function toObj(pieces) {
  let offset = 1;
  const lines = [];
  for (const [i, piece] of pieces.entries()) {
    const { points, faces } = mesh(piece);
    lines.push(`o pieza${i + 1}`, ...points.map((p) => `v ${text(p)}`));
    for (const face of faces) lines.push(`f ${face.map((n) => n + offset).join(' ')}`);
    offset += points.length;
  }
  return `${lines.join('\n')}\n`;
}

const clock = (seconds) =>
  new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace('.', ',');
export const toSrt = (lines) =>
  [...lines]
    .sort((a, b) => a.from - b.from)
    .map((line, i) => `${i + 1}\r\n${clock(line.from)} --> ${clock(line.to)}\r\n${line.text}\r\n`)
    .join('\r\n');
