import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { MECH } from './data.js';
import { pieceHp, TD, MODES, MAP, PIECES, DUMMY_BASE, pieceById, machineById, SHOP, CRAFT, CHEAT, ITEMS, START_KITS, defaultSettings, DEFENSES, DEFENSE_SCALE, SELL, GOLD, CANE, BALLOON, KITE, REPAIR, otherSide } from './data.js';
import { runMenu, settingsText, TEAM_NAMES } from './lobby.js';
import { createOnline } from './online.js';
import { getIcons } from './icons.js';
import { createInventoryUI } from './invui.js';
import { createMachines } from './machines.js';
import { createWorld } from './world.js';
import { createPieces, pieceBox } from './pieces.js';
import { createPlayer } from './player.js';
import { createBuilder } from './build.js';
import { createCombat } from './combat.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createItemRenderer } from './items.js';
import { createInventory } from './inventory.js';
import { createDrops } from './drops.js';
import { createHand } from './hand.js';
import { createCane } from './cane.js';
import { createBalloons } from './balloon.js';
import { createTD } from './td.js';
import { createTutorial } from './tutorial.js';
import { infoRow, infoBtn } from './ui.js';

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
const BASE_FOV = camera.fov;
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
const cane = createCane(scene, world);
const balloons = createBalloons({ scene, world, drops, combat, audio, hud, isOnline: () => !!online });
balloons.hooks.photo = b => takePhoto(b.pos, b.mesh);
combat.net.balloonHit = (a, b, from) => balloons.hitTest(a, b, from);
combat.net.onBalloonHit = (b, dmg) => balloons.damage(b, dmg);
const machines = createMachines(scene, world, pieces, combat, audio, drops, itemRenderer);
const hand = createHand();
// Explosionen schubsen den Spieler weg (nur lokal berechnet)
combat.onExplosion = (at, spec) => {
  const ps = player.state, c = ps.pos.clone().setY(ps.pos.y + 0.9);
  const d = c.distanceTo(at), r = spec.radius * 1.8;
  if (d > r) return;
  const k = spec.knock * (1 - d / r), dir = c.sub(at).setY(0).normalize();
  ps.vel.x += dir.x * k; ps.vel.z += dir.z * k; ps.vel.y = Math.max(ps.vel.y, k * 0.6); ps.onGround = false;
};

// Erlaubter Bereich fürs Kerngebäude: gestrichelte Linie auf dem Boden (nur in der Vorbereitung)
let coreZoneMesh = null;
function buildCoreZone() {
  if (coreZoneMesh) { scene.remove(coreZoneMesh); coreZoneMesh.geometry.dispose(); }
  const Z = MAP.coreZone, parts = [];
  const edge = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.2);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
      const g = new THREE.PlaneGeometry(0.7, 0.16); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2);
      g.translate(x, world.ground(x, z) + 0.06, z); parts.push(g);
    }
  };
  edge(Z.x0, Z.z0, Z.x1, Z.z0); edge(Z.x1, Z.z0, Z.x1, Z.z1); edge(Z.x1, Z.z1, Z.x0, Z.z1); edge(Z.x0, Z.z1, Z.x0, Z.z0);
  coreZoneMesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.75, depthWrite: false }));
  coreZoneMesh.visible = false; scene.add(coreZoneMesh);
}
buildCoreZone();

// Dummy-Basis des Gegners für den Solo-Test (gespiegelt auf z < 0)
function buildDummy() {
  for (const e of DUMMY_BASE) {
    const def = pieceById[e.id];
    const [x, z] = otherSide(e.x, e.z);
    pieces.add(def, x, e.y ?? world.ground(x, z), z, ((e.rot ?? 0) + (MAP.sym === 'rotate' ? 180 : 0)) % 360, 'enemy');
  }
}

// ---------- Spielzustand ----------
// mode 'solo' | 'online'. limit = Kampfzeit in s (0 = ohne Limit). Online läuft das Spiel auch in der Pause weiter.
const S0 = defaultSettings();
const game = { started: false, mode: 'solo', settings: S0, phase: 'prep', time: S0.prep, limit: S0.battle, startCoins: S0.coins, paused: true, over: false,
  mouseDown: false, rmb: false, fallbackLook: false, ui: null, plans: new Set(), bought: {},
  balloon: { slots: Array(8).fill(null), auto: false, dist: BALLOON.defDist }, harvest: null };
let online = null, td = null, tutorial = null;
// Eigenes Team: selbst gerechnet ('me') oder vom Team-Leiter ('ally')
const ours = p => p.owner !== 'enemy';
const allyPiece = p => !!online && p.owner === 'ally';
// Maschinen bedienen: Team-Maschinen eines Mitspielers gehen als Anfrage an den Team-Leiter
const mach = {
  putIn: (p, t, n) => (allyPiece(p) ? online.mput(p, t, n) : machines.putIn(p, t, n)),
  takeOut: (p, t, n) => (allyPiece(p) ? online.mtake(p, t, n) : machines.takeOut(p, t, n)),
  setRatio: (p, i) => (allyPiece(p) ? online.setRatio(p, i) : machines.setRatio(p, i)),
  setMode: (p, m) => (allyPiece(p) ? online.setMode(p, m) : machines.setMode(p, m)),
};
const icons = getIcons();
const cst = combat.state;
const MAT_NAMES = { wood: 'Holz', stone: 'Stein', iron: 'Eisen', sulfur: 'Schwefel', coins: 'Münzen' };
const fmtCost = c => Object.entries(c).map(([k, v]) => `${v} ${MAT_NAMES[k] || ITEMS[k].name}`).join(', ');
const have = k => (k === 'coins' ? cst.coins : inv.count(k));
const missing = c => Object.entries(c).filter(([k, v]) => have(k) < v).map(([k, v]) => `${v - have(k)} ${MAT_NAMES[k] || ITEMS[k].name}`).join(', ');
// Hält der Spieler einen Bausatz (Maschine oder Abwehr-Bau), wird gebaut statt geworfen/abgebaut
// TD: Bauteile in der Pause mit B für Münzen (HP wie im Versus)
const TD_PIECES = PIECES.filter(p => TD.piecePrice[p.id]).map((p, i) => ({ ...p, hp: pieceHp(p), price: TD.piecePrice[p.id], key: i < 9 ? `Digit${i + 1}` : i === 9 ? 'Digit0' : 'Minus', label: i < 9 ? String(i + 1) : i === 9 ? '0' : 'ß' }));
const tdBuilding = () => !!td && game.tdBuild && td.state === 'break' && !game.ui;
const placeDef = () => (game.phase === 'battle' && !game.ui ? machineById[ITEMS[inv.held]?.place] || pieceById[ITEMS[inv.held]?.place] || null : null);

// Abwehr-Bauten: jedes, das schon steht oder bereitliegt (Inventar, Kisten, Boden), macht das nächste teurer
const DEF_IDS = new Set(DEFENSES.map(d => d.id));
function defenseCount() {
  let n = pieces.list.filter(p => ours(p) && p.def.defense).length;
  for (const id of DEF_IDS) n += inv.count(id);
  for (const p of pieces.list) if (ours(p) && p.def.kind === 'chest') for (const sl of machines.state(p).slots) if (sl && DEF_IDS.has(sl.type)) n += sl.count;
  for (const d of drops.list) if (DEF_IDS.has(d.type)) n += d.count;
  return n;
}
const scaleCost = (cost, n) => Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.ceil(v * (1 + DEFENSE_SCALE * n))]));
const craftList = () => {
  const n = defenseCount();
  return CRAFT.map(r => {
    const cost = r.defense ? scaleCost(r.cost, n) : r.cost;
    return { ...r, cost, afford: !missing(cost), locked: !!r.plan && !game.plans.has(r.plan) };
  }).sort((a, b) => a.locked - b.locked);
};
const palettes = {};
const paletteFor = def => (palettes[def.id] ??= [def]);
const feetDrop = () => player.state.pos.clone().setY(player.state.pos.y + 0.8);

