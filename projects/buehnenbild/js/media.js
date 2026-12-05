// Medien (Bilder/Videos) für Screens. Hochgeladene Dateien liegen lokal in IndexedDB,
// im Projekt steht nur "idb:<key>". URLs werden direkt geladen.
import * as THREE from 'three';

const DB = 'buehnenbild', STORE = 'media';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function req(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const tx = d.transaction(STORE, mode);
    const r = fn(tx.objectStore(STORE));
    tx.oncomplete = () => res(r && r.result);
    tx.onerror = () => rej(tx.error);
  }));
}
export const putBlob = (key, blob) => req('readwrite', s => s.put(blob, key));
export const getBlob = key => req('readonly', s => s.get(key));

export async function storeFile(file) {
  const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  await putBlob(key, file);
  return { src: 'idb:' + key, type: file.type.startsWith('video') ? 'video' : 'image', name: file.name };
}

export function guessType(url) {
  return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) ? 'video' : 'image';
}

// Für Export: alle verwendeten idb-Medien als dataURL
export async function exportMedia(srcs) {
  const out = {};
  for (const src of srcs) {
    if (!src.startsWith('idb:')) continue;
    const blob = await getBlob(src.slice(4));
    if (!blob) continue;
    out[src] = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  }
  return out;
}
export async function importMedia(map) {
  for (const [src, dataUrl] of Object.entries(map || {})) {
    const blob = await (await fetch(dataUrl)).blob();
    await putBlob(src.slice(4), blob);
    cache.delete(src);
  }
}

const cache = new Map();
export const videos = new Set();

export function loadMedia(src, type) {
  if (cache.has(src)) return cache.get(src);
  const p = (async () => {
    let url = src;
    if (src.startsWith('idb:')) {
      const blob = await getBlob(src.slice(4));
      if (!blob) throw new Error('Datei nicht mehr im Browser gespeichert');
      url = URL.createObjectURL(blob);
      type = blob.type.startsWith('video') ? 'video' : 'image';
    }
    if (type === 'video') {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.loop = true; v.muted = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('playsinline', '');
      v.src = url;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('Video lädt nicht')); });
      v.play().catch(() => {});
      videos.add(v);
      const tex = new THREE.VideoTexture(v);
      tex.colorSpace = THREE.SRGBColorSpace;
      return { tex, aspect: v.videoWidth / v.videoHeight };
    }
    const tex = await new THREE.TextureLoader().setCrossOrigin('anonymous').loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { tex, aspect: tex.image.width / tex.image.height };
  })();
  p.catch(() => cache.delete(src));
  cache.set(src, p);
  return p;
}

// iOS/Safari: Videos erst nach Nutzer-Geste abspielen
export function kickVideos() { videos.forEach(v => { if (v.paused) v.play().catch(() => {}); }); }
