import * as THREE from 'three';
import { MAP, PHASE, PIECES, DUMMY_BASE, pieceById } from './data.js';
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

// Dummy-Basis des Gegners (gespiegelt auf z < 0)
for (const e of DUMMY_BASE) {
  const def = pieceById[e.id];
  const z = -e.z;
  pieces.add(def, e.x, e.y ?? world.ground(e.x, z), z, e.rot ?? 0, 'enemy');
}

// ---------- Spielzustand ----------
const game = { phase: 'prep', time: PHASE.prepSeconds, startCoins: PHASE.startCoins, paused: true, over: false, mouseDown: false, rmb: false, fallbackLook: false };

function startBattle(auto) {
  if (game.phase !== 'prep') return;
  if (!pieces.core('me')) {
    if (!auto) return hud.toast('Platziere zuerst dein Kerngebäude (Taste 0)');
    const core = pieceById.core;
    pieces.add(core, 0, world.ground(0, 34), 34, 0, 'me');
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
canvas.addEventListener('mousedown', e => {
  if (game.paused || game.over) return;
  if (e.button === 2) { game.rmb = true; return; }
  if (e.button !== 0) return;
  game.mouseDown = true;
  if (game.phase === 'prep') {
    const def = PIECES[builder.state.index];
    if (!builder.state.valid) { audio.error(); return hud.toast(builder.state.reason || 'Hier geht das nicht'); }
    const p = builder.place();
    if (p) { game.startCoins -= def.price; audio.place(def.material); }
  } else if (combat.state.slot > 0) combat.startCharge();
});
addEventListener('mouseup', e => {
  if (e.button === 2) game.rmb = false;
  if (e.button !== 0) return;
  game.mouseDown = false;
  if (game.phase === 'battle') combat.release(camera);
});
addEventListener('wheel', e => {
  if (game.paused) return;
  const d = Math.sign(e.deltaY);
  if (game.phase === 'prep') builder.select(builder.state.index + d);
  else combat.state.slot = (combat.state.slot + d + 3) % 3;
  audio.select();
}, { passive: true });
addEventListener('keydown', e => {
  player.keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && game.fallbackLook && !game.paused) return pause();
  if (game.paused || game.over) return;
  if (e.code === 'KeyM') hud.toast(audio.toggleMute() ? 'Ton aus' : 'Ton an');
  if (game.phase === 'prep') {
    const idx = PIECES.findIndex(p => p.key === e.code);
    if (idx >= 0) { builder.select(idx); audio.select(); }
    if (e.code === 'KeyR') { builder.rotate(e.shiftKey ? -1 : 1); audio.rotate(); }
    if (e.code === 'KeyX') {
      const p = builder.removeLooked(camera);
      if (p) { game.startCoins += p.def.price; audio.remove(); hud.toast(`${p.def.name} abgerissen, +${p.def.price} Start-Coins`); }
    }
    if (e.code === 'Enter') startBattle(false);
  } else {
    const digit = /^Digit([1-3])$/.exec(e.code);
    if (digit) { combat.state.slot = Number(digit[1]) - 1; combat.clear(); audio.select(); }
    if (e.code === 'KeyF') combat.pickApple(camera);
  }
});
addEventListener('keyup', e => player.keys.delete(e.code));
addEventListener('blur', () => { player.keys.clear(); game.mouseDown = false; });

// ---------- HUD-Texte ----------
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SLOTS = () => [
  { key: '1', name: 'Hand', sub: 'abbauen' },
  { key: '2', name: 'Stein', sub: `${combat.inv.stone}x` },
  { key: '3', name: 'Apfel', sub: `${combat.inv.apple}x` },
];

function updateHud(dt) {
  const prep = game.phase === 'prep';
  hud.set('phase', prep ? 'Vorbereitung' : 'Test-Kampf');
  hud.set('timer', fmtTime(game.time));
  hud.set('coinsLabel', prep ? 'Start-Coins' : 'Münzen');
  hud.set('coins', String(prep ? game.startCoins : combat.state.coins));
  hud.set('hpOwn', pieces.totalHp('me').toLocaleString('de-DE'));
  hud.set('hpEnemy', pieces.totalHp('enemy').toLocaleString('de-DE'));
  hud.set('inv', prep ? '' : `Stein ${combat.inv.stone} · Holz ${combat.inv.wood} · Eisen ${combat.inv.iron} · Schwefel ${combat.inv.sulfur} · Äpfel ${combat.inv.apple}`);

  if (prep) {
    hud.hotbar(PIECES.map(p => ({ key: p.label, name: p.name, sub: p.unique ? (pieces.core('me') ? 'steht' : 'gratis') : `${p.price}`, disabled: p.price > game.startCoins || (!!p.unique && !!pieces.core('me')) })), builder.state.index);
    const def = PIECES[builder.state.index];
    const s = builder.state;
    hud.set('target', s.place ? (s.valid ? `${def.name} · ${def.price} Coins · ${def.hp ?? def.price} HP · ${s.curRot ?? s.rot}°` : s.reason) : (s.reason || ''));
    hud.set('hint', 'Linksklick platzieren · R drehen · X abreißen · Boden an Wand zielen = 1. Etage · Enter: Kampf starten');
  } else {
    hud.hotbar(SLOTS(), combat.state.slot);
    hud.set('hint', '1 Hand: Linksklick halten = abbauen · 2/3 werfen: halten = weiter · F Apfel pflücken');
  }
  hud.el('charge').style.width = `${Math.round((combat.state.charging ? combat.state.charge : 0) * 100)}%`;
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

    if (game.phase === 'prep') builder.update(camera, game.startCoins, player.playerBox, true);
    else {
      const { mineInfo, aim } = combat.update(dt, camera, game.mouseDown, player.state.pos.z);
      if (mineInfo) hud.set('target', `${mineInfo.name} abbauen ${'▮'.repeat(Math.ceil(mineInfo.progress * 8)).padEnd(8, '▯')}`);
      else if (aim) hud.set('target', aim.piece && aim.piece.owner === 'enemy' ? `${aim.piece.def.name} · ${aim.piece.hp}/${aim.piece.maxHp} HP · ${Math.round(aim.dist)} m` : `ca. ${Math.round(aim.dist)} m`);
      else {
        const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
        const look = builder.pickPiece(camera.position, dir, 140, p => p.owner === 'enemy');
        hud.set('target', look ? `${look.piece.def.name} · ${look.piece.hp}/${look.piece.maxHp} HP · ${Math.round(look.dist)} m` : '');
      }
      if (!pieces.core('enemy')) game.over = true;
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
player.update(0, world.colliders, MAP.barrierZ, []);
updateHud(0);
loop();
window.__game = { game, world, pieces, player, builder, combat, camera, renderer, audio };