function autoPlace(def, x, z, ok = () => true) {
  const pp = player.state.pos;
  for (let r = 0; r < 25; r++) {
    const px = x + ((r % 5) - 2) * 3, pz = z - Math.floor(r / 5) * 3;
    if (Math.hypot(px - pp.x, pz - pp.z) < 4) continue;          // nicht direkt vor die Nase
    const b = new THREE.Box3(new THREE.Vector3(px - def.size[0] / 2, 0.1, pz - def.size[2] / 2), new THREE.Vector3(px + def.size[0] / 2, def.size[1], pz + def.size[2] / 2));
    if (!pieces.list.some(p => p.box.intersectsBox(b)) && !world.colliders.some(c => b.intersectsBox(c)) && !player.playerBox().intersectsBox(b) && ok(b)) return pieces.add(def, px, world.ground(px, pz) - 0.02, pz, 0, 'me');
  }
  return pieces.add(def, x, world.ground(x, z) - 0.02, z, 0, 'me');
}

function startBattle(auto) {
  if (game.phase !== 'prep') return;
  const lead = !online || online.isLead();          // im Team setzt nur der Team-Leiter fehlende Gebäude
  if (td) {
    // TD ohne Bauphase: Kern (Belagerung) und Shop stehen von Anfang an
    const cfg = TD.siege[MAP.id] || TD.siege.meadow, sa = td.siege ? cfg.shop : (TD.shopAt[MAP.id] || TD.shopAt.meadow);
    if (lead && td.siege && !pieces.core('us')) autoPlace(pieceById.core, cfg.core[0], cfg.core[1], builder.inCoreZone);
    if (lead && !pieces.list.some(p => ours(p) && p.def.id === 'shop')) autoPlace(pieceById.shop, sa[0], sa[1], b => !td.blocksPath(pieceById.shop, b));
    if (lead) cst.coins += TD.startCoins;
  } else {
    if (!pieces.core('us')) {
      if (!auto) return hud.toast('Platziere zuerst das Kerngebäude (Taste 1)');
      if (lead) { autoPlace(pieceById.core, 0, 26, builder.inCoreZone); hud.toast('Zeit um - Kerngebäude wurde automatisch gesetzt'); }
    }
    if (lead && !pieces.list.some(p => ours(p) && p.def.id === 'shop')) autoPlace(pieceById.shop, 6, 40);
  }
  online?.resetReady();
  const lost = game.startCoins;
  game.startCoins = 0;
  game.phase = 'battle'; game.time = 0;
  builder.hideAll();
  if (td) { if (!online || online.host) td.begin(); }
  else { world.sinkWall(3); audio.wallRumble(3); }
  // Startmaterial
  const kit = START_KITS[game.settings.start] || START_KITS.none;
  for (const [k, v] of Object.entries(kit.items)) combat.give(k, v, feetDrop());
  cst.coins += kit.coins;
  hud.toast(td ? 'Pause: B = bauen, F am Shop = kaufen, Enter = bereit' : lost > 0 ? `Kampf! ${lost} Start-Coins verfallen` : 'Kampf! Die Mauer versinkt');
}

// Match-Ende (Solo: Zeit um; online: Kern zerstört, Zeit um, Gegner weg)
function endGame(win, why, hp = null) {
  if (game.over) return;
  game.over = true; game.paused = true; combat.clear(); game.mouseDown = false;
  if (game.ui) closeUI(null);
  const s = cst;
  const stats = `${s.throws} Würfe/Schüsse, ${s.hits} Treffer, ${s.damage} Schaden, ${s.coins} Münzen`;
  const foes = online?.enemyNames || [];
  const peer = foes.length ? foes.join(' & ') : 'Gegner';
  const hpTxt = hp ? ` (${online ? hp[online.myTeam] : hp.me} gegen ${online ? hp[online.myTeam === 'A' ? 'B' : 'A'] : hp.them} HP)` : '';
  let title, sub;
  if (why === 'disconnect') { title = 'Verbindung weg'; sub = 'Die Verbindung zum Host ist abgebrochen.'; }
  else if (why === 'quit') { title = win ? 'Sieg' : 'Niederlage'; sub = win ? 'Das andere Team hat das Spiel verlassen.' : 'Dein Team hat das Spiel verlassen.'; }
  else if (why === 'td') { title = 'Geschafft!'; sub = `Alle ${hp?.rounds} Runden überstanden.`; }
  else if (why === 'lives') { title = 'Verloren'; sub = `Zu viele Gegner sind durchgekommen (Runde ${hp?.round}).`; }
  else if (td && why === 'core') { title = 'Verloren'; sub = `Euer Kern ist zerstört (Runde ${td.st.round}).`; }
  else if (why === 'core') { title = win ? 'Kern zerstört - Sieg' : 'Dein Kern ist zerstört'; sub = win ? `${online?.mateNames.length ? 'Ihr habt' : 'Du hast'} den Kern von ${peer} zerstört.` : `${peer} ${foes.length > 1 ? 'haben' : 'hat'} gewonnen.`; }
  else { title = win == null ? 'Zeit um - Unentschieden' : win ? 'Zeit um - Sieg' : 'Zeit um - Niederlage'; sub = `Mehr HP übrig gewinnt${hpTxt}.`; }
  hud.end(title, `${sub} ${stats}`);
  if (win) audio.victory();
  document.exitPointerLock?.();
}

// ---------- Shop-Fenster (Gebäude, mit F öffnen, mit der Maus bedienen) ----------
const shopEl = hud.el('shop');
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
// Preis eines Shop-Eintrags: manche werden mit jedem Kauf teurer (priceStep)
const shopPrice = it => it.price + (it.priceStep || 0) * (game.bought[it.name] || 0);
// Verkaufswert: Gold verliert pro Goldsieb, das irgendwo steht (beide Spieler), an Wert
const sellPrice = type => (type === 'gold' ? Math.max(GOLD.min, SELL.gold - GOLD.perSieve * pieces.list.filter(p => p.def.id === 'sieve').length) : SELL[type]);
function renderShop() {
  const head = el('div', 'shop-head');
  head.append(el('h2', null, 'Shop'), el('span', 'shop-coins', `${cst.coins} Münzen`));
  const close = el('button', 'shop-close', 'Schließen (F)'); close.type = 'button';
  close.addEventListener('click', () => closeShop(true));
  head.append(close);
  const body = el('div', 'shop-body');
  const groups = {};
  for (const it of td ? [...SHOP, ...TD.shop] : SHOP) (groups[it.group] ??= []).push(it);
  for (const [g, items] of Object.entries(groups)) {
    const sec = el('section'); sec.append(el('h3', null, g));
    for (const it of items) {
      const own = it.give.plan && game.plans.has(it.give.plan);
      const b = el('button', 'shop-item' + (own ? ' own' : ''));
      const price = shopPrice(it);
      b.type = 'button'; b.disabled = own || cst.coins < price;
      b.append(el('span', 'n', it.name), el('span', 'p', own ? 'gekauft' : `${price} Münzen`));
      b.addEventListener('click', () => buy(it));
      sec.append(infoRow(b, 'shop:' + it.name, it.priceStep ? `${it.info} · jedes weitere +${it.priceStep} Münzen` : it.info));
    }
    body.append(sec);
  }
  const sell = el('section'); sell.append(el('h3', null, 'Verkaufen'));
  for (const type of Object.keys(SELL)) {
    const n = inv.count(type), price = sellPrice(type);
    const b = el('button', 'shop-item'); b.type = 'button'; b.disabled = n === 0;
    b.append(el('span', 'n', `${n} ${ITEMS[type].name} · ${price} pro Stück`), el('span', 'p', n ? `+${n * price}` : '-'));
    b.addEventListener('click', () => { const k = inv.take(type, n); if (!k) return; cst.coins += k * price; audio.buy(); hud.toast(`${k} ${ITEMS[type].name} verkauft, +${k * price} Münzen`); renderShop(); });
    sell.append(infoRow(b, 'sell:' + type, type === 'gold' ? 'Der Goldpreis sinkt mit jedem Goldsieb, das im Spiel steht (bei beiden Spielern).' : ''));
  }
  body.append(sell);
  const ib = infoBtn('shop', 'Werkzeuge und Maschinen kaufst du hier. Waffen, Munition und Rüstung baust du selbst im Inventar (E).');
  head.insertBefore(ib.btn, close);
  shopEl.replaceChildren(head, ib.pop, body);
}

