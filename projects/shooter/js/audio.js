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
    const v = this.voice(0.3, 1.2), len = [1.4, 1.8, 2.1, 2.3][w] || 1.5;
    this.click(v, 1400, 0); this.click(v, 900, len * 0.45);
    const e = this.voice(0.34, len + 0.2); this.click(e, 1700, len * 0.82); this.click(e, 700, len * 0.9);
  }
  click(v, f, at) { this.hiss(v, 0.9, 0.035, 'bandpass', f, f * 0.7, { q: 4, at }); this.tone(v, 0.4, 0.03, 'square', f * 0.5, f * 0.3, { at }); }
  empty() { if (this.gap('empty', 150)) this.click(this.voice(0.25, 0.1), 2000, 0); }
  hit(head) { const v = this.voice(0.3, 0.14); this.tone(v, 0.7, 0.05, 'square', head ? 1900 : 1150, head ? 1700 : 900); if (head) this.tone(v, 0.6, 0.1, 'sine', 2850, 2700, { at: 0.03 }); }
  kill() { const v = this.voice(0.38, 0.4); this.tone(v, 0.8, 0.1, 'triangle', 520, 500); this.tone(v, 0.8, 0.22, 'triangle', 784, 770, { at: 0.08 }); this.tone(v, 0.9, 0.14, 'sine', 160, 50); }
  hurt() { if (!this.gap('hurt', 90)) return; const v = this.voice(0.5, 0.25); this.tone(v, 1, 0.15, 'sine', 170, 60); this.hiss(v, 0.4, 0.1, 'lowpass', 900, 200); }
  jump() { this.hiss(this.voice(0.14, 0.15), 0.8, 0.1, 'bandpass', 500, 1100); }
  land() { const v = this.voice(0.3, 0.2); this.tone(v, 0.9, 0.1, 'sine', 110, 45); this.hiss(v, 0.6, 0.09, 'lowpass', 900, 200); }
  slide() { this.hiss(this.voice(0.28, 0.6), 0.7, 0.5, 'bandpass', 1500, 450, { q: 0.7, att: 0.03 }); }
  nadeBounce(x, y, z) { const v = this.voice(0.45, 0.15, [x, y, z], 9), f = R(650, 850); this.tone(v, 0.7, 0.08, 'triangle', f, f * 0.8); this.hiss(v, 0.5, 0.03, 'highpass', 2000, 1500); }
  ui() { this.click(this.voice(0.16, 0.08), 1100, 0); }
  roundEnd(won) { const v = this.voice(0.4, 1.4); (won ? [392, 494, 587, 784] : [392, 370, 330, 294]).forEach((f, i) => { this.tone(v, 0.5, 0.4, 'triangle', f, f, { at: i * 0.14, att: 0.01 }); this.tone(v, 0.2, 0.3, 'sine', f * 2, f * 2, { at: i * 0.14 }); }); }
}
