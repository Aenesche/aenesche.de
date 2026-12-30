/* Szene, Licht, Himmel und die Blockwelt. */
import * as THREE from 'three';
import { W, H, D, VOX, MATS, MAT } from '../shared/const.js';
import { meshBox } from './mesher.js';

const CH = 24, NX = W / CH, NZ = D / CH;
const SUN = new THREE.Vector3(0.62, 0.62, 0.42).normalize();
const FOG = 0xc6d8e2;
const QUAL = {
  low:  { pr: 1,   shadow: 0,    range: 0,  every: 1, light: false },
  mid:  { pr: 1.5, shadow: 1536, range: 34, every: 2, light: true },
  high: { pr: 2,   shadow: 2048, range: 44, every: 1, light: true },
};

const matColors = [];
for (let i = 0; i < 20; i++) matColors.push(new THREE.Color(MATS[i] ? MATS[i].color : 0));

/* Oberflächen: alles im Shader aus der Blockposition gerechnet, damit
   zusammengefasste Flächen trotzdem aus einzelnen Blöcken bestehen. */
function voxelMaterial(glass) {
  const m = new THREE.MeshLambertMaterial(glass
    ? { transparent: true, opacity: 0.38, depthWrite: false }
    : {});
  m.onBeforeCompile = (s) => {
    s.uniforms.uMat = { value: matColors };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aData; uniform vec3 uMat[20];
        varying vec3 vWp; varying vec3 vWn; varying vec3 vMc; varying float vAo; flat varying float vMt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWp = position; vWn = normal; vMt = aData.x; vAo = aData.y / 255.0; vMc = uMat[int(aData.x + 0.5)];`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp; varying vec3 vWn; varying vec3 vMc; varying float vAo; flat varying float vMt;
        float hsh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float ln(float x, float w, float aa){ float f = abs(fract(x) - 0.5); return smoothstep(0.5 - w - aa, 0.5 - w + aa, f); }`)
      .replace('#include <color_fragment>', `
        vec3 bp = vWp / ${VOX.toFixed(1)};
        vec3 cell = floor(bp - vWn * 0.5);
        vec3 an = abs(vWn);
        vec2 uv = an.y > 0.5 ? bp.xz : (an.x > 0.5 ? bp.zy : bp.xy);
        float dist = length(vViewPosition);
        float near = 1.0 - smoothstep(9.0, 34.0, dist);
        float aa = 0.004 + dist * 0.0022;
        int mt = int(vMt + 0.5);
        float r = hsh(cell), r2 = hsh(cell + 71.0);
        vec3 col = vMc;
        float jit = 0.09;
        float line = 0.0;
        if (mt == 6 || mt == 15) {            // Ziegel
          float ry = uv.y * 4.0, rx = uv.x * 2.0 + floor(ry) * 0.5;
          float b = hsh(vec3(floor(rx), floor(ry), cell.x + cell.z));
          col *= mix(1.0, 0.84 + 0.32 * b, near);
          line = max(ln(ry, 0.07, aa * 4.0), ln(rx, 0.04, aa * 2.0));
          col = mix(col, vec3(0.50, 0.43, 0.38), line * near * (mt == 6 ? 0.55 : 0.15));
          jit = 0.05;
        } else if (mt == 7 || mt == 17) {     // Bretter
          float pl = (mt == 7 ? uv.y : uv.x) * 3.0, al = mt == 7 ? uv.x : uv.y;
          float b = hsh(vec3(floor(pl), floor(al / 4.0 + hsh(vec3(floor(pl))) * 4.0), cell.y));
          col *= mix(1.0, 0.82 + 0.3 * b, near);
          col *= 1.0 - 0.42 * near * ln(pl, 0.05, aa * 3.0);
          col *= 1.0 - 0.07 * near * step(0.62, hsh(vec3(floor(al * 9.0) * 0.13, floor(pl * 5.0), 3.0)));
          jit = 0.05;
        } else if (mt >= 10 && mt <= 13) {    // Containerblech
          if (an.y < 0.5) {
            float wv = sin(uv.x * 12.566);
            col *= 1.0 + 0.15 * wv * near;
          }
          float rust = smoothstep(0.93, 1.0, r2) * 0.45;
          col = mix(col, vec3(0.28, 0.12, 0.06), rust * near);
          jit = 0.045;
        } else if (mt == 9) {                 // Kranstahl
          col *= 1.0 - 0.3 * near * (1.0 - smoothstep(0.07, 0.07 + aa, length(fract(uv) - 0.5)));
          jit = 0.05;
        } else if (mt == 18) {                // Bauzaun
          float h = bp.y;
          if (h > 6.0 && h < 8.0 && an.y < 0.5) {
            float st = step(0.5, fract((uv.x + uv.y) * 0.25));
            col = mix(vec3(0.03), vec3(0.93, 0.52, 0.03), st);
          } else {
            col *= 1.0 + 0.12 * sin(uv.x * 6.283) * near;
          }
          jit = 0.03;
        } else if (mt == 3 || mt == 16) {     // Gras, Laub
          float g = hsh(floor(vec3(uv * 4.0, cell.y)));
          col *= mix(1.0, 0.84 + 0.32 * g, near);
          col = mix(col, col * vec3(1.22, 1.06, 0.7), r2 * 0.4);
          jit = 0.16;
        } else if (mt == 2 || mt == 4) {
          float g = hsh(floor(vec3(uv * 5.0, cell.y)));
          col *= mix(1.0, 0.9 + 0.2 * g, near);
        } else if (mt == 5) {                 // Beton: Schalungsfugen und Ankerlöcher
          vec2 q = uv / 4.0;
          float seam = max(ln(q.x, 0.006, aa * 0.3), ln(q.y, 0.006, aa * 0.3));
          col *= 1.0 - 0.16 * seam * near;
          jit = 0.05;
        } else if (mt == 14) { jit = 0.035; }
        #ifdef GLASS
          jit = 0.0;
          vec2 g2 = abs(fract(uv) - 0.5);
          float fr = step(0.45, max(g2.x, g2.y));
          float gl = step(0.55, fract((uv.x + uv.y) * 0.35)) * step(fract((uv.x + uv.y) * 0.35), 0.72);
          diffuseColor.a = 0.3 + fr * 0.3 + gl * 0.16;
          col = mix(col, vec3(1.0), gl * 0.6);
        #else
          vec2 e = abs(fract(uv) - 0.5);
          float ed = smoothstep(0.5 - 0.05 - aa, 0.5, max(e.x, e.y));
          col *= 1.0 - 0.13 * ed * near;
        #endif
        col *= 1.0 + (r - 0.5) * 2.0 * jit;
        diffuseColor.rgb = col * mix(1.0, vAo, 0.92);`);
    if (glass) s.fragmentShader = '#define GLASS\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => (glass ? 'voxg' : 'vox');
  return m;
}

