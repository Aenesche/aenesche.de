/* Bruchbude: Spielablauf im Browser.
   Die eigene Figur wird sofort vorausgerechnet und mit dem Server abgeglichen,
   alle anderen werden 100 ms in der Vergangenheit weich dargestellt. */
import * as THREE from 'three';
import { SERVER } from '../config.js';
import { TICK, DT, VOX, W, D, MOVE, WEAPONS, PROJ, NADE, BTN, PROTO_VERSION, CHARS, ABIL, SMOKE, NONE, INF } from '../shared/const.js';
import { World } from '../shared/world.js';
import { generate } from '../shared/mapgen.js';
import { newState, stepPlayer, shotDir, spreadOf, eyeOf, stepNade } from '../shared/physics.js';
import { Reader, C, S, EV, ENT_BYTES, writeInput, quantize, readEnt, readSelf } from '../shared/proto.js';
import { rayBox } from '../shared/arena.js';
import { cleanLook } from '../shared/skins.js';
import { HAMMER } from '../shared/modes.js';
import { readPoses, readFull } from '../shared/bodies.js';
import { View } from './view.js';
import { Actors, Tags } from './actors.js';
import { Items } from './items.js';
import { Fx } from './fx.js';
import { BodyView } from './bodies-view.js';
import { ViewModel } from './viewmodel.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Net } from './net.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const coarse = matchMedia('(pointer: coarse)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const angLerp = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; };

const ui = new UI({
  play, login, leave, resume, respawn, saveServer, equip, openBox,
  setBots: (n) => net && net.msg(C.BOTS, (w) => w.u16(n)),
  settings: applySettings,
});
const rewards = window.aeRewards?.create('bruchbude', () => auth().client);
const quality = (q) => (q === 'auto' || !q ? (coarse ? 'low' : 'high') : q);
const view = new View(canvas, { quality: quality(ui.settings.quality) });
const actors = new Actors(view), fx = new Fx(view), vm = new ViewModel(view), tags = new Tags(view), items = new Items(view);
const bodies = new BodyView(view, fx, { onThud: (x, y, z, n) => { sound.thud(x, y, z, n); if (n > 300) sound.collapse(x, y, z, n); } });
const sound = new Sound(), input = new Input(canvas, ui);
let curQuality = quality(ui.settings.quality);
function applySettings(s) {
  sound.setVolume(s.volume);
  const q = quality(s.quality);
  if (q !== curQuality) { curQuality = q; view.setQuality(q); }
}
applySettings(ui.settings);
// Der Browser erlaubt Ton erst nach einer Berührung, auch schon im Menü
for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, () => sound.unlock(), { capture: true });
ui.sfx = { start: () => sound.boxStart(), tick: (p) => sound.boxTick(p), lock: (r) => sound.boxLock(r), open: (r) => sound.boxOpen(r), coins: () => sound.coins() };
addEventListener('resize', () => view.resize());

// ---------- Menü, Login, Serverstatus ----------
let user = null, serverUrl = '', serverOk = false, statusTimer = 0;
const auth = () => window.aeAuth;

async function loadUser() {
  if (!auth()) { ui.setUser(null); loadAccount(); return; }
  try {
    const u = await auth().getUser();
    if (!u) { user = null; ui.setUser(null); loadAccount(); return; }
    const { data } = await auth().client.from('profiles').select('username').eq('id', u.id).maybeSingle();
    user = { name: (data && data.username) || 'Neuling' };
  } catch { user = null; }
  ui.setUser(user); loadAccount(); invited();
}
/* Einladung per Link: ?raum=ABCD geht direkt in den Raum, vorher einmal zum Login */
let invite = (new URLSearchParams(location.search).get('raum') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
function invited() {
  if (!invite || state !== 'menu') return;
  if (!user) {
    try { if (sessionStorage.getItem('bruchbude.raum') === invite) return; sessionStorage.setItem('bruchbude.raum', invite); } catch { return; }
    login(); return;
  }
  if (!serverOk) return;
  const room = invite; invite = '';
  history.replaceState(null, '', location.pathname);
  play({ mode: 'custom', room });
}
// ---------- Konto: Münzen, Skins, Ausrüstung (liegt auf dem Spielserver) ----------
let look = cleanLook(null), account = null, equipT = 0, equipJob = null;
try { look = cleanLook(JSON.parse(localStorage.getItem('bruchbude.look'))); } catch { /* erster Besuch */ }
async function api(path, body) {
  const s = auth() && await auth().getSession();
  if (!s) throw new Error('Dafür musst du eingeloggt sein.');
  let r, j;
  try {
    r = await fetch(serverUrl + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(12000), cache: 'no-store',
      headers: { Authorization: 'Bearer ' + s.access_token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body),
    });
    j = await r.json();
  } catch { throw new Error('Der Server antwortet gerade nicht.'); }
  if (!r.ok) throw new Error(j.msg || 'Das hat nicht geklappt.');
  return j;
}
async function loadAccount() {
  if (user && serverOk) {
    try {
      const a = await api('/me');
      account = a; look = cleanLook(a.look);
      ui.setAccount({ coins: a.coins, items: a.items, free: a.free || 0, look, online: true });
      loadGifts(a);
      return;
    } catch { /* unten ohne Konto weiter */ }
  }
  account = null; ui.setAccount({ coins: 0, items: [], look, online: false });
}
/* Rewards aus und für andere Spiele. Gezeigt wird nur im Menü, nie mitten im Gefecht.
   Ein älterer Server kennt weder kills noch /gifts, dann passiert hier nichts. */
let giftsBusy = false;
async function loadGifts({ kills, heads }) {
  if (!rewards || kills === undefined || giftsBusy) return;
  giftsBusy = true;
  try {
    if (rewards.due({ kills, heads })) ui.gift(await rewards.check({ kills, heads }), true);
    const r = await api('/gifts', {});
    if (account) { account.free = r.free; ui.freeBoxes(r.free); }
    ui.gift(r.gifts, false);
  } catch { /* beim nächsten Mal */ }
  giftsBusy = false;
}
function equip(l) {
  look = l;
  try { localStorage.setItem('bruchbude.look', JSON.stringify(l)); } catch { /* privater Modus */ }
  if (net) net.look(l);
  if (!account) return;
  clearTimeout(equipT);
  equipT = setTimeout(sendLook, 150);
}
function sendLook() {
  clearTimeout(equipT); equipT = 0;
  equipJob = api('/equip', { look }).catch(() => {}).finally(() => { equipJob = null; });
  return equipJob;
}
async function openBox(box) {
  const r = await api('/open', { box });
  if (account) { account.coins = r.coins; account.free = r.free || 0; if (!r.dup) account.items.push(r.item); }
  return r;
}

