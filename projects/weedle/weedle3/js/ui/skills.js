// Sorten auf Zeit beliebt oder ausverkauft machen.
import { SKILLS, PRODUCTS } from '../data.js';
import { h, setText, setClass, show, clock, nope } from './dom.js';
import { icon } from './icons.js';

const MARK = { popular: 'heart', soldout: 'stop' };

export function openSkills(ctx) {
    const rows = Object.entries(SKILLS).map(([kind, skill]) => {
        const product = h('img'), mark = h(`i.skillmark.${kind}`, icon(MARK[kind]));
        const time = h('b.skilltime'), text = h('small');
        const btn = h('button.btn.sm', { onclick: () => {
            if (ctx.sim.levels.filter(Boolean).length < 2) { ctx.audio.play('error'); nope(btn); return; }
            ctx.audio.play('click');
            choose(ctx, kind);
        } }, 'Wählen');
        const el = h('div.row', h('div.pics.skillpic', product, mark), h('div.text', h('b', skill.name), text), h('div.skillend', time, btn));
        return {
            el,
            update() {
                const { sim } = ctx, left = sim.skillLeft(kind), wait = sim.skillWait(kind), id = left > 0 && sim.eco.stations[sim.skillOn(kind)]?.product;
                show(product, !!id);
                if (id) { const src = ctx.view.icon('product', id); if (product.src !== src) product.src = src; }
                setClass(mark, 'corner', !!id);
                setText(text, id ? PRODUCTS[id].name : left || !wait ? skill.text : 'Gleich wieder bereit');
                setText(time, clock(left || wait || skill.time));
                setClass(time, 'on', left > 0);
                show(btn, !wait);
            },
        };
    });
    const hint = h('p.hint', 'Dafür brauchst du mindestens zwei Sorten.');
    return ctx.popups.open({
        name: 'skills', title: 'Nachfrage', body: h('div.scroll', h('div.list', ...rows.map((r) => r.el), hint)),
        update() { for (const r of rows) r.update(); show(hint, ctx.sim.levels.filter(Boolean).length < 2); },
    });
}

function choose(ctx, kind) {
    const tiles = ctx.sim.eco.stations.map(({ product }, i) => {
        const b = h('button.pickproduct', { onclick: () => {
            if (ctx.sim.useSkill(kind, i)) popup.close(true); else { ctx.audio.play('error'); nope(b); }
        } }, ctx.img('product', product), h('b', PRODUCTS[product].name));
        b.disabled = !ctx.sim.canSkill(kind, i);
        return ctx.sim.levels[i] ? b : null;
    });
    const popup = ctx.popups.open({ name: 'pick', title: kind === 'popular' ? 'Was soll beliebt sein?' : 'Was ist ausverkauft?', body: h('div.scroll', h('div.picks', ...tiles.filter(Boolean))) });
}
