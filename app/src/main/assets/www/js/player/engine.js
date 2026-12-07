/* El sonido lo hace el reproductor nativo de Android; aquí solo se le dan órdenes y se refleja su estado.
   También vive aquí el "cerebro" del DJ: analiza, elige la siguiente y prepara la mezcla. */
(() => {
  const S = MV.store, st = S.state;
  const send = o => window.AndroidBridge && AndroidBridge.command(JSON.stringify(o));
  st.dj = null; st.sleepAt = 0;
  let at = 0, native = { decks: [{}, {}], active: 0, cross: 0 }, mixing = false;

  const options = () => send({ c: 'options', repeat: st.repeat, shuffle: st.shuffle, dj: st.dj || '', fade: st.fade, volume: st.volume, muted: st.muted, eq: st.eq, voice: st.dj === 'ai' && st.djVoice });

  /* ---------- análisis guardado ---------- */
  const ANA = 'musicv.ana';
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(ANA)) || {}; } catch {}
  const busy = new Set();
  let chain = Promise.resolve();
  function analyze(id) {
    const t = S.track(id);
    if (!t) return Promise.resolve(null);
    if (id in cache) return Promise.resolve(cache[id]);
    if (busy.has(id)) return chain.then(() => cache[id] || null);
    if (t.duration > 720) return Promise.resolve(cache[id] = false);
    busy.add(id);
    return (chain = chain.then(async () => {
      let a = false;
      try {
        const r = await fetch('audio/' + id);
        if (r.ok) a = await MV.analysis.analyze(await r.blob()) || false;
      } catch {}
      if (a) { a.bars = a.bars.map(v => Math.round(v * 100) / 100); a.loud = a.loud.map(v => Math.round(v * 1000) / 1000); }
      cache[id] = a; busy.delete(id);
      try {
        const keys = Object.keys(cache); keys.slice(0, Math.max(0, keys.length - 300)).forEach(k => delete cache[k]);
        localStorage.setItem(ANA, JSON.stringify(cache));
      } catch {}
      return a;
    }));
  }

  /* ---------- elegir como un DJ ---------- */
  const CAMELOT_MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1], CAMELOT_MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];
  const camelot = k => k == null ? '—' : k >= 12 ? CAMELOT_MIN[k % 12] + 'A' : CAMELOT_MAJ[k % 12] + 'B';
  function score(cur, a, b, t) {
    if (!a || !b) return .2;
    let m = Infinity;
    for (const k of [1, 2, .5]) m = Math.min(m, Math.abs(Math.log(a.bpm / (b.bpm * k))));
    const tempo = Math.max(0, 1 - m / .12), harmony = MV.analysis.keyCompat(a.key, b.key);
    const step = (b.med - a.med) / (a.med || 1), want = (st.energy || 0) * .25;
    const energy = Math.max(0, 1 - Math.abs(step - want) * 1.5) + (st.energy ? Math.sign(st.energy) * Math.sign(b.bpm - a.bpm) * .25 : 0);
    return tempo * .45 + harmony * .3 + energy * .25 - (t.artist === cur.artist ? .08 : 0);
  }
  /* Ordena las canciones ya analizadas según lo bien que mezclan con la actual */
  function matches(id, n = 5) {
    const cur = S.track(id), a = cache[id];
    if (!cur || !a) return [];
    return st.tracks.filter(t => t.id !== id && cache[t.id]).map(t => ({ t, a: cache[t.id], s: score(cur, a, cache[t.id], t) })).sort((x, y) => y.s - x.s).slice(0, n);
  }
  const pick = list => list[Math.floor(Math.random() * list.length)];

  let planned = { from: null, to: null, plan: null }, planning = null;
  /* El DJ habla una sola vez, al empezar: presenta el set. Después las canciones corren seguidas, sin anunciarlas. */
  let djSet = [], djPlayed = new Set();
  const plain = x => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const GENRES = { reggaeton: 'Reggaetón', salsa: 'Salsa', cumbia: 'Cumbia', bachata: 'Bachata', merengue: 'Merengue', pop: 'Pop', rock: 'Rock', trap: 'Trap', hip: 'Hip hop', rap: 'Rap', electronic: 'Electrónica', dance: 'Dance', latin: 'Latina', urbano: 'Urbano', salsa2: 'Salsa' };
  function topGenre() {
    const count = {};
    for (const t of st.tracks) { const g = plain(t.genre); if (g && !/^\d+$/.test(g) && g !== 'unknown' && g !== 'other') count[g] = (count[g] || 0) + 1; }
    const best = Object.entries(count).sort((x, y) => y[1] - x[1])[0];
    return best ? { key: best[0], name: GENRES[best[0].split(' ')[0]] || best[0].replace(/^./, c => c.toUpperCase()), n: best[1] } : null;
  }
  function newSet() {
    const cur = S.current(), g = topGenre();
    let pool = st.tracks.filter(t => !cur || t.id !== cur.id);
    const same = g ? pool.filter(t => plain(t.genre) === g.key) : [];
    if (same.length >= 8) pool = same;
    djSet = [...(cur ? [cur.id] : []), ...pool.map(t => t.id).sort(() => Math.random() - .5)].slice(0, 18);
    djPlayed = new Set(cur ? [cur.id] : []);
    return g && same.length >= 8 ? g.name : '';
  }
  const intro = (n, genre) => `¡Acá damos pura fiesta y puro party, ya tú sabes! Acá tenemos las mejores ${n} canciones que tienes en tu top.${genre ? ' ' + genre + '.' : ''} ¡Comenzamos con esta canción y seguimos con las demás joyitas!`;
  async function prepare(force) {
    const from = st.currentId;
    if (st.dj !== 'ai' || !from || (!force && (planned.from === from || planning === from))) return;
    planning = from;
    const a = await analyze(from);
    const recent = new Set(st.history.slice(0, Math.min(30, Math.floor(st.queue.length / 2))));
    if (!djSet.length) newSet();
    djPlayed.add(from);
    let pool = djSet.filter(id => !djPlayed.has(id) && S.track(id));
    if (!pool.length) { newSet(); pool = djSet.filter(id => id !== from && S.track(id)); }   /* nuevo set, sin repetir el saludo */
    if (!pool.length) pool = st.queue.filter(id => id !== from);
    /* analiza unas pocas candidatas nuevas cada vez; las ya analizadas compiten todas */
    for (const id of pool.filter(id => !(id in cache)).sort(() => Math.random() - .5).slice(0, 3)) {
      await analyze(id);
      if (st.currentId !== from || st.dj !== 'ai') { planning = null; return; }
    }
    planning = null;
    if (st.currentId !== from || st.dj !== 'ai' || !pool.length) return;
    const cur = S.track(from);
    const ranked = pool.filter(id => cache[id]).map(id => ({ id, s: score(cur, a, cache[id], S.track(id)) + Math.random() * .08 })).sort((x, y) => y.s - x.s);
    const to = ranked.length ? ranked[0].id : pick(pool), b = cache[to], t = S.track(to);
    const len = Math.min(st.fade, Math.max(2, (st.duration || cur.duration) / 4));
    let plan = null;
    if (a && b) {
      plan = MV.analysis.plan(a, b, st.time, { style: st.aiStyle });
      if (!plan.mid) { const limit = a.duration - len - .5; plan.exitAt = Math.max(st.time + 2, [...a.bars].reverse().find(v => v <= limit) ?? limit); }
      plan.len = len;
      plan.rate = Math.min(1.06, Math.max(.94, plan.rate));
    }
    const fallback = { exitAt: Math.max(st.time + 2, (st.duration || cur.duration) - len - .5), cue: 0, rate: 1, len, text: 'Fundido suave' };
    planned = { from, to, plan: plan || fallback };
    const p = planned.plan;
    send({ c: 'plan', from, to, exitAt: p.exitAt, cue: p.cue, rate: p.rate, len: p.len, say: '' });
  }

  /* ---------- órdenes ---------- */
  const E = MV.engine = {
    BANDS: [60, 230, 910, 3600, 14000],
    analyze, matches, camelot, ana: id => cache[id],
    /* posición estimada entre dos avisos del reproductor, para que la letra avance suave */
    audio: {
      get currentTime() { return st.playing ? Math.min(st.duration || 1e9, st.time + (performance.now() - at) / 1000) : st.time; },
      get paused() { return !st.playing; },
      pause() { send({ c: 'pause' }); }
    },
    get active() { return native.active; },
    get cross() { return native.cross; },
    get decks() { return native.decks; },
    get mixing() { return mixing; },
    get nextId() { if (st.dj === 'ai' && planned.from === st.currentId) return planned.to; const q = st.queue, i = q.indexOf(st.currentId); return st.shuffle ? null : q[(i + 1) % q.length]; },
    syncQueue() { send({ c: 'queue', ids: st.queue }); },
    load(id, play = false) { if (!S.track(id)) return; send({ c: 'load', id, play }); at = performance.now(); S.set({ currentId: id, time: 0, duration: S.track(id).duration }); },
    play(id) {
      if (!id) return send(st.currentId ? { c: 'play' } : { c: 'load', id: st.queue[0], play: true });
      if (!st.queue.includes(id)) S.set({ queue: [...st.queue, id] });
      E.syncQueue();
      if (id === st.currentId) send({ c: 'play' }); else E.load(id, true);
    },
    toggle: () => send({ c: 'toggle' }),
    next: () => send({ c: 'next' }),
    prev: () => send({ c: 'prev' }),
    seek(s) { send({ c: 'seek', s }); at = performance.now(); S.set({ time: s }); },
    volume(v, muted = false) { S.set({ volume: v, muted }); },
    eq(values) { S.set({ eq: values }); },
    djMode(mode) {
      if (mode === st.dj) return;
      planned = { from: null, to: null, plan: null };
      S.set({ dj: mode });
      if (mode === 'ai') {
        const genre = newSet(), n = djSet.length;
        if (st.djVoice) setTimeout(() => st.dj === 'ai' && send({ c: 'say', text: intro(n, genre) }), 500);
      }
    },
    mixNow() { send({ c: 'mixNow' }); },
    replan() { prepare(true); },
    ai: { get plan() { return planned.from === st.currentId ? planned : null; } },
    say: text => send({ c: 'say', text }),
    deckLoad: (n, id) => send({ c: 'deckLoad', n, id }),
    deckToggle: n => send({ c: 'deckToggle', n }),
    deck: (n, values) => send({ c: 'deck', n, ...values }),
    setCross(x) { native.cross = x; send({ c: 'cross', x }); },
    /* Aviso del reproductor nativo */
    apply(e) {
      native = e; at = performance.now(); mixing = !!e.mixing; E.voiceStatus = e.voice;
      const patch = {};
      if (e.id && S.track(e.id)) {
        if (e.id !== st.currentId) { patch.currentId = e.id; patch.history = [e.id, ...st.history.filter(x => x !== e.id)].slice(0, 50); }
        else if (e.playing && st.history[0] !== e.id) patch.history = [e.id, ...st.history.filter(x => x !== e.id)].slice(0, 50);
        if (e.duration && e.duration !== st.duration) patch.duration = e.duration;
        patch.time = e.time;
      }
      if (e.playing !== st.playing) patch.playing = e.playing;
      if (e.sleepAt !== st.sleepAt) patch.sleepAt = e.sleepAt;
      S.set(patch);
    }
  };

  MV.sleep = { set(min) { send({ c: 'sleep', min }); MV.toast(min ? `La música se apagará en ${min} min` : 'Temporizador apagado'); } };

  S.on((s, c) => {
    if (['repeat', 'shuffle', 'dj', 'fade', 'volume', 'muted', 'eq', 'djVoice'].some(k => k in c)) options();
    if ('queue' in c) E.syncQueue();
    if ('currentId' in c || 'dj' in c) setTimeout(() => prepare(), 300);
  });
  E.sendOptions = options;
})();
