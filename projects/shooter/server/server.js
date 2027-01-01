/* Bruchbude-Server: nimmt Verbindungen an, prüft das Login und reicht alles
   an die Arena-Threads weiter. Gespielt wird in arena-worker.js. */
import http from 'node:http';
import { randomInt } from 'node:crypto';
import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Worker } from 'node:worker_threads';
import { WebSocketServer } from 'ws';
import { PROTO_VERSION } from '../shared/const.js';
import { C, S } from '../shared/proto.js';
import { verify, rewards, DEV_AUTH } from './auth.js';
import { Stats } from './stats.js';
import { Economy } from './economy.js';
import { BOXES } from '../shared/skins.js';
import { modeOf, cleanRules, slotsOf } from '../shared/modes.js';

const num = (k, d) => { const v = Number(process.env[k]); return process.env[k] && Number.isFinite(v) ? v : d; };
const list = (k, d = '') => (process.env[k] ?? d).split(',').map((s) => s.trim()).filter(Boolean);
const PORT = num('PORT', 8090);
const NAME = process.env.SERVER_NAME || 'Bruchbude';
const MAX_HUMANS = num('MAX_HUMANS', 64);
const CONN_PER_MIN = num('CONN_PER_MIN', 60);
const MAX_CONNS = num('MAX_CONNS', 300);
const IDLE_MS = num('IDLE_MS', 60000);
const ORIGINS = list('ORIGINS', 'https://aenesche.de,https://www.aenesche.de');
const BANNED = new Set(list('BANNED_UIDS'));
const MAX_ROOMS = num('MAX_ROOMS', 10);          // jeder Raum ist ein eigener Thread
const CHAOS = { bots: num('CHAOS_BOTS', 200), maxBots: num('CHAOS_MAX_BOTS', 500) };
const stats = new Stats(process.env.DATA_DIR || '/data');
const economy = new Economy(process.env.DATA_DIR || '/data');

const conns = new Map();   // id -> { ws, mode, uid, ... }
const arenas = new Map();  // Raum-Kennung -> { id, mode, rules, code, name, slots, worker, conns:Set, perf, emptySince }
let nextId = 1, nextRoom = 1;
const count = { inMsgs: 0, outMsgs: 0, outBytes: 0 };
let rates = { inMsgs: 0, outMsgs: 0, outKB: 0 };
let stopping = false;

/* ---------- Räume ---------- */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';    // ohne I und O, die verliest man
function newCode() {
  let c;
  do c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while ([...arenas.values()].some((a) => a.code === c));
  return c;
}
const free = (a) => a.conns.size < a.slots;
/* Schnellspiel: der vollste Raum mit Platz, sonst ein neuer. null = alles belegt */
function quickRoom(mode) {
  const l = [...arenas.values()].filter((a) => a.mode === mode && free(a)).sort((a, b) => b.conns.size - a.conns.size);
  return l[0] || (mode === 'chaos' && [...arenas.values()].some((a) => a.mode === 'chaos') ? null : openRoom({ mode, rules: modeOf(mode).rules }));
}
function closeRoom(a) {
  arenas.delete(a.id);
  a.worker.terminate();
  console.log(`Raum ${a.id} schläft (niemand da)`);
}
function openRoom({ mode, rules, code = null, host = null }) {
  if (arenas.size >= MAX_ROOMS) {
    const idle = [...arenas.values()].filter((a) => !a.conns.size).sort((a, b) => a.emptySince - b.emptySince)[0];
    if (!idle) return null;
    closeRoom(idle);
  }
  const id = `${mode}-${nextRoom++}`;
  const worker = new Worker(new URL('./arena-worker.js', import.meta.url), { workerData: { mode, rules: mode === 'custom' ? rules : null, code, hostUid: host?.uid, ...(mode === 'chaos' ? CHAOS : {}) } });
  const a = { id, mode, rules, code, name: host?.name || null, slots: Math.min(MAX_HUMANS, slotsOf(rules)), worker, conns: new Set(), perf: null, emptySince: Date.now() };
  arenas.set(id, a);
  worker.on('message', (m) => {
    if (m.t === 'out') {
      // Alles aus einem Tick in möglichst wenigen Paketen, das schont WLAN und Tunnel
      const socks = new Set();
      for (let i = 0; i < m.out.length; i += 3) {
        const s = conns.get(m.out[i])?.ws._socket;
        if (s && !socks.has(s)) { socks.add(s); s.cork(); }
        deliver(m.out[i], m.out[i + 1], m.out[i + 2]);
      }
      for (const s of socks) s.uncork();
    } else if (m.t === 'stat') { if (mode !== 'custom') { stats.add(m.s); earn(a, m.s); } }
    else if (m.t === 'perf') a.perf = m;
  });
  const gone = (why) => {
    if (arenas.get(id) !== a) return;
    arenas.delete(id);
    console.error(`Raum ${id} abgestürzt:`, why);
    for (const id of [...a.conns]) fail(conns.get(id), 'busy', 'Die Arena ist abgestürzt und startet neu.');
  };
  worker.on('error', (e) => gone(e?.stack || e));
  worker.on('exit', (code) => gone('Exit ' + code));
  console.log(`Raum ${id} gestartet`);
  return a;
}

