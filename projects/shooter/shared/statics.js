/* Statik: Was trägt noch, was reißt ab? Läuft nur auf dem Server (oder im
   Offline-Worker), die Ergebnisse gehen als Zellenlisten an alle.

   Zwei Fragen pro Bauwerk:
   1. Reichweite: Wie weit ist ein Block von seiner nächsten Stütze weg?
      Nach oben kostet nichts, seitlich 1, hängend 1,5. Zu weit heißt: der
      ganze Bereich, dessen Stütze fehlt, reißt an seinem Rand ab.
   2. Druck: Jede Etage wird als Querschnitt gerechnet (Gewicht durch Fläche
      plus Schieflage). Zu viel heißt: die Stütze knickt, der Rest muss mehr tragen.
   Maßstab ist immer der Zustand zu Rundenbeginn, deshalb fällt nichts von selbst. */
import { W, H, D, GROUND, MAT as M } from './const.js';

const WD = W * D, N = WD * H;
const CAP = 60000;          // größer rechnen wir nicht
const BUDGET = 0.9;         // ms pro Tick
const FAR = 250, FRESH = 255;
const NEW = 1e9;            // Druck noch unbekannt: beim nächsten Rechnen übernehmen
const BEND = 1.5;           // Schieflage zählt höchstens so viel (der Kran steht von Haus aus schief)
const MAX_GEN = 40;         // so oft darf ein Bruch den nächsten auslösen

// Reichweite in halben Blöcken, Festigkeit und Gewicht je Block, Anteil am Tragen
const SPAN = new Float32Array(32).fill(20), HARD = new Float32Array(32).fill(60);
const MASS = new Float32Array(32).fill(2), AREA = new Float32Array(32).fill(1);
const GIVE = new Float32Array(32).fill(2.1); // so viel mal mehr als am Anfang hält es aus
GIVE[M.STEEL] = 1.6;
const mat = (m, span, hard, mass, area) => { SPAN[m] = span * 2; HARD[m] = hard; MASS[m] = mass; AREA[m] = area; };
mat(M.CONCRETE, 13.7, 90, 2.4, 1); mat(M.BRICK, 6.5, 60, 2, 1); mat(M.PLASTER, 14.5, 60, 1.6, 1);
mat(M.WOOD, 6.5, 50, 0.8, 0.8); mat(M.GLASS, 13.7, 1e6, 1, 0.1); mat(M.STEEL, 16, 150, 3, 1.5);
mat(M.TILE, 12, 60, 1.4, 1); mat(M.LEAF, 14, 1e6, 0.05, 0.05); mat(M.TRUNK, 14, 60, 0.8, 1);

// Container lehnen seitlich nur an, sie hängen nicht am Mauerwerk
const LOOSE = new Uint8Array(32), WALL = new Uint8Array(32);
for (const m of [M.RED, M.BLUE, M.GREEN, M.ORANGE, M.ASPHALT]) LOOSE[m] = 1;
for (const m of [M.CONCRETE, M.BRICK, M.PLASTER, M.GLASS, M.TILE]) WALL[m] = 1;
const leans = (a, b) => (LOOSE[a] && WALL[b] && !(a === M.BLUE && b === M.GLASS)) || (LOOSE[b] && WALL[a] && !(b === M.BLUE && a === M.GLASS));

// Der rote Container am Kranhaken (Seil aus Asphalt) liegt auch dann nicht auf, wenn er ein Dach berührt
const hook = (m) => m === M.RED || m === M.ASPHALT;
const hangs = (a, b) => (hook(a) && WALL[b]) || (hook(b) && WALL[a]);

const solidBase = (m) => m === M.FENCE || m === M.ROCK;

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/* Weiches Rauschen 0..1 im 5er-Raster: macht die Bruchkante zackig */
function noise(i) {
  const x = (i % W) / 5, z = (((i / W) | 0) % D) / 5, y = ((i / WD) | 0) >> 2;
  const a = x | 0, b = z | 0, u = x - a, v = z - b;
  return (hash(a, y, b) * (1 - u) + hash(a + 1, y, b) * u) * (1 - v) + (hash(a, y, b + 1) * (1 - u) + hash(a + 1, y, b + 1) * u) * v;
}

