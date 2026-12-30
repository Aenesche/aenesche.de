/* Ein Material für alle Waffen (Lackierung als Attribut je Instanz) und eines
   für alle Figuren (Kleiderfarbe je Instanz). Beides läuft als InstancedMesh. */
import * as THREE from 'three';
import { PATTERNS } from '../shared/skins.js';

const STYLES = ['none', 'plain', 'stripes', 'camo', 'checker', 'wood', 'speckle', 'metal', 'glow', 'lava', 'holo'];
const pal = [], style = [];
for (let i = 0; i < 24; i++) {
  const p = PATTERNS[i], on = p && p.pal;
  style.push(on ? STYLES.indexOf(p.style) + (p.rar === 4 ? 0.5 : 0) : 0);
  for (let k = 0; k < 3; k++) pal.push(new THREE.Color(on ? p.pal[k] : 0));
}
const uTime = { value: 0 };
export const tickSkins = () => { uTime.value = (performance.now() / 1000) % 1000; };

const NOISE = `
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0)), f.x), f.y); }
  vec2 cellEdge(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(h2(i + g), h2(i + g + 17.0)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    return vec2(a, b - a); }`;

/* Geometrie braucht color und aPart (0 = bleibt, 1 = Lack, 2 = Metall, 3 = Details), das Mesh aSkin je Instanz */
export function gunMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPal = { value: pal }; s.uniforms.uStyle = { value: style }; s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aPart; attribute float aSkin; uniform vec3 uPal[72]; uniform float uStyle[24];
        varying vec3 vLp; varying vec3 vLn; flat varying vec3 vC1; flat varying vec3 vC2; flat varying vec3 vC3; flat varying float vSt; flat varying float vPart;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int sk = int(aSkin + 0.5); vLp = position; vLn = normal; vPart = aPart; vSt = uStyle[sk];
        vC1 = uPal[sk * 3]; vC2 = uPal[sk * 3 + 1]; vC3 = uPal[sk * 3 + 2];`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vLp; varying vec3 vLn; flat varying vec3 vC1; flat varying vec3 vC2; flat varying vec3 vC3; flat varying float vSt; flat varying float vPart;
        vec3 glowC = vec3(0.0); float shine = 0.0; float irid = 0.0; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vSt > 0.0 && vPart > 0.5) {
          int st = int(vSt + 0.1); vec3 an = abs(vLn);
          vec2 uv = an.x > 0.6 ? vLp.zy : (an.y > 0.6 ? vLp.zx : vLp.xy);
          vec3 c = vPart < 1.5 ? vC1 : (vPart < 2.5 ? mix(vC2, vC1, 0.25) : vC3);
          bool main = vPart < 1.5;
          float fz = 1.0 - smoothstep(4.0, 16.0, length(vViewPosition));
          if (st == 2) { if (vPart < 2.5) c = fract((uv.x + uv.y) * 11.0) < 0.5 ? vC1 : vC2; }
          else if (st == 3) { vec2 q = floor(uv * 80.0) / 80.0; float n = vn(q * 17.0 + 3.0) * 0.7 + vn(q * 38.0) * 0.3;
            if (vPart < 2.5) c = n < 0.4 ? vC3 : (n < 0.56 ? vC2 : vC1); }
          else if (st == 4) { if (vPart < 2.5) { vec2 g = uv * 26.0; c = mod(floor(g.x) + floor(g.y), 2.0) < 0.5 ? vC1 : vC2;
            vec2 e = abs(fract(g) - 0.5); c = mix(c, vC3, step(0.45, max(e.x, e.y)) * 0.55 * fz); } }
          else if (st == 5) { if (vPart < 2.5) { float pl = uv.y * 22.0, b = h2(vec2(floor(pl), 3.0));
            float gr = vn(vec2(uv.x * 14.0 + b * 40.0, uv.y * 160.0)); c = mix(vC1, vC2, gr * 0.75) * (0.82 + 0.3 * b);
            c = mix(c, vC3, step(0.46, abs(fract(pl) - 0.5)) * 0.8 * fz); } }
          else if (st == 6) { if (vPart < 2.5) { float n = vn(uv * 26.0) * 0.6 + vn(uv * 70.0) * 0.4; c = mix(vC1, vC2, smoothstep(0.42, 0.62, n));
            c *= 0.88 + 0.24 * h2(floor(uv * 170.0)); } }
          else if (st == 7) { shine = main ? 1.0 : 0.7; if (vPart > 2.5) shine = 0.25;
            if (vSt > 7.25) { shine *= 1.15; // Gravur und wandernder Glanz
              vec2 g = uv * 20.0; float d = abs(length(fract(g) - 0.5) - 0.34), d2 = abs(fract(g.x + g.y) - 0.5);
              if (main) c = mix(c, vC3, (1.0 - smoothstep(0.03, 0.07, min(d, d2 * 0.7))) * 0.5 * fz);
              float sw = fract(vLp.z * 0.7 - vLp.y * 0.5 + uTime * 0.28); glowC += vC2 * 0.75 * smoothstep(0.93, 0.97, sw) * (1.0 - smoothstep(0.97, 1.0, sw));
              float sp = h2(floor(uv * 55.0)); glowC += vec3(1.0, 0.93, 0.7) * smoothstep(0.986, 1.0, sp) * pow(0.5 + 0.5 * sin(uTime * 3.0 + sp * 900.0), 6.0) * 1.2; } }
          else if (st == 8) { vec2 g = uv * 14.0; vec2 e = abs(fract(g + vec2(0.0, 0.5 * floor(mod(g.x, 2.0)))) - 0.5);
            float ln = smoothstep(0.42, 0.48, max(e.x, e.y)); float pu = pow(0.5 + 0.5 * sin(vLp.z * 16.0 + uTime * 4.0), 3.0);
            c = vC1; if (main) glowC += mix(vC2, vC3, pu) * ln * (0.5 + pu * 0.9);
            if (vPart > 2.5) c = vC1 * 1.4; else if (vPart > 1.5) glowC += vC3 * 0.35; }
          else if (st == 9) { vec2 e = cellEdge(uv * 15.0 + vec2(uTime * 0.05, 0.0)); float cr = 1.0 - smoothstep(0.02, 0.2, e.y);
            float hot = 0.6 + 0.4 * sin(uTime * 1.7 + vn(uv * 9.0) * 9.0); c = vC1 * (0.8 + 0.5 * e.x);
            if (vPart < 2.5) glowC += mix(vC2, vC3, cr * cr * hot) * cr * (0.7 + hot * 0.7); }
          else if (st == 10) { irid = vPart < 2.5 ? 1.0 : 0.35; shine = 0.55 * irid; c = mix(vC1, vC2, 0.5 + 0.5 * sin(uv.x * 9.0)); }
          diffuseColor.rgb = c;
        }`)
      .replace('#include <opaque_fragment>', `
        if (shine > 0.0 || irid > 0.0) {
          vec3 vv = normalize(vViewPosition), rr = reflect(-vv, normal);
          float a = rr.y * 0.9 + rr.x * 0.35 + vLp.z * 0.8 + vLp.y * 0.6;
          float env = 0.32 + 0.5 * smoothstep(-0.1, 0.15, a) + 0.75 * smoothstep(0.35, 0.42, a) * (1.0 - smoothstep(0.52, 0.72, a)) - 0.22 * smoothstep(-0.25, -0.05, a) * (1.0 - smoothstep(-0.05, 0.02, a));
          float fres = pow(1.0 - abs(dot(vv, normal)), 3.0);
          if (irid > 0.0) {
            float ph = dot(vv, normal) * 1.6 + vLp.z * 2.2 + vLp.y * 3.0 + uTime * 0.22 + vn(vLp.zy * 9.0 + uTime * 0.2) * 0.45;
            vec3 rb = 0.55 + 0.45 * cos(6.283 * (ph + vec3(0.0, 0.33, 0.67)));
            outgoingLight = mix(outgoingLight, mix(diffuseColor.rgb, rb, 0.72) * (0.5 + env * 0.7) + fres * 0.4, irid);
            float sp = h2(floor(vLp.zy * 60.0 + vLn.xy * 9.0)); outgoingLight += smoothstep(0.985, 1.0, sp) * pow(0.5 + 0.5 * sin(uTime * 4.0 + sp * 700.0), 5.0);
          } else outgoingLight = mix(outgoingLight, diffuseColor.rgb * env * 1.55 + fres * 0.25, min(1.0, shine * 0.8));
        }
        outgoingLight += glowC * 1.5;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gun';
  return m;
}

/* Figuren: aTint je Ecke (1 = Kleiderfarbe), instanceColor, aFx je Instanz: 0 normal, 1 leuchtend, 2 metallisch, +4 Schutzschicht */
export function figMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint; attribute float aFx; varying float vTint; flat varying float vFx; varying float vLy;')
      .replace('#include <color_vertex>', `vColor = color;
        #ifdef USE_INSTANCING_COLOR
          vColor *= mix(vec3(1.0), instanceColor, step(0.5, aTint));
        #endif
        vTint = aTint; vFx = aFx; vLy = position.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vTint; flat varying float vFx; varying float vLy;')
      .replace('#include <opaque_fragment>', `
        float sh = step(3.5, vFx), k = vFx - sh * 4.0;
        if (vTint > 1.5) outgoingLight = vColor * 1.7;                       // Lampen
        else if (vTint > 0.5 && k > 0.5 && k < 1.5) outgoingLight += vColor * (0.42 + 0.14 * sin(uTime * 3.0));
        else if (vTint > 0.5 && k > 1.5) { vec3 v2 = normalize(vViewPosition), r2 = reflect(-v2, normal); float a = r2.y + r2.x * 0.4 + vLy * 0.9;
          outgoingLight = vColor * (0.35 + 0.6 * smoothstep(-0.2, 0.3, a) + 0.9 * smoothstep(0.4, 0.5, a) * (1.0 - smoothstep(0.6, 0.85, a))); }
        if (sh > 0.5) { float f = 1.0 - abs(dot(normalize(vViewPosition), normal)); outgoingLight = mix(outgoingLight, vec3(0.72, 0.42, 1.0), 0.28 + 0.5 * f + 0.1 * sin(uTime * 6.0 + vLy * 14.0)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fig';
  return m;
}

/* Umriss durch Wände: wird 0,9 m Richtung Kamera gezogen und nur dort gemalt, wo etwas davor steht */
export function markMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xff4a1f, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vP2;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vP2 = mvPosition.xyz; vN2 = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * max(0.05, 1.0 - 0.9 / length(mvPosition.xyz)), 1.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vP2;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= 0.75 + 0.5 * abs(dot(normalize(vN2), normalize(vP2)));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'mark';
  return m;
}

/* InstancedMesh mit dem jeweils nötigen Zusatzattribut */
export function instanced(geo, mat, n, attr) {
  const g = geo.clone();
  if (attr) g.setAttribute(attr, new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
  const i = new THREE.InstancedMesh(g, mat, n);
  i.frustumCulled = false;
  i.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return i;
}
