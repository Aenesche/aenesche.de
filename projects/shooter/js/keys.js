/* Tastenbelegung: jede Aktion hat eine Haupttaste (änderbar) und feste Zweittasten. */
import { BTN } from '../shared/const.js';

export const ACTIONS = [
  { id: 'fwd', name: 'Vorwärts', key: 'KeyW', also: ['ArrowUp'], move: 'u' },
  { id: 'left', name: 'Links', key: 'KeyA', also: ['ArrowLeft'], move: 'l' },
  { id: 'back', name: 'Rückwärts', key: 'KeyS', also: ['ArrowDown'], move: 'd' },
  { id: 'right', name: 'Rechts', key: 'KeyD', also: ['ArrowRight'], move: 'r' },
  { id: 'jump', name: 'Springen', key: 'Space', btn: BTN.JUMP },
  { id: 'crouch', name: 'Ducken, im Lauf rutschen', key: 'ShiftLeft', also: ['KeyC', 'ShiftRight', 'ControlLeft'], btn: BTN.CROUCH },
  { id: 'reload', name: 'Nachladen', key: 'KeyR', btn: BTN.RELOAD },
  { id: 'nade', name: 'Granate', key: 'KeyG', also: ['KeyQ'], btn: BTN.NADE },
  { id: 'ability', name: 'Fähigkeit', key: 'KeyE', btn: BTN.ABILITY },
  { id: 'ult', name: 'Ultimate', key: 'KeyX', btn: BTN.ULT },
  { id: 'use', name: 'Waffe aufheben', key: 'KeyF', btn: BTN.USE },
  { id: 'kit', name: 'Figur & Waffen', key: 'KeyB' },
  { id: 'score', name: 'Punktestand', key: 'Tab' },
];
export const FIXED = /^(Escape|F\d+|Digit[1-5]|Meta.*|Alt.*)$/;   // nicht belegbar

/* code -> Aktion. Selbst gewählte Tasten gehen vor Zweittasten. */
export function bindings(own) {
  const m = new Map();
  for (const a of ACTIONS) for (const c of a.also || []) m.set(c, a);
  for (const a of ACTIONS) if (!own[a.id]) m.set(a.key, a);
  for (const a of ACTIONS) if (own[a.id]) m.set(own[a.id], a);
  return m;
}
let layout = null;
navigator.keyboard?.getLayoutMap?.().then((l) => { layout = l; }).catch(() => {});
const NAMES = { Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift rechts', ControlLeft: 'Strg', ControlRight: 'Strg rechts', Tab: 'Tab', ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts', Enter: 'Enter', Backspace: 'Rück', CapsLock: 'Feststell' };
export const keyLabel = (c) => NAMES[c] || layout?.get(c)?.toUpperCase() || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const keyOf = (own, id) => own[id] || ACTIONS.find((a) => a.id === id).key;