// ---------- Inventar-Fenster ----------
const invEl = hud.el('invui');
const invUI = createInventoryUI({
  root: invEl, inv, icons, fmtCost,
  recipes: craftList,
  onCraft: craft,
  onDropOut: st => { const dir = new THREE.Vector3(); camera.getWorldDirection(dir); drops.spawn(st.type, st.count, camera.position.clone().addScaledVector(dir, 0.8), dir.multiplyScalar(2.5).setY(1.5), 1.5); audio.remove(); },
  onChange: () => { audio.select(); if (game.ui === 'balloon') queueMicrotask(trimBalloon); },
  onClose: () => closeUI(true),
});

// ---------- Maschinen-Fenster (F) ----------
let machP = null, machSig = '';
function openMachine(p) { machP = p; openUI('machine'); }
function renderMachine() {
  const p = machP;
  if (!p || !pieces.list.includes(p)) return closeUI(true);
  const d = p.def, info = machines.slotsOf(p);
  const sig = JSON.stringify([info, machines.status(p), inv.slots]);
  if (sig === machSig) return;
  machSig = sig;
  const head = el('div', 'shop-head');
  head.append(el('h2', null, d.name));
  const close = el('button', 'shop-close', 'Schließen (F)'); close.type = 'button';
  close.addEventListener('click', () => closeUI(true));
  const tips = [];
  const body = el('div', 'mach-body');
  body.append(el('p', 'mach-status', machines.status(p).replace(`${d.name} · `, '')));
  const icon = t => { const i = el('img'); i.src = icons[t] || ''; i.alt = ''; return i; };
  const btn = (txt, fn, off = false) => { const b = el('button', 'seg-b', txt); b.type = 'button'; b.disabled = off; b.addEventListener('click', () => { fn(); machSig = ''; renderMachine(); }); return b; };
  const fill = (t, n) => { const k = mach.putIn(p, t, Math.min(n, inv.count(t))); if (k) { inv.take(t, k); audio.load(); } };
  if (info?.inputs.length) {
    body.append(el('h3', null, d.kind === 'weapon' ? `Munition ${info.total}/${info.cap}` : 'Eingang'));
    const shownInputs = info.inputs.filter(it => it.count > 0 || inv.count(it.type) > 0);
    if (!shownInputs.length) body.append(el('p', 'note', '-'));
    tips.push(`Nimmt: ${info.inputs.map(it => ITEMS[it.type].name).join(', ')}.`);
    for (const it of shownInputs) {
      const row = el('div', 'mach-row');
      const have = inv.count(it.type);
      row.append(icon(it.type), el('span', 'n', ITEMS[it.type].name), el('span', 'c', d.kind === 'weapon' ? String(it.count) : `${it.count}/${it.cap}`),
        btn('+1', () => fill(it.type, 1), !have), btn(`+alle (${have})`, () => fill(it.type, have), !have),
        btn('Raus', () => { const k = mach.takeOut(p, it.type, it.count); if (k) combat.give(it.type, k, feetDrop()); }, !it.count));
      body.append(row);
    }
  }
  if (info?.recipes) tips.push('Rezepte: ' + info.recipes.map(r => `${Object.entries(r.in).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(' + ')} → ${ITEMS[r.out].name}`).join(' · ') + '.');
  if (info && d.kind !== 'weapon') {
    body.append(el('h3', null, 'Fertig'));
    if (info.out.length) for (const o of info.out) {
      const row = el('div', 'mach-row');
      row.append(icon(o.type), el('span', 'n', ITEMS[o.type].name), el('span', 'c', String(o.count)), btn('Nehmen', () => { if (mach.takeOut(p, o.type, 1)) combat.give(o.type, 1, feetDrop()); }));
      body.append(row);
    } else body.append(el('p', 'note', '-'));
    tips.push('Fertiges gibt die Maschine vorne aus (Band, Kiste oder Boden).');
  }
  if (d.kind === 'gearbox') {
    body.append(el('h3', null, 'Übersetzung'));
    const seg = el('div', 'seg');
    MECH.gearRatios.forEach((r, i) => { const b = btn(`${String(r).replace('.', ',')}x`, () => mach.setRatio(p, i)); b.setAttribute('aria-pressed', String(machines.ratioIndex(p) === i)); seg.append(b); });
    body.append(seg);
    tips.push('Schneller = mehr Ausstoß dahinter, aber auch mehr Last im Netz.');
  }
  if (d.kind === 'weapon') {
    body.append(el('h3', null, 'Ziel'));
    const seg = el('div', 'seg'), mode = machines.state(p).mode;
    for (const [k, l] of [['near', 'Nächstes Bauwerk'], ['hp', 'Meiste HP']]) { const b = btn(l, () => mach.setMode(p, k)); b.setAttribute('aria-pressed', String(mode === k)); seg.append(b); }
    body.append(seg);
    tips.push('Mit Kraft schießt sie allein. Ohne Kraft: F gedrückt halten = selbst bedienen. T schaltet das Ziel auch ohne Fenster um.');
  }
  if (d.kind === 'sieve') tips.push('Ohne Kraft: F gedrückt halten = von Hand sieben.');
  if (d.manualRate) tips.push(`Ohne Kraft: F gedrückt halten = ${d.manualText} (etwa ${Math.round(1 / d.manualRate)}x langsamer).`);
  if (info) tips.push('Rechtsklick auf die Maschine mit einem Item in der Hand füllt es direkt ein.');
  const ib = tips.length ? infoBtn('mach:' + d.id, tips.join(' ')) : null;
  if (ib) head.append(ib.btn);
  head.append(close);
  machEl.replaceChildren(...[head, ib?.pop, body].filter(Boolean));
}