function login() {
  location.href = '/projects/index.html?login=1&redirect=' + encodeURIComponent(location.pathname + location.search);
}
const stored = () => { try { return localStorage.getItem('bruchbude.server') || ''; } catch { return ''; } };
function saveServer(url) {
  try { if (url && url !== SERVER) localStorage.setItem('bruchbude.server', url); else localStorage.removeItem('bruchbude.server'); } catch { /* privater Modus */ }
  checkServer(true);
}
async function checkServer(show) {
  serverUrl = (stored() || SERVER).replace(/\/+$/, '');
  if (!serverUrl) { serverOk = false; ui.setServer({ state: 'none', url: '' }); return; }
  const url = serverUrl;
  if (show) ui.setServer({ state: 'checking', url });
  try {
    const ask = async () => (await fetch(url + '/status', { signal: AbortSignal.timeout(6000), cache: 'no-store' })).json();
    await ask();                        // baut die Verbindung auf, erst die zweite Anfrage misst die Leitung
    const t1 = performance.now(), info = await ask();
    if (url !== serverUrl) return;
    const was = serverOk, fits = info.version === PROTO_VERSION;
    serverOk = !!info.ok && fits;
    if (serverOk && !was) { loadAccount(); invited(); }
    ui.setServer({ state: serverOk ? 'online' : fits ? 'offline' : 'old', url, info, ping: Math.round(performance.now() - t1) });
    if (show) fetch(url + '/top', { signal: AbortSignal.timeout(6000) }).then((x) => x.json()).then((x) => ui.setTop(Array.isArray(x) ? x : x.top || [])).catch(() => {});
  } catch { if (url === serverUrl) { serverOk = false; ui.setServer({ state: 'offline', url }); } }
}

// ---------- Spielzustand ----------
let net = null, job = null, mode = null, state = 'menu';          // menu | connecting | play
let world = null, myId = 0, me = null, prev = null, seq = 0, pending = [];
let alive = false, hp = 100, maxBots = 0, bots = 0, paused = false;
let serverOffset = null, ping = 0, acc = 0, kills = 0;
let match = null, room = null, death = null, cam = null, statsOn = false, lastStats = null;
const err = { x: 0, y: 0, z: 0 };
const roster = new Map(), others = new Map(), projs = new Map(), marks = new Map(), smokes = [];
let zoom = 0, stepY = 0, walk = 0, recoil = 0, recoilYaw = 0, lastYaw = 0, lastPitch = 0, eyeH = MOVE.eye, reloadWas = 0;
let kbIn = 0, fps = 60, frames = 0, secT = 0, retry = 0;

/* o: { mode, offline, rules?, room? } */
async function play(o) {
  sound.unlock();
  if (state !== 'menu') return;
  if (!o.offline) {
    if (!user) { login(); return; }
    if (!serverUrl || !serverOk) { ui.error('Server nicht erreichbar', serverUrl ? 'Der Laptop antwortet gerade nicht. "Allein üben" geht trotzdem.' : 'Es ist noch kein Server eingetragen. "Allein üben" geht trotzdem.'); return; }
  }
  job = { ...o }; mode = o.mode; retry = 0;
  if (input.touch === false) input.requestLock();
  connect();
}
async function connect() {
  state = 'connecting';
  ui.connecting(job.offline ? 'Baue ein Viertel auf ...' : 'Verbinde mit dem Laptop ...');
  if (net) net.close();
  const mine = net = new Net({ binary: onBinary, json: onJson, close: onClose });
  if (job.offline) { net.offline({ name: user ? user.name : 'Du', look, mode, rules: job.rules, ...(mode === 'chaos' ? { bots: coarse ? 30 : 60 } : {}) }); return; }
  if (equipT) sendLook();
  if (equipJob) await equipJob;
  const s = auth() && await auth().getSession();
  if (net !== mine || state !== 'connecting') return;
  if (!s) { leave(); login(); return; }
  net.online(serverUrl, s.access_token, { mode, ...(job.room ? { room: job.room } : job.rules ? { rules: job.rules } : {}) });
}
function onClose(e) {
  if (state === 'menu') return;
  net = null;
  // Kurze Aussetzer selbst überbrücken, echte Ablehnungen anzeigen
  if (!e && retry < 4) { retry++; state = 'connecting'; ui.connecting('Verbindung weg, neuer Versuch ' + retry + ' ...'); setTimeout(() => { if (state === 'connecting' && !net) connect(); }, 700 * retry); return; }
  // Der eigene Raum hat sich in der Zwischenzeit aufgelöst: mit denselben Regeln neu aufmachen
  if (e && e.code === 'room' && retry && job.rules && job.room) { job.room = null; state = 'connecting'; connect(); return; }
  leave();
  ui.error({ replaced: 'Woanders weitergespielt', room: 'Raum nicht gefunden', full: 'Alles besetzt' }[e && e.code] || 'Verbindung beendet', (e && e.msg) || 'Der Server antwortet nicht mehr.');
}
function leave() {
  if (net) net.close();
  net = null; state = 'menu'; paused = false; death = null; cam = null; alive = false; me = null;
  others.clear(); roster.clear(); projs.clear(); fx.clear(); bodies.clear(); marks.clear(); items.clear(); tags.update([]); smokes.length = 0;
  match = room = spec = null; sound.slideLoop(0); sayPrompt(null); saySpec(null);
  input.enable(false);
  if (document.pointerLockElement) document.exitPointerLock();
  ui.connecting(null); ui.death(null); ui.killcam(null); ui.chaosControls(false, 0, 0); ui.target(null); ui.menu(true);
  view.showViewmodel = false;
  checkServer(true); loadAccount();
}
function resume() { sound.unlock(); paused = false; ui.pause(false); if (state === 'play') { input.enable(true); input.requestLock(); } }
function pause() { if (state !== 'play' || paused) return; paused = true; input.enable(false); ui.pause(true); ui.score([], false); showScore = false; }
function respawn() {
  if (!net || alive) return;
  if (canRespawn()) net.msg(C.RESPAWN); else specNext();
}
const canRespawn = () => !room || room.rules.flow !== 'rounds' || !match || match.phase === 'wait';
const inBreak = () => !!match && (match.phase === 'over' || match.phase === 'end');
/* Vor der Runde stehen alle still. Bis eine Eingabe ankommt, vergeht noch eine Laufzeit,
   deshalb hier schon etwas früher los als die Uhr sagt. */
