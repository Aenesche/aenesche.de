import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEFAULT_STAGE, TYPES, LIGHT_KINDS, SWATCHES, VIEWS } from './data.js';
import * as media from './media.js';

const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg;
const r3 = v => Math.round(v * 1000) / 1000;
const fmt = v => String(Math.round(v * 100) / 100).replace('.', ',');
const SAVE_KEY = 'buehnenbild:v1';
const LIGHT_CD = 2500;   // Candela bei Dimmer 100 %

// ================= Zustand =================
let seq = 0;
const uid = () => 'o' + Date.now().toString(36) + (seq++).toString(36);
function normalize(o) {
  const d = TYPES[o.type].defaults;
  return { ...clone(d), ...o, pos: { x: 0, y: 0, z: 0, ...d.pos, ...o.pos }, rot: { x: 0, y: 0, z: 0, ...d.rot, ...o.rot } };
}
const make = (type, extra = {}) => normalize({ id: uid(), type, ...extra });
const fresh = () => ({ stage: clone(DEFAULT_STAGE), objects: [], groups: [] });
function migrate(s) {
  const d = clone(DEFAULT_STAGE);
  s.stage = { ...d, ...s.stage, soffits: { ...d.soffits, ...(s.stage || {}).soffits }, env: { ...d.env, ...(s.stage || {}).env } };
  s.objects = (s.objects || []).filter(o => TYPES[o.type]).map(normalize);
  s.groups = (s.groups || []).map(g => ({ name: 'Gruppe', effect: 'an', bpm: 120, members: [], ...g }));
  return s;
}
function demo() {
  const s = fresh(), o = s.objects;
  o.push(make('podest', { w: 3, d: 2, h: 0.4, pos: { x: 0, y: 0, z: -1.6 } }));
  o.push(make('podest', { w: 2, d: 1, h: 0.2, pos: { x: -3, y: 0, z: -2 } }));
  o.push(make('podest', { w: 2, d: 1, h: 0.2, pos: { x: 3, y: 0, z: -2 } }));
  o.push(make('screen', { w: 5.6, h: 3.15, pos: { x: 0, y: 2.4, z: -3.1 } }));
  o.push(make('neon', { length: 2.6, color: '#ff2d55', pos: { x: -4.2, y: 1.6, z: -2.6 }, rot: { x: 0, y: 0, z: 90 } }));
  o.push(make('neon', { length: 2.6, color: '#00e5ff', pos: { x: 4.2, y: 1.6, z: -2.6 }, rot: { x: 0, y: 0, z: 90 } }));
  o.push(make('truss', { length: 9, pos: { x: 0, y: 6, z: 1.6 } }));
  for (const x of [-3, -1, 1, 3]) o.push(make('light', { kind: 'spot', pos: { x, y: 5.7, z: 1.6 }, rot: { x: 28, y: 0, z: x * -4 } }));
  o.push(make('truss', { length: 9, pos: { x: 0, y: 5, z: -2.4 } }));
  for (const x of [-3.6, -1.2, 1.2, 3.6]) o.push(make('light', { kind: 'beam', color: '#bf5af2', intensity: 85, pos: { x, y: 4.7, z: -2.4 }, rot: { x: -32, y: 0, z: x * 5 } }));
  o.push(make('box', { name: 'Amp', pos: { x: -2.2, y: 0, z: -0.6 } }));
  o.push(make('person', { pos: { x: 0, y: 0, z: 0.6 } }));
  o.push(make('person', { h: 1.7, pos: { x: 0, y: 0.4, z: -1.6 } }));
  return s;
}
let state;
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); state = s && s.stage ? migrate(s) : demo(); } catch { state = demo(); }
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} };

// ================= Renderer & Szene =================
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#050506');
scene.fog = new THREE.FogExp2('#050506', 0.012);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
camera.position.set(...VIEWS.totale.pos);