// ---------- Ballon ----------
const balloonTotal = () => game.balloon.slots.reduce((s, x) => s + (x ? x.count : 0), 0);
const balloonLabel = () => `Ladung ${balloonTotal()}/${BALLOON.slots} Items`;
// Mehr als 16 Items: der Überschuss geht zurück ins Inventar
function trimBalloon() {
  const sl = game.balloon.slots;
  let over = balloonTotal() - BALLOON.slots;
  for (let i = sl.length - 1; i >= 0 && over > 0; i--) {
    if (!sl[i]) continue;
    const n = Math.min(over, sl[i].count);
    combat.give(sl[i].type, n, feetDrop());
    sl[i].count -= n; over -= n;
    if (!sl[i].count) sl[i] = null;
  }
  if (game.ui === 'balloon') invUI.open('chest', sl, { title: 'Ballon beladen', label: balloonLabel(), extra: balloonSettings });
}
function balloonSettings() {
  const b = game.balloon, box = el('div', 'balloon-set');
  const auto = el('label', 'chk'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = b.auto;
  auto.append(cb, ' Automatisch abwerfen');
  const dl = el('label', 'rng'); const rg = el('input'); rg.type = 'range'; rg.min = BALLOON.dist[0]; rg.max = BALLOON.dist[1]; rg.step = 5; rg.value = b.dist;
  const dv = el('span', null, `Strecke: ${b.dist} m`);
  dl.append(dv, rg);
  cb.addEventListener('change', () => { b.auto = cb.checked; });
  rg.addEventListener('input', () => { b.dist = +rg.value; dv.textContent = `Strecke: ${b.dist} m`; });
  const ib = infoBtn('balloon', 'Linksklick startet den Ballon in Blickrichtung. Mit Abwurf: nach der Strecke fallen Steine, Kugeln, Bomben, TNT und Apfelkuchen als Geschoss, alles andere als Item. Ohne Abwurf: er schwebt, bis ihn jemand von Hand abschießt (20 HP), dann fällt alles als Item herunter.');
  auto.append(ib.btn);
  box.append(auto, ib.pop, dl);
  return box;
}
// ---------- Späher-Drache, Foto ----------
function launchKite() {
  if (!inv.take('kite', 1)) return;
  balloons.launchKite(camera.position, player.state.yaw);
  hud.toast('Drache gestartet');
  audio.throw?.();
}
// Foto von oben: einmal mit einer Kamera über dem Drachen ins Bild zeichnen und sofort ein Quadrat ausschneiden
function takePhoto(pos, hide = null) {
  const gy = world.ground(pos.x, pos.z), cv = renderer.domElement;
  const cam = new THREE.PerspectiveCamera(60, cv.width / cv.height, 1, 500);
  cam.position.set(pos.x, gy + KITE.photoHeight, pos.z);
  cam.up.set(0, 0, -1);
  cam.lookAt(pos.x, gy, pos.z);
  if (hide) hide.visible = false;
  renderer.setRenderTarget(null); renderer.clear();
  renderer.render(scene, cam);
  if (hide) hide.visible = true;
  const side = Math.min(cv.width, cv.height), out = document.createElement('canvas');
  out.width = out.height = 640;
  out.getContext('2d').drawImage(cv, (cv.width - side) / 2, (cv.height - side) / 2, side, side, 0, 0, 640, 640);
  game.photo = out.toDataURL('image/jpeg', 0.85);
  const ph = hud.el('photo');
  ph.querySelector('img').src = game.photo;
  ph.querySelector('.cap').textContent = `Späher-Foto · ${fmtTime(game.time)}`;
  ph.hidden = false; ph.classList.add('big');
  clearTimeout(takePhoto.t); takePhoto.t = setTimeout(() => ph.classList.remove('big'), 7000);
  audio.shutter?.();
}

// ---------- Zuckerrohr pflanzen ----------
// Wo trifft der Blick den Boden? Schrittweise am Höhenfeld entlang (viel billiger als ein Raycast gegen das Gelände)
const _gd = new THREE.Vector3(), _gp = new THREE.Vector3();
function groundHit(maxD) {
  camera.getWorldDirection(_gd);
  const step = maxD > 20 ? 0.5 : 0.1;
  let prev = 0;
  for (let d = step; d <= maxD; d += step) {
    _gp.copy(camera.position).addScaledVector(_gd, d);
    if (_gp.y <= world.ground(_gp.x, _gp.z)) {
      // genauer: zwischen letztem und diesem Schritt halbieren
      let a = prev, b = d;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; _gp.copy(camera.position).addScaledVector(_gd, m); if (_gp.y <= world.ground(_gp.x, _gp.z)) b = m; else a = m; }
      return { x: _gp.x, z: _gp.z, distance: b };
    }
    prev = d;
  }
  return null;
}
let spotCache = null, spotFrame = -1, frameNo = 0;
function plantSpot() {
  if (spotFrame === frameNo) return spotCache;
  spotFrame = frameNo;
  const h = groundHit(5);
  if (!h) return (spotCache = null);
  const { x, z } = h, b = new THREE.Box3(new THREE.Vector3(x - 0.6, -50, z - 0.6), new THREE.Vector3(x + 0.6, 50, z + 0.6));
  const blocked = () => pieces.list.some(p => p.box.intersectsBox(b)) || world.colliders.some(c => c.tag && c.tag !== 'wall' && b.intersectsBox(c));
  return (spotCache = { x, z, reason: cane.plantReason(x, z, blocked) });
}
function plantCane() {
  const sp = plantSpot();
  if (!sp) return hud.toast('Auf den Boden am Flussufer zielen');
  if (sp.reason) { audio.error(); return hud.toast(sp.reason); }
  if (!inv.take('sugarcane', 1)) return;
  cane.plant(sp.x, sp.z);
  audio.place('wood');
  hud.toast('Zuckerrohr gepflanzt');
}

// ---------- Goldkitt ----------
function repairLooked() {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const hit = builder.pickPiece(camera.position, dir, REPAIR.reach, ours);
  if (!hit) return hud.toast('Auf ein eigenes Bauteil zielen');
  const p = hit.piece;
  if (p.hp >= p.maxHp) return hud.toast(`${p.def.name} ist unbeschädigt`);
  if (!inv.take('repair', 1)) return;
  const n = pieces.heal(p, REPAIR.hp);
  audio.place(p.def.material);
  hud.floatText(hit.point || p.box.getCenter(new THREE.Vector3()), `+${n} HP`, '#9be36b');
}

// Was der Spieler über ein gegnerisches Teil sieht (Attrappen tarnen sich als Kern)
function pieceText(q, dist) {
  const fake = q.owner === 'enemy' && q.def.decoy;
  const name = fake ? q.def.decoy.name : q.def.name, max = fake ? q.def.decoy.hp : q.maxHp, hp = fake ? Math.round(max * q.hp / q.maxHp) : q.hp;
  return `${name} · ${hp}/${max} HP · ${Math.round(dist)} m`;
}

function launchBalloon() {
  if (!inv.take('balloon', 1)) return;
  const load = { slots: game.balloon.slots, auto: game.balloon.auto, dist: game.balloon.dist };
  balloons.launch(player.state.pos, player.state.yaw, load);
  game.balloon.slots = Array(8).fill(null);
  hud.toast('Ballon gestartet');
  audio.throw?.();
}

