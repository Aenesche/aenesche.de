import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { MAP, APPLES } from './data.js';

// ---------- Rauschen & Zufall ----------
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, z) { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2; a *= 0.5; }
  return s;
}
const smooth = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };

// ---------- Höhe des Bodens ----------
export function ground(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  let h = 0;
  const { hill } = MAP;
  const r = Math.hypot(x - hill.x, az - hill.z);
  if (r < hill.r) h += hill.h * smooth(1 - r / hill.r);
  const rd = Math.abs(az - MAP.riverZ);
  if (rd < MAP.riverWidth * 0.65 && ax < 60) h -= 0.9 * smooth(1 - rd / (MAP.riverWidth * 0.65));
  const ox = Math.max(0, ax - MAP.width / 2 - 1), oz = Math.max(0, az - MAP.halfDepth - 2.5);
  const o = Math.hypot(ox, oz);
  if (o > 0) h += Math.pow(Math.min(o / 34, 1), 1.25) * (9 + fbm(x * 0.045, z * 0.045) * 30) + (fbm(x * 0.3, z * 0.3) - 0.5) * Math.min(o, 3);
  return h;
}

// Kantige Steine: gleiche Ecken werden gleich verschoben, damit die Form geschlossen bleibt
function jitterGeo(geo, amount, flatBottom = null) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = hash2(Math.round(v.x * 97) + Math.round(v.y * 31), Math.round(v.z * 57) - Math.round(v.y * 13));
    v.multiplyScalar(1 + (k - 0.5) * amount);
    if (flatBottom !== null && v.y < flatBottom) v.y = flatBottom;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function setInst(mesh, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m);
}

