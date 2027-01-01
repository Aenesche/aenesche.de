// Kleidung: Figur mit drei Plätzen, Sammlung und Einzelansicht.
import { ITEM, RARITIES, SLOTS, STATS, MAX_ITEM_LEVEL, itemProfit, itemStat, itemPoints } from '../data.js';
import { h, setClass, setVar, pop, animate, nope } from './dom.js';
import { icon } from './icons.js';
import { itemTile, isBetter, canFeed, profitOf } from './parts.js';

const statText = (id, level) => STATS[ITEM[id].stat](itemStat(ITEM[id], level));

export function openGear(ctx) {
    let filter = 'all';
    const portrait = h('img.figure'), bonus = h('b.bonus');
    const slots = h('div.slots'), grid = h('div.grid'), empty = h('div.empty');
    const tabs = h('div.tabs', ...[['all', 'Alle'], ...Object.entries(SLOTS)].map(([id, label]) => {
        const b = h('button', { onclick: () => { filter = id; ctx.audio.play('click'); render(); } }, label);
        b.dataset.id = id;
        return b;
    }));

    function render(changed = false) {
        const { sim } = ctx;
        portrait.src = ctx.view.portrait({ ...sim.worn });
        bonus.textContent = `Eigener Ertrag +${sim.mods.gear} %`;
        slots.replaceChildren(...Object.entries(SLOTS).map(([slot, label]) => {
            const id = sim.worn[slot];
            if (id) {
                const t = itemTile(ctx, id, { onclick: () => detail(id) });
                if (canFeed(sim, id)) t.append(h('i.badge', icon('up')));
                return t;
            }
            return h('button.tile.blank', { onclick: () => { filter = slot; ctx.audio.play('click'); render(); } }, label);
        }));
        for (const b of tabs.children) { setClass(b, 'sel', b.dataset.id === filter); b.setAttribute('aria-pressed', b.dataset.id === filter); }
        const ids = Object.keys(sim.items).filter((id) => filter === 'all' || ITEM[id].slot === filter)
            .sort((a, b) => ITEM[b].rarity - ITEM[a].rarity || sim.items[b].level - sim.items[a].level || a.localeCompare(b));
        // Je Platz nur das beste ungetragene Teil markieren
        const best = new Set(Object.keys(SLOTS).map((slot) => Object.keys(sim.items).filter((id) => ITEM[id].slot === slot && isBetter(sim, id))
            .sort((a, b) => profitOf(sim, b) - profitOf(sim, a))[0]));
        grid.replaceChildren(...ids.map((id) => {
            const t = itemTile(ctx, id, { onclick: () => detail(id), worn: sim.worn[ITEM[id].slot] === id });
            if (best.has(id)) t.append(h('i.badge', '!'));
            return t;
        }));
        empty.hidden = ids.length > 0;
        if (changed) pop(portrait, 0.92);
    }

    empty.append(h('p', 'Hier hängt noch nichts.'), h('button.btn', { onclick: () => { popup.close(true); ctx.open('boxes'); } }, 'Zu den Paketen'));

    function detail(id) {
        ctx.audio.play('click');
        openItem(ctx, id, () => render(true));
    }

    const body = h('div.scroll.wardrobe', h('div.stagebox', slots, h('div.figurebox', portrait, bonus)), tabs, grid, empty);
    render();
    const popup = ctx.popups.open({ name: 'gear', title: 'Kleidung', cls: 'tall', body });
    popup.refresh = render;
    return popup;
}

export function openItem(ctx, id, changed) {
    const it = ITEM[id], rarity = RARITIES[it.rarity];
    const body = h('div.item');
    const bar = h('i.fill'), ghost = h('i.fill.ghost');
    let popup = null;

    function render() {
        const { sim } = ctx, own = sim.items[id];
        if (!own) { popup.close(true); return; }
        const worn = sim.worn[it.slot] === id, plan = sim.feedPlan(id);
        const need = itemPoints(it, own.level), diff = profitOf(sim, id) - profitOf(sim, sim.worn[it.slot]);
        const next = (now, then) => (plan.ready && now !== then ? h('em', ` → ${then}`) : null);
        setVar(bar, '--f', plan.max ? 1 : (own.points / need).toFixed(3));
        setVar(ghost, '--f', plan.max ? 0 : Math.min(1, (own.points + plan.total) / need).toFixed(3));

        const wear = h('button.btn', { disabled: worn, onclick: () => { sim.wear(id); render(); changed(); } }, worn ? 'Angezogen' : 'Anziehen');
        const up = h('button.btn.price', { onclick: () => {
            if (!sim.upgradeItem(id)) { ctx.audio.play('error'); nope(up); return; }
            render(); changed();
            pop(hero, 1.35);
            animate(shine, [{ transform: 'translateX(-120%)' }, { transform: 'translateX(120%)' }], 500);
        } }, 'Aufwerten');
        setClass(up, 'can', plan.ready);

        const shine = h('i.shine');
        const hero = itemTile(ctx, id, { worn });
        hero.classList.add('hero');
        hero.append(shine);

        body.replaceChildren(
            h('div.head', hero, h('div',
                h('span.rarity', rarity.name), h('p', SLOTS[it.slot]), h('p', `Stufe ${own.level} von ${MAX_ITEM_LEVEL}`))),
            h('div.stat', h('b', `Eigener Ertrag +${itemProfit(it, own.level)} %`), next(0, `+${itemProfit(it, own.level + 1)} %`),
                !worn && diff !== 0 && h(diff > 0 ? 'i.better' : 'i.worse', icon('up'), `${Math.abs(diff)} %`)),
            h('div.stat', h('b', statText(id, own.level)), next(itemStat(it, own.level), `${itemStat(it, own.level + 1)} %`)),
            h('div.bar.tall', ghost, bar, h('label', plan.max ? 'Höchste Stufe' : `${own.points} / ${need} Punkte`)),
            plan.max ? '' : plan.ready
                ? h('div.feed', h('span', 'Verbraucht:'), ...plan.use.map((u) => {
                    const t = itemTile(ctx, u.id, { small: true });
                    t.append(h('i.num', `x${u.n}`));
                    t.title = ITEM[u.id].name;
                    return t;
                }))
                : h('p.hint', `Doppelte und schwächere Teile (${SLOTS[it.slot]}) bringen Punkte. Noch ${plan.need - plan.total} nötig.`),
            h('div.actions', wear, plan.max ? '' : up));
    }

    body.style.setProperty('--r', rarity.color);
    popup = ctx.popups.open({ name: 'item', title: it.name, body });
    render();
    return popup;
}
