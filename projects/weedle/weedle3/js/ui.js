// Oberfläche: setzt die Teile aus js/ui/ zusammen und leitet Eingaben weiter.
import { SHOPS, VAULT } from './data.js';
import { h } from './ui/dom.js';
import { createHud } from './ui/hud.js';
import { createPopups } from './ui/popups.js';
import { createStationCard } from './ui/station.js';
import { createGuide } from './ui/guide.js';
import { openUpgrades } from './ui/upgrades.js';
import { openMove, createCurtain } from './ui/move.js';
import { openVault } from './ui/vault.js';
import { openGear } from './ui/gear.js';
import { openBoxes, createOpening } from './ui/boxes.js';
import { openSkills } from './ui/skills.js';
import { openHelper, createInbox } from './ui/helper.js';
import { createGifts } from './ui/gifts.js';
import { openSettings, openOffline, askCloud } from './ui/settings.js';

const WINDOWS = { upgrades: openUpgrades, move: openMove, vault: openVault, gear: openGear, boxes: openBoxes, skills: openSkills, helper: openHelper, settings: openSettings };
const KEYS = { u: 'upgrades', h: 'move', t: 'vault', k: 'gear', p: 'boxes', s: 'skills', g: 'helper' };
const FEATURE = { vault: 'vault', gear: 'gear', boxes: 'gear', skills: 'skills', helper: 'helper' };

export function createUI({ sim, view, audio, settings, cloud, onReset, onSave }) {
    const root = document.getElementById('ui'), stage = document.getElementById('stage');
    const ctx = { sim, view, audio, settings, cloud, onReset, onSave };

    ctx.img = (kind, id) => h('img', { src: view.icon(kind, id) });
    ctx.popups = createPopups(root, ctx);
    ctx.inbox = createInbox(ctx);
    const gifts = createGifts(ctx);
    ctx.hud = createHud(root, ctx);
    ctx.card = createStationCard(root, ctx);
    const guide = createGuide(root, ctx);
    const curtain = createCurtain(root);
    const opening = createOpening(root, ctx);

    let edge = 0, slow = 0;
    ctx.topEdge = () => edge;
    ctx.busy = () => curtain.active || opening.active;
    ctx.vaultAffordable = () => ctx.sim.has('vault') && VAULT.some((v) => (ctx.sim.vault[v.id] || 0) < v.max && ctx.sim.gems >= ctx.sim.vaultCost(v.id));

    ctx.open = (name) => {
        if (ctx.busy() || ctx.popups.top?.name === name) return;
        if (FEATURE[name] && !ctx.sim.has(FEATURE[name])) return;
        ctx.card.close();
        ctx.popups.closeAll();
        WINDOWS[name](ctx);
    };
    ctx.boost = () => {
        if (ctx.sim.boost()) ctx.hud.boosted(); else ctx.hud.noBoost();
    };
    ctx.startMove = () => {
        if (ctx.busy()) return;
        const s = ctx.sim, last = s.shop + 1 >= SHOPS.length;
        ctx.popups.closeAll();
        let gift = null;
        pendingGift = (box) => { gift = box; };
        curtain.run(SHOPS[last ? 0 : s.shop + 1], 'Neu eröffnet', () => ctx.sim.move()).then(() => {
            pendingGift = null;
            if (gift) opening.run(gift.kind, gift.items);
        });
    };
    let pendingGift = null;

    // ---------- Eingaben ----------
    stage.addEventListener('pointerdown', (e) => {
        if (e.button || ctx.busy() || ctx.popups.top) return;
        const hit = view.pick(e.clientX, e.clientY);
        if (hit?.type === 'crate') ctx.sim.openCrate(hit.id);
        else if (hit?.type === 'vip') ctx.sim.tapVip();
        else if (hit?.type === 'tip') ctx.sim.tapTip(hit.id);
        else if (hit?.type === 'station') ctx.card.open(hit.index);
        else if (hit?.type === 'person' && ctx.card.index === null) tapPerson(hit);
        else ctx.card.close();
    });
    // Eigene Figur: Kleidung. Helfer: sein Fenster. Alle anderen reagieren nur
    function tapPerson({ who, person }) {
        if (who === 'player' && ctx.sim.has('gear')) { ctx.open('gear'); return; }
        if (who === 'helper') { ctx.open('helper'); return; }
        const trick = view.poke(person);
        if (trick === 'scare') ctx.sim.scare(person.id);
        if (trick) audio.play(trick === 'scare' ? 'scare' : 'poke');
    }
    let hover = null;
    stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') hover = e; });

    addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (opening.active) {
            if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); opening.tap(); }
            return;
        }
        if (curtain.active) return;
        const key = e.key.toLowerCase(), popup = ctx.popups.top;
        if (key === 'escape') { if (popup) { if (!popup.locked) popup.close(); } else ctx.card.close(); return; }
        if (popup && !WINDOWS[popup.name]) return;
        if (key === ' ' && !popup) { e.preventDefault(); if (!e.repeat) ctx.card.hold(); return; }
        if (e.repeat) return;
        if (key === 'b') ctx.boost();
        else if (KEYS[key]) { if (popup?.name === KEYS[key]) popup.close(); else ctx.open(KEYS[key]); }
        else if (!popup && Number(key) > 0 && Number(key) <= ctx.sim.levels.length) ctx.card.open(Number(key) - 1);
    });
    addEventListener('keyup', (e) => { if (e.key === ' ') ctx.card.stop(); });

    // iOS: kein Zoomen, kein Kontextmenü beim Gedrückthalten
    for (const type of ['gesturestart', 'contextmenu']) document.addEventListener(type, (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());

    function layout() {
        edge = ctx.hud.hud.querySelector('.topbar').getBoundingClientRect().bottom;
        ctx.hud.insets();
    }
    addEventListener('resize', layout);
    document.fonts?.ready.then(layout);
    layout();

    const greet = () => { if (ctx.sim.offline) openOffline(ctx); };
    greet();

    return {
        setSim(next) {
            ctx.card.close();
            opening.cancel();
            ctx.popups.closeAll();
            ctx.sim = next;
            ctx.hud.refresh();
            greet();
        },
        update(dt) {
            ctx.hud.update(dt);
            ctx.card.update(dt);
            guide.update();
            ctx.inbox.update(dt);
            gifts.update(dt);
            if ((slow -= dt) <= 0) {
                slow = 0.12;
                ctx.popups.update();
                if (hover) {
                    stage.style.cursor = view.pick(hover.clientX, hover.clientY) ? 'pointer' : '';
                    hover = null;
                }
            }
        },
        handleEvents(events) {
            const moved = events.some((e) => e.type === 'move');
            if (moved) ctx.card.close();
            for (const e of events) {
                if (e.type === 'pay') ctx.hud.paid();
                else if (e.type === 'star' || e.type === 'vault') ctx.hud.gemPop();
                else if (e.type === 'vip-tap' && e.gems) ctx.hud.gemPop();
                else if (e.type === 'upgrade' || e.type === 'wear' || e.type === 'item-up') ctx.hud.refresh();
                else if (e.type === 'box') {
                    ctx.hud.refresh();
                    if (pendingGift) pendingGift(e);
                    else opening.run(e.kind, e.items);
                }
            }
            if (moved) { ctx.hud.refresh(); layout(); }
        },
        askCloud: (...args) => askCloud(ctx, ...args),
    };
}
