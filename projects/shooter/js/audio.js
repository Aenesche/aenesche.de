/* Alle Geräusche werden live erzeugt, es gibt keine Audiodateien. */
import { MAT } from '../shared/const.js';

const MAX_VOICES = 34;
const R = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() { this.vol = 0.45; this.voices = 0; this.l = [0, 0, 0, 0]; this.last = {}; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.vol;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 9; comp.attack.value = 0.002; comp.release.value = 0.16;
      comp.connect(this.master); this.master.connect(c.destination); this.bus = comp;
      const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {});
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  setListener(x, y, z, yaw) { this.l = [x, y, z, yaw]; }

  /* Drosselt gleichartige Geräusche */
  gap(key, ms) { const t = performance.now(); if (t - (this.last[key] || -1e9) < ms) return false; this.last[key] = t; return true; }

  /* Ein Geräusch: gibt eine Eingangsstufe mit Lautstärke, Dumpfheit und Richtung zurück */
  voice(gain, dur, pos, reach = 11) {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.vol) return null;
    let pan = 0, cut = 0;
    if (pos) {
      const dx = pos[0] - this.l[0], dy = pos[1] - this.l[1], dz = pos[2] - this.l[2], d = Math.hypot(dx, dy, dz);
      gain /= 1 + Math.pow(d / reach, 1.7);
      if (d > 0.5) pan = (dx * Math.cos(this.l[3]) - dz * Math.sin(this.l[3])) / d * 0.8;
      cut = Math.max(700, 17000 / (1 + d / 14));
      if (gain < 0.012) return null;
    }
    // Leise Stimmen fallen zuerst weg, wenn es voll wird
    const full = this.voices / MAX_VOICES;
    if (full >= 1 ? pos || this.voices > MAX_VOICES + 10 : pos && gain < full * full * 0.3) return null;
    this.voices++; setTimeout(() => { this.voices--; g.disconnect(); }, dur * 1000 + 120);
    const g = c.createGain(); g.gain.value = gain; let o = g;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); o = f; }
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; o.connect(p); o = p; }
    o.connect(this.bus);
    return g;
  }
  env(out, vol, t, dur, att = 0.001) {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dur);
    g.connect(out); return g;
  }
  hiss(out, vol, dur, type, f0, f1, { q = 0.8, at = 0, att } = {}) {
    if (!out) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(f); f.connect(this.env(out, vol, t, dur, att)); s.start(t, Math.random() * 1.5); s.stop(t + dur + (att || 0) + 0.02);
  }
  tone(out, vol, dur, type, f0, f1, { at = 0, att } = {}) {
    if (!out) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(this.env(out, vol, t, dur, att)); o.start(t); o.stop(t + dur + (att || 0) + 0.02);
  }

  shot(w, x, y, z, own) {
    const p = own ? null : [x, y, z], k = R(0.94, 1.06);
    if (!own && !this.gap('shot', 12)) return;
    if (w === 0) {
      const v = this.voice(own ? 0.5 : 0.6, 0.2, p, 12);
      this.hiss(v, 0.9, 0.07, 'bandpass', 2600 * k, 900); this.tone(v, 0.9, 0.09, 'triangle', 210 * k, 55); this.hiss(v, 0.25, 0.16, 'highpass', 3500, 2000);
    } else if (w === 1) {
      const v = this.voice(own ? 0.8 : 0.9, 0.42, p, 15);
      this.hiss(v, 1, 0.2, 'lowpass', 5200 * k, 300); this.tone(v, 1, 0.2, 'sine', 150 * k, 38); this.hiss(v, 0.3, 0.36, 'bandpass', 900, 300);
      if (own) this.hiss(v, 0.3, 0.05, 'bandpass', 1900, 1300, { q: 4, at: 0.3 });
    } else if (w === 2) {
      const v = this.voice(own ? 0.8 : 1, 0.8, p, 26);
      this.hiss(v, 1, 0.06, 'highpass', 1800, 1200); this.tone(v, 1, 0.22, 'triangle', 320 * k, 42); this.hiss(v, 0.4, 0.7, 'bandpass', 1500, 250, { at: 0.02 });
    } else if (w === 4) {
      const v = this.voice(own ? 0.36 : 0.45, 0.12, p, 10);
      this.hiss(v, 0.8, 0.035, 'bandpass', 3800 * k, 1800, { q: 1.4 }); this.tone(v, 0.8, 0.05, 'square', 420 * k, 130); this.hiss(v, 0.4, 0.03, 'highpass', 5200, 4000, { at: 0.03 });
    } else if (w === 5) {
      const v = this.voice(own ? 0.75 : 0.9, 0.5, p, 19);
      this.hiss(v, 1, 0.09, 'lowpass', 7000 * k, 700); this.tone(v, 1.1, 0.17, 'triangle', 240 * k, 44); this.tone(v, 0.22, 0.25, 'sine', 1900 * k, 1820, { at: 0.01 }); this.hiss(v, 0.3, 0.4, 'bandpass', 1200, 300, { at: 0.02 });
    } else if (w === 6) {
      const v = this.voice(own ? 0.6 : 0.7, 0.5, p, 13);
      this.tone(v, 0.8, 0.08, 'triangle', 190, 60); this.tone(v, 0.3, 0.42, 'sawtooth', 620 * k, 1900 * k, { att: 0.02 }); this.hiss(v, 0.5, 0.4, 'bandpass', 2600, 5200, { q: 3, att: 0.02 });
    } else if (w === 7) {
      const v = this.voice(own ? 0.5 : 0.6, 0.14, p, 11);
      this.tone(v, 1, 0.055, 'square', 95 * k, 48); this.hiss(v, 0.8, 0.05, 'bandpass', 1500 * k, 600, { q: 1.2 }); this.tone(v, 0.35, 0.05, 'triangle', 780 * k, 640);
    } else if (w === 8) {
      const v = this.voice(own ? 0.4 : 0.45, 0.3, p, 9);
      this.hiss(v, 0.8, 0.16, 'bandpass', 500, 1500, { att: 0.03 }); this.tone(v, 0.3, 0.05, 'square', 1250, 1250, { at: 0.1 });
    } else {
      const v = this.voice(own ? 0.75 : 0.8, 0.6, p, 15);
      this.tone(v, 1, 0.2, 'sine', 120 * k, 45); this.hiss(v, 0.7, 0.5, 'bandpass', 500, 2600, { q: 0.6 });
    }
  }
  explosion(x, y, z, size = 5) {
    if (!this.gap('boom', 30)) return;
    const s = Math.min(1.6, size / 5), d = 0.7 + s * 0.5, v = this.voice(1.1, d + 0.2, [x, y, z], 20 * s);
    this.hiss(v, 1, 0.09, 'lowpass', 9000, 1200); this.tone(v, 1.3, 0.5, 'sine', 115, 26); this.hiss(v, 0.9, d, 'lowpass', 1500, 70);
    for (let i = 0; i < 4; i++) this.hiss(v, 0.16, 0.06, 'bandpass', R(900, 2600), 700, { q: 3, at: R(0.2, d) });
  }
  collapse(x, y, z, size = 100) {
    const big = Math.min(1, Math.log10(Math.max(10, size)) / 3.6);
    if (!this.gap('coll', big > 0.6 ? 60 : 160)) return;
    const d = 0.4 + big * big * 2.6, v = this.voice(0.35 + big * 0.95, d + 0.5, [x, y, z], 10 + big * 24);
    this.hiss(v, 1, d, 'lowpass', 420, 60, { att: 0.12 * d }); if (big > 0.5) this.tone(v, 0.8, d, 'sine', 52, 24, { att: 0.2 });
    const n = Math.round(4 + big * 18); // einzelne Brocken
    for (let i = 0; i < n; i++) this.hiss(v, R(0.15, 0.5), R(0.04, 0.12), 'bandpass', R(250, 1600), R(120, 400), { q: 2.5, at: R(0, d * 0.9) });
  }
  impact(mat, x, y, z) {
    if (!this.gap('imp', 28)) return;
    const p = [x, y, z];
    if (mat === MAT.GLASS) { const v = this.voice(0.45, 0.35, p, 9); this.hiss(v, 0.7, 0.05, 'highpass', 5000, 4000); for (let i = 0; i < 4; i++) this.tone(v, 0.25, 0.16, 'sine', R(2600, 6400), R(2200, 5000), { at: R(0, 0.12) }); }
    else if (mat >= MAT.STEEL && mat <= MAT.ORANGE) { const v = this.voice(0.4, 0.3, p, 9), f = R(700, 1300); this.tone(v, 0.5, 0.22, 'square', f, f * 0.96); this.tone(v, 0.4, 0.16, 'sine', f * 2.76, f * 2.7); this.hiss(v, 0.6, 0.03, 'highpass', 3000, 2000); }
    else if (mat === MAT.WOOD || mat === MAT.TRUNK) { const v = this.voice(0.5, 0.12, p, 9); this.tone(v, 0.8, 0.07, 'triangle', R(300, 420), 160); this.hiss(v, 0.5, 0.05, 'bandpass', 1400, 700); }
    else { const v = this.voice(0.45, 0.14, p, 9); this.hiss(v, 0.9, 0.09, 'bandpass', R(1100, 1900), 400, { q: 1.4 }); }
  }
  step(x, y, z, own) {
    if (!own && !this.gap('step', 45)) return;
    const v = this.voice(own ? 0.13 : 0.3, 0.12, own ? null : [x, y, z], 5);
    this.hiss(v, 0.8, 0.06, 'lowpass', R(500, 800), 180); this.tone(v, 0.5, 0.05, 'sine', 95, 50);
  }
  reload(w) {
    const v = this.voice(0.3, 1.2), len = [1.4, 1.8, 2.1, 2.3, 1.3, 1.6, 1.8, 1.5, 2.8][w] || 1.5;
    this.click(v, 1400, 0); this.click(v, 900, len * 0.45);
    const e = this.voice(0.34, len + 0.2); this.click(e, 1700, len * 0.82); this.click(e, 700, len * 0.9);
    if (w === 5) for (let i = 0; i < 5; i++) this.click(v, 2400, 0.35 + i * 0.13);      // Trommel
    if (w === 7) this.hiss(e, 0.4, 0.7, 'highpass', 3500, 6000, { at: 0.3, att: 0.1 }); // Druckluft
  }
  click(v, f, at) { this.hiss(v, 0.9, 0.035, 'bandpass', f, f * 0.7, { q: 4, at }); this.tone(v, 0.4, 0.03, 'square', f * 0.5, f * 0.3, { at }); }
  empty() { if (this.gap('empty', 150)) this.click(this.voice(0.25, 0.1), 2000, 0); }
  hit(head) { const v = this.voice(0.3, 0.14); this.tone(v, 0.7, 0.05, 'square', head ? 1900 : 1150, head ? 1700 : 900); if (head) this.tone(v, 0.6, 0.1, 'sine', 2850, 2700, { at: 0.03 }); }
  kill() { const v = this.voice(0.38, 0.4); this.tone(v, 0.8, 0.1, 'triangle', 520, 500); this.tone(v, 0.8, 0.22, 'triangle', 784, 770, { at: 0.08 }); this.tone(v, 0.9, 0.14, 'sine', 160, 50); }
  hurt() { if (!this.gap('hurt', 90)) return; const v = this.voice(0.5, 0.25); this.tone(v, 1, 0.15, 'sine', 170, 60); this.hiss(v, 0.4, 0.1, 'lowpass', 900, 200); }
  jump() { this.hiss(this.voice(0.14, 0.15), 0.8, 0.1, 'bandpass', 500, 1100); }
  land() { const v = this.voice(0.3, 0.2); this.tone(v, 0.9, 0.1, 'sine', 110, 45); this.hiss(v, 0.6, 0.09, 'lowpass', 900, 200); }
  /* Einrutschen: Schlag plus Anreißen, jump = aus dem Sprung, dann mit mehr Wucht */
  slide(jump) {
    const v = this.voice(jump ? 0.5 : 0.3, 0.6);
    this.hiss(v, 0.8, 0.28, 'bandpass', 700, 2300, { q: 0.8, att: 0.02 });
    if (jump) { this.tone(v, 1, 0.16, 'sine', 130, 42); this.hiss(v, 0.9, 0.1, 'lowpass', 1100, 200); }
  }
  /* Schleifen, jedes Bild mit dem Tempo aufrufen. 0 = aus, dann huscht es kurz nach. */
  slideLoop(speed) {
    const c = this.ctx; let l = this.sl;
    if (!speed) {
      if (!l) return;
      this.sl = null; const t = c.currentTime;
      l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.035); l.a.stop(t + 0.3); l.b.stop(t + 0.3);
      setTimeout(() => l.g.disconnect(), 450);
      if (l.sp > 6) this.hiss(this.voice(0.2 + l.sp * 0.014, 0.4), 0.8, 0.26, 'bandpass', 1100, 420, { q: 0.7, att: 0.05 });
      return;
    }
    if (!c || c.state !== 'running' || !this.vol) return;
    if (!l) {
      const src = (type, q, to) => { const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; s.connect(f); f.connect(to); s.start(0, Math.random()); return [s, f]; };
      const g = c.createGain(); g.gain.value = 0; g.connect(this.bus);
      const lo = c.createGain(); lo.gain.value = 1.5; lo.connect(g);
      const [a, fa] = src('bandpass', 0.9, g), [b, fb] = src('lowpass', 0.7, lo);
      l = this.sl = { g, a, b, fa, fb, sp: 0 };
    }
    const t = c.currentTime, k = Math.min(1, speed / 15); l.sp = speed;
    l.g.gain.setTargetAtTime(0.06 + 0.2 * k * k, t, 0.03);
    l.fa.frequency.setTargetAtTime(500 + 1900 * k + Math.random() * 180, t, 0.03); l.fb.frequency.setTargetAtTime(90 + 200 * k, t, 0.05);
    l.a.playbackRate.setTargetAtTime(0.6 + 0.6 * k, t, 0.05);
  }
  slideOther(x, y, z) { if (this.gap('slo', 80)) this.hiss(this.voice(0.4, 0.6, [x, y, z], 8), 0.8, 0.5, 'bandpass', 1500, 500, { q: 0.7, att: 0.03 }); }
  readyTick() { const v = this.voice(0.32, 0.2); this.tone(v, 0.7, 0.09, 'triangle', 660, 650); this.hiss(v, 0.3, 0.03, 'bandpass', 2400, 1800, { q: 5 }); }
  /* Baustellenhupe */
  roundStart() { const v = this.voice(0.42, 0.8); [220, 277, 330].forEach((f) => this.tone(v, 0.32, 0.5, 'sawtooth', f, f * 0.995, { att: 0.02 })); this.tone(v, 0.5, 0.3, 'triangle', 880, 875); }
  roundWon(won) { const v = this.voice(0.36, 0.8); (won ? [523, 784] : [392, 311]).forEach((f, i) => this.tone(v, 0.6, 0.32, 'triangle', f, f, { at: i * 0.13, att: 0.008 })); }
  pickup(gun) { const v = this.voice(0.4, 0.4); this.click(v, gun ? 900 : 1600, 0); this.click(v, gun ? 1500 : 2200, 0.09); this.tone(v, 0.35, 0.12, 'triangle', gun ? 520 : 700, gun ? 780 : 1050, { at: 0.05 }); }
  nadeBounce(x, y, z) { const v = this.voice(0.45, 0.15, [x, y, z], 9), f = R(650, 850); this.tone(v, 0.7, 0.08, 'triangle', f, f * 0.8); this.hiss(v, 0.5, 0.03, 'highpass', 2000, 1500); }
  ui() { this.click(this.voice(0.16, 0.08), 1100, 0); }
  roundEnd(won) { const v = this.voice(0.4, 1.4); (won ? [392, 494, 587, 784] : [392, 370, 330, 294]).forEach((f, i) => { this.tone(v, 0.5, 0.4, 'triangle', f, f, { at: i * 0.14, att: 0.01 }); this.tone(v, 0.2, 0.3, 'sine', f * 2, f * 2, { at: i * 0.14 }); }); }

  /* kind = ABIL */
  ability(kind, x, y, z, own) {
    const p = own ? null : [x, y, z], v = this.voice(own ? 0.6 : 0.8, 1.6, p, 18);
    if (!v) return;
    if (kind === 0) for (let i = 0; i < 6; i++) { this.hiss(v, 0.7, 0.07, 'bandpass', 700 + i * 90, 300, { q: 1.5, at: i * 0.055 }); this.tone(v, 0.6, 0.06, 'triangle', 150 + i * 14, 80, { at: i * 0.055 }); }
    else if (kind === 1) { this.tone(v, 1, 0.5, 'sine', 90, 34); this.hiss(v, 0.9, 0.7, 'lowpass', 900, 90, { att: 0.05 }); for (let i = 0; i < 5; i++) this.tone(v, 0.7, 0.09, 'square', 70, 45, { at: i * 0.09 }); }
    else if (kind === 2) { this.hiss(v, 0.6, 0.25, 'bandpass', 900, 4200, { q: 2 }); this.tone(v, 0.5, 0.14, 'square', 1300, 1240, { at: 0.12 }); this.tone(v, 0.14, 0.5, 'sawtooth', 240, 720, { at: 0.16 }); }
    else if (kind === 3) { for (let i = 0; i < 3; i++) this.tone(v, 0.5, 0.2, 'square', 520, 390, { at: i * 0.3 }); this.tone(v, 0.7, 1.1, 'sine', 1200, 170, { at: 0.2, att: 0.2 }); }
    else if (kind === 4) { this.hiss(v, 1, 0.12, 'lowpass', 8000, 900); this.tone(v, 1.2, 0.35, 'sine', 140, 32); this.hiss(v, 0.6, 0.5, 'bandpass', 600, 2400, { at: 0.05 }); }
    else if (kind === 5) for (let i = 0; i < 4; i++) this.tone(v, 0.5, 0.3, 'sawtooth', 380 + (i % 2) * 130, 360 + (i % 2) * 130, { at: i * 0.22, att: 0.03 });
    else if (kind === 6) { this.tone(v, 0.9, 0.7, 'sine', 1450, 1380, { att: 0.005 }); this.tone(v, 0.4, 0.6, 'sine', 1450, 1380, { at: 0.35, att: 0.005 }); }
    else if (kind === 7) [660, 880, 1320, 1760].forEach((f, i) => { this.tone(v, 0.5, 0.7, 'sine', f, f, { at: i * 0.1, att: 0.01 }); });
    else if (kind === 8) { this.hiss(v, 1, 0.8, 'bandpass', 5200, 1300, { q: 0.6, att: 0.04 }); this.tone(v, 0.6, 0.15, 'sine', 200, 60); }
    else { this.hiss(v, 0.6, 0.6, 'highpass', 2500, 6500, { att: 0.08 }); [392, 587, 784].forEach((f, i) => this.tone(v, 0.45, 0.5, 'triangle', f, f, { at: 0.08 + i * 0.09, att: 0.01 })); }
  }
  sawBounce(x, y, z) { if (!this.gap('saw', 30)) return; const v = this.voice(0.55, 0.4, [x, y, z], 13), f = R(1700, 2500); this.tone(v, 0.5, 0.3, 'sawtooth', f, f * 0.8); this.tone(v, 0.4, 0.2, 'sine', f * 1.9, f * 1.7); this.hiss(v, 0.7, 0.05, 'highpass', 4500, 3000); }
  stickyBeep(x, y, z) { this.tone(this.voice(0.4, 0.12, [x, y, z], 9), 0.8, 0.06, 'square', 1760, 1760); }
  coins() { const v = this.voice(0.24, 0.35); [1568, 2093].forEach((f, i) => { this.tone(v, 0.6, 0.2, 'sine', f, f, { at: i * 0.06 }); this.tone(v, 0.2, 0.08, 'square', f * 1.5, f * 1.5, { at: i * 0.06 }); }); }
  /* Lootbox: Deckel auf, Klacken je Kachel (zum Ende tiefer und satter), Einrasten */
  boxStart() {
    const v = this.voice(0.6, 1);
    this.hiss(v, 0.8, 0.09, 'bandpass', 900, 400, { q: 2 }); this.tone(v, 0.9, 0.16, 'sine', 150, 55);
    this.hiss(v, 0.4, 0.7, 'bandpass', 400, 2600, { q: 1.2, at: 0.08, att: 0.35 }); this.tone(v, 0.25, 0.6, 'sawtooth', 90, 330, { at: 0.08, att: 0.2 });
  }
  boxTick(p = 0) {
    if (!this.gap('tick', 32)) return;
    const v = this.voice(0.4 + p * 0.35, 0.16), f = 1250 - p * 520;
    this.hiss(v, 0.9, 0.025, 'bandpass', 2900 - p * 900, 1500, { q: 4 }); this.tone(v, 0.6, 0.04 + p * 0.05, 'square', f, f * 0.7); this.tone(v, 0.5 * p, 0.09, 'sine', 210, 90);
  }
  boxLock(rar = 0) {
    const v = this.voice(0.75, 1.7);
    this.tone(v, 1, 0.24, 'sine', 170, 42); this.hiss(v, 0.8, 0.05, 'bandpass', 2200, 900, { q: 2 }); this.click(v, 1500, 0.09);
    for (let i = 0; i < 4 + rar * 2; i++) { const f = 330 * 2 ** ((i * 2 + rar) / 12); this.tone(v, 0.16 + rar * 0.05, 0.12, 'triangle', f, f, { at: 0.35 + i * (1.2 / (4 + rar * 2)), att: 0.01 }); }
  }
  boxOpen(rar = 0) {
    const v = this.voice(0.75, 2.6), base = [262, 294, 330, 349, 392][rar] || 262;
    this.tone(v, 1, 0.22, 'sine', 130, 45); this.hiss(v, 0.5, 0.18, 'lowpass', 4000, 500);
    const seq = [[0, 7], [0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 11, 14], [0, 4, 7, 12, 16, 19, 24]][rar] || [0];
    seq.forEach((n, i) => { const f = base * 2 ** (n / 12), at = 0.08 + i * 0.09; this.tone(v, 0.5, 0.5 + rar * 0.14, 'triangle', f, f, { at, att: 0.006 }); this.tone(v, 0.2, 0.4, 'sine', f * 2, f * 2, { at }); });
    if (rar >= 3) this.hiss(v, 0.3, 1.2, 'highpass', 5000, 9000, { at: 0.35, att: 0.3 });
    if (rar === 4) [0, 7, 12, 16].forEach((n) => this.tone(v, 0.3, 1.1, 'sawtooth', base * 2 ** (n / 12), base * 2 ** (n / 12), { at: 0.8, att: 0.03 }));
  }
  /* Der Moment, in dem es reißt, n = Blöcke */
  snap(x, y, z, n = 100) {
    if (!this.gap('snap', 70)) return;
    const b = Math.min(1, Math.log10(Math.max(10, n)) / 3.6), v = this.voice(0.55 + b * 0.6, 0.5 + b * 0.4, [x, y, z], 15 + b * 20);
    this.hiss(v, 1, 0.035, 'highpass', 2200, 900); this.tone(v, 0.9, 0.09, 'triangle', R(300, 380) - b * 120, 60); this.hiss(v, 0.8, 0.16 + b * 0.25, 'lowpass', 2600, 160, { at: 0.012 });
    for (let i = 0; i < 2 + b * 5; i++) this.hiss(v, R(0.3, 0.7), 0.03, 'bandpass', R(700, 2600), 500, { q: 2, at: R(0.03, 0.16 + b * 0.25) });
  }
  /* Schweres Bauteil schlägt auf, n = Blöcke */
  thud(x, y, z, n = 100) {
    if (!this.gap('thud', 55)) return;
    const b = Math.min(1, Math.log10(Math.max(10, n)) / 3.6), v = this.voice(0.4 + b * 0.9, 0.5 + b, [x, y, z], 12 + b * 22);
    this.tone(v, 1.2, 0.25 + b * 0.35, 'sine', 105 - b * 45, 24); this.hiss(v, 0.9, 0.2 + b * 0.6, 'lowpass', 800, 70);
    for (let i = 0; i < 3 + b * 7; i++) this.hiss(v, R(0.2, 0.5), 0.07, 'bandpass', R(300, 1500), 250, { q: 2, at: R(0.03, 0.2 + b * 0.6) });
  }
}