export class Statics {
  constructor(world, hooks) {
    this.world = world;
    this.hooks = hooks;
    this.baseD = new Uint8Array(N);
    this.baseP = new Float32Array(N);
    this.dist = new Uint8Array(N);
    this.slot = new Int32Array(N);
    this.alloc(CAP);
    this.n = 0;
    this.reset();
  }

  reset() {
    this.tasks = []; this.job = null; this.cur = null; this.now = 0; this.gen = 0; this.free = 0;
  }

  alloc(n) {
    this.max = n;
    this.list = new Int32Array(n); this.up = new Int32Array(n); this.order = new Int32Array(n);
    this.p = new Float32Array(n); this.flag = new Uint8Array(n);
    // Gewicht mit Schwerpunkt, darunter Fläche mit Schwerpunkt und Trägheit
    this.lay = new Int16Array(n);
    this.sum = Array.from({ length: 9 }, () => new Float64Array(n));
  }

  has(i) { const s = this.slot[i]; return s < this.n && this.list[s] === i; }

  baseline() {
    this.reset();
    const d = this.world.data;
    let c = 0;
    for (let i = GROUND * WD; i < N; i++) if (d[i] && !solidBase(d[i])) c++;
    if (c > this.max) this.alloc(c + 1000);
    this.n = 0;
    for (let i = GROUND * WD; i < N; i++) if (d[i] && !solidBase(d[i])) { this.slot[i] = this.n; this.list[this.n++] = i; }
    this.baseD.fill(FRESH); this.baseP.fill(NEW);
    this.end = Infinity;
    for (const _ of this.distances()); // eslint-disable-line no-unused-vars
    for (const _ of this.pressure()); // eslint-disable-line no-unused-vars
    this.learn(false);
    // Einmal warmlaufen, damit der erste Einsturz der Runde nicht ruckelt
    const step = (this.n / 12) | 0, seeds = [];
    for (let s = step; step && s < this.n; s += step) seeds.push(this.list[s]);
    for (const i of seeds) for (const _ of this.evaluate({ seeds: [i], due: 0, armed: false, gen: 0 })); // eslint-disable-line no-unused-vars
  }

  /* all = true: das ganze Bauwerk so nehmen, wie es jetzt dasteht */
  learn(all) {
    for (let s = 0; s < this.n; s++) {
      const i = this.list[s];
      if (this.baseD[i] === FRESH || (all && this.baseD[i] < this.dist[i])) this.baseD[i] = Math.min(FAR, this.dist[i]);
      if (this.baseP[i] === NEW || (all && this.baseP[i] < this.p[s])) this.baseP[i] = this.p[s];
    }
  }

  adopt(list) {
    for (let k = 0; k < list.length; k += 2) { this.baseD[list[k]] = FRESH; this.baseP[list[k]] = NEW; }
  }

  touch(list, owner) {
    if (!list.length) return;
    const c = list[0], x = c % W, z = ((c / W) | 0) % D;
    let t = null;
    for (const q of this.tasks) if (!q.armed && q !== this.cur && q.seeds.length < 20000 && Math.abs(q.x - x) + Math.abs(q.z - z) < 14) { t = q; break; }
    if (!t) this.tasks.push(t = { seeds: [], x, z, owner, due: this.now + 6, armed: false, gen: this.gen });
    if (owner !== undefined && owner !== null) t.owner = owner;
    t.gen = Math.max(t.gen, this.gen);
    for (let k = 0; k < list.length; k += 2) t.seeds.push(list[k]);
  }

  step() {
    this.now++;
    if (!this.job) {
      if (!this.tasks.length) return;
      let b = null;
      for (const t of this.tasks) if (t.due <= this.now && (!b || t.due < b.due)) b = t;
      if (!b) return;
      this.cur = b;
      this.job = this.evaluate(b);
    }
    this.end = performance.now() + BUDGET;
    if (this.job.next().done) { this.job = null; this.cur = null; }
  }

  late() { return performance.now() > this.end; }
  drop(t) { const k = this.tasks.indexOf(t); if (k >= 0) this.tasks.splice(k, 1); }

