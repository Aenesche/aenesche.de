// ---------- CROSS-PLATFORM-REWARDS ----------
// Rewards aus und für die anderen Spiele. Logik und Texte liegen in /js/rewards.js.
const crossRewards = aeRewards.create("dronelab", () => supabaseClient);
const signalQueue = [];

const SIGNAL_ART = {
  pixels: "+--+--+\n|##|::|\n+--+--+\n|::|##|\n+--+--+",
  gems:   "  ____\n /\\  /\\\n/__\\/__\\\n\\  \\/  /\n \\_/\\_/",
  box:    " _____\n|=====|\n|--#--|\n|     |\n|_____|",
  part:   "(+) (+)\n  \\_/\n  [o]\n  / \\\n(+) (+)",
};

function rewardProgress(){
  return {
    drones: Object.values(state.owned).reduce((a, b) => a + (b || 0), 0),
    skins: THEMES.every(t => state.cosmetics.themesOwned[t.id]) ? 1 : 0,
    world: state.flags.newWorldUnlocked ? 1 : 0,
  };
}

function signalRow(r, earned){
  const { what, why, from, to } = aeRewards.text;
  const row = document.createElement("div"); row.className = "signal-row";
  const art = document.createElement("pre"); art.textContent = SIGNAL_ART[r.kind]; art.setAttribute("aria-hidden", "true");
  const info = document.createElement("div");
  const name = document.createElement("b"), sub = document.createElement("small");
  const part = !earned && PART_CATALOG[r.item];
  name.textContent = part ? part.name : what(r);
  if (part) { name.style.color = RARITIES[part.rarity].color; art.style.color = RARITIES[part.rarity].color; }
  sub.textContent = earned ? `wartet in ${to(r).name}` : `${part ? part.rarity + " " + part.type.toUpperCase() + " / " : ""}${from(r).name}: ${why(r)}`;
  info.append(name, sub); row.append(art, info);
  if (earned) {
    const a = document.createElement("a");
    a.href = to(r).url; a.textContent = "[ GO ]"; a.setAttribute("aria-label", "Zu " + to(r).name);
    row.append(a);
  }
  return row;
}

function nextSignal(){
  const s = signalQueue[0];
  if (!s) return;
  document.getElementById("signal-title").textContent = s.title;
  document.getElementById("signal-intro").textContent = s.intro;
  document.getElementById("signal-list").replaceChildren(...s.list.map(r => signalRow(r, s.earned)));
  const ok = document.getElementById("signal-ok");
  ok.textContent = s.ok;
  document.getElementById("signal-modal").style.display = "flex";
  ok.focus();
}
function queueSignal(s){ if (signalQueue.push(s) === 1) nextSignal(); }
function closeSignal(){
  document.getElementById("signal-modal").style.display = "none";
  signalQueue.shift(); nextSignal();
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && signalQueue.length) closeSignal(); });

function showEarnedSignals(list){
  if (!list.length) return;
  for (const r of list) log(`EXTERNAL REWARD: ${aeRewards.text.what(r)} -> ${aeRewards.text.to(r).name}`, "ok");
  queueSignal({ earned: true, title: "[ OUTGOING TRANSMISSION ]", intro: aeRewards.text.intro(list), list, ok: "ACKNOWLEDGE" });
}

async function checkRewards(){
  const progress = rewardProgress();
  if (crossRewards.due(progress)) showEarnedSignals(await crossRewards.check(progress));
}

async function claimRewards(){
  const list = await crossRewards.claim();
  for (const r of list) {
    const part = PART_CATALOG[r.item];
    if (!part) continue;
    state.newWorld.inventory.push({ id: "gift_" + r.id, catalogId: r.item, type: part.type, name: part.name, rarity: part.rarity });
    log(`PART RECEIVED: ${part.name}`, "ok");
  }
  if (!list.length) return;
  saveToServer(); renderNewWorld();
  const intro = state.flags.newWorldUnlocked ? "Fracht aus einem anderen Spiel. Liegt in deinem Inventory."
    : "Fracht aus einem anderen Spiel. Liegt in deinem Inventory, sobald du die New World freischaltest.";
  queueSignal({ title: "[ INCOMING TRANSMISSION ]", intro, list, ok: "STORE CARGO" });
}

async function startRewards(){
  await checkRewards();
  await claimRewards();
  setInterval(checkRewards, 2000); // fragt den Server nur, wenn ein Ziel erreicht ist
}
let rewardsHiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) rewardsHiddenAt = Date.now();
  else if (state && rewardsHiddenAt && Date.now() - rewardsHiddenAt > 20000) claimRewards();
});
