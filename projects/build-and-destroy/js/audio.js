import * as THREE from './three.js';

// Alle Geräusche werden im Browser erzeugt (Web Audio), keine Audiodateien.
export function createAudio() {
  let ctx = null, master = null, noiseBuf = null, muted = false, rumble = null;
  const listener = { pos: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0) };
  const _d = new THREE.Vector3();

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7;
      master.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  const ready = () => ctx && ctx.state === 'running' && !muted;

  // Lautstärke + Links/Rechts aus der Position im Raum
  function spatial(pos) {
    if (!pos) return { g: 1, pan: 0 };
    _d.subVectors(pos, listener.pos);
    const dist = _d.length();
    return { g: 1 / (1 + dist / 9), pan: dist > 0.5 ? Math.max(-1, Math.min(1, _d.normalize().dot(listener.right))) * 0.8 : 0 };
  }
  function out(gain, pan) {
    const g = ctx.createGain(); g.gain.value = 0;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    g.connect(p).connect(master);
    return g;
  }
  function env(g, t, peak, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // Gefiltertes Rauschen: Schritte, Wusch, Krachen
  function noise({ type = 'bandpass', freq = 1000, freqEnd = null, q = 1, dur = 0.15, gain = 0.5, attack = 0.005, pos = null, delay = 0 }) {
    if (!ready()) return;
    const { g: sg, pan } = spatial(pos);
    if (sg < 0.03) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = out(1, pan);
    env(g, t, gain * sg, attack, dur);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  // Ton: Klonk, Pling, Signale
  function tone({ type = 'sine', freq = 440, freqEnd = null, dur = 0.2, gain = 0.3, attack = 0.004, pos = null, delay = 0 }) {
    if (!ready()) return;
    const { g: sg, pan } = spatial(pos);
    if (sg < 0.03) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = out(1, pan);
    env(g, t, gain * sg, attack, dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- Geräusche ----------
  const MAT = {
    wood(pos, k = 1) {
      noise({ type: 'lowpass', freq: rnd(500, 800), dur: 0.12, gain: 0.55 * k, pos });
      tone({ type: 'triangle', freq: rnd(150, 190), freqEnd: 90, dur: 0.14, gain: 0.35 * k, pos });
    },
    stone(pos, k = 1) {
      noise({ type: 'bandpass', freq: rnd(2200, 3000), q: 1.4, dur: 0.07, gain: 0.6 * k, pos });
      tone({ type: 'square', freq: rnd(700, 900), freqEnd: 300, dur: 0.05, gain: 0.08 * k, pos });
      noise({ type: 'lowpass', freq: 400, dur: 0.12, gain: 0.3 * k, pos });
    },
    iron(pos, k = 1) {
      const f = rnd(1500, 1900);
      tone({ freq: f, dur: 0.45, gain: 0.16 * k, pos });
      tone({ freq: f * 1.51, dur: 0.3, gain: 0.08 * k, pos });
      noise({ type: 'highpass', freq: 3000, dur: 0.04, gain: 0.3 * k, pos });
    },
    core(pos, k = 1) {
      tone({ type: 'sine', freq: rnd(320, 360), freqEnd: 180, dur: 0.5, gain: 0.25 * k, pos });
      tone({ type: 'triangle', freq: rnd(960, 1080), dur: 0.35, gain: 0.08 * k, pos });
      noise({ type: 'bandpass', freq: 1800, q: 2, dur: 0.1, gain: 0.3 * k, pos });
    },
    sulfur(pos, k = 1) { noise({ type: 'bandpass', freq: rnd(1400, 1900), q: 0.8, dur: 0.09, gain: 0.5 * k, pos }); },
    ground(pos, k = 1) { noise({ type: 'lowpass', freq: rnd(250, 380), dur: 0.16, gain: 0.5 * k, pos }); },
  };

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; },
    setListener(camera) {
      listener.pos.copy(camera.position);
      camera.getWorldDirection(_d);
      listener.right.set(-_d.z, 0, _d.x).normalize();
    },

    step(surface, sprint) {
      const k = sprint ? 1.15 : 0.9;
      if (surface === 'ground') {
        // weich: dumpfes Rascheln mit langsamem Einsatz
        noise({ type: 'lowpass', freq: rnd(420, 620), q: 0.5, dur: 0.16, gain: 0.07 * k, attack: 0.03 });
        noise({ type: 'lowpass', freq: 160, dur: 0.1, gain: 0.08 * k, attack: 0.015 });
      } else if (surface === 'wood') {
        noise({ type: 'lowpass', freq: rnd(350, 500), dur: 0.08, gain: 0.35 * k });
        tone({ type: 'triangle', freq: rnd(110, 140), freqEnd: 70, dur: 0.09, gain: 0.25 * k });
      } else if (surface === 'iron') {
        tone({ freq: rnd(600, 750), dur: 0.12, gain: 0.07 * k });
        noise({ type: 'lowpass', freq: 500, dur: 0.06, gain: 0.25 * k });
      } else {
        noise({ type: 'bandpass', freq: rnd(1800, 2400), q: 1.2, dur: 0.05, gain: 0.25 * k });
        noise({ type: 'lowpass', freq: 300, dur: 0.06, gain: 0.25 * k });
      }
    },
    land(speed) {
      const k = Math.min(1, speed / 12);
      noise({ type: 'lowpass', freq: 260, dur: 0.2, gain: 0.3 + 0.5 * k });
      tone({ type: 'sine', freq: 90, freqEnd: 45, dur: 0.18, gain: 0.3 * k });
    },
    jump() { noise({ type: 'bandpass', freq: 700, q: 0.6, dur: 0.08, gain: 0.12 }); },
    climb() { MAT.wood(null, 0.35); },

    mine(type, pos) { (MAT[type === 'wood' ? 'wood' : type === 'iron' ? 'iron' : type === 'sulfur' ? 'sulfur' : 'stone'])(pos, 0.8); },
    pickup() { tone({ type: 'triangle', freq: 620, freqEnd: 980, dur: 0.09, gain: 0.18 }); },
    apple() { tone({ type: 'sine', freq: 500, freqEnd: 820, dur: 0.07, gain: 0.2 }); noise({ type: 'highpass', freq: 2500, dur: 0.03, gain: 0.15 }); },

    throwWhoosh(charge) {
      noise({ type: 'bandpass', freq: 300, freqEnd: 1600 + 1200 * charge, q: 1.5, dur: 0.22 + 0.1 * charge, gain: 0.3 + 0.35 * charge, attack: 0.03 });
    },
    hit(material, pos) { (MAT[material] || MAT.stone)(pos, 1); },
    splat(pos) {
      noise({ type: 'lowpass', freq: 900, freqEnd: 200, dur: 0.18, gain: 0.6, pos });
      tone({ type: 'sine', freq: 260, freqEnd: 90, dur: 0.12, gain: 0.25, pos });
    },
    thud(pos) { MAT.ground(pos, 0.9); },
    destroy(material, pos) {
      noise({ type: 'lowpass', freq: 1200, freqEnd: 120, dur: 0.9, gain: 0.9, attack: 0.01, pos });
      tone({ type: 'sine', freq: 85, freqEnd: 35, dur: 0.6, gain: 0.45, pos });
      (MAT[material] || MAT.stone)(pos, 1);
      for (let i = 0; i < 6; i++) noise({ type: 'bandpass', freq: rnd(800, 3000), q: 2, dur: 0.05, gain: 0.35, pos, delay: 0.05 + i * rnd(0.04, 0.1) });
    },

    place(material) {
      if (material === 'iron') MAT.iron(null, 0.6);
      else if (material === 'core') MAT.core(null, 0.8);
      else (MAT[material] || MAT.stone)(null, 0.8);
      noise({ type: 'lowpass', freq: 180, dur: 0.12, gain: 0.35 });
    },
    remove() { noise({ type: 'bandpass', freq: 1600, freqEnd: 400, q: 1, dur: 0.18, gain: 0.35 }); tone({ type: 'triangle', freq: 500, freqEnd: 260, dur: 0.12, gain: 0.15 }); },
    error() { tone({ type: 'square', freq: 170, dur: 0.1, gain: 0.07 }); tone({ type: 'square', freq: 150, dur: 0.12, gain: 0.07, delay: 0.1 }); },
    select() { tone({ type: 'triangle', freq: 1250, dur: 0.035, gain: 0.08 }); },
    rotate() { tone({ type: 'triangle', freq: 900, dur: 0.03, gain: 0.06 }); },

    wallRumble(seconds) {
      if (!ready()) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
      const g = out(1, 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.9, t + 0.4);
      g.gain.setValueAtTime(0.9, t + seconds - 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.4);
      src.connect(f).connect(g); src.start(t); src.stop(t + seconds + 0.5);
      tone({ type: 'sine', freq: 55, freqEnd: 38, dur: seconds, gain: 0.25, attack: 0.3 });
      rumble = src;
    },
    crossbow() {
      tone({ type: 'triangle', freq: 240, freqEnd: 110, dur: 0.16, gain: 0.3 });
      noise({ type: 'highpass', freq: 2500, dur: 0.04, gain: 0.35 });
      noise({ type: 'bandpass', freq: 900, freqEnd: 2400, q: 2, dur: 0.12, gain: 0.15, delay: 0.02 });
    },
    heavyHit(pos) {
      noise({ type: 'lowpass', freq: 700, freqEnd: 90, dur: 0.5, gain: 0.8, pos });
      tone({ type: 'sine', freq: 70, freqEnd: 32, dur: 0.4, gain: 0.5, pos });
    },
    catapultFire(pos) {
      noise({ type: 'bandpass', freq: 220, freqEnd: 120, q: 3, dur: 0.35, gain: 0.5, pos });   // Knarzen
      tone({ type: 'sawtooth', freq: 95, freqEnd: 60, dur: 0.25, gain: 0.08, pos });
      noise({ type: 'lowpass', freq: 300, dur: 0.18, gain: 0.7, pos, delay: 0.22 });           // Schlag auf den Balken
      tone({ type: 'sine', freq: 110, freqEnd: 50, dur: 0.2, gain: 0.4, pos, delay: 0.22 });
      noise({ type: 'bandpass', freq: 400, freqEnd: 1400, q: 1.2, dur: 0.4, gain: 0.25, pos, delay: 0.2 });
    },
    explosion(pos) {
      noise({ type: 'lowpass', freq: 1800, freqEnd: 60, dur: 1.4, gain: 1.0, attack: 0.005, pos });
      noise({ type: 'bandpass', freq: 3000, freqEnd: 500, q: 0.7, dur: 0.35, gain: 0.6, pos });
      tone({ type: 'sine', freq: 60, freqEnd: 24, dur: 0.9, gain: 0.7, pos });
      for (let i = 0; i < 5; i++) noise({ type: 'bandpass', freq: rnd(600, 2400), q: 2, dur: 0.06, gain: 0.3, pos, delay: 0.15 + i * rnd(0.05, 0.12) });
    },
    ballista(pos) {
      tone({ type: 'triangle', freq: 180, freqEnd: 70, dur: 0.25, gain: 0.4, pos });
      noise({ type: 'lowpass', freq: 600, dur: 0.12, gain: 0.6, pos });
      noise({ type: 'bandpass', freq: 700, freqEnd: 2600, q: 2, dur: 0.25, gain: 0.25, pos, delay: 0.03 });
    },
    minerTick(pos) { tone({ type: 'square', freq: rnd(160, 190), freqEnd: 120, dur: 0.06, gain: 0.05, pos }); noise({ type: 'bandpass', freq: 2600, q: 2, dur: 0.05, gain: 0.2, pos }); },
    press(pos) { noise({ type: 'lowpass', freq: 260, dur: 0.15, gain: 0.6, pos }); tone({ type: 'sine', freq: 75, freqEnd: 45, dur: 0.15, gain: 0.35, pos }); },
    buy() { [880, 1320].forEach((f, i) => tone({ type: 'triangle', freq: f, dur: 0.12, gain: 0.14, delay: i * 0.07 })); },
    craft() { MAT.wood(null, 0.6); MAT.iron(null, 0.4); tone({ type: 'triangle', freq: 700, freqEnd: 1100, dur: 0.1, gain: 0.1, delay: 0.12 }); },
    load() { MAT.stone(null, 0.7); MAT.wood(null, 0.4); },
    victory() {
      [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', freq: f, dur: 0.5, gain: 0.18, delay: i * 0.13 }));
      tone({ type: 'sine', freq: 262, dur: 1.2, gain: 0.15, delay: 0.4 });
    },
  };
}