  *evaluate(t) {
    const d = this.world.data, { list, slot } = this;
    // 1. Bauwerk einsammeln
    this.n = 0;
    let n = 0, full = false;
    const put = (j) => {
      if (j < GROUND * WD || j >= N || !d[j] || solidBase(d[j])) return;
      const s = slot[j];
      if (s < n && list[s] === j) return;
      if (n >= CAP) { full = true; return; }
      slot[j] = n; list[n++] = j;
    };
    const around = (i) => {
      const x = i % W, z = ((i / W) | 0) % D;
      if (x > 0) put(i - 1); if (x < W - 1) put(i + 1);
      if (z > 0) put(i - W); if (z < D - 1) put(i + W);
      put(i + WD); put(i - WD);
    };
    const seeds = t.seeds.length;
    for (let k = 0; k < seeds; k++) { around(t.seeds[k]); if (!(k & 255) && this.late()) yield; }
    for (let k = 0; k < n && !full; k++) { around(list[k]); if (!(k & 255) && this.late()) yield; }
    this.n = n;
    if (!n || full) { this.drop(t); return; }
    // Andere Schäden am selben Bauwerk gleich mit erledigen
    for (const o of this.tasks.slice()) {
      if (o === t) continue;
      let same = false;
      for (let k = 0; k < o.seeds.length && !same; k += 3) {
        const i = o.seeds[k];
        same = this.has(i + WD < N ? i + WD : i) || this.has(i - WD) || this.has(i - 1) || this.has(i + 1) || this.has(i - W) || this.has(Math.min(N - 1, i + W));
      }
      if (!same) continue;
      if (o.armed && !t.armed) { this.merge(o, t); return; } // es knirscht schon, dort geht es weiter
      if (o.due <= this.now || o.armed) this.merge(t, o);
    }
    yield* this.distances();
    yield* this.pressure();
    const f = yield* this.judge();
    this.learn(false);
    if (!f) { this.drop(t); return; }
    if (t.gen >= MAX_GEN) { this.learn(true); this.drop(t); return; }
    if (!t.armed) {
      t.armed = true;
      const wait = Math.round(Math.max(25, Math.min(90, 90 - 50 * (f.over - 1))) * (t.gen ? 0.6 : 1));
      t.due = this.now + Math.max(25, wait);
      this.hooks.onCrack(f.cells, t.due - this.now);
      return;
    }
    // Brüche nicht alle im selben Augenblick
    while (this.now < this.free) yield;
    this.free = this.now + 5;
    this.drop(t);
    const cells = f.cells.filter((i) => d[i] && !solidBase(d[i]));
    if (!cells.length) { this.gen = t.gen + 1; this.touch(t.seeds.flatMap((i) => [i, 0]), t.owner); this.gen = 0; return; }
    this.gen = t.gen + 1;
    try { this.hooks.onBreak(cells, t.owner); } finally { this.gen = 0; }
  }

  merge(into, from) {
    if (into.seeds.length < 40000) for (const s of from.seeds) into.seeds.push(s);
    into.gen = Math.max(into.gen, from.gen);
    if (into.owner === undefined || into.owner === null) into.owner = from.owner;
    this.drop(from);
  }

  /* Weg von der nächsten Stütze, in halben Blöcken */
  *distances() {
    const d = this.world.data, { list, slot, dist, n } = this;
    const q = [[], [], [], []];
    for (let s = 0; s < n; s++) {
      const i = list[s], b = d[i - WD];
      if (b && (i < (GROUND + 1) * WD || solidBase(b))) { dist[i] = 0; q[0].push(i); }
      else if (solidBase(d[i - 1]) || solidBase(d[i + 1]) || solidBase(d[i - W]) || solidBase(d[i + W])) { dist[i] = 2; q[2].push(i); }
      else dist[i] = FAR;
      if (!(s & 1023) && this.late()) yield;
    }
    let k = 0;
    const go = (j, c) => {
      const s = slot[j];
      if (s < n && list[s] === j && dist[j] > c) { dist[j] = c; q[c & 3].push(j); }
    };
    for (let c = 0, empty = 0; c < FAR - 3 && empty < 4; c++) {
      const a = q[c & 3];
      if (!a.length) { empty++; continue; }
      empty = 0;
      while (a.length) {
        const i = a.pop();
        if (dist[i] !== c) continue;
        const x = i % W, z = ((i / W) | 0) % D;
        if (i + WD < N) go(i + WD, c);
        if (x > 0) go(i - 1, c + 2); if (x < W - 1) go(i + 1, c + 2);
        if (z > 0) go(i - W, c + 2); if (z < D - 1) go(i + W, c + 2);
        go(i - WD, c + 3);
        if (!(++k & 255) && this.late()) yield;
      }
    }
  }

