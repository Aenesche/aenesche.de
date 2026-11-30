import * as THREE from './three.js';

// Alles, was über dem 3D-Bild liegt
export function createHud() {
  const $ = id => document.getElementById(id);
  const cache = new Map();
  const set = (id, v, prop = 'textContent') => { const k = id + prop; if (cache.get(k) !== v) { cache.set(k, v); $(id)[prop] = v; } };
  const floats = [];
  const _v = new THREE.Vector3();
  let toastT = 0;

  function hotbar(items, selected) {
    const key = JSON.stringify([items, selected]);
    if (cache.get('hotbar') === key) return;
    cache.set('hotbar', key);
    const bar = $('hotbar');
    bar.replaceChildren(...items.map((it, i) => {
      const el = document.createElement('div');
      el.className = 'slot' + (i === selected ? ' on' : '') + (it.disabled ? ' off' : '');
      const k = document.createElement('span'); k.className = 'k'; k.textContent = it.key;
      if (it.icon) { const img = document.createElement('img'); img.className = 'ic'; img.src = it.icon; img.alt = ''; el.append(img); el.classList.add('has-ic'); }
      const n = document.createElement('span'); n.className = 'n'; n.textContent = it.name;
      const s = document.createElement('span'); s.className = 's'; s.textContent = it.sub;
      el.append(k, n, s);
      return el;
    }));
  }

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg; el.classList.add('show'); toastT = 2.6;
  }

  function floatText(pos, text, color) {
    const el = document.createElement('div');
    el.className = 'float'; el.textContent = text; el.style.color = color;
    $('floats').append(el);
    floats.push({ el, pos: pos.clone(), t: 0 });
  }

  function update(dt, camera) {
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
    const w = innerWidth, h = innerHeight;
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      _v.copy(f.pos); _v.y += f.t * 1.2; _v.project(camera);
      const vis = _v.z < 1 && f.t < 1.1;
      f.el.style.opacity = vis ? String(1 - Math.max(0, f.t - 0.6) / 0.5) : '0';
      f.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w}px, ${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      if (f.t > 1.1) { f.el.remove(); floats.splice(i, 1); }
    }
  }

  function end(title, sub) {
    $('banner').hidden = false;
    $('bannerTitle').textContent = title;
    $('bannerSub').textContent = sub;
    document.exitPointerLock?.();
  }
  const victory = s => end('Kern zerstört - Sieg', `${s.throws} Würfe, ${s.hits} Treffer, ${s.damage} Schaden, ${s.coins} Münzen verdient`);

  return { set, hotbar, toast, floatText, update, victory, end, el: $ };
}
