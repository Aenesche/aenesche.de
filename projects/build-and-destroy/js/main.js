import * as THREE from './three.js';
import { MAP, PHASE, PIECES, DUMMY_BASE, pieceById, MACHINES, SHOP, CRAFT, CHEAT, ITEMS } from './data.js';
import { createMachines } from './machines.js';
import { createWorld } from './world.js';
import { createPieces } from './pieces.js';
import { createPlayer } from './player.js';
import { createBuilder } from './build.js';
import { createCombat } from './combat.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createItemRenderer } from './items.js';
import { createInventory } from './inventory.js';
import { createDrops } from './drops.js';
import { createHand } from './hand.js';

// ---------- Grundgerüst ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;   // Welt und Hand werden nacheinander gezeichnet
renderer.info.autoReset = false;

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
const itemRenderer = createItemRenderer(scene);
const inv = createInventory();
const drops = createDrops(world, pieces, itemRenderer);
const combat = createCombat(scene, world, pieces, hud, audio, inv, drops);
const machines = createMachines(scene, world, pieces, combat, audio, drops, itemRenderer);
const hand = createHand();

// Dummy-Basis des Gegners (gespiegelt auf z < 0)
for (const e of DUMMY_BASE) {
  const def = pieceById[e.id];
  const z = -e.z;
  pieces.add(def, e.x, e.y ?? world.ground(e.x, z), z, e.rot ?? 0, 'enemy');
}

// ---------- Spielzustand ----------
const game = { phase: 'prep', time: PHASE.prepSeconds, startCoins: PHASE.startCoins, paused: true, over: false, mouseDown: false, rmb: false, fallbackLook: false,
  buildMode: false, ui: null, plans: new Set() };
const cst = combat.state;
const MAT_NAMES = { wood: 'Holz', stone: 'Stein', iron: 'Eisen', sulfur: 'Schwefel' };
const fmtCost = c => Object.entries(c).map(([k, v]) => `${v} ${MAT_NAMES[k] || ITEMS[k].name}`).join(', ');
const missing = c => Object.entries(c).filter(([k, v]) => inv.count(k) < v).map(([k, v]) => `${v - inv.count(k)} ${MAT_NAMES[k] || ITEMS[k].name}`).join(', ');
let palCache = { key: null, list: [] };
const machinePalette = () => {
  const key = [...game.plans].sort().join();
  if (palCache.key !== key) palCache = { key, list: MACHINES.filter(m => game.plans.has(m.id)) };
  return palCache.list;
};
const feetDrop = () => player.state.pos.clone().setY(player.state.pos.y + 0.8);

function autoPlace(def, x, z) {
  for (let r = 0; r < 20; r++) {
    const px = x + (r % 5) * 3 - 6, pz = z - Math.floor(r / 5) * 3;
    const b = new THREE.Box3(new THREE.Vector3(px - def.size[0] / 2, 0.1, pz - def.size[2] / 2), new THREE.Vector3(px + def.size[0] / 2, def.size[1], pz + def.size[2] / 2));
    if (!pieces.list.some(p => p.box.intersectsBox(b)) && !world.colliders.some(c => b.intersectsBox(c))) return pieces.add(def, px, world.ground(px, pz) - 0.02, pz, 0, 'me');
  }
  return pieces.add(def, x, world.ground(x, z) - 0.02, z, 0, 'me');
}

function startBattle(auto) {
  if (game.phase !== 'prep') return;
  if (!pieces.core('me')) {
    if (!auto) return hud.toast('Platziere zuerst dein Kerngebäude (Taste K)');
    autoPlace(pieceById.core, 0, 34);
    hud.toast('Zeit um - Kerngebäude wurde automatisch gesetzt');
  }
  if (!pieces.list.some(p => p.owner === 'me' && p.def.id === 'shop')) autoPlace(pieceById.shop, 6, 40);
  const lost = game.startCoins;
  game.startCoins = 0;
  game.phase = 'battle'; game.time = 0;
  builder.hideAll();
  world.sinkWall(PHASE.wallSinkSeconds);
  audio.wallRumble(PHASE.wallSinkSeconds);
  hud.toast(lost > 0 ? `Kampf! ${lost} Start-Coins verfallen` : 'Kampf! Die Mauer versinkt');
}