  find(s) { const u = this.up; while (u[s] !== s) { u[s] = u[u[s]]; s = u[s]; } return s; }

  join(a, b) {
    a = this.find(a); b = this.find(b);
    if (a === b) return;
    const [w, wx, wz] = this.sum;
    if (w[a] < w[b]) { const t = a; a = b; b = t; }
    this.up[b] = a;
    w[a] += w[b]; wx[a] += wx[b]; wz[a] += wz[b];
  }

  /* Von oben nach unten: was hängt über dieser Schicht zusammen, wie schwer ist
     es, und worauf steht es? Ergibt den Druck wie bei einem schiefen Balken. */
  *pressure() {
    const d = this.world.data, { list, slot, order, up, p, lay, n } = this;
    const [w, wx, wz, a, ax, az, axx, azz, axz] = this.sum;
    const at = new Int32Array(H + 1);
    for (let s = 0; s < n; s++) at[H - 1 - ((list[s] / WD) | 0) + 1]++;
    for (let y = 0; y < H; y++) at[y + 1] += at[y];
    const pos = at.slice();
    for (let s = 0; s < n; s++) order[pos[H - 1 - ((list[s] / WD) | 0)]++] = s;
    if (this.late()) yield;
    const inside = (j) => { const s = slot[j]; return s < n && list[s] === j ? s : -1; };
    for (let l = 0; l < H; l++) {
      const from = at[l], to = at[l + 1];
      for (let k = from; k < to; k++) {
        const s = order[k], i = list[s], m = MASS[d[i]], x = i % W, z = ((i / W) | 0) % D;
        up[s] = s; lay[s] = -1; p[s] = 0;
        w[s] = m; wx[s] = m * x; wz[s] = m * z;
        if (!(k & 511) && this.late()) yield;
      }
      for (let k = from; k < to; k++) {
        const s = order[k], i = list[s];
        let j = i + WD < N ? inside(i + WD) : -1;
        if (j >= 0 && !hangs(d[i], d[i + WD])) this.join(s, j);
        if (i % W > 0 && (j = inside(i - 1)) >= 0 && !leans(d[i], d[i - 1])) this.join(s, j);
        if ((j = inside(i - W)) >= 0 && !leans(d[i], d[i - W])) this.join(s, j);
        if (!(k & 511) && this.late()) yield;
      }
      for (let k = from; k < to; k++) {
        const s = order[k], i = list[s];
        if (!d[i - WD]) continue;
        const r = this.find(s), x = i % W, z = ((i / W) | 0) % D, q = Math.min(AREA[d[i]], AREA[d[i - WD]]);
        if (lay[r] !== l) { lay[r] = l; a[r] = ax[r] = az[r] = axx[r] = azz[r] = axz[r] = 0; }
        a[r] += q; ax[r] += q * x; az[r] += q * z; axx[r] += q * x * x; azz[r] += q * z * z; axz[r] += q * x * z;
        if (!(k & 511) && this.late()) yield;
      }
      for (let k = from; k < to; k++) {
        const s = order[k], i = list[s];
        if (!d[i - WD]) continue;
        const r = this.find(s);
        if (lay[r] !== l || !(a[r] > 0)) continue;
        const A = a[r], cx = ax[r] / A, cz = az[r] / A;
        const xx = axx[r] / A - cx * cx + 0.3, zz = azz[r] / A - cz * cz + 0.3, xz = axz[r] / A - cx * cz;
        const ex = wx[r] / w[r] - cx, ez = wz[r] / w[r] - cz, det = Math.max(0.05, xx * zz - xz * xz);
        const x = i % W - cx, z = ((i / W) | 0) % D - cz;
        const bx = zz * ex - xz * ez, bz = xx * ez - xz * ex;
        const bend = (x * bx + z * bz + 0.5 * (Math.abs(bx) + Math.abs(bz))) / det; // Druck an der Außenkante
        p[s] = Math.max(0, w[r] / A * (1 + Math.min(BEND, bend)));
        if (!(k & 511) && this.late()) yield;
      }
    }
  }

