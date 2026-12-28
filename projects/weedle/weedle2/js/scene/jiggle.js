// Gedämpfte Federn für alles, was wackelt. Kleine feste Schritte, damit es
// bei 30 und 120 Bildern pro Sekunde gleich aussieht.

const STEP = 1 / 120;

export const spring = () => ({ x: 0, v: 0 });

// k: Härte (Tempo des Wackelns), c: Dämpfung (wie schnell es ausklingt)
export function settle(s, dt, k, c, target = 0, limit = 0.5) {
    for (let t = Math.min(dt, 0.1); t > 0; t -= STEP) {
        const h = Math.min(t, STEP);
        s.v += ((target - s.x) * k - s.v * c) * h;
        s.x += s.v * h;
    }
    if (s.x > limit) { s.x = limit; s.v *= -0.3; }
    else if (s.x < -limit) { s.x = -limit; s.v *= -0.3; }
    return s.x;
}

// Körper einer Figur: neigt sich, staucht sich, Augen, Hut und Ware hinken hinterher
export class Jelly {
    constructor() {
        this.leanX = spring(); this.leanY = spring(); this.squash = spring();
        this.eyeX = spring(); this.eyeY = spring();
        this.tipX = spring(); this.tipY = spring();
        this.pushX = 0; this.pushY = 0; this.wantX = 0; this.wantY = 0;
        this.vx = 0; this.vy = 0; this.foot = 1;
    }

    // vx, vy: Geschwindigkeit in Kacheln/s, step: Vorzeichen des Schrittes
    update(dt, vx, vy, step, amp, calm) {
        const ax = vx - this.vx, ay = vy - this.vy;
        this.vx = vx; this.vy = vy;
        // Beim Anfahren bleibt der Kopf zurück, beim Bremsen schwappt er nach vorn
        this.leanX.v -= ax * 1.25 * calm; this.leanY.v -= ay * 1.1 * calm;
        this.eyeX.v -= ax * 0.5 * calm; this.eyeY.v -= ay * 0.3 * calm;
        if (Math.hypot(ax, ay) > 1.2) this.squash.v -= 1.3 * calm;
        if (step !== this.foot) {        // Fuß setzt auf
            this.foot = step;
            this.squash.v -= 1.5 * amp * calm;
            this.leanX.v += step * 0.55 * amp * calm;
            this.eyeY.v += 0.5 * amp * calm;
        }
        settle(this.leanX, dt, 150, 6.5, 0, 0.42);
        settle(this.leanY, dt, 150, 6.5, 0, 0.36);
        settle(this.squash, dt, 260, 8.5, 0, 0.3);
        settle(this.eyeX, dt, 330, 8, 0, 0.07);
        settle(this.eyeY, dt, 330, 8, 0, 0.06);
        // Spitze (Spross, Hut, Warenstapel) folgt weicher und später
        settle(this.tipX, dt, 85, 4.2, this.leanX.x * 1.5, 0.6);
        settle(this.tipY, dt, 85, 4.2, this.leanY.x * 1.5, 0.5);
        const k = 1 - Math.exp(-dt * 10);
        this.pushX += (this.wantX - this.pushX) * k; this.pushY += (this.wantY - this.pushY) * k;
        this.wantX = this.wantY = 0;
    }

    poke(dx = 0, dy = 0, power = 1) {
        this.squash.v -= 5 * power;
        this.leanX.v += dx * 4 * power; this.leanY.v += dy * 3 * power;
        this.eyeX.v += dx * 1.4 * power; this.eyeY.v -= 1.2 * power;
    }
}
