import * as T from '/vendor/three.module.js';

// Una sola toma: la cámara recorre el taller al bajar por la página.
const canvas = document.getElementById('scene');
const still = matchMedia('(prefers-reduced-motion: reduce)');

function start() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  scene.background = new T.Color('#dfe8e4');
  scene.fog = new T.Fog('#dfe8e4', 14, 34);
  scene.add(new T.HemisphereLight('#ffffff', '#8fa69f', 2.1));
  const sun = new T.DirectionalLight('#fff4d6', 2.6);
  sun.position.set(6, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -8 });
  scene.add(sun);

  const paint = (color, roughness = 0.6) => new T.MeshStandardMaterial({ color, roughness });
  const mats = {
    teal: paint('#0a5c55', 0.45),
    white: paint('#f7faf9'),
    dark: paint('#14211f', 0.35),
    tape: paint('#ffd23f', 0.5),
    steel: paint('#9fb1ac', 0.4),
    floor: paint('#d3dfda', 0.95),
  };
  function add(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);

  const floor = add(scene, new T.PlaneGeometry(90, 90), mats.floor);
  floor.rotation.x = -Math.PI / 2;

  /** Robot con la columna a la vista: cada vértebra es una intervención. */
  function robot(x, z, scale, body) {
    const group = new T.Group();
    group.position.set(x, 0, z);
    group.scale.setScalar(scale);
    scene.add(group);
    for (const side of [-1, 1]) {
      const wheel = add(
        group,
        new T.CylinderGeometry(0.42, 0.42, 0.26, 36),
        mats.dark,
        side * 0.72,
        0.42,
        0,
      );
      wheel.rotation.z = Math.PI / 2;
      add(
        group,
        new T.CapsuleGeometry(0.13, 0.95, 6, 16),
        mats.white,
        side * 0.95,
        1.75,
        0.12,
      ).rotation.x = -0.25;
      add(group, new T.SphereGeometry(0.19, 24, 16), body, side * 0.95, 2.3, 0);
    }
    add(group, box(1.15, 0.35, 0.9), body, 0, 0.62, 0);
    add(group, box(1.35, 1.45, 0.42), body, 0, 1.75, 0.3);
    const spine = [];
    for (let i = 0; i < 7; i++)
      spine.push(
        add(group, box(i % 2 ? 0.62 : 0.78, 0.15, 0.34), mats.tape, 0, 0.98 + i * 0.245, -0.2),
      );
    add(group, new T.CylinderGeometry(0.06, 0.06, 1.95, 16), mats.steel, 0, 1.75, -0.12);
    const head = new T.Group();
    head.position.set(0, 2.95, 0.1);
    group.add(head);
    add(head, box(1.05, 0.68, 0.72), mats.white);
    add(head, box(0.86, 0.42, 0.04), mats.dark, 0, 0, 0.37);
    for (const side of [-1, 1])
      add(head, new T.SphereGeometry(0.075, 20, 14), mats.tape, side * 0.2, 0.02, 0.4);
    return { group, head, spine };
  }
  const hero = robot(0, 0, 1, mats.teal);

  // Mostrador donde se entrega el código y archivador del taller.
  add(scene, box(3.4, 0.16, 1.4), mats.white, 6, 1.5, -1);
  for (const [x, z] of [
    [4.5, -1.5],
    [7.5, -1.5],
    [4.5, -0.5],
    [7.5, -0.5],
  ])
    add(scene, box(0.12, 1.45, 0.12), mats.steel, x, 0.72, z);
  const card = add(scene, box(1.15, 0.03, 0.72), mats.tape, 5.7, 1.6, -0.8);
  card.rotation.y = 0.25;
  add(scene, box(0.9, 0.62, 0.05), mats.dark, 6.9, 2.05, -1.2).rotation.x = -0.16;
  add(scene, box(0.12, 0.3, 0.12), mats.steel, 6.9, 1.7, -1.25);
  const drawers = [];
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++) {
      const drawer = new T.Group();
      drawer.position.set(10.4 + column * 1.15, 0.5 + row * 0.82, -6);
      add(drawer, box(1.05, 0.74, 1.1), (column + row) % 5 === 0 ? mats.teal : mats.white);
      add(drawer, box(0.42, 0.07, 0.07), mats.dark, 0, -0.08, 0.58);
      add(drawer, box(0.36, 0.14, 0.02), mats.tape, 0, 0.16, 0.56);
      scene.add(drawer);
      drawers.push(drawer);
    }
  robot(9.2, -4.4, 0.78, mats.dark);
  robot(-4.5, -4.5, 0.62, mats.steel);

  const v = (...xyz) => new T.Vector3(...xyz);
  const path = new T.CatmullRomCurve3([
    v(-2.2, 2.4, 7.2),
    v(-3.6, 2.5, -3.6),
    v(4.2, 3.1, 3.4),
    v(10.2, 3, 2.2),
  ]);
  const looks = new T.CatmullRomCurve3([
    v(-0.9, 1.75, 0),
    v(-0.1, 1.8, -0.2),
    v(5.4, 1.5, -1),
    v(11.3, 1.7, -6),
  ]);
  const tall = new T.CatmullRomCurve3([
    v(0, 2.6, 10.5),
    v(-1.6, 2.6, -7),
    v(5.9, 3.8, 6),
    v(12, 3.4, 5),
  ]);
  const tallLooks = new T.CatmullRomCurve3([
    v(0, 0.7, 0),
    v(0, 0.7, -0.2),
    v(6, 0.2, -1),
    v(12, 0.2, -6),
  ]);
  const camera = new T.PerspectiveCamera(42, 1, 0.1, 60);
  const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);

  const stops = [...document.querySelectorAll('.stop')];
  function target() {
    const first = stops[0].offsetTop;
    const last = stops.at(-1).offsetTop;
    return Math.min(1, Math.max(0, (scrollY - first) / (last - first)));
  }
  let at = target();
  function draw(time) {
    const portrait = innerWidth < 760;
    // En pantallas anchas el texto va a la izquierda: la escena se desplaza a la derecha.
    camera.position.copy((portrait ? tall : path).getPoint(at));
    camera.lookAt((portrait ? tallLooks : looks).getPoint(at));
    if (innerWidth >= 760)
      camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
    hero.head.rotation.y = still.matches ? 0 : Math.sin(time / 1600) * 0.22;
    hero.spine.forEach((bone, i) => {
      bone.position.z =
        -0.2 - 0.3 * smooth(0.06 + i * 0.025, 0.2 + i * 0.025, at) * (1 - smooth(0.42, 0.55, at));
    });
    card.position.y = 1.6 + 0.5 * smooth(0.5, 0.66, at) * (1 - smooth(0.74, 0.85, at));
    drawers.forEach((drawer, i) => {
      drawer.position.z = -6 + (i % 3 === 0 ? 0.6 * smooth(0.78 + (i % 4) * 0.03, 0.97, at) : 0);
    });
    renderer.render(scene, camera);
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    draw(0);
  }
  addEventListener('resize', resize);
  resize();
  const end = document.querySelector('.solid');
  renderer.setAnimationLoop((time) => {
    if (end.getBoundingClientRect().top <= 0) return; // la escena ya no se ve
    const goal = target();
    if (still.matches && goal === at) return;
    at = still.matches ? goal : at + (goal - at) * 0.08;
    draw(time);
  });
}
try {
  start();
} catch {
  canvas.remove(); // sin gráficos 3D, la página se lee igual
}
