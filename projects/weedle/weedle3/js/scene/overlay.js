// Alles Flache über der 3D-Welt: Sprechblasen, Uhren, Münz-Schilder, Pfeile, Konfetti. Ein einziger Draw Call.
import * as THREE from 'three';
import { clamp, pop } from './kit.js';
import { PRODUCTS } from '../data.js';

const MAX = 700, STRIDE = 16, W = 1024, H = 512, CELL = 128;
const GLYPHS = '0123456789,KMBTabcdefghijklmnopqrstuvwxyz+';
const FONT = '900 50px Rubik, "Arial Black", Arial, sans-serif';
const GLYPH_W = 60, GLYPH_H = 72;
const INK = '#20242c';

export class Overlay {
    constructor(scene, studio) {
        this.cells = {}; this.widths = {};
        this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
        this.paint(studio);
        const tex = this.texture = new THREE.CanvasTexture(this.canvas);
        tex.premultiplyAlpha = true; tex.anisotropy = 2;

        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        g.setIndex([0, 2, 1, 0, 3, 2]);
        this.data = new Float32Array(MAX * STRIDE);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage);
        ['aBox', 'aUv', 'aColor', 'aMode'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
        this.view = { value: new THREE.Vector2(1, 1) };
        // aMode: x Art (0 Bild, 1 Uhr, 2 Fläche, 3 Schein), y Fortschritt, z Drehung
        const material = new THREE.ShaderMaterial({
            uniforms: { map: { value: tex }, view: this.view },
            vertexShader: `attribute vec4 aBox, aUv, aColor, aMode; uniform vec2 view; varying vec2 vUv, vP; varying vec4 vColor; varying vec2 vMode;
                void main() {
                    float c = cos(aMode.z), s = sin(aMode.z);
                    vec2 q = position.xy * aBox.zw; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + aBox.xy;
                    gl_Position = vec4(q.x / view.x * 2. - 1., 1. - q.y / view.y * 2., 0., 1.);
                    vUv = mix(aUv.xy, aUv.zw, position.xy + .5); vP = position.xy * 2.; vColor = aColor; vMode = aMode.xy;
                }`,
            fragmentShader: `uniform sampler2D map; varying vec2 vUv, vP; varying vec4 vColor; varying vec2 vMode;
                void main() {
                    vec4 c;
                    if (vMode.x < .5) c = texture2D(map, vUv) * vec4(vColor.rgb, 1.) * vColor.a;
                    else if (vMode.x < 1.5) {
                        float r = length(vP), w = fwidth(r), a = atan(vP.x, -vP.y) / 6.28318; a = a < 0. ? a + 1. : a;
                        vec3 k = a < vMode.y ? vec3(.17, .9, .22) : vec3(.44, .46, .48);
                        k = mix(k, vec3(.25, .28, .31), smoothstep(.8 - w, .8, r));
                        k = mix(vec3(.25, .28, .31), k, smoothstep(.2, .2 + w, r));
                        c = vec4(k, 1.) * (1. - smoothstep(1. - w, 1., r)) * vColor.a;
                    } else if (vMode.x < 2.5) c = vec4(vColor.rgb, 1.) * vColor.a;
                    else c = vec4(vColor.rgb, 0.) * vColor.a * pow(max(0., 1. - length(vP)), 1.6);
                    gl_FragColor = c;
                }`,
            transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.mesh = new THREE.Mesh(g, material);
        this.mesh.frustumCulled = false; this.mesh.renderOrder = 100;
        scene.add(this.mesh);
        this.n = 0;
        this.labels = []; this.bits = [];
        // Schrift kommt eventuell erst später an
        const redraw = () => { this.letters(); tex.needsUpdate = true; };
        document.fonts?.load(FONT, '0123KMB').then(redraw).catch(() => {});
        document.fonts?.ready.then(redraw);
    }

    // ---------- Bildvorrat ----------
    cell(name, i, draw) {
        const x = (i % 8) * CELL, y = Math.floor(i / 8) * CELL, c = this.canvas.getContext('2d');
        c.save(); c.translate(x, y); draw(c); c.restore();
        this.cells[name] = [x / W, 1 - y / H, (x + CELL) / W, 1 - (y + CELL) / H];
    }
    paint(studio) {
        Object.keys(PRODUCTS).forEach((id, i) => this.cell(id, i, (c) => c.drawImage(studio.sticker('product', id, 120, 4.5), 4, 4)));
        this.cell('coin', 6, (c) => c.drawImage(studio.sticker('coin', null, 120, 5), 4, 4));
        this.cell('gem', 7, (c) => c.drawImage(studio.sticker('gem', null, 120, 5), 4, 4));
        this.cell('star', 8, (c) => c.drawImage(studio.sticker('star', null, 120, 5), 4, 4));
        const bubble = (fill) => (c) => {
            c.lineWidth = 3.5; c.strokeStyle = INK; c.fillStyle = fill; c.lineJoin = 'round';
            c.beginPath(); c.arc(67, 60, 54, Math.PI * 0.89, Math.PI * 0.64, false); c.lineTo(9, 119); c.closePath(); c.fill(); c.stroke();
        };
        this.cell('bubble', 9, bubble('#ffffff'));
        this.cell('goldbubble', 10, bubble('#fff0a8'));
        this.cell('up', 11, (c) => {
            c.fillStyle = 'rgba(20,24,30,.22)'; c.beginPath(); c.arc(64, 68, 54, 0, 7); c.fill();
            c.fillStyle = '#ef4a4a'; c.beginPath(); c.arc(64, 62, 54, 0, 7); c.fill();
            c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(64, 28); c.lineTo(94, 62); c.lineTo(75, 62); c.lineTo(75, 94); c.lineTo(53, 94); c.lineTo(53, 62); c.lineTo(34, 62); c.closePath(); c.fill();
        });
        this.cell('disc', 12, (c) => { c.fillStyle = 'rgba(32,36,44,.66)'; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); });
        this.cell('heart', 13, (c) => {
            c.fillStyle = '#ff5a76'; c.strokeStyle = INK; c.lineWidth = 6; c.lineJoin = 'round';
            c.beginPath(); c.moveTo(64, 108); c.bezierCurveTo(-8, 58, 24, 12, 64, 40); c.bezierCurveTo(104, 12, 136, 58, 64, 108); c.closePath(); c.stroke(); c.fill();
        });
        this.cell('spark', 14, (c) => {
            c.fillStyle = '#fff'; c.beginPath();
            for (let i = 0; i < 8; i++) { const r = i % 2 ? 14 : 60, a = i * Math.PI / 4; c.lineTo(64 + Math.sin(a) * r, 64 + Math.cos(a) * r); }
            c.fill();
        });
        this.cell('ring', 15, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 9; c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke(); });
        this.letters();
    }
    letters() {
        const c = this.canvas.getContext('2d');
        c.clearRect(0, 256, W, 256);
        c.font = FONT; c.textBaseline = 'middle'; c.textAlign = 'center'; c.lineJoin = 'round';
        [...GLYPHS].forEach((ch, i) => {
            const x = (i % 16) * 64, y = 260 + Math.floor(i / 16) * 80;
            c.lineWidth = 9; c.strokeStyle = INK; c.strokeText(ch, x + 32, y + 38);
            c.fillStyle = '#fff'; c.fillText(ch, x + 32, y + 38);
            this.cells[ch] = [(x + 2) / W, 1 - y / H, (x + 2 + GLYPH_W) / W, 1 - (y + GLYPH_H) / H];
            this.widths[ch] = (c.measureText(ch).width + 2) / GLYPH_H;
        });
        // Rauchwolke: eckig mit drei Tönen, passt hinter die letzte Buchstabenzeile
        const x = 900, y = 424, blob = (r, n, dx, dy, tone, a) => {
            c.fillStyle = tone; c.beginPath();
            for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2 + a, q = r * (i % 2 ? 0.9 : 1); c.lineTo(x + 40 + dx + Math.sin(t) * q, y + 40 + dy + Math.cos(t) * q); }
            c.fill();
        };
        blob(37, 9, 0, 0, 'rgba(202,206,236,.55)', 0.2); blob(30, 8, -2, -3, 'rgba(232,234,250,.8)', 0.5); blob(19, 7, -5, -8, '#ffffff', 0.1);
        // Hand auf Rot: ausverkauft
        c.fillStyle = INK; c.beginPath(); c.arc(700, 464, 39, 0, 7); c.fill();
        c.fillStyle = '#ef4a4a'; c.beginPath(); c.arc(700, 464, 34, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.fillRect(680, 458, 40, 12);
        this.cells.stop = [660 / W, 1 - 424 / H, 740 / W, 1 - 504 / H];
        // Ausrufezeichen für den Schreck
        c.strokeStyle = INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(800, 436); c.lineTo(800, 468); c.moveTo(800, 490); c.lineTo(800, 490.1); c.lineWidth = 22; c.stroke();
        c.lineWidth = 12; c.strokeStyle = '#ffd23a'; c.stroke();
        this.cells.alarm = [760 / W, 1 - 424 / H, 840 / W, 1 - 504 / H];
        this.cells.puff = [x / W, 1 - y / H, (x + 80) / W, 1 - (y + 80) / H];
    }