// ---------- Welt ----------
export function createWorld(scene) {
  const R = rng(1337);
  const colliders = [];          // { min: Vector3, max: Vector3, tag }
  const mineables = [];          // Meshes, die man abbauen kann
  const W2 = MAP.width / 2, D = MAP.halfDepth;

  // Himmel
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x4f86c6) }, mid: { value: new THREE.Color(0xbcd6ea) }, bot: { value: new THREE.Color(0xe8dcc4) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bot, min(-h * 4.0, 1.0)); gl_FragColor = vec4(c, 1.0); }',
    })
  );
  scene.add(sky);
  scene.fog = new THREE.Fog(0xbcd6ea, 70, 260);

  // Licht
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x5a4a35, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(38, 70, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 10, far: 200 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // Boden
  const SIZE = 360, SEG = 240;
  const tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position, col = new Float32Array(pos.count * 3);
  const cGrassA = new THREE.Color(0x5f8f3e), cGrassB = new THREE.Color(0x87a64a), cDirt = new THREE.Color(0x8a7354),
    cRock = new THREE.Color(0x8b8780), cSnow = new THREE.Color(0xe9edf0), cSand = new THREE.Color(0xc2ad84),
    cGravel = new THREE.Color(0x9a9286), cSulfur = new THREE.Color(0xc9b84a), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = ground(x, z), az = Math.abs(z);
    pos.setY(i, h);
    c.copy(cGrassA).lerp(cGrassB, fbm(x * 0.08, z * 0.08));
    if (fbm(x * 0.21 + 9, z * 0.21) > 0.68) c.lerp(cDirt, 0.45);
    if (Math.abs(az - MAP.riverZ) < MAP.riverWidth * 0.7) c.lerp(cSand, 0.75);
    if (x > 22 && x < 40 && az > 6 && az < 44) c.lerp(cGravel, smooth(1 - Math.abs(x - 31) / 10) * 0.7);
    const sd = Math.hypot(x - 14, az - 44);
    if (sd < 3.5) c.lerp(cSulfur, smooth(1 - sd / 3.5) * 0.6);
    if (h > 4) c.lerp(cRock, smooth((h - 4) / 6));
    if (h > 24) c.lerp(cSnow, smooth((h - 24) / 6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  terrain.receiveShadow = true;
  terrain.name = 'terrain';
  scene.add(terrain);

  // Fluss (beide Hälften)
  const waters = [];
  for (const sgn of [1, -1]) {
    const g = new THREE.PlaneGeometry(MAP.width + 30, MAP.riverWidth * 1.3, 90, 6);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3b7ea8, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.8, flatShading: true }));
    m.position.set(0, -0.32, sgn * MAP.riverZ);
    m.receiveShadow = true;
    scene.add(m); waters.push(m);
  }

  // Mittelmauer: Kern + einzelne Ziegel + Zinnen
  const wall = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95, flatShading: true });
  const wallCore = new THREE.Mesh(new THREE.BoxGeometry(MAP.width, MAP.wallHeight, MAP.wallThickness), wallMat);
  wallCore.position.y = MAP.wallHeight / 2; wallCore.castShadow = wallCore.receiveShadow = true;
  wall.add(wallCore);
  const bw = 0.9, bh = 0.42, rows = Math.floor(MAP.wallHeight / (bh + 0.04)), cols = Math.floor(MAP.width / (bw + 0.05));
  const bricks = new THREE.InstancedMesh(new THREE.BoxGeometry(bw, bh, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), rows * cols * 2);
  let bi = 0;
  for (const side of [1, -1]) for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = -W2 + 0.5 + k * (bw + 0.05) + (r % 2 ? 0.45 : 0);
    if (x > W2 - 0.45) { setInst(bricks, bi, 0, -50, 0, 0, 0, 0, 0.001); bricks.setColorAt(bi++, c.set(0x000000)); continue; }
    setInst(bricks, bi, x, 0.25 + r * (bh + 0.04), side * (MAP.wallThickness / 2 + 0.03 + R() * 0.03), 0, 0, (R() - 0.5) * 0.04, 1);
    bricks.setColorAt(bi++, c.set(0x9d978b).multiplyScalar(0.82 + R() * 0.3));
  }
  bricks.castShadow = bricks.receiveShadow = true;
  wall.add(bricks);
  const mCount = Math.floor(MAP.width / 1.8);
  const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.75, MAP.wallThickness + 0.3), wallMat, mCount);
  for (let k = 0; k < mCount; k++) setInst(merlons, k, -W2 + 0.9 + k * 1.8, MAP.wallHeight + 0.37, 0, 0, 0, 0, 1);
  merlons.castShadow = true;
  wall.add(merlons);
  scene.add(wall);
  const wallCollider = { min: new THREE.Vector3(-W2, 0, -0.7), max: new THREE.Vector3(W2, MAP.wallHeight + 1, 0.7), tag: 'wall' };
  colliders.push(wallCollider);

  // Unsichtbare Barriere (wird sichtbar, wenn man nah dran ist)
  const barrier = new THREE.Mesh(new THREE.PlaneGeometry(MAP.width, 9), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  barrier.position.set(0, 4.5, MAP.barrierZ - 0.05);
  barrier.visible = false;
  scene.add(barrier);

  // ---------- Objekte für die eigene Hälfte erzeugen, dann spiegeln ----------
  const trees = [], rocks = [], ores = [], sulfurs = [];
  const free = (x, z, list, d) => list.every(o => Math.hypot(o.x - x, o.z - z) > d);
  const tryTree = (x, z) => { if (free(x, z, trees, 2.7)) trees.push({ x, z, h: 2.6 + R() * 1.4, s: 1 + R() * 0.45, apple: R() < APPLES.appleTreeShare }); };
  for (let i = 0; i < 400 && trees.length < 46; i++) tryTree(-38 + R() * 14, 6 + R() * 32);
  for (let i = 0; i < 60; i++) tryTree(-40.5 + R() * 3, 38 + R() * 7);
  for (let i = 0; i < 60; i++) tryTree(39 + R() * 2.2, 28 + R() * 16);
  for (let i = 0; i < 300 && rocks.length < 18; i++) {
    const x = 25 + R() * 13, z = 8 + R() * 18;
    if (free(x, z, rocks, 2.8)) rocks.push({ x, z, s: 0.8 + R() * 1.0, ry: R() * 6.28 });
  }
  for (let i = 0; i < 300 && ores.length < 8; i++) {
    const x = 27 + R() * 11, z = 32 + R() * 10;
    if (free(x, z, ores, 3)) ores.push({ x, z, s: 0.9 + R() * 0.6, ry: R() * 6.28 });
  }
  sulfurs.push({ x: 13, z: 43.6 }, { x: 15.4, z: 44.6 });

  const mirror = list => list.concat(list.map(o => ({ ...o, z: -o.z, enemy: true })));
  const allTrees = mirror(trees), allRocks = mirror(rocks), allOres = mirror(ores), allSulfur = mirror(sulfurs);

  // Bäume
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 1, 7); trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1, flatShading: true }), allTrees.length);
  const leafGeo = jitterGeo(new THREE.IcosahedronGeometry(1, 1), 0.28);
  const leafCount = allTrees.length * 4;
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), leafCount);
  const leafOwner = [];
  const appleSlots = [];
  let li = 0;
  allTrees.forEach((t, i) => {
    const y0 = ground(t.x, t.z) - 0.1;
    setInst(trunks, i, t.x, y0, t.z, 0, R() * 6, 0, t.s, t.h, t.s);
    t.node = { type: 'wood', x: t.x, z: t.z, tree: t };
    t.clusters = [];
    for (let k = 0; k < 4; k++) {
      const a = k * 1.9 + R(), rr = k === 0 ? 0 : 0.85 * t.s;
      const cx = t.x + Math.cos(a) * rr, cz = t.z + Math.sin(a) * rr, cy = y0 + t.h + (k === 0 ? 0.9 : 0.2 + R() * 0.5) * t.s;
      const s = (k === 0 ? 1.55 : 1.05 + R() * 0.3) * t.s;
      setInst(leaves, li, cx, cy, cz, R(), R() * 6, R(), s, s * 0.85, s);
      leaves.setColorAt(li, c.setHSL(0.24 + R() * 0.06, 0.45 + R() * 0.15, 0.27 + R() * 0.1));
      t.clusters.push({ x: cx, y: cy, z: cz, s });
      leafOwner[li++] = t.node;
    }
    colliders.push({ min: new THREE.Vector3(t.x - 0.35, y0, t.z - 0.35), max: new THREE.Vector3(t.x + 0.35, y0 + t.h, t.z + 0.35), tag: 'tree' });
    if (t.apple) {
      t.apples = [];
      for (let k = 0; k < APPLES.perTree; k++) {
        const cl = t.clusters[1 + (k % 3)], th = R() * 6.28, ph = 0.4 + R() * 1.2;
        const slot = { x: cl.x + Math.cos(th) * Math.sin(ph) * cl.s * 0.95, y: cl.y - Math.cos(ph) * cl.s * 0.8, z: cl.z + Math.sin(th) * Math.sin(ph) * cl.s * 0.95, on: true, regrow: 0, idx: appleSlots.length, tree: t };
        appleSlots.push(slot); t.apples.push(slot);
      }
    }
  });
  trunks.castShadow = leaves.castShadow = true; trunks.receiveShadow = leaves.receiveShadow = true;
  trunks.userData.nodes = allTrees.map(t => t.node);
  leaves.userData.nodes = leafOwner;
  scene.add(trunks, leaves);
  mineables.push(trunks, leaves);

  const appleGeo = new THREE.SphereGeometry(0.13, 10, 8);
  const apples = new THREE.InstancedMesh(appleGeo, new THREE.MeshStandardMaterial({ color: 0xc8312b, roughness: 0.45 }), Math.max(appleSlots.length, 1));
  const setApple = s => setInst(apples, s.idx, s.x, s.y, s.z, 0, 0, 0, s.on ? 1 : 0.0001);
  appleSlots.forEach(setApple);
  apples.castShadow = true;
  scene.add(apples);

  // Felsen (Steinbruch)
  const rockGeo = jitterGeo(new THREE.DodecahedronGeometry(1, 1), 0.38, -0.45);
  const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), allRocks.length);
  allRocks.forEach((r, i) => {
    const y = ground(r.x, r.z) + 0.35 * r.s;
    setInst(rockMesh, i, r.x, y, r.z, 0, r.ry, 0, r.s * 1.25, r.s, r.s * 1.1);
    rockMesh.setColorAt(i, c.set(0x9a958c).multiplyScalar(0.8 + R() * 0.3));
    r.node = { type: 'stone', x: r.x, z: r.z };
    colliders.push({ min: new THREE.Vector3(r.x - r.s * 1.05, y - 0.5 * r.s, r.z - r.s * 1.0), max: new THREE.Vector3(r.x + r.s * 1.05, y + 0.95 * r.s, r.z + r.s * 1.0), tag: 'rock' });
  });
  rockMesh.castShadow = rockMesh.receiveShadow = true;
  rockMesh.userData.nodes = allRocks.map(r => r.node);
  scene.add(rockMesh); mineables.push(rockMesh);

  // Erzadern: dunkler Fels + Kristalle
  const oreMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), allOres.length);
  const crystalGeo = new THREE.OctahedronGeometry(0.22, 0); crystalGeo.scale(1, 2.2, 1);
  const oreCrystals = new THREE.InstancedMesh(crystalGeo, new THREE.MeshStandardMaterial({ color: 0xd9823b, roughness: 0.35, metalness: 0.5, emissive: 0x3a1a05, flatShading: true }), allOres.length * 4);
  allOres.forEach((o, i) => {
    const y = ground(o.x, o.z) + 0.3 * o.s;
    setInst(oreMesh, i, o.x, y, o.z, 0, o.ry, 0, o.s * 1.3, o.s * 1.05, o.s * 1.2);
    oreMesh.setColorAt(i, c.set(0x4f4a47).multiplyScalar(0.85 + R() * 0.3));
    for (let k = 0; k < 4; k++) {
      const a = o.ry + k * 1.6;
      setInst(oreCrystals, i * 4 + k, o.x + Math.cos(a) * o.s * 0.95, y + 0.25 * o.s + R() * 0.3, o.z + Math.sin(a) * o.s * 0.95, (R() - 0.5) * 0.8, R() * 3, (R() - 0.5) * 0.8, 0.8 + R() * 0.6);
    }
    o.node = { type: 'iron', x: o.x, z: o.z };
    colliders.push({ min: new THREE.Vector3(o.x - o.s * 1.2, y - 0.5 * o.s, o.z - o.s * 1.1), max: new THREE.Vector3(o.x + o.s * 1.2, y + 1.0 * o.s, o.z + o.s * 1.1), tag: 'rock' });
  });
  oreMesh.castShadow = oreCrystals.castShadow = true;
  oreMesh.userData.nodes = allOres.map(o => o.node);
  oreCrystals.userData.nodes = allOres.flatMap(o => [o.node, o.node, o.node, o.node]);
  scene.add(oreMesh, oreCrystals); mineables.push(oreMesh, oreCrystals);

  // Schwefelquelle
  const sulGeo = new THREE.ConeGeometry(0.18, 1, 5); sulGeo.translate(0, 0.5, 0);
  const sulMesh = new THREE.InstancedMesh(sulGeo, new THREE.MeshStandardMaterial({ color: 0xe3cf3a, roughness: 0.4, emissive: 0x2a2400, flatShading: true }), allSulfur.length * 9);
  const sulOwner = [];
  allSulfur.forEach((s, i) => {
    s.node = { type: 'sulfur', x: s.x, z: s.z };
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7 + R(), d = k === 0 ? 0 : 0.25 + R() * 0.45;
      setInst(sulMesh, i * 9 + k, s.x + Math.cos(a) * d, ground(s.x, s.z) - 0.05, s.z + Math.sin(a) * d, (R() - 0.5) * 0.7, R() * 3, (R() - 0.5) * 0.7, 1, 0.5 + R() * 0.9, 1);
      sulOwner[i * 9 + k] = s.node;
    }
    colliders.push({ min: new THREE.Vector3(s.x - 0.6, 0, s.z - 0.6), max: new THREE.Vector3(s.x + 0.6, 1.2, s.z + 0.6), tag: 'sulfur' });
  });
  sulMesh.castShadow = true;
  sulMesh.userData.nodes = sulOwner;
  scene.add(sulMesh); mineables.push(sulMesh);

  // Gras (viele kleine Halme, ein Draw Call)
  // Ein Büschel aus 5 schmalen, leicht nach außen geneigten Halmen
  const blades = [];
  for (let k = 0; k < 5; k++) {
    const b = new THREE.ConeGeometry(0.025, 0.42 + (k % 3) * 0.08, 3, 1, true);
    b.translate(0, 0.21, 0); b.rotateZ(0.18 + (k % 2) * 0.12); b.rotateY(k * 1.26);
    b.translate(Math.cos(k * 1.26) * 0.05, 0, Math.sin(k * 1.26) * 0.05);
    blades.push(b.toNonIndexed());
  }
  const bladeGeo = mergeGeometries(blades);
  const GRASS = 16000;
  const grass = new THREE.InstancedMesh(bladeGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), GRASS);
  let gi = 0;
  for (let n = 0; n < GRASS * 3 && gi < GRASS; n++) {
    const x = (R() - 0.5) * 100, z = (R() - 0.5) * 112, az = Math.abs(z);
    if (Math.abs(az - MAP.riverZ) < MAP.riverWidth * 0.6) continue;
    if (x > 23 && x < 39 && az > 7 && az < 43 && R() < 0.85) continue;
    const h = ground(x, z); if (h > 5) continue;
    if (fbm(x * 0.12, z * 0.12) < 0.42 && R() < 0.7) continue;
    const gs = 0.7 + R() * 0.8;
    setInst(grass, gi, x, h - 0.03, z, (R() - 0.5) * 0.2, R() * 6, (R() - 0.5) * 0.2, gs, gs * (0.6 + R() * 0.7), gs);
    grass.setColorAt(gi++, c.setHSL(0.2 + R() * 0.08, 0.45 + R() * 0.2, 0.28 + R() * 0.14));
  }
  grass.count = gi;
  grass.receiveShadow = true;
  scene.add(grass);

  // Kieselsteine
  const pebGeo = jitterGeo(new THREE.DodecahedronGeometry(0.18, 0), 0.5, -0.06);
  const PEB = 700;
  const pebbles = new THREE.InstancedMesh(pebGeo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), PEB);
  for (let k = 0; k < PEB; k++) {
    const quarry = k < 420;
    const x = quarry ? 24 + R() * 15 : (R() - 0.5) * 96, z = (quarry ? 7 + R() * 22 : R() * 52) * (R() < 0.5 ? 1 : -1);
    setInst(pebbles, k, x, ground(x, z), z, R(), R() * 6, R(), 0.5 + R() * 1.6);
    pebbles.setColorAt(k, c.set(0x8e897f).multiplyScalar(0.7 + R() * 0.45));
  }
  pebbles.receiveShadow = pebbles.castShadow = true;
  scene.add(pebbles);

  // Grenzsteine an den Seiten
  const postGeo = jitterGeo(new THREE.CylinderGeometry(0.25, 0.32, 1.4, 6), 0.2); postGeo.translate(0, 0.7, 0);
  const posts = new THREE.InstancedMesh(postGeo, wallMat, 2 * 2 * 21);
  let pi = 0;
  for (const sx of [-1, 1]) for (let k = -20; k <= 20; k++) {
    if (k === 0) continue;
    const z = k * 2.45, x = sx * (W2 + 0.6);
    setInst(posts, pi++, x, ground(x, z), z, 0, k, 0, 1);
  }
  posts.count = pi; posts.castShadow = true;
  scene.add(posts);

  // ---------- Laufzeit ----------
  let wallState = 'up', sinkT = 0;
  function sinkWall(seconds) { if (wallState === 'up') { wallState = 'sinking'; sinkT = 0; wall.userData.dur = seconds; } }

  function update(dt, t, playerPos) {
    for (const w of waters) {
      const p = w.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.7 + t * 1.6) * 0.04 + Math.cos(p.getZ(i) * 2.1 + t * 1.1) * 0.03);
      p.needsUpdate = true;
    }
    if (wallState === 'sinking') {
      sinkT += dt;
      const k = Math.min(sinkT / wall.userData.dur, 1);
      wall.position.y = -(MAP.wallHeight + 1.2) * k * k;
      wall.position.x = Math.sin(t * 40) * 0.04 * (1 - k);
      if (k >= 1) {
        wallState = 'down'; wall.visible = false;
        const i = colliders.indexOf(wallCollider); if (i >= 0) colliders.splice(i, 1);
        barrier.visible = true;
      }
    }
    if (barrier.visible && playerPos) {
      const d = Math.abs(playerPos.z - MAP.barrierZ);
      barrier.material.opacity = d < 5 ? (1 - d / 5) * 0.22 : 0;
    }
    let dirty = false;
    for (const s of appleSlots) if (!s.on) { s.regrow -= dt; if (s.regrow <= 0) { s.on = true; setApple(s); dirty = true; } }
    if (dirty) apples.instanceMatrix.needsUpdate = true;
  }

  function pickApple(tree) {
    const s = tree?.apples?.find(a => a.on);
    if (!s) return false;
    s.on = false; s.regrow = APPLES.regrowSeconds; setApple(s);
    apples.instanceMatrix.needsUpdate = true;
    return true;
  }

  const nodes = [...allTrees, ...allRocks, ...allOres, ...allSulfur].map(o => o.node);
  return {
    terrain, colliders, mineables, nodes, ground, update, sinkWall, pickApple,
    get wallUp() { return wallState !== 'down'; },
    wallMeshes: [wallCore, merlons],
  };
}
