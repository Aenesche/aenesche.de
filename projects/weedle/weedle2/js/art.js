// Icons als 2D-Canvas-Zeichnungen im Knete-Look. Alles auf einem 100x100-Raster.
import { PRODUCTS } from './data.js';

export const INK = '#3a2440', CREAM = '#fff4e0', TERRA = '#d9774f', WOOD = '#c98f5e', SAGE = '#8fbf8a',
    PETROL = '#2f7f86', GREEN = '#63c04b', AMBER = '#ffb23e', CORAL = '#f2685a', LILAC = '#b9a5e6';
const LEAF = '#4f9a52', STEEL = '#aebcc4';

// ---------- Farbhelfer ----------
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function mix(a, b, t) {
    const x = rgb(a), y = rgb(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const dark = (c, t = 0.22) => mix(c, INK, t);
export const light = (c, t = 0.3) => mix(c, '#fffaf0', t);

// ---------- Formhelfer ----------
const P = (d) => new Path2D(d);
const circ = (x, y, r, ry = r, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, r, ry, rot, 0, 7); return p; };
const box = (x, y, w, h, r = 6) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
function poly(pts) { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }
function starPath(cx, cy, R, r, n = 5, rot = -Math.PI / 2) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r : R; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
    return poly(pts);
}
// Füllung mit weichem Schattenrand rechts unten
function clay(c, p, col, d = 5, shade = 0.2) {
    c.fillStyle = dark(col, shade); c.fill(p);
    c.save(); c.clip(p); c.translate(-d * 0.7, -d); c.fillStyle = col; c.fill(p); c.restore();
}
const flat = (c, p, col) => { c.fillStyle = col; c.fill(p); };
function line(c, p, col, w = 6) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(p); }
function shine(c, x, y, rx, ry, rot = -0.6, a = 0.55) { c.save(); c.globalAlpha *= a; flat(c, circ(x, y, rx, ry, rot), '#fffdf5'); c.restore(); }
function at(c, x, y, rot, s, fn) { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); fn(); c.restore(); }
// Blatt, Stiel bei 0,0, Spitze nach oben (Länge 40)
const LEAFP = 'M0 0C-17 -10 -15 -28 0 -42C15 -28 17 -10 0 0Z';
function leaf(c, x, y, rot, s, col = LEAF) {
    at(c, x, y, rot, s, () => { clay(c, P(LEAFP), col, 3, 0.18); line(c, P('M0 -4L0 -30'), dark(col, 0.25), 2); });
}
function eyes(c, x, y, gap, r) {
    for (const s of [-1, 1]) {
        flat(c, circ(x + s * gap, y, r, r * 1.2), '#ffffff');
        flat(c, circ(x + s * gap + r * 0.15, y + r * 0.15, r * 0.56, r * 0.68), INK);
        flat(c, circ(x + s * gap + r * 0.38, y - r * 0.18, r * 0.2), '#ffffff');
    }
}