    // ---------- Zeichnen, alles in CSS-Pixeln ----------
    begin(w, h) { this.view.value.set(w, h); this.n = 0; }
    put(uv, x, y, w, h, r, g, b, a, mode, param, rot) {
        if (this.n >= MAX || a <= 0) return;
        const d = this.data; let o = this.n++ * STRIDE;
        d[o++] = x; d[o++] = y; d[o++] = w; d[o++] = h;
        d[o++] = uv ? uv[0] : 0; d[o++] = uv ? uv[1] : 0; d[o++] = uv ? uv[2] : 0; d[o++] = uv ? uv[3] : 0;
        d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a; d[o++] = mode; d[o++] = param; d[o++] = rot; d[o] = 0;
    }
    image(name, x, y, size, alpha = 1, rot = 0) { this.put(this.cells[name], x, y, size, size, 1, 1, 1, alpha, 0, 0, rot); }
    pie(x, y, size, t) { this.put(null, x, y, size, size, 1, 1, 1, 1, 1, t, 0); }
    glow(x, y, size, r, g, b, a) { this.put(null, x, y, size, size, r, g, b, a, 3, 0, 0); }
    textWidth(s, size) { let w = 0; for (let i = 0; i < s.length; i++) w += this.widths[s[i]] ?? 0.4; return w * size; }
    text(s, x, y, size, alpha = 1, gold = false) {      // x = linker Rand, y = Mitte
        for (let i = 0; i < s.length; i++) {
            const w = (this.widths[s[i]] ?? 0.4) * size;
            if (this.cells[s[i]]) this.put(this.cells[s[i]], x + w / 2, y, size * GLYPH_W / GLYPH_H, size, 1, gold ? 0.86 : 1, gold ? 0.3 : 1, alpha, 0, 0, 0);
            x += w;
        }
    }
    // Münze mit Betrag, mittig um x
    price(x, y, text, size, gold = false, alpha = 1, icon = 'coin') {
        const left = x - (this.textWidth(text, size) + size * 0.95) / 2;
        this.image(icon, left + size * 0.42, y, size * 0.95, alpha);
        this.text(text, left + size * 0.92, y, size, alpha, gold);
    }
    bubble(x, y, size, product, count, gold = false) {
        this.image(gold ? 'goldbubble' : 'bubble', x, y, size);
        const cx = x + size * 0.023, cy = y - size * 0.03;
        this.image(product, cx - (count ? size * 0.05 : 0), cy - size * 0.02, size * 0.66);
        if (count) {
            this.image('disc', cx + size * 0.2, cy + size * 0.17, size * 0.4);
            const s = DIGIT[count] ?? String(count), t = size * 0.42;
            this.text(s, cx + size * 0.2 - this.textWidth(s, t) / 2, cy + size * 0.17, t);
        }
    }

