import * as THREE from './three.js';
import { MAP, PHASE, PIECES, DUMMY_BASE, pieceById, MACHINES, SHOP, CRAFT, CHEAT, TOOLS } from './data.js';
import { createMachines } from './machines.js';
import { createWorld } from './world.js';
import { createPieces } from './pieces.js';
import { createPlayer } from './player.js';
import { createBuilder } from './build.js';
import { createCombat } from './combat.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';

// ---------- Grundgerüst ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 700);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const hud = createHud();
const audio = createAudio();
const world = createWorld(scene);
const pieces = createPieces(scene);
const player = createPlayer(camera, world.ground);
const builder = createBuilder(scene, pieces, world);
const combat = createCombat(scene, world, pieces, hud, audio);
const machines = createMachines(scene, world, pieces, combat, audio);

// Dummy-Basis des Gegners (gespiegelt auf z < 0)
for (const e of DUMMY_BASE) {
  const def = pieceById[e.id];
  const z = -e.z;
  pieces.add(def, e.x, e.y ?? world.ground(e.x, z), z, e.rot ?? 0, 'enemy');
}

// ---------- Spielzustand ----------
const game = { phase: 'prep', time: PHASE.prepSeconds, startCoins: PHASE.startCoins, paused: true, over: false, mouseDown: false, rmb: false, fallbackLook: false,
  buildMode: false, menu: false, plans: new Set() };
const inv = combat.inv, cst = combat.state;
const MAT_NAMES = { wood: 'Holz', stone: 'Stein', iron: 'Eisen', sulfur: 'Schwefel' };
const fmtCost = c => Object.entries(c).map(([k, v]) => `${v} ${MAT_NAMES[k]}`).join(', ');
const missing = c => Object.entries(c).filter(([k, v]) => (inv[k] || 0) < v).map(([k, v]) => `${v - (inv[k] || 0)} ${MAT_NAMES[k]}`).join(', ');
const pay = c => { for (const [k, v] of Object.entries(c)) inv[k] -= v; };
let palCache = { key: null, list: [] };
const machinePalette = () => {
  const key = [...game.plans].sort().join();
  if (palCache.key !== key) palCache = { key, list: MACHINES.filter(m => game.plans.has(m.id)) };
  return palCache.list;
};

function startBattle(auto) {
  if (game.phase !== 'prep') return;
  if (!pieces.core('me')) {
    if (!auto) return hud.toast('Platziere zuerst dein Kerngebäude (Taste K)');
    pieces.add(pieceById.core, 0, world.ground(0, 34), 34, 0, 'me');
    hud.toast('Zeit um - Kerngebäude wurde automatisch gesetzt');
  }
  const lost = game.startCoins;
  game.startCoins = 0;
  game.phase = 'battle'; game.time = 0;
  builder.hideAll();
  world.sinkWall(PHASE.wallSinkSeconds);
  audio.wallRumble(PHASE.wallSinkSeconds);
  hud.toast(lost > 0 ? `Kampf! ${lost} Start-Coins verfallen` : 'Kampf! Die Mauer versinkt');
}

