// Karte über einem Beet: Stufe, Sterne, Ertrag, Preis. Gedrückt halten kauft weiter.
import { PRODUCTS, STARS, starsAt } from '../data.js';
import { fmt } from '../format.js';
import { h, setText, setClass, setVar, show, animate, SPRING, nope, pop } from './dom.js';
import { icon } from './icons.js';

const HOLD_AFTER = 0.32, HOLD_SLOW = 0.13, HOLD_FAST = 0.035;
const EDGE = 8, TIP = 13;       // Abstand zum Rand, Höhe der Spitze

export function createStationCard(root, ctx) {
    let index = null, timer = 0, held = false, streak = 0, size = null, flipped = null;

    const title = h('strong'), name = h('span.strain');
    const stars = h('div.stars', ...STARS.map(() => icon('star')));
    const gem = ctx.img('gem'), bar = h('i.fill');
    const progress = h('div.bar', bar, gem);
    const profit = h('span'), time = h('span');
    const facts = h('div.facts', h('div', ctx.img('coin'), profit), h('div', icon('clock'), time));
    const buyLabel = h('b', 'Freischalten'), cost = h('span');
    const costRow = h('span.cost', ctx.img('coin'), cost);
    const buy = h('button.btn.price.big', { title: 'Leertaste' }, buyLabel, costRow);
    const tip = h('i.tip');
    const box = h('div.bubble', title, name, stars, progress, facts, buy);
    const card = h('div.station', { hidden: true }, tip, box);
    card.setAttribute('role', 'group');
    root.append(card);

    function step() {
        const { sim } = ctx;
        const stars0 = starsAt(sim.levels[index]), locked = !sim.levels[index];
        if (!sim.levelUp(index)) {
            // Nach einer Kaufserie still aufhören, sonst kurz abwinken
            if (!streak) { ctx.audio.play('error'); nope(buy); }
            stop();
            return;
        }
        if (locked) pop(box, 0.9);
        else if (starsAt(sim.levels[index]) > stars0) { pop(stars, 1.35); pop(gem, 1.8); } else ctx.audio.play('level', streak);
        animate(buy, [{ transform: 'scale(.95)' }, { transform: 'scale(1)' }], 90);
        streak++;
        render();
        if (locked) stop();
    }
    function hold() {
        if (index === null || held) return;
        held = true; streak = 0; timer = HOLD_AFTER;
        setClass(buy, 'down', true);
        step();
    }
    function stop() { held = false; setClass(buy, 'down', false); }

    buy.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); hold(); } });
    // Tastatur und Screenreader lösen nur "click" aus
    buy.addEventListener('click', (e) => { if (e.detail === 0 && !held) { hold(); stop(); } });
    for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, stop);

    function render() {
        const { sim } = ctx, level = sim.levels[index], st = sim.eco.stations[index];
        const max = level >= sim.maxLevel(), next = sim.nextStar(index);
        const strain = PRODUCTS[st.product];
        setText(title, level ? `Stufe ${level}` : strain.name);
        setText(name, level ? strain.name : 'Neue Sorte');
        for (const el of [stars, progress, facts]) show(el, level > 0);
        if (level) {
            const have = starsAt(level), total = starsAt(sim.maxLevel());
            [...stars.children].forEach((s, i) => { setClass(s, 'got', i < have); s.style.display = i < total ? '' : 'none'; });
            setVar(bar, '--f', next ? ((level - next.from) / (next.to - next.from)).toFixed(3) : 1);
            show(gem, !!next);
            setText(profit, fmt(sim.profit(index)));
            setText(time, sim.workTime(index).toFixed(1).replace('.', ',') + ' s');
        }
        show(buyLabel, !level || max);
        setText(buyLabel, max ? 'Maximum' : 'Freischalten');
        show(costRow, !max);
        setText(cost, fmt(sim.levelCost(index)));
        setClass(buy, 'can', sim.canLevel(index));
        setClass(buy, 'max', max);
    }

    function place() {
        size ||= { w: box.offsetWidth, h: box.offsetHeight };
        const a = ctx.view.anchor(index);
        const x = Math.max(EDGE, Math.min(innerWidth - size.w - EDGE, a.x - size.w / 2));
        const top = ctx.topEdge(), above = a.y - TIP - size.h;
        const flip = above < top + 4;
        let y = flip ? a.y + TIP + 34 : above;
        y = Math.max(top + 4, Math.min(innerHeight - size.h - EDGE, y));
        if (flip !== flipped) { flipped = flip; setClass(card, 'flip', flip); }
        card.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        const tx = Math.max(16, Math.min(size.w - 16, a.x - x));
        tip.style.transform = `translateX(${tx.toFixed(1)}px)`;
        box.style.transformOrigin = `${tx}px ${flip ? '0%' : '100%'}`;
    }

    return {
        buy,
        get index() { return index; },
        hold, stop,
        open(i) {
            const { sim } = ctx;
            if (i === index || (i > 0 && !sim.levels[i - 1])) return;
            stop();
            index = i; size = null; flipped = null;
            card.hidden = false;
            render(); place();
            ctx.view.select(i);
            ctx.audio.play('open');
            animate(box, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: SPRING });
        },
        close() {
            if (index === null) return;
            stop();
            index = null;
            card.hidden = true;
            ctx.view.select(null);
        },
        update(dt) {
            if (index === null) return;
            if (held && (timer -= dt) <= 0) {
                timer = Math.max(HOLD_FAST, HOLD_SLOW * 0.93 ** streak);
                step();
            }
            const kind = ctx.sim.levels[index] > 0;
            if (card._kind !== kind) { card._kind = kind; size = null; }
            render(); place();
        },
    };
}
