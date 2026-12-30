// Pakete kaufen und der Moment, in dem sie aufgehen.
import { BOXES, RARITIES, ITEM, STATS, itemProfit, itemStat } from '../data.js';
import { h, setText, setClass, show, clock, animate, SPRING, pop } from './dom.js';
import { gemBalance } from './vault.js';
import { priceButton, isBetter } from './parts.js';

const odds = (kind) => h('div.odds', ...BOXES[kind].odds.map((o, i) => {
    if (!o) return null;
    const chip = h('span', { title: RARITIES[i].name }, `${RARITIES[i].name} ${o} %`);
    chip.style.setProperty('--r', RARITIES[i].color);
    return chip;
}));

export function openBoxes(ctx) {
    const balance = gemBalance(ctx);
    const free = h('button.btn', { onclick: () => ctx.sim.openFreeBox() }, 'Öffnen');
    const timer = h('div.timer');
    const buyRow = (kind) => {
        const btn = priceButton(ctx, 'gem', () => !!ctx.sim.buyBox(kind));
        const count = BOXES[kind].items;
        const row = h('div.row.boxrow', h('div.pics', ctx.img('box', kind)),
            h('div.text', h('b', BOXES[kind].name), h('small', count === 1 ? '1 Teil' : `${count} Teile`)), btn, odds(kind));
        row.update = () => btn.set(BOXES[kind].cost, ctx.sim.gems >= BOXES[kind].cost);
        return row;
    };
    const small = buyRow('small'), big = buyRow('big');
    const freeRow = h('div.row.free', h('div.pics', ctx.img('box', 'small')),
        h('div.text', h('b', 'Gratis-Paket'), h('small', 'Alle 4 Stunden')), free, timer);
    return ctx.popups.open({
        name: 'boxes', title: 'Pakete', side: balance,
        body: h('div.scroll', h('div.list', freeRow, small, big)),
        update() {
            balance.update(); small.update(); big.update();
            const wait = ctx.sim.freeBoxWait();
            show(free, wait <= 0); show(timer, wait > 0);
            if (wait > 0) setText(timer, clock(wait));
        },
    });
}