const frozen = () => !!match && match.phase === 'ready' && serverTick() + ping * TICK / 1000 < match.end + 2;
const teamOf = (id) => { const r = roster.get(id); return r ? r.team : -1; };
const friend = (id) => { const t = teamOf(id); return id === myId || (t >= 0 && t === teamOf(myId)); };
let showScore = false, scoreT = 0;
input.onEscape = () => { if (paused) resume(); else pause(); };
input.onTab = (on) => { showScore = on; scoreT = 0; if (!on && !(match && match.phase === 'end')) ui.score([], false); };
input.onStatsKey = () => { statsOn = !statsOn; ui.toggleStats(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

const nameOf = (id) => { const r = roster.get(id); return r ? r.name : '?'; };

function onJson(m) {
  if (m.t === 'roster') {
    if (m.full) roster.clear();
    for (const [id, name, k, d, bot, char, outfit, skins, team, wins, live] of m.list) roster.set(id, { id, name, k, d, bot: !!bot, char, outfit, skins, team, wins, alive: !!live });
    updateRank();
  } else if (m.t === 'gone') { roster.delete(m.id); others.delete(m.id); }
  else if (m.t === 'room') {
    room = m; if (m.code) { job.room = m.code; mode = 'custom'; }
    ui.room({ mode: m.mode, code: m.code, rules: m.rules, host: m.host, offline: !!m.offline });
  } else if (m.t === 'match') setMatch(m); else if (m.t === 'bots') { bots = m.n; ui.chaosControls(mode === 'chaos', bots, maxBots); }
  else if (m.t === 'stats') lastStats = m;
  else if (m.t === 'coins') { if (account) account.coins = m.coins; ui.coins(m.coins, m.add, m.why); }
}
function setMatch(m) {
  const was = match && match.phase; match = m; tickAt = 0;
  ui.match(m, { team: teamOf(myId), myId });
  if (was === m.phase) return;
  if (m.phase === 'over' || m.phase === 'end') {
    const w = m.winner, won = !!w && (w.team !== undefined ? w.team === teamOf(myId) : w.id === myId);
    if (m.phase === 'end') sound.roundEnd(won); else sound.roundWon(won);
    scoreT = 0;
  } else {
    if (was === 'over' || was === 'end') ui.score([], showScore);
    if (m.phase === 'live' && was === 'ready') sound.roundStart();
  }
}
let tickAt = 0;
/* 3, 2, 1 vor der Runde */
function countdown() {
  if (!match || match.phase !== 'ready') return;
  const s = Math.ceil((match.end - serverTick()) / TICK);
  if (s !== tickAt && s > 0 && s <= 3) { tickAt = s; sound.readyTick(); }
}
// In Runden zählen erst die Siege, sonst die Abschüsse
const ranking = () => { const r = !!room && room.rules.flow === 'rounds'; return [...roster.values()].sort((a, b) => (r ? b.wins - a.wins : 0) || b.k - a.k || a.d - b.d); };
function updateRank() {
  const l = ranking(), i = l.findIndex((r) => r.id === myId);
  if (i >= 0) { kills = l[i].k; if (l[i].team < 0) ui.rank(i + 1, kills); }
}

function onBinary(b) {
  const r = new Reader(b);
  switch (r.u8()) {
    case S.WELCOME: {
      myId = r.u16(); const t = r.u32(), v = r.u8(); bots = r.u16(); maxBots = r.u16();
      if (v !== PROTO_VERSION) { leave(); ui.error('Versionen passen nicht', 'Lade die Seite neu. Hilft das nicht, braucht der Server ein Update.'); return; }
      serverOffset = null; clock(t);
      roster.clear(); others.clear(); projs.clear(); pending = []; seq = 0; me = null; alive = false; match = null; items.clear();
      break;
    }
    case S.WORLD:
      world = World.decode(r.rest()); fx.clear(); bodies.clear(); projs.clear(); others.clear(); marks.clear(); items.clear(); smokes.length = 0; cam = null; view.setWorld(world);
      if (state === 'connecting') {
        state = 'play'; retry = 0; menuCam = null;
        ui.connecting(null); ui.menu(false); ui.hud(true); ui.chaosControls(mode === 'chaos', bots, maxBots);
        if (!paused) { input.enable(true); input.requestLock(); }
      }
      break;
    case S.SNAP: snap(r); break;
    case S.EVENTS: events(r); break;
    case S.PONG: { const t = r.u32(); const rtt = ((performance.now() >>> 0) - t) >>> 0; ping = ping ? lerp(ping, rtt, 0.3) : rtt; break; }
    case S.KILLCAM: killcam(r); break;
    case S.BODIES: { const t = r.u32(); bodies.poses(t, readPoses(r)); break; }
    case S.BODYFULL: bodies.full(readFull(r)); break;
  }
}

/* Kommt nichts mehr an, steht das Spiel still, statt blind weiterzulaufen und danach zurückzuspringen */
let snaps = 0, hung = 0, gaps = [];
function lineHung(now) {
  const ms = net ? net.silence() : 0;
  if (ms > 8000) { hung = 0; gaps.push(now); ui.hang(false); net.drop(); return true; }
  if (ms > 700) { if (hung++ > 1) ui.hang(true); return hung > 1; }
  if (hung) { if (hung > 1) gaps.push(now); hung = 0; ui.hang(false); }
  while (gaps.length && now - gaps[0] > 60000) gaps.shift();
  return false;
}

/* Serveruhr: das schnellste Paket gibt den Takt vor, langsam nachgebend */
function clock(t) {
  const o = t - (performance.now() / 1000) * TICK;
  if (serverOffset === null || Math.abs(o - serverOffset) > 60) serverOffset = o;
  else serverOffset += o > serverOffset ? (o - serverOffset) * 0.2 : (o - serverOffset) * 0.01;
}
const serverTick = () => (serverOffset === null ? 0 : (performance.now() / 1000) * TICK + serverOffset);
const DELAY = 6;
const viewTick = () => serverTick() - DELAY;

function snap(r) {
  const T = r.u32(), ack = r.u32(), s = readSelf(r);
  clock(T);
  if (++snaps % 8 === 0 && net) net.ack(T);
  hp = s.hp;
  if (s.alive && (!alive || fresh)) spawned(s.state); else if (s.alive && me) taken(s.state);
  alive = s.alive; if (alive) fresh = false;
  while (pending.length && pending[0].seq <= ack) pending.shift();
  if (alive && me && world) {
    const ox = me.x, oy = me.y, oz = me.z;
    const p = Object.assign(newState(), s.state);
    for (const i of pending) stepPlayer(world, p, i);
    const dx = ox - p.x, dy = oy - p.y, dz = oz - p.z, q = dx * dx + dy * dy + dz * dz;
    if (q > 9) { err.x = err.y = err.z = 0; prev = { x: p.x, y: p.y, z: p.z }; }
    else if (q > 1e-6) { err.x += dx; err.y += dy; err.z += dz; prev.x -= dx; prev.y -= dy; prev.z -= dz; }
    me = p;
  }
  while (r.left >= ENT_BYTES) {
    const e = readEnt(r); e.T = T;
    let o = others.get(e.id);
    if (!o) others.set(e.id, o = { id: e.id, buf: [], x: e.x, y: e.y, z: e.z, yaw: e.yaw, pitch: 0, fl: e.fl, w: e.w, skin: 0, char: 0, outfit: 0, mark: false, hook: null, speed: 0, phase: Math.random() * 6, bot: true, stepD: 0 });
    o.buf.push(e); if (o.buf.length > 24) o.buf.shift();
  }
}
/* Neue Runde: die Figur steht woanders, auch wenn sie vorher noch gelebt hat */
let fresh = false, gear = '', stock = 0;
function taken(st) {
  const g = st.loadout.join(), n = st.reserve.reduce((a, v, i) => a + (v === INF || st.loadout[i] === NONE ? 0 : v + st.ammo[i]), 0);
  if (gear && g !== gear) sound.pickup(true); else if (gear && n > stock) sound.pickup(false);
  gear = g; stock = n;
}
function spawned(st) {
  gear = ''; spec = null; saySpec(null); eyeV = 0;
  me = Object.assign(newState(), st); prev = { x: me.x, y: me.y, z: me.z }; err.x = err.y = err.z = 0;
  pending = []; death = null; cam = null; ui.death(null); ui.killcam(null); input.weapon = me.slot; eyeH = MOVE.eye;
}

const readCells = (r) => { const l = []; for (let n = r.u16(); n > 0; n--) l.push(r.u32()); return l; };
function middle(cells) {
  let x = 0, y = 0, z = 0;
  for (const i of cells) { x += i % W; z += ((i / W) | 0) % D; y += (i / (W * D)) | 0; }
  const k = VOX / Math.max(1, cells.length);
  return [x * k, y * k, z * k];
}
/* Entfernte Blöcke neu zeichnen, abgelöste Stücke fallen lassen */
function loosen(res, r) {
  const made = new Map();
  for (let n = r.u16(); n > 0; n--) { const i = r.u16(); made.set(i, r.u16()); }
  bodies.damaged(res.removed); view.dirty(res.removed);
  res.comps.forEach((comp, i) => {
    bodies.damaged(comp); view.dirty(comp);
    if (made.has(i)) { bodies.add(made.get(i), comp); return; }
    fx.fall(comp, world.dropDistance(comp), (lx, ly, lz, size) => { if (size > 12) sound.collapse(lx, ly, lz, size); });
  });
}

function events(r) {
  const T = r.u32(); clock(T);
  while (r.left > 0) {
    switch (r.u8()) {
      case EV.SHOT: {
        const id = r.u16(), w = r.u8(), n = r.u8();
        const o = others.get(id), own = id === myId;
        let sx, sy, sz;
        if (o) { sx = o.x - Math.sin(o.yaw) * 0.6 + Math.cos(o.yaw) * 0.2; sy = o.y + ((o.fl & 4) ? 0.9 : 1.35); sz = o.z - Math.cos(o.yaw) * 0.6 - Math.sin(o.yaw) * 0.2; }
        for (let i = 0; i < n; i++) {
          const x = r.pos(), y = r.pos(), z = r.pos(), m = r.u8();
          if (own || !o) continue;
          fx.tracer(sx, sy, sz, x, y, z, w);
          if (m > 0 && m < 255) { const l = Math.hypot(x - sx, y - sy, z - sz) || 1; fx.impact(x, y, z, (sx - x) / l, (sy - y) / l, (sz - z) / l, m); if (i === 0) sound.impact(m, x, y, z); }
        }
        if (!own && o) { fx.muzzle(sx, sy, sz); sound.shot(w, sx, sy, sz, false); }
        break;
      }
      case EV.CARVE: {
        const x8 = r.u16(), y8 = r.u16(), z8 = r.u16(), r8 = r.u8();
        const x = x8 / 8 * VOX, y = y8 / 8 * VOX, z = z8 / 8 * VOX;
        const res = world.carve(x8, y8, z8, r8);
        if (r8 > 20) { const R = r8 / 8 * VOX; fx.explosion(x, y, z, R); sound.explosion(x, y, z, R); }
        fx.debris(res.removed, x, y, z);
        loosen(res, r);
        break;
      }
      case EV.FAIL: {
        const cells = readCells(r), [x, y, z] = middle(cells), res = world.cut(cells);
        fx.debris(res.removed, x, y - 1, z); sound.snap(x, y, z, cells.length);
        loosen(res, r);
        break;
      }
      case EV.SPLIT: { const id = r.u16(), seed = r.u32(); bodies.split(id, seed, r.u16()); break; }
      case EV.BAKE: {
        const id = r.u16(), pose = new Float32Array(7);
        for (let i = 0; i < 7; i++) pose[i] = r.f32();
        view.dirty(bodies.bake(id, pose, world));
        break;
      }
      case EV.BUILD: {
        const m = r.u8(), list = [];
        for (let n = r.u16(); n > 0; n--) { const i = r.u32(); world.data[i] = m; list.push(i, m); }
        view.dirty(list);
        break;
      }
      case EV.ABIL: {
        const kind = r.u8(), id = r.u16(), x = r.pos(), y = r.pos(), z = r.pos(), yaw = r.ang(), extra = r.u16(), own = id === myId;
        if (kind === ABIL.SMOKE) { const t = extra / TICK; fx.smoke(id, x, y, z, t); smokes.push({ x, y, z, until: performance.now() + t * 1000 }); }
        fx.ability(kind, x, y, z, yaw, own);
        if (!own) sound.ability(kind, x, y, z, false);
        const o = others.get(id); if (o && kind === ABIL.HOOK) o.hook = [x, y, z];
        break;
      }
      case EV.REVEAL: {
        const until = performance.now() + r.u16() / TICK * 1000;
        for (let n = r.u16(); n > 0; n--) marks.set(r.u16(), until);
        break;
      }
      case EV.ITEM: { const id = r.u16(), w = r.u8(), x = r.pos(), y = r.pos(), z = r.pos(); r.u8(); r.u16(); items.add(id, w, x, y, z); break; }
      case EV.ITEM_GONE: items.remove(r.u16()); break;
      case EV.PROJ: {
        const id = r.u16(), owner = r.u16(), kind = r.u8();
        const g = { id, kind, x: r.f32(), y: r.f32(), z: r.f32(), vx: r.f32(), vy: r.f32(), vz: r.f32(), acc: 0, beep: 0 };
        projs.set(id, g); fx.projectile(id, kind, g.x, g.y, g.z);
        const w = { 0: 3, 2: 6, 3: 8 }[kind];
        if (owner !== myId && w) { sound.shot(w, g.x, g.y, g.z, false); fx.muzzle(g.x, g.y, g.z); }
        break;
      }
      case EV.PMOVE: {
        const g = projs.get(r.u16()), v = [r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32()];
        if (g) { [g.x, g.y, g.z, g.vx, g.vy, g.vz] = v; if (g.kind === 2) sound.sawBounce(g.x, g.y, g.z); }
        break;
      }
      case EV.PROJ_END: { const id = r.u16(); projs.delete(id); fx.removeProjectile(id); break; }
      case EV.HIT: {
        const id = r.u16(), dmg = r.u8(), f = r.u8(), x = r.pos(), y = r.pos(), z = r.pos();
        fx.hit(x, y, z, !!(f & 1)); ui.hitmarker(!!(f & 1), !!(f & 2), dmg);
        if (f & 2) sound.kill(); else sound.hit(!!(f & 1));
        break;
      }
      case EV.KILL: {
        const k = r.u16(), v = r.u16(), c = r.u8(), streak = r.u8(), head = !!(c & 128), cause = c & 127;
        const o = others.get(v), kr = roster.get(k), vr = roster.get(v);
        if (vr) vr.alive = false;
        if (o) { fx.death(o.x, o.y + 1, o.z, !!(vr && vr.bot)); others.delete(v); }
        const mine = v === myId ? 'death' : k === myId ? 'kill' : null;
        // Bei hunderten Bots nur zeigen, was einen selbst betrifft
        if (mine || roster.size < 40 || (kr && !kr.bot)) ui.feed({ killer: k === v ? null : nameOf(k), victim: nameOf(v), cause, head, mine, kTeam: teamOf(k), vTeam: teamOf(v) });
        if (k === myId && v !== myId && streak > 0 && streak % 5 === 0) ui.banner(streak + ' in Folge', null, 1600);
        if (v === myId) {
          alive = false; death = { by: k, killer: k === v ? null : nameOf(k), cause, at: performance.now(), pos: me ? [me.x, me.y, me.z] : [48, 5, 48] };
          sound.hurt();
        }
        break;
      }
      case EV.DMG: {
        const from = r.u16(), dmg = r.u8(), x = r.pos(); r.pos(); const z = r.pos();
        if (me) { if (from !== myId) ui.hurtFrom(from, x, z, dmg); fx.shake = Math.min(1, fx.shake + dmg / 250); }
        sound.hurt();
        break;
      }
      case EV.SPAWN: {
        const id = r.u16(); r.pos(); r.pos(); r.pos(); const yaw = r.ang();
        const rr = roster.get(id); if (rr) rr.alive = true;
        if (id === myId) { input.yaw = yaw; input.pitch = 0; fresh = true; }
        else others.delete(id);
        break;
      }
      default: return;
    }
  }
}

// ---------- Killcam ----------
function killcam(r) {
  if (alive) return;
  const k = r.u16(); r.u16(); const n = r.u8(), fr = [];
  for (let i = 0; i < n; i++) { const c = r.u8(), l = new Map(); for (let j = 0; j < c; j++) { const e = readEnt(r); l.set(e.id, e); } fr.push(l); }
  const from = fr.findIndex((f) => f.has(k));
  if (from < 0 || fr.length - from < 20) return;
  cam = { k, fr: fr.slice(Math.max(from, fr.length - 72)), t: 0, list: new Map(), yaw: null };
  ui.killcam(nameOf(k));
}
function playKillcam(dt) {
  cam.t += dt * 30;
  const i = Math.min(cam.fr.length - 2, Math.floor(cam.t)), f = Math.min(1, cam.t - i);
  const A = cam.fr[i], B = cam.fr[i + 1], a = A.get(cam.k), b = B.get(cam.k) || a;
  if (!a || cam.t > cam.fr.length + 8) { cam = null; ui.killcam(null); return null; }
  const list = [];
  for (const [id, p] of A) {
    if (id === cam.k) continue;
    const q = B.get(id) || p;
    let o = cam.list.get(id);
    if (!o) { const rr = roster.get(id); cam.list.set(id, o = { id, phase: 0, bot: rr ? rr.bot : true }); }
    const sp = Math.hypot(q.x - p.x, q.z - p.z) * 30;
    o.x = lerp(p.x, q.x, f); o.y = lerp(p.y, q.y, f); o.z = lerp(p.z, q.z, f); o.yaw = angLerp(p.yaw, q.yaw, f); o.pitch = p.pitch; o.fl = p.fl; o.w = p.w; dress(o); o.speed = sp; o.phase += sp * dt * 2.2;
    list.push(o);
  }
  return { list, x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) + ((a.fl & 4) ? MOVE.crouchEye : MOVE.eye), z: lerp(a.z, b.z, f), yaw: angLerp(a.yaw, b.yaw, f), pitch: lerp(a.pitch, b.pitch, f), w: a.w, who: roster.get(cam.k) };
}

// ---------- Zuschauen, wenn es in der Runde kein Zurück gibt ----------
let spec = null, specAt = 0, specBtn = 0, specName = null, promptText = null;
const saySpec = (n) => { if (n !== specName) ui.spectate(specName = n); };
const sayPrompt = (t) => { if (t !== promptText) ui.prompt(promptText = t); };
/* Im Team den Kameraden, sonst wer noch steht */
function specList() {
  const l = [...others.values()].filter((o) => roster.has(o.id)), f = l.filter((o) => friend(o.id));
  return (f.length ? f : l).sort((a, b) => a.id - b.id);
}
function specNext() {
  const now = performance.now();
  if (now - specAt < 200 || (death && now - death.at < 500)) return;
  specAt = now;
  if (cam) { cam = null; ui.killcam(null); return; }
  const l = specList(), i = l.findIndex((o) => spec && o.id === spec.id);
  if (l.length) spec = { id: l[(i + 1) % l.length].id };
}
/* Blick durch die Augen des anderen, leicht geglättet, weil Entferntes seltener kommt */
function spectate(dt, now, list) {
  if (canRespawn() || (death && now - death.at < 1600)) return null;
  let o = spec && others.get(spec.id);
  if (!o) {
    const l = specList(), k = !spec && death && l.find((x) => x.id === death.by);
    o = k || l[0]; if (!o) { saySpec(null); return null; }
    spec = { id: o.id };
  }
  ui.death(null); saySpec(nameOf(o.id));
  const eye = o.y + ((o.fl & 4) ? MOVE.crouchEye : MOVE.eye), k = Math.min(1, dt * 16);
  if (spec.x === undefined || Math.hypot(spec.x - o.x, spec.z - o.z) > 6) Object.assign(spec, { x: o.x, y: eye, z: o.z, yaw: o.yaw, pitch: o.pitch });
  spec.x = lerp(spec.x, o.x, k); spec.y = lerp(spec.y, eye, k); spec.z = lerp(spec.z, o.z, k); spec.yaw = angLerp(spec.yaw, o.yaw, k); spec.pitch = lerp(spec.pitch, o.pitch, k);
  return { ...spec, list: list.filter((x) => x !== o), w: o.w, who: roster.get(o.id) };
}

// ---------- Eigener Tick ----------
/* Leere Plätze gibt es nicht: das Mausrad springt weiter, eine Zifferntaste bleibt ohne Wirkung */
function skipEmpty() {
  const l = me.loadout, w = input.weapon;
  if (l[w] !== NONE) return;
  const d = performance.now() - input.wheelAt < 120 ? ((w - me.slot + 4) % 4 === 3 ? 3 : 1) : 0;
  let i = w; for (let k = 0; d && k < 4 && l[i] === NONE; k++) i = (i + d) % 4;
  input.weapon = l[i] === NONE ? me.slot : i;
}
const dir = [0, 0, 0], mv = new THREE.Vector3();
function step() {
  if (alive && me) skipEmpty();
  const s = input.sample();
  if (paused) { s.btn = 0; s.f = 0; s.s = 0; }
  if (!alive || !me) {
    const b = s.btn & (BTN.FIRE | BTN.JUMP);
    if (b && !specBtn && !canRespawn()) specNext();
    specBtn = b; return;
  }
  if (frozen()) { s.btn = 0; s.f = 0; s.s = 0; }
  const inp = quantize({ seq: ++seq, btn: s.btn, f: s.f, s: s.s, yaw: input.yaw, pitch: Math.max(-1.55, Math.min(1.55, input.pitch)), weapon: s.weapon, view: viewTick() });
  prev.x = me.x; prev.y = me.y; prev.z = me.z;
  const spread = spreadOf(me, inp), hx = me.vx, hz = me.vz;
  const f = stepPlayer(world, me, inp);
  if (me.y - prev.y > 0.2 && me.ground) { stepY -= me.y - prev.y; prev.y = me.y; }  // Stufe weich
  pending.push(inp); if (pending.length > 120) pending.shift();
  net.w.o = 0; net.send(writeInput(net.w, inp).done());

  const brk = inBreak();
  if ((f & 1) && !brk) shoot(inp, spread);
  if ((f & 2) && !brk) { vm.nade(); }
  if (f & 32) { sound.ability(me.char * 2, me.x, me.y, me.z, true); vm.ability(me.char * 2); }
  if (f & 64) { sound.ability(me.char * 2 + 1, me.x, me.y, me.z, true); vm.ability(me.char * 2 + 1); }
  if (f & 4) sound.jump();
  if (f & 16) {
    sound.slide(!!(f & 128)); fx.slide(me.x, me.y, me.z, me.vx, me.vz, f & 128 ? 0.4 : 0.15);
    if (f & 128) { eyeV -= 3.5; fx.shake = Math.max(fx.shake, 0.3); }
  } else if (f & 8) { sound.land(); stepY -= 0.12; }
  // Wie schnell dreht der Rutscher? Danach legt sich die Kamera in die Kurve
  const sp = Math.hypot(me.vx, me.vz), was = Math.hypot(hx, hz);
  const turn = me.slideT > 0 && sp > 3 && was > 3 ? Math.asin(Math.max(-1, Math.min(1, (hz * me.vx - hx * me.vz) / (sp * was)))) / DT : 0;
  curve += (turn - curve) * 0.15;
  if (me.reloadT > 0 && !reloadWas) sound.reload(me.cur);
  reloadWas = me.reloadT;
  if (me.ground && !me.slideT) {
    walk += Math.hypot(me.vx, me.vz) * DT;
    if (walk > 2.3) { walk = 0; if (!me.crouch) sound.step(me.x, me.y, me.z, true); }
  }
}
function shoot(inp, spread) {
  const wi = me.cur, w = WEAPONS[wi];
  vm.fire(wi); vm.muzzleWorld(mv);
  const ex = me.x, ey = me.y + eyeOf(me), ez = me.z;
  sound.shot(wi, ex, ey, ez, true);
  const kick = [0.007, 0.03, 0.045, 0.03, 0.006, 0.028, 0.018, 0.004, 0.012][wi] * (zoom > 0.5 ? 0.6 : 1);
  recoil += kick; recoilYaw += (Math.random() - 0.5) * kick * 0.6;
  if (w.kind === 'proj') return;
  for (let i = 0; i < w.pellets; i++) {
    shotDir(inp.yaw, inp.pitch, spread, inp.seq + myId, i, dir);
    const h = world.raycast(ex, ey, ez, dir[0], dir[1], dir[2], w.range);
    let t = h ? h.t : w.range, body = false;
    for (const o of others.values()) { if (friend(o.id)) continue; const b = rayBox(ex, ey, ez, dir, o.x - 0.36, o.y, o.z - 0.36, o.x + 0.36, o.y + 1.75, o.z + 0.36); if (b < t) { t = b; body = true; } }
    const x = ex + dir[0] * t, y = ey + dir[1] * t, z = ez + dir[2] * t;
    fx.tracer(mv.x, mv.y, mv.z, x, y, z, wi);
    if (h && !body) { fx.impact(x, y, z, h.nx, h.ny, h.nz, h.m); if (i === 0) sound.impact(h.m, x, y, z); }
  }
}

// ---------- Andere Spieler ----------
const drawList = [];
/* Kleidung und Lackierung stehen in der Spielerliste, nicht in jedem Snapshot */
function dress(o) {
  const r = roster.get(o.id);
  if (!r) return;
  o.team = r.team; o.bot = r.bot; o.char = r.char || 0; o.outfit = r.outfit || 0; o.skin = (r.skins && r.skins[o.w]) || 0;
}
function interpolate(dt) {
  const T = viewTick(), now = performance.now();
  drawList.length = 0;
  for (const o of others.values()) {
    const b = o.buf, last = b[b.length - 1];
    if (T - last.T > 40) { if (T - last.T > 120) others.delete(o.id); continue; }
    let i = b.length - 1;
    while (i > 0 && b[i].T > T) i--;
    const p = b[i], q = b[i + 1] || p;
    const f = q === p ? 0 : Math.max(0, Math.min(1, (T - p.T) / (q.T - p.T)));
    const span = (q.T - p.T) / TICK || 1;
    const sp = q === p ? o.speed * 0.9 : Math.hypot(q.x - p.x, q.z - p.z) / span;
    o.x = lerp(p.x, q.x, f); o.y = lerp(p.y, q.y, f); o.z = lerp(p.z, q.z, f);
    o.yaw = angLerp(p.yaw, q.yaw, f); o.pitch = lerp(p.pitch, q.pitch, f); o.fl = f > 0.5 ? q.fl : p.fl; o.w = f > 0.5 ? q.w : p.w;
    if (o.fl & 32) {
      if (q !== p) { o.vx = (q.x - p.x) / span; o.vz = (q.z - p.z) / span; }
      if (!o.slid) sound.slideOther(o.x, o.y, o.z);
      if (o.fl & 8) fx.slide(o.x, o.y, o.z, o.vx || 0, o.vz || 0, dt);
    }
    o.slid = !!(o.fl & 32);
    o.speed = Math.min(14, sp); o.phase += o.speed * dt * 2.2;
    dress(o);
    o.mark = (marks.get(o.id) || 0) > now;
    if ((o.fl & 2) && o.hook) fx.rope(o.id, o.x, o.y + 1.3, o.z, o.hook[0], o.hook[1], o.hook[2]); else if (o.hook && o.roped) fx.ropeEnd(o.id);
    o.roped = !!(o.fl & 2);
    if ((o.fl & 8) && !(o.fl & 4)) { o.stepD += o.speed * dt; if (o.stepD > 2.3) { o.stepD = 0; if (me && Math.abs(o.x - me.x) + Math.abs(o.z - me.z) < 22) sound.step(o.x, o.y, o.z, false); } }
    drawList.push(o);
  }
  return drawList;
}
function moveProjectiles(dt) {
  for (const g of projs.values()) {
    g.acc += dt;
    if (g.kind === 1) { while (g.acc >= DT) { g.acc -= DT; if (stepNade(world, g)) sound.nadeBounce(g.x, g.y, g.z); } }
    else if (g.kind === 3) {
      if (g.vx || g.vy || g.vz) { g.vy -= PROJ[3].gravity * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; }
      if ((g.beep -= dt) <= 0) { g.beep = 0.35; sound.stickyBeep(g.x, g.y, g.z); }
    } else { g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; }
    fx.moveProjectile(g.id, g.x, g.y, g.z, g.vx, g.vy, g.vz);
  }
}
let targetT = 0, itemT = 0;
function aimTarget(x, y, z, yaw, pitch) {
  shotDir(yaw, pitch, 0, 0, 0, dir);
  let best = 90, id = 0;
  for (const o of others.values()) { if (friend(o.id)) continue; const t = rayBox(x, y, z, dir, o.x - 0.4, o.y, o.z - 0.4, o.x + 0.4, o.y + 1.8, o.z + 0.4); if (t < best) { best = t; id = o.id; } }
  while (smokes.length && smokes[0].until < performance.now()) smokes.shift();
  for (const s of smokes) {
    const t = Math.max(0, Math.min(best, (s.x - x) * dir[0] + (s.y - y) * dir[1] + (s.z - z) * dir[2]));
    if ((x + dir[0] * t - s.x) ** 2 + (y + dir[1] * t - s.y) ** 2 + (z + dir[2] * t - s.z) ** 2 < SMOKE.radius ** 2) id = 0;
  }
  if (id) { const h = world.raycast(x, y, z, dir[0], dir[1], dir[2], best); if (h && h.t < best) id = 0; }
  ui.target(id ? nameOf(id) : null);
}

// ---------- Bildschleife ----------
let ownRope = false, eyeV = 0, curve = 0, lean = 0, rush = 0;
const palList = [];
let menuCam = null, lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.0001, (now - lastT) / 1000)); lastT = now;
  frames++; secT += dt;
  if (secT >= 1) { fps = frames / secT; frames = 0; if (net) { kbIn = net.bytesIn / 1024 / secT; net.bytesIn = 0; if (state === 'play') net.ping(); } secT = 0; }
  // Kommt beim Verbinden 12 s lang nichts, neu versuchen statt ewig warten
  if (state === 'connecting' && net && net.silence() > 12000) net.drop();
  if (state !== 'play' || !world) { menuFrame(dt, now); return; }

  acc = Math.min(acc + dt, 0.2);
  if (lineHung(now)) { acc = 0; if (!net) return; }
  while (acc >= DT) { acc -= DT; step(); }
  const a = acc / DT;
  const list = interpolate(dt);
  moveProjectiles(dt);

  const k = Math.exp(-dt * 12);
  err.x *= k; err.y *= k; err.z *= k; stepY *= Math.exp(-dt * 14);
  recoil *= Math.exp(-dt * 9); recoilYaw *= Math.exp(-dt * 9);
  const w = me ? WEAPONS[me.cur] : WEAPONS[0];
  const wantZoom = alive && me && !me.reloadT && lastBtnZoom() ? 1 : 0;
  zoom += (wantZoom - zoom) * Math.min(1, dt * 14);
  const zf = lerp(1, w.zoom, zoom); input.zoomSens = zf;
  // Kamera im Rutschen: fällt gefedert, legt sich in die Kurve, wird mit dem Tempo weiter
  const own = alive && me, speed = own ? Math.hypot(me.vx, me.vz) : 0, sliding = !!own && me.slideT > 0;
  lean += ((sliding && ui.settings.camRoll !== false ? 0.018 + Math.max(-0.09, Math.min(0.09, curve * 0.045)) : 0) - lean) * Math.min(1, dt * 10);
  rush += ((own ? Math.max(0, Math.min(1, (speed - 7.8) / 7)) : 0) - rush) * Math.min(1, dt * (sliding ? 14 : 5));
  const fov = (ui.settings.fov + rush * 11 * (1 - zoom)) * zf;

  let cx, cy, cz, yaw, pitch, roll = 0, actorsList = list;
  const kc = alive ? null : (cam && playKillcam(dt)) || spectate(dt, now, list);
  if (alive && me) {
    for (let t = dt; t > 0; t -= 0.008) { const h = Math.min(t, 0.008); eyeV += ((eyeOf(me) - eyeH) * 420 - eyeV * (sliding ? 25 : 34)) * h; eyeH += eyeV * h; }
    cx = lerp(prev.x, me.x, a) + err.x; cy = lerp(prev.y, me.y, a) + err.y + eyeH + stepY; cz = lerp(prev.z, me.z, a) + err.z;
    yaw = input.yaw + recoilYaw; pitch = Math.max(-1.55, Math.min(1.55, input.pitch + recoil)); roll = lean;
  } else if (kc) {
    cx = kc.x; cy = kc.y; cz = kc.z; yaw = kc.yaw; pitch = kc.pitch; actorsList = kc.list;
  } else {
    // kurz über der Unfallstelle schweben
    const p = death ? death.pos : [48, 8, 48], t = death ? Math.min(1.5, (now - death.at) / 1000) : 0;
    cx = p[0]; cy = p[1] + 1.6 + t * 1.6; cz = p[2]; yaw = input.yaw; pitch = -0.35 - t * 0.3;
  }
  const sh = fx.shake * fx.shake * 0.05;
  view.setCamera(cx, cy, cz, yaw + (Math.random() - 0.5) * sh, pitch + (Math.random() - 0.5) * sh, fov, roll + (Math.random() - 0.5) * sh);
  sound.setListener(cx, cy, cz, yaw);
  actors.update(dt, actorsList);
  items.update(dt);
  palList.length = 0;
  if (!cam && teamOf(myId) >= 0) for (const o of actorsList) if (friend(o.id)) palList.push({ id: o.id, name: nameOf(o.id), team: o.team, x: o.x, y: o.y, z: o.z });
  tags.update(palList);
  sound.slideLoop(sliding && me.air < 8 && !paused ? speed : 0);
  if (sliding && me.ground) fx.slide(me.x, me.y, me.z, me.vx, me.vz, dt);
  countdown();
  if (me && alive && me.hookT > 0) {
    const c = Math.cos(yaw), n = Math.sin(yaw);
    fx.rope(myId, cx - c * 0.3 - n * 0.6, cy - 0.2, cz + n * 0.3 - c * 0.6, me.hx, me.hy, me.hz); ownRope = true;
  } else if (ownRope) { fx.ropeEnd(myId); ownRope = false; }
  bodies.update(viewTick(), dt);
  fx.update(dt);
  vm.update(dt, {
    weapon: kc ? kc.w : me ? me.cur : 0, ...worn(kc ? kc.who : roster.get(myId), kc ? kc.w : me ? me.cur : 0), hook: !kc && !!(me && me.hookT), zoom: kc ? 0 : zoom, reload: me && me.reloadT ? 1 - me.reloadT / w.reload : 0, speed: kc ? 0 : speed,
    ground: !me || me.ground, crouch: !!(me && me.crouch), slide: !kc && sliding, lean, dyaw: input.yaw - lastYaw, dpitch: input.pitch - lastPitch, visible: (alive && !!me) || !!kc,
  });
  lastYaw = input.yaw; lastPitch = input.pitch;
  view.render(dt);
  hudFrame(now, dt, w, cx, cy, cz);
}
const worn = (r, w) => ({ char: (r && r.char) || 0, outfit: (r && r.outfit) || 0, skin: (r && r.skins && r.skins[w]) || 0 });
const lastBtnZoom = () => pending.length > 0 && (pending[pending.length - 1].btn & BTN.ZOOM) !== 0;

