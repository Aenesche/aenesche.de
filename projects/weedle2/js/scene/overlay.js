// Leichte 2D-Ebene über der Szene: Bons, Schilder, Zahlen, Partikel. Feste Bildchen werden zwischengespeichert.
import { iconCanvas, INK, CREAM, GREEN, AMBER, CORAL, LILAC, PETROL, WOOD, dark, light } from '../art.js';
import { PRODUCTS } from '../data.js';
import { fmt } from '../format.js';

const SANS = 'Sora, "Trebuchet MS", system-ui, sans-serif', MONO = '"Space Mono", ui-monospace, Menlo, monospace';
const CONF = [CORAL, AMBER, GREEN, LILAC, PETROL, '#ff9db0', CREAM];

export class Overlay {
    constructor(stage) {
        const c = this.canvas = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
        c.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;'; stage.after(c); this.stage = stage;
        this.x = c.getContext('2d'); this.cache = new Map(); this.bits = Array.from({ length: 220 }, () => ({ on: false })); this.texts = Array.from({ length: 28 }, () => ({ on: false })); this.reduced = false; this.bi = 0; this.ti = 0;
    }
    resize(w, h, dpr, u) {
        const cs = getComputedStyle(this.stage), r = this.stage; const st = this.canvas.style;
        st.position = cs.position === 'fixed' ? 'fixed' : 'absolute'; st.left = r.offsetLeft + 'px'; st.top = r.offsetTop + 'px'; st.width = w + 'px'; st.height = h + 'px'; st.zIndex = cs.zIndex;
        this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
        if (dpr !== this.dpr || Math.abs(u - (this.u || 0)) > 0.5) this.cache.clear(); this.w = w; this.h = h; this.dpr = dpr; this.u = u;
    }
    begin() { this.x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.x.clearRect(0, 0, this.w, this.h); }
    // Bild in CSS-Größe w x h einmal zeichnen, danach nur kopieren
    sprite(key, w, h, draw) {
        let s = this.cache.get(key);
        if (!s) { if (this.cache.size > 260) this.cache.clear(); const c = document.createElement('canvas'); c.width = Math.ceil(w * this.dpr); c.height = Math.ceil(h * this.dpr); const x = c.getContext('2d'); x.scale(this.dpr, this.dpr); draw(x); s = { c, w, h }; this.cache.set(key, s); }
        return s;
    }
    put(s, x, y, sc = 1, a = 1, rot = 0) { // x,y = Mitte unten
        const c = this.x; c.save(); c.globalAlpha = a; c.translate(x, y); if (rot) c.rotate(rot); if (sc !== 1) c.scale(sc, sc); c.drawImage(s.c, -s.w / 2, -s.h, s.w, s.h); c.restore();
    }
    // Bestellbon: Papierstreifen mit Zackenkante, Sorte und Strichliste
    order(x, y, o, vip, age) {
        const w = Math.max(28, Math.min(58, this.u * 0.76)), h = w * 1.3, k = `b${o.product}${o.n}${o.left}${vip}`;
        const s = this.sprite(k, w + 8, h + 10, (c) => {
            c.translate(4, 3); const p = new Path2D(), n = 6; p.moveTo(3, 0); p.lineTo(w - 3, 0); p.quadraticCurveTo(w, 0, w, 3); p.lineTo(w, h - 4); for (let i = 0; i < n; i++) { p.lineTo(w - (w / n) * (i + 0.5), h); p.lineTo(w - (w / n) * (i + 1), h - 4); } p.lineTo(0, 3); p.quadraticCurveTo(0, 0, 3, 0); p.closePath();
            c.save(); c.shadowColor = 'rgba(58,36,64,.38)'; c.shadowBlur = 5 * this.dpr; c.shadowOffsetY = 2 * this.dpr; c.fillStyle = vip ? '#ffe09a' : '#fffaf0'; c.fill(p); c.restore();
            c.fillStyle = vip ? '#d98a2c' : PRODUCTS[o.product].color; c.beginPath(); c.roundRect(0, 0, w, h * 0.09, [3, 3, 0, 0]); c.fill();
            const q = w * 0.72; c.drawImage(iconCanvas(o.product, 128), (w - q) / 2, h * 0.1, q, q);
            const by = h * 0.73, bh = h * 0.16, g = w * 0.19; c.lineCap = 'round'; c.lineWidth = Math.max(2.4, w * 0.075);
            for (let i = 0; i < o.n; i++) { const X = w / 2 + (i - (o.n - 1) / 2) * g, done = i >= o.left; c.strokeStyle = done ? '#d9c9b6' : INK; c.beginPath(); c.moveTo(X + 1, by); c.lineTo(X - 1, by + bh); c.stroke(); }
            if (o.left < o.n) { c.strokeStyle = GREEN; c.lineWidth *= 0.8; const X = w / 2 + (o.left - (o.n - 1) / 2) * g; c.beginPath(); c.moveTo(X - g * 0.45, by + bh * 0.85); c.lineTo(w / 2 + ((o.n - 1) / 2) * g + g * 0.45, by + bh * 0.2); c.stroke(); }
        });
        const t = Math.min(1, age * 5); this.put(s, x, y, 0.5 + 0.5 * (1 - (1 - t) ** 3) + (t < 1 ? 0.08 * Math.sin(t * 3.1) : 0), 1, this.reduced ? 0 : Math.sin(age * 1.8) * 0.025);
    }
    dots(x, y, t) { const c = this.x, r = Math.max(2, this.u * 0.055); for (let i = 0; i < 3; i++) { c.fillStyle = CREAM; c.beginPath(); c.arc(x + (i - 1) * r * 3, y - Math.max(0, Math.sin(t * 7 - i)) * r * 1.6, r + 1, 0, 7); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(x + (i - 1) * r * 3, y - Math.max(0, Math.sin(t * 7 - i)) * r * 1.6, r * 0.72, 0, 7); c.fill(); } }
    ring(x, y, p, col) {
        const c = this.x, r = Math.max(7, this.u * 0.17); c.fillStyle = CREAM; c.beginPath(); c.arc(x, y, r + 1.5, 0, 7); c.fill(); c.fillStyle = light(col, 0.62); c.beginPath(); c.arc(x, y, r - 1, 0, 7); c.fill();
        c.fillStyle = dark(col, 0.06); c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 1, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); c.closePath(); c.fill(); c.strokeStyle = INK; c.globalAlpha = 0.75; c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, r + 1.5, 0, 7); c.stroke(); c.globalAlpha = 1;
    }
    // Stufenschild am Beet: Holz, grün mit Pfeil wenn bezahlbar, golden wenn fertig
    level(x, y, lv, can, max, t) {
        const h = Math.max(15, Math.min(25, this.u * 0.36)), w = h * (can ? 0.8 : 0.5) + String(lv).length * h * 0.4 + h * 0.36;
        const s = this.sprite(`l${lv}${can}${max}`, w + 6, h + 6, (c) => {
            c.translate(3, 2); c.save(); c.shadowColor = 'rgba(58,36,64,.35)'; c.shadowBlur = 3 * this.dpr; c.shadowOffsetY = 1.5 * this.dpr; c.fillStyle = max ? AMBER : can ? GREEN : CREAM; c.beginPath(); c.roundRect(0, 0, w, h, h * 0.28); c.fill(); c.restore();
            c.fillStyle = INK; c.font = `700 ${h * 0.68}px ${MONO}`; c.textBaseline = 'middle'; c.textAlign = 'center'; const a = can ? h * 0.52 : 0;
            c.fillText(lv, (w + a) / 2, h * 0.54); if (can) { c.fillStyle = '#fffdf2'; c.beginPath(); c.moveTo(h * 0.52, h * 0.2); c.lineTo(h * 0.86, h * 0.54); c.lineTo(h * 0.64, h * 0.54); c.lineTo(h * 0.64, h * 0.8); c.lineTo(h * 0.4, h * 0.8); c.lineTo(h * 0.4, h * 0.54); c.lineTo(h * 0.18, h * 0.54); c.closePath(); c.fill(); }
        });
        this.put(s, x, y - (can && !this.reduced ? Math.abs(Math.sin(t * 2.6)) * 3 : 0));
    }
    // Baustellenschild mit Sorte und Preis
    price(x, y, product, cost, can, t) {
        const txt = cost > 0 ? fmt(cost) : 'Gratis', h = Math.max(27, Math.min(46, this.u * 0.72)), w = h * 1.12 + txt.length * h * 0.3 + h * 0.3;
        const s = this.sprite(`p${product}${txt}${can}`, w + 10, h + 12, (c) => {
            c.translate(5, 3); c.save(); c.shadowColor = 'rgba(58,36,64,.4)'; c.shadowBlur = 5 * this.dpr; c.shadowOffsetY = 2 * this.dpr; c.fillStyle = can ? GREEN : '#b98556'; c.beginPath(); c.roundRect(0, 0, w, h, h * 0.2); c.fill(); c.restore();
            c.fillStyle = CREAM; c.beginPath(); c.roundRect(2.5, 2.5, w - 5, h - 5, h * 0.14); c.fill(); for (const X of [5.5, w - 5.5]) { c.fillStyle = can ? '#3d8f2e' : '#8a5a3c'; c.beginPath(); c.arc(X, 5.5, 1.2, 0, 7); c.fill(); }
            if (!can) c.globalAlpha = 0.85; c.drawImage(iconCanvas(product, 128), h * 0.1, h * 0.09, h * 0.8, h * 0.8); c.globalAlpha = 1;
            c.drawImage(iconCanvas('coin', 64), h * 0.95, h * 0.34, h * 0.32, h * 0.32); c.fillStyle = INK; c.font = `700 ${h * 0.44}px ${MONO}`; c.textBaseline = 'middle'; c.fillText(txt, h * 1.32, h * 0.52);
        });
        this.put(s, x, y - (can && !this.reduced ? Math.abs(Math.sin(t * 2.6)) * 4 : 0), can && !this.reduced ? 1 + Math.sin(t * 5.2) * 0.015 : 1);
    }
    // Schwebender Text in Weltkoordinaten
    text(wx, wy, h, txt, { size = 1, color = CREAM, icon = null, life = 1.1 } = {}) { const t = this.texts[this.ti = (this.ti + 1) % this.texts.length]; Object.assign(t, { on: true, wx, wy, h, txt, size, color, icon, age: 0, life }); }
    bit(o) { if (this.reduced && !o.icon) return; const b = this.bits[this.bi = (this.bi + 1) % this.bits.length]; Object.assign(b, { on: true, age: 0, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, shape: 'sq', icon: null, delay: 0 }, o); }
    confetti(x, y, n, pow = 1, cols = CONF) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = (120 + Math.random() * 190) * pow; this.bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, size: 3 + Math.random() * 4, col: cols[i % cols.length], life: 0.8 + Math.random() * 0.6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, shape: i % 3 ? 'sq' : 'leaf' }); } }
    star(x, y, r, col, a = 1) { const c = this.x; c.globalAlpha = a; c.fillStyle = col; c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.28 : r, g = (i * Math.PI) / 4; c.lineTo(x + Math.cos(g) * q, y + Math.sin(g) * q); } c.closePath(); c.fill(); c.globalAlpha = 1; }
    end(dt, toScreen) {
        const c = this.x;
        for (const b of this.bits) {
            if (!b.on) continue; if (b.delay > 0) { b.delay -= dt; continue; } b.age += dt; if (b.age > b.life) { b.on = false; continue; }
            b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; const k = b.age / b.life, a = Math.min(1, (1 - k) * 2.5);
            if (b.icon) { const z = b.size * (k < 0.25 ? 0.5 + k * 2.8 : 1.2 - (k - 0.25) * 0.5); c.globalAlpha = a; c.drawImage(iconCanvas(b.icon, 128), b.x - z / 2, b.y - z / 2, z, z); c.globalAlpha = 1; continue; }
            if (b.shape === 'star') { this.star(b.x, b.y, b.size * Math.sin(k * Math.PI), b.col); continue; }
            c.save(); c.globalAlpha = a; c.translate(b.x, b.y); c.rotate(b.rot); c.fillStyle = b.col;
            if (b.shape === 'leaf') { c.beginPath(); c.ellipse(0, 0, b.size, b.size * 0.5, 0, 0, 7); c.fill(); } else if (b.shape === 'dash') { c.beginPath(); c.roundRect(-b.size * 0.25, -b.size, b.size * 0.5, b.size * 2, b.size * 0.25); c.fill(); } else c.fillRect(-b.size / 2, -b.size * 0.35 * Math.abs(Math.cos(b.age * 9)), b.size, b.size * 0.8 * Math.abs(Math.cos(b.age * 9)) + 0.5);
            c.restore();
        }
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        for (const t of this.texts) {
            if (!t.on) continue; t.age += dt; if (t.age > t.life) { t.on = false; continue; }
            const p = toScreen(t.wx, t.wy, t.h), k = t.age / t.life, y = p.y - (1 - (1 - k) ** 2) * this.u * (this.reduced ? 0.3 : 1.05), z = Math.max(13, Math.min(24, this.u * 0.34)) * t.size * (k < 0.12 ? 0.6 + k * 3.4 : 1);
            c.globalAlpha = Math.min(1, (1 - k) * 3); c.font = `700 ${z}px ${MONO}`; const w = t.icon ? z * 1.15 : 0, W = c.measureText(t.txt).width;
            const x = Math.max((W + w) / 2 + 6, Math.min(this.w - (W + w) / 2 - 6, p.x)); c.lineWidth = z * 0.28; c.strokeStyle = INK; c.strokeText(t.txt, x + w / 2, y); c.fillStyle = t.color; c.fillText(t.txt, x + w / 2, y);
            if (t.icon) c.drawImage(iconCanvas(t.icon, 64), x - (W + w) / 2, y - z * 0.55, z * 1.1, z * 1.1); c.globalAlpha = 1;
        }
    }
    clear() { for (const b of this.bits) b.on = false; for (const t of this.texts) t.on = false; }
    // Umzug: Laster zieht eine Plane über das Bild. k 0..1 zu, 1..2 auf
    wipe(k, name) {
        const c = this.x, W = this.w, H = this.h, q = Math.min(1, Math.max(0, k)), o = Math.min(1, Math.max(0, k - 1)), e = (v) => v * v * (3 - 2 * v), th = Math.min(W * 0.5, 300), a = -th * 1.2 + e(q) * (W + th * 1.4), b = e(o) * (W + th * 0.3) - th * 0.05;
        const x0 = k > 1 ? b : -10, x1 = k > 1 ? W + 10 : a; if (x1 <= x0) return; c.save(); c.fillStyle = '#d9774f'; c.fillRect(x0, 0, x1 - x0, H); c.beginPath(); c.rect(x0, 0, x1 - x0, H); c.clip(); c.fillStyle = '#e38a61'; for (let y = 0; y < H; y += 74) c.fillRect(x0, y, W + 20, 37);
        c.fillStyle = 'rgba(58,36,64,.16)'; c.fillRect(k > 1 ? x0 : x1 - 14, 0, 14, H); c.restore();
        if (k <= 1.02) c.drawImage(iconCanvas('move', 512), a - th * 0.12, H * 0.5 - th * 0.5, th, th);
        const f = Math.min(1, Math.max(0, (k - 0.72) / 0.2)) * Math.min(1, Math.max(0, (1.32 - k) / 0.2)); if (f > 0 && name) { c.globalAlpha = f; c.textAlign = 'center'; c.textBaseline = 'middle'; const z = Math.min(46, W * 0.085); c.font = `800 ${z}px ${SANS}`; const w = c.measureText(name).width + z * 1.6; c.fillStyle = CREAM; c.beginPath(); c.roundRect(W / 2 - w / 2, H * 0.36 - z, w, z * 2, z * 0.4); c.fill(); c.fillStyle = INK; c.fillText(name, W / 2, H * 0.36 + z * 0.06); c.globalAlpha = 1; }
    }
    dispose() { this.canvas.remove(); this.cache.clear(); }
}