// ---------- Sorten ----------
const SORT = {
    leaf(c, col) {
        leaf(c, 50, 88, -1.05, 1.15, dark(col, 0.12)); leaf(c, 50, 88, 1.05, 1.15, dark(col, 0.12));
        leaf(c, 50, 88, -0.52, 1.5, col); leaf(c, 50, 88, 0.52, 1.5, col); leaf(c, 50, 90, 0, 1.85, light(col, 0.18));
    },
    drop(c, col, id) {
        if (id === 'mango') {
            leaf(c, 56, 24, 1.15, 0.8);
            line(c, P('M54 28Q55 18 50 12'), '#8a5a3c', 5);
            const p = P('M54 24C82 22 94 50 80 72C66 94 28 94 17 70C8 48 28 26 54 24Z');
            clay(c, p, col, 7);
            c.save(); c.clip(p); c.globalAlpha = 0.55; flat(c, circ(78, 40, 26, 22), '#ec5a4e'); c.restore();
            shine(c, 34, 48, 6, 13, 0.5);
        } else {
            leaf(c, 50, 24, -0.95, 0.8); leaf(c, 50, 24, 0.95, 0.8);
            clay(c, P('M50 16C58 24 82 36 82 60C82 80 64 84 58 88Q50 97 42 88C36 84 18 80 18 60C18 36 42 24 50 16Z'), col, 7);
            shine(c, 34, 52, 6, 13, 0.4);
        }
    },
    cloud(c, col, id) {
        leaf(c, 50, 88, -1.2, 0.85); leaf(c, 50, 88, 1.2, 0.85);
        if (id === 'nebula') line(c, circ(50, 54, 46, 13, -0.3), '#ffd98a', 5);
        for (const [x, y, r] of [[30, 58, 19], [70, 58, 19], [50, 66, 22], [38, 38, 18], [62, 38, 18], [50, 28, 15]]) clay(c, circ(x, y, r), col, 4, 0.16);
        if (id === 'nebula') {
            c.save(); c.beginPath(); c.rect(0, 54, 100, 50); c.clip(); line(c, circ(50, 54, 46, 13, -0.3), '#ffd98a', 5); c.restore();
            flat(c, starPath(40, 38, 8, 3, 4), '#fff'); flat(c, starPath(63, 66, 6, 2.4, 4), '#fff');
        } else { shine(c, 36, 32, 5, 7); shine(c, 26, 53, 4, 6); }
    },
    cone(c, col, id) {
        leaf(c, 50, 90, -1.15, 0.95); leaf(c, 50, 90, 1.15, 0.95);
        if (id === 'og') { // breit, stachelig
            clay(c, starPath(50, 54, 40, 27, 9), dark(col, 0.12), 5);
            clay(c, starPath(50, 52, 29, 19, 8), col, 4); clay(c, starPath(50, 50, 17, 10, 6), light(col, 0.32), 3);
        } else { // hoher Zapfen aus Schuppen
            const row = [[50, 78, 3], [50, 63, 4], [50, 48, 3], [50, 34, 2], [50, 21, 1]];
            row.forEach(([x, y, n], k) => { for (let i = 0; i < n; i++) clay(c, circ(x + (i - (n - 1) / 2) * 17, y, 12.5, 14), k % 2 ? light(col, 0.14) : col, 4, 0.2); });
        }
    },
    star(c, col) {
        leaf(c, 50, 92, -0.95, 0.9); leaf(c, 50, 92, 0.95, 0.9);
        for (let i = 0; i < 5; i++) at(c, 50, 48, (i * Math.PI * 2) / 5, 1, () => clay(c, P('M0 4C-22 -8 -17 -34 0 -42C17 -34 22 -8 0 4Z'), i % 2 ? light(col, 0.12) : col, 3));
        clay(c, circ(50, 48, 12), '#ffd35c', 3);
    },
    gem(c, col, id) {
        if (id === 'aurum') {
            leaf(c, 50, 92, -1.1, 0.9); leaf(c, 50, 92, 1.1, 0.9);
            flat(c, poly([[50, 10], [82, 28], [82, 64], [50, 84], [18, 64], [18, 28]]), dark(col, 0.18));
            flat(c, poly([[50, 10], [82, 28], [50, 44], [18, 28]]), light(col, 0.55)); flat(c, poly([[18, 28], [50, 44], [50, 84], [18, 64]]), col);
            flat(c, starPath(72, 22, 13, 4, 4), '#fffdf0');
        } else {
            const cr = (x, w, t, b) => {
                flat(c, poly([[x, t], [x + w, t + w * 1.1], [x + w * 0.8, b], [x - w * 0.8, b], [x - w, t + w * 1.1]]), dark(col, 0.2));
                flat(c, poly([[x, t], [x - w, t + w * 1.1], [x - w * 0.8, b], [x, b]]), col);
                flat(c, poly([[x, t], [x - w, t + w * 1.1], [x, t + w * 1.5]]), light(col, 0.6));
            };
            cr(26, 13, 40, 84); cr(75, 12, 46, 84); cr(50, 18, 10, 90); leaf(c, 50, 95, -1.3, 0.75); leaf(c, 50, 95, 1.3, 0.75);
        }
    },
};