/* Münzen gutschreiben und dem Spieler gesammelt melden (höchstens einmal pro Sekunde) */
const WHY = ['kill', 'round', 'win'];
function earn(a, s) {
  const { add, why } = economy.reward(s);
  if (!add) return;
  for (const id of a.conns) {
    const c = conns.get(id);
    if (c?.uid !== s.uid) continue;
    c.earned = { add: (c.earned?.add || 0) + add, why: WHY[Math.max(WHY.indexOf(why), WHY.indexOf(c.earned?.why))] };
    break;
  }
}
setInterval(() => {
  for (const c of conns.values()) {
    if (!c.earned || c.ws.readyState !== 1) continue;
    c.ws.send(JSON.stringify({ t: 'coins', add: c.earned.add, coins: economy.get(c.uid).coins, why: c.earned.why }));
    c.earned = null;
  }
}, 1000);

function deliver(id, data, droppable) {
  const c = conns.get(id);
  if (!c || c.ws.readyState !== 1) return;
  const backlog = c.ws.bufferedAmount;
  if (backlog > 8e6) { c.ws.terminate(); return; }
  if (droppable && backlog > 64e3) return;
  // Hängt die Leitung, stauen sich sonst veraltete Bilder im Tunnel. Dann nur noch 3 pro Sekunde.
  if (droppable && c.ack !== null && (data[0] === S.SNAP || data[0] === S.BODIES)) {
    const tick = new DataView(data.buffer, data.byteOffset).getUint32(1, true);
    if (tick - c.ack > 90) { if (tick !== c.probe && tick - c.probe < 20) return; c.probe = tick; }
  }
  c.ws.send(data);
  count.outMsgs++; count.outBytes += data.length;
}

/* Längster Aussetzer des Servers in der letzten Minute, in ms */
const delay = monitorEventLoopDelay({ resolution: 10 }), hangs = [];
delay.enable();
setInterval(() => { hangs.push(delay.max / 1e6 - 10); delay.reset(); if (hangs.length > 30) hangs.shift(); }, 2000).unref();

