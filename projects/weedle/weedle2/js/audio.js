// Musik und Sounds komplett per Web Audio, keine Dateien.
// Alles klingt weich und wabbelig, passend zu den Figuren.
// Musik: gemütlicher Shuffle aus Kalimba, Gummibass und Besen, Takt für Takt neu
// gewürfelt. Geplant wird auf der Audio-Uhr, damit nichts driftet.

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Akkorde: Basston + Töne für die Kalimba
const PROGRESSIONS = [
    [[41, [65, 69, 72, 76]], [46, [65, 70, 74, 77]], [43, [67, 70, 74, 77]], [48, [64, 67, 70, 76]]],
    [[38, [62, 65, 69, 72]], [43, [62, 67, 70, 74]], [41, [65, 69, 72, 77]], [45, [64, 69, 73, 76]]],
    [[46, [65, 70, 74, 77]], [45, [64, 67, 72, 76]], [43, [65, 70, 74, 79]], [48, [64, 70, 72, 76]]],
];
const BPM = 92;
const STEP = 60 / BPM / 2;      // Achtel
const SWING = STEP * 0.22;
const STEPS_PER_BAR = 8;

export class GameAudio {
    constructor(settings) {
        this.settings = settings;
        this.ctx = null;
        this.last = {};
        this.step = 0;
        this.prog = 0;
        this.next = 0;
    }

    unlock() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            this.ctx = new AC();
            const limiter = this.ctx.createDynamicsCompressor();
            limiter.connect(this.ctx.destination);
            this.sfxBus = this.ctx.createGain();
            this.musicBus = this.ctx.createGain();
            this.sfxBus.gain.value = this.settings.sfx;
            this.musicBus.gain.value = this.settings.music;
            this.sfxBus.connect(limiter);
            this.musicBus.connect(limiter);

            const len = this.ctx.sampleRate;
            this.noiseBuf = this.ctx.createBuffer(1, len, len);
            const d = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