export function createOpening(root, ctx) {
    const rays = h('div.rays'), glow = h('div.glow'), stage = h('div.boxstage');
    const flash = h('i.flash'), hint = h('p.taphint', 'Tippen!');
    const skipBtn = h('button.skip', 'Überspringen');
    const el = h('div.opening', { hidden: true }, rays, glow, stage, hint, flash, skipBtn);
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Paket öffnen');
    root.append(el);

    let wake = null, skipped = false, token = 0;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // Wartet auf Tippen, ms = von allein weiter
    const tapOr = (ms) => new Promise((resolve) => {
        if (skipped) return resolve();
        const t = ms ? setTimeout(done, ms) : 0;
        function done() { clearTimeout(t); wake = null; resolve(); }
        wake = done;
    });
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) wake?.(); });
    skipBtn.onclick = () => { skipped = true; wake?.(); };

    const color = (c) => el.style.setProperty('--r', c);

    function burst(rarity) {
        const n = 14 + rarity * 7;
        for (let i = 0; i < n; i++) {
            const p = h('i.spark');
            p.style.background = i % 3 === 0 ? '#fff' : i % 3 === 1 ? RARITIES[rarity].color : '#ffc53d';
            stage.append(p);
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = 90 + Math.random() * (110 + rarity * 25);
            const x = Math.cos(a) * d, y = Math.sin(a) * d;
            animate(p, [
                { transform: 'translate(0,0) scale(1.4)', opacity: 1 },
                { transform: `translate(${x}px,${y}px) rotate(${Math.random() * 500}deg) scale(1)`, opacity: 1, offset: 0.55, easing: 'ease-in' },
                { transform: `translate(${x * 1.1}px,${y + 120}px) rotate(700deg) scale(.4)`, opacity: 0 },
            ], { duration: 800 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => p.remove();
        }
        animate(flash, [{ opacity: 0.95 }, { opacity: 0 }], 380);
    }

    function itemCard({ id, fresh }) {
        const it = ITEM[id], own = ctx.sim.items[id], level = own?.level || 0, r = RARITIES[it.rarity];
        const card = h('div.found', h('div.pic', ctx.img('item', id), fresh ? h('span.new', 'Neu') : null),
            h('span.rarity', r.name), h('h3', it.name),
            h('p', `Ertrag +${itemProfit(it, level)} %`), h('p', STATS[it.stat](itemStat(it, level))));
        card.style.setProperty('--r', r.color);
        return card;
    }

    async function shakeBox(kind, rounds, rarity, mine) {
        const box = ctx.img('box', kind);
        box.className = 'thebox';
        stage.replaceChildren(box);
        el.style.setProperty('--cy', '50%');
        animate(box, [{ transform: 'translateY(-70vh) scale(.8,1.2)' }, { transform: 'translateY(0) scale(1.15,.82)', offset: 0.6 }, { transform: 'none' }], { duration: 480, easing: 'ease-in' });
        ctx.audio.play('crate');
        await sleep(400);
        for (let i = 0; i < rounds && !skipped; i++) {
            await tapOr(i ? 620 : 850);
            if (mine !== token || skipped) return;
            show(hint, false);
            ctx.audio.play('shake');
            const a = 5 + i * 4;
            // Beim letzten Wackeln verrät das Licht schon die Farbe
            if (i === rounds - 1) {
                color(RARITIES[rarity].color);
                animate(glow, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 0.9, transform: 'scale(1)' }], { duration: 420, fill: 'forwards' });
            }
            animate(box, [0, -a, a, -a * 0.7, a * 0.7, 0].map((d, k) => ({ transform: `rotate(${d}deg) scale(${k && k < 5 ? 1.05 + i * 0.04 : 1})` })), 300);
            await sleep(300);
        }
        await animate(box, [{ transform: 'scale(1)' }, { transform: 'scale(.82)', offset: 0.5 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 200, fill: 'forwards' }).finished;
    }

    function reveal(node) {
        stage.replaceChildren(node);
        // Strahlen gehen vom Bild aus, nicht von der Bildschirmmitte
        const pic = node.querySelector('.pic').getBoundingClientRect();
        el.style.setProperty('--cy', `${pic.top + pic.height / 2}px`);
        animate(node.querySelector('.pic') || node, [{ transform: 'scale(.2) rotate(-25deg)' }, { transform: 'scale(1) rotate(0)' }], { duration: 480, easing: SPRING });
        for (const [i, t] of [...node.children].slice(1).entries()) {
            animate(t, [{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: 120 + i * 60, fill: 'backwards' });
        }
        rays.hidden = false;
        animate(rays, [{ opacity: 0 }, { opacity: 1 }], 250);
    }

    const finish = (node, items) => new Promise((resolve) => {
        const better = [...new Set(items.map((i) => i.id))].filter((id) => ctx.sim.items[id] && isBetter(ctx.sim, id));
        const row = h('div.actions',
            better.length > 0 && h('button.btn', { onclick: () => {
                better.sort((a, b) => itemProfit(ITEM[a], 0) - itemProfit(ITEM[b], 0)).forEach((id) => { if (isBetter(ctx.sim, id)) ctx.sim.wear(id); });
                resolve();
            } }, 'Anziehen'),
            h(better.length ? 'button.btn.plain' : 'button.btn', { onclick: () => { ctx.audio.play('click'); resolve(); } }, better.length ? 'Später' : 'Super'));
        node.append(row);
        animate(row, [{ transform: 'translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, delay: 420, fill: 'backwards' });
        el.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); resolve(); } };
        row.firstChild.focus({ preventScroll: true });
    });

    const best = (items) => items.reduce((m, i) => Math.max(m, ITEM[i.id].rarity), 0);

    return {
        get active() { return !el.hidden; },
        cancel() { token++; el.hidden = true; wake?.(); },
        tap() { wake?.(); },
        async run(kind, items) {
            const mine = ++token;
            skipped = false;
            el.hidden = false; rays.hidden = true; skipBtn.hidden = false;
            glow.getAnimations().forEach((a) => a.cancel());
            show(hint, true);
            animate(el, [{ opacity: 0 }, { opacity: 1 }], 160);
            for (const [n, found] of items.entries()) {
                const rarity = ITEM[found.id].rarity;
                rays.hidden = true;
                await shakeBox(kind, n ? 1 : 3, rarity, mine);
                if (mine !== token) return;
                if (skipped) break;
                color(RARITIES[rarity].color);
                const card = itemCard(found);
                reveal(card);
                burst(rarity);
                ctx.audio.play('item', rarity);
                if (items.length === 1) { skipBtn.hidden = true; await finish(card, items); break; }
                await sleep(350);
                await tapOr(2600);
                if (mine !== token) return;
            }
            skipBtn.hidden = true;
            show(hint, false);
            if (mine === token && (skipped || items.length > 1)) {
                color(RARITIES[best(items)].color);
                const all = h('div.haul', h('div.cards', ...items.map(itemCard)));
                reveal(all);
                if (skipped) { burst(best(items)); ctx.audio.play('item', best(items)); }
                await finish(all, items);
            }
            if (mine !== token) return;
            el.onkeydown = null;
            animate(el, [{ opacity: 1 }, { opacity: 0 }], 160).onfinish = () => { if (mine === token) el.hidden = true; };
        },
    };
}
