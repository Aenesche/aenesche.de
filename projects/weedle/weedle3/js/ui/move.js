// Umzug: Fenster mit dem nächsten Laden und die Markise, hinter der die Szene wechselt.
import { SHOPS, PRODUCTS } from '../data.js';
import { h, setText, setClass, setVar, animate, SPRING, nope } from './dom.js';
import { icon, shopArt } from './icons.js';

export function openMove(ctx) {
    const { sim } = ctx;
    const last = sim.shop + 1 >= SHOPS.length;
    const next = SHOPS[last ? 0 : sim.shop + 1];
    const reward = sim.moveReward();
    const bar = h('i.fill'), have = h('span'), hint = h('p.hint');
    const btn = h('button.btn.price.big.wide', { onclick: () => {
        if (!ctx.sim.canMove()) { ctx.audio.play('error'); nope(btn); return; }
        ctx.startMove();
    } }, 'Eröffnen');
    const place = (def, cls) => h(`div.place.${cls}`, shopArt(def.theme), h('b', def.name));
    const body = h('div.moving',
        h('div.route', place(sim.def, 'old'), icon('right'), place(next, 'new')),
        h('div.menu', ...next.stations.map(([id]) => {
            const img = ctx.img('product', id);
            img.alt = PRODUCTS[id].name; img.title = PRODUCTS[id].name;
            return img;
        })),
        h('div.reward', h('span', 'Belohnung'), h('b', ctx.img('gem'), `+${reward.gems}`), reward.box && h('b', ctx.img('box', reward.box), '+1')),
        h('div.bar.tall', bar, h('label', have)),
        btn,
        hint);
    return ctx.popups.open({
        name: 'move', title: last ? `Runde ${sim.loop + 2}` : 'Neuer Laden', body,
        update() {
            const { sim } = ctx, max = sim.maxLevel();
            // Zählt Stufen statt fertiger Beete, damit sich der Balken stetig bewegt
            const f = sim.levels.reduce((sum, l) => sum + Math.min(l, max), 0) / (max * sim.levels.length);
            setVar(bar, '--f', f.toFixed(3));
            setText(have, `${sim.maxed()} / ${sim.levels.length} Beete auf Max`);
            setText(hint, sim.canMove() ? 'Geld und Beete starten neu.' : `Bring erst alle Beete auf Stufe ${max}.`);
            setClass(btn, 'can', ctx.sim.canMove());
        },
    });
}

export function createCurtain(root) {
    const name = h('h2'), sub = h('span'), art = h('div.art');
    const sign = h('div.sign', art, sub, name);
    const cloth = h('div.awning');
    const el = h('div.curtain', { hidden: true }, cloth, sign);
    root.append(el);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let running = 0;

    return {
        get active() { return !el.hidden; },
        // cover() läuft, wenn alles verdeckt ist
        async run(def, label, cover) {
            const mine = ++running;
            art.replaceChildren(shopArt(def.theme));
            name.textContent = def.name; sub.textContent = label;
            el.hidden = false; sign.style.opacity = 0;
            await animate(cloth, [{ transform: 'translateY(-105%)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,0,.2,1)' }).finished;
            cover();
            sign.style.opacity = 1;
            animate(sign, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: SPRING });
            await wait(1300);
            if (mine !== running) return;
            animate(sign, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-40px)', opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.then((a) => { sign.style.opacity = 0; a.cancel(); });
            await animate(cloth, [{ transform: 'none' }, { transform: 'translateY(-105%)' }], { duration: 480, delay: 100, easing: 'cubic-bezier(.6,0,.7,.4)' }).finished;
            el.hidden = true;
        },
    };
}