function hudFrame(now, dt, w, cx, cy, cz) {
  if (me) {
    const c = CHARS[me.char];
    ui.self({
      hp, shield: me.shield, slot: me.slot, loadout: me.loadout, ammo: me.ammo, reserve: me.reserve, mag: w.mag, reload: me.reloadT ? 1 - me.reloadT / w.reload : 0,
      nade: 1 - me.nadeCd / NADE.cd, alive, char: me.char, abCd: 1 - me.abCd / c.e.cd, abSec: me.abCd / TICK, ult: me.ult, ultMax: c.x.cost, haste: me.haste > 0,
    });
    ui.aimHurt(input.yaw, me.x, me.z);
  }
  const px = me ? spreadOf(me, { btn: zoom > 0.5 ? BTN.ZOOM : 0 }) * innerHeight / (2 * Math.tan(ui.settings.fov * Math.PI / 360)) : 0;
  ui.crosshair({ spread: Math.min(90, px + recoil * 200), zoom, sniper: !!me && me.cur === 2, hidden: !alive });
  if ((targetT -= dt) <= 0) { targetT = 0.07; if (alive && me) aimTarget(cx, cy, cz, input.yaw, input.pitch); else ui.target(null); }
  if (match) ui.timer(match.end ? Math.max(0, Math.ceil((match.end - serverTick()) / TICK)) : 0, inBreak());
  // In Runden kommt niemand zurück: seconds = null, nach kurzer Zeit wird zugeschaut
  if (!alive && death && !specName) ui.death({ killer: death.killer, cause: death.cause, seconds: canRespawn() ? Math.max(0, 3.5 - (now - death.at) / 1000) : null });
  if ((showScore || (match && match.phase === 'end')) && (scoreT -= dt) <= 0) {
    scoreT = 0.5;
    ui.score(ranking().slice(0, 40).map((r) => ({ name: r.name, k: r.k, d: r.d, bot: r.bot, me: r.id === myId, team: r.team, wins: r.wins, alive: r.alive })), true);
  }
  if ((itemT -= dt) <= 0) {
    itemT = 0.1;
    const i = alive && me && !inBreak() && room && room.rules.weapons === 'map' && !me.loadout.includes(NONE) ? items.near(me.x, me.y, me.z) : null;
    sayPrompt(i && !me.loadout.includes(i.w) ? (me.loadout[me.slot] === HAMMER ? 'Zum Tauschen erst eine andere Waffe ziehen' : `F  ${WEAPONS[i.w].name} aufheben`) : null);
  }
  if (lastStats) { ui.stats(lastStats, { ping: Math.round(ping), gaps: gaps.length, kbIn, fps, local: !!job && !!job.offline }); lastStats = null; }
}

/* Hinter dem Menü: langsame Runde um ein frisch gebautes Viertel */
function menuFrame(dt, now) {
  if (!menuCam) {
    menuCam = { t: Math.random() * 6, w: generate((Math.random() * 1e9) | 0) };
    world = menuCam.w; fx.clear(); view.setWorld(world); view.showViewmodel = false;
  }
  menuCam.t += dt * 0.045;
  const r = 47, x = 48 + Math.cos(menuCam.t) * r, z = 48 + Math.sin(menuCam.t) * r;
  view.setCamera(x, 21, z, Math.atan2(x - 48, z - 48) + 0.28, -0.3, 62, 0);
  actors.update(dt, []); fx.update(dt);
  vm.update(dt, { weapon: 0, skin: 0, char: 0, outfit: 0, hook: false, zoom: 0, reload: 0, speed: 0, ground: true, crouch: false, slide: false, dyaw: 0, dpitch: 0, visible: false });
  view.render(dt);
  if (state === 'menu' && now - statusTimer > 15000 && !document.hidden) { statusTimer = now; if (serverUrl) checkServer(false); }
}

ui.menu(true);
loadUser();
if (auth()) auth().onChange(() => setTimeout(loadUser, 0));
checkServer(true);
requestAnimationFrame(frame);
