// Lokaler Speicher. Eigene Schlüssel, damit Weedle 1 unberührt bleibt.
import { SAVE_KEY, SETTINGS_KEY } from './data.js';

function read(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}

function write(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch { return false; }   // privater Modus oder Speicher voll
}

export const Store = {
    load: () => read(SAVE_KEY),
    save: (data) => write(SAVE_KEY, data),
    clear: () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* egal */ } },
};

const saved = read(SETTINGS_KEY) || {};
const vol = (v, fallback) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

export const settings = {
    music: vol(saved.music, 0.4),
    sfx: vol(saved.sfx, 0.6),
    reduced: saved.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
    save() {
        write(SETTINGS_KEY, { music: this.music, sfx: this.sfx, reduced: this.reduced });
    },
};