// ---------- Hüte: gezeichnet mit Unterkante-Mitte bei (0,0), Breite ca. 60 ----------
export const HAT_ART = {
    cap(c) { clay(c, P('M-26 0C-28 -32 26 -34 27 0Z'), PETROL, 4); flat(c, P('M-6 -25Q0 -29 6 -25L9 0L-9 0Z'), '#f4e3bf'); clay(c, P('M8 -5Q34 -9 45 0Q46 5 38 5L4 4Z'), dark(PETROL, 0.2), 3); flat(c, circ(0, -27, 4, 3), '#f4e3bf'); },
    beanie(c) { clay(c, circ(0, -37, 9), CREAM, 3); clay(c, P('M-27 -4C-28 -42 28 -42 27 -4Z'), LILAC, 4); for (const x of [-15, 0, 15]) line(c, P(`M${x} -27L${x * 1.2} -12`), dark(LILAC, 0.18), 3); clay(c, box(-30, -10, 60, 13, 6), '#8a6fc9', 3); },
    stroh(c) { clay(c, circ(0, -1, 46, 10), '#e8c070', 4); clay(c, P('M-23 -3C-24 -32 24 -32 23 -3Z'), '#f2d088', 4); flat(c, P('M-23.5 -10Q0 -4 23.5 -10L23 -2Q0 4 -23 -2Z'), LEAF); },
    koch(c) { for (const [x, y, r] of [[-17, -30, 15], [17, -30, 15], [0, -38, 17]]) clay(c, circ(x, y, r), '#fffaf0', 4, 0.12); clay(c, box(-23, -24, 46, 26, 4), '#fffaf0', 4, 0.12); flat(c, box(-23, -6, 46, 6, 2), CORAL); },
    zylinder(c) { clay(c, circ(0, 0, 38, 8), '#4b3354', 3); clay(c, P('M-21 -2L-24 -46Q0 -52 24 -46L21 -2Q0 4 -21 -2Z'), '#5b3f66', 4); flat(c, P('M-22 -16Q0 -10 22 -16L21 -5Q0 1 -21 -5Z'), AMBER); },
    wikinger(c) { for (const s of [-1, 1]) at(c, s * 25, -9, 0, 1, () => { c.scale(s, 1); clay(c, P('M0 6C20 6 24 -12 19 -32C10 -22 4 -14 -2 -12Z'), CREAM, 3); }); clay(c, P('M-28 0C-28 -38 28 -38 28 0Z'), STEEL, 4); clay(c, box(-30, -8, 60, 11, 4), '#b87a45', 3); for (const x of [-19, 0, 19]) flat(c, circ(x, -2.5, 2.6), '#ffe1a0'); },
    kapitaen(c) { clay(c, P('M-34 -22C-36 -42 36 -42 34 -22L24 -8L-24 -8Z'), '#fffaf0', 4, 0.12); clay(c, box(-25, -14, 50, 13, 3), '#2c4a6e', 3); clay(c, P('M-22 -2Q0 -7 22 -2Q18 9 0 9Q-18 9 -22 -2Z'), INK, 2); flat(c, circ(0, -11, 6), AMBER); },
    krone(c) { clay(c, P('M-28 0L-33 -34L-15 -18L0 -42L15 -18L33 -34L28 0Q0 6 -28 0Z'), AMBER, 4); for (const [x, y] of [[-33, -34], [0, -42], [33, -34]]) flat(c, circ(x, y, 4.5), '#ffe3a0'); flat(c, circ(0, -9, 5), CORAL); flat(c, circ(-16, -8, 3.6), PETROL); flat(c, circ(16, -8, 3.6), PETROL); },
    astro(c) { clay(c, circ(0, -18, 35, 32), '#f3efe6', 5); clay(c, circ(3, -16, 25, 21), '#355a86', 4); shine(c, -7, -24, 5, 9, 0.7); clay(c, circ(-34, -14, 6, 10), CORAL, 2); line(c, P('M22 -44L28 -56'), STEEL, 3); flat(c, circ(29, -58, 4.5), AMBER); },
    pilz(c) { clay(c, P('M-14 2L-11 -16L11 -16L14 2Z'), '#f3dfbd', 3); clay(c, P('M-40 -22Q-20 -34 -12 -46Q0 -58 14 -46Q22 -34 40 -24Q42 -12 24 -11Q0 -5 -24 -11Q-42 -10 -40 -22Z'), '#d08a3e', 4); for (const x of [-22, -8, 8, 22]) line(c, P(`M${x} -12L${x * 0.7} -22`), '#a8652c', 2.5); },
};