// ---------- Shop & Herstellen (Menü mit Tab, Bedienung per Taste) ----------
const menuEl = hud.el('menu');
function owned(it) {
  const g = it.give;
  if (g.tool) return cst.tools[g.tool] >= g.tier;
  if (g.plan) return game.plans.has(g.plan);
  if (g.crossbow) return cst.crossbow;
  return false;
}
function renderMenu() {
  const rows = [];
  const head = t => { const h = document.createElement('div'); h.className = 'mh'; h.textContent = t; rows.push(h); };
  const row = (label, name, price, state) => {
    const r = document.createElement('div'); r.className = 'mr' + (state ? ' ' + state : '');
    const k = document.createElement('kbd'); k.textContent = label;
    const n = document.createElement('span'); n.textContent = name;
    const pr = document.createElement('span'); pr.className = 'mp'; pr.textContent = price;
    r.append(k, n, pr); rows.push(r);
  };
  head(`Kaufen · ${cst.coins} Münzen`);
  for (const it of SHOP) row(it.label, it.name, owned(it) ? 'gekauft' : `${it.price}`, owned(it) ? 'done' : cst.coins < it.price ? 'no' : '');
  head('Herstellen');
  for (const it of CRAFT) row(it.label, it.name, it.once && owned(it) ? 'hast du' : fmtCost(it.cost), it.once && owned(it) ? 'done' : missing(it.cost) ? 'no' : '');
  const foot = document.createElement('div'); foot.className = 'mf'; foot.textContent = 'Tab schließen · G = Test-Geld (+500 Münzen, Material)';
  rows.push(foot);
  menuEl.replaceChildren(...rows);
}
function toggleMenu(open = !game.menu) {
  game.menu = open; menuEl.hidden = !open;
  if (open) renderMenu();
  audio.select();
}
function buy(it) {
  if (owned(it)) return hud.toast(`${it.name}: hast du schon`);
  if (cst.coins < it.price) { audio.error(); return hud.toast(`Zu wenig Münzen (${it.price} nötig)`); }
  cst.coins -= it.price;
  const g = it.give;
  if (g.tool) cst.tools[g.tool] = g.tier;
  if (g.plan) game.plans.add(g.plan);
  audio.buy();
  hud.toast(g.plan ? `${it.name} gekauft - mit B bauen` : `${it.name} gekauft`);
  renderMenu();
}
function craft(it) {
  if (it.once && owned(it)) return hud.toast(`${it.name}: hast du schon`);
  const miss = missing(it.cost);
  if (miss) { audio.error(); return hud.toast(`Es fehlt: ${miss}`); }
  pay(it.cost);
  if (it.give.crossbow) { cst.crossbow = true; cst.slot = 3; }
  if (it.give.bolt) inv.bolt += it.give.bolt;
  audio.craft();
  hud.toast(`${it.name} hergestellt`);
  renderMenu();
}

