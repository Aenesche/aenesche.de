// Startpunkt: verbindet Spiellogik, 3D-Ansicht, Oberfläche, Ton und Speicher.
import { createSim } from './sim.js';
import { createView } from './view.js';
import { createUI } from './ui.js';
import { GameAudio } from './audio.js';
import { Store, settings } from './store.js';
import { createCloud, hasLogin } from './cloud.js';

const SAVE_EVERY = 10;          // Sekunden
const MAX_FRAME = 0.1;          // längere Pausen laufen über Offline-Einnahmen
const AWAY = 60;
const CLOUD_WAIT = 4000;        // ms, so lange wartet der Start höchstens auf die Cloud

const SOUNDS = {
    pay: 'coin', harvest: 'harvest', order: 'order', star: 'star', unlock: 'unlock', upgrade: 'upgrade', vault: 'upgrade',
    'item-up': 'star', skill: 'upgrade', helper: 'unlock', 'helper-gone': 'close', crate: 'crate', 'crate-open': 'crate-open', vip: 'vip', 'vip-tap': 'cash', 'tip-tap': 'cash',
    boost: 'boost', move: 'move', wear: 'click',
};

const audio = new GameAudio(settings);
let sim = createSim(Store.load());
const view = createView(document.getElementById('stage'), sim);
const cloud = createCloud({
    getSave: () => sim.serialize(),
    applySave: (save) => replaceSim(save),
    ask: (...args) => ui.askCloud(...args),
});
const ui = createUI({ sim, view, audio, settings, cloud, onReset: () => { replaceSim(null); cloud.push(); }, onSave: () => { save(); cloud.push(); } });

function replaceSim(save) {
    sim = createSim(save);
    view.setSim(sim);
    ui.setSim(sim);
    Store.save(sim.serialize());
}

let saveTimer = 0;
function save() { saveTimer = 0; Store.save(sim.serialize()); }

for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => audio.unlock(), { passive: true });

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        hiddenAt = Date.now();
        save();
        cloud.push();
    } else if (hiddenAt && Date.now() - hiddenAt > AWAY * 1000) {
        replaceSim(Store.load() ?? sim.serialize());    // rechnet die Offline-Einnahmen aus
        cloud.sync();
    }
});
addEventListener('pagehide', save);
addEventListener('resize', () => view.resize());

let last = performance.now();
function frame(time) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, Math.max(0, (time - last) / 1000));
    last = time;
    sim.tick(dt);
    const events = sim.drainEvents();
    if (events.length) {
        for (const e of events) if (SOUNDS[e.type]) audio.play(SOUNDS[e.type]);
        view.handleEvents(events);
        ui.handleEvents(events);
        if (events.some((e) => ['move', 'box', 'helper', 'skill'].includes(e.type))) save();
        if (events.some((e) => e.type === 'move')) cloud.push();
    }
    ui.update(dt);
    view.render(dt);
    if ((saveTimer += dt) > SAVE_EVERY) save();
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
