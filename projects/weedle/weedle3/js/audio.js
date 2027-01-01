// Musik und Sounds komplett per Web Audio, keine Dateien.

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const BPM = 104;
const STEP = 60 / BPM / 2;          // Achtel
// Basston + Akkordtöne, ein Takt je Akkord
const SONG = [
    [[48, [64, 67, 72]], [45, [64, 69, 72]], [41, [65, 69, 72]], [43, [65, 67, 71]]],
    [[41, [65, 69, 72]], [43, [67, 71, 74]], [40, [64, 67, 71]], [45, [64, 69, 72]]],
];
const MUSIC = 0.5, SFX = 0.8;

export class GameAudio {
    constructor(settings) {
        this.settings = settings;
        this.ctx = null;
        this.last = {};
        this.step = 0;
        this.next = 0;
    }

    // Browser erlauben Ton erst nach einer Berührung
    unlock() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const ctx = this.ctx = new AC();
            const limiter = ctx.createDynamicsCompressor();
            limiter.connect(ctx.destination);
            this.sfxBus = ctx.createGain(); this.musicBus = ctx.createGain();
            this.sfxBus.connect(limiter); this.musicBus.connect(limiter);
            this.apply();
            this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const d = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            setInterval(() => this.schedule(), 60);
            document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
        }
        if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume();
    }

    // Nach Änderungen an settings.music / settings.sfx aufrufen
    apply() {
        if (!this.ctx) return;
        this.musicBus.gain.setTargetAtTime(this.settings.music ? MUSIC : 0, this.ctx.currentTime, 0.05);
        this.sfxBus.gain.setTargetAtTime(this.settings.sfx ? SFX : 0, this.ctx.currentTime, 0.02);
    }

    tone(midi, { at = 0, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.004, to = null, time = null, bus = this.sfxBus } = {}) {
        const t = time ?? this.ctx.currentTime + at;
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(hz(midi), t);
        if (to !== null) osc.frequency.exponentialRampToValueAtTime(hz(to), t + dur * 0.7);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g).connect(bus);
        osc.start(t); osc.stop(t + dur + 0.03);
    }

    noise({ at = 0, dur = 0.08, gain = 0.1, freq = 2000, type = 'bandpass', time = null, bus = this.sfxBus } = {}) {
        const t = time ?? this.ctx.currentTime + at;
        const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        src.buffer = this.noiseBuf;
        filter.type = type; filter.frequency.value = freq;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filter).connect(g).connect(bus);
        src.start(t, Math.random() * 0.8, dur + 0.05);
    }

    // Marimba-Schlag: Grundton plus kurzer Oberton
    mallet(midi, opt = {}) {
        const { gain = 0.16, dur = 0.3 } = opt;
        this.tone(midi, { ...opt, dur, gain });
        this.tone(midi + 24, { ...opt, dur: 0.05, gain: gain * 0.35 });
    }
    run(notes, gap, opt) { notes.forEach((n, i) => this.mallet(n, { ...opt, at: i * gap })); }

    play(name, step = 0) {
        if (!this.ctx || this.ctx.state !== 'running' || !this.settings.sfx) return;
        const now = this.ctx.currentTime;
        if (now - (this.last[name] ?? -1) < ({ coin: 0.1, harvest: 0.15, level: 0.05, order: 0.2 }[name] ?? 0.03)) return;
        this.last[name] = now;
        const r = Math.random;
        switch (name) {
            case 'coin':
                this.tone(83, { dur: 0.06, type: 'square', gain: 0.022 });
                this.tone(88, { at: 0.05, dur: 0.16, type: 'square', gain: 0.02 });
                break;
            case 'harvest': this.tone(60 + r() * 5, { dur: 0.09, gain: 0.09, to: 74 }); break;
            case 'order': this.tone(72, { dur: 0.05, gain: 0.03 }); break;
            // step lässt den Ton beim Gedrückthalten klettern
            case 'level': this.mallet(62 + Math.min(step, 24), { gain: 0.13, dur: 0.16 }); break;
            case 'star': this.run([72, 76, 79, 84], 0.07, { gain: 0.15, dur: 0.4 }); break;
            case 'unlock':
                this.noise({ dur: 0.12, gain: 0.12, freq: 500 });
                this.run([60, 67, 72], 0.08, { gain: 0.17, dur: 0.35 });
                break;
            case 'upgrade': this.run([67, 74], 0.07, { gain: 0.15 }); break;
            case 'crate':
                this.tone(40, { dur: 0.16, type: 'triangle', gain: 0.3, to: 31 });
                this.noise({ dur: 0.1, gain: 0.14, freq: 350 });
                break;
            case 'crate-open':
                this.noise({ dur: 0.1, gain: 0.12, freq: 1300 });
                this.run([64, 71, 76], 0.06, { gain: 0.14 });
                break;
            case 'vip': this.run([79, 83, 86], 0.11, { gain: 0.09, dur: 0.6 }); break;
            case 'cash': for (let i = 0; i < 7; i++) this.tone(83 + i, { at: i * 0.045, dur: 0.12, type: 'square', gain: 0.025 }); break;
            case 'boost':
                this.tone(48, { dur: 0.5, type: 'triangle', gain: 0.22, to: 79 });
                this.run([72, 79, 84], 0.07, { at: 0.3, gain: 0.13 });
                break;
            case 'shake': this.noise({ dur: 0.07, gain: 0.12, freq: 420 + r() * 200 }); break;
            // step = Seltenheit 0 bis 4
            case 'item':
                this.noise({ dur: 0.14, gain: 0.1, freq: 900 });
                this.run([60, 64, 67, 72, 76, 79, 84].slice(0, 3 + step), 0.075, { gain: 0.16, dur: 0.5 });
                break;
            case 'move': this.run([48, 55, 60, 64, 67, 72, 76, 79], 0.09, { gain: 0.17, dur: 0.6 }); break;
            case 'click': this.tone(66, { dur: 0.05, gain: 0.1, to: 73 }); break;
            case 'open': this.tone(60, { dur: 0.09, gain: 0.09, to: 69 }); break;
            case 'poke': this.tone(72 + Math.floor(Math.random() * 5), { dur: 0.1, gain: 0.09, to: 81 }); break;
            case 'scare': this.tone(84, { dur: 0.22, gain: 0.12, to: 60 }); break;
            case 'close': this.tone(69, { dur: 0.09, gain: 0.08, to: 60 }); break;
            case 'error': this.tone(50, { dur: 0.16, type: 'triangle', gain: 0.14, to: 45 }); break;
        }
    }

    schedule() {
        if (this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        if (this.next < now) this.next = now + 0.05;
        while (this.next < now + 0.25) {
            if (this.settings.music) this.playStep(this.next + (this.step % 2 ? STEP * 0.12 : 0));
            this.next += STEP;
            this.step++;
        }
    }

    playStep(time) {
        const s = this.step % 8, bar = Math.floor(this.step / 8), bus = this.musicBus;
        const [bass, chord] = SONG[Math.floor(bar / 8) % SONG.length][bar % 4];
        const full = Math.floor(bar / 4) % 4 !== 0;     // alle 16 Takte eine ruhige Stelle
        if (s === 0 || s === 3 || s === 6) this.tone(s === 6 ? bass + 7 : bass, { time, dur: 0.32, type: 'triangle', gain: 0.2, attack: 0.01, bus });
        if (s % 4 === 2) for (const n of chord) this.tone(n, { time, dur: 0.16, type: 'triangle', gain: 0.032, attack: 0.008, bus });
        if (Math.random() < (s % 2 ? 0.25 : 0.55)) {
            const n = chord[Math.floor(Math.random() * chord.length)] + 12;
            this.mallet(n, { time, dur: 0.4, gain: 0.06, bus });
        }
        if (!full) return;
        if (s % 4 === 0) this.tone(41, { time, dur: 0.12, gain: 0.2, to: 28, bus });
        if (s === 4) this.noise({ time, dur: 0.09, gain: 0.05, freq: 1900, bus });
        this.noise({ time, dur: 0.025, gain: s % 2 ? 0.016 : 0.008, freq: 8000, type: 'highpass', bus });
    }
}