    // ---------- Effekte in Weltkoordinaten ----------
    label(x, y, z, text, { gold = false, icon = 'coin', size = 1 } = {}) {
        if (this.labels.length > 24) this.labels.shift();
        // eng beieinander? dann etwas höher starten
        for (const l of this.labels) if (l.t < 0.8 && Math.abs(l.x - x) < 1.2 && Math.abs(l.z - z) < 0.5) y = Math.max(y, l.y + l.t * 0.75 + 0.7);
        this.labels.push({ x, y, z, text, gold, icon, size, t: 0 });
    }
    burst(x, y, z, colors, n = 18, power = 1) {
        for (let i = 0; i < n && this.bits.length < 220; i++) {
            const a = Math.random() * Math.PI * 2, s = (0.6 + Math.random() * 1.6) * power, c = new THREE.Color(colors[i % colors.length]).convertLinearToSRGB();
            this.bits.push({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s * 0.8, vy: (2.2 + Math.random() * 2.6) * power, r: c.r, g: c.g, b: c.b, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 16, size: 0.09 + Math.random() * 0.1, t: 0, life: 0.8 + Math.random() * 0.5 });
        }
    }
    float(x, y, z, name, size = 0.5, vx = 0) { this.bits.push({ x, y, z, vx, vz: 0, vy: 1.1, name, size, rot: 0, spin: 0, t: 0, life: 1.1 }); }
    ringAt(x, y, z) { this.bits.push({ x, y, z, vx: 0, vz: 0, vy: 0, name: 'ring', size: 1.5, rot: 0, spin: 0, t: 0, life: 0.45, grow: true }); }
    clear() { this.labels.length = 0; this.bits.length = 0; }