// ---------- Figuren-Porträts ----------
function cube(c, col, x = 20, y = 34, w = 60, h = 54, r = 17) { flat(c, box(x + 8, y + h - 6, 14, 12, 5), dark(col, 0.4)); flat(c, box(x + w - 22, y + h - 6, 14, 12, 5), dark(col, 0.4)); clay(c, box(x, y, w, h, r), col, 7, 0.18); }
function sprout(c, x, y, s) { line(c, P(`M${x} ${y + 3}L${x} ${y - 10 * s}`), '#3c8a3b', 5 * s); leaf(c, x, y - 7 * s, -0.95, 0.62 * s, '#7fd45f'); leaf(c, x, y - 7 * s, 0.95, 0.62 * s, '#5cb548'); }
function staffFig(c, scarf, prop) {
    cube(c, '#e9b98a'); flat(c, P('M30 62H70V88H30Z'), CREAM); line(c, P('M32 62L26 50M68 62L74 50'), CREAM, 4);
    flat(c, box(42, 70, 16, 10, 3), '#e4d2b0'); eyes(c, 50, 49, 12, 6.5);
    clay(c, P('M22 58Q50 66 78 58L76 65Q50 73 24 65Z'), scarf, 2); clay(c, P('M60 63L75 66L66 79Z'), scarf, 2); prop?.();
}

// ---------- Übrige Icons ----------
const coin = (c, x = 50, y = 50, r = 40) => at(c, x, y, 0, r / 40, () => {
    flat(c, circ(0, 4, 40), '#b8701c'); flat(c, circ(0, 0, 40, 39), AMBER); flat(c, circ(0, 0, 31), '#f29d2b'); flat(c, circ(0, 2, 30), '#ffc964');
    leaf(c, 0, 20, -0.55, 0.78, '#c97a1e'); leaf(c, 0, 20, 0.55, 0.78, '#c97a1e'); shine(c, -24, -24, 4, 9, 0.8, 0.7);
});
function seed(c, x = 50, y = 54, s = 1) {
    at(c, x, y, 0.25, s, () => {
        clay(c, P('M0 -36C26 -20 32 8 20 26C10 40 -10 40 -20 26C-32 8 -26 -20 0 -36Z'), '#eaa52c', 6);
        line(c, P('M0 -25Q-12 2 0 30'), '#b8701c', 3.5); line(c, P('M7 -14Q17 4 10 22'), '#c98222', 2.5); shine(c, -13, -4, 4, 11, 0.3, 0.7);
    });
}
const lock = (c, col) => { line(c, P('M33 48V34Q33 17 50 17Q67 17 67 34V48'), STEEL, 9); clay(c, box(21, 44, 58, 43, 11), col, 6); flat(c, circ(50, 61, 6.5), INK); flat(c, box(47, 62, 6, 14, 3), INK); };
const speaker = (c) => { clay(c, P('M14 38H30L52 19Q56 17 56 23V77Q56 83 52 81L30 62H14Q9 62 9 57V43Q9 38 14 38Z'), PETROL, 5); };
const note = (c) => { line(c, P('M36 70V25L76 17V62'), '#8a6fc9', 8); clay(c, circ(26, 72, 14, 11, -0.3), LILAC, 4); clay(c, circ(66, 64, 14, 11, -0.3), LILAC, 4); };
const slash = (c) => { line(c, P('M16 16L84 84'), CREAM, 15); line(c, P('M16 16L84 84'), CORAL, 8); };
const clock = (c, x = 50, y = 50, s = 1) => at(c, x, y, 0, s, () => { clay(c, circ(0, 0, 40), TERRA, 5); flat(c, circ(0, 0, 30), CREAM); line(c, P('M0 -18V0L13 9'), INK, 6); flat(c, circ(0, 0, 4), INK); });
const arrowUp = (c, x, y, s, col) => at(c, x, y, 0, s, () => clay(c, P('M0 -26L24 0H11V24Q11 28 7 28H-7Q-11 28 -11 24V0H-24Z'), col, 5));
const bolt = (c, col = AMBER) => clay(c, P('M58 6L20 56H45L38 95L80 41H54Z'), col, 6);
const person = (c, x, y, s, col) => at(c, x, y, 0, s, () => { clay(c, box(-22, -20, 44, 42, 13), col, 5); eyes(c, 0, -4, 9, 5.5); });
const goldFlower = (c, x, y, s) => at(c, x, y, 0, s, () => { for (let i = 0; i < 8; i++) at(c, 0, 0, (i * Math.PI) / 4, 1, () => clay(c, P('M0 0C-15 -12 -11 -32 0 -38C11 -32 15 -12 0 0Z'), i % 2 ? '#ffcb4d' : AMBER, 3)); clay(c, circ(0, 0, 12), '#d97e2a', 3); });