  strain(s, i, m) {
    const b = this.baseP[i];
    return b === NEW ? 0 : this.p[s] / Math.max(HARD[m], b * GIVE[m]);
  }

  /* Liefert die Zellen, die als Nächstes nachgeben, oder null */
  *judge() {
    const d = this.world.data, { list, slot, dist, baseD, flag, n } = this;
    // Zu weit weg von jeder Stütze?
    const bad = [];
    let over = 0, load = 0, worst = -1;
    for (let s = 0; s < n; s++) {
      flag[s] = 0;
      const i = list[s], m = d[i];
      if (!m) continue;
      const c = dist[i], b = baseD[i];
      if (b !== FRESH && c > b + 4) {
        const lim = Math.max(SPAN[m] * (0.92 + 0.2 * noise(i)), b * 1.25 + 4);
        if (c > lim) { bad.push(s); flag[s] = 1; over = Math.max(over, c / lim); }
      }
      const q = this.strain(s, i, m);
      if (q > load) { load = q; worst = s; }
      if (!(s & 511) && this.late()) yield;
    }
    if (bad.length >= 6) {
      // Alles mitnehmen, was seine Stütze verloren hat: der Riss läuft bis dorthin zurück
      const lost = (i) => baseD[i] !== FRESH && dist[i] > 5 && dist[i] - baseD[i] > 2 + 4 * noise(i);
      const nb = (i) => { const x = i % W; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W, i - WD, i + WD]; };
      for (let k = 0; k < bad.length; k++) {
        for (const j of nb(list[bad[k]])) {
          if (j < 0 || j >= N) continue;
          const s = slot[j];
          if (s < n && list[s] === j && !flag[s] && lost(j)) { flag[s] = 1; bad.push(s); }
        }
        if (!(k & 127) && this.late()) yield;
      }
      const cells = [];
      for (let k = 0; k < bad.length; k++) {
        const i = list[bad[k]];
        for (const j of nb(i)) {
          if (j < 0 || j >= N) continue;
          const s = slot[j];
          if (s < n && list[s] === j && !flag[s] && d[j]) { cells.push(i); break; }
        }
        if (!(k & 127) && this.late()) yield;
      }
      if (cells.length) return { cells, over };
    }
    if (load <= 1) return null;
    // Zu viel Last: in der schlimmsten Schicht knicken die am stärksten belasteten Stützen
    const y = (list[worst] / WD) | 0, root = this.find(worst), cells = new Set(), all = [];
    for (let s = 0; s < n; s++) {
      const i = list[s];
      if (((i / WD) | 0) === y && d[i] && d[i - WD] && this.find(s) === root) all.push(s);
      if (!(s & 1023) && this.late()) yield;
    }
    const soft = all.filter((s) => this.strain(s, list[s], d[list[s]]) > Math.max(1, load * 0.85));
    const high = soft.length <= 40 ? 3 : 1;
    for (const s of soft) for (let k = 0; k < high; k++) { const i = list[s] + k * WD; if (i < N && d[i] && this.has(i)) cells.add(i); }
    // Weit drüber: der ganze Querschnitt gibt nach, zur schwachen Seite hin tiefer
    if (load > 2.2) for (const s of all) cells.add(list[s]);
    // Was nur an einem Nachbarn lehnt, hält das Bauwerk nicht fest
    for (let s = 0; s < n; s++) {
      const i = list[s];
      if (LOOSE[d[i]] && this.find(s) === root) for (const j of [i - 1, i + 1, i - W, i + W, i + WD, i - WD]) {
        if (j < N && (leans(d[i], d[j]) || hangs(d[i], d[j])) && this.has(j) && this.find(slot[j]) !== root) { cells.add(i); break; }
      }
      if (!(s & 1023) && this.late()) yield;
    }
    return cells.size ? { cells: [...cells], over: load } : null;
  }
}
