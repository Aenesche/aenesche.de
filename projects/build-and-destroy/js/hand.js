import * as THREE from './three.js';
import { itemGeometry, itemMaterial } from './items.js';
import { ITEMS } from './data.js';

// Ego-Ansicht: Arm + gehaltenes Item, in eigener Szene über das Bild gezeichnet (steckt nie in Wänden)
export function createHand() {
  const scene = new THREE.Scene();
  const root = new THREE.Group(); scene.add(root);
  root.add(new THREE.HemisphereLight(0xe6efff, 0x6a5540, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(0.6, 1.2, 0.4); root.add(sun);

  const anchor = new THREE.Group(); anchor.position.set(0.34, -0.33, -0.64); root.add(anchor);
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.8, flatShading: true });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x3d4f6b, roughness: 0.9, flatShading: true });
  const arm = new THREE.Group(); anchor.add(arm);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.4), sleeve); fore.position.set(0.03, -0.05, 0.22); arm.add(fore);
  const fist = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.085), skin); fist.position.set(0.0, -0.02, 0.0); arm.add(fist);
  const holder = new THREE.Group(); anchor.add(holder);
  let itemMesh = null, curType = undefined;

  // Haltung je Item: Position/Drehung im Griff, Größe
  function pose(type) {
    const it = ITEMS[type] || {};
    if (it.place) return { p: [0, 0.06, -0.05], r: [0.25, 0.6, 0], s: 0.42 };
    if (it.tool) return { p: [0, 0.1, -0.02], r: [-0.5, 0.2, 0.3], s: 0.7 };
    if (type === 'crossbow') return { p: [-0.04, 0.03, -0.1], r: [0.05, 0.12, 0], s: 0.8 };
    if (type === 'bolt') return { p: [0, 0.03, -0.12], r: [0.1, 0.2, 0], s: 1 };
    if (type === 'wood') return { p: [0, 0.04, -0.02], r: [0.2, 0.5, 0.1], s: 0.75 };
    if (type === 'ball') return { p: [0, 0.07, -0.04], r: [0, 0, 0], s: 0.45 };
    return { p: [0, 0.05, -0.03], r: [0.3, 0.4, 0], s: 0.55 };
  }

  let bobT = 0, swingT = 0;
  function update(dt, camera, s) {
    root.position.copy(camera.position);
    root.quaternion.copy(camera.quaternion);
    root.visible = s.visible;
    if (!s.visible) return;
    if (s.type !== curType) {
      curType = s.type;
      if (itemMesh) { holder.remove(itemMesh); itemMesh = null; }
      if (s.type) {
        itemMesh = new THREE.Mesh(itemGeometry(s.type), itemMaterial);
        const ps = pose(s.type);
        itemMesh.position.set(...ps.p); itemMesh.rotation.set(...ps.r); itemMesh.scale.setScalar(ps.s);
        holder.add(itemMesh);
      }
      swingT = 0;
      anchor.position.y = -0.5;   // kurz von unten reinschwingen beim Wechseln
    }
    // Laufen: leichtes Wippen
    bobT += dt * (s.moving ? (s.sprint ? 12 : 8.5) : 0);
    const bx = Math.sin(bobT) * 0.014, by = Math.abs(Math.cos(bobT)) * 0.016;
    // Abbauen: Schlagbewegung
    if (s.mining) swingT += dt * 9; else swingT = 0;
    const swing = s.mining ? Math.max(0, Math.sin(swingT)) : 0;
    // Werfen: aufladen = nach hinten ziehen, loslassen = nach vorne
    const pull = s.charging ? s.charge : 0;
    const thrust = s.throwAnim;
    const recoil = s.recoil;

    const tx = 0.34 + bx - pull * 0.05, ty = -0.33 + by + pull * 0.08 - swing * 0.03, tz = -0.64 + pull * 0.14 - thrust * 0.2 + recoil * 0.08;
    anchor.position.x += (tx - anchor.position.x) * Math.min(1, dt * 14);
    anchor.position.y += (ty - anchor.position.y) * Math.min(1, dt * 10);
    anchor.position.z += (tz - anchor.position.z) * Math.min(1, dt * 14);
    anchor.rotation.x = -swing * 1.0 + pull * 0.5 - thrust * 0.6 + recoil * 0.25;
    anchor.rotation.z = swing * 0.2;
    arm.visible = s.type !== 'crossbow';
  }

  function render(renderer, camera) {
    if (!root.visible) return;
    renderer.clearDepth();
    renderer.render(scene, camera);
  }

  return { update, render };
}