// ---------- Shop-Fenster (Gebäude, mit F öffnen, mit der Maus bedienen) ----------
const shopEl = hud.el('shop');
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function renderShop() {
  const head = el('div', 'shop-head');
  head.append(el('h2', null, 'Shop'), el('span', 'shop-coins', `${cst.coins} Münzen`));
  const close = el('button', 'shop-close', 'Schließen (F)'); close.type = 'button';
  close.addEventListener('click', () => closeShop(true));
  head.append(close);
  const body = el('div', 'shop-body');
  const groups = {};
  for (const it of SHOP) (groups[it.group] ??= []).push(it);
  for (const [g, items] of Object.entries(groups)) {
    const sec = el('section'); sec.append(el('h3', null, g));
    for (const it of items) {
      const own = it.give.plan && game.plans.has(it.give.plan);
      const b = el('button', 'shop-item' + (own ? ' own' : ''));
      b.type = 'button'; b.disabled = own || cst.coins < it.price;
      b.append(el('span', 'n', it.name), el('span', 'i', it.info), el('span', 'p', own ? 'gekauft' : `${it.price} Münzen`));
      b.addEventListener('click', () => buy(it));
      sec.append(b);
    }
    body.append(sec);
  }
  const sec = el('section'); sec.append(el('h3', null, 'Herstellen (Material aus dem Inventar)'));
  for (const it of CRAFT) {
    const b = el('button', 'shop-item'); b.type = 'button'; b.disabled = !inv.has(it.cost);
    b.append(el('span', 'n', it.name), el('span', 'i', it.info || ''), el('span', 'p', fmtCost(it.cost)));
    b.addEventListener('click', () => craft(it));
    sec.append(b);
  }
  body.append(sec);
  const invRow = el('div', 'shop-inv');
  invRow.append(el('span', 'l', 'Inventar'));
  inv.slots.forEach(s => invRow.append(el('span', 'slot-mini', s ? `${ITEMS[s.type].name} ${s.count}` : 'leer')));
  shopEl.replaceChildren(head, body, invRow);
}
function openShop() {
  game.ui = 'shop'; shopEl.hidden = false;
  player.keys.clear(); game.mouseDown = false; combat.clear();
  renderShop(); audio.select();
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeShop(relock) {
  game.ui = null; shopEl.hidden = true; audio.select();
  if (relock) requestLock(); else if (!game.fallbackLook) pause();
}
function buy(it) {
  if (cst.coins < it.price) { audio.error(); return hud.toast('Zu wenig Münzen'); }
  const g = it.give;
  if (g.plan && game.plans.has(g.plan)) return;
  cst.coins -= it.price;
  if (g.plan) { game.plans.add(g.plan); hud.toast(`Bauplan ${it.name} gekauft - mit B bauen`); }
  if (g.item) { combat.give(g.item, 1, feetDrop()); hud.toast(`${it.name} gekauft`); }
  audio.buy(); renderShop();
}
function craft(it) {
  const miss = missing(it.cost);
  if (miss) { audio.error(); return hud.toast(`Es fehlt: ${miss}`); }
  inv.pay(it.cost);
  combat.give(it.give.item, it.give.count, feetDrop());
  audio.craft(); hud.toast(`${it.name} hergestellt`); renderShop();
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
  setTimeout(() => { if (!game.paused && !game.ui && document.pointerLockElement !== canvas) enableFallback(); }, 600);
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
  else if (wasLocked) { wasLocked = false; if (!game.ui) pause(); }
});
document.addEventListener('mousemove', e => {
  if (game.paused || game.ui) return;
  if (document.pointerLockElement === canvas || (game.fallbackLook && game.rmb)) player.look(e.movementX, e.movementY);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

const building = () => game.phase === 'prep' || game.buildMode;
canvas.addEventListener('mousedown', e => {
  if (game.paused || game.over || game.ui) return;
  if (e.button === 2) { game.rmb = true; return; }
  if (e.button !== 0) return;
  game.mouseDown = true;
  if (building()) {
    const def = builder.def;
    if (!def) return;
    if (!builder.state.valid) { audio.error(); return hud.toast(builder.state.reason || 'Hier geht das nicht'); }
    const p = builder.place();
    if (!p) return;
    if (game.phase === 'prep') game.startCoins -= def.price; else inv.pay(def.cost);
    audio.place(def.material);
  } else combat.startCharge(camera);
});
addEventListener('mouseup', e => {
  if (e.button === 2) game.rmb = false;
  if (e.button !== 0) return;
  game.mouseDown = false;
  if (game.phase === 'battle' && !game.buildMode) combat.release(camera);
});
addEventListener('wheel', e => {
  if (game.paused || game.ui) return;
  const d = Math.sign(e.deltaY);
  if (building()) builder.select(builder.state.index + d);
  else { inv.select(inv.sel + d); combat.clear(); }
  audio.select();
}, { passive: true });

// Eigenes Gebäude/Maschine im Blick (für F und T)
function lookedOwn(maxD, filter) {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  return builder.pickPiece(camera.position, dir, maxD, p => p.owner === 'me' && filter(p))?.piece || null;
}
const lookedMachine = (maxD = 4.5) => lookedOwn(maxD, p => p.def.machine);
const lookedShop = () => lookedOwn(5, p => p.def.id === 'shop');

function dropHeld(all) {
  const out = inv.dropSelected(all);
  if (!out) return;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const at = camera.position.clone().addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.3, 0));
  drops.spawn(out.type, out.count, at, dir.multiplyScalar(3.5).setY(dir.y * 3.5 + 1.2), 1.2);
  audio.remove();
}

addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (player.keys.has(e.code) && e.repeat) return;
  if (game.ui) {
    if (e.code === 'KeyF') closeShop(true);
    else if (e.code === 'Escape') closeShop(false);
    return;
  }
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
    if (e.code === 'KeyF' && lookedShop()) hud.toast('Der Shop öffnet im Kampf');
    if (e.code === 'Enter') startBattle(false);
    return;
  }

  // Kampfphase
  if (e.code === 'KeyG') {
    cst.coins += CHEAT.coins;
    for (const [k, v] of Object.entries(CHEAT.items)) drops.spawn(k, v, feetDrop(), new THREE.Vector3((Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2), 0.8);
    audio.buy(); return hud.toast('Test-Geld: +500 Münzen, Material liegt vor dir');
  }
  if (e.code === 'KeyB') {
    if (!game.plans.size) { audio.error(); return hud.toast('Kauf erst einen Bauplan im Shop'); }
    game.buildMode = !game.buildMode; combat.clear(); builder.hideAll();
    audio.select();
    return hud.toast(game.buildMode ? 'Bauen: Spielbauten (B = zurück)' : 'Inventar');
  }
  const digit = /^Digit(\d)$/.exec(e.code);
  if (game.buildMode) {
    if (digit) { builder.select(Number(digit[1]) - 1); audio.select(); }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera, q => q.def.machine);
      if (p) {
        const back = Object.entries(p.def.cost).map(([k, v]) => [k, Math.floor(v / 2)]).filter(([, v]) => v > 0);
        for (const [k, v] of back) combat.give(k, v, p.box.getCenter(new THREE.Vector3()));
        audio.remove(); hud.toast(`${p.def.name} abgebaut, zurück: ${fmtCost(Object.fromEntries(back)) || 'nichts'}`);
      }
    }
    return;
  }
  if (digit && Number(digit[1]) >= 1 && Number(digit[1]) <= inv.slots.length) { inv.select(Number(digit[1]) - 1); combat.clear(); audio.select(); }
  if (e.code === 'KeyQ') dropHeld(e.shiftKey || e.ctrlKey);
  if (e.code === 'KeyF') {
    if (lookedShop()) return openShop();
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

function updateHud() {
  const prep = game.phase === 'prep';
  hud.set('phase', prep ? 'Vorbereitung' : 'Test-Kampf');
  hud.set('timer', fmtTime(game.time));
  hud.set('coinsLabel', prep ? 'Start-Coins' : 'Münzen');
  hud.set('coins', String(prep ? game.startCoins : cst.coins));
  hud.set('hpOwn', pieces.totalHp('me').toLocaleString('de-DE'));
  hud.set('hpEnemy', pieces.totalHp('enemy').toLocaleString('de-DE'));

  if (prep) {
    hud.set('inv', '');
    hud.hotbar(PIECES.map(p => ({ key: p.label, name: p.name, sub: p.unique && pieces.list.some(q => q.owner === 'me' && q.def === p) ? 'steht' : p.price ? `${p.price}` : 'gratis', disabled: p.price > game.startCoins || (!!p.unique && pieces.list.some(q => q.owner === 'me' && q.def === p)) })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${def.price} Coins · ${def.hp ?? def.price} HP · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', 'Linksklick platzieren · R drehen · X abreißen · Boden an Wand zielen = 1. Etage · L = Shop · Enter: Kampf starten');
  } else if (game.buildMode) {
    hud.set('inv', '');
    const pal = machinePalette();
    hud.hotbar(pal.map((m, i) => ({ key: String(i + 1), name: m.name, sub: fmtCost(m.cost), disabled: !!missing(m.cost) })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${fmtCost(def.cost)} · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', 'Spielbauten: Linksklick bauen · R drehen (90°) · X abbauen (halbes Material zurück) · B zurück · Maschinen brauchen Strom von Windrad/Wasserrad in der Nähe');
  } else {
    hud.hotbar(inv.slots.map((s, i) => ({ key: String(i + 1), name: s ? ITEMS[s.type].name : 'leer', sub: s ? (ITEMS[s.type].max > 1 ? `${s.count}/${ITEMS[s.type].max}` : ' ') : ' ', disabled: !s })), inv.sel);
    const held = inv.held;
    hud.set('inv', held === 'crossbow' ? `Armbrust · ${inv.count('bolt')} Bolzen` : held ? `${ITEMS[held].name}${ITEMS[held].throw ? ' · halten = weiter werfen' : ITEMS[held].tool ? ' · Linksklick halten = abbauen' : ''} · Q wegwerfen` : 'Hand · Linksklick halten = abbauen');
    hud.set('hint', '1-5 Inventar · Q wegwerfen (Shift = alles) · F Shop/Maschine/Apfel · B bauen · T Katapult-Ziel · G Test-Geld');
  }
  hud.el('charge').style.width = `${Math.round((cst.charging ? cst.charge : cst.mining ? cst.mineProgress : 0) * 100)}%`;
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
  if (!player.keys.has('KeyF') || game.buildMode || game.ui) return null;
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
let fpsT = 0, frames = 0, shopT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const battle = game.phase === 'battle';

  if (!game.paused) {
    if (!battle) {
      game.time -= dt;
      if (game.time <= 0) { game.time = 0; startBattle(true); }
    } else if (!game.over) game.time += dt;

    const colliders = world.colliders.concat(...pieces.list.map(p => p.colliders));
    const climbables = pieces.list.filter(p => p.def.climb).map(p => p.box);
    player.update(dt, colliders, MAP.barrierZ, climbables);
    playerSounds(dt);

    if (!battle) {
      builder.setPalette(PIECES);
      builder.update(camera, def => (def.price > game.startCoins ? 'Zu wenig Start-Coins' : ''), player.playerBox, true);
    } else {
      if (game.buildMode) {
        builder.setPalette(machinePalette());
        builder.update(camera, def => { const m = missing(def.cost); return m ? `Es fehlt: ${m}` : ''; }, player.playerBox, true);
      } else builder.update(camera, () => '', player.playerBox, false);

      const operating = operatedCatapult();
      machines.update(dt, t, operating);
      drops.update(dt, t, player.state, inv, (type, n) => { audio.pickup(); hud.floatText(player.state.pos.clone().setY(player.state.pos.y + 1.2), `+${n} ${ITEMS[type].name}`, '#e8f0e0'); });
      const { mineInfo, aim } = combat.update(dt, camera, game.mouseDown && !game.buildMode && !game.ui, player.state.pos.z);
      if (!game.buildMode && !game.ui) {
        const own = lookedMachine(6), shop = lookedShop();
        if (mineInfo) hud.set('target', `${mineInfo.name} abbauen (${mineInfo.tool})`);
        else if (aim) hud.set('target', aim.piece && aim.piece.owner === 'enemy' ? `${aim.piece.def.name} · ${aim.piece.hp}/${aim.piece.maxHp} HP · ${Math.round(aim.dist)} m` : `ca. ${Math.round(aim.dist)} m`);
        else if (operating) hud.set('target', `Du bedienst das Katapult · ${machines.status(operating)}`);
        else if (shop) hud.set('target', 'Shop · F öffnen');
        else if (own) hud.set('target', machines.status(own));
        else {
          const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
          const look = builder.pickPiece(camera.position, dir, 140, p => p.owner === 'enemy');
          hud.set('target', look ? `${look.piece.def.name} · ${look.piece.hp}/${look.piece.maxHp} HP · ${Math.round(look.dist)} m` : '');
        }
      }
      if (!pieces.core('enemy')) game.over = true;
      if (game.ui === 'shop') { shopT -= dt; if (shopT <= 0) { shopT = 0.5; renderShop(); } }
    }
    updateHud();
  }
  const ps = player.state;
  hand.update(dt, camera, {
    visible: battle && !game.buildMode && !game.ui && !game.paused,
    type: inv.held, moving: ps.onGround && Math.hypot(ps.vel.x, ps.vel.z) > 1, sprint: player.keys.has('ShiftLeft'),
    mining: cst.mining, charging: cst.charging, charge: cst.charge, throwAnim: cst.throwAnim, recoil: cst.recoil,
  });
  audio.setListener(camera);
  world.update(dt, t, ps.pos);
  pieces.update(dt, t);
  itemRenderer.begin(); drops.draw(t); machines.draw(t); itemRenderer.end();
  hud.update(dt, camera);
  renderer.info.reset();
  renderer.clear();
  renderer.render(scene, camera);
  hand.render(renderer, camera);

  frames++; fpsT += dt;
  if (fpsT > 0.5) {
    const i = renderer.info.render;
    hud.set('stats', `${Math.round(frames / fpsT)} fps · ${(i.triangles / 1000).toFixed(0)}k Dreiecke · ${i.calls} Draw Calls`);
    frames = 0; fpsT = 0;
  }
}

player.update(0, world.colliders, MAP.barrierZ, []);
updateHud();
loop();
window.__game = { game, world, pieces, player, builder, combat, machines, drops, inv, camera, renderer, audio, openShop };
