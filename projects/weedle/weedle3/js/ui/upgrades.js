// Liste der Verbesserungen, nach Preis sortiert.
import { PRODUCTS, UPGRADE_NAMES } from '../data.js';
import { h, removeRow, animate, show } from './dom.js';
import { picture } from './icons.js';
import { priceButton } from './parts.js';

const factor = (v) => 'x' + String(v).replace('.', ',');

export function describe(ctx, u) {
    const nth = Number(u.id.split('_').pop());
    const names = UPGRADE_NAMES[u.type];
    const name = names[Math.min(nth, names.length - 1)];
    const strain = u.station !== undefined && ctx.sim.eco.stations[u.station].product;
    const strainName = strain && PRODUCTS[strain].name;
    switch (u.type) {
        case 'worker': return { name, effect: '+1 Mitarbeiter', pic: ctx.img('worker') };
        case 'guest': return { name, effect: '+1 Kunde', pic: ctx.img('guest') };
        case 'walk': return { name, effect: 'Alle laufen schneller', pic: picture('shoe') };
        case 'speed': return { name, effect: `${strainName} schneller fertig`, pic: [ctx.img('product', strain), picture('fast', 'mark')] };
        default: return { name, effect: `${strainName}-Ertrag ${factor(u.value)}`, pic: [ctx.img('product', strain), picture('tag', 'mark')] };
    }
}

export function openUpgrades(ctx) {
    const list = h('div.list');
    const empty = h('p.empty', { hidden: true }, 'Alles gekauft. Zeit für einen neuen Laden!');
    const rows = ctx.sim.openUpgrades().sort((a, b) => a.cost - b.cost).map((u) => {
        const d = describe(ctx, u);
        const btn = priceButton(ctx, 'coin', () => {
            if (!ctx.sim.buyUpgrade(u.id)) return false;
            btn.disabled = true;
            rows.splice(rows.findIndex((r) => r.u === u), 1);
            animate(row, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(60px)', opacity: 0 }], 140).onfinish = () => {
                removeRow(list, row);
                show(empty, !rows.length);
            };
            update();
            return true;
        });
        const row = h('div.row', h('div.pics', ...[d.pic].flat()), h('div.text', h('b', d.name), h('small', d.effect)), btn);
        list.append(row);
        return { u, btn };
    });
    show(empty, !rows.length);
    const update = () => { for (const r of rows) r.btn.set(r.u.cost, ctx.sim.money >= r.u.cost); };
    return ctx.popups.open({ name: 'upgrades', title: 'Verbesserungen', body: h('div.scroll', list, empty), update });
}
