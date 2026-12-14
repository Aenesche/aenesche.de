/* ============================================================
   Schluckwürfel — 3D-Würfelarena (three.js + cannon-es)

   Fairness: Das Ergebnis jedes Würfels wird VOR dem Wurf per
   crypto.getRandomValues gleichverteilt gezogen (in app.js).
   Die Physik wird mit zufälliger Wurfbahn vorab simuliert und
   aufgezeichnet. Danach wird nur die Beschriftung über eine der
   Symmetrie-Drehungen des Körpers (Würfel/Oktaeder: 24) so gedreht,
   dass die gezogene Seite oben liegt – die Form ist symmetrisch,
   die Physik bleibt also exakt gleich. Abgespielt wird die Aufnahme.
   ============================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as CANNON from 'cannon-es';

const D = window.SW_DATA;
const A = D.arena;
const STEP = 1 / 60;

/* ── Zufall ── */
function rnd() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
const rr = (min, max) => min + (max - min) * rnd();
function randomQuat() {
  // gleichverteilte Rotation (Shoemake)
  const u1 = rnd(), u2 = rnd() * Math.PI * 2, u3 = rnd() * Math.PI * 2;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return new CANNON.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3));
}

/* ── Körper-Geometrie: lokale Flächennormalen pro "Slot" ──
   Slot i zeigt Wert faces[i]. Gegenüberliegende Slots:
   W6: (0,5) (1,4) (2,3) → klassische Augen summieren sich zu 7
   W8: (i, 7-i)                                                  */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BOX_SLOTS = [V(0, 1, 0), V(1, 0, 0), V(0, 0, 1), V(0, 0, -1), V(-1, 0, 0), V(0, -1, 0)];
const BOX_GROUP_NORMALS = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)];
const S3 = 1 / Math.sqrt(3);
const OCT_SIGNS = [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [1, 1, -1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]];
const OCT_SLOTS = OCT_SIGNS.map(([x, y, z]) => V(x * S3, y * S3, z * S3));

// Die 24 Drehungen der Würfel-/Oktaeder-Symmetriegruppe
const SYM = (() => {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const out = [];
  for (const p of perms) {
    for (let s = 0; s < 8; s++) {
      const sg = [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1];
      const m = new THREE.Matrix3();
      const e = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let r = 0; r < 3; r++) e[r * 3 + p[r]] = sg[r];
      m.set(...e);
      if (Math.abs(m.determinant() - 1) > 1e-6) continue;
      const m4 = new THREE.Matrix4().setFromMatrix3(m);
      out.push(new THREE.Quaternion().setFromRotationMatrix(m4));
    }
  }
  return out; // 24
})();

/* ── Texturen ── */
const TEX = 256;
function canvasTex(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const g = c.getContext('2d');
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const PIP_POS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function pipTexture(v) {
  return canvasTex((g) => {
    g.fillStyle = '#f3efe8';
    g.fillRect(0, 0, TEX, TEX);
    const cells = [0.25, 0.5, 0.75];
    (PIP_POS[v] || []).forEach((i) => {
      const x = cells[i % 3] * TEX, y = cells[Math.floor(i / 3)] * TEX;
      const grd = g.createRadialGradient(x - 4, y - 4, 2, x, y, 26);
      grd.addColorStop(0, '#3a3a40');
      grd.addColorStop(1, '#0e0e11');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, 24, 0, Math.PI * 2);
      g.fill();
    });
  });
}
function fitFont(g, text, maxW, size, weight, family) {
  let s = size;
  do {
    g.font = weight + ' ' + s + 'px ' + family;
    if (g.measureText(text).width <= maxW) break;
    s -= 2;
  } while (s > 10);
  return s;
}
function labelTexture(code, tri) {
  const L = D.dirLabels[code];
  const lines = Array.isArray(L.face) ? L.face : [String(L.face)];
  const mono = '"Space Mono", ui-monospace, monospace';
  const sans = 'Sora, system-ui, sans-serif';
  return canvasTex((g) => {
    g.fillStyle = '#ffb547';
    g.fillRect(0, 0, TEX, TEX);
    g.fillStyle = '#1d1204';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Dreieck (W8): Schwerpunkt tiefer, weniger Breite
    const cx = TEX / 2, cy = tri ? TEX * 0.6 : TEX * 0.5;
    const maxW = tri ? TEX * 0.5 : TEX * 0.8;
    if (lines.length === 1) {
      fitFont(g, lines[0], maxW, tri ? 40 : 62, '800', sans);
      g.fillText(lines[0], cx, cy);
    } else {
      const big = lines[0].length <= 2;   // z. B. "2" + "LINKS"
      const s1 = big ? (tri ? 74 : 120) : fitFont(g, lines[0], maxW, tri ? 36 : 56, '800', sans);
      g.font = '800 ' + s1 + 'px ' + sans;
      const s2 = fitFont(g, lines[1], maxW, big ? (tri ? 30 : 44) : s1, big ? '700' : '800', big ? mono : sans);
      g.font = '800 ' + s1 + 'px ' + sans;
      const gap = big ? 6 : 4;
      const total = s1 + s2 + gap;
      const y1 = cy - total / 2 + s1 / 2, y2 = y1 + s1 / 2 + gap + s2 / 2;
      g.fillText(lines[0], cx, y1);
      g.font = (big ? '700 ' : '800 ') + s2 + 'px ' + (big ? mono : sans);
      g.fillText(lines[1], cx, y2);
    }
    // kleine Markierung unten, damit klar ist, wo "unten" ist
    g.fillRect(cx - 10, tri ? TEX * 0.82 : TEX * 0.86, 20, 4);
  });
}