// ---------- Eingabe ----------
const overlay = hud.el('overlay');
let wasLocked = false;
function enableFallback() {
  if (game.fallbackLook) return;
  game.fallbackLook = true;
  hud.toast('Maus-Fang nicht möglich: Umschauen mit gedrückter rechter Maustaste');
}
function pause() { game.paused = true; overlay.hidden = game.over; combat.clear(); game.mouseDown = false; game.rmb = false; }
function requestLock() {
  if (game.fallbackLook || !canvas.requestPointerLock) return enableFallback();
  try {
    const r = canvas.requestPointerLock();
    if (r && typeof r.catch === 'function') r.catch(enableFallback);
  } catch { enableFallback(); }
  // Manche Rahmen ignorieren die Anfrage still: dann nach kurzer Zeit auf Rechtsklick-Umschauen wechseln
  setTimeout(() => { if (!game.paused && document.pointerLockElement !== canvas) enableFallback(); }, 600);
}
hud.el('play').addEventListener('click', () => {
  audio.unlock();
  game.paused = false; overlay.hidden = true;   // Spiel startet immer, auch ohne Maus-Fang
  requestLock();
});
document.addEventListener('pointerlockerror', enableFallback);
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) { wasLocked = true; game.fallbackLook = false; game.paused = false; overlay.hidden = true; }
  else if (wasLocked) { wasLocked = false; pause(); }
});
document.addEventListener('mousemove', e => {
  if (game.paused) return;
  if (document.pointerLockElement === canvas || (game.fallbackLook && game.rmb)) player.look(e.movementX, e.movementY);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

const building = () => game.phase === 'prep' || game.buildMode;
canvas.addEventListener('mousedown', e => {
  if (game.paused || game.over) return;
  if (e.button === 2) { game.rmb = true; return; }
  if (e.button !== 0) return;
  game.mouseDown = true;
  if (building()) {
    const def = builder.def;
    if (!def) return;
    if (!builder.state.valid) { audio.error(); return hud.toast(builder.state.reason || 'Hier geht das nicht'); }
    const p = builder.place();
    if (!p) return;
    if (game.phase === 'prep') game.startCoins -= def.price; else pay(def.cost);
    audio.place(def.material);
  } else if (cst.slot > 0) combat.startCharge(camera);
});
addEventListener('mouseup', e => {
  if (e.button === 2) game.rmb = false;
  if (e.button !== 0) return;
  game.mouseDown = false;
  if (game.phase === 'battle' && !game.buildMode) combat.release(camera);
});
addEventListener('wheel', e => {
  if (game.paused || game.menu) return;
  const d = Math.sign(e.deltaY);
  if (building()) builder.select(builder.state.index + d);
  else { cst.slot = (cst.slot + d + 4) % 4; combat.clear(); }
  audio.select();
}, { passive: true });

// Eigene Maschine im Blick (für F und T)
function lookedMachine(maxD = 4.5) {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  return builder.pickPiece(camera.position, dir, maxD, p => p.owner === 'me' && p.def.machine)?.piece || null;
}

addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (player.keys.has(e.code) && e.repeat) return;
  player.keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && game.fallbackLook && !game.paused) return pause();
  if (game.paused || game.over) return;
  if (e.code === 'KeyM') hud.toast(audio.toggleMute() ? 'Ton aus' : 'Ton an');

  if (game.phase === 'prep') {
    const idx = PIECES.findIndex(p => p.key === e.code);
    if (idx >= 0) { builder.select(idx); audio.select(); }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera, q => !q.def.machine);
      if (p) { game.startCoins += p.def.price; audio.remove(); hud.toast(`${p.def.name} abgerissen, +${p.def.price} Start-Coins`); }
    }
    if (e.code === 'Enter') startBattle(false);
    return;
  }

  // Kampfphase
  if (e.code === 'Tab') return toggleMenu();
  if (e.code === 'KeyG') {
    cst.coins += CHEAT.coins; inv.wood += CHEAT.wood; inv.stone += CHEAT.stone; inv.iron += CHEAT.iron;
    audio.buy(); hud.toast('Test-Geld: +500 Münzen, +Material'); if (game.menu) renderMenu(); return;
  }
  if (game.menu) {
    const s = SHOP.find(it => it.key === e.code); if (s) return buy(s);
    const c = CRAFT.find(it => it.key === e.code); if (c) return craft(c);
    if (e.code === 'Escape') return toggleMenu(false);
    return;
  }
  if (e.code === 'KeyB') {
    if (!game.plans.size) { audio.error(); return hud.toast('Kauf erst einen Bauplan im Menü (Tab)'); }
    game.buildMode = !game.buildMode; combat.clear(); builder.hideAll();
    audio.select();
    return hud.toast(game.buildMode ? 'Bauen: Spielbauten (B = zurück)' : 'Werkzeuge');
  }
  const digit = /^Digit(\d)$/.exec(e.code);
  if (game.buildMode) {
    if (digit) { builder.select(Number(digit[1]) - 1); audio.select(); }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera, q => q.def.machine);
      if (p) {
        const back = Object.fromEntries(Object.entries(p.def.cost).map(([k, v]) => [k, Math.floor(v / 2)]));
        for (const [k, v] of Object.entries(back)) inv[k] += v;
        audio.remove(); hud.toast(`${p.def.name} abgebaut, zurück: ${fmtCost(back) || 'nichts'}`);
      }
    }
    return;
  }
  if (digit && Number(digit[1]) >= 1 && Number(digit[1]) <= 4) { cst.slot = Number(digit[1]) - 1; combat.clear(); audio.select(); }
  if (e.code === 'KeyF') {
    const m = lookedMachine();
    if (m) { const msg = machines.interact(m, inv); if (msg) { audio.load(); hud.toast(msg); } }
    else combat.pickApple(camera);
  }
  if (e.code === 'KeyT') {
    const m = lookedMachine(8);
    if (m && m.def.id === 'catapult') { const mode = machines.toggleMode(m); audio.select(); hud.toast(`Ziel: ${mode === 'near' ? 'nächstes Bauwerk' : 'meiste HP'}`); }
  }
});
addEventListener('keyup', e => player.keys.delete(e.code));
addEventListener('blur', () => { player.keys.clear(); game.mouseDown = false; });

