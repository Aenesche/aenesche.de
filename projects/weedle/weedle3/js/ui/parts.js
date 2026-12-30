// Bausteine, die mehrere Fenster teilen: Preisknopf, Teil-Kachel, Vergleich.
import { ITEM, RARITIES, itemProfit } from '../data.js';
import { fmt } from '../format.js';
import { h, setText, setClass, nope } from './dom.js';
import { icon } from './icons.js';

// Preisknopf wie im ganzen Spiel: grün, wenn bezahlbar, sonst grau mit roter Zahl
export function priceButton(ctx, currency, onBuy, label = '') {
    const text = h('span');
    const btn = h('button.btn.price', null, label && h('b', label), h('span.cost', ctx.img(currency), text));
    btn.onclick = () => {
        if (!btn._can || !onBuy()) { ctx.audio.play('error'); nope(btn); }
    };
    btn.set = (cost, can) => {
        setText(text, fmt(cost));
        setClass(btn, 'can', can);
        btn._can = can;
    };
    return btn;
}

export function itemTile(ctx, id, { onclick, worn = false, small = false } = {}) {
    const it = ITEM[id], own = ctx.sim.items[id];
    const tile = h(onclick ? 'button.tile' : 'div.tile', onclick && {
        onclick, ariaLabel: `${it.name}, ${RARITIES[it.rarity].name}${own ? `, Stufe ${own.level}` : ''}`,
    }, ctx.img('item', id));
    tile.dataset.id = id;
    tile.style.setProperty('--r', RARITIES[it.rarity].color);
    if (small) tile.classList.add('small');
    if (own && !small) {
        if (own.level) tile.append(h('i.lvl', `+${own.level}`));
        if (own.n > 1) tile.append(h('i.num', `x${own.n}`));
        if (worn) tile.append(h('i.on', icon('check')));
    }
    return tile;
}

export const profitOf = (sim, id) => (id && sim.items[id] ? itemProfit(ITEM[id], sim.items[id].level) : 0);
export const isBetter = (sim, id) => profitOf(sim, id) > profitOf(sim, sim.worn[ITEM[id].slot]);
export const canFeed = (sim, id) => !!(id && sim.feedPlan(id)?.ready);
export const gearHint = (sim) => Object.keys(sim.items).some((id) => isBetter(sim, id)) || Object.values(sim.worn).some((id) => canFeed(sim, id));
