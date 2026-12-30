// Lokaler Speicher mit eigenen Schlüsseln, getrennt von den anderen Weedles.
import { SAVE_KEY, SETTINGS_KEY } from './data.js';

function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privater Modus oder voll */ }
}

export const Store = {
    load: () => read(SAVE_KEY),
    save: (data) => write(SAVE_KEY, data),
};

const saved = read(SETTINGS_KEY) || {};
export const settings = {
    music: saved.music ?? true,
    sfx: saved.sfx ?? true,
    save() { write(SETTINGS_KEY, { music: this.music, sfx: this.sfx }); },
};
