import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRobot, random } from './robot.js';

const canvas = document.getElementById('scene');
const still = matchMedia('(prefers-reduced-motion: reduce)');
// La misma condición está en style.css: el texto va debajo del robot.
const stacked = matchMedia('(max-width: 799px), (max-aspect-ratio: 5/4)');
const ease = (from, to, x) => T.MathUtils.smootherstep(x, from, to);
const v = (...xyz) => new T.Vector3(...xyz);

/** Estudio fotográfico: paneles de luz que se reflejan en el plástico y el metal. */
function studio(renderer) {
  const room = new T.Scene();
  room.background = new T.Color('#1a2036');
  const panel = (color, power, [w, h], position) => {
    const light = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(power),
        side: T.DoubleSide,
      }),
    );
    light.position.set(...position);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  panel('#fff3df', 9, [7, 4], [-5, 7, 4]);
  panel('#dff4ff', 6, [2.2, 8], [9, 3, 2]);
  panel('#ffffff', 5, [9, 1.2], [0, 5, -8]);
  panel('#ffcf7a', 2.5, [3, 3], [-9, 1, -4]);
  const generator = new T.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03);
  generator.dispose();
  return texture;
}

/** Banco de trabajo de roble: tablones, vetas y nudos dibujados al cargar. */
function oak(rough) {
  const size = 2048;
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  const g = surface.getContext('2d');
  const next = random(rough ? 11 : 3);
  const plank = size / 6;
  for (let i = 0; i < 6; i++) {
    const tone = next() * 12;
    g.fillStyle = rough ? '#8a8a8a' : `hsl(${27 + next() * 5} 38% ${27 + tone * 0.6}%)`;
    g.fillRect(0, i * plank, size, plank);
    for (let line = 0; line < 150; line++) {
      const y = i * plank + next() * plank;
      const wave = 3 + next() * 9;
      const phase = next() * 6;
      g.strokeStyle = rough
        ? `rgba(${next() > 0.5 ? '255,255,255' : '0,0,0'},.09)`
        : `hsla(${22 + next() * 10} 45% ${next() > 0.45 ? 14 : 48}% / ${0.05 + next() * 0.16})`;
      g.lineWidth = 0.6 + next() * 2.4;
      g.beginPath();
      for (let x = 0; x <= size; x += 64)
        g.lineTo(x, y + Math.sin((x / size) * Math.PI * 4 + phase) * wave);
      g.stroke();
    }
    g.fillStyle = rough ? '#ddd' : 'rgba(12,7,4,.85)';
    g.fillRect(0, i * plank - 2, size, 4);
  }
  const map = new T.CanvasTexture(surface);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(7, 5.5);
  map.anisotropy = 16;
  if (!rough) map.colorSpace = T.SRGBColorSpace;
  return map;
}

function laptop(screen) {
  const group = new T.Group();
  const shell = new T.MeshStandardMaterial({ color: '#a9aeb0', metalness: 1, roughness: 0.36 });
  const key = new T.MeshStandardMaterial({ color: '#121415', roughness: 0.6 });
  const add = (parent, geometry, material, x, y, z) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  add(group, new RoundedBoxGeometry(3.7, 0.13, 2.5, 4, 0.06), shell, 0, 0.09, 0);
  const cap = new RoundedBoxGeometry(0.21, 0.03, 0.19, 2, 0.012);
  const keys = new T.InstancedMesh(cap, key, 14 * 5);
  const at = new T.Matrix4();
  for (let i = 0; i < 70; i++)
    keys.setMatrixAt(
      i,
      at.makeTranslation(-1.56 + (i % 14) * 0.24, 0.162, -0.82 + Math.floor(i / 14) * 0.23),
    );
  group.add(keys);
  add(
    group,
    new RoundedBoxGeometry(1.25, 0.01, 0.72, 2, 0.004),
    new T.MeshStandardMaterial({ color: '#8f9496', metalness: 0.9, roughness: 0.3 }),
    0,
    0.156,
    0.76,
  );
  const lid = new T.Group();
  lid.position.set(0, 0.15, -1.22);
  lid.rotation.x = -0.3;
  group.add(lid);
  add(lid, new RoundedBoxGeometry(3.7, 2.42, 0.08, 4, 0.035), shell, 0, 1.22, 0);
  add(
    lid,
    new T.PlaneGeometry(3.58, 2.3),
    new T.MeshStandardMaterial({ color: '#050606', roughness: 0.2 }),
    0,
    1.22,
    0.0415,
  );
  add(
    lid,
    new T.PlaneGeometry(3.42, 2.1375),
    new T.MeshBasicMaterial({ map: screen, toneMapped: false }),
    0,
    1.24,
    0.043,
  );
  return group;
}