/* ---------- HTTP ---------- */
const round = (v) => Math.round(v * 10) / 10;
const machine = () => ({
  rssMB: Math.round(process.memoryUsage.rss() / 1048576), ramTotalMB: Math.round(os.totalmem() / 1048576),
  hang: Math.round(Math.max(0, ...hangs)), cores: os.cpus().length, load: Math.round(os.loadavg()[0] * 100) / 100,
});
function status() {
  const list = [...arenas.values()].map((a) => ({
    room: a.id, mode: a.mode, code: a.code, open: free(a), name: a.name, humans: a.conns.size, slots: a.slots, bots: a.perf?.bots ?? 0,
    rules: a.rules, phase: a.perf?.phase ?? 'wait', tickMs: a.perf?.tickMs ?? 0, tickMax: a.perf?.tickMax ?? 0,
  }));
  return {
    ok: true, version: PROTO_VERSION, name: NAME, uptime: Math.round(process.uptime()), arenas: list,
    players: list.reduce((n, a) => n + a.humans, 0), ...machine(),
    msgsPerSec: rates.inMsgs + rates.outMsgs, kbPerSec: rates.outKB,
  };
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function page() {
  const s = status();
  const rows = s.arenas.map((a) => `<tr><td>${esc(modeOf(a.mode).name)}${a.code ? ' ' + a.code : ''}<td>${a.humans}<td>${a.bots}<td>${a.tickMs} ms<td>${a.tickMax} ms`).join('')
    || '<tr><td colspan=5>Gerade ist kein Raum offen. Er startet beim ersten Spieler.';
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5">
<title>${esc(s.name)} - Server</title><style>body{background:#0c0c0f;color:#ececf1;font:16px/1.5 system-ui;max-width:640px;margin:48px auto;padding:0 20px}
h1{margin:0 0 4px}p{color:#9a9aa6}table{border-collapse:collapse;width:100%;margin:24px 0}td,th{text-align:left;padding:8px;border-bottom:1px solid #2a2a32}a{color:#ffc83d}</style>
<h1>${esc(s.name)} läuft</h1><p>Seit ${Math.floor(s.uptime / 3600)} h ${Math.floor(s.uptime / 60) % 60} min. ${s.rssMB} von ${s.ramTotalMB} MB RAM, ${s.cores} Kerne, Last ${s.load}, längster Aussetzer in der letzten Minute ${s.hang} ms, ${s.msgsPerSec} Nachrichten/s, ${s.kbPerSec} KB/s.</p>
<table><tr><th>Raum<th>Spieler<th>Bots<th>Tick<th>Spitze</tr>${rows}</table><a href="https://aenesche.de/projects/shooter/">Zum Spiel</a></html>`;
}
/* ---------- Konto: /me, /open, /equip, /gifts ---------- */
const API = { '/me': 'GET', '/open': 'POST', '/equip': 'POST', '/gifts': 'POST' };
const apiHits = new Map();
setInterval(() => apiHits.clear(), 60000).unref();
const tooMany = (key, max) => { const n = (apiHits.get(key) || 0) + 1; apiHits.set(key, n); return n > max; };

function readBody(req) {
  return new Promise((ok, no) => {
    let size = 0; const parts = [];
    req.on('data', (d) => { size += d.length; if (size > 2048) { req.pause(); no(new Error('zu groß')); } else parts.push(d); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString())); } catch (e) { no(e); } });
    req.on('error', no); req.on('aborted', () => no(new Error('abgebrochen')));
  });
}

async function api(path, req, res) {
  const origin = req.headers.origin;
  const head = { Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json' };
  if (origin && originOk(origin)) head['Access-Control-Allow-Origin'] = origin;
  const send = (code, obj) => { if (code >= 400 && req.method === 'POST') head.Connection = 'close'; res.writeHead(code, head); res.end(obj ? JSON.stringify(obj) : undefined); };
  const err = (code, id, msg) => send(code, { error: id, msg });
  if (origin && !originOk(origin)) return err(403, 'origin', 'Von dieser Seite aus nicht erlaubt.');
  if (req.method === 'OPTIONS') {
    Object.assign(head, { 'Access-Control-Allow-Methods': API[path], 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '3600' });
    return send(204);
  }
  if (req.method !== API[path]) return err(405, 'method', 'Falsche Anfrage.');
  const busy = () => err(429, 'busy', 'Etwas langsamer bitte. Versuch es in einer Minute nochmal.');
  if (tooMany('ip:' + clientIp(req), 240)) return busy();
  const token = (/^Bearer (\S+)$/i.exec(req.headers.authorization || '') || [])[1];
  let user;
  try { user = await verify(token); } catch (e) {
    console.error('Konto, Login nicht prüfbar:', e.message);
    return err(503, 'auth_down', 'Das Login konnte gerade nicht geprüft werden.');
  }
  if (!user) return err(401, 'auth', 'Dein Login ist abgelaufen. Melde dich neu an.');
  if (BANNED.has(user.uid)) return err(403, 'banned', 'Dieser Account ist gesperrt.');
  if (tooMany('uid:' + user.uid, 90)) return busy();
  if (!economy.ok) return err(503, 'store', 'Die Konten sind gerade nicht verfügbar.');
  if (path === '/me') return send(200, { name: user.name, ...economy.view(user.uid), ...stats.of(user.uid) });
  let body;
  try { body = await readBody(req); } catch { return err(400, 'bad', 'Die Anfrage war unlesbar.'); }
  if (path === '/gifts') {
    // Erst gutschreiben und sichern, dann als abgeholt melden. Geht das Melden schief, zählt es beim nächsten Mal nicht doppelt.
    let list, fresh;
    try { list = await rewards('rewards_pending', token); } catch (e) {
      console.error('Rewards nicht abrufbar:', e.message);
      return err(503, 'gifts', 'Die Geschenke sind gerade nicht erreichbar.');
    }
    fresh = economy.gift(user.uid, list);
    if (list.length) await rewards('rewards_claim', token, { p_ids: list.map((r) => r.id) }).catch((e) => console.error('Rewards nicht gemeldet:', e.message));
    return send(200, { gifts: fresh, free: economy.view(user.uid).free });
  }
  if (path === '/open') {
    if (!BOXES.some((b) => b.id === body?.box)) return err(400, 'bad', 'Diese Kiste gibt es nicht.');
    const r = economy.open(user.uid, body.box);
    return r ? send(200, r) : err(402, 'coins', 'Dafür reichen deine Münzen nicht.');
  }
  if (!body?.look || typeof body.look !== 'object') return err(400, 'bad', 'Es fehlt die Ausrüstung.');
  const look = economy.equip(user.uid, body.look);
  for (const c of conns.values()) if (c.arena && c.uid === user.uid) c.arena.worker.postMessage({ t: 'look', id: c.id, look });
  send(200, { look });
}

const server = http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (Object.hasOwn(API, path)) {
    api(path, req, res).catch((e) => { console.error('Konto:', e.message); if (!res.headersSent) res.writeHead(500); res.end(); });
    return;
  }
  const head = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const send = (code, type, body) => { res.writeHead(code, { ...head, 'Content-Type': type }); res.end(req.method === 'HEAD' ? undefined : body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Nur GET');
  if (path === '/') return send(200, 'text/html; charset=utf-8', page());
  if (path === '/status') return send(200, 'application/json', JSON.stringify(status()));
  if (path === '/top') return send(200, 'application/json', JSON.stringify(stats.top()));
  send(404, 'text/plain', 'Nicht gefunden');
});
server.headersTimeout = 10000; server.requestTimeout = 15000;

/* ---------- WebSocket ---------- */
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4096 });
const perIp = new Map();
setInterval(() => perIp.clear(), 60000).unref();

function clientIp(req) {
  const peer = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  // Nur dem eigenen Proxy glauben (localhost oder Docker-Bridge). Der letzte Eintrag stammt von ihm.
  if (/^(127\.|::1$|172\.(1[6-9]|2\d|3[01])\.)/.test(peer)) {
    const f = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    if (f) return f.slice(0, 64);
  }
  return peer;
}
const originOk = (o) => (o ? ORIGINS.includes(o) || /^http:\/\/localhost(:\d+)?$/.test(o) : DEV_AUTH);

server.on('upgrade', (req, sock, head) => {
  const deny = (line) => { sock.on('error', () => {}); sock.end(`HTTP/1.1 ${line}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
  if (stopping) return deny('503 Service Unavailable');
  if (req.url.split('?')[0] !== '/ws') return deny('404 Not Found');
  if (!originOk(req.headers.origin)) return deny('403 Forbidden');
  const ip = clientIp(req), n = (perIp.get(ip) || 0) + 1;
  perIp.set(ip, n);
  if (n > CONN_PER_MIN) return deny('429 Too Many Requests');
  if (wss.clients.size >= MAX_CONNS) return deny('503 Service Unavailable');
  wss.handleUpgrade(req, sock, head, onConnect);
});

function fail(c, code, msg) {
  if (!c || c.failed) return;
  c.failed = true;
  detach(c);
  if (c.ws.readyState === 1) {
    c.ws.send(JSON.stringify({ t: 'error', code, msg }));
    c.ws.close(4000, code);
    setTimeout(() => c.ws.terminate(), 3000).unref();
  }
}
function detach(c) {
  clearTimeout(c.timer);
  conns.delete(c.id);
  const a = c.arena;
  if (!a) return;
  c.arena = null;
  a.conns.delete(c.id);
  a.worker.postMessage({ t: 'leave', id: c.id });
  if (!a.conns.size) a.emptySince = Date.now();
}

/* Nach einem Hänger der Leitung kommt alles Aufgestaute auf einmal an. Das ist kein
   Angriff: Überzähliges fällt weg, erst bei Dauerfeuer ist Schluss. */
const BURST = 1500;
function onConnect(ws) {
  const c = { id: nextId++, ws, arena: null, uid: null, state: 'new', budget: BURST, dropped: 0, ack: null, probe: 0, last: Date.now(), alive: true, failed: false };
  conns.set(c.id, c);
  ws.conn = c;
  c.timer = setTimeout(() => fail(c, 'auth', 'Keine Anmeldung erhalten.'), 10000);
  ws.on('pong', () => { c.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => detach(c));
  ws.on('message', (data, binary) => {
    if (c.failed) return;
    const now = Date.now();
    c.budget = Math.min(BURST, c.budget + (now - c.last) * 0.15); c.last = now;
    if (c.budget < 1) { if (++c.dropped > 5000) fail(c, 'busy', 'Zu viele Nachrichten.'); return; }
    c.budget--;
    if (c.budget > BURST / 2) c.dropped = 0;
    count.inMsgs++;
    if (binary) {
      if (data[0] === C.ACK) { if (data.length === 5) c.ack = data.readUInt32LE(1); return; }
      if (c.arena) c.arena.worker.postMessage({ t: 'in', id: c.id, data: new Uint8Array(data) });
      return;
    }
    if (c.state !== 'new') return;
    c.state = 'joining';
    join(c, data.toString()).catch((e) => {
      console.error('Beitritt fehlgeschlagen:', e.message);
      fail(c, 'busy', 'Das Login konnte gerade nicht geprüft werden. Versuch es gleich nochmal.');
    });
  });
}

async function join(c, text) {
  let m = null;
  try { m = JSON.parse(text); } catch { /* unten */ }
  if (m?.t !== 'join') return fail(c, 'version', 'Unbekannte Anfrage. Lade die Seite neu.');
  if (m.v !== PROTO_VERSION) return fail(c, 'version', 'Spiel und Server haben verschiedene Versionen. Lade die Seite neu oder aktualisiere den Server.');
  if (typeof m.mode !== 'string' || !modeOf(m.mode)) return fail(c, 'version', 'Diesen Modus kennt der Server nicht. Lade die Seite neu.');
  const user = await verify(m.token);
  if (c.failed || c.ws.readyState !== 1) return;
  if (!user) return fail(c, 'auth', 'Dein Login ist abgelaufen. Melde dich neu an.');
  if (BANNED.has(user.uid)) return fail(c, 'banned', 'Dieser Account ist gesperrt.');
  // Bis hier kein await mehr: ab jetzt läuft alles am Stück
  let a;
  if (m.mode === 'custom' && m.room !== undefined) {
    const code = String(m.room).trim().toUpperCase().slice(0, 8);
    // Codes durchprobieren soll sich nicht lohnen
    if (tooMany('code:' + user.uid, 30)) return fail(c, 'busy', 'Zu viele Versuche. Warte eine Minute.');
    a = [...arenas.values()].find((x) => x.code === code);
    if (!a) return fail(c, 'room', 'Diesen Raum gibt es nicht (mehr).');
  }
  // Pro Account eine Verbindung, die neue gewinnt. Erst danach zählen, damit der eigene Platz frei ist.
  for (const o of [...conns.values()]) if (o !== c && o.arena && o.uid === user.uid) fail(o, 'replaced', 'Du spielst jetzt in einem anderen Fenster.');
  if (a) { if (!free(a)) return fail(c, 'full', 'Dieser Raum ist voll.'); }
  else if (m.mode === 'custom') {
    if (tooMany('raum:' + user.uid, 6)) return fail(c, 'busy', 'Du hast gerade sehr viele Räume geöffnet. Warte eine Minute.');
    a = openRoom({ mode: 'custom', rules: cleanRules(m.rules), code: newCode(), host: user });
  } else a = quickRoom(m.mode);
  if (!a) return fail(c, 'full', 'Gerade sind alle Räume belegt. Versuch es gleich nochmal.');
  clearTimeout(c.timer);
  c.uid = user.uid; c.state = 'in'; c.arena = a;
  a.conns.add(c.id);
  a.worker.postMessage({ t: 'join', id: c.id, user: { ...user, look: economy.look(user.uid) } });
}

/* ---------- Takte ---------- */
let lastRate = performance.now();
setInterval(() => {
  const now = performance.now(), f = 1000 / (now - lastRate); lastRate = now;
  rates = { inMsgs: Math.round(count.inMsgs * f), outMsgs: Math.round(count.outMsgs * f), outKB: round(count.outBytes * f / 1024) };
  count.inMsgs = count.outMsgs = count.outBytes = 0;
}, 1000);
setInterval(() => {
  const mach = machine(), now = Date.now();
  for (const a of arenas.values()) {
    if (a.conns.size) {
      const { tickMs = 0, tickP99 = 0, tickMax = 0, hz = 0, humans = a.conns.size, bots = 0 } = a.perf || {};
      a.worker.postMessage({ t: 'json', obj: { t: 'stats', tickMs, tickP99, tickMax, hz, humans, bots, ...mach, ...rates } });
    } else if (now - a.emptySince > IDLE_MS) {
      closeRoom(a);
    }
  }
}, 500);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.conn.alive) { ws.terminate(); continue; }
    ws.conn.alive = false; ws.ping();
  }
}, 20000);

function stop() {
  if (stopping) return;
  stopping = true;
  for (const c of [...conns.values()]) fail(c, 'busy', 'Der Server startet neu.');
  stats.save(); economy.save();
  setTimeout(() => process.exit(0), 400);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

server.listen(PORT, () => console.log(`${NAME} hört auf Port ${PORT}${DEV_AUTH ? ' (TESTLOGIN AKTIV)' : ''}`));
