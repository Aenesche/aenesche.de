// Freiwilliger Bonus: eigenen Trailer ansehen, danach Belohnung.
// YouTube wird erst nach dem Tippen auf "Trailer starten" geladen.
import { el, icon } from './ui/dom.js';

const VIDEOS = ['uyxRNJERa14', 'y-I-yYs_-Tk'];
const MIN_WATCHED = 0.8;     // vorspulen zählt nicht als Ende
let api = null;
let last = -1;

function loadAPI() {
  if (window.YT?.Player) return Promise.resolve();
  if (api) return api;
  api = new Promise((ok, no) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); ok(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { s.remove(); no(new Error('YouTube nicht erreichbar')); };
    document.head.append(s);
    setTimeout(() => no(new Error('Zeitüberschreitung')), 12000);
  });
  api.catch(() => { api = null; });   // späterer Versuch bleibt möglich
  return api;
}

// reward: Text der Belohnung. onReward nur nach vollständigem Video, onClose immer.
export function openTrailer({ parent = document.body, reward, onStart, onReward, onClose }) {
  let player = null, open = true, earned = false, watched = 0, since = 0;

  const title = el('h2', '', 'Trailer ansehen');
  title.id = 'tr-title';
  const info = el('p', '', `Freiwillig: Schau einen kurzen Trailer von Aenesche bis zum Ende und erhalte ${reward}.`);
  const start = el('button', 'btn go', 'Trailer starten');
  const cover = el('div', 'tr-cover', icon('video', 56), start);
  const mount = el('div');
  const screen = el('div', 'tr-screen', mount, cover);
  const status = el('p', 'tr-status', 'Erst beim Start wird das Video von YouTube geladen.');
  status.setAttribute('role', 'status');
  const claim = el('button', 'btn go', 'Belohnung abholen');
  claim.hidden = true;
  const quit = el('button', 'btn', 'Nein danke');
  const box = el('div', 'dialog trailer', title, info, screen, status, el('div', 'row', quit, claim));
  const root = el('div', 'modal', box);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'tr-title');
  parent.append(root);
  start.focus({ preventScroll: true });

  function close() {
    if (!open) return;
    open = false;
    try { player?.destroy?.(); } catch { /* egal */ }
    root.remove();
    onClose?.();
  }
  function fail() {
    status.textContent = 'Der Trailer lässt sich gerade nicht laden. Versuche es später noch einmal.';
    cover.hidden = false;
    start.disabled = false;
    start.textContent = 'Noch einmal versuchen';
    quit.textContent = 'Schließen';
  }
  const pause = () => { if (since) { watched += (performance.now() - since) / 1000; since = 0; } };

  function state(e) {
    const S = window.YT.PlayerState;
    if (e.data === S.PLAYING) { if (!since) since = performance.now(); return; }
    pause();
    if (e.data !== S.ENDED || earned) return;
    const dur = e.target.getDuration?.() || 0;
    const rate = e.target.getPlaybackRate?.() || 1;
    if (watched * rate < dur * MIN_WATCHED) {
      status.textContent = 'Fast: Die Belohnung gibt es, wenn der Trailer ohne Vorspulen durchläuft.';
      watched = 0;
      return;
    }
    earned = true;
    status.textContent = 'Danke fürs Zuschauen!';
    claim.hidden = false;
    quit.hidden = true;
    claim.focus({ preventScroll: true });
  }

  start.onclick = async () => {
    start.disabled = true;
    status.textContent = 'Trailer wird geladen';
    onStart?.();
    try {
      await loadAPI();
      if (!open) return;
      last = last < 0 ? Math.floor(Math.random() * VIDEOS.length) : (last + 1) % VIDEOS.length;
      cover.hidden = true;
      if (player) { player.loadVideoById(VIDEOS[last]); return; }
      player = new window.YT.Player(mount, {
        width: '100%', height: '100%', videoId: VIDEOS[last],
        playerVars: { rel: 0, playsinline: 1 },
        events: {
          onReady: e => { status.textContent = 'Bis zum Ende ansehen, dann gibt es die Belohnung.'; e.target.playVideo(); },
          onStateChange: state,
          onError: fail,
        },
      });
    } catch { if (open) fail(); }
  };
  quit.onclick = close;
  claim.onclick = () => { if (earned) { earned = false; onReward?.(); close(); } };
  return { close };
}
