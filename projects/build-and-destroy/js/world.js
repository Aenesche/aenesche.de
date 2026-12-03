import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { MAP, APPLES, applyMap, riverDist, otherSide } from './data.js';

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

// ---------- Höhe des Bodens (hängt von der gewählten Karte ab) ----------
let hills = [];
function setupHills() {
  hills = MAP.hills.flatMap(h => { const [x2, z2] = otherSide(h.x, h.z); return [h, { ...h, x: x2, z: z2 }]; });
}
export function ground(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  let h = 0;
  for (const hl of hills) { const r = Math.hypot(x - hl.x, z - hl.z); if (r < hl.r) h += hl.h * smooth(1 - r / hl.r); }
  const rd = riverDist(x, z), rw = MAP.riverWidth * 0.65;
  if (rd < rw && ax < 60) h -= 0.9 * smooth(1 - rd / rw);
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

// ---------- Anordnung der Ressourcen je Karte (nur eigene Hälfte, z > 0) ----------
const LAYOUTS = {
  meadow(R, tryTree, L) {
    for (let i = 0; i < 400 && L.trees.length < 46; i++) tryTree(-38 + R() * 14, 6 + R() * 32);
    for (let i = 0; i < 60; i++) tryTree(-40.5 + R() * 3, 38 + R() * 7);
    for (let i = 0; i < 60; i++) tryTree(39 + R() * 2.2, 28 + R() * 16);
    L.quarry = { x0: 23, x1: 39, z0: 7, z1: 43 };
    L.place(L.rocks, 18, 2.8, () => [25 + R() * 13, 8 + R() * 18], () => ({ s: 0.8 + R() * 1.0 }));
    L.place(L.ores, 8, 3, () => [27 + R() * 11, 32 + R() * 10], () => ({ s: 0.9 + R() * 0.6 }));
    L.sulfurs.push({ x: 13, z: 43.6 }, { x: 15.4, z: 44.6 });
  },
  // Schräger Fluss von der Mitte nach rechts hinten: Wald links hinten, Steinbruch links vorne, Erz hinten Mitte, Schwefel rechts
  delta(R, tryTree, L) {
    for (let i = 0; i < 400 && L.trees.length < 44; i++) tryTree(-38 + R() * 16, 26 + R() * 20);
    for (let i = 0; i < 80; i++) tryTree(31 + R() * 9, 39 + R() * 8);
    for (let i = 0; i < 40; i++) tryTree(-40.5 + R() * 3, 8 + R() * 16);
    L.quarry = { x0: -39, x1: -22, z0: 5, z1: 23 };
    L.place(L.rocks, 18, 2.8, () => [-37 + R() * 13, 6 + R() * 15], () => ({ s: 0.8 + R() * 1.0 }));
    L.place(L.ores, 8, 3, () => [9 + R() * 15, 38 + R() * 8], () => ({ s: 0.9 + R() * 0.6 }));
    L.sulfurs.push({ x: 30, z: 30 }, { x: 32.4, z: 31 });
  },
};

// ---------- Welt ----------
// createWorld baut alles Feste (Himmel, Licht, Mauer). load(mapId) baut die Karte (Boden, Fluss, Ressourcen) neu.
export function createWorld(scene) {
  const colliders = [];          // { min: Vector3, max: Vector3, tag }
  const mineables = [];          // Meshes, die man abbauen kann
  const nodes = [];
  const W2 = MAP.width / 2;
  const c = new THREE.Color();
  let R = rng(1337);

  // Himmel
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bot, min(-h * 4.0, 1.0)); gl_FragColor = vec4(c, 1.0); }',
    })
  );
  scene.add(sky);
  scene.fog = new THREE.Fog(0xbcd6ea, 70, 260);

  // Licht
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a4a35, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(38, 70, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 10, far: 200 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // Mittelmauer: Kern + einzelne Ziegel + Zinnen
  const wall = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95, flatShading: true });
  const wallCore = new THREE.Mesh(new THREE.BoxGeometry(MAP.width, MAP.wallHeight, MAP.wallThickness), wallMat);
  wallCore.position.y = MAP.wallHeight / 2; wallCore.castShadow = wallCore.receiveShadow = true;
  wall.add(wallCore);
  const WR = rng(99);
  const bw = 0.9, bh = 0.42, rows = Math.floor(MAP.wallHeight / (bh + 0.04)), cols = Math.floor(MAP.width / (bw + 0.05));
  const bricks = new THREE.InstancedMesh(new THREE.BoxGeometry(bw, bh, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), rows * cols * 2);
  let bi = 0;
  for (const side of [1, -1]) for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = -W2 + 0.5 + k * (bw + 0.05) + (r % 2 ? 0.45 : 0);
    if (x > W2 - 0.45) { setInst(bricks, bi, 0, -50, 0, 0, 0, 0, 0.001); bricks.setColorAt(bi++, c.set(0x000000)); continue; }
    setInst(bricks, bi, x, 0.25 + r * (bh + 0.04), side * (MAP.wallThickness / 2 + 0.03 + WR() * 0.03), 0, 0, (WR() - 0.5) * 0.04, 1);
    bricks.setColorAt(bi++, c.set(0x9d978b).multiplyScalar(0.82 + WR() * 0.3));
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

  // Unsichtbare Barriere (wird sichtbar, wenn man nah dran ist)
  const barrier = new THREE.Mesh(new THREE.PlaneGeometry(MAP.width, 9), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  barrier.position.set(0, 4.5, MAP.barrierZ - 0.05);
  barrier.visible = false;
  scene.add(barrier);

  // Grenzsteine an den Seiten
  const postGeo = jitterGeo(new THREE.CylinderGeometry(0.25, 0.32, 1.4, 6), 0.2); postGeo.translate(0, 0.7, 0);
  const posts = new THREE.InstancedMesh(postGeo, wallMat, 2 * 2 * 21);
  scene.add(posts);

  // ---------- Karte ----------
  let mapGroup = null, terrain = null, waters = [], apples = null, appleSlots = [], setApple = null, mapId = null;

  function disposeGroup(g) {
    g.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
    scene.remove(g);
  }

  function load(id) {
    applyMap(id);
    setupHills();
    mapId = MAP.id;
    R = rng(1337);
    if (mapGroup) disposeGroup(mapGroup);
    mapGroup = new THREE.Group(); scene.add(mapGroup);
    colliders.length = 0; mineables.length = 0; nodes.length = 0; waters = []; appleSlots = [];
    const P = MAP.palette;

    // Himmel, Nebel, Licht
    skyU.top.value.set(P.sky[0]); skyU.mid.value.set(P.sky[1]); skyU.bot.value.set(P.sky[2]);
    scene.fog.color.set(P.fog);
    hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); sun.color.set(P.sun);

    // ---- Ressourcen der eigenen Hälfte, dann aufs Gegenstück übertragen ----
    const L = { trees: [], rocks: [], ores: [], sulfurs: [], quarry: null };
    const free = (x, z, list, d) => list.every(o => Math.hypot(o.x - x, o.z - z) > d);
    const dry = (x, z, d = 2.6) => riverDist(x, z) > MAP.riverWidth / 2 + d;
    const tryTree = (x, z) => { if (dry(x, z) && free(x, z, L.trees, 2.7)) L.trees.push({ x, z, h: 2.6 + R() * 1.4, s: 1 + R() * 0.45, apple: R() < APPLES.appleTreeShare }); };
    L.place = (list, n, gap, pos, extra) => {
      for (let i = 0; i < 300 && list.length < n; i++) { const [x, z] = pos(); if (dry(x, z, 3) && free(x, z, list, gap)) list.push({ x, z, ry: R() * 6.28, ...extra() }); }
    };
    LAYOUTS[MAP.id](R, tryTree, L);
    const quarry = L.quarry;
    const inQuarry = (x, z) => { if (z < 0) [x, z] = otherSide(x, z); return x > quarry.x0 && x < quarry.x1 && z > quarry.z0 && z < quarry.z1; };
    const both = list => list.concat(list.map(o => { const [x, z] = otherSide(o.x, o.z); return { ...o, x, z, ry: (o.ry || 0) + Math.PI, enemy: true }; }));
    const allTrees = both(L.trees), allRocks = both(L.rocks), allOres = both(L.ores), allSulfur = both(L.sulfurs);

    // ---- Boden ----
    const SIZE = 360, SEG = 240;
    const tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position, col = new Float32Array(pos.count * 3);
    const cGrassA = new THREE.Color(P.grass[0]), cGrassB = new THREE.Color(P.grass[1]), cDirt = new THREE.Color(P.dirt),
      cRock = new THREE.Color(P.rock), cSnow = new THREE.Color(0xe9edf0), cSand = new THREE.Color(P.sand),
      cGravel = new THREE.Color(P.gravel), cSulfur = new THREE.Color(0xc9b84a);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = ground(x, z);
      pos.setY(i, h);
      c.copy(cGrassA).lerp(cGrassB, fbm(x * 0.08, z * 0.08));
      if (fbm(x * 0.21 + 9, z * 0.21) > 0.68) c.lerp(cDirt, 0.45);
      if (riverDist(x, z) < MAP.riverWidth * 0.7) c.lerp(cSand, 0.75);
      if (inQuarry(x, z)) c.lerp(cGravel, 0.55);
      for (const sf of allSulfur) { const sd = Math.hypot(x - sf.x, z - sf.z); if (sd < 3.5) c.lerp(cSulfur, smooth(1 - sd / 3.5) * 0.6); }
      if (h > 4) c.lerp(cRock, smooth((h - 4) / 6));
      if (h > 24) c.lerp(cSnow, smooth((h - 24) / 6));
      col.set([c.r, c.g, c.b], i * 3);
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tGeo.computeVertexNormals();
    terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
    terrain.receiveShadow = true;
    terrain.name = 'terrain';
    mapGroup.add(terrain);

    // ---- Fluss ----
    const waterMat = () => new THREE.MeshStandardMaterial({ color: P.water, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.8, flatShading: true });
    if (MAP.river.kind === 'back') {
      for (const sgn of [1, -1]) {
        const g = new THREE.PlaneGeometry(MAP.width + 30, MAP.riverWidth * 1.3, 90, 6);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, waterMat());
        m.position.set(0, -0.32, sgn * MAP.river.z);
        m.receiveShadow = true;
        mapGroup.add(m); waters.push(m);
      }
    } else {
      const g = new THREE.PlaneGeometry(260, MAP.riverWidth * 1.3, 170, 6);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, waterMat());
      m.position.set(0, -0.32, 0);
      m.rotation.y = -Math.atan2(MAP.river.dir[1], MAP.river.dir[0]);
      m.receiveShadow = true;
      mapGroup.add(m); waters.push(m);
    }

    // ---- Bäume ----
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1, flatShading: true }), allTrees.length);
    const leafGeo = jitterGeo(new THREE.IcosahedronGeometry(1, 1), 0.28);
    const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), allTrees.length * 4);
    const leafOwner = [];
    let li = 0;
    allTrees.forEach((t, i) => {
      const y0 = ground(t.x, t.z) - 0.1;
      setInst(trunks, i, t.x, y0, t.z, 0, R() * 6, 0, t.s, t.h, t.s);
      t.node = { type: 'wood', x: t.x, z: t.z, tree: t };
      t.clusters = [];
      for (let k = 0; k < 4; k++) {
        const a = k * 1.9 + R(), rr = k === 0 ? 0 : 0.85 * t.s;
        const cx = t.x + Math.cos(a) * rr, cz = t.z + Math.sin(a) * rr, cy = y0 + t.h + (k === 0 ? 0.9 : 0.2 + R() * 0.5) * t.s;
        const sc = (k === 0 ? 1.55 : 1.05 + R() * 0.3) * t.s;
        setInst(leaves, li, cx, cy, cz, R(), R() * 6, R(), sc, sc * 0.85, sc);
        leaves.setColorAt(li, c.setHSL(P.leafHue[0] + R() * P.leafHue[1], 0.45 + R() * 0.2, 0.27 + R() * 0.12));
        t.clusters.push({ x: cx, y: cy, z: cz, s: sc });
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
    mapGroup.add(trunks, leaves);
    mineables.push(trunks, leaves);

    apples = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8312b, roughness: 0.45 }), Math.max(appleSlots.length, 1));
    setApple = sl => setInst(apples, sl.idx, sl.x, sl.y, sl.z, 0, 0, 0, sl.on ? 1 : 0.0001);
    appleSlots.forEach(setApple);
    apples.castShadow = true;
    mapGroup.add(apples);

    // ---- Felsen (Steinbruch) ----
    const rockGeo = jitterGeo(new THREE.DodecahedronGeometry(1, 1), 0.38, -0.45);
    const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), allRocks.length);
    allRocks.forEach((r, i) => {
      const y = ground(r.x, r.z) + 0.35 * r.s;
      setInst(rockMesh, i, r.x, y, r.z, 0, r.ry, 0, r.s * 1.25, r.s, r.s * 1.1);
      rockMesh.setColorAt(i, c.set(P.stone).multiplyScalar(0.8 + R() * 0.3));
      r.node = { type: 'stone', x: r.x, z: r.z };
      colliders.push({ min: new THREE.Vector3(r.x - r.s * 1.05, y - 0.5 * r.s, r.z - r.s * 1.0), max: new THREE.Vector3(r.x + r.s * 1.05, y + 0.95 * r.s, r.z + r.s * 1.0), tag: 'rock' });
    });
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    rockMesh.userData.nodes = allRocks.map(r => r.node);
    mapGroup.add(rockMesh); mineables.push(rockMesh);

    // ---- Erzadern: dunkler Fels + Kristalle ----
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
    mapGroup.add(oreMesh, oreCrystals); mineables.push(oreMesh, oreCrystals);

    // ---- Schwefelquelle ----
    const sulGeo = new THREE.ConeGeometry(0.18, 1, 5); sulGeo.translate(0, 0.5, 0);
    const sulMesh = new THREE.InstancedMesh(sulGeo, new THREE.MeshStandardMaterial({ color: 0xe3cf3a, roughness: 0.4, emissive: 0x2a2400, flatShading: true }), allSulfur.length * 9);
    const sulOwner = [];
    allSulfur.forEach((sf, i) => {
      sf.node = { type: 'sulfur', x: sf.x, z: sf.z };
      for (let k = 0; k < 9; k++) {
        const a = k * 0.7 + R(), d = k === 0 ? 0 : 0.25 + R() * 0.45;
        setInst(sulMesh, i * 9 + k, sf.x + Math.cos(a) * d, ground(sf.x, sf.z) - 0.05, sf.z + Math.sin(a) * d, (R() - 0.5) * 0.7, R() * 3, (R() - 0.5) * 0.7, 1, 0.5 + R() * 0.9, 1);
        sulOwner[i * 9 + k] = sf.node;
      }
      colliders.push({ min: new THREE.Vector3(sf.x - 0.6, 0, sf.z - 0.6), max: new THREE.Vector3(sf.x + 0.6, 1.2, sf.z + 0.6), tag: 'sulfur' });
    });
    sulMesh.castShadow = true;
    sulMesh.userData.nodes = sulOwner;
    mapGroup.add(sulMesh); mineables.push(sulMesh);

    // ---- Gras (viele kleine Halme, ein Draw Call) ----
    const blades = [];
    for (let k = 0; k < 5; k++) {
      const b = new THREE.ConeGeometry(0.025, 0.42 + (k % 3) * 0.08, 3, 1, true);
      b.translate(0, 0.21, 0); b.rotateZ(0.18 + (k % 2) * 0.12); b.rotateY(k * 1.26);
      b.translate(Math.cos(k * 1.26) * 0.05, 0, Math.sin(k * 1.26) * 0.05);
      blades.push(b.toNonIndexed());
    }
    const GRASS = 16000;
    const grass = new THREE.InstancedMesh(mergeGeometries(blades), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), GRASS);
    let gi = 0;
    for (let n = 0; n < GRASS * 3 && gi < GRASS; n++) {
      const x = (R() - 0.5) * 100, z = (R() - 0.5) * 112;
      if (riverDist(x, z) < MAP.riverWidth * 0.6) continue;
      if (inQuarry(x, z) && R() < 0.85) continue;
      const h = ground(x, z); if (h > 5) continue;
      if (fbm(x * 0.12, z * 0.12) < 0.42 && R() < 0.7) continue;
      const gs = 0.7 + R() * 0.8;
      setInst(grass, gi, x, h - 0.03, z, (R() - 0.5) * 0.2, R() * 6, (R() - 0.5) * 0.2, gs, gs * (0.6 + R() * 0.7), gs);
      grass.setColorAt(gi++, c.setHSL(P.grassHue[0] + R() * P.grassHue[1], 0.45 + R() * 0.2, 0.28 + R() * 0.14));
    }
    grass.count = gi;
    grass.receiveShadow = true;
    mapGroup.add(grass);

    // ---- Kieselsteine ----
    const pebGeo = jitterGeo(new THREE.DodecahedronGeometry(0.18, 0), 0.5, -0.06);
    const PEB = 700;
    const pebbles = new THREE.InstancedMesh(pebGeo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), PEB);
    for (let k = 0; k < PEB; k++) {
      let x, z;
      if (k < 420) { x = quarry.x0 + R() * (quarry.x1 - quarry.x0); z = quarry.z0 + R() * (quarry.z1 - quarry.z0) * 0.6; if (R() < 0.5) [x, z] = otherSide(x, z); }
      else { x = (R() - 0.5) * 96; z = (R() - 0.5) * 104; }
      setInst(pebbles, k, x, ground(x, z), z, R(), R() * 6, R(), 0.5 + R() * 1.6);
      pebbles.setColorAt(k, c.set(P.stone).multiplyScalar(0.62 + R() * 0.4));
    }
    pebbles.receiveShadow = pebbles.castShadow = true;
    mapGroup.add(pebbles);

    // Grenzsteine an den Seiten (Höhe hängt vom Boden ab)
    let pi = 0;
    for (const sx of [-1, 1]) for (let k = -20; k <= 20; k++) {
      if (k === 0) continue;
      const z = k * 2.45, x = sx * (W2 + 0.6);
      setInst(posts, pi++, x, ground(x, z), z, 0, k, 0, 1);
    }
    posts.count = pi; posts.castShadow = true; posts.instanceMatrix.needsUpdate = true;

    // Mauer wieder hoch
    wallState = 'up'; wall.visible = true; wall.position.set(0, 0, 0); barrier.visible = false;
    colliders.push(wallCollider);
    nodes.push(...[...allTrees, ...allRocks, ...allOres, ...allSulfur].map(o => o.node));
  }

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
    for (const sl of appleSlots) if (!sl.on) { sl.regrow -= dt; if (sl.regrow <= 0) { sl.on = true; setApple(sl); dirty = true; } }
    if (dirty) apples.instanceMatrix.needsUpdate = true;
  }

  function pickApple(tree) {
    const sl = tree?.apples?.find(a => a.on);
    if (!sl) return false;
    sl.on = false; sl.regrow = APPLES.regrowSeconds; setApple(sl);
    apples.instanceMatrix.needsUpdate = true;
    return true;
  }

  // Mauer ganz weg (Modi ohne Mittelmauer)
  function removeWall(keepBarrier = false) {
    wallState = 'down'; wall.visible = false; barrier.visible = keepBarrier;
    const i = colliders.indexOf(wallCollider); if (i >= 0) colliders.splice(i, 1);
  }

  load('meadow');
  return {
    colliders, mineables, nodes, ground, update, sinkWall, removeWall, pickApple, load,
    get terrain() { return terrain; },
    get mapId() { return mapId; },
    get wallUp() { return wallState !== 'down'; },
    wallMeshes: [wallCore, merlons],
  };
}