export class View {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.autoClear = false;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(FOG, 0.0062);
    this.camera = new THREE.PerspectiveCamera(80, 1, 0.05, 420);
    this.camera.rotation.order = 'YXZ';
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);

    this.sun = new THREE.DirectionalLight(0xffdfae, 3.5);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(new THREE.HemisphereLight(0xbfdcff, 0x9a8672, 1.55));
    // schwaches Gegenlicht, damit Schattenseiten Form behalten
    const fill = new THREE.DirectionalLight(0x9cc3ff, 0.45);
    fill.position.set(-0.7, 0.25, -0.5);
    this.scene.add(fill);
    this.flash = new THREE.PointLight(0xff7a30, 0, 24, 1.6);
    this.scene.add(this.flash);

    this.vmSun = new THREE.DirectionalLight(0xffe2b8, 2.6);
    this.vmSun.position.set(0.8, 1.2, 0.6);
    this.vmScene.add(this.vmSun, new THREE.HemisphereLight(0xd4e6ff, 0x8d7a68, 1.7));

    this.matSolid = voxelMaterial(false);
    this.matGlass = voxelMaterial(true);
    this.chunks = [];
    for (let i = 0; i < NX * NZ; i++) {
      const s = new THREE.Mesh(undefined, this.matSolid), g = new THREE.Mesh(undefined, this.matGlass);
      s.castShadow = s.receiveShadow = true; g.receiveShadow = true;
      s.matrixAutoUpdate = g.matrixAutoUpdate = false;
      s.visible = g.visible = false;
      g.renderOrder = 2;
      this.scene.add(s, g);
      this.chunks.push({ s, g, dirty: false, cx: (i % NX) * CH + CH / 2, cz: ((i / NX) | 0) * CH + CH / 2 });
    }
    this.pending = 0;
    this.world = null;
    this.worldReady = false;
    this.showViewmodel = false;
    this.frame = 0; this.ema = 16; this.sinceScale = 0; this.scale = 1;
    this.backdrop();
    this.setQuality(opts.quality || 'mid');
  }

  backdrop() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: SUN } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun;
        void main(){
          vec3 n = normalize(d);
          float h = max(n.y, 0.0);
          vec3 c = mix(vec3(0.565, 0.686, 0.758), vec3(0.10, 0.30, 0.60), pow(h, 0.55));
          float s = max(dot(n, sun), 0.0);
          c += vec3(1.0, 0.62, 0.28) * (pow(s, 7.0) * 0.28 + pow(s, 90.0) * 0.5);
          c = mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.9975, 0.9985, s));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);

    let a = 7;
    const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    const box = new THREE.BoxGeometry(1, 1, 1), mtx = new THREE.Matrix4(), q = new THREE.Quaternion();
    const p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    // Klötzchenwolken
    const clouds = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9fb4c4, emissiveIntensity: 0.55, fog: false }), 66);
    let n = 0;
    for (let k = 0; k < 11; k++) {
      const ang = rnd() * 6.28, rad = 120 + rnd() * 190, h = 85 + rnd() * 50;
      const x = 48 + Math.cos(ang) * rad, z = 48 + Math.sin(ang) * rad;
      for (let i = 0; i < 6; i++) {
        p.set(x + (rnd() - 0.5) * 60, h + (rnd() - 0.5) * 5, z + (rnd() - 0.5) * 30);
        s.set(18 + rnd() * 26, 2.5 + rnd() * 3.5, 10 + rnd() * 16);
        clouds.setMatrixAt(n++, mtx.compose(p, q, s));
      }
    }
    clouds.frustumCulled = false; clouds.renderOrder = -9;
    // Stadt hinter dem Bauzaun
    const city = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), 190);
    const pal = [0xb9a58e, 0x9c6f5b, 0xa9b0b3, 0xc9bda6, 0x7f8c95, 0xb58a63];
    for (let i = 0; i < 190; i++) {
      const ang = rnd() * 6.283, rad = 84 + rnd() * 120;
      let x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
      const m = Math.max(Math.abs(x), Math.abs(z));
      if (m < 68) { x *= 68 / m; z *= 68 / m; }
      const h = 8 + rnd() * rnd() * 34 + (rad - 84) * 0.09;
      p.set(48 + x, h / 2 + 1.5, 48 + z);
      s.set(9 + rnd() * 12, h, 9 + rnd() * 12);
      city.setMatrixAt(i, mtx.compose(p, q, s));
      city.setColorAt(i, c.set(pal[i % 6]).multiplyScalar(0.85 + rnd() * 0.3));
    }
    city.frustumCulled = false;
    const ground = new THREE.Mesh(new THREE.RingGeometry(47.9, 420, 4, 1), new THREE.MeshLambertMaterial({ color: 0x7c8079 }));
    ground.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    ground.position.set(48, 1.9, 48);
    ground.scale.setScalar(1.35);
    this.scene.add(clouds, city, ground);
  }

  setWorld(world) {
    this.world = world;
    // Blöcke, die nur Kollision sind, weil dort schräg liegende Trümmer gezeichnet werden
    const hid = this.hidden = new Uint8Array(W * H * D);
    this.get = (x, y, z) => (x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H && hid[x + z * W + y * W * D] ? 0 : world.get(x, y, z));
    this.onWorld?.();
    this.worldReady = false;
    for (const c of this.chunks) { c.dirty = true; }
    this.pending = this.chunks.length;
  }

  dirty(list) {
    for (let k = 0; k < list.length; k += 2) {
      const i = list[k];
      if (this.hidden[i]) continue;      // war und bleibt für das Netz Luft
      const x = i % W, z = ((i / W) | 0) % D;
      const cx = (x / CH) | 0, cz = (z / CH) | 0, lx = x % CH, lz = z % CH;
      this.touch(cx, cz);
      const ax = lx === 0 ? -1 : lx === CH - 1 ? 1 : 0, az = lz === 0 ? -1 : lz === CH - 1 ? 1 : 0;
      if (ax) this.touch(cx + ax, cz);
      if (az) this.touch(cx, cz + az);
      if (ax && az) this.touch(cx + ax, cz + az);
    }
  }

  touch(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ) return;
    const c = this.chunks[cx + cz * NX];
    if (!c.dirty) { c.dirty = true; this.pending++; }
  }

  remesh() {
    if (!this.pending || !this.world) return;
    const t0 = performance.now(), budget = this.worldReady ? 5 : 12;
    const px = this.camera.position.x / VOX, pz = this.camera.position.z / VOX;
    do {
      let best = null, bd = Infinity;
      for (const c of this.chunks) if (c.dirty) {
        const d = (c.cx - px) ** 2 + (c.cz - pz) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      if (!best) { this.pending = 0; break; }
      best.dirty = false; this.pending--;
      const x = best.cx - CH / 2, z = best.cz - CH / 2;
      const m = meshBox(this.get, x, 0, z, x + CH, H, z + CH);
      swap(best.s, m.solid); swap(best.g, m.glass);
    } while (this.pending && performance.now() - t0 < budget);
    if (!this.pending) this.worldReady = true;
  }

  setCamera(x, y, z, yaw, pitch, fov, roll = 0) {
    const c = this.camera;
    c.position.set(x, y, z);
    c.rotation.set(pitch, yaw, roll, 'YXZ');
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    // Sonnenlicht für die Waffe passend zur Blickrichtung drehen
    const s = Math.sin(-yaw), k = Math.cos(-yaw);
    this.vmSun.position.set(SUN.x * k + SUN.z * s, SUN.y, -SUN.x * s + SUN.z * k);
  }

  setQuality(q) {
    const c = this.q = QUAL[q] || QUAL.mid;
    this.quality = q;
    this.renderer.shadowMap.enabled = c.shadow > 0;
    this.sun.castShadow = c.shadow > 0;
    this.flash.visible = c.light;
    if (c.shadow) {
      const s = this.sun.shadow;
      if (s.map) { s.map.dispose(); s.map = null; }
      s.mapSize.set(c.shadow, c.shadow);
      const k = s.camera;
      k.left = k.bottom = -c.range; k.right = k.top = c.range; k.near = 1; k.far = 150;
      k.updateProjectionMatrix();
    }
    this.scale = 1;
    this.frame = 0;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.q.pr) * this.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.vmCamera.aspect = w / h;
    // im Hochformat die Waffe nicht aus dem Bild schieben
    this.vmCamera.fov = w < h ? 74 : 58;
    this.camera.updateProjectionMatrix(); this.vmCamera.updateProjectionMatrix();
  }

  adapt(dt) {
    if (dt > 0.25 || !this.worldReady) return;
    this.ema += (dt * 1000 - this.ema) * 0.04;
    this.sinceScale += dt;
    if (this.sinceScale < 2) return;
    let s = this.scale;
    if (this.ema > 22 && s > 0.55) s = Math.max(0.55, s * 0.86);
    else if (this.ema < 17.4 && s < 1 && this.sinceScale > 12) s = Math.min(1, s * 1.1);
    if (s !== this.scale) { this.scale = s; this.resize(); this.sinceScale = 0; }
  }

  placeSun() {
    // Schattenbereich folgt der Kamera in ganzen Texeln, sonst flimmern Kanten
    const r = this.q.range, c = this.camera, t = this.sun.target.position;
    const yaw = c.rotation.y, step = (r * 2) / this.q.shadow;
    TMP.set(c.position.x - Math.sin(yaw) * r * 0.5, 0, c.position.z - Math.cos(yaw) * r * 0.5);
    const u = Math.round(TMP.dot(RIGHT) / step) * step, v = Math.round(TMP.dot(UP) / step) * step;
    t.copy(RIGHT).multiplyScalar(u).addScaledVector(UP, v);
    // auf Bodenhöhe zurückschieben, entlang der Sonne
    t.addScaledVector(SUN, (8 - t.y) / SUN.y);
    this.sun.position.copy(t).addScaledVector(SUN, 75);
    this.sun.target.updateMatrixWorld();
  }

  render(dt) {
    this.adapt(dt);
    this.remesh();
    const r = this.renderer;
    this.sky.position.copy(this.camera.position);
    if (this.q.shadow && this.frame % this.q.every === 0) { this.placeSun(); r.shadowMap.needsUpdate = true; }
    this.frame++;
    r.info.reset();
    r.clear();
    r.render(this.scene, this.camera);
    if (this.showViewmodel) { r.clearDepth(); r.render(this.vmScene, this.vmCamera); }
  }
}

const TMP = new THREE.Vector3();
// Achsen der Schattenkamera (lookAt mit y nach oben)
const RIGHT = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
const UP = new THREE.Vector3().crossVectors(SUN, RIGHT).normalize();

function swap(mesh, geo) {
  if (mesh.visible) mesh.geometry.dispose();
  mesh.visible = !!geo;
  if (geo) mesh.geometry = geo;
}