/* ── Oktaeder (W8) mit einer Materialgruppe pro Fläche ── */
const OCT_R = 0.82;
function octVerts(signs) {
  const [sx, sy, sz] = signs;
  const X = V(sx * OCT_R, 0, 0), Y = V(0, sy * OCT_R, 0), Z = V(0, 0, sz * OCT_R);
  return sx * sy * sz > 0 ? [X, Y, Z] : [X, Z, Y]; // CCW von außen
}
function octGeometry() {
  const pos = [], uv = [], geo = new THREE.BufferGeometry();
  OCT_SIGNS.forEach((s, i) => {
    octVerts(s).forEach((v) => pos.push(v.x, v.y, v.z));
    uv.push(0.5, 0.95, 0.06, 0.2, 0.94, 0.2);
    geo.addGroup(i * 3, 3, i);
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
function octShape() {
  const verts = [
    new CANNON.Vec3(OCT_R, 0, 0), new CANNON.Vec3(-OCT_R, 0, 0),
    new CANNON.Vec3(0, OCT_R, 0), new CANNON.Vec3(0, -OCT_R, 0),
    new CANNON.Vec3(0, 0, OCT_R), new CANNON.Vec3(0, 0, -OCT_R)
  ];
  const idx = (v) => (v.x > 0 ? 0 : v.x < 0 ? 1 : v.y > 0 ? 2 : v.y < 0 ? 3 : v.z > 0 ? 4 : 5);
  const faces = OCT_SIGNS.map((s) => octVerts(s).map(idx));
  return new CANNON.ConvexPolyhedron({ vertices: verts, faces });
}

/* ════════════════════════════════════════════
   Arena
   ════════════════════════════════════════════ */
class Arena {
  constructor(container) {
    this.el = container;
    this.muted = false;
    this.playing = false;
    this.dice = [null, null];
    this._initRender();
    this._initPhysics();
    this._initAudio();
    this._resize();
    new ResizeObserver(() => this._resize()).observe(container);
  }

  _initRender() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.el.appendChild(r.domElement);

    const s = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

    s.add(new THREE.HemisphereLight(0xfff1dc, 0x101014, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(-3, 9, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera;
    sc.left = -A.width / 2 - 1; sc.right = A.width / 2 + 1;
    sc.top = A.depth / 2 + 1; sc.bottom = -A.depth / 2 - 1;
    sc.near = 1; sc.far = 25;
    key.shadow.radius = 4;
    key.shadow.bias = -0.0008;
    s.add(key);
    const warm = new THREE.PointLight(0xffb547, 14, 12, 2);
    warm.position.set(2.5, 2.2, -2);
    s.add(warm);

    // Boden: dunkler Filz mit Rauschen
    const felt = canvasTex((g) => {
      g.fillStyle = '#17171b';
      g.fillRect(0, 0, TEX, TEX);
      const img = g.getImageData(0, 0, TEX, TEX);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 14;
        img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
      }
      g.putImageData(img, 0, 0);
    });
    felt.wrapS = felt.wrapT = THREE.RepeatWrapping;
    felt.repeat.set(4, 3);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(A.width, A.depth),
      new THREE.MeshStandardMaterial({ map: felt, roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    // Bande mit Neon-Kante
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x232328, roughness: 0.6 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.9 });
    const t = 0.22, h = A.wallHeight;
    const addWall = (w, d, x, z, nx, nz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      // Neon-Linie an der Innenkante (nx/nz = Richtung zur Arena-Mitte)
      const lw = nx ? 0.045 : w - 2 * t, ld = nz ? 0.045 : d;
      const n = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.03, ld), neonMat);
      n.position.set(x + nx * (t / 2 - 0.03), h + 0.016, z + nz * (t / 2 - 0.03));
      s.add(n);
    };
    const W = A.width, Dp = A.depth;
    addWall(W + 2 * t, t, 0, -Dp / 2 - t / 2, 0, 1);
    addWall(W + 2 * t, t, 0, Dp / 2 + t / 2, 0, -1);
    addWall(t, Dp, -W / 2 - t / 2, 0, 1, 0);
    addWall(t, Dp, W / 2 + t / 2, 0, -1, 0);

    // Würfel-Meshes (Gruppe = Physik-Pose, Kind = Symmetrie-Ausrichtung)
    this.mats = { std: (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.32, metalness: 0 }) };
  }

  _initPhysics() {
    const w = this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32, 0), allowSleep: true });
    w.broadphase = new CANNON.NaiveBroadphase();
    w.solver.iterations = 14;
    const ground = new CANNON.Material('ground'), dieM = new CANNON.Material('die');
    w.addContactMaterial(new CANNON.ContactMaterial(ground, dieM, { friction: 0.32, restitution: 0.38 }));
    w.addContactMaterial(new CANNON.ContactMaterial(dieM, dieM, { friction: 0.2, restitution: 0.45 }));
    this.dieMaterial = dieM;
    const plane = (pos, axis, angle) => {
      const b = new CANNON.Body({ mass: 0, material: ground, shape: new CANNON.Plane() });
      b.position.set(...pos);
      if (axis) b.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), angle);
      w.addBody(b);
    };
    plane([0, 0, 0], [1, 0, 0], -Math.PI / 2);                 // Boden
    plane([0, 8, 0], [1, 0, 0], Math.PI / 2);                  // Deckel
    plane([-A.width / 2, 0, 0], [0, 1, 0], Math.PI / 2);       // links
    plane([A.width / 2, 0, 0], [0, 1, 0], -Math.PI / 2);       // rechts
    plane([0, 0, -A.depth / 2], null, 0);                      // hinten
    plane([0, 0, A.depth / 2], [0, 1, 0], Math.PI);            // vorne
  }

  _initAudio() {
    this.actx = null;
    try { this.muted = localStorage.getItem('sw_muted') === '1'; } catch (e) { /* egal */ }
  }
  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('sw_muted', this.muted ? '1' : '0'); } catch (e) { /* egal */ }
  }
  _ensureAudio() {
    if (this.muted) return null;
    if (!this.actx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      this.actx = new C();
      // kurzer Rausch-Puffer für Klack-Geräusche
      const len = Math.floor(this.actx.sampleRate * 0.05);
      const buf = this.actx.createBuffer(1, len, this.actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      this.noise = buf;
    }
    if (this.actx.state === 'suspended') this.actx.resume();
    return this.actx;
  }
  _click(strength, wall) {
    const ac = this.actx;
    if (!ac || this.muted) return;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = wall ? 0.7 + rnd() * 0.2 : 1 + rnd() * 0.4;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = wall ? 900 : 2200 + rnd() * 1200;
    bp.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.value = Math.min(0.9, strength) * 0.8;
    src.connect(bp).connect(g).connect(ac.destination);
    src.start();
  }

  _resize() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 220;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    const cam = this.camera;
    cam.aspect = w / h;
    // Kamera so weit weg, dass die ganze Arena passt
    const el = THREE.MathUtils.degToRad(60);
    const vf = THREE.MathUtils.degToRad(cam.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
    const halfW = A.width / 2 + 0.45, halfD = A.depth / 2 + 0.45;
    const dW = halfW / Math.tan(hf / 2) + halfD * Math.cos(el);
    const dD = (halfD * Math.sin(el) + A.wallHeight * Math.cos(el)) / Math.tan(vf / 2) + halfD * Math.cos(el);
    const dist = Math.max(dW, dD) * 0.98;
    cam.position.set(0, dist * Math.sin(el), dist * Math.cos(el));
    cam.lookAt(0, 0, -0.35);
    cam.updateProjectionMatrix();
    this.render();
  }

  render() { this.renderer.render(this.scene, this.camera); }

  /* Würfel neu aufbauen, wenn sich die Seiten ändern */
  setDice(amountFaces, targetFaces) {
    const sig = amountFaces.join() + '|' + targetFaces.join();
    if (sig === this.sig) return;
    this.sig = sig;
    this.dice.forEach((d) => { if (d) { this.scene.remove(d.group); this.world.removeBody(d.body); } });
    this.dice = [this._makeDie('box', amountFaces, 'amount'), this._makeDie(targetFaces.length === 8 ? 'oct' : 'box', targetFaces, 'target')];
    // Ruheposition
    this.dice[0].group.position.set(-0.9, 0.5, 0.4);
    this.dice[1].group.position.set(0.9, this.dice[1].kind === 'oct' ? OCT_R * S3 : 0.5, 0.2);
    this.dice[1].group.quaternion.copy(this._restQuat(this.dice[1]));
    this.dice[1].group.rotateY(0.5);
    this.dice[0].group.rotateY(-0.35);
    this.render();
  }

  // Oben liegende Seite nach der Landung leicht aufleuchten lassen
  _highlight(slots) {
    this.dice.forEach((die, i) => {
      die.slotMats.forEach((m, k) => {
        const on = slots && k === slots[i];
        m.emissive.setHex(on ? (die.role === 'amount' ? 0x3a2a10 : 0x5a3300) : 0x000000);
      });
    });
    this.render();
  }

  _restQuat(die) {
    // Lage, in der Slot 0 nach oben zeigt
    const n = die.slots[0].clone();
    return new THREE.Quaternion().setFromUnitVectors(n, V(0, 1, 0));
  }

  _makeDie(kind, faces, role) {
    const group = new THREE.Group();
    let mesh, body, slots, slotMats;
    if (kind === 'box') {
      slots = BOX_SLOTS;
      slotMats = [];
      const mats = BOX_GROUP_NORMALS.map((gn) => {
        const slot = slots.findIndex((sn) => sn.equals(gn));
        const v = faces[slot];
        const m = this.mats.std(role === 'amount' ? pipTexture(v) : labelTexture(v, false));
        slotMats[slot] = m;
        return m;
      });
      mesh = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 4, 0.12), mats);
      body = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5)), material: this.dieMaterial });
    } else {
      slots = OCT_SLOTS;
      const mats = faces.map((v) => this.mats.std(labelTexture(v, true)));
      slotMats = mats;
      mesh = new THREE.Mesh(octGeometry(), mats);
      body = new CANNON.Body({ mass: 1, shape: octShape(), material: this.dieMaterial });
    }
    mesh.castShadow = true;
    group.add(mesh);
    this.scene.add(group);
    body.linearDamping = 0.08;
    body.angularDamping = 0.12;
    body.allowSleep = true;
    body.sleepSpeedLimit = 0.12;
    body.sleepTimeLimit = 0.25;
    this.world.addBody(body);
    return { kind, group, mesh, body, slots, faces, slotMats, role };
  }

  /* Wurf simulieren (ohne Rendern) und aufzeichnen */
  _simulate() {
    const [a, b] = this.dice;
    const bodies = [a.body, b.body];
    const z0 = A.depth / 2 - 0.9;
    const side = rnd() < 0.5 ? -1 : 1;
    const baseX = side * rr(1.3, 2.0);
    bodies.forEach((bd, i) => {
      bd.wakeUp();
      bd.velocity.setZero();
      bd.angularVelocity.setZero();
      bd.position.set(baseX + (i ? 0.8 : -0.8), rr(1.6, 2.4), z0 - rr(0, 0.4));
      bd.quaternion.copy(randomQuat());
      bd.velocity.set(-side * rr(4, 8), rr(0, 2.5), -rr(3.5, 7.5));
      bd.angularVelocity.set(rr(-22, 22), rr(-22, 22), rr(-22, 22));
    });

    const frames = [];
    const hits = [];
    const lastHit = [0, 0];
    let frame = 0;
    const onCollide = (i) => (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > 1.2 && frame - lastHit[i] > 3) {
        lastHit[i] = frame;
        const other = e.body === bodies[1 - i];
        hits.push({ f: frame, v: v / 14, wall: !other && e.body.mass === 0 && Math.abs(e.contact.ni.y) < 0.5 });
      }
    };
    const h0 = onCollide(0), h1 = onCollide(1);
    bodies[0].addEventListener('collide', h0);
    bodies[1].addEventListener('collide', h1);

    const maxF = Math.round(A.maxSimSeconds / STEP);
    let rest = 0;
    for (frame = 0; frame < maxF; frame++) {
      this.world.step(STEP);
      const f = new Float32Array(14);
      bodies.forEach((bd, i) => {
        const o = i * 7;
        f[o] = bd.position.x; f[o + 1] = bd.position.y; f[o + 2] = bd.position.z;
        f[o + 3] = bd.quaternion.x; f[o + 4] = bd.quaternion.y; f[o + 5] = bd.quaternion.z; f[o + 6] = bd.quaternion.w;
      });
      frames.push(f);
      const still = bodies.every((bd) => bd.sleepState === CANNON.Body.SLEEPING ||
        (bd.velocity.lengthSquared() < 0.004 && bd.angularVelocity.lengthSquared() < 0.004));
      rest = still ? rest + 1 : 0;
      if (rest > 12 && frame > 40) break;
    }
    bodies[0].removeEventListener('collide', h0);
    bodies[1].removeEventListener('collide', h1);

    // welche lokale Fläche zeigt am Ende nach oben?
    const up = V(0, 1, 0);
    const landed = this.dice.map((die, i) => {
      const q = bodies[i].quaternion;
      const qi = new THREE.Quaternion(q.x, q.y, q.z, q.w).invert();
      const localUp = up.clone().applyQuaternion(qi);
      let best = 0, bestDot = -2;
      die.slots.forEach((n, k) => { const d = n.dot(localUp); if (d > bestDot) { bestDot = d; best = k; } });
      return { slot: best, dot: bestDot };
    });
    return { frames, hits, landed };
  }

  /* Symmetrie-Drehung finden: Slot "want" soll dort liegen, wo Slot "got" gelandet ist */
  _alignment(die, want, got) {
    const nw = die.slots[want], ng = die.slots[got];
    const ok = SYM.filter((q) => nw.clone().applyQuaternion(q).distanceTo(ng) < 1e-4);
    return ok[Math.floor(rnd() * ok.length)] || new THREE.Quaternion();
  }

  /**
   * Würfeln. wantSlots = [Slot Mengen-Würfel, Slot Ziel-Würfel] (in app.js zufällig gezogen)
   * Liefert ein Promise, das nach der Landung auflöst.
   */
  roll(wantSlots, opts = {}) {
    if (this.playing) return Promise.reject(new Error('busy'));
    this._ensureAudio();

    let sim = null;
    for (let tries = 0; tries < 8; tries++) {
      sim = this._simulate();
      // schräg an der Bande hängende Würfel → neu simulieren
      if (sim.landed.every((l) => l.dot > 0.97)) break;
    }
    this._highlight(null);
    this.dice.forEach((die, i) => {
      die.mesh.quaternion.copy(this._alignment(die, wantSlots[i], sim.landed[i].slot));
    });

    const speed = opts.fast ? 2.4 : A.playbackSpeed;
    return new Promise((resolve) => {
      this.playing = true;
      const frames = sim.frames;
      const total = frames.length - 1;
      let hitIdx = 0;
      let t0 = null;
      const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
      this._skip = false;
      const tick = (now) => {
        if (t0 === null) t0 = now;
        let fpos = Math.max(0, Math.min(total, ((now - t0) / 1000) * 60 * speed));
        if (this._skip) { fpos = total; hitIdx = sim.hits.length; }
        const i0 = Math.floor(fpos), i1 = Math.min(total, i0 + 1), k = fpos - i0;
        const f0 = frames[i0], f1 = frames[i1];
        this.dice.forEach((die, d) => {
          const o = d * 7;
          die.group.position.set(
            f0[o] + (f1[o] - f0[o]) * k,
            f0[o + 1] + (f1[o + 1] - f0[o + 1]) * k,
            f0[o + 2] + (f1[o + 2] - f0[o + 2]) * k
          );
          qa.set(f0[o + 3], f0[o + 4], f0[o + 5], f0[o + 6]);
          qb.set(f1[o + 3], f1[o + 4], f1[o + 5], f1[o + 6]);
          die.group.quaternion.slerpQuaternions(qa, qb, k);
        });
        while (hitIdx < sim.hits.length && sim.hits[hitIdx].f <= fpos) {
          const h = sim.hits[hitIdx++];
          this._click(h.v, h.wall);
          if (h.v > 0.5 && navigator.vibrate && opts.haptics !== false) navigator.vibrate(8);
        }
        this.render();
        if (fpos < total) requestAnimationFrame(tick);
        else { this.playing = false; this._highlight(wantSlots); resolve(); }
      };
      requestAnimationFrame(tick);
    });
  }

  skip() { if (this.playing) this._skip = true; }

  dispose() { this.renderer.dispose(); }
}

/* ── Öffentliche API ── */
function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

window.SW_Dice3D = {
  supported: webglOk(),
  create(container) { return new Arena(container); },
  // für Tests: Symmetriegruppe prüfen
  _sym: SYM, _box: BOX_SLOTS, _oct: OCT_SLOTS
};
window.dispatchEvent(new Event('sw-dice3d-ready'));