function start() {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const light = (navigator.hardwareConcurrency ?? 8) <= 4;
  renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.25 : 1.75));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  scene.background = new T.Color('#060c1b');
  scene.fog = new T.Fog('#060c1b', 12, 27);
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.75;

  const key = new T.SpotLight('#fff0d8', 420, 40, 0.62, 0.75);
  key.position.set(-5.5, 11, 6.5);
  key.target.position.set(1.8, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(light ? 1024 : 2048);
  key.shadow.radius = 7;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const rim = new T.SpotLight('#a9dcff', 160, 30, 0.7, 1);
  rim.position.set(7, 6, -8);
  scene.add(key, key.target, rim);

  const bench = new T.Mesh(
    new T.PlaneGeometry(60, 60),
    new T.MeshPhysicalMaterial({
      map: oak(false),
      roughnessMap: oak(true),
      roughness: 0.95,
      clearcoat: 0.18,
      clearcoatRoughness: 0.45,
    }),
  );
  bench.rotation.x = -Math.PI / 2;
  bench.receiveShadow = true;
  scene.add(bench);

  const { robot, layers, roller, sweeper, turret, led } = createRobot();
  scene.add(robot);
  const screen = new T.TextureLoader().load('/app.jpg');
  screen.colorSpace = T.SRGBColorSpace;
  screen.anisotropy = 16;
  const computer = laptop(screen);
  computer.position.set(7.4, 0, -0.7);
  computer.rotation.y = -0.16;
  scene.add(computer);

  // Destornillador junto al robot
  const tool = new T.Group();
  const profile = [
    [0, -0.6],
    [0.11, -0.59],
    [0.155, -0.52],
    [0.165, -0.3],
    [0.15, 0],
    [0.115, 0.2],
    [0.14, 0.34],
    [0.12, 0.42],
    [0, 0.42],
  ];
  const handle = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    48,
  );
  const spots = handle.attributes.position;
  for (let i = 0; i < spots.count; i++) {
    // Estrías para agarrarlo
    const groove = 1 - 0.07 * Math.max(0, Math.cos(Math.atan2(spots.getZ(i), spots.getX(i)) * 8));
    spots.setX(i, spots.getX(i) * groove);
    spots.setZ(i, spots.getZ(i) * groove);
  }
  handle.computeVertexNormals();
  const grip = new T.Mesh(
    handle,
    new T.MeshPhysicalMaterial({ color: '#d99a16', roughness: 0.38, clearcoat: 0.6 }),
  );
  const shaft = new T.Mesh(
    new T.CylinderGeometry(0.045, 0.045, 1.3, 20),
    new T.MeshStandardMaterial({ color: '#d5d9da', metalness: 1, roughness: 0.2 }),
  );
  shaft.position.y = 1.05;
  for (const part of [grip, shaft]) part.castShadow = true;
  tool.add(grip, shaft);
  tool.position.set(3.5, 0.16, 0.5);
  tool.rotation.set(Math.PI / 2, 0, 0.35);
  scene.add(tool);

  const lift = { base: 0, drive: 0.75, power: 1.35, board: 1.85, cover: 2.5, laser: 3.05 };
  const wide = [
    [v(-1.9, 2.7, 6.6), v(-0.1, 0.45, 0)],
    [v(-4.6, 3.5, 8.6), v(0, 1.95, 0)],
    [v(2.7, 2.7, 4.7), v(0, 1.3, 0.1)],
    [v(6.4, 3, 8.4), v(7, 1.15, -0.7)],
  ];
  const tall = [
    [v(-2.6, 4.6, 9.4), v(0, -0.9, 0)],
    [v(-4.8, 4.4, 13.5), v(0, 0.4, 0)],
    [v(3.2, 3.6, 7.6), v(0, 0.3, 0.1)],
    [v(6.6, 3.8, 11.5), v(7.3, -0.6, -0.6)],
  ];
  const curve = (points, i) =>
    new T.CatmullRomCurve3(
      points.map((p) => p[i]),
      false,
      'centripetal',
    );
  const paths = [wide, tall].map((points) => [curve(points, 0), curve(points, 1)]);
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);

  const stops = [...document.querySelectorAll('.stop')];
  const tags = [...document.querySelectorAll('[data-part]')].map((node) => ({
    node,
    layer: layers[node.dataset.part],
    height: Number(node.dataset.height),
    x: Number(node.dataset.x),
  }));
  const point = v();
  const goal = () => {
    const [first, last] = [stops[0].offsetTop, stops.at(-1).offsetTop];
    return T.MathUtils.clamp((scrollY - first) / (last - first), 0, 1);
  };
  const pointer = { x: 0, y: 0 };
  const drift = { x: 0, y: 0 };
  let at = goal();
  let born;

  function draw(time) {
    born ??= time;
    const calm = still.matches;
    const narrow = stacked.matches;
    const enter = calm || at > 0.02 ? 1 : ease(0, 1900, time - born);
    // getPoint reparte por parada, no por distancia: cada texto coincide con su plano.
    const [track, look] = paths[narrow ? 1 : 0];
    track.getPoint(at, camera.position);
    camera.position.x += drift.x * 0.35;
    camera.position.y += drift.y * 0.2;
    camera.lookAt(look.getPoint(at, point));
    if (narrow) camera.clearViewOffset();
    else
      camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);

    const open = ease(0.1, 0.32, at) * (1 - ease(0.72, 0.9, at));
    for (const [name, height] of Object.entries(lift)) layers[name].position.y = height * open;
    const leave = ease(0.8, 1, at);
    robot.position.set((1 - enter) * -7 + leave * 5, 0, leave * -5.2 + (1 - enter) * -1.5);
    robot.rotation.y = -0.35 + (1 - enter) * 1.4 + open * 0.5 - leave * 0.5;
    if (!calm) {
      turret.rotation.y = time * 0.004;
      sweeper.rotation.y = -time * 0.006 * (1 - open);
      roller.rotation.x = time * 0.0015 * open;
      led.emissiveIntensity = 2.2 + Math.sin(time * 0.003) * 1.2;
    }
    renderer.render(scene, camera);

    const shown = ease(0.24, 0.32, at) * (1 - ease(0.42, 0.5, at));
    for (const { node, layer, height, x } of tags) {
      node.style.opacity = shown;
      if (shown === 0) continue;
      point.set(x, height, 0.4).applyMatrix4(layer.matrixWorld).project(camera);
      // En el móvil la etiqueta se acerca al robot para no salirse de la pantalla
      const left = Math.min(((point.x + 1) / 2) * innerWidth, innerWidth - node.offsetWidth - 10);
      node.style.transform = `translate(${left}px, ${((1 - point.y) / 2) * innerHeight}px)`;
    }
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // Con menos de 16:10 se abre el plano para que el robot no llegue al texto.
    const squeeze = stacked.matches ? 1 : Math.max(1, 1.6 / camera.aspect);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(18)) * squeeze));
    camera.updateProjectionMatrix();
    draw(performance.now());
  }
  addEventListener('resize', resize);
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = 0.5 - event.clientY / innerHeight;
  });
  resize();
  const end = document.querySelector('.after');
  let before = 0;
  renderer.setAnimationLoop((time) => {
    const step = Math.min(0.1, (time - before) / 1000); // igual de rápido en cualquier pantalla
    before = time;
    if (end.getBoundingClientRect().top <= 0) return; // la escena ya no se ve
    const next = goal();
    if (still.matches) {
      if (next === at) return;
      at = next;
    } else {
      at += (next - at) * (1 - Math.exp(-step * 5));
      if (Math.abs(next - at) < 0.0005) at = next;
      drift.x += (pointer.x - drift.x) * (1 - Math.exp(-step * 3));
      drift.y += (pointer.y - drift.y) * (1 - Math.exp(-step * 3));
    }
    draw(time);
  });
  document.documentElement.classList.add('ready');
}
try {
  start();
} catch (error) {
  console.warn('Escena 3D no disponible', error);
  canvas.remove(); // la página se lee igual
}

// Los bloques entran una vez al llegar a la pantalla. Sin JavaScript se ven desde el principio.
document.documentElement.classList.add('motion');
const seen = new IntersectionObserver(
  (entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        seen.unobserve(entry.target);
      }
  },
  { threshold: 0.25 },
);
for (const node of document.querySelectorAll('.reveal')) seen.observe(node);
