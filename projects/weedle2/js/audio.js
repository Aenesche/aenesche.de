// Musik und Sounds komplett per Web Audio, keine Dateien.
// Musik: gemütlicher Shuffle aus Kalimba, Bass und Besen, Takt für Takt neu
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

    tone(midi, { at = 0, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.005, to = null, time = null, bus = null } = {}) {
        const t = time ?? this.ctx.currentTime + at;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(hz(midi), t);
        if (to !== null) osc.frequency.exponentialRampToValueAtTime(hz(to), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g).connect(bus || this.sfxBus);
        osc.start(t);
        osc.stop(t + dur + 0.03);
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
        const gap = { coin: 0.12, harvest: 0.14, levelup: 0.05 }[name] ?? 0.03;
        const now = this.ctx.currentTime;
        if (now - (this.last[name] ?? -1) < gap) return;
        this.last[name] = now;

        const seq = (notes, gapS, opt) => notes.forEach((n, i) => this.tone(n, { ...opt, at: i * gapS }));
        switch (name) {
            case 'coin': {
                const n = 84 + [0, 2, 4, 7][Math.floor(Math.random() * 4)];
                this.tone(n, { dur: 0.09, type: 'triangle', gain: 0.07 });
                this.tone(n + 5, { at: 0.05, dur: 0.16, type: 'triangle', gain: 0.06 });
                break;
            }
            case 'harvest':
                this.tone(62, { dur: 0.09, gain: 0.12, to: 74 });
                this.noise({ dur: 0.05, gain: 0.04, freq: 3200 });
                break;
            case 'levelup':
                this.tone(69 + Math.random() * 2, { dur: 0.1, type: 'triangle', gain: 0.14, to: 76 });
                break;
            case 'milestone': seq([72, 76, 79, 84, 88], 0.07, { dur: 0.35, type: 'triangle', gain: 0.15 }); break;
            case 'unlock':
                this.noise({ dur: 0.12, gain: 0.16, freq: 500 });
                this.noise({ at: 0.13, dur: 0.12, gain: 0.16, freq: 650 });
                seq([67, 72, 76], 0.08, { dur: 0.3, type: 'triangle', gain: 0.14 });
                break;
            case 'upgrade': seq([67, 74, 79], 0.06, { dur: 0.26, type: 'triangle', gain: 0.15 }); break;
            case 'golden': seq([84, 88, 91, 96, 100], 0.05, { dur: 0.4, gain: 0.11 }); break;
            case 'quest': seq([72, 72, 79], 0.1, { dur: 0.3, type: 'triangle', gain: 0.15 }); break;
            case 'move': seq([60, 64, 67, 72, 76, 79, 84], 0.09, { dur: 0.6, type: 'triangle', gain: 0.14 }); break;
            case 'boost':
                this.tone(55, { dur: 0.45, type: 'triangle', gain: 0.18, to: 79 });
                this.noise({ dur: 0.4, gain: 0.05, freq: 1800 });
                break;
            case 'click': this.tone(76, { dur: 0.05, gain: 0.1 }); break;
            case 'open': this.tone(65, { dur: 0.1, gain: 0.1, to: 72 }); break;
            case 'close': this.tone(72, { dur: 0.1, gain: 0.09, to: 65 }); break;
            case 'error': seq([52, 48], 0.08, { dur: 0.12, type: 'triangle', gain: 0.14 }); break;
        }
    }

    // Nandos Stimme beim Tippen
    blip() {
        if (!this.ctx || this.ctx.state !== 'running') return;
        this.tone(50 + Math.random() * 7, { dur: 0.055, type: 'triangle', gain: 0.09 });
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

        if (s === 0) this.tone(bass, { time, dur: 0.5, type: 'triangle', gain: 0.2, attack: 0.01, bus });
        if (s === 5) this.tone(bass + 7, { time, dur: 0.28, type: 'triangle', gain: 0.13, attack: 0.01, bus });

        // Kalimba: heller Grundton plus kurzer Oberton
        if (Math.random() < (s % 2 === 0 ? 0.62 : busy ? 0.45 : 0.22)) {
            const n = notes[Math.floor(Math.random() * notes.length)] + (Math.random() < 0.2 ? 12 : 0);
            this.tone(n, { time, dur: 0.7, gain: 0.085, attack: 0.003, bus });
            this.tone(n + 28, { time, dur: 0.07, gain: 0.018, attack: 0.002, bus });
        }

        if (s === 2 || s === 6) this.noise({ time, dur: 0.1, gain: 0.035, freq: 2600, bus });
        if (busy || s % 2 === 0) this.noise({ time, dur: 0.03, gain: 0.014, freq: 7500, type: 'highpass', bus });
        if (s === 0 || (busy && s === 3)) this.tone(38, { time, dur: 0.14, gain: 0.16, to: 26, attack: 0.003, bus });
    }
}