const composer = new EffectComposer(renderer);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 1000);   // ohne Perspektive
let cam = camera;   // aktive Kamera
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
// Fängt kaputte Pixel (NaN/Inf, z. B. Lampe sehr nah an einer Fläche) ab,
// sonst verschmiert der Glow sie zu flackernden schwarzen Quadraten.
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 rgb = c.rgb;
      rgb = mix(rgb, vec3(0.0), vec3(isnan(rgb)));
      rgb = mix(rgb, vec3(40.0), vec3(isinf(rgb)));
      float a = isnan(c.a) || isinf(c.a) ? 1.0 : clamp(c.a, 0.0, 1.0);
      gl_FragColor = vec4(clamp(rgb, 0.0, 40.0), a);
    }`
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.9, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight('#c9d4ff', '#1a1612', 1);
const work = new THREE.DirectionalLight('#fff4e6', 1);
work.position.set(2, 9, 14);
scene.add(hemi, work);

const stageRoot = new THREE.Group();   // Ursprung = Bühnenmitte auf Bühnenboden
const stageMesh = new THREE.Group();
const objRoot = new THREE.Group();
stageRoot.add(stageMesh, objRoot);
scene.add(stageRoot);

const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = false;   // Kamera stoppt sofort beim Loslassen
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.minDistance = 1; orbit.maxDistance = 150;
orbit.target.set(...VIEWS.totale.target);

const tc = new TransformControls(camera, canvas);
tc.setSize(matchMedia('(pointer: coarse)').matches ? 1.3 : 0.9);
scene.add(tc.getHelper());

const selBoxes = [];   // ein Rahmen pro ausgewähltem Objekt
const selGroup = new THREE.Group();
scene.add(selGroup);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (typeof fitOrtho === 'function' && cam === ortho) fitOrtho(false);
}
addEventListener('resize', resize);
resize();

// ================= Materialien & Helfer =================
const std = (c, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
function dispose(obj) {
  obj.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    if (m.material) [].concat(m.material).forEach(x => x.dispose());
    if (m.isLight && m.shadow && m.shadow.map) m.shadow.map.dispose();
  });
}
function shade(g) {
  g.traverse(m => { if (m.isMesh && !m.userData.noShadow) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
// Vorhang mit Falten
function curtainGeo(w, h) {
  const geo = new THREE.PlaneGeometry(w, h, Math.max(2, Math.ceil(w * 9)), 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * Math.PI * 2 / 0.32) * 0.045);
  geo.computeVertexNormals();
  return geo;
}
// Stoff lässt Licht durch: Licht von hinten erhellt auch die Vorderseite (inkl. Schatten darauf)
const LAMBERT_TRANSLUCENT = THREE.ShaderChunk.lights_lambert_pars_fragment
  .replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dNL = dot( geometryNormal, directLight.direction ); float dotNL = dNL > 0.0 ? dNL : -dNL * 0.15;');
function translucent(mat) {
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', LAMBERT_TRANSLUCENT); };
  mat.customProgramCacheKey = () => 'translucent';
  return mat;
}
function cylBetween(a, b, r, seg = 6) {
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}
function capsuleX(len, r) {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 12);
  g.rotateZ(Math.PI / 2);
  return g;
}

// ================= Perspektive an/aus =================
const tanHalf = () => Math.tan(rad(camera.fov / 2));
// Ortho-Ausschnitt so groß wie die Perspektive in Zielentfernung; reset = Zoom zurücksetzen
function fitOrtho(reset) {
  const h = 2 * cam.position.distanceTo(orbit.target) * tanHalf();
  const a = innerWidth / innerHeight;
  if (!reset) { const keepH = (ortho.top - ortho.bottom); ortho.top = keepH / 2; ortho.bottom = -keepH / 2; ortho.left = -keepH / 2 * a; ortho.right = keepH / 2 * a; }
  else { ortho.top = h / 2; ortho.bottom = -h / 2; ortho.left = -h / 2 * a; ortho.right = h / 2 * a; ortho.zoom = 1; }
  ortho.updateProjectionMatrix();
}
function setOrtho(on) {
  const want = on ? ortho : camera;
  if (cam !== want) {
    if (on) {
      ortho.position.copy(camera.position); ortho.quaternion.copy(camera.quaternion);
      cam = ortho; fitOrtho(true);
    } else {
      // Perspektive mit gleichem Bildausschnitt wiederherstellen
      const h = (ortho.top - ortho.bottom) / ortho.zoom;
      const dir = ortho.position.clone().sub(orbit.target).normalize();
      camera.position.copy(orbit.target).addScaledVector(dir, h / 2 / tanHalf());
      camera.quaternion.copy(ortho.quaternion);
      cam = camera;
    }
    orbit.object = cam; tc.camera = cam; renderPass.camera = cam;
    orbit.update();
  }
  const b = document.getElementById('vOrtho');
  if (b) b.classList.toggle('on', on);
}

// ================= Bühne =================
function buildStage() {
  dispose(stageMesh);
  stageMesh.clear();
  const S = state.stage, so = S.soffits, W = S.width, D = S.depth, H = S.height;
  stageRoot.position.y = H;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), std('#08080a', 1));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -H; floor.userData.noPick = true;
  stageMesh.add(floor);

  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), std(S.color, 1));
  body.position.y = -H / 2;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(S.color, 1 - S.gloss * 0.75));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.002; top.userData.noShadow = false;
  stageMesh.add(body, top);

  // Bühnenkante + Mittelmarke
  const edgeMat = new THREE.LineBasicMaterial({ color: '#3a3a3e' });
  const e = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-W / 2, 0.004, D / 2), new THREE.Vector3(W / 2, 0.004, D / 2)]);
  stageMesh.add(new THREE.Line(e, edgeMat));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.3), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
  mark.rotation.x = -Math.PI / 2; mark.position.set(0, 0.005, D / 2 - 0.15); mark.userData.noShadow = true;
  stageMesh.add(mark);

  if (S.env.grid) {
    const pts = [];
    for (let x = Math.ceil(-W / 2); x <= W / 2; x++) pts.push(new THREE.Vector3(x, 0.003, -D / 2), new THREE.Vector3(x, 0.003, D / 2));
    for (let z = Math.ceil(-D / 2); z <= D / 2; z++) pts.push(new THREE.Vector3(-W / 2, 0.003, z), new THREE.Vector3(W / 2, 0.003, z));
    const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07 }));
    stageMesh.add(grid);
    // Umriss des Bühnenraums bis zur Decke
    const room = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, S.roomHeight, D)),
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.06 }));
    room.position.y = S.roomHeight / 2;
    stageMesh.add(room);
  }

  // Soffitten, Gassen, Rückprospekt
  const vel = () => new THREE.MeshStandardMaterial({ color: so.color, roughness: 1, side: THREE.DoubleSide });
  const n = Math.max(0, Math.round(so.count));
  const zs = [];
  for (let i = 0; i < n; i++) zs.push(n === 1 ? D / 2 - 0.3 : D / 2 - 0.3 - i * (D - 0.9) / (n - 1));
  const topY = so.bottom + so.drop, RH = S.roomHeight;
  for (const z of zs) {
    const sf = new THREE.Mesh(curtainGeo(W + 1, so.drop), vel());
    sf.position.set(0, so.bottom + so.drop / 2, z);
    stageMesh.add(sf);
    if (so.legs) for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(curtainGeo(so.legWidth, RH), vel());
      leg.position.set(side * (W / 2 - so.legWidth / 2 + 0.2), RH / 2, z - 0.08);
      stageMesh.add(leg);
    }
  }
  if (so.backdrop) {
    const bd = new THREE.Mesh(curtainGeo(W + 1, RH), vel());
    bd.position.set(0, RH / 2, -D / 2 + 0.06);
    stageMesh.add(bd);
  }
  stageMesh.traverse(m => { if (m.isMesh) { m.userData.noPick = true; if (!m.userData.noShadow) m.receiveShadow = m.castShadow = true; } });
  floor.castShadow = false;
  applyEnv();
}

function applyEnv() {
  const E = state.stage.env;
  hemi.intensity = E.work / 100 * 1.6;
  work.intensity = E.work / 100 * 2.2;
  renderer.toneMappingExposure = E.exposure;
  setOrtho(!!E.ortho);
  bloom.strength = E.bloom;
  scene.fog.density = 0.006 + E.haze / 100 * 0.012;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  updateShadowMap();
}

function updateShadowMap() {
  const want = !!(state.stage.env.shadows || state.objects.some(o => o.type === 'light' && o.shadow && !o.hidden));
  if (renderer.shadowMap.enabled === want) return;
  renderer.shadowMap.enabled = want;
  scene.traverse(m => { if (m.material) [].concat(m.material).forEach(x => x.needsUpdate = true); });
}

// ================= Objekte =================
const beamMat = (color, strength) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 color; uniform float strength; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float along = pow(vUv.y, 2.2); float edge = pow(abs(dot(vN, vV)), 1.6); gl_FragColor = vec4(color * strength * along * edge, 1.0); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});

const builders = {
  podest(o) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(o.w, 0.03, o.d), std(o.color, 0.6));
    top.position.y = o.h - 0.015;
    g.add(top);
    if (o.skirt) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(o.w - 0.006, Math.max(0.01, o.h - 0.03), o.d - 0.006), std(o.color, 1));
      sk.position.y = (o.h - 0.03) / 2;
      g.add(sk);
    } else {
      const lm = std('#2a2a2c', 0.5, 0.6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, o.h - 0.03, 8), lm);
        leg.position.set(sx * (o.w / 2 - 0.06), (o.h - 0.03) / 2, sz * (o.d / 2 - 0.06));
        g.add(leg);
      }
    }
    return g;
  },

  box(o) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), std(o.color, 0.75));
    m.position.y = o.h / 2;
    g.add(m);
    return g;
  },

  person(o) {
    const g = new THREE.Group(), m = std(o.color, 0.8);
    const add = (geo, x, y, z = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); };
    for (const s of [-1, 1]) {
      add(new THREE.CapsuleGeometry(0.07, 0.72, 4, 10), s * 0.1, 0.44);
      add(new THREE.CapsuleGeometry(0.05, 0.52, 4, 10), s * 0.25, 1.12);
    }
    add(new THREE.CapsuleGeometry(0.16, 0.38, 4, 14), 0, 1.15);
    add(new THREE.SphereGeometry(0.11, 18, 14), 0, 1.66);
    const s = o.h / 1.8;
    const wrap = new THREE.Group(); g.scale.setScalar(s); wrap.add(g);
    return wrap;
  },

  truss(o) {
    const s = o.size / 2, L = o.length, geos = [];
    const C = [[s, s], [s, -s], [-s, -s], [-s, s]];
    for (const [y, z] of C) { const c = new THREE.CylinderGeometry(0.024, 0.024, L, 8, 1, true); c.rotateZ(Math.PI / 2); c.translate(0, y, z); geos.push(c); }
    const n = Math.max(1, Math.round(L / o.size)), step = L / n;
    for (let i = 0; i < n; i++) {
      const x0 = -L / 2 + i * step, x1 = x0 + step;
      for (let f = 0; f < 4; f++) {
        const a = C[f], b = C[(f + 1) % 4];
        const [p, q] = i % 2 ? [a, b] : [b, a];
        geos.push(cylBetween(new THREE.Vector3(x0, p[0], p[1]), new THREE.Vector3(x1, q[0], q[1]), 0.01));
      }
    }
    const g = new THREE.Group();
    g.add(new THREE.Mesh(mergeGeometries(geos), std(o.color, 0.45, 0.6)));
    geos.forEach(x => x.dispose());
    return g;
  },

  neon(o) {
    const g = new THREE.Group(), col = new THREE.Color(o.color), r = o.thick / 2;
    const mat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.25 + o.glow / 100 * 4.5) });
    let geo;
    if (o.shape === 'ring') geo = new THREE.TorusGeometry(o.length / 2, r, 12, 120);
    else if (o.shape === 'bogen') geo = new THREE.TorusGeometry(o.length / 2, r, 12, 80, Math.PI);
    else if (o.shape === 'rechteck') {
      const w = o.length, h = o.h, parts = [];
      for (const s of [-1, 1]) {
        const a = capsuleX(w, r); a.translate(0, s * h / 2, 0); parts.push(a);
        const b = capsuleX(h, r); b.rotateZ(Math.PI / 2); b.translate(s * w / 2, 0, 0); parts.push(b);
      }
      geo = mergeGeometries(parts); parts.forEach(p => p.dispose());
    } else geo = capsuleX(o.length, r);
    const tube = new THREE.Mesh(geo, mat);
    tube.userData.noShadow = true;
    g.add(tube);
    let pl = null;
    if (o.castLight && o.glow > 0) {
      pl = new THREE.PointLight(col, o.glow / 100 * 30 * Math.max(1, o.length), 7, 2);
      g.add(pl);
    }
    const on = mat.color.clone(), off = col.clone().multiplyScalar(0.1), plBase = pl ? pl.intensity : 0;
    g.userData.fx = f => { mat.color.copy(off).lerp(on, f); if (pl) pl.intensity = plBase * f; };
    return g;
  },

  screen(o) {
    const g = new THREE.Group();
    const depth = { led: 0.12, tv: 0.06, leinwand: 0.02 }[o.kind] || 0.1;
    const fr = { led: 0.01, tv: 0.03, leinwand: 0.07 }[o.kind] || 0.02;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(o.w + fr * 2, o.h + fr * 2, depth), std('#0d0d0e', 0.6, 0.2));
    frame.position.z = -depth / 2;
    const faceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color).multiplyScalar(o.brightness / 100) });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), faceMat);
    face.position.z = 0.002; face.userData.noShadow = true;
    g.add(frame, face);
    if (o.media) {
      media.loadMedia(o.media, o.mediaType).then(({ tex }) => {
        if (faceMat.userData.dead) return;
        faceMat.map = tex;
        faceMat.color.setScalar(o.brightness / 100 * (o.kind === 'leinwand' ? 0.85 : 1));
        faceMat.needsUpdate = true;
      }).catch(err => toast('Medium: ' + err.message));
    }
    return g;
  },

  vorhang(o) {
    const g = new THREE.Group(), op = o.opacity / 100;
    if (o.kind === 'faden') {
      const pts = [], n = Math.max(2, Math.round(o.w / 0.025));
      for (let i = 0; i <= n; i++) { const x = -o.w / 2 + i * o.w / n, sway = Math.sin(i * 1.7) * 0.01; pts.push(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x + sway, o.h, sway)); }
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: o.color, transparent: true, opacity: Math.min(1, op * 1.5), depthWrite: false }));
      lines.userData.noPick = true;
      const pick = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.y = o.h / 2; pick.userData.noShadow = true;
      g.add(lines, pick);
      return g;
    }
    const geo = o.kind === 'gaze' ? new THREE.PlaneGeometry(o.w, o.h) : curtainGeo(o.w, o.h);
    geo.translate(0, o.h / 2, 0);
    const mat = translucent(new THREE.MeshLambertMaterial({ color: o.color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    const m = new THREE.Mesh(geo, mat);
    m.userData.noShadow = true;     // wirft keinen Schatten,
    m.receiveShadow = true;         // fängt aber Schatten auf (Schattenspiel)
    g.add(m);
    if (o.media) {
      media.loadMedia(o.media, o.mediaType).then(({ tex }) => {
        if (mat.userData.dead) return;
        mat.emissiveMap = tex; mat.emissive.setScalar(o.brightness / 100); mat.needsUpdate = true;
      }).catch(err => toast('Medium: ' + err.message));
    }
    return g;
  },

  light(o) {
    const g = new THREE.Group(), col = new THREE.Color(o.color), dim = o.intensity / 100;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.36, 18), std('#111112', 0.5, 0.4));
    body.position.y = 0.04;
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), std('#111112', 0.5, 0.4));
    hook.position.y = 0.28;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.15 + dim * 3) }));
    lens.rotation.x = Math.PI / 2; lens.position.y = -0.142; lens.userData.noShadow = true;
    g.add(body, hook, lens);

    const spot = new THREE.SpotLight(col, dim * LIGHT_CD, 0, rad(Math.min(89, o.angle) / 2), o.penumbra, 2);
    spot.position.y = -0.16;
    const tgt = new THREE.Object3D(); tgt.position.y = -10;
    g.add(spot, tgt); spot.target = tgt;
    if (state.stage.env.shadows || o.shadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.setScalar(o.shadow ? 1024 : 512);
      spot.shadow.bias = -0.0004;
      spot.shadow.camera.near = 0.3; spot.shadow.camera.far = 40;
    }
    const haze = state.stage.env.haze / 100;
    if (o.beam && haze > 0 && dim > 0) {
      const L = Math.max(16, state.stage.roomHeight * 2.5), R = Math.tan(rad(Math.min(89, o.angle) / 2)) * L;
      const geo = new THREE.ConeGeometry(R, L, 40, 1, true);
      geo.translate(0, -L / 2, 0);
      const k = THREE.MathUtils.clamp(20 / o.angle, 0.35, 3);
      const cone = new THREE.Mesh(geo, beamMat(col, haze * dim * 0.28 * k));
      cone.position.y = -0.15; cone.renderOrder = 5;
      cone.userData.noPick = cone.userData.noShadow = true;
      g.add(cone);
    }
    const spotBase = spot.intensity, lensBase = lens.material.color.clone();
    const coneU = g.children.find(c => c.material && c.material.uniforms)?.material.uniforms.strength;
    const coneBase = coneU ? coneU.value : 0;
    g.userData.fx = f => { spot.intensity = spotBase * f; lens.material.color.copy(lensBase).multiplyScalar(Math.max(f, 0.05)); if (coneU) coneU.value = coneBase * f; };
    return g;
  }
};

const objMap = new Map();
let sel = [], selId = null;   // selId nur bei genau einem Objekt

function buildObject(o) {
  const old = objMap.get(o.id);
  if (old) {
    old.traverse(m => { if (m.material) [].concat(m.material).forEach(x => x.userData.dead = true); });
    if (tc.object === old) tc.detach();
    objRoot.remove(old); dispose(old);
  }
  const g = shade(builders[o.type](o));
  g.rotation.order = 'YXZ';
  g.position.set(o.pos.x, o.pos.y, o.pos.z);
  g.rotation.set(rad(o.rot.x), rad(o.rot.y), rad(o.rot.z));
  g.userData.id = o.id;
  g.visible = !o.hidden;
  objRoot.add(g);
  objMap.set(o.id, g);
  if (sel.includes(o.id)) attachGizmo();
  return g;
}
function buildAll() {
  for (const g of objMap.values()) { if (tc.object === g) tc.detach(); objRoot.remove(g); dispose(g); }
  objMap.clear();
  state.objects.forEach(buildObject);
  if (sel.some(id => !objMap.has(id))) select(null); else attachGizmo();
}
const byId = id => state.objects.find(o => o.id === id);

// Bounding box ohne Lichtkegel
function bbox(g) {
  g.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  g.traverse(m => {
    if (!m.isMesh || m.userData.noPick) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    box.union(tmp);
  });
  return box;
}

// ================= Verlauf =================
const undoStack = [], redoStack = [];
let snap = JSON.stringify(state);
function commit() {
  const s = JSON.stringify(state);
  if (s === snap) return;
  undoStack.push(snap); if (undoStack.length > 100) undoStack.shift();
  redoStack.length = 0; snap = s; save(); refreshChrome();
}
function restore(s) {
  state = migrate(JSON.parse(s)); snap = s; save();
  buildStage(); buildAll(); renderPanel(); refreshChrome();
}
function undo() { if (!undoStack.length) return; redoStack.push(snap); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(snap); restore(redoStack.pop()); }

// ================= Auswahl & Transform =================
let mode = 'translate', snapOn = true, multiMode = false;
const pivot = new THREE.Object3D();   // Griff für Mehrfachauswahl
objRoot.add(pivot);
let multi0 = null;
// id = null: Auswahl leeren (außer add). add = Shift/Mehrfach: umschalten
function select(id, add = false) {
  if (!id) { if (!add) sel = []; }
  else if (add) sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id];
  else sel = [id];
  sel = sel.filter(x => objMap.has(x));
  selId = sel.length === 1 ? sel[0] : null;
  attachGizmo();
  if (sel.length && tab === 'stage') tab = 'obj';
  renderPanel(); refreshChrome();
}
function attachGizmo() {
  tc.detach();
  if (sel.some(id => !objMap.has(id))) return;   // noch im Aufbau
  if (sel.length === 1) tc.attach(objMap.get(sel[0]));
  else if (sel.length > 1) {
    pivot.position.copy(objMap.get(sel.at(-1)).position);
    pivot.rotation.set(0, 0, 0);
    tc.attach(pivot);
  }
}
function applyTcSettings() {
  tc.setMode(mode);
  tc.setSpace(mode === 'rotate' && sel.length < 2 ? 'local' : 'world');
  tc.setTranslationSnap(snapOn ? 0.1 : null);
  tc.setRotationSnap(snapOn ? rad(15) : null);
  $('tMove').classList.toggle('on', mode === 'translate');
  $('tRot').classList.toggle('on', mode === 'rotate');
  $('tSnap').classList.toggle('on', snapOn);
  $('tMulti').classList.toggle('on', multiMode);
}
function syncFromGizmo() {
  for (const id of sel) {
    const o = byId(id), g = objMap.get(id);
    if (!o || !g) continue;
    o.pos = { x: r3(g.position.x), y: r3(g.position.y), z: r3(g.position.z) };
    o.rot = { x: Math.round(deg(g.rotation.x) * 10) / 10, y: Math.round(deg(g.rotation.y) * 10) / 10, z: Math.round(deg(g.rotation.z) * 10) / 10 };
  }
  updateXYZInputs();
}
tc.addEventListener('dragging-changed', e => {
  orbit.enabled = !e.value;
  if (e.value && sel.length > 1) {
    pivot.updateMatrix();
    const inv = pivot.matrix.clone().invert();
    multi0 = sel.map(id => { const g = objMap.get(id); g.updateMatrix(); return [g, inv.clone().multiply(g.matrix)]; });
  }
  if (!e.value) { syncFromGizmo(); multi0 = null; commit(); if (sel.length > 1) attachGizmo(); }
});
const _m = new THREE.Matrix4();
tc.addEventListener('objectChange', () => {
  if (multi0) {
    pivot.updateMatrix();
    for (const [g, rel] of multi0) { _m.multiplyMatrices(pivot.matrix, rel).decompose(g.position, g.quaternion, g.scale); g.scale.set(1, 1, 1); }
  }
  syncFromGizmo();
});

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, axis: tc.axis, b: e.button }; media.kickVideos(); });
canvas.addEventListener('pointerup', e => {
  if (!down || down.b !== 0 || down.axis || tc.dragging) { down = null; return; }
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
  down = null;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const shown = m => { for (; m && m !== objRoot; m = m.parent) if (!m.visible) return false; return true; };
  const hits = ray.intersectObjects(objRoot.children, true).filter(h => !h.object.userData.noPick && shown(h.object));
  let hit = hits[0] && hits[0].object;
  while (hit && !hit.userData.id) hit = hit.parent;
  select(hit ? hit.userData.id : null, e.shiftKey || multiMode);
});

// ================= Aktionen =================
function addObject(type) {
  const o = make(type);
  const t = orbit.target;
  const S = state.stage;
  if (['podest', 'box', 'person'].includes(type)) {
    o.pos.x = Math.round(THREE.MathUtils.clamp(t.x, -S.width / 2 + 1, S.width / 2 - 1) * 10) / 10;
    o.pos.z = Math.round(THREE.MathUtils.clamp(t.z, -S.depth / 2 + 1, S.depth / 2 - 1) * 10) / 10;
  }
  // nicht exakt übereinander stapeln
  while (state.objects.some(x => x.type === type && Math.abs(x.pos.x - o.pos.x) < 0.05 && Math.abs(x.pos.z - o.pos.z) < 0.05 && Math.abs(x.pos.y - o.pos.y) < 0.05)) o.pos.x = r3(o.pos.x + 0.5);
  state.objects.push(o);
  buildObject(o);
  tab = 'obj';
  select(o.id);
  commit();
}
function delSel() {
  if (!sel.length) return;
  tc.detach();
  for (const id of sel) { const g = objMap.get(id); objRoot.remove(g); dispose(g); objMap.delete(id); }
  state.objects = state.objects.filter(o => !sel.includes(o.id));
  state.groups.forEach(gr => gr.members = gr.members.filter(id => !sel.includes(id)));
  select(null); commit();
}
// id gegeben: nur dieses Objekt (Liste), sonst ganze Auswahl
function toggleHidden(id) {
  const ids = id ? [id] : sel;
  const objs = ids.map(byId).filter(Boolean); if (!objs.length) return;
  const hide = !objs.every(o => o.hidden);
  for (const o of objs) { if (hide) o.hidden = true; else delete o.hidden; objMap.get(o.id).visible = !hide; }
  renderPanel(); refreshChrome(); commit();
}
function showAll() {
  state.objects.forEach(o => { delete o.hidden; objMap.get(o.id).visible = true; });
  renderPanel(); refreshChrome(); commit();
}
function dupSel() {
  if (!sel.length) return;
  const single = sel.length === 1 && byId(sel[0]);
  const off = single && (single.type === 'podest' || single.type === 'box') ? single.w : 0.5;
  const ids = [];
  for (const id of sel) {
    const c = clone(byId(id)); c.id = uid();
    c.pos.x = r3(c.pos.x + off);
    state.objects.push(c); buildObject(c); ids.push(c.id);
  }
  sel = ids; select(ids[0]); ids.slice(1).forEach(id => select(id, true));
  commit();
}
function dropOne(o) {
  const g = objMap.get(o.id);
  const b = bbox(g), H = state.stage.height;
  let surface = 0;
  for (const x of state.objects) {
    if (sel.includes(x.id) || !['podest', 'box'].includes(x.type)) continue;
    const xb = bbox(objMap.get(x.id));
    if (xb.max.x <= b.min.x + 0.01 || xb.min.x >= b.max.x - 0.01 || xb.max.z <= b.min.z + 0.01 || xb.min.z >= b.max.z - 0.01) continue;
    const top = xb.max.y - H;
    if (top <= b.min.y - H + 0.3) surface = Math.max(surface, top);
  }
  o.pos.y = r3(o.pos.y + surface - (b.min.y - H));
  buildObject(o);
}
function dropSel() {
  if (!sel.length) return;
  sel.map(byId).forEach(dropOne);
  attachGizmo(); renderPanel(); commit();
}

// Kamera-Ansichten
let tween = null;
function goView(key) {
  const v = VIEWS[key], s = Math.max(state.stage.width / 10, state.stage.depth / 7, state.stage.roomHeight / 8, 0.6);
  const H = state.stage.height;
  const to = new THREE.Vector3(v.pos[0] * s, v.pos[1] * (key === 'publikum' ? 1 : s) + (key === 'publikum' ? 0 : H), v.pos[2] * s);
  if (key === 'publikum') to.set(0, H + 0.6, state.stage.depth / 2 + 9 * s);
  tween = { t: 0, fp: cam.position.clone(), ft: orbit.target.clone(), tp: to, tt: new THREE.Vector3(v.target[0], v.target[1] * s + H, v.target[2]) };
  document.querySelectorAll('#views button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === key));
}

function screenshot() {
  const vis = [tc.getHelper().visible, selGroup.visible];
  tc.getHelper().visible = false; selGroup.visible = false;
  composer.render();
  canvas.toBlob(b => download(b, 'buehnenbild.png'));
  [tc.getHelper().visible, selGroup.visible] = vis;
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function exportProject() {
  toast('Speichere …');
  const srcs = [...new Set(state.objects.filter(o => o.media).map(o => o.media))];
  const data = { app: 'buehnenbild', version: 1, state, media: await media.exportMedia(srcs) };
  download(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'buehnenbild.json');
  toast('Projekt gespeichert');
}
async function importProject(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data.state || !data.state.stage) throw new Error('keine Bühnenbild-Datei');
    await media.importMedia(data.media);
    state = migrate(data.state);
    sel = []; selId = null; tc.detach();
    buildStage(); buildAll(); renderPanel(); commit();
    toast('Projekt geladen');
  } catch (e) { toast('Fehler: ' + e.message); }
}

let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400);
}

// ================= Panel =================
let tab = 'stage';
let xyzInputs = null;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); kids.forEach(k => k != null && e.append(k)); return e; };

function numInput(get, set, def, live) {
  const box = el('div', { className: 'num' });
  const inp = el('input', { type: 'text', inputMode: 'decimal', value: fmt(get()) });
  inp.addEventListener('change', () => {
    let v = parseFloat(inp.value.replace(',', '.'));
    if (isNaN(v)) v = get();
    if (def.min != null) v = Math.max(def.min, v);
    if (def.max != null) v = Math.min(def.max, v);
    set(v); inp.value = fmt(v); live(true);
  });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  box.append(inp);
  if (def.unit) box.append(el('span', { textContent: def.unit }));
  return { box, inp };
}

// Ein Feld für obj[def.k]. onChange(commitNow)
function field(def, obj, onChange) {
  const frag = document.createDocumentFragment();
  const lab = el('label', { textContent: def.label });
  if (def.t === 'num') {
    const { box, inp } = numInput(() => obj[def.k], v => obj[def.k] = v, def, onChange);
    frag.append(el('div', { className: 'row' }, lab, box));
    if (def.range) {
      const rg = el('input', { type: 'range', min: def.min, max: def.max, step: def.step, value: obj[def.k] });
      rg.addEventListener('input', () => { obj[def.k] = +rg.value; inp.value = fmt(+rg.value); onChange(false); });
      rg.addEventListener('change', () => onChange(true));
      inp.addEventListener('change', () => rg.value = obj[def.k]);
      frag.append(el('div', { className: 'row wide' }, rg));
    }
  } else if (def.t === 'bool') {
    const cb = el('input', { type: 'checkbox', checked: !!obj[def.k] });
    cb.addEventListener('change', () => { obj[def.k] = cb.checked; onChange(true); });
    frag.append(el('div', { className: 'row' }, lab, cb));
  } else if (def.t === 'color') {
    const ci = el('input', { type: 'color', value: obj[def.k] });
    ci.addEventListener('input', () => { obj[def.k] = ci.value; onChange(false); });
    ci.addEventListener('change', () => onChange(true));
    frag.append(el('div', { className: 'row' }, lab, ci));
    if (def.swatches) {
      const sw = el('div', { className: 'sw' });
      for (const c of SWATCHES) {
        const i = el('i'); i.style.background = c; i.title = c;
        i.onclick = () => { obj[def.k] = c; ci.value = c; onChange(true); };
        sw.append(i);
      }
      frag.append(el('div', { className: 'row wide' }, sw));
    }
  } else if (def.t === 'select') {
    const s = el('select');
    for (const [v, l] of def.options) s.append(el('option', { value: v, textContent: l, selected: obj[def.k] === v }));
    s.addEventListener('change', () => { obj[def.k] = s.value; onChange(true, true); });
    frag.append(el('div', { className: 'row' }, lab, s));
  } else if (def.t === 'text') {
    const t = el('input', { type: 'text', value: obj[def.k] || '' });
    t.addEventListener('change', () => { obj[def.k] = t.value; onChange(true); });
    frag.append(el('div', { className: 'row' }, lab, t));
  } else if (def.t === 'preset') {
    const chips = el('div', { className: 'chips' });
    for (const [l, vals] of def.options) {
      const on = Object.entries(vals).every(([k, v]) => Math.abs(obj[k] - v) < 1e-6);
      const b = el('button', { textContent: l, className: on ? 'on' : '' });
      b.onclick = () => { Object.assign(obj, vals); onChange(true, true); };
      chips.append(b);
    }
    frag.append(el('div', { className: 'row wide' }, lab, chips));
  } else if (def.t === 'hint') {
    frag.append(el('div', { className: 'hint', textContent: def.text }));
  } else if (def.t === 'media') {
    frag.append(mediaField(obj, onChange));
  }
  return frag;
}

function mediaField(o, onChange) {
  const wrap = el('div', { className: 'media sec' });
  wrap.append(el('label', { textContent: 'Bild / Video', style: 'color:var(--dim);font-size:13px' }));
  wrap.append(el('div', { className: 'cur', textContent: o.media ? (o.mediaName || o.media) : 'kein Medium - Farbe wird gezeigt' }));
  const btns = el('div', { className: 'btns' });
  const bFile = el('button', { textContent: 'Datei …' });
  bFile.onclick = () => {
    const fi = $('fileMedia');
    fi.onchange = async () => {
      const f = fi.files[0]; fi.value = ''; if (!f) return;
      try {
        const m = await media.storeFile(f);
        o.media = m.src; o.mediaType = m.type; o.mediaName = m.name;
        onChange(true, true);
      } catch (e) { toast('Datei: ' + e.message); }
    };
    fi.click();
  };
  const bUrl = el('button', { textContent: 'URL …' });
  bUrl.onclick = async () => {
    const u = prompt('Bild- oder Video-URL (muss CORS erlauben):', o.media && !o.media.startsWith('idb:') ? o.media : 'https://');
    if (!u || u === 'https://') return;
    o.media = u.trim(); o.mediaType = media.guessType(u); o.mediaName = u.split('/').pop();
    onChange(true, true);
  };
  btns.append(bFile, bUrl);
  if (o.media) {
    const bFit = el('button', { textContent: 'Format übernehmen', title: 'Höhe an Seitenverhältnis anpassen' });
    bFit.onclick = async () => { await fitAspect(o); onChange(true, true); };
    const bRm = el('button', { textContent: 'Entfernen', className: 'danger' });
    bRm.onclick = () => { o.media = ''; o.mediaName = ''; onChange(true, true); };
    btns.append(bFit, bRm);
  }
  wrap.append(btns);
  wrap.append(el('div', { className: 'hint', textContent: 'Dateien bleiben in diesem Browser gespeichert und werden beim "Speichern" in die Projektdatei gepackt.' }));
  return wrap;
}
async function fitAspect(o) {
  try { const { aspect } = await media.loadMedia(o.media, o.mediaType); if (aspect > 0) o.h = Math.round(o.w / aspect * 100) / 100; }
  catch (e) { toast('Medium: ' + e.message); }
}

function sec(title, ...kids) { return el('div', { className: 'sec' }, el('h3', { textContent: title }), ...kids); }

// ================= Gruppen & Effekte =================
let fxPlaying = true, fxT = 0;
const isFx = id => ['light', 'neon'].includes(byId(id)?.type);
const hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
// Helligkeit 0..1 für Mitglied i von n
function fxValue(gr, i, n, t) {
  const ph = t * gr.bpm / 60;
  switch (gr.effect) {
    case 'aus': return 0;
    case 'blinken': return ph % 1 < 0.5 ? 1 : 0;
    case 'pulsieren': return 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
    case 'flackern': { const r = hash(Math.floor(ph * 6 + i * 3.7), i); return r < 0.3 ? 0.08 : 0.7 + 0.3 * r; }
    case 'lauflicht': { const d = ((ph - i) % n + n) % n; return d < 1 ? 1 - d * 0.7 : 0; }
    case 'welle': return 0.5 + 0.5 * Math.sin((ph - i / n) * Math.PI * 2);
    case 'zufall': return Math.floor(hash(Math.floor(ph), 7) * n) === i ? 1 : 0;
    default: return 1;
  }
}
function applyFx(dt) {
  if (fxPlaying) fxT += dt;
  const memb = new Map();
  for (const gr of state.groups) {
    const ids = gr.members.filter(id => objMap.has(id));
    ids.forEach((id, i) => memb.set(id, [gr, i, ids.length]));
  }
  for (const [id, g] of objMap) {
    if (!g.userData.fx) continue;
    const m = memb.get(id);
    g.userData.fx(m ? fxValue(m[0], m[1], m[2], fxT) : 1);
  }
}
function takeIds(ids) { state.groups.forEach(gr => gr.members = gr.members.filter(id => !ids.includes(id))); }
function groupFromSel() {
  const ids = sel.filter(isFx);
  if (!ids.length) return toast('Nur Scheinwerfer und Neon lassen sich gruppieren');
  takeIds(ids);
  state.groups.push({ id: uid(), name: 'Gruppe ' + (state.groups.length + 1), effect: 'an', bpm: 120, members: ids });
  tab = 'groups'; renderPanel(); commit();
  toast('Gruppe erstellt - Reihenfolge = Auswahl-Reihenfolge');
}
function groupSelect(o) {
  const cur = state.groups.find(gr => gr.members.includes(o.id));
  const s = el('select');
  s.append(el('option', { value: '', textContent: '- keine -' }));
  for (const gr of state.groups) s.append(el('option', { value: gr.id, textContent: gr.name, selected: gr === cur }));
  s.onchange = () => { takeIds([o.id]); const gr = state.groups.find(x => x.id === s.value); if (gr) gr.members.push(o.id); commit(); };
  return el('div', { className: 'row' }, el('label', { textContent: 'Gruppe' }), s);
}
const EFFECTS = [['an', 'An'], ['aus', 'Aus'], ['blinken', 'Blinken'], ['pulsieren', 'Pulsieren'], ['flackern', 'Flackern'], ['lauflicht', 'Lauflicht (Reihenfolge)'], ['welle', 'Welle'], ['zufall', 'Zufall']];
function groupsPanel() {
  const out = [el('div', { className: 'chips', style: 'margin-bottom:6px' },
    el('button', { textContent: fxPlaying ? '❚❚ Effekte pausieren' : '▶ Effekte abspielen', onclick: () => { fxPlaying = !fxPlaying; renderPanel(); } }),
    el('button', { textContent: '+ Gruppe aus Auswahl', onclick: groupFromSel, disabled: !sel.some(isFx) }))];
  if (!state.groups.length) out.push(el('div', { className: 'hint', textContent: 'Scheinwerfer und Neon mit Shift + Klick (oder „Mehrfach“) nacheinander auswählen, dann „Gruppe aus Auswahl“. Die Klick-Reihenfolge ist die Reihenfolge fürs Lauflicht.' }));
  const live = l => { if (l) commit(); };
  state.groups.forEach((gr, gi) => {
    gr.members = gr.members.filter(id => byId(id));
    const box = el('div', { className: 'grp' });
    box.append(field({ k: 'name', t: 'text', label: 'Name' }, gr, live),
      field({ k: 'effect', t: 'select', label: 'Effekt', options: EFFECTS }, gr, live),
      field({ k: 'bpm', t: 'num', label: 'Tempo', unit: 'BPM', min: 10, max: 300, step: 1, range: true }, gr, live));
    const list = el('div', { className: 'mlist' });
    gr.members.forEach((id, i) => {
      const o = byId(id);
      const mv = d => () => { const j = i + d; if (j < 0 || j >= gr.members.length) return; [gr.members[i], gr.members[j]] = [gr.members[j], gr.members[i]]; renderPanel(); commit(); };
      list.append(el('div', { className: 'mrow' },
        el('span', { className: 'ic', textContent: (i + 1) + '.' }),
        el('span', { className: 'n', textContent: describe(o) }),
        o.color ? Object.assign(el('i', { className: 'dot' }), { style: 'background:' + o.color }) : null,
        el('button', { textContent: '↑', title: 'Früher', onclick: mv(-1), disabled: i === 0 }),
        el('button', { textContent: '↓', title: 'Später', onclick: mv(1), disabled: i === gr.members.length - 1 }),
        el('button', { textContent: '✕', title: 'Aus Gruppe entfernen', onclick: () => { gr.members.splice(i, 1); renderPanel(); commit(); } })));
    });
    if (!gr.members.length) list.append(el('div', { className: 'hint', textContent: 'Leer - Objekte auswählen und „+ Auswahl“ tippen.' }));
    box.append(list, el('div', { className: 'chips' },
      el('button', { textContent: 'Auswählen', onclick: () => { sel = []; gr.members.forEach((id, k) => select(id, k > 0)); tab = 'groups'; renderPanel(); } }),
      el('button', { textContent: '+ Auswahl', disabled: !sel.some(isFx), onclick: () => { const ids = sel.filter(isFx).filter(id => !gr.members.includes(id)); takeIds(ids); gr.members.push(...ids); renderPanel(); commit(); } }),
      el('button', { textContent: 'Löschen', className: 'danger', onclick: () => { state.groups.splice(gi, 1); renderPanel(); commit(); } })));
    out.push(box);
  });
  return out;
}

function renderPanel() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const body = $('pbody');
  body.innerHTML = '';
  xyzInputs = null;
  if (tab === 'stage') body.append(...stagePanel());
  else if (tab === 'obj') body.append(...objPanel());
  else if (tab === 'groups') body.append(...groupsPanel());
  else body.append(listPanel());
}

function stagePanel() {
  const S = state.stage;
  const st = (live, rebuildObjs) => { buildStage(); if (rebuildObjs) buildAll(); refreshChrome(); if (live) commit(); };
  const f = (defs, obj, rebuildObjs) => defs.map(d => field(d, obj, live => st(live, rebuildObjs)));
  return [
    sec('Bühne', ...f([
      { k: 'width', t: 'num', label: 'Breite', unit: 'm', min: 1, max: 60, step: 0.1 },
      { k: 'depth', t: 'num', label: 'Tiefe', unit: 'm', min: 1, max: 60, step: 0.1 },
      { k: 'height', t: 'num', label: 'Podest-Höhe über Saal', unit: 'm', min: 0, max: 6, step: 0.05 },
      { k: 'roomHeight', t: 'num', label: 'Raumhöhe (bis Decke)', unit: 'm', min: 2, max: 40, step: 0.1 },
      { k: 'color', t: 'color', label: 'Farbe' },
      { k: 'gloss', t: 'num', label: 'Glanz Boden', min: 0, max: 1, step: 0.05, range: true }
    ], S)),
    sec('Soffitten & Vorhänge', ...f([
      { k: 'count', t: 'num', label: 'Anzahl Soffitten', min: 0, max: 12, step: 1 },
      { k: 'bottom', t: 'num', label: 'Unterkante', unit: 'm', min: 0.5, max: 20, step: 0.1 },
      { k: 'drop', t: 'num', label: 'Soffitten-Höhe', unit: 'm', min: 0.2, max: 20, step: 0.1 },
      { k: 'legs', t: 'bool', label: 'Seitenschals (Gassen)' },
      { k: 'legWidth', t: 'num', label: 'Schal-Breite', unit: 'm', min: 0.3, max: 5, step: 0.1 },
      { k: 'backdrop', t: 'bool', label: 'Rückprospekt' },
      { k: 'color', t: 'color', label: 'Stoff-Farbe' }
    ], S.soffits)),
    sec('Licht & Ansicht', ...f([
      { k: 'work', t: 'num', label: 'Arbeitslicht', unit: '%', min: 0, max: 100, step: 1, range: true },
      { k: 'haze', t: 'num', label: 'Dunst (Lichtkegel)', unit: '%', min: 0, max: 100, step: 1, range: true },
      { k: 'bloom', t: 'num', label: 'Glow', min: 0, max: 3, step: 0.05, range: true },
      { k: 'exposure', t: 'num', label: 'Belichtung', min: 0.2, max: 3, step: 0.05, range: true },
      { k: 'ortho', t: 'bool', label: 'Ohne Perspektive (Grundriss-Look)' },
      { k: 'grid', t: 'bool', label: 'Raster 1 m' },
      { k: 'shadows', t: 'bool', label: 'Schatten (langsamer)' }
    ], S.env, true)),
    el('div', { className: 'hint', textContent: 'Bühnenmitte = 0/0. Z positiv = Richtung Publikum. Y = Höhe über Bühnenboden.' })
  ];
}

function multiPanel() {
  const objs = sel.map(byId);
  const allHidden = objs.every(o => o.hidden);
  return [
    sec(`${objs.length} Objekte ausgewählt`,
      el('div', { className: 'list' }, ...objs.map(o => el('button', { onclick: e => select(o.id, true) },
        el('span', { className: 'ic', textContent: TYPES[o.type].icon }), el('span', { textContent: describe(o) }), el('span', { className: 'eye', textContent: '✕', title: 'Aus Auswahl entfernen' }))))),
    el('div', { className: 'hint', textContent: 'Mit dem Griff verschiebst/drehst du alle zusammen. Shift + Klick (oder „Mehrfach“) nimmt Objekte dazu oder raus.' }),
    el('div', { className: 'chips' },
      el('button', { textContent: 'Absetzen', onclick: dropSel }),
      el('button', { textContent: 'Duplizieren', onclick: dupSel }),
      el('button', { textContent: allHidden ? 'Einblenden' : 'Verbergen', onclick: () => toggleHidden() }),
      el('button', { textContent: 'Auswahl aufheben', onclick: () => select(null) }),
      sel.some(isFx) ? el('button', { textContent: 'Als Gruppe', onclick: groupFromSel }) : null,
      el('button', { textContent: 'Löschen', className: 'danger', onclick: delSel }))
  ];
}
function objPanel() {
  if (sel.length > 1) return multiPanel();
  const o = byId(selId);
  if (!o) return [el('div', { className: 'empty', textContent: 'Objekt in der 3D-Ansicht antippen oder links etwas hinzufügen. Shift + Klick wählt mehrere aus.' })];
  const T = TYPES[o.type];
  let prevKind = o.kind;
  const onChange = (live, rerender) => {
    if (o.type === 'light' && o.kind !== prevKind && LIGHT_KINDS[o.kind]) {
      o.angle = LIGHT_KINDS[o.kind].angle; o.penumbra = LIGHT_KINDS[o.kind].penumbra;
    }
    prevKind = o.kind;
    buildObject(o);
    if (rerender) renderPanel();
    if (live) commit();
  };
  const fields = T.fields.filter(d => !d.show || d.show(o)).map(d => field(d, o, onChange));
  const xyz = (key, labels, unit, step) => {
    const grid = el('div', { className: 'xyz' });
    const ins = {};
    for (const a of ['x', 'y', 'z']) {
      const { box, inp } = numInput(() => o[key][a], v => o[key][a] = v, { step }, () => { buildObject(o); commit(); });
      ins[a] = inp;
      grid.append(el('div', {}, box, el('small', { textContent: labels[a] })));
    }
    return { grid, ins };
  };
  const p = xyz('pos', { x: 'X links/rechts', y: 'Y Höhe', z: 'Z vorne' }, 'm', 0.1);
  const r = xyz('rot', { x: 'X kippen', y: 'Y drehen', z: 'Z rollen' }, '°', 15);
  xyzInputs = { pos: p.ins, rot: r.ins };
  return [
    sec(T.icon + '  ' + T.label, ...fields, isFx(o.id) ? groupSelect(o) : null),
    sec('Position (m)', p.grid),
    sec('Drehung (°)', r.grid),
    el('div', { className: 'chips' },
      el('button', { textContent: 'Absetzen', onclick: dropSel }),
      el('button', { textContent: 'Duplizieren', onclick: dupSel }),
      el('button', { textContent: o.hidden ? 'Einblenden' : 'Verbergen', onclick: () => toggleHidden() }),
      el('button', { textContent: 'Drehung 0', onclick: () => { o.rot = { x: 0, y: 0, z: 0 }; buildObject(o); renderPanel(); commit(); } }),
      el('button', { textContent: 'Löschen', className: 'danger', onclick: delSel }))
  ];
}
function updateXYZInputs() {
  if (!xyzInputs) return;
  const o = byId(selId); if (!o) return;
  for (const k of ['pos', 'rot']) for (const a of ['x', 'y', 'z']) if (document.activeElement !== xyzInputs[k][a]) xyzInputs[k][a].value = fmt(o[k][a]);
}

function describe(o) {
  switch (o.type) {
    case 'podest': return `Podest ${fmt(o.w)}×${fmt(o.d)} · ${Math.round(o.h * 100)} cm`;
    case 'light': return LIGHT_KINDS[o.kind]?.label || 'Licht';
    case 'screen': return { led: 'LED-Wand', leinwand: 'Leinwand', tv: 'Monitor' }[o.kind] + ` ${fmt(o.w)}×${fmt(o.h)}`;
    case 'neon': return `Neon ${o.shape} ${fmt(o.length)} m`;
    case 'truss': return `Traverse ${fmt(o.length)} m`;
    case 'box': return o.name || 'Quader';
    case 'person': return `Person ${fmt(o.h)} m`;
    case 'vorhang': return { falten: 'Faltenvorhang', gaze: 'Gaze', faden: 'Fadenvorhang' }[o.kind] + ` ${fmt(o.w)}×${fmt(o.h)}`;
  }
}
function listPanel() {
  const wrap = el('div', { className: 'list' });
  if (!state.objects.length) wrap.append(el('div', { className: 'empty', textContent: 'Noch nichts auf der Bühne.' }));
  if (state.objects.some(o => o.hidden)) wrap.append(el('div', { className: 'chips', style: 'margin:0 0 8px' }, el('button', { textContent: 'Alle einblenden', onclick: showAll })));
  for (const o of state.objects) {
    const b = el('button', { className: sel.includes(o.id) ? 'on' : '' },
      el('span', { className: 'ic', textContent: TYPES[o.type].icon }), el('span', { textContent: describe(o) }));
    if (['neon', 'light'].includes(o.type)) { const d = el('i', { className: 'dot' }); d.style.background = o.color; b.append(d); }
    const eye = el('span', { className: 'eye' + (o.hidden ? ' off' : ''), textContent: o.hidden ? '◌' : '●', title: o.hidden ? 'Einblenden' : 'Verbergen' });
    eye.onclick = e => { e.stopPropagation(); toggleHidden(o.id); };
    b.append(eye);
    if (o.hidden) b.classList.add('hid');
    b.onclick = e => { tab = 'list'; select(o.id, e.shiftKey || multiMode); };
    wrap.append(b);
  }
  return wrap;
}

function refreshChrome() {
  $('bUndo').disabled = !undoStack.length;
  $('bRedo').disabled = !redoStack.length;
  for (const id of ['tDup', 'tDel', 'tDrop', 'tHide']) $(id).disabled = !sel.length;
  const allHidden = sel.length && sel.every(id => byId(id)?.hidden);
  $('tHide').textContent = allHidden ? '◌ Einblenden' : '◌ Verbergen';
  applyTcSettings();
  const S = state.stage;
  $('dims').textContent = `Bühne ${fmt(S.width)} × ${fmt(S.depth)} m · Höhe ${fmt(S.height)} m · ${state.objects.length} Objekte`;
}

// ================= UI verdrahten =================
for (const [type, T] of Object.entries(TYPES)) {
  const b = el('button', {}, el('span', { className: 'ic', textContent: T.icon }), el('span', { textContent: T.label }));
  b.onclick = () => addObject(type);
  $('add').append(b);
}
for (const [k, v] of Object.entries(VIEWS)) {
  const b = el('button', { textContent: v.label }); b.dataset.v = k;
  b.onclick = () => goView(k);
  $('views').append(b);
}
function toggleOrtho() {
  state.stage.env.ortho = !state.stage.env.ortho;
  setOrtho(state.stage.env.ortho);
  if (tab === 'stage') renderPanel();
  commit();
  toast(state.stage.env.ortho ? 'Ohne Perspektive' : 'Mit Perspektive');
}
$('views').append(el('button', { id: 'vOrtho', textContent: '⟂ Ortho', title: 'Perspektive aus/an (O)', onclick: toggleOrtho }));
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; renderPanel(); $('panel').classList.remove('closed'); });
$('tMove').onclick = () => { mode = 'translate'; applyTcSettings(); };
$('tRot').onclick = () => { mode = 'rotate'; applyTcSettings(); };
$('tSnap').onclick = () => { snapOn = !snapOn; applyTcSettings(); };
$('tDel').onclick = delSel;
$('tDup').onclick = dupSel;
$('tDrop').onclick = dropSel;
$('tHide').onclick = () => toggleHidden();
$('tMulti').onclick = () => { multiMode = !multiMode; applyTcSettings(); toast(multiMode ? 'Mehrfachauswahl an - Objekte antippen' : 'Mehrfachauswahl aus'); };
$('bUndo').onclick = undo;
$('bRedo').onclick = redo;
$('bShot').onclick = screenshot;
$('bExport').onclick = exportProject;
$('bImport').onclick = () => $('fileProject').click();
$('fileProject').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importProject(f); };
$('bNew').onclick = () => {
  if (!confirm('Neue leere Bühne? (Vorher "Speichern", wenn du das aktuelle behalten willst.)')) return;
  state = fresh(); sel = []; selId = null; tc.detach(); buildStage(); buildAll(); tab = 'stage'; renderPanel(); commit();
};
$('panelToggle').onclick = () => $('panel').classList.toggle('closed');
if (matchMedia('(max-width: 860px)').matches) $('panel').classList.add('closed');

addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'd') { e.preventDefault(); dupSel(); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); delSel(); }
  else if (k === 'escape') select(null);
  else if (k === 'h') toggleHidden();
  else if (k === 'o') toggleOrtho();
  else if (k === 'g' || k === 'w') { mode = 'translate'; applyTcSettings(); }
  else if (k === 'r' || k === 'e') { mode = 'rotate'; applyTcSettings(); }
});

// ================= Start =================
buildStage();
buildAll();
applyTcSettings();
renderPanel();
refreshChrome();
goView('totale');
tween.t = 1;
cam.position.copy(tween.tp); orbit.target.copy(tween.tt); tween = null;
if (cam === ortho) fitOrtho(true);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 0.7);
    const e = 1 - Math.pow(1 - tween.t, 3);
    cam.position.lerpVectors(tween.fp, tween.tp, e);
    orbit.target.lerpVectors(tween.ft, tween.tt, e);
    if (cam === ortho) fitOrtho(true);
    if (tween.t >= 1) tween = null;
  }
  orbit.update();
  updateShadowMap();
  applyFx(dt);
  while (selBoxes.length < sel.length) { const h = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#ffb347')); selBoxes.push(h); selGroup.add(h); }
  selBoxes.forEach((h, i) => { const g = objMap.get(sel[i]); h.visible = !!g; if (g) h.box.copy(bbox(g)); });
  composer.render();
});

// Für Tests
window.__bb = { scene, renderer, state: () => state, addObject, select, toast, sel: () => sel, screenOf: () => { const v = pivot.getWorldPosition(new THREE.Vector3()).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; } };
