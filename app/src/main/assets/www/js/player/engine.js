/* Un solo motor: dos canales (deck A y B) hacia un mismo máster con ecualizador. */
(() => {
  const S = MV.store, st = S.state;
  const BANDS = [60, 230, 910, 3600, 14000];
  const urls = new Map();
  const ch = [0, 1].map(() => ({ audio: new Audio(), id: null, vol: 1, eq: [0, 0, 0] }));
  let ctx, master, echo, filters, analyser, A = 0, played = new Set(), back = [], fading = null, queued = null, cross = 0;
  st.dj = null; st.fade = 6;
  let ai = { from: null, to: null, plan: null }, aiTimer = null, rateBack = null;
  const on = () => ch[A];

  function graph() {
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext({ latencyHint: 'playback' });
    master = ctx.createGain();
    filters = BANDS.map((hz, i) => { const f = ctx.createBiquadFilter(); f.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking'; f.frequency.value = hz; f.Q.value = 1; f.gain.value = st.eq[i]; return f; });
    analyser = ctx.createAnalyser(); analyser.fftSize = 256;
    [master, ...filters, analyser, ctx.destination].reduce((a, b) => (a.connect(b), b));
    /* bus de eco para las mezclas de la IA */
    const eIn = ctx.createGain(), delay = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), eOut = ctx.createGain();
    delay.delayTime.value = .35; fb.gain.value = .5; lp.type = 'lowpass'; lp.frequency.value = 2800; eOut.gain.value = .85;
    eIn.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(eOut); eOut.connect(master);
    echo = { delay };
    ch.forEach((c, n) => {
      c.tone = [['lowshelf', 200], ['peaking', 1000], ['highshelf', 4000]].map(([type, hz], i) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.gain.value = c.eq[i]; return f; });
      c.hp = ctx.createBiquadFilter(); c.hp.type = 'highpass'; c.hp.frequency.value = 10; c.hp.Q.value = .7;
      c.gain = ctx.createGain(); c.send = ctx.createGain(); c.send.gain.value = 0;
      [ctx.createMediaElementSource(c.audio), ...c.tone, c.hp, c.gain, master].reduce((a, b) => (a.connect(b), b));
      c.hp.connect(c.send); c.send.connect(eIn);
    });
  }
  const synths = new Map();
  const blobOf = t => t.blob || (synths.has(t.id) ? synths.get(t.id) : (synths.set(t.id, MV.synth(t.demo.root, t.demo.bpm)), synths.get(t.id)));
  function url(t) {
    if (!urls.has(t.id)) urls.set(t.id, URL.createObjectURL(blobOf(t)));
    return urls.get(t.id);
  }
  function resetFx(n) {
    const c = ch[n]; if (!c.hp) return;
    [0, 1, 2].forEach(i => { c.eq[i] = st.dj === 'manual' ? c.eq[i] : 0; c.tone[i].gain.value = c.eq[i]; });
    c.hp.frequency.value = 10; c.send.gain.value = 0;
  }
  const smooth = (param, v) => param.setTargetAtTime(v, ctx.currentTime, .03);
  function put(n, id) { ch[n].id = id; ch[n].audio.src = url(S.track(id)); }
  const level = (n, v) => { if (ch[n].gain) ch[n].gain.gain.value = v; };
  const start = async c => { graph(); try { await c.audio.play(); } catch (e) { if (e.name !== 'AbortError') MV.toast('No se pudo reproducir este archivo.'); } };

  function stopFade() {
    if (!fading) return;
    clearInterval(fading); fading = null; E.aiMixing = false;
    ch[1 - A].audio.pause(); level(1 - A, 1); level(A, 1);
    if (st.dj !== 'manual') { resetFx(0); resetFx(1); }
  }
  function show() {
    const c = on(), t = S.track(c.id); if (!t) return;
    played.add(c.id);
    S.set({ currentId: c.id, time: c.audio.currentTime, duration: t.duration || c.audio.duration || 0, playing: !c.audio.paused });
  }
  function remember(id) { S.set({ history: [id, ...st.history.filter(x => x !== id)].slice(0, 50) }); }
  function load(id) {
    if (!S.track(id)) return;
    stopFade(); queued = null; clearInterval(rateBack);
    ch[1 - A].audio.pause(); on().audio.playbackRate = 1; level(A, 1);
    put(A, id); S.set({ currentId: id, time: 0, duration: S.track(id).duration || 0 });
  }
  async function resume() { if (st.currentId) await start(on()); }
  function play(id) {
    if (id && id !== st.currentId) { const was = st.currentId; load(id); if (was) back.push(was); }
    if (!st.queue.includes(st.currentId)) S.set({ queue: [...st.queue, st.currentId] });
    remember(st.currentId);
    resume();
  }
  function pickNext() {
    const q = st.queue, i = q.indexOf(st.currentId), loop = st.repeat === 'all' || !!st.dj;
    if (st.shuffle) {
      let left = q.filter(x => !played.has(x) && x !== st.currentId);
      if (!left.length) { if (!loop) return null; played = new Set(); left = q.filter(x => x !== st.currentId); }
      return left[Math.floor(Math.random() * left.length)] || null;
    }
    return q[i + 1] || (loop ? q[0] : null);
  }
  /* Crossfade de potencia constante entre el canal activo y el otro */
  function crossfadeTo(id, seconds) {
    stopFade();
    const old = A, nu = 1 - A;
    if (ch[nu].id !== id) put(nu, id); else ch[nu].audio.currentTime = 0;
    graph(); level(nu, 0); A = nu; queued = null;
    start(ch[nu]).then(show); show(); remember(id);
    const t0 = performance.now();
    fading = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / (seconds * 1000));
      level(old, Math.cos(p * Math.PI / 2)); level(nu, Math.sin(p * Math.PI / 2));
      if (p === 1) stopFade();
    }, 40);
  }
  function auto() {
    const a = on().audio, left = a.duration - a.currentTime;
    if (!isFinite(left) || fading || a.paused || st.repeat === 'one') return;
    if (st.dj === 'auto') {
      const secs = Math.min(st.fade, a.duration / 3);
      if (left <= secs) { const id = pickNext(); if (id && id !== st.currentId) crossfadeTo(id, Math.max(.5, left)); }
    } else if (st.dj === 'continuous' && left < 10 && !queued) {
      queued = pickNext(); if (queued) put(1 - A, queued);
    }
  }
  /* ---- DJ con IA: analiza, planifica y mezcla sobre el compás ---- */
  function analyze(id) {
    const t = S.track(id); if (!t) return Promise.resolve(null);
    if (t.ana !== undefined) return Promise.resolve(t.ana);
    return t._ana || (t._ana = MV.analysis.analyze(blobOf(t)).then(a => (t.ana = a || false), () => (t.ana = false)));
  }
  function aiNext() {
    if (ai.from !== st.currentId) { ai = { from: st.currentId, to: pickNext(), plan: null }; if (ai.to) { analyze(ai.from); analyze(ai.to); } }
    return ai.to;
  }
  function aiPlan(now) {
    const nid = aiNext(), A_ = S.track(st.currentId), B_ = nid && S.track(nid);
    if (!B_ || !A_?.ana || !B_.ana) return null;
    if (!now && ai.plan) return ai.plan;
    const p = MV.analysis.plan(A_.ana, B_.ana, on().audio.currentTime, { style: st.aiStyle, now });
    p.to = nid; if (!now) ai.plan = p;
    return p;
  }
  const phase = (t, an, per) => { const v = ((t - an.beat0) / per) % 1; return v < 0 ? v + 1 : v; };
  function aiMix(p) {
    stopFade();
    const old = A, nu = 1 - A, o = ch[old], b = ch[nu], oa = S.track(o.id).ana, na = S.track(p.to).ana;
    if (b.id !== p.to) put(nu, p.to);
    graph(); resetFx(0); resetFx(1); clearInterval(rateBack);
    const t0 = performance.now(), late = Math.max(0, o.audio.currentTime - p.exitAt);
    b.audio.playbackRate = p.rate; b.audio.currentTime = p.cue + late * p.rate;
    echo.delay.delayTime.setTargetAtTime(Math.min(1.5, oa.period * .75), ctx.currentTime, .01);
    level(nu, p.type === 'blend' ? 0 : 0.001); level(old, 1);
    back.push(o.id); A = nu; queued = null; E.aiMixing = true; ai = { from: p.to, to: null, plan: null };
    start(b).then(() => {   /* corrige el retraso real de arranque para que los golpes coincidan */
      const want = p.cue + ((performance.now() - t0) / 1000 + late) * p.rate;
      if (Math.abs(b.audio.currentTime - want) > .008) b.audio.currentTime = want;
    });
    show(); remember(p.to);
    const ease = x => x * x * (3 - 2 * x), rng = (x, a, z) => ease(Math.min(1, Math.max(0, (x - a) / (z - a))));
    fading = setInterval(() => {
      const e = (performance.now() - t0) / 1000, x = Math.min(1, e / p.len);
      if (p.type === 'blend') {
        const s = rng(x, .38, .62);   /* intercambio de graves a mitad de la mezcla */
        level(old, Math.cos(x * Math.PI / 2)); level(nu, Math.sin(x * Math.PI / 2));
        E.deckEq(old, 0, -26 * s); E.deckEq(nu, 0, -26 * (1 - s));
        if (x > .5) smooth(o.hp.frequency, 10 + 900 * rng(x, .5, 1) ** 2);
      } else if (p.type === 'drop') {
        level(nu, Math.min(1, x * 5)); level(old, 1 - rng(x, .3, .85));
        smooth(o.hp.frequency, 10 + 2600 * rng(x, 0, .8)); smooth(o.send.gain, .55 * rng(x, .25, .7));
      } else {
        level(old, 1 - rng(x, 0, .45)); level(nu, rng(x, 0, .3));
        smooth(o.send.gain, .85 * rng(x, 0, .3)); smooth(o.hp.frequency, 10 + 1200 * rng(x, 0, .5));
      }
      if (p.type !== 'echo' && na && oa) {   /* lazo de fase: mantiene los dos compases alineados */
        const e1 = phase(b.audio.currentTime, na, na.period / p.m) - phase(o.audio.currentTime, oa, oa.period);
        const d = ((e1 + 1.5) % 1) - .5;
        b.audio.playbackRate = Math.min(p.rate * 1.03, Math.max(p.rate * .97, p.rate * (1 - d * .6)));
      }
      if (x === 1) {
        clearInterval(fading); fading = null; E.aiMixing = false;
        o.audio.pause(); level(old, 1); resetFx(old); resetFx(nu);
        rateBack = setInterval(() => { const r = b.audio.playbackRate, d = 1 - r; if (Math.abs(d) < .004) { b.audio.playbackRate = 1; clearInterval(rateBack); } else b.audio.playbackRate = r + d * .08; }, 250);
      }
    }, 30);
  }
  function aiLoop() {
    if (st.dj !== 'ai' || fading || E.aiMixing) return;
    const a = on().audio; if (a.paused || a.ended || st.repeat === 'one' || !isFinite(a.duration)) return;
    const nid = aiNext(); if (!nid || nid === st.currentId) return;
    const p = aiPlan(false), left = a.duration - a.currentTime;
    if (p) { if (a.currentTime >= p.exitAt) aiMix(p); }
    else if (left <= st.fade + .5 && (S.track(st.currentId).ana === false || S.track(nid).ana === false || left < 2)) crossfadeTo(nid, Math.max(.5, Math.min(st.fade, left)));
  }
  const E_ai = {
    status() {
      const c = S.track(st.currentId), nid = ai.from === st.currentId ? ai.to : null, n = nid && S.track(nid);
      return { cur: c?.ana, next: n, nextAna: n?.ana, plan: ai.plan, mixing: E.aiMixing, busy: c?.ana === undefined || (n && n.ana === undefined) };
    },
    mixNow() { const p = aiPlan(true); if (p) { const wait = Math.max(0, (p.exitAt - on().audio.currentTime) * 1000); setTimeout(() => st.dj === 'ai' && aiMix(p), wait - 12); return p; } return null; }
  };
  /* ---- DJ manual ---- */
  function setCross(x) {
    cross = x;
    level(0, Math.cos(x * Math.PI / 2)); level(1, Math.sin(x * Math.PI / 2));
    const n = x < .5 ? 0 : 1;
    if (ch[n].id && (n !== A || st.currentId !== ch[n].id)) { A = n; show(); }
  }
  function djMode(mode) {
    const was = st.dj;
    if (mode === was) return;
    stopFade(); queued = null;
    if (was === 'manual') {
      clearInterval(E.mixing); E.mixing = null;
      ch.forEach((c, n) => { c.vol = 1; c.audio.playbackRate = 1; [0, 1, 2].forEach(i => E.deckEq(n, i, 0)); level(n, 1); if (n !== A) c.audio.pause(); });
      applyVolume();
    }
    clearInterval(aiTimer); aiTimer = null; ai = { from: null, to: null, plan: null };
    S.set({ dj: mode });
    if (mode === 'ai') { graph(); aiTimer = setInterval(aiLoop, 25); analyze(st.currentId); }
    if (mode === 'manual') {
      graph();
      const other = 1 - A, next = pickNext() || st.queue[0];
      ch[other].audio.pause(); put(other, next);
      setCross(A);
    }
  }
  function applyVolume() { ch.forEach(c => { c.audio.volume = st.volume / 100 * c.vol; c.audio.muted = st.muted; }); }

  const E = MV.engine = {
    BANDS, load, play, ch, djMode, setCross, mixing: null, aiMixing: false, ai: E_ai, analyze, blobOf,
    get audio() { return on().audio; },
    get active() { return A; },
    get cross() { return cross; },
    get nextId() { return pickNext(); },
    toggle: () => on().audio.paused ? play() : (stopFade(), on().audio.pause()),
    next(automatic = false) {
      let id = pickNext();
      if (!id && !automatic) id = st.queue[(st.queue.indexOf(st.currentId) + 1) % st.queue.length];
      if (!id) { on().audio.pause(); on().audio.currentTime = 0; return; }
      if (id === st.currentId) { on().audio.currentTime = 0; resume(); }
      else if (st.dj === 'ai' && !on().audio.paused && !E.aiMixing) { const p = E_ai.mixNow(); if (!p) { back.push(st.currentId); crossfadeTo(id, Math.min(st.fade, 3)); } }
      else if (st.dj === 'auto' && !on().audio.paused) { back.push(st.currentId); crossfadeTo(id, Math.min(st.fade, 3)); }
      else play(id);
    },
    prev() {
      const q = st.queue, a = on().audio;
      if (a.currentTime > 3) { stopFade(); a.currentTime = 0; return; }
      const id = st.shuffle && back.length ? back.pop() : q[(q.indexOf(st.currentId) - 1 + q.length) % q.length];
      const was = !a.paused; load(id); if (was) play();
    },
    seek: s => { stopFade(); on().audio.currentTime = s; },
    volume(v, muted = false) { S.set({ volume: v, muted }); applyVolume(); },
    eq(values) { S.set({ eq: values }); filters && filters.forEach((f, i) => f.gain.value = values[i]); },
    levels() { if (!analyser) return null; const d = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(d); return d; },
    deckLoad(n, id) { ch[n].audio.pause(); put(n, id); if (n === A) show(); },
    deckToggle(n) { const c = ch[n]; if (c.audio.paused) start(c).then(() => n === A && show()); else c.audio.pause(); },
    deckVolume(n, v) { ch[n].vol = v; applyVolume(); },
    deckEq(n, i, v) { ch[n].eq[i] = v; if (ch[n].tone) ch[n].tone[i].gain.value = v; },
    deckRate(n, v) { ch[n].audio.playbackRate = v; },
    /* Transición automática dentro del modo manual */
    transition(seconds, tick) {
      clearInterval(E.mixing);
      const from = cross, to = A === 0 ? 1 : 0, other = ch[to], t0 = performance.now();
      if (other.audio.paused) start(other);
      E.mixing = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / (seconds * 1000));
        setCross(from + (to - from) * p); tick();
        if (p === 1) { clearInterval(E.mixing); E.mixing = null; ch[1 - to].audio.pause(); }
      }, 50);
    },
    fadeOut(sec = 6) { const t0 = performance.now(); const h = setInterval(() => { const x = Math.min(1, (performance.now() - t0) / (sec * 1000)); ch.forEach(c => c.audio.volume = st.volume / 100 * c.vol * (1 - x)); if (x === 1) { clearInterval(h); stopFade(); ch.forEach(c => c.audio.pause()); applyVolume(); } }, 100); },
    canPickOutput: () => 'setSinkId' in AudioContext.prototype,
    async setOutput(id) { graph(); await ctx.setSinkId(id); E.sinkId = id; },
    sinkId: ''
  };

  ch.forEach((c, n) => {
    const a = c.audio, mine = () => n === A;
    a.onplay = () => mine() && S.set({ playing: true });
    a.onpause = () => mine() && !a.ended && S.set({ playing: false });
    a.ontimeupdate = () => { if (!mine()) return; S.set({ time: a.currentTime }); auto(); };
    a.onloadedmetadata = () => { const t = S.track(c.id); if (t && isFinite(a.duration)) { t.duration = a.duration; if (mine()) S.set({ duration: a.duration }); } };
    a.onended = () => {
      if (!mine()) return;
      S.set({ playing: false });
      if (st.dj === 'manual') return;
      if (st.repeat === 'one') { a.currentTime = 0; resume(); }
      else if (st.dj === 'continuous' && queued && st.queue.includes(queued)) { back.push(st.currentId); A = 1 - A; const id = queued; queued = null; level(A, 1); start(on()).then(show); show(); remember(id); }
      else E.next(true);
    };
  });
  applyVolume();
})();