            this.next = this.ctx.currentTime + 0.15;
            this.timer = setInterval(() => this.schedule(), 60);
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) this.ctx.suspend();
                else this.ctx.resume();
            });
        }
        if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume();
    }

    setMusic(v) {
        this.settings.music = v;
        if (this.ctx) this.musicBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }

    setSfx(v) {
        this.settings.sfx = v;
        if (this.ctx) this.sfxBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }

    // --- Bausteine ---

    tone(midi, { at = 0, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.005, to = null, time = null, bus = null, wob = 0, rate = 11 } = {}) {
        const t = time ?? this.ctx.currentTime + at;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(hz(midi), t);
        if (to !== null) osc.frequency.exponentialRampToValueAtTime(hz(to), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + attack);
        // Wabbelige Töne klingen länger nach, damit man das Pendeln hört
        if (wob) g.gain.exponentialRampToValueAtTime(gain * 0.4, t + attack + (dur - attack) * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g).connect(bus || this.sfxBus);
        osc.start(t);
        osc.stop(t + dur + 0.03);
        if (wob) this.wobble(osc, t, dur, wob, rate);
    }

    // Wackelpudding: Tonhöhe schwingt um wob Cent und pendelt sich ein
    wobble(osc, t, dur, wob, rate) {
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.frequency.setValueAtTime(rate * 1.25, t);
        lfo.frequency.linearRampToValueAtTime(rate * 0.8, t + dur);
        depth.gain.setValueAtTime(wob, t);
        depth.gain.exponentialRampToValueAtTime(Math.max(1, wob * 0.12), t + dur);
        lfo.connect(depth).connect(osc.detune);
        lfo.start(t);
        lfo.stop(t + dur + 0.03);
    }

    // Tropfen: kurzer Ton, der nach oben wegflutscht
    bloop(midi, { at = 0, gain = 0.14, size = 1 } = {}) {
        this.tone(midi, { at, dur: 0.09 * size, gain, to: midi + 11 });
        this.tone(midi + 9, { at: at + 0.055 * size, dur: 0.16 * size, gain: gain * 0.5, wob: 90, rate: 16 });
    }

    // Gummi: fällt ab und federt nach
    boing(midi, { at = 0, gain = 0.18, dur = 0.42, wob = 260, rate = 13 } = {}) {
        this.tone(midi + 5, { at, dur, type: 'triangle', gain, to: midi, wob, rate });
        this.tone(midi + 12, { at, dur: dur * 0.6, gain: gain * 0.3, wob: wob * 0.7, rate });
    }

    noise({ at = 0, dur = 0.08, gain = 0.1, freq = 2000, type = 'bandpass', time = null, bus = null } = {}) {
        const t = time ?? this.ctx.currentTime + at;
        const src = this.ctx.createBufferSource();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        src.buffer = this.noiseBuf;
        filter.type = type;
        filter.frequency.value = freq;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filter).connect(g).connect(bus || this.sfxBus);
        src.start(t, Math.random() * 0.8, dur + 0.05);
    }

    // --- Sounds ---

    play(name) {
        if (!this.ctx || this.ctx.state !== 'running' || this.settings.sfx <= 0) return;
        // Häufige Sounds drosseln, sonst rattert der volle Laden
        const gap = { coin: 0.12, harvest: 0.14, levelup: 0.07 }[name] ?? 0.03;
        const now = this.ctx.currentTime;
        if (now - (this.last[name] ?? -1) < gap) return;
        this.last[name] = now;

        const r = Math.random;
        const jelly = (notes, gap, opt) => notes.forEach((n, i) =>
            this.tone(n, { dur: 0.4, type: 'triangle', gain: 0.14, wob: 70, rate: 9 + i, ...opt, at: i * gap }));
        switch (name) {
            case 'coin': this.bloop(76 + [0, 2, 4, 7, 9][Math.floor(r() * 5)], { gain: 0.07, size: 0.8 }); break;
            case 'harvest':
                this.noise({ dur: 0.03, gain: 0.05, freq: 1400 });
                this.bloop(57 + r() * 4, { gain: 0.15 });
                break;
            case 'levelup': this.boing(60 + r() * 3, { gain: 0.13, dur: 0.24, wob: 180, rate: 17 }); break;
            case 'milestone':
                this.boing(48, { gain: 0.2, dur: 0.6 });
                jelly([67, 71, 74, 79, 83], 0.075);
                break;
            case 'unlock':
                this.boing(43, { gain: 0.24, dur: 0.55, wob: 340, rate: 10 });
                jelly([64, 67, 72], 0.09, { gain: 0.12 });
                break;
            case 'upgrade':
                this.boing(55, { gain: 0.14, dur: 0.3 });
                jelly([67, 74], 0.09);
                break;
            case 'golden': for (let i = 0; i < 6; i++) this.bloop(74 + i * 3, { at: i * 0.055, gain: 0.11 }); break;
            case 'quest': jelly([67, 67, 74], 0.12, { wob: 110 }); break;
            case 'move':
                this.boing(36, { gain: 0.26, dur: 0.9, wob: 400, rate: 7 });
                jelly([55, 60, 64, 67, 72, 76], 0.1, { dur: 0.6 });
                break;
            case 'boost':
                this.tone(45, { dur: 0.6, type: 'triangle', gain: 0.2, to: 74, wob: 220, rate: 14 });
                this.boing(67, { at: 0.5, gain: 0.12, dur: 0.35 });
                break;
            case 'squish':      // Figur angetippt
                this.noise({ dur: 0.07, gain: 0.05, freq: 700 });
                this.boing(62 + r() * 9, { gain: 0.16, dur: 0.38, wob: 320, rate: 15 });
                break;
            case 'click': this.bloop(67, { gain: 0.09, size: 0.55 }); break;
            case 'open': this.tone(55, { dur: 0.2, gain: 0.12, to: 67, wob: 120, rate: 16 }); break;
            case 'close': this.tone(67, { dur: 0.18, gain: 0.1, to: 54, wob: 120, rate: 16 }); break;
            case 'error': this.tone(50, { dur: 0.32, type: 'triangle', gain: 0.16, to: 43, wob: 240, rate: 9 }); break;
        }
    }

    // Nandos Stimme beim Tippen
    blip() {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const n = 48 + Math.random() * 7;
        this.tone(n, { dur: 0.09, type: 'triangle', gain: 0.1, to: n + (Math.random() < 0.5 ? 4 : -4), wob: 110, rate: 24 });
    }

    // --- Musik ---

    schedule() {
        if (this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        if (this.next < now) this.next = now + 0.05;   // nach einer Pause neu ansetzen
        while (this.next < now + 0.25) {
            if (this.settings.music > 0) this.playStep(this.next + (this.step % 2 ? SWING : 0));
            this.next += STEP;
            this.step++;
            if (this.step % (STEPS_PER_BAR * 16) === 0) {
                this.prog = (this.prog + 1 + Math.floor(Math.random() * 2)) % PROGRESSIONS.length;
            }
        }
    }

    playStep(time) {
        const s = this.step % STEPS_PER_BAR;
        const bar = Math.floor(this.step / STEPS_PER_BAR);
        const [bass, notes] = PROGRESSIONS[this.prog][bar % 4];
        const bus = this.musicBus;
        const busy = Math.floor(bar / 8) % 2 === 1;   // alle 8 Takte etwas dichter

        if (s === 0) this.tone(bass, { time, dur: 0.62, type: 'triangle', gain: 0.2, attack: 0.012, wob: 55, rate: 6, bus });
        if (s === 5) this.tone(bass + 7, { time, dur: 0.34, type: 'triangle', gain: 0.13, attack: 0.012, wob: 80, rate: 8, bus });

        // Kalimba: heller Grundton plus kurzer Oberton
        if (Math.random() < (s % 2 === 0 ? 0.62 : busy ? 0.45 : 0.22)) {
            const n = notes[Math.floor(Math.random() * notes.length)] + (Math.random() < 0.2 ? 12 : 0);
            this.tone(n, { time, dur: 0.75, gain: 0.085, attack: 0.003, wob: 26, rate: 5.5, bus });
            this.tone(n + 28, { time, dur: 0.07, gain: 0.018, attack: 0.002, bus });
        }

        if (s === 2 || s === 6) this.noise({ time, dur: 0.1, gain: 0.035, freq: 2600, bus });
        if (busy || s % 2 === 0) this.noise({ time, dur: 0.03, gain: 0.014, freq: 7500, type: 'highpass', bus });
        if (s === 0 || (busy && s === 3)) this.tone(38, { time, dur: 0.14, gain: 0.16, to: 26, attack: 0.003, bus });
    }
}