    // proj(x, y, z) liefert ein Objekt mit x, y in Pixeln; unit = Pixel je Kachel
    effects(dt, proj, unit) {
        let k = 0;
        for (const p of this.bits) {
            p.t += dt;
            if (p.t >= p.life) continue;
            this.bits[k++] = p;
            const u = p.t / p.life;
            if (!p.name) p.vy -= 9 * dt;
            p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; p.rot += p.spin * dt;
            const s = proj(p.x, p.y, p.z);
            if (p.name) this.image(p.name, s.x, s.y, unit * p.size * (p.grow ? 0.4 + u * 1.1 : pop(clamp(u * 5))), clamp((1 - u) * 2.5), p.rot);
            else { const w = unit * p.size; this.put(null, s.x, s.y, w, w * (0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.3))), p.r, p.g, p.b, clamp((1 - u) * 4), 2, 0, p.rot); }
        }
        this.bits.length = k; k = 0;
        for (const l of this.labels) {
            l.t += dt;
            if (l.t > 1.15) continue;
            this.labels[k++] = l;
            const s = proj(l.x, l.y + l.t * 0.75, l.z), size = Math.max(17, unit * 0.36) * l.size * pop(clamp(l.t * 6)), a = clamp((1.15 - l.t) * 3.5);
            this.price(s.x, s.y, l.text, size, l.gold, a, l.icon);
        }
        this.labels.length = k;
    }

    end() {
        const g = this.mesh.geometry;
        g.instanceCount = this.n; this.mesh.visible = this.n > 0;
        this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.n * STRIDE); this.buffer.needsUpdate = true;
    }
}
const DIGIT = ['', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
