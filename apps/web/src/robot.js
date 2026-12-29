import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;

function texture(size, paint, repeat = 1, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.setScalar(repeat);
  map.anisotropy = 8;
  if (color) map.colorSpace = T.SRGBColorSpace;
  return map;
}
/** Azar repetible: la escena sale igual en cada visita. */
export function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const grain = texture(
  256,
  (g, n) => {
    const image = g.createImageData(n, n);
    const next = random(7);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 118 + next() * 20;
      image.data.set([v, v, v, 255], i);
    }
    g.putImageData(image, 0, 0);
  },
  5,
  false,
);

const board = () =>
  texture(1024, (g, n) => {
    const next = random(21);
    g.fillStyle = '#0b4a3c';
    g.fillRect(0, 0, n, n);
    g.lineCap = 'round';
    for (let i = 0; i < 230; i++) {
      let [x, y] = [next() * n, next() * n];
      g.strokeStyle = i % 3 ? '#14705a' : '#1b8a6e';
      g.lineWidth = 2 + next() * 3;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        const angle = (Math.floor(next() * 8) * Math.PI) / 4;
        const length = 24 + next() * 90;
        x += Math.cos(angle) * length;
        y += Math.sin(angle) * length;
        g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#d8b25a';
      g.beginPath();
      g.arc(x, y, 5, 0, TAU);
      g.fill();
      g.fillStyle = '#06251e';
      g.beginPath();
      g.arc(x, y, 2, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#e8efe9';
    g.font = '600 20px monospace';
    for (let i = 0; i < 26; i++) g.fillText(`${'RCUQ'[i % 4]}${10 + i}`, next() * n, next() * n);
  });

const label = (lines, back, ink) =>
  texture(512, (g, n) => {
    g.fillStyle = back;
    g.fillRect(0, 0, n, n);
    g.fillStyle = ink;
    lines.forEach(([text, size, y]) => {
      g.font = `700 ${size}px system-ui, sans-serif`;
      g.fillText(text, 36, y);
    });
    g.fillRect(36, 430, 440, 6);
  });

export function createRobot() {
  const robot = new T.Group();
  const layers = Object.fromEntries(
    ['base', 'drive', 'power', 'board', 'cover', 'laser'].map((name) => {
      const layer = new T.Group();
      robot.add(layer);
      return [name, layer];
    }),
  );
  const plastic = (color, roughness, coat = 0) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness,
      clearcoat: coat,
      clearcoatRoughness: 0.18,
      bumpMap: grain,
      bumpScale: 0.25,
    });
  const metal = (color, roughness) =>
    new T.MeshStandardMaterial({ color, roughness, metalness: 1 });
  const m = {
    white: plastic('#e9ebe8', 0.34, 0.65),
    black: plastic('#15181a', 0.55),
    gloss: plastic('#07090a', 0.12, 1),
    rubber: plastic('#1d2022', 0.92),
    brush: plastic('#d99a16', 0.6),
    teal: plastic('#4a35c4', 0.4, 0.4),
    steel: metal('#c3c8ca', 0.28),
    dark: metal('#5b6266', 0.42),
    copper: metal('#c9803f', 0.3),
    led: new T.MeshStandardMaterial({ color: '#fff', emissive: '#7fd8ff', emissiveIntensity: 3 }),
  };
  function add(parent, geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const lathe = (points) =>
    new T.LatheGeometry(
      points.map(([x, y]) => new T.Vector2(x, y)),
      128,
    );
  const tube = (radius, height, segments = 48) =>
    new T.CylinderGeometry(radius, radius, height, segments);
  const block = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 4, r);
  const ring = (radius, thick) => new T.TorusGeometry(radius, thick, 16, 128);

  // Base, paragolpes y ruedas
  const { base } = layers;
  add(
    base,
    lathe([
      [0, 0.12],
      [1.5, 0.12],
      [1.64, 0.17],
      [1.7, 0.28],
      [1.7, 0.36],
      [1.6, 0.36],
      [1.55, 0.26],
      [0, 0.26],
    ]),
    m.black,
  );
  add(
    base,
    lathe([
      [1.7, 0.3],
      [1.755, 0.34],
      [1.77, 0.42],
      [1.77, 0.58],
      [1.755, 0.64],
      [1.7, 0.67],
      [1.66, 0.66],
      [1.66, 0.32],
    ]),
    m.black,
  );
  add(base, ring(1.768, 0.012), m.rubber, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    add(base, tube(0.36, 0.2), m.rubber, [side * 1.08, 0.36, 0], [0, 0, Math.PI / 2]);
    add(base, tube(0.2, 0.22), m.dark, [side * 1.08, 0.36, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      add(
        base,
        block(0.2, 0.05, 0.05, 0.012),
        m.rubber,
        [side * 1.08, 0.36 + Math.cos(a) * 0.365, Math.sin(a) * 0.365],
        [a, 0, 0],
      );
    }
  }
  const sweeper = new T.Group();
  sweeper.position.set(1.2, 0.09, 1.02);
  base.add(sweeper);
  add(sweeper, tube(0.11, 0.07), m.teal);
  for (let arm = 0; arm < 3; arm++)
    for (let hair = -4; hair <= 4; hair++) {
      const a = (arm / 3) * TAU + hair * 0.035;
      add(
        sweeper,
        new T.CylinderGeometry(0.006, 0.004, 0.62, 5),
        m.white,
        [Math.cos(a) * 0.36, -0.035, Math.sin(a) * 0.36],
        [0, -a, Math.PI / 2 - 0.09],
      );
    }

  // Cepillo central, motor de aspiración y depósito
  const { drive } = layers;
  const roller = new T.Group();
  roller.position.set(0, 0.4, 0.62);
  drive.add(roller);
  add(roller, tube(0.13, 1.5), m.black, [0, 0, 0], [0, 0, Math.PI / 2]);
  class Helix extends T.Curve {
    constructor(phase) {
      super();
      this.phase = phase;
    }
    getPoint(t, out = new T.Vector3()) {
      const a = this.phase + Math.abs(t - 0.5) * 5;
      return out.set((t - 0.5) * 1.46, Math.cos(a) * 0.165, Math.sin(a) * 0.165);
    }
  }
  for (let i = 0; i < 6; i++)
    add(
      roller,
      new T.TubeGeometry(new Helix((i / 6) * TAU), 60, 0.028, 8),
      i % 2 ? m.brush : m.rubber,
    );
  for (const side of [-1, 1])
    add(roller, tube(0.17, 0.05), m.steel, [side * 0.77, 0, 0], [0, 0, Math.PI / 2]);
  add(drive, block(1.72, 0.05, 0.5, 0.02), m.dark, [0, 0.27, 0.62]);
  add(drive, tube(0.34, 0.26), m.black, [-0.62, 0.42, -0.45]);
  add(drive, tube(0.27, 0.02), m.steel, [-0.62, 0.56, -0.45]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    add(
      drive,
      block(0.2, 0.05, 0.02, 0.006),
      m.dark,
      [-0.62 + Math.cos(a) * 0.14, 0.585, -0.45 + Math.sin(a) * 0.14],
      [0.5, -a, 0],
    );
  }
  add(drive, tube(0.05, 0.1), m.copper, [-0.62, 0.6, -0.45]);
  const bin = new T.MeshPhysicalMaterial({
    color: '#4d6468',
    roughness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1,
  });
  add(drive, block(1.05, 0.3, 0.62, 0.08), bin, [0.5, 0.45, -0.62]);

  // Batería
  const { power } = layers;
  const cell = new T.MeshPhysicalMaterial({
    map: label(
      [
        ['BATERÍA', 84, 130],
        ['14,4 V  Li-ion', 50, 220],
        ['Pieza de ejemplo', 40, 300],
        ['+            −', 64, 395],
      ],
      '#1a3f8f',
      '#f4f7ff',
    ),
    roughness: 0.42,
    clearcoat: 0.5,
  });
  const wrap = new T.MeshPhysicalMaterial({ color: '#1a3f8f', roughness: 0.4, clearcoat: 0.5 });
  const pack = add(power, block(1.24, 0.3, 0.86, 0.07), wrap, [0, 0.46, -0.05]);
  add(pack, new T.PlaneGeometry(1.08, 0.72), cell, [0, 0.1515, 0], [-Math.PI / 2, 0, 0]);
  for (const [i, color] of ['#c22', '#111', '#e8b90c'].entries()) {
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(0.6, 0.5, -0.12 + i * 0.07),
      new T.Vector3(0.82, 0.58, -0.1 + i * 0.07),
      new T.Vector3(0.9, 0.5, 0.1 + i * 0.06),
      new T.Vector3(0.8, 0.44, 0.24 + i * 0.05),
    ]);
    add(power, new T.TubeGeometry(curve, 30, 0.018, 8), plastic(color, 0.5));
  }

  // Placa electrónica
  const { board: pcb } = layers;
  const shape = new T.Shape();
  shape.absarc(0, 0, 1.28, 0.42, Math.PI - 0.42, false);
  shape.lineTo(-1.17, -0.62);
  shape.lineTo(1.17, -0.62);
  shape.closePath();
  const print = board();
  print.repeat.setScalar(0.42);
  const plate = new T.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: false,
    curveSegments: 60,
  });
  add(
    pcb,
    plate,
    [
      new T.MeshPhysicalMaterial({ map: print, roughness: 0.38, clearcoat: 0.6 }),
      plastic('#0a3a30', 0.6),
    ],
    [0, 0.69, 0],
    [Math.PI / 2, 0, 0],
  );
  const chip = (w, d, x, z) => {
    add(pcb, block(w, 0.07, d, 0.012), m.black, [x, 0.73, z]);
    const pins = Math.round(w / 0.045);
    for (let i = 0; i < pins; i++)
      for (const side of [-1, 1])
        add(pcb, new T.BoxGeometry(0.018, 0.02, 0.06), m.steel, [
          x - w / 2 + (i + 0.5) * (w / pins),
          0.702,
          z + side * (d / 2 + 0.02),
        ]);
  };
  chip(0.46, 0.46, 0.1, 0.18);
  chip(0.3, 0.22, -0.62, 0.32);
  chip(0.24, 0.3, 0.72, 0.3);
  add(pcb, block(0.44, 0.09, 0.34, 0.015), m.steel, [-0.55, 0.74, -0.25]);
  for (let i = 0; i < 6; i++) {
    add(pcb, tube(0.055, 0.1, 24), m.black, [
      0.42 + (i % 3) * 0.15,
      0.75,
      -0.2 - Math.floor(i / 3) * 0.16,
    ]);
    add(pcb, tube(0.05, 0.005, 24), m.steel, [
      0.42 + (i % 3) * 0.15,
      0.802,
      -0.2 - Math.floor(i / 3) * 0.16,
    ]);
  }
  const next = random(5);
  for (let i = 0; i < 46; i++)
    add(
      pcb,
      new T.BoxGeometry(0.05, 0.022, 0.028),
      i % 3 ? m.steel : m.brush,
      [(next() - 0.5) * 1.7, 0.703, next() * 1.25 - 0.55],
      [0, next() > 0.5 ? Math.PI / 2 : 0, 0],
    );
  for (const x of [-0.3, 0, 0.3])
    add(pcb, block(0.2, 0.09, 0.1, 0.01), plastic('#efe9dc', 0.5), [x, 0.74, 0.92]);

  // Tapa
  const { cover } = layers;
  add(
    cover,
    lathe([
      [0.62, 0.8],
      [0.62, 0.86],
      [1.42, 0.86],
      [1.6, 0.845],
      [1.69, 0.79],
      [1.715, 0.71],
      [1.715, 0.68],
      [1.68, 0.68],
      [1.66, 0.77],
      [1.57, 0.81],
      [0.62, 0.81],
    ]),
    m.white,
  );
  add(cover, ring(1.5, 0.007), m.dark, [0, 0.857, 0], [Math.PI / 2, 0, 0]);
  add(
    cover,
    lathe([
      [0, 0.835],
      [0.6, 0.835],
      [0.62, 0.85],
      [0.62, 0.8],
    ]),
    m.gloss,
  );
  for (const x of [-0.22, 0.22]) {
    add(cover, tube(0.13, 0.03), m.white, [x, 0.872, 1.08]);
    add(cover, ring(0.137, 0.008), x > 0 ? m.led : m.dark, [x, 0.884, 1.08], [Math.PI / 2, 0, 0]);
  }
  const name = texture(512, (g) => {
    g.fillStyle = '#5d6663';
    g.font = '600 74px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('ONE', 256, 280);
  });
  const mark = add(
    cover,
    new T.PlaneGeometry(0.9, 0.9),
    new T.MeshStandardMaterial({ map: name, transparent: true, roughness: 0.5 }),
    [0, 0.8615, -1.1],
    [-Math.PI / 2, 0, 0],
  );
  mark.castShadow = false;

  // Sensor láser giratorio
  const { laser } = layers;
  add(
    laser,
    lathe([
      [0.5, 0.85],
      [0.5, 0.9],
      [0.47, 0.93],
      [0, 0.93],
    ]),
    m.black,
  );
  const turret = new T.Group();
  laser.add(turret);
  add(turret, tube(0.36, 0.1, 64), m.gloss, [0, 0.98, 0]);
  add(
    turret,
    block(0.17, 0.07, 0.05, 0.02),
    new T.MeshStandardMaterial({ color: '#300', emissive: '#ff2a1a', emissiveIntensity: 1.6 }),
    [0.1, 0.98, 0.34],
  );
  add(turret, block(0.13, 0.07, 0.05, 0.02), m.steel, [-0.12, 0.98, 0.335]);
  for (const a of [0.4, 2.5, 4.6])
    add(laser, tube(0.035, 0.13, 16), m.black, [Math.cos(a) * 0.44, 0.98, Math.sin(a) * 0.44]);
  add(
    laser,
    lathe([
      [0, 1.1],
      [0.43, 1.1],
      [0.49, 1.08],
      [0.5, 1.05],
      [0.47, 1.04],
      [0, 1.04],
    ]),
    m.white,
  );
  const emblem = new T.TextureLoader().load('/logo.png');
  emblem.colorSpace = T.SRGBColorSpace;
  emblem.anisotropy = 8;
  const crest = add(
    laser,
    new T.PlaneGeometry(0.7, 0.7),
    new T.MeshStandardMaterial({ map: emblem, transparent: true, roughness: 0.4 }),
    [0, 1.104, 0],
    [-Math.PI / 2, 0, 0],
  );
  crest.castShadow = false;

  return { robot, layers, roller, sweeper, turret, led: m.led };
}
