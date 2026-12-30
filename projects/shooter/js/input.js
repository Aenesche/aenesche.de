/* Tastatur, Maus und Touch. sample() liefert den Zustand für einen Tick. */
import { BTN } from '../shared/const.js';

const KEYS = { Space: BTN.JUMP, ShiftLeft: BTN.CROUCH, ShiftRight: BTN.CROUCH, KeyC: BTN.CROUCH, ControlLeft: BTN.CROUCH, KeyR: BTN.RELOAD, KeyG: BTN.NADE, KeyQ: BTN.NADE, KeyE: BTN.ABILITY, KeyX: BTN.ULT, KeyF: BTN.ULT };
const MOVE = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
const TBTN = { fire: BTN.FIRE, jump: BTN.JUMP, crouch: BTN.CROUCH, reload: BTN.RELOAD, nade: BTN.NADE, ability: BTN.ABILITY, ult: BTN.ULT };
const $ = (id) => document.getElementById(id);

export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas; this.ui = ui;
    this.yaw = 0; this.pitch = 0; this.zoomSens = 1; this.weapon = 0;
    this.on = false; this.noLock = !canvas.requestPointerLock;
    this.onEscape = this.onTab = this.onStatsKey = null;
    this.keys = new Set(); this.mouse = 0; this.latch = 0; this.tzoom = false;
    this.stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.look = new Map();   // Finger, die den Blick steuern
    this.tbtn = new Map();   // Finger auf Knöpfen
    this.touch = false; this.setTouch(matchMedia('(pointer: coarse)').matches);
    this.unlockAt = 0; this.wheelAt = 0;
    this.bindKeys(); this.bindMouse(); this.bindTouch();
    ui.onKit = () => this.openKit();
  }

  setTouch(v) {
    if (this.touch === v) return;
    this.touch = v; document.body.classList.toggle('touch', v);
    if (!v) this.clearTouch();
    this.hint();
  }

  get locked() { return document.pointerLockElement === this.canvas; }
  hint() { $('lockhint').hidden = !(this.on && !this.touch && !this.noLock && !this.locked); }

  enable(on) {
    this.on = !!on;
    if (!on) { this.clear(); this.onTab?.(false); if (this.locked) { this.quiet = true; document.exitPointerLock(); } }
    this.hint();
  }

  clear() { this.keys.clear(); this.mouse = 0; this.latch = 0; this.tzoom = false; this.clearTouch(); }

  clearTouch() {
    if (!this.look) return;
    this.look.clear(); this.stick.id = null; this.stick.x = this.stick.y = 0; this.tzoom = false;
    for (const b of this.tbtn.values()) b.classList.remove('down');
    this.tbtn.clear();
    document.querySelector('[data-t=zoom]').classList.remove('down');
    this.drawStick();
  }

  requestLock() {
    if (this.touch || this.noLock || this.locked || performance.now() - (this.askedAt ?? -1e4) < 600) return;
    this.askedAt = performance.now();   // zwei Anfragen gleichzeitig verwirren Chrome
    const fail = (e) => { this.askedAt = -1e4; if (e?.name === 'NotSupportedError' && !this.rawFail) { this.rawFail = true; this.requestLock(); } this.hint(); };
    try {
      const p = this.rawFail ? this.canvas.requestPointerLock() : this.canvas.requestPointerLock({ unadjustedMovement: true });
      p?.catch?.(fail);
    } catch (e) { this.noLock = true; this.hint(); }
  }

  /* Drückt kurz genug, dass kein Tick es sähe? latch merkt es sich. */
  press(bit) {
    if (this.ui.dead && (bit === BTN.JUMP || bit === BTN.FIRE)) { this.ui.h.respawn?.(); return; }
    this.latch |= bit;
  }

  sample() {
    let btn = this.latch | this.mouse; this.latch = 0;
    let f = 0, s = 0;
    for (const k of this.keys) {
      if (KEYS[k]) btn |= KEYS[k];
      const m = MOVE[k]; if (m === 'u') f++; else if (m === 'd') f--; else if (m === 'r') s++; else if (m === 'l') s--;
    }
    if (this.stick.id !== null) { f -= this.stick.y; s += this.stick.x; }
    for (const b of this.tbtn.values()) btn |= TBTN[b.dataset.t] || 0;
    if (this.tzoom) btn |= BTN.ZOOM;
    if (this.touch && this.ui.settings.touchFire && this.ui.hasTarget) btn |= BTN.FIRE;
    if (!this.on) { btn = 0; f = s = 0; }
    return { btn, f: Math.max(-1, Math.min(1, f)), s: Math.max(-1, Math.min(1, s)), weapon: this.weapon };
  }

  turn(dx, dy, k) {
    const s = this.ui.settings, q = k * s.sens * this.zoomSens;
    this.yaw = (this.yaw - dx * q) % (Math.PI * 2);
    this.pitch = Math.max(-1.54, Math.min(1.54, this.pitch - dy * q * (s.invertY ? -1 : 1)));
  }

  bindKeys() {
    addEventListener('keydown', (e) => {
      if (!this.on || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
        if (e.code === 'Escape' && !e.repeat && this.escFree()) { if (this.ui.locker.tab) this.ui.locker.close(); else this.onEscape?.(); }
        return;
      }
      if (e.metaKey || e.altKey) return;
      const c = e.code;
      if (KEYS[c] || MOVE[c] || c === 'Tab' || c === 'F2' || /^Digit[1-4]$/.test(c)) e.preventDefault();
      if (e.repeat) return;
      if (c === 'Escape') { if (this.escFree()) this.onEscape?.(); return; }
      if (c === 'Tab') { this.onTab?.(true); return; }
      if (c === 'F2') { this.onStatsKey?.(); return; }
      // kurz warten, damit ein Waffenwechsel im Moment des Todes nicht die Figur tauscht
      if (this.ui.dead && /^Digit[1-5]$/.test(c)) { if (performance.now() - this.ui.deadAt > 900) this.ui.pickChar?.(+c[5] - 1); return; }
      if (c === 'KeyB') { this.openKit(); return; }
      if (/^Digit[1-4]$/.test(c)) { this.weapon = +c[5] - 1; return; }
      this.keys.add(c);
      if (KEYS[c]) this.press(KEYS[c]);
    });
    addEventListener('keyup', (e) => {
      if (e.code === 'Tab') this.onTab?.(false);
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => { this.clear(); this.onTab?.(false); });
    // Strg+W beim Rutschen soll nicht einfach den Tab schließen
    addEventListener('beforeunload', (e) => { if (this.on && this.keys.has('ControlLeft')) e.preventDefault(); });
  }
  /* Pause plus Ausrüstung in einem Griff */
  openKit() { if (!this.on) return; this.onEscape?.(); this.ui.openKit(); }
  escFree() { return !this.locked && performance.now() - this.unlockAt > 300; }

  bindMouse() {
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => {
      if (!this.on || this.synthetic()) return;
      this.setTouch(false);
      if (!this.locked && !this.noLock) { this.requestLock(); return; }
      if (e.button === 0) { this.mouse |= BTN.FIRE; this.press(BTN.FIRE); }
      if (e.button === 2) this.mouse |= BTN.ZOOM;
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse &= ~BTN.FIRE; if (e.button === 2) this.mouse &= ~BTN.ZOOM; });
    addEventListener('mousemove', (e) => {
      if (!this.on || this.touch || !(this.locked || this.noLock)) return;
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // Sprünge mancher Browser
      this.turn(e.movementX, e.movementY, 0.0022);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => {
      if (!this.on) return;
      const t = performance.now(); if (t - this.wheelAt < 90 || !e.deltaY) return;
      this.wheelAt = t; this.weapon = (this.weapon + (e.deltaY > 0 ? 1 : 3)) % 4;
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) { this.had = true; this.askedAt = -1e4; }
      else {
        this.unlockAt = performance.now(); this.mouse = 0;
        const had = this.had; this.had = false;
        if (had && this.on && !this.quiet) this.onEscape?.();
        this.quiet = false;
      }
      this.hint();
    });
  }
  synthetic() { return performance.now() - (this.touchAt || -1e4) < 800; } // von iOS nachgereichte Mausklicks

  bindTouch() {
    const hud = $('hud'), c = this.canvas;
    const start = (e) => {
      if (!this.on) return;
      this.touchAt = performance.now(); this.setTouch(true);
      for (const t of e.changedTouches) {
        const b = t.target.closest?.('button');
        if (b?.dataset.t) {
          const k = b.dataset.t;
          if (k === 'zoom') { this.tzoom = !this.tzoom; b.classList.toggle('down', this.tzoom); }
          else { this.tbtn.set(t.identifier, b); b.classList.add('down'); this.press(TBTN[k]); }
          this.look.set(t.identifier, [t.clientX, t.clientY]);
        } else if (b?.dataset.w) this.weapon = +b.dataset.w;
        else if (b) continue;                       // Pause & Co. behalten ihren Klick
        else if (t.clientX < innerWidth * 0.45 && this.stick.id === null) {
          Object.assign(this.stick, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 }); this.drawStick();
        } else this.look.set(t.identifier, [t.clientX, t.clientY]);
        if (e.cancelable) e.preventDefault();
      }
    };
    const move = (e) => {
      if (!this.on) return;
      this.touchAt = performance.now();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          let x = (t.clientX - this.stick.ox) / 50, y = (t.clientY - this.stick.oy) / 50; const l = Math.hypot(x, y);
          if (l > 1) { x /= l; y /= l; this.stick.ox = t.clientX - x * 50; this.stick.oy = t.clientY - y * 50; }
          const dead = l < 0.14; this.stick.x = dead ? 0 : x; this.stick.y = dead ? 0 : y; this.drawStick();
        } else {
          const p = this.look.get(t.identifier); if (!p) continue;
          this.turn(t.clientX - p[0], t.clientY - p[1], 0.0052); p[0] = t.clientX; p[1] = t.clientY;
        }
      }
      if (e.cancelable) e.preventDefault();
    };
    const end = (e) => {
      this.touchAt = performance.now();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; this.drawStick(); }
        this.look.delete(t.identifier);
        const b = this.tbtn.get(t.identifier);
        if (b) { this.tbtn.delete(t.identifier); if (![...this.tbtn.values()].includes(b)) b.classList.remove('down'); }
      }
    };
    for (const n of [c, hud]) {
      n.addEventListener('touchstart', start, { passive: false }); n.addEventListener('touchmove', move, { passive: false });
      n.addEventListener('touchend', end); n.addEventListener('touchcancel', end);
    }
    for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => { if (this.on) e.preventDefault(); });
    $('b-pause').addEventListener('click', () => this.onEscape?.());
    let tab = false; $('b-score').addEventListener('click', () => { tab = !tab; this.onTab?.(tab); });
  }

  drawStick() {
    const s = this.stick, e = $('stick'), a = s.id !== null;
    e.classList.toggle('on', a);
    e.style.left = a ? s.ox + 'px' : ''; e.style.top = a ? s.oy + 'px' : ''; e.style.bottom = a ? 'auto' : '';
    e.firstChild.style.transform = a ? `translate(${s.x * 46}px,${s.y * 46}px)` : '';
  }
}
