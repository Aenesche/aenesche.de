// Startpunkt: verbindet Spiellogik, 3D-Ansicht, Oberfläche, Ton und Speicher.
import { createSim } from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';
import { GameAudio } from './audio.js';
import { Store, settings } from './store.js';

const SAVE_EVERY = 10;          // Sekunden
const MAX_FRAME = 0.1;          // längere Pausen laufen über Offline-Einnahmen
const AWAY_SECONDS = 60;

const EVENT_SOUNDS = {
    coin: 'coin', harvest: 'harvest', levelup: 'levelup', milestone: 'milestone', unlock: 'unlock',
    upgrade: 'upgrade', 'golden-tap': 'golden', 'quest-done': 'quest', move: 'move', boost: 'boost',
};

const audio = new GameAudio(settings);
const canvas = document.getElementById('stage');

let sim = createSim(Store.load());
const view = createView(canvas, sim);
view.setReducedMotion(settings.reduced);
const ui = createUI({
    sim, view, audio, settings,
    onReset: () => { Store.clear(); replaceSim(null); },
    onImport: importSave,
    onExport: () => btoa(JSON.stringify(sim.serialize())),
});

function replaceSim(save) {
    sim = createSim(save);
    view.setSim(sim);
    ui.setSim(sim);
    Store.save(sim.serialize());
}

function importSave(text) {
    try {
        const data = JSON.parse(atob(text.trim()));
        if (!data || typeof data !== 'object' || !Number.isFinite(data.v)) return false;
        replaceSim(data);
        return true;
    } catch { return false; }
}

for (const type of ['pointerdown', 'pointerup', 'keydown']) {
    addEventListener(type, () => audio.unlock(), { passive: true });
}

let saveTimer = 0;
let hiddenAt = 0;
function save() { saveTimer = 0; Store.save(sim.serialize()); }

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        hiddenAt = Date.now();
        save();
    } else if (hiddenAt && Date.now() - hiddenAt > AWAY_SECONDS * 1000) {
        replaceSim(Store.load() ?? sim.serialize());   // berechnet die Offline-Einnahmen
    }
});
addEventListener('pagehide', save);
addEventListener('resize', () => view.resize());

// Läuft es dauerhaft unter etwa 40 Bildern pro Sekunde, Auflösung senken
let slowFor = 0;
function watchSpeed(raw) {
    if (raw > 0.5) return;      // Tab war weg
    slowFor = raw > 0.025 ? slowFor + raw : Math.max(0, slowFor - raw * 2);
    if (slowFor > 3) { slowFor = 0; view.lowerQuality(); }
}

let last = performance.now();
function frame(now) {
    requestAnimationFrame(frame);
    watchSpeed((now - last) / 1000);
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
    last = now;

    sim.tick(dt);
    const events = sim.drainEvents();
    if (events.length) {
        for (const e of events) if (EVENT_SOUNDS[e.type]) audio.play(EVENT_SOUNDS[e.type]);
        view.handleEvents(events);
        ui.handleEvents(events);
        if (events.some((e) => e.type === 'move' || e.type === 'quest-claimed')) save();
    }
    ui.update(dt);
    view.render(dt);

    saveTimer += dt;
    if (saveTimer > SAVE_EVERY) save();
}
requestAnimationFrame(frame);
document.body.classList.add('ready');
