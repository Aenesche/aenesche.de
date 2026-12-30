// Tresor: dauerhafte Verbesserungen für Edelsteine.
import { VAULT } from '../data.js';
import { fmt } from '../format.js';
import { h, setText, show, pop } from './dom.js';
import { picture } from './icons.js';
import { priceButton } from './parts.js';

export const gemBalance = (ctx) => {
    const n = h('span');
    const el = h('div.balance', ctx.img('gem'), n);
    el.update = () => setText(n, fmt(ctx.sim.gems));
    return el;
};

// "Alle Erträge +20 %" und "+40 %" zu "Alle Erträge +20 → +40 %" zusammenziehen
function effect(v, level) {
    if (level >= v.max) return [v.text(level)];
    const a = v.text(level).split(' '), b = v.text(level + 1).split(' ');
    if (a.length !== b.length) return [v.text(level)];
    const i = a.findIndex((w, k) => w !== b[k]);
    return [a.slice(0, i + 1).join(' ') + ' → ', h('em', b[i]), a[i + 1] ? '\u00a0' + a.slice(i + 1).join(' ') : ''];
}

export function openVault(ctx) {
    const balance = gemBalance(ctx);
    const rows = VAULT.map((v) => {
        const level = h('i.stufe'), text = h('small'), pic = h('div.pics', picture(v.id), level);
        const btn = priceButton(ctx, 'gem', () => {
            const ok = ctx.sim.buyVault(v.id);
            if (ok) { pop(pic, 1.3); update(); }
            return ok;
        });
        const max = h('div.full', 'Max');
        const el = h('div.row', pic, h('div.text', h('b', v.name), text), btn, max);
        let shown = -1;
        return {
            el,
            update() {
                const lv = ctx.sim.vault[v.id] || 0;
                if (lv !== shown) {
                    shown = lv;
                    level.textContent = `Stufe ${lv}`;
                    show(level, lv > 0);
                    text.replaceChildren(...effect(v, lv));
                    show(btn, lv < v.max); show(max, lv >= v.max);
                }
                if (lv < v.max) { const c = ctx.sim.vaultCost(v.id); btn.set(c, ctx.sim.gems >= c); }
            },
        };
    });
    const update = () => { balance.update(); for (const r of rows) r.update(); };
    return ctx.popups.open({
        name: 'vault', title: 'Tresor', side: balance, update,
        body: h('div.scroll', h('div.list', ...rows.map((r) => r.el))),
    });
}
