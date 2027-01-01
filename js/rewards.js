/* ============================================================
   aenesche.de - Cross-Platform-Rewards

   Wer in einem Spiel etwas schafft, bekommt ab und zu etwas für ein
   anderes. Alles hängt am globalen Login. Was es wofür gibt, steht in
   der Supabase-Tabelle cross_milestones, jeder Meilenstein zählt
   einmal pro Account. Popups baut jedes Spiel selbst.

   const r = aeRewards.create('place', () => window.sbClient);
   await r.check({ pixels: 21 })  -> neu verdiente Rewards
   r.due({ pixels: 21 })          -> lohnt sich check() gerade?
   await r.claim()                -> holt ab, was hier wartet
   ============================================================ */
(function () {
  const GAMES = {
    place: { name: 'Place', url: '/projects/place/' },
    weedle3: { name: 'Weedle 3.0', url: '/projects/weedle/weedle3/' },
    bruchbude: { name: 'Bruchbude', url: '/projects/shooter/' },
    dronelab: { name: 'AI Drone Lab', url: '/updatedgame/' },
  };
  const WHAT = {
    pixels: (n) => `${n} Gratis-Pixel`,
    gems: (n) => `${n} Edelsteine`,
    box: (n) => (n > 1 ? `${n} Skin-Kisten` : 'Skin-Kiste'),
    part: () => 'Seltenes Drohnenteil',
  };
  const WHY = {
    pixels: (n) => `${n} gesetzte Pixel`,
    shops: (n) => `${n} geschaffte Läden`,
    kills: (n) => `${n} Abschüsse`,
    heads: (n) => `${n} Kopftreffer`,
    drones: (n) => `deine ersten ${n} Drohnen`,
    world: () => 'die freigeschaltete New World',
    skins: () => 'alle freigeschalteten Skins',
  };

  /* Texte für die Popups */
  const text = {
    what: (r) => WHAT[r.kind](r.amount),
    why: (r) => WHY[r.metric](r.need),
    from: (r) => GAMES[r.source],
    to: (r) => GAMES[r.target],
    // Ein Satz über eine ganze Liste frisch verdienter Rewards
    intro: (list) => (list.some((r) => r.loyal)
      ? `Weil du zur treuen Playerbase von ${GAMES[list[0].source].name} gehörst, gibt es das nachträglich.`
      : `Für ${list.map(text.why).join(' und ')}.`),
  };

  function create(game, getClient) {
    let open = null, busy = false, retryAt = 0;
    async function call(name, args) {
      try {
        const { data, error } = await getClient().rpc(name, args);
        if (error) throw error;
        return data;
      } catch (e) { console.warn('Rewards:', e.message || e); return null; }
    }
    return {
      due: (progress) => !busy && Date.now() > retryAt && (!open || open.some((m) => progress[m.metric] >= m.need)),
      async check(progress) {
        if (busy) return [];
        busy = true;
        const data = await call('rewards_check', { p_game: game, p_progress: progress });
        busy = false;
        if (data) open = data.open; else retryAt = Date.now() + 60000;
        return (data && data.earned) || [];
      },
      claim: async () => (await call('rewards_claim', { p_game: game })) || [],
      reset() { open = null; retryAt = 0; },   // nach einem Kontowechsel
    };
  }

  window.aeRewards = { create, text };
})();