// Fenster öffnen/schließen (Shop oder Inventar). Die Maus wird dafür freigegeben.
const machEl = hud.el('machui');
const uiEls = { shop: shopEl, inv: invEl, chest: invEl, balloon: invEl, machine: machEl };
function openUI(name, data = null) {
  if (game.ui) closeUI(null);
  game.ui = name; uiEls[name].hidden = false;
  player.keys.clear(); game.mouseDown = false; combat.clear(); builder.hideAll();
  if (name === 'shop') renderShop();
  else if (name === 'machine') { machSig = ''; renderMachine(); }
  else if (name === 'balloon') { chestSlots = game.balloon.slots; chestSig = JSON.stringify(chestSlots); invUI.open('chest', chestSlots, { title: 'Ballon beladen', label: balloonLabel(), extra: balloonSettings }); }
  else { chestSlots = data; chestSig = JSON.stringify(data); invUI.open(name, data); }
  audio.select();
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeUI(relock) {
  if (!game.ui) return;
  if (game.ui !== 'shop' && game.ui !== 'machine') invUI.cancel();
  uiEls[game.ui].hidden = true; game.ui = null; audio.select();
  if (relock) requestLock(); else if (relock === false && !game.fallbackLook) pause();
}
const closeShop = closeUI;
function buy(it) {
  const price = shopPrice(it);
  if (cst.coins < price) { audio.error(); return hud.toast('Zu wenig Münzen'); }
  const g = it.give;
  if (g.plan && game.plans.has(g.plan)) return;
  cst.coins -= price;
  game.bought[it.name] = (game.bought[it.name] || 0) + 1;
  online?.bought(it.name, g.plan || null);
  if (g.plan) { game.plans.add(g.plan); hud.toast(`Bauplan ${it.name} gekauft - im Inventar (E) herstellen`); }
  if (g.item) { combat.give(g.item, g.count || 1, feetDrop()); hud.toast(`${it.name} gekauft`); }
  audio.buy(); renderShop();
}
function craft(it) {
  if (it.plan && !game.plans.has(it.plan)) { audio.error(); return hud.toast('Bauplan fehlt - im Shop kaufen'); }
  const miss = missing(it.cost);
  if (miss) { audio.error(); return hud.toast(`Es fehlt: ${miss}`); }
  const { coins = 0, ...mats } = it.cost;
  inv.pay(mats); cst.coins -= coins;
  combat.give(it.give.item, it.give.count, feetDrop());
  audio.craft(); hud.toast(`${it.name} hergestellt`);
}

// ---------- Eingabe ----------
const overlay = hud.el('overlay');
let wasLocked = false, everLocked = false;
function enableFallback() {
  if (game.fallbackLook) return;
  game.fallbackLook = true;
  hud.toast('Maus-Fang nicht möglich: Umschauen mit gedrückter rechter Maustaste');
}
function pause() {
  game.paused = true; overlay.hidden = game.over || !game.started; combat.clear(); game.mouseDown = false; game.rmb = false; player.keys.clear();
  hud.el('pauseNote').textContent = online ? 'Das Match läuft online weiter.' : 'Das Spiel ist angehalten.';
}
// Maus fangen. Klappt es nicht: hat es schon mal geklappt (z. B. kurz nach dem Raustabben blockt der Browser kurz),
// reicht ein Klick ins Bild. Nur wenn es nie ging (manche Vorschau-Rahmen), Umschauen mit rechter Maustaste.
function lockFailed() {
  if (document.pointerLockElement === canvas || game.paused || game.ui) return;
  if (everLocked) hud.toast('Klick ins Bild, um die Maus wieder zu fangen');
  else enableFallback();
}
function requestLock() {
  if (!canvas.requestPointerLock) return enableFallback();
  if (document.pointerLockElement === canvas) return;
  try {
    const r = canvas.requestPointerLock();
    if (r && typeof r.catch === 'function') r.catch(lockFailed);
  } catch { lockFailed(); }
  // Manche Rahmen ignorieren die Anfrage still
  setTimeout(lockFailed, 600);
}
hud.el('play').addEventListener('click', () => {
  audio.unlock();
  game.paused = false; overlay.hidden = true;   // Spiel läuft immer, auch ohne Maus-Fang
  requestLock();
});
hud.el('leave').addEventListener('click', () => { online?.quit(); setTimeout(() => location.reload(), 200); });

// Karte laden (Boden, Fluss, Ressourcen, Zuckerrohr, Kernzone) und Spieler an den Start
function loadMap(id) {
  if (world.mapId !== id) { world.load(id); cane.reset(); buildCoreZone(); }
  const sp = MAP.spawn;
  player.state.pos.set(sp.x, world.ground(sp.x, sp.z), sp.z);
}

// Startmenü -> Match beginnen
// res.kind: 'tutorial' | 'local' (Übung, TD allein) | 'online' (bus, roster, me)
function begin(res) {
  game.kind = res.kind;
  game.mode = res.kind === 'tutorial' ? 'practice' : res.mode;
  game.settings = { ...defaultSettings(), ...(res.settings || {}) };
  game.time = game.settings.prep; game.limit = game.settings.battle; game.startCoins = game.settings.coins;
  hud.el('menu').hidden = true; hud.el('pauseCard').hidden = false;
  const md = MODES[game.mode] || MODES.practice;
  loadMap(game.settings.map);
  if (game.mode === 'practice') buildDummy();
  const isTD = game.mode.startsWith('td');
  if (isTD) { game.time = 0; game.startCoins = 0; }
  if (res.kind === 'tutorial') {
    game.time = 900; game.limit = 0;
    tutorial = createTutorial({ hud, audio, game, pieces, inv, player, combat });
  }
  if (res.kind === 'online') {
    online = createOnline({ bus: res.bus, mode: res.mode, scene, pieces, combat, machines, player, game, balloons, cane, drops, world,
      ctl: {
        startBattle, end: endGame, toast: hud.toast, held: () => inv.held,
        give: (t, n) => combat.give(t, n, feetDrop()),
        bought: (name, plan) => { game.bought[name] = (game.bought[name] || 0) + 1; if (plan) game.plans.add(plan); },
        editing: p => game.ui === 'chest' && game.chestPiece === p,
        extern: m => td?.onMsg(m),
      } });
    window.__game.online = online;
    hud.set('hpEnemyLabel', online.enemyNames.join(' & ') || 'Gegner');
    // Mitspieler im selben Team nicht aufeinander starten lassen
    const mates = res.roster.filter(p => p.team === online.myTeam).map(p => p.pid);
    player.state.pos.x += (mates.indexOf(res.me) - (mates.length - 1) / 2) * 3;
    const team = md.coop ? '' : ` · ${TEAM_NAMES[online.myTeam]}`;
    hud.el('pauseSub').textContent = `${md.name}${team} · ${settingsText(game.settings, game.mode)}`;
  } else hud.el('pauseSub').textContent = `${res.kind === 'tutorial' ? 'Tutorial' : md.name} · ${settingsText(game.settings, game.mode)}`;
  if (isTD) {
    td = createTD({ scene, world, pieces, combat, hud, audio, game, mode: game.mode, settings: game.settings, online, ctl: { end: endGame } });
    machines.targets = td.targets;
    builder.setBlock((def, box) => (def.id === 'core' && !td.siege ? 'Im TD Klassisch gibt es kein Kerngebäude' : td.blocksPath(def, box)));
    if (td.siege) { buildCoreZone(); const sp = MAP.spawn; player.state.pos.set(sp.x, world.ground(sp.x, sp.z), sp.z); }
    hud.set('hpEnemyLabel', td.siege ? 'Gegner' : 'Leben');
    if (!td.siege) hud.set('hpOwnLabel', 'Gegner');
    window.__game.td = td;
    startBattle(true);                             // keine Bauphase: es geht direkt mit der ersten Pause los
  }
  game.started = true;
  audio.unlock();
  if (online && !online.host) { pause(); hud.el('pauseNote').textContent = 'Der Host hat das Spiel gestartet. Klicke auf Los.'; hud.el('play').textContent = 'Los'; }
  else { game.paused = false; overlay.hidden = true; requestLock(); }
}
hud.el('pauseKeys').append(document.getElementById('keysTpl').content.cloneNode(true));
runMenu(hud.el('menu')).then(begin);
document.addEventListener('pointerlockerror', enableFallback);
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) { wasLocked = true; everLocked = true; game.fallbackLook = false; game.paused = false; overlay.hidden = true; }
  else if (wasLocked) { wasLocked = false; if (!game.ui) pause(); }
});
document.addEventListener('mousemove', e => {
  if (game.paused || game.ui) return;
  const k = camera.fov / BASE_FOV;    // im Fernrohr langsamer drehen
  if (document.pointerLockElement === canvas || (game.fallbackLook && game.rmb)) player.look(e.movementX * k, e.movementY * k);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

const building = () => game.phase === 'prep' || tdBuilding() || !!placeDef();
canvas.addEventListener('mousedown', e => {
  if (game.paused || game.over || game.ui) return;
  // Maus ist nicht (mehr) gefangen: der Klick fängt sie wieder ein, statt zu bauen/werfen
  if (everLocked && document.pointerLockElement !== canvas) { requestLock(); return; }
  if (e.button === 2 && game.phase === 'battle') {
    // Item aus der Hand in die Maschine, die man ansieht
    const m = inv.held && lookedMachine();
    if (m && (machines.slotsOf(m)?.inputs.length || m.def.kind === 'chest')) {
      const n = mach.putIn(m, inv.held, inv.slots[inv.sel]?.count || 0);
      if (n) { const nm = ITEMS[inv.held].name; inv.take(inv.held, n); audio.load(); hud.toast(`${n} ${nm} eingefüllt`); }
      else { audio.error(); hud.toast(`${m.def.name} nimmt das nicht (oder ist voll)`); }
      return;
    }
    if (inv.held === 'balloon') return openUI('balloon');
    if (inv.held === 'telescope') { game.zoom = true; return; }
  }
  if (e.button === 2) { game.rmb = true; return; }
  if (e.button !== 0) return;
  if (game.phase === 'battle' && !placeDef() && !tdBuilding()) {
    if (inv.held === 'balloon') return launchBalloon();
    if (inv.held === 'kite') return launchKite();
    if (inv.held === 'sugarcane') return plantCane();
    if (inv.held === 'repair') return repairLooked();
  }
  game.mouseDown = true;
  if (building()) {
    const def = builder.def;
    if (!def) return;
    if (!builder.state.valid) { audio.error(); return hud.toast(builder.state.reason || 'Hier geht das nicht'); }
    const p = builder.place();
    if (!p) return;
    if (game.phase === 'prep') game.startCoins -= def.price;
    else if (tdBuilding()) cst.coins -= def.price;
    else inv.take(inv.held, 1);
    audio.place(def.material);
  } else combat.startCharge(camera);
});
addEventListener('mouseup', e => {
  if (e.button === 2) { game.rmb = false; game.zoom = false; }
  if (e.button !== 0) return;
  game.mouseDown = false;
  if (game.phase === 'battle' && !tdBuilding()) combat.release(camera);
});
addEventListener('wheel', e => {
  if (game.paused || game.ui) return;
  const d = Math.sign(e.deltaY);
  if (game.phase === 'prep' || tdBuilding()) builder.select(builder.state.index + d);
  else { inv.select(inv.sel + d); combat.clear(); }
  audio.select();
}, { passive: true });

// Eigenes Gebäude/Maschine im Blick (für F und T)
function lookedOwn(maxD, filter) {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  return builder.pickPiece(camera.position, dir, maxD, p => ours(p) && filter(p))?.piece || null;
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
    if ((e.code === 'KeyF' && game.ui !== 'inv') || ((e.code === 'KeyE' || e.code === 'Tab') && game.ui !== 'shop')) closeUI(true);
    else if (e.code === 'Escape') closeUI(false);
    return;
  }
  if (!game.started || e.target?.tagName === 'INPUT') return;
  player.keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && game.fallbackLook && !game.paused) return pause();
  if (game.paused || game.over) return;
  if (e.code === 'KeyM') hud.toast(audio.toggleMute() ? 'Ton aus' : 'Ton an');
  if (e.code === 'KeyH') game.help = !game.help;

  if (game.phase === 'prep') {
    const idx = PIECES.findIndex(p => p.key === e.code);
    if (idx >= 0) { builder.select(idx); audio.select(); }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera, q => !q.def.machine);
      if (p) { game.startCoins += p.def.price; audio.remove(); hud.toast(`${p.def.name} abgerissen, +${p.def.price} Start-Coins`); }
    }
    if (e.code === 'KeyF' && lookedShop()) hud.toast('Der Shop öffnet im Kampf');
    if (e.code === 'Enter') {
      if ((!td || td.siege) && !pieces.core('us') && !online?.ready) hud.toast('Platziere zuerst das Kerngebäude (Taste 1)');
      else if (!online || online.players < 2) online ? online.toggleReady() : startBattle(false);
      else hud.toast(online.toggleReady() ? `Bereit (${online.readyCount()}/${online.players})` : 'Nicht mehr bereit');
    }
    return;
  }

  // TD: Bauen in der Pause (B), Bauteile kosten Münzen
  if (td && e.code === 'KeyB') {
    if (td.state !== 'break') return hud.toast('Bauen geht nur in der Pause');
    game.tdBuild = !game.tdBuild; builder.hideAll(); audio.select();
    return hud.toast(game.tdBuild ? 'Bauen: Linksklick setzen, R drehen, X abreißen, B fertig' : 'Bauen beendet');
  }
  if (tdBuilding()) {
    const idx = TD_PIECES.findIndex(p => p.key === e.code);
    if (idx >= 0) { builder.select(idx); audio.select(); return; }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); return; }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera, q => !q.def.machine && !!TD.piecePrice[q.def.id]);
      if (p) { const back = TD.piecePrice[p.def.id]; cst.coins += back; audio.remove(); hud.toast(`${p.def.name} abgerissen, +${back} Münzen`); }
      return;
    }
  }
  // Kampfphase
  if (e.code === 'Enter' && td && td.state === 'break') {
    if (!online) td.skipBreak();
    else hud.toast(online.toggleReady() ? `Bereit für die nächste Runde (${online.readyCount()}/${online.players})` : 'Nicht mehr bereit');
    return;
  }
  if (e.code === 'KeyG' && !online) {
    cst.coins += CHEAT.coins;
    for (const [k, v] of Object.entries(CHEAT.items)) drops.spawn(k, v, feetDrop(), new THREE.Vector3((Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2), 0.8);
    audio.buy(); return hud.toast('Test-Geld: +500 Münzen, Material liegt vor dir');
  }
  if (e.code === 'KeyE' || e.code === 'Tab') return openUI('inv');
  if (e.code === 'KeyB') return hud.toast('Spielbauten stellst du jetzt im Inventar (E) her und baust sie aus der Hotbar');
  const digit = /^Digit(\d)$/.exec(e.code);
  if (digit && Number(digit[1]) >= 1 && Number(digit[1]) <= inv.hotbar) { inv.select(Number(digit[1]) - 1); combat.clear(); audio.select(); }
  if (e.code === 'KeyR' && placeDef()) { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
  if (e.code === 'KeyX') {
    // Eigene Maschine wieder einpacken (Inhalt fällt heraus)
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const hurt = builder.pickPiece(camera.position, dir, MAP.buildReach, q => ours(q) && q.def.defense && q.hp < q.maxHp);
    if (hurt) return hud.toast(`${hurt.piece.def.name} ist beschädigt und lässt sich nicht mehr einpacken`);
    const p = builder.removeLooked(camera, q => q.def.machine || q.def.defense);
    if (p) {
      const at = p.box.getCenter(new THREE.Vector3());
      combat.give(p.def.id, 1, at);
      for (const [k, v] of Object.entries(machines.contents(p))) drops.spawn(k, v, at);
      audio.remove(); hud.toast(`${p.def.name} eingepackt`);
    }
  }
  if (e.code === 'KeyQ') dropHeld(e.shiftKey || e.ctrlKey);
  if (e.code === 'KeyF') {
    if (lookedShop()) return td && td.state === 'wave' ? hud.toast('Der Shop öffnet nach der Runde') : openUI('shop');
    const m = lookedMachine();
    if (m) {
      if (m.def.kind === 'chest') { game.chestPiece = m; return openUI('chest', machines.state(m).slots); }
      // Waffe/Goldsieb: kurz tippen = Fenster, gedrückt halten = selbst bedienen
      if (m.def.operateDist) { if (!e.repeat) game.fTap = { p: m, held: 0 }; return; }
      return openMachine(m);
    }
    else {
      const cn = game.phase === 'battle' && cane.look(camera);
      if (cn) { if (cn.grown < 1) hud.toast('Das Zuckerrohr wächst noch nach'); else if (!e.repeat) game.harvest = { patch: cn, t: 0 }; }
      else combat.pickApple(camera);
    }
  }
  if (e.code === 'KeyT') {
    const m = lookedMachine(8);
    if (m && m.def.kind === 'weapon') { const mode = machines.state(m).mode === 'near' ? 'hp' : 'near'; mach.setMode(m, mode); audio.select(); hud.toast(`Ziel: ${mode === 'near' ? 'nächstes Bauwerk' : 'meiste HP'}`); }
  }
});
addEventListener('keyup', e => {
  player.keys.delete(e.code);
  if (e.code === 'KeyF' && game.fTap) {
    const { p, held } = game.fTap; game.fTap = null;
    if (held < 0.3 && !game.ui && pieces.list.includes(p)) openMachine(p);   // Spielzeit, nicht Uhrzeit (bei wenig FPS)
  }
  if (e.code === 'KeyV' && game.photo) hud.el('photo').classList.toggle('big');
});
// Raustabben: Tasten loslassen und Pause zeigen (manche Browser melden das Ende des Maus-Fangs nicht)
addEventListener('blur', () => {
  player.keys.clear(); game.mouseDown = false; game.rmb = false;
  if (game.started && !game.paused && !game.ui && !game.over && !game.fallbackLook) pause();
});