const ICONS = {
    coin: (c) => coin(c),
    seed: (c) => seed(c, 50, 52, 1.12),
    staff: (c) => staffFig(c, PETROL),
    grower: (c) => staffFig(c, LEAF, () => { line(c, P('M86 88V48'), WOOD, 6); clay(c, P('M77 24Q86 12 95 24V44Q86 52 77 44Z'), STEEL, 4); }),
    seller: (c) => staffFig(c, CORAL, () => { clay(c, box(66, 58, 30, 28, 5), WOOD, 4); flat(c, box(77, 58, 8, 28, 0), CREAM); }),
    walk: (c) => { line(c, P('M6 40H24M4 56H18M8 72H22'), LILAC, 6); clay(c, P('M34 24Q34 18 40 18H56Q61 18 62 24L64 42Q82 46 90 58Q95 66 92 74H40Q32 74 32 66Z'), PETROL, 6); clay(c, box(30, 72, 65, 11, 5), CREAM, 4); line(c, P('M60 45L70 41M66 52L76 47'), CREAM, 4); },
    customers: (c) => { person(c, 26, 44, 0.85, LILAC); person(c, 74, 44, 0.85, CORAL); person(c, 50, 64, 1.15, '#5fb7c4'); },
    tips: (c) => { flat(c, box(22, 22, 56, 66, 14), '#c9e3dc'); coin(c, 38, 72, 13); coin(c, 60, 74, 13); coin(c, 50, 56, 13); c.save(); c.globalAlpha = 0.35; flat(c, box(28, 34, 7, 44, 4), '#fff'); c.restore(); clay(c, box(17, 14, 66, 15, 6), WOOD, 4); flat(c, box(38, 19, 24, 5, 2.5), INK); },
    profit: (c) => { coin(c, 42, 58, 34); arrowUp(c, 75, 30, 0.95, GREEN); },
    speed: (c) => { clock(c, 56, 52, 1); line(c, P('M2 34H14M0 52H10M4 70H16'), CORAL, 6); },
    boost: (c) => bolt(c),
    upgrade: (c) => { line(c, P('M50 90V46'), '#8a5a3c', 11); clay(c, box(20, 14, 60, 32, 9), STEEL, 6); clay(c, box(43, 42, 14, 50, 6), WOOD, 4); flat(c, box(20, 22, 12, 24, 4), dark(STEEL, 0.25)); },
    tree: (c) => { clay(c, P('M43 94Q46 70 44 54H56Q54 70 58 94Z'), '#a56c42', 4); for (const [x, y, r, k] of [[29, 48, 21, SAGE], [71, 48, 21, '#6fae6b'], [50, 30, 25, GREEN]]) clay(c, circ(x, y, r), k, 6); seed(c, 50, 30, 0.3); seed(c, 28, 50, 0.27); seed(c, 73, 50, 0.27); },
    hats: (c) => at(c, 50, 78, -0.1, 1.05, () => HAT_ART.zylinder(c)),
    move: (c) => { clay(c, box(4, 24, 56, 48, 7), TERRA, 5); clay(c, P('M60 36H78Q82 36 84 40L95 56V72H60Z'), CREAM, 4); flat(c, P('M68 43H77L85 57H68Z'), '#7fc0cc'); at(c, 32, 48, 0, 0.5, () => { leaf(c, 0, 18, -0.5, 1, CREAM); leaf(c, 0, 18, 0.5, 1, CREAM); }); for (const x of [24, 76]) { flat(c, circ(x, 74, 12), INK); flat(c, circ(x, 74, 5), STEEL); } },
    settings: (c) => { const p = new Path2D(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, m = new DOMMatrix().translate(50, 50).rotate((a * 180) / Math.PI); p.addPath(box(-9, -44, 18, 26, 5), m); } p.addPath(circ(50, 50, 31)); clay(c, p, '#8d7a94', 5); flat(c, circ(50, 50, 13), CREAM); },
    quest: (c) => { clay(c, box(18, 14, 64, 78, 9), WOOD, 5); flat(c, box(26, 24, 48, 60, 4), CREAM); clay(c, box(35, 7, 30, 17, 6), STEEL, 4); line(c, P('M33 41L38 46L46 35M33 63L38 68L46 57'), GREEN, 5.5); line(c, P('M54 42H67M54 64H67'), '#b9a08f', 5); },
    sound: (c) => { speaker(c); line(c, P('M68 37Q77 50 68 63M79 26Q95 50 79 74'), PETROL, 7); },
    'sound-off': (c) => { speaker(c); slash(c); },
    music: (c) => note(c),
    'music-off': (c) => { note(c); slash(c); },
    close: (c) => line(c, P('M25 25L75 75M75 25L25 75'), INK, 14),
    plus: (c) => line(c, P('M50 20V80M20 50H80'), INK, 14),
    lock: (c) => lock(c, AMBER),
    star: (c) => { clay(c, starPath(50, 54, 46, 23), AMBER, 6); shine(c, 38, 40, 4, 8, 0.6); },
    'star-empty': (c) => clay(c, starPath(50, 54, 46, 23), '#d9cbb8', 5, 0.12),
    clock: (c) => clock(c, 50, 50, 1.08),
    vip: (c) => { clay(c, P('M36 58L24 94L41 87L50 98L59 87L76 94L64 58Z'), CORAL, 4); clay(c, starPath(50, 42, 40, 33, 12), AMBER, 5); flat(c, circ(50, 42, 25), CREAM); flat(c, starPath(50, 43, 19, 8.5), '#d97e2a'); },
    golden: (c) => { leaf(c, 50, 97, -1, 0.9); leaf(c, 50, 97, 1, 0.9); line(c, P('M50 94V60'), LEAF, 6); goldFlower(c, 50, 44, 1.08); },
    goldbluete: (c) => { goldFlower(c, 46, 54, 1.1); flat(c, starPath(82, 20, 15, 5, 4), '#ffdf80'); flat(c, starPath(86, 80, 9, 3, 4), '#ffdf80'); },
    offline: (c) => { clay(c, P('M60 12A40 40 0 1 0 90 62A32 32 0 0 1 60 12Z'), '#6f7fc4', 6); line(c, P('M62 32H76L62 48H76'), INK, 5); line(c, P('M82 12H92L82 24H92'), INK, 4); },
    video: (c) => { clay(c, box(8, 24, 84, 58, 13), PETROL, 6); flat(c, P('M42 38Q42 34 46 36L65 49Q69 53 65 56L46 69Q42 71 42 67Z'), CREAM); },
    ertrag: (c) => { clay(c, P('M14 50H86L78 88Q77 92 73 92H27Q23 92 22 88Z'), WOOD, 5); line(c, P('M20 63H80M23 77H77'), '#a56c42', 4); at(c, 29, 40, -0.2, 0.42, () => { c.translate(-50, -50); SORT.drop(c, PRODUCTS.lemon.color, 'lemon'); }); at(c, 71, 40, 0.2, 0.42, () => { c.translate(-50, -50); SORT.star(c, PRODUCTS.viola.color); }); at(c, 50, 31, 0, 0.52, () => { c.translate(-50, -50); SORT.leaf(c, PRODUCTS.mint.color); }); clay(c, box(9, 46, 82, 11, 5), '#dba673', 4); },
    tempo: (c) => { leaf(c, 50, 96, -0.95, 1.05, GREEN); leaf(c, 50, 96, 0.95, 1.05, '#4fa93c'); at(c, 50, 38, 0, 0.72, () => { c.translate(-50, -50); bolt(c); }); },
    startkapital: (c) => { clay(c, P('M36 28Q50 34 64 28Q90 52 86 76Q83 92 50 92Q17 92 14 76Q10 52 36 28Z'), '#b98556', 6); clay(c, P('M34 26Q28 10 40 14Q50 6 60 14Q72 10 66 26Q50 32 34 26Z'), '#cf9c6b', 3); line(c, P('M35 28Q50 34 65 28'), CORAL, 6); coin(c, 50, 64, 19); },
    weedle: (c) => { sprout(c, 50, 32, 1.35); cube(c, GREEN); eyes(c, 50, 57, 14, 9); line(c, P('M44 74Q50 79 56 74'), '#2f6b2a', 4); },
    nando: (c) => { // Onkel: hochkant, Schnurrbart, Brille, Strickweste
        cube(c, '#a9c46a', 18, 20, 64, 68, 19); clay(c, P('M18 70H82V72Q82 88 65 88H35Q18 88 18 72Z'), '#9a4f6b', 4); flat(c, P('M40 70L50 82L60 70Z'), CREAM);
        sprout(c, 50, 20, 0.8); eyes(c, 50, 45, 14, 7.5); line(c, circ(36, 45, 12.5), '#7c4a2c', 3.5); line(c, circ(64, 45, 12.5), '#7c4a2c', 3.5); line(c, P('M48.5 44Q50 42 51.5 44'), '#7c4a2c', 3.5);
        clay(c, P('M50 59C42 53 30 56 24 67Q38 71 50 65Q62 71 76 67C70 56 58 53 50 59Z'), '#efe6d6', 3); line(c, P('M28 30L42 28M58 28L72 30'), '#efe6d6', 5);
    },
};

