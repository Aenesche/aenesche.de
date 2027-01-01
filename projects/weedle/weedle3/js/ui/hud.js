// Leisten oben und unten, Paket-Knopf und die roten Hinweise.
import { BOOST, BOXES } from '../data.js';
import { fmt } from '../format.js';
import { h, setText, setClass, setVar, show, clock, animate, nope, pop } from './dom.js';
import { icon } from './icons.js';
import { gearHint } from './parts.js';

export function createHud(root, ctx) {
    const badge = (arrow) => h('i.badge', { hidden: true }, arrow ? icon('up') : '!');
    const square = (name, label, key, arrow, open) => {
        const b = h('button.btn.sq', { ariaLabel: label, title: `${label} (${key})` }, icon(name), badge(arrow));
        b.badge = b.lastChild;
        b.onclick = () => { ctx.audio.play('click'); open(); };
        return b;
    };

    const money = h('span'), gems = h('span');
    const moneyPill = h('div.pill', ctx.img('coin'), money);
    const gemPill = h('div.pill.gem', ctx.img('gem'), gems);
    const gear = h('button.gear', { ariaLabel: 'Einstellungen', onclick: () => ctx.open('settings') }, icon('gear'));
    const cart = square('cart', 'Pakete', 'P', false, () => ctx.open('boxes'));
    const timed = (b) => { b.append(b.time = h('small', { hidden: true })); return b; };
    const helper = timed(square('helper', 'Helfer einladen', 'G', false, () => ctx.open('helper')));
    const skills = timed(square('heart', 'Beliebt und ausverkauft', 'S', false, () => ctx.open('skills')));
    const sideBar = h('div.sidebar', cart, helper, skills);
    const nametag = h('div.nametag', { hidden: true });

    const hammer = square('hammer', 'Nächster Laden', 'H', true, () => ctx.open('move'));
    const vault = square('vault', 'Tresor', 'T', false, () => ctx.open('vault'));
    const person = square('person', 'Kleidung', 'K', false, () => ctx.open('gear'));
    const upgrades = square('up', 'Verbesserungen', 'U', true, () => ctx.open('upgrades'));
    const boostTitle = h('span'), boostSub = h('small'), boostBar = h('i.fill');
    const boost = h('button.btn.boost', { title: 'Boost (B)' }, boostBar, h('b', icon('bolt'), boostTitle), boostSub);
    boost.onclick = () => ctx.boost();

    const top = h('div.topbar', moneyPill, gemPill, gear);
    const bottom = h('div.bottombar', hammer, vault, boost, person, upgrades);
    const hud = h('div.hud', nametag, top, sideBar, bottom);
    root.prepend(hud);

    let slow = 0, shownMoney = -1;

    function update(dt) {
        const { sim } = ctx;
        if (sim.money !== shownMoney) { shownMoney = sim.money; setText(money, fmt(sim.money)); }
        setText(gems, fmt(sim.gems));

        const left = sim.boostLeft(), wait = sim.boostWait();
        const power = 'x' + String(Math.round(sim.boostPower() * 10) / 10).replace('.', ',');
        setText(boostTitle, `Boost ${power}`);
        setText(boostSub, left > 0 ? clock(left) : wait > 0 ? clock(wait) : `+${BOOST.time / 60} min`);
        setClass(boost, 'on', left > 0);
        setClass(boost, 'wait', !left && wait > 0);
        setVar(boostBar, '--f', left > 0 ? (left / BOOST.time).toFixed(3) : wait > 0 ? (1 - wait / (BOOST.ready - BOOST.time)).toFixed(3) : 0);

        const mate = sim.helperLeft() > 0 && sim.workers.find((w) => w.helper);
        show(nametag, !!mate);
        if (mate) {
            setText(nametag, sim.helper.name);
            const p = ctx.view.project(mate.x, mate.y, 0);
            nametag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,0)`;
        }

        if ((slow -= dt) > 0) return;
        slow = 0.25;
        const hasGear = sim.has('gear'), hasVault = sim.has('vault');
        show(gemPill, sim.shop > 0 || sim.loop > 0 || sim.gems > 0);
        show(cart, hasGear); show(person, hasGear); show(vault, hasVault);
        const hasHelper = sim.has('helper'), hasSkills = sim.has('skills');
        show(helper, hasHelper); show(skills, hasSkills);
        timer(helper, sim.helperLeft(), sim.helperWait());
        const on = Math.max(sim.skillLeft('popular'), sim.skillLeft('soldout'));
        timer(skills, on, Math.min(sim.skillWait('popular'), sim.skillWait('soldout')));
        show(helper.badge, hasHelper && ctx.inbox.open() > 0);
        show(hammer.badge, sim.canMove());
        show(upgrades.badge, sim.openUpgrades().some((u) => u.cost <= sim.money));
        show(vault.badge, hasVault && ctx.vaultAffordable());
        show(person.badge, hasGear && gearHint(sim));
        show(cart.badge, hasGear && (sim.freeBoxWait() <= 0 || sim.gems >= BOXES.big.cost));
    }

    // Kleine Uhr unter einem Knopf: farbig, solange es wirkt, danach grau bis es wieder geht
    function timer(b, left, wait) {
        show(b.time, left > 0 || wait > 0);
        setText(b.time, clock(left || wait));
        setClass(b, 'on', left > 0);
        setClass(b, 'wait', !left && wait > 0);
    }

    // Was oben und unten verdeckt ist, damit die Szene in den freien Rest passt
    function insets() {
        const t = top.getBoundingClientRect(), b = bottom.getBoundingClientRect();
        ctx.view.setInsets({ top: Math.round(t.bottom), right: 0, bottom: Math.round(innerHeight - b.top), left: 0 });
    }

    return {
        hud, hammer, vault, person, upgrades, boost, cart, moneyPill, gemPill, update, insets,
        refresh() { slow = 0; },
        noBoost() { ctx.audio.play('error'); nope(boost); },
        boosted() { pop(boost, 0.9); },
        paid() { animate(moneyPill.firstChild, [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 160); },
        gemPop() { slow = 0; show(gemPill, true); animate(gemPill, [{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], 300); },
    };
}
