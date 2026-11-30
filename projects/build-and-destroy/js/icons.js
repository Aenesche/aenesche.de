import * as THREE from './three.js';
import { ITEMS } from './data.js';
import { itemGeometry, itemMaterial } from './items.js';

// Einmalig kleine Bilder aller Items rendern (für Hotbar und Inventar)
let icons = null;
export function getIcons() {
  if (icons) return icons;
  icons = {};
  try {
    const size = 96;
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setSize(size, size); r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf0f4ff, 0x5a4a35, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.position.set(2, 3, 2); scene.add(sun);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    for (const type of Object.keys(ITEMS)) {
      const g = itemGeometry(type);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, itemMaterial);
      m.position.copy(g.boundingSphere.center).negate();
      const holder = new THREE.Group(); holder.add(m);
      // Werkzeuge schräg, flache Dinge leicht von oben
      if (ITEMS[type].tool) holder.rotation.set(0, 0, -0.7);
      else if (type === 'crossbow' || type === 'bolt') holder.rotation.set(0, 0.9, 0);
      scene.add(holder);
      const d = g.boundingSphere.radius / Math.sin(15 * Math.PI / 180) * 1.05;
      cam.position.set(0.55, 0.5, 0.67).normalize().multiplyScalar(d);
      cam.lookAt(0, 0, 0);
      r.render(scene, cam);
      icons[type] = r.domElement.toDataURL('image/png');
      scene.remove(holder);
    }
    r.dispose(); r.forceContextLoss?.();
  } catch { /* ohne Bilder geht es auch: dann nur Text */ }
  return icons;
}