export function drawIcon(ctx, name, size) {
    ctx.save(); ctx.scale(size / 100, size / 100);
    const p = PRODUCTS[name];
    if (p) { at(ctx, 50, 50, 0, 0.96, () => { ctx.translate(-50, -50); SORT[p.shape](ctx, p.color, name); }); }
    else if (name?.startsWith('hat-') && HAT_ART[name.slice(4)]) {
        const id = name.slice(4), s = id === 'stroh' || id === 'cap' ? 1.02 : 1.12;
        at(ctx, id === 'cap' ? 42 : 50, id === 'astro' ? 82 : id === 'stroh' ? 68 : 78, 0, s, () => HAT_ART[id](ctx));
    } else (ICONS[name] || ICONS.star)(ctx);
    ctx.restore();
}

const cache = new Map();
export function iconCanvas(name, size = 96) {
    const k = name + '@' + size; let e = cache.get(k);
    if (!e) { e = document.createElement('canvas'); e.width = e.height = size; drawIcon(e.getContext('2d'), name, size); cache.set(k, e); }
    return e;
}
const urls = new Map();
export function iconURL(name, size = 96) {
    const k = name + '@' + size;
    if (!urls.has(k)) urls.set(k, iconCanvas(name, size).toDataURL());
    return urls.get(k);
}
export const ICON_NAMES = [...Object.keys(PRODUCTS), ...Object.keys(ICONS), ...Object.keys(HAT_ART).map((h) => 'hat-' + h)];