// ---------- HUD-Texte ----------
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SLOTS = () => [
  { key: '1', name: 'Werkzeug', sub: cst.tools.axe === cst.tools.pick ? ['Hand', 'Stein', 'Eisen'][cst.tools.axe] : `Axt ${['-', 'Stein', 'Eisen'][cst.tools.axe]} · Hacke ${['-', 'Stein', 'Eisen'][cst.tools.pick]}` },
  { key: '2', name: 'Stein', sub: `${inv.stone}x` },
  { key: '3', name: 'Apfel', sub: `${inv.apple}x` },
  { key: '4', name: 'Armbrust', sub: cst.crossbow ? `${inv.bolt} Bolzen` : 'fehlt', disabled: !cst.crossbow },
];

function updateHud(dt) {
  const prep = game.phase === 'prep';
  hud.set('phase', prep ? 'Vorbereitung' : 'Test-Kampf');
  hud.set('timer', fmtTime(game.time));
  hud.set('coinsLabel', prep ? 'Start-Coins' : 'Münzen');
  hud.set('coins', String(prep ? game.startCoins : cst.coins));
  hud.set('hpOwn', pieces.totalHp('me').toLocaleString('de-DE'));
  hud.set('hpEnemy', pieces.totalHp('enemy').toLocaleString('de-DE'));
  hud.set('inv', prep ? '' : `Stein ${inv.stone} · Holz ${inv.wood} · Eisen ${inv.iron} · Schwefel ${inv.sulfur} · Äpfel ${inv.apple} · Kugeln ${inv.ball} · Bolzen ${inv.bolt}`);

  if (prep) {
    hud.hotbar(PIECES.map(p => ({ key: p.label, name: p.name, sub: p.unique ? (pieces.core('me') ? 'steht' : 'gratis') : `${p.price}`, disabled: p.price > game.startCoins || (!!p.unique && !!pieces.core('me')) })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${def.price} Coins · ${def.hp ?? def.price} HP · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', 'Linksklick platzieren · R drehen · X abreißen · Boden an Wand zielen = 1. Etage · Enter: Kampf starten');
  } else if (game.buildMode) {
    const pal = machinePalette();
    hud.hotbar(pal.map((m, i) => ({ key: String(i + 1), name: m.name, sub: fmtCost(m.cost), disabled: !!missing(m.cost) })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${fmtCost(def.cost)} · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', 'Spielbauten: Linksklick bauen · R drehen (90°) · X abbauen (halbes Material zurück) · B zurück · Maschinen brauchen Strom von Windrad/Wasserrad in der Nähe');
  } else {
    hud.hotbar(SLOTS(), cst.slot);
    hud.set('hint', '1 abbauen · 2/3 werfen (halten = weiter) · 4 Armbrust · Tab Shop · B bauen · F einsammeln/laden, halten = Katapult bedienen · T Zielmodus · G Test-Geld');
  }
  hud.el('charge').style.width = `${Math.round((cst.charging ? cst.charge : 0) * 100)}%`;
}

// ---------- Schritte, Landen, Klettern ----------
let stepDist = 0, climbSnd = 0;
function playerSounds(dt) {
  const ps = player.state;
  const sprint = player.keys.has('ShiftLeft') || player.keys.has('ShiftRight');
  if (ps.landSpeed > 4) audio.land(ps.landSpeed);
  if (ps.climbing && Math.abs(ps.vel.y) > 0.5) {
    climbSnd -= dt;
    if (climbSnd <= 0) { climbSnd = 0.33; audio.climb(); }
  } else if (ps.onGround) {
    stepDist += Math.hypot(ps.vel.x, ps.vel.z) * dt;
    if (stepDist > (sprint ? 2.2 : 1.75)) { stepDist = 0; audio.step(ps.surface, sprint); }
  }
}

// Katapult, das der Spieler gerade bedient (F gehalten und nah dran)
function operatedCatapult() {
  if (!player.keys.has('KeyF') || game.buildMode || game.menu) return null;
  let best = null, bd = Infinity;
  const pp = player.state.pos;
  for (const p of pieces.list) {
    if (p.owner !== 'me' || p.def.id !== 'catapult') continue;
    const c = p.box.getCenter(new THREE.Vector3()), d = Math.hypot(c.x - pp.x, c.z - pp.z);
    if (d < p.def.operateDist && d < bd) { bd = d; best = p; }
  }
  return best;
}

// ---------- Schleife ----------
const clock = new THREE.Clock();
let fpsT = 0, frames = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

  if (!game.paused) {
    if (game.phase === 'prep') {
      game.time -= dt;
      if (game.time <= 0) { game.time = 0; startBattle(true); }
    } else if (!game.over) game.time += dt;

    const colliders = world.colliders.concat(...pieces.list.map(p => p.colliders));
    const climbables = pieces.list.filter(p => p.def.climb).map(p => p.box);
    player.update(dt, colliders, MAP.barrierZ, climbables);
    playerSounds(dt);

    if (game.phase === 'prep') {
      builder.setPalette(PIECES);
      builder.update(camera, def => (def.price > game.startCoins ? 'Zu wenig Start-Coins' : ''), player.playerBox, true);
    } else {
      if (game.buildMode) {
        builder.setPalette(machinePalette());
        builder.update(camera, def => { const m = missing(def.cost); return m ? `Es fehlt: ${m}` : ''; }, player.playerBox, true);
      } else builder.update(camera, () => '', player.playerBox, false);

      const operating = operatedCatapult();
      machines.update(dt, t, operating);
      const { mineInfo, aim } = combat.update(dt, camera, game.mouseDown && !game.buildMode, player.state.pos.z);
      if (!game.buildMode) {
        const own = lookedMachine(6);
        if (mineInfo) hud.set('target', `${mineInfo.name} abbauen ${'▮'.repeat(Math.ceil(mineInfo.progress * 8)).padEnd(8, '▯')}`);
        else if (aim) hud.set('target', aim.piece && aim.piece.owner === 'enemy' ? `${aim.piece.def.name} · ${aim.piece.hp}/${aim.piece.maxHp} HP · ${Math.round(aim.dist)} m` : `ca. ${Math.round(aim.dist)} m`);
        else if (operating) hud.set('target', `Du bedienst das Katapult · ${machines.status(operating)}`);
        else if (own) hud.set('target', machines.status(own));
        else {
          const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
          const look = builder.pickPiece(camera.position, dir, 140, p => p.owner === 'enemy');
          hud.set('target', look ? `${look.piece.def.name} · ${look.piece.hp}/${look.piece.maxHp} HP · ${Math.round(look.dist)} m` : '');
        }
      }
      if (!pieces.core('enemy')) game.over = true;
      if (game.menu) renderMenuThrottled(dt);
    }
    updateHud(dt);
  }
  audio.setListener(camera);
  world.update(dt, t, player.state.pos);
  pieces.update(dt, t);
  hud.update(dt, camera);
  renderer.render(scene, camera);

  frames++; fpsT += dt;
  if (fpsT > 0.5) {
    const i = renderer.info.render;
    hud.set('stats', `${Math.round(frames / fpsT)} fps · ${(i.triangles / 1000).toFixed(0)}k Dreiecke · ${i.calls} Draw Calls`);
    frames = 0; fpsT = 0;
  }
}
let menuT = 0;
function renderMenuThrottled(dt) { menuT -= dt; if (menuT <= 0) { menuT = 0.5; renderMenu(); } }

player.update(0, world.colliders, MAP.barrierZ, []);
updateHud(0);
loop();
window.__game = { game, world, pieces, player, builder, combat, machines, camera, renderer, audio };