// ---------- HUD-Texte ----------
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function updateHud() {
  const prep = game.phase === 'prep';
  if (td && !prep) {
    const r = td.st.round, brk = td.state === 'break';
    hud.set('phase', brk ? `Pause · Enter = Runde ${r + 1}/${td.rounds}` : `Runde ${r}/${td.rounds}`);
    hud.set('timer', brk ? (online ? `${online.readyCount()}/${online.players}` : '-') : fmtTime(game.time));
  } else {
    hud.set('phase', prep ? (online?.ready ? 'Vorbereitung · bereit' : 'Vorbereitung') : online ? (game.limit ? 'Kampf · Restzeit' : 'Kampf') : (game.limit ? 'Test-Kampf · Restzeit' : 'Test-Kampf'));
    hud.set('timer', fmtTime(prep || !game.limit ? game.time : Math.max(0, game.limit - game.time)));
  }
  hud.set('coinsLabel', prep ? 'Start-Coins' : 'Münzen');
  hud.set('coins', String(prep ? game.startCoins : cst.coins));
  if (td) { hud.set('hpOwnLabel', td.siege ? 'Kern' : 'Gegner'); hud.set('hpOwn', td.siege ? String(pieces.core('us')?.hp ?? 0) : String(td.remaining())); }
  else hud.set('hpOwn', pieces.totalHp('us').toLocaleString('de-DE'));
  hud.set('hpEnemy', td ? String(td.siege ? td.remaining() : td.st.lives) : pieces.totalHp('enemy').toLocaleString('de-DE'));

  if (prep) {
    hud.set('inv', '');
    hud.hotbar(PIECES.map(p => ({ key: p.label, name: p.name, sub: p.unique && pieces.list.some(q => ours(q) && q.def === p) ? 'steht' : p.price ? `${p.price}` : 'gratis', disabled: p.price > game.startCoins || (!!p.unique && pieces.list.some(q => ours(q) && q.def === p)) })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${def.price} Coins · ${def.hp ?? def.price} HP · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', game.help ? `Linksklick platzieren · R drehen · X abreißen · Boden an Wand zielen = 1. Etage · ${td && !td.siege ? '' : '1 = Kern (Pflicht, im gelb markierten Bereich) · '}2 = Shop · ${online ? 'Enter: bereit (es geht los, wenn alle bereit sind)' : 'Enter: starten'}` : 'H · Hilfe');
  } else if (tdBuilding()) {
    hud.set('inv', 'Bauen');
    hud.hotbar(TD_PIECES.map(p => ({ key: p.label, name: p.name, sub: `${p.price}`, disabled: p.price > cst.coins })), builder.state.index);
    const def = builder.def, s = builder.state;
    hud.set('target', s.place && def ? (s.valid ? `${def.name} · ${def.price} Münzen · ${def.hp} HP · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', game.help ? 'Linksklick setzen · R drehen · X abreißen (Geld zurück) · Mausrad/Zahlen wählen · B fertig' : 'H · Hilfe');
  } else {
    hud.hotbar(inv.slots.slice(0, inv.hotbar).map((s, i) => ({ key: String(i + 1), name: s ? ITEMS[s.type].name : 'leer', sub: s ? (ITEMS[s.type].max > 1 ? `${s.count}` : ' ') : ' ', icon: s ? icons[s.type] : null, disabled: !s })), inv.sel);
    const held = inv.held, pd = placeDef();
    if (pd) {
      const s = builder.state;
      hud.set('target', s.place ? (s.valid ? `${pd.name} bauen · ${s.curRot ?? s.rot}°${mechPreview ? ' · ' + mechPreview.text : ''}` : s.reason) : (s.reason || ''));
      hud.set('inv', pd.name);
    } else hud.set('inv', held === 'crossbow' ? `Armbrust · ${inv.count('bolt')} Bolzen` : held ? ITEMS[held].name : '');
    hud.set('hint', game.help ? `1-5 Hotbar · E Inventar + Herstellen · Q wegwerfen · Linksklick halten = abbauen / weiter werfen · F = Maschine, Kiste, Shop · F halten = bedienen, ernten · Rechtsklick = Item in Maschine, Ballon beladen, Fernrohr · X einpacken · T Ziel · V Foto${td ? ' · B in der Pause: bauen · Enter: bereit' : ''}${online ? '' : ' · G Test-Geld'}` : 'H · Hilfe');
  }
  hud.el('charge').style.width = `${Math.round((cst.charging ? cst.charge : cst.mining ? cst.mineProgress : 0) * 100)}%`;
}

// ---------- Mechanik sichtbar machen ----------
// Beim Bauen: Teile hervorheben, mit denen das neue Teil verbunden wäre. Sonst: das Netz des angeschauten Teils.
let mechPreview = null;
function updateMechHighlight() {
  for (const p of pieces.list) p.hl = 0;
  mechPreview = null;
  if (game.phase !== 'battle' || game.ui) return;
  const pd = placeDef(), s = builder.state;
  // Schwach leuchten, mit der Entfernung ausblenden (nah ca. 1, ab 22 m aus)
  const pp = player.state.pos, _hc = new THREE.Vector3();
  const fade = q => { const c = q.box.getCenter(_hc); return Math.max(0, Math.min(1, (22 - Math.hypot(c.x - pp.x, c.z - pp.z)) / 16)); };
  if (pd && pd.mech && s.place) {
    mechPreview = machines.preview(pd, pieceBox(pd, s.place.x, s.place.y, s.place.z, s.place.rot));
    for (const q of mechPreview.links) q.hl = fade(q);
  } else if (!pd) {
    const look = lookedMachine(8);
    if (look?.def.mech) for (const q of machines.networkOf(look)) q.hl = fade(q);
  }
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

// Waffe, die der Spieler gerade bedient (F gehalten und nah dran)
function operatedCatapult() {
  if (!player.keys.has('KeyF') || game.ui) return null;
  let best = null, bd = Infinity;
  const pp = player.state.pos;
  for (const p of pieces.list) {
    if (!ours(p) || !(p.def.kind === 'weapon' || (p.def.operateDist && machines.state(p).speed === 0))) continue;
    const c = p.box.getCenter(new THREE.Vector3()), d = Math.hypot(c.x - pp.x, c.z - pp.z);
    if (d < p.def.operateDist && d < bd) { bd = d; best = p; }
  }
  return best;
}

// ---------- Schleife ----------
const clock = new THREE.Clock();
let fpsT = 0, frames = 0, shopT = 0, chestSlots = null, chestSig = '';
const simulating = () => game.started && !game.over && (!game.paused || online);
function simulate(dt, t) {
  const battle = game.phase === 'battle';
  {
    if (!battle) {
      game.time -= dt;
      if (game.time <= 0) {
        game.time = 0;
        if (!online) startBattle(true); else online.beginBattle();   // online entscheidet der Host
      }
    } else if (!td) {
      game.time += dt;
      if (!online && game.limit && game.time >= game.limit) endGame(pieces.totalHp('me') > pieces.totalHp('enemy') ? true : pieces.totalHp('me') < pieces.totalHp('enemy') ? false : null, 'time', { me: pieces.totalHp('me'), them: pieces.totalHp('enemy') });
    }

    const colliders = world.colliders.concat(...pieces.list.map(p => p.colliders));
    const climbables = pieces.list.filter(p => p.def.climb).map(p => p.box);
    player.update(dt, colliders, MAP.fullField ? -1e9 : MAP.barrierZ, climbables);
    playerSounds(dt);

    if (!battle) {
      builder.setPalette(PIECES);
      builder.update(camera, def => (def.price > game.startCoins ? 'Zu wenig Start-Coins' : ''), player.playerBox, true);
    } else {
      const pd = placeDef();
      if (game.tdBuild && (!td || td.state !== 'break')) { game.tdBuild = false; builder.hideAll(); }
      if (tdBuilding()) { builder.setPalette(TD_PIECES); builder.update(camera, def => (def.price > cst.coins ? 'Zu wenig Münzen' : ''), player.playerBox, true); }
      else if (pd) { builder.setPalette(paletteFor(pd)); builder.update(camera, () => '', player.playerBox, true); }
      else builder.update(camera, () => '', player.playerBox, false);

      const operating = operatedCatapult();
      if (game.fTap) game.fTap.held += dt;
      if (operating && allyPiece(operating)) online.operate(operating);
      // TD: Maschinen arbeiten nur während einer Runde, der Shop ist dann zu
      if (!td || td.state === 'wave') machines.update(dt, t, [...(operating?.owner === 'me' ? [operating] : []), ...(online ? online.operated() : [])]);
      if (td && td.state === 'wave' && game.ui === 'shop') { closeUI(true); hud.toast('Die Runde läuft - der Shop ist zu'); }
      drops.update(dt, t, player.state, game.ui === 'inv' || game.ui === 'chest' || game.ui === 'balloon' ? null : inv, (type, n) => { audio.pickup(); hud.floatText(player.state.pos.clone().setY(player.state.pos.y + 1.2), `+${n} ${ITEMS[type].name}`, '#e8f0e0'); });
      const { mineInfo, aim } = combat.update(dt, camera, game.mouseDown && !pd && !game.ui, player.state.pos.z);
      balloons.update(dt);
      // Zuckerrohr: F gedrückt halten
      const hv = game.harvest;
      if (hv) {
        if (!player.keys.has('KeyF') || game.ui || cane.look(camera) !== hv.patch) game.harvest = null;
        else if ((hv.t += dt) >= CANE.harvestSeconds) {
          game.harvest = null;
          if (cane.harvest(hv.patch)) {
            combat.give('sugarcane', CANE.yield, feetDrop()); audio.pickup();
            hud.floatText(player.state.pos.clone().setY(player.state.pos.y + 1.2), `+${CANE.yield} Zuckerrohr`, '#e8f0e0');
          }
        }
      }
      if (!pd && !game.ui) {
        const own = lookedMachine(6), shop = lookedShop(), cn = !mineInfo && !aim && cane.look(camera);
        if (game.harvest) hud.set('target', `Zuckerrohr ernten · ${Math.round(game.harvest.t / CANE.harvestSeconds * 100)} %`);
        else if (cn) hud.set('target', cn.grown >= 1 ? 'Zuckerrohr' : `Zuckerrohr · ${Math.round(cn.grown * 100)} %`);
        else if (mineInfo) hud.set('target', `${mineInfo.name} abbauen (${mineInfo.tool})`);
        else if (aim) hud.set('target', aim.piece && aim.piece.owner === 'enemy' ? pieceText(aim.piece, aim.dist) : `ca. ${Math.round(aim.dist)} m`);
        else if (operating) hud.set('target', `Du bedienst: ${machines.status(operating)}`);
        else if (shop) hud.set('target', 'Shop');
        else if (own) hud.set('target', machines.status(own));
        else {
          const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
          const look = builder.pickPiece(camera.position, dir, 300, p => p.owner === 'enemy');
          let txt = look ? pieceText(look.piece, look.dist) : '';
          if (!look && game.zoom) { const h = groundHit(400); if (h) txt = `Entfernung ${Math.round(h.distance)} m`; }
          hud.set('target', txt);
        }
      }
      if (!online && game.mode === 'practice' && !pieces.core('enemy')) game.over = true;
      // Pflanz-Markierung, Fernrohr-Zoom
      const sp = inv.held === 'sugarcane' && !game.ui ? plantSpot() : null;
      cane.showMarker(sp?.x, sp?.z, sp && !sp.reason);
      if (game.ui === 'machine') { shopT -= dt; if (shopT <= 0) { shopT = 0.5; renderMachine(); } }
      if (game.ui === 'shop' || game.ui === 'chest' || game.ui === 'balloon') { shopT -= dt; if (shopT <= 0) { shopT = 0.5; if (game.ui === 'shop') renderShop(); else { const sig = JSON.stringify(chestSlots); if (sig !== chestSig) { chestSig = sig; invUI.render(); if (game.ui === 'chest' && game.chestPiece && allyPiece(game.chestPiece)) online.chestChanged(game.chestPiece, chestSlots); } } } }
    }
    cane.update(dt);
    td?.update(dt, camera);
    tutorial?.update(dt);
    // Fernrohr: Rechtsklick halten zoomt
    const zoom = game.zoom && inv.held === 'telescope' && !game.ui && game.phase === 'battle';
    const fov = zoom ? 14 : BASE_FOV;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix(); }
    hud.el('scope').hidden = !zoom;
    updateMechHighlight();
    updateHud();
  }
}

function loop() {
  requestAnimationFrame(loop);
  frameNo++;
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const battle = game.phase === 'battle';
  if (simulating()) simulate(dt, t);
  coreZoneMesh.visible = game.started && game.phase === 'prep';
  online?.update(dt, camera);
  const ps = player.state;
  hand.update(dt, camera, {
    visible: battle && !game.ui && !game.paused,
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

// Online im Hintergrund-Tab: dort schläft requestAnimationFrame, also per Timer weiterrechnen (ohne Zeichnen)
let hiddenLast = 0;
setInterval(() => {
  if (!online || !document.hidden) { hiddenLast = 0; return; }
  const now = performance.now();
  let left = hiddenLast ? Math.min((now - hiddenLast) / 1000, 3) : 0.05;
  hiddenLast = now;
  while (left > 0) { const dt = Math.min(0.05, left); left -= dt; if (simulating()) simulate(dt, clock.elapsedTime += dt); online.update(dt, camera); }
}, 250);

player.update(0, world.colliders, MAP.barrierZ, []);
updateHud();
loop();
window.__game = { game, world, pieces, player, builder, combat, machines, drops, inv, camera, renderer, audio, openUI, closeUI, online: null, cane, balloons };
