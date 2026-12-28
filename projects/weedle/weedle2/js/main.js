// Startpunkt: verbindet Spiellogik, 3D-Ansicht, Oberfläche, Ton und Speicher.
import { createSim } from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';
import { GameAudio } from './audio.js';
import { Store, settings } from './store.js';
import { createCloud, hasLogin } from './cloud.js';

const SAVE_EVERY = 10;          // Sekunden
const MAX_FRAME = 0.1;          // längere Pausen laufen über Offline-Einnahmen
const AWAY_SECONDS = 60;
const CLOUD_WAIT = 4000;        // ms, so lange wartet der Start höchstens auf die Cloud

const EVENT_SOUNDS = {
    coin: 'coin', harvest: 'harvest', levelup: 'levelup', milestone: 'milestone', unlock: 'unlock',
    upgrade: 'upgrade', 'golden-tap': 'golden', 'quest-done': 'quest', move: 'move', boost: 'boost',
};

const audio = new GameAudio(settings);
const canvas = document.getElementById('stage');

let sim = createSim(Store.load());
const view = createView(canvas, sim);
view.setReducedMotion(settings.reduced);
const cloud = createCloud({
    getSave: () => sim.serialize(),
    applySave: (save) => replaceSim(save),
    ask: (...args) => ui.askCloud(...args),
});
const ui = createUI({
    sim, view, audio, settings, cloud,
    onReset: () => { Store.clear(); replaceSim(null); cloud.push(); },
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
        cloud.push();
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
        cloud.push();
    } else if (hiddenAt && Date.now() - hiddenAt > AWAY_SECONDS * 1000) {
        replaceSim(Store.load() ?? sim.serialize());   // berechnet die Offline-Einnahmen
        cloud.sync();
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
        if (events.some((e) => e.type === 'move')) cloud.push();
    }
    ui.update(dt);
    view.render(dt);

    saveTimer += dt;
    if (saveTimer > SAVE_EVERY) save();
    cloud.tick(dt);
}

function begin() {
    last = performance.now();
    requestAnimationFrame(frame);
    document.body.classList.add('ready');
}
// Mit Login erst den Cloud-Stand holen, sonst sofort loslegen
const cloudReady = cloud.start();
if (hasLogin()) Promise.race([cloudReady, new Promise((r) => setTimeout(r, CLOUD_WAIT))]).then(begin);
else begin();
