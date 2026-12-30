/* Spielmodi. Ein Modus ist nur ein Satz Regeln, die Arena kennt keine Sonderfälle
   nach Namen. "custom" schickt eigene Regeln mit, cleanRules() macht sie gültig. */
import { WEAPONS } from './const.js';

/* teams: 0 = jeder gegen jeden, 2 = zwei Teams
   size: Plätze insgesamt (teams 0) oder je Team (teams 2)
   weapons: loadout = eigene Ausrüstung, random = eine Zufallswaffe, map = Waffen liegen herum, Munition ist knapp
   flow: respawn = sofort wieder rein, rounds = ein Leben pro Runde
   goal: respawn: Abschüsse bis zum Sieg, rounds: gewonnene Runden bis zum Sieg
   time: Minuten (respawn: ganze Partie, rounds: eine Runde)
   bots: freie Plätze mit Bots füllen, skill: 0 leicht, 1 normal, 2 schwer
   abilities: Fähigkeiten und Ultimates an, map: small = nur die Mitte, big = ganzes Viertel */
const R = (o) => ({ teams: 0, size: 12, weapons: 'loadout', flow: 'respawn', goal: 25, time: 6, bots: true, skill: 1, abilities: true, map: 'big', ...o });

export const MODES = [
  { id: 'ffa', name: 'Jeder gegen jeden', info: 'Eigene Ausrüstung, sofort wieder rein.', rules: R({ size: 14, goal: 30 }) },
  { id: 'tdm', name: 'Team-Abriss', info: '5 gegen 5. Das Team mit mehr Abschüssen gewinnt.', rules: R({ teams: 2, size: 5, goal: 50, time: 8 }) },
  { id: 'duo', name: '2 gegen 2', info: 'Ein Leben pro Runde. Wer 5 Runden holt, gewinnt.', rules: R({ teams: 2, size: 2, flow: 'rounds', goal: 5, time: 2, map: 'small' }) },
  { id: 'duel', name: 'Duell', info: '1 gegen 1 ohne Bots. Jede Runde eine andere Waffe, für beide dieselbe.', rules: R({ teams: 2, size: 1, weapons: 'random', flow: 'rounds', goal: 5, time: 2, bots: false, map: 'small', abilities: false }) },
  { id: 'lotto', name: 'Waffen-Lotto', info: 'Jedes Leben eine zufällige Waffe, und nur die.', rules: R({ weapons: 'random', goal: 25 }) },
  { id: 'scrap', name: 'Schrottplatz', info: 'Waffen liegen herum, Munition ist knapp. Wer zuletzt steht, holt die Runde.', rules: R({ size: 10, weapons: 'map', flow: 'rounds', goal: 3, time: 3 }) },
];
export const CUSTOM = { id: 'custom', name: 'Eigenes Spiel', info: 'Alles selbst einstellen und Freunde per Code einladen.', rules: R({}) };
export const CHAOS = { id: 'chaos', name: 'Stresstest', info: 'Hunderte Bots, bis der Server schwitzt.', rules: R({ size: 64, goal: 0, time: 5 }) };
export const modeOf = (id) => MODES.find((m) => m.id === id) || (id === 'custom' ? CUSTOM : id === 'chaos' ? CHAOS : null);

export const TEAMS = [{ name: 'Orange', color: 0xffa21a, css: '#ffa21a' }, { name: 'Blau', color: 0x3f9bff, css: '#3f9bff' }];
export const LIMITS = { sizeFfa: [2, 16], sizeTeam: [1, 8], goalKills: [5, 100], goalRounds: [1, 10], time: [1, 15] };

const int = (v, [a, b], d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : d);
const one = (v, l, d) => (l.includes(v) ? v : d);
/* Macht aus beliebigen Daten gültige Regeln */
export function cleanRules(o) {
  const d = CUSTOM.rules; o = o && typeof o === 'object' ? o : d;
  const teams = o.teams === 2 ? 2 : 0, flow = one(o.flow, ['respawn', 'rounds'], d.flow);
  return {
    teams, flow, size: int(o.size, teams ? LIMITS.sizeTeam : LIMITS.sizeFfa, teams ? 4 : d.size),
    weapons: one(o.weapons, ['loadout', 'random', 'map'], d.weapons),
    goal: int(o.goal, flow === 'rounds' ? LIMITS.goalRounds : LIMITS.goalKills, flow === 'rounds' ? 5 : 25), time: int(o.time, LIMITS.time, 5),
    bots: o.bots !== false, skill: int(o.skill, [0, 2], 1), abilities: o.abilities !== false, map: one(o.map, ['small', 'big'], 'big'),
  };
}
export const slotsOf = (r) => (r.teams ? r.teams * r.size : r.size);

/* Waffen auf der Karte: Gewicht beim Auslosen und Reserve-Munition beim Aufheben.
   Den Presslufthammer hat dort jeder von Anfang an (Platz 0, unendlich). */
export const HAMMER = WEAPONS.findIndex((w) => w.id === 'hammer');
export const LOOT = [
  { w: 0, weight: 5, reserve: 60 }, { w: 1, weight: 4, reserve: 12 }, { w: 2, weight: 2, reserve: 10 }, { w: 3, weight: 2, reserve: 3 },
  { w: 4, weight: 5, reserve: 84 }, { w: 5, weight: 4, reserve: 18 }, { w: 6, weight: 3, reserve: 10 }, { w: 8, weight: 2, reserve: 2 },
];
