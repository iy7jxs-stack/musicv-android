/* Letra continua estilo Spotify / Apple Music: la pantalla se divide en portadas apiladas y letra que avanza sola. */
(() => {
  const { $, el } = MV, S = MV.store, st = S.state;
  let on = false, lines = [], idx = -1, raf = 0, shownId = null;

  function parse(t) {
    const out = [];
    for (const raw of (t.lyrics || '').split(/\r?\n/)) {
      const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)], text = raw.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim();
      if (stamps.length) stamps.forEach(m => out.push({ at: +m[1] * 60 + +m[2].replace(':', '.'), text }));
      else if (text) out.push({ at: null, text });
    }
    if (out.length && out.every(l => l.at === null)) {   /* sin tiempos: se reparten a lo largo de la canción */
      const d = (t.duration || st.duration || out.length * 4) * .94;
      out.forEach((l, i) => l.at = 1 + i / out.length * d);
    }
    return out.filter(l => l.at !== null).sort((a, b) => a.at - b.at);
  }


  /* Cabecera como Spotify: portada pequeña, título y artistas */
  function head() {
    const t = S.current(); if (!t) return;
    $('#lyHead img').src = t.cover; $('#lyTitle').textContent = t.title; $('#lyArtist').textContent = (t.artists || [t.artist]).join(', ');
  }
  const bar = () => {
    const r = st.duration ? st.time / st.duration : 0, seek = $('#lySeek');
    if (!seeking) { seek.value = r * 1000; seek.style.setProperty('--p', r * 100 + '%'); $('#lyCur').textContent = MV.time(st.time); }
    $('#lyDur').textContent = MV.time(st.duration); MV.icon($('#lyPlay'), st.playing ? 'pause' : 'play');
  };
  let seeking = false;

  function render() {
    const t = S.current(); if (!t) return;
    shownId = t.id; idx = -1; lines = parse(t); head(); bar();
    const box = $('#lyLines'); box.style.transition = 'none'; box.style.transform = 'translateY(0)';
    if (!lines.length && !t.lyrics && !t._looked) { box.replaceChildren(el('p', { className: 'none', textContent: 'Leyendo la letra del archivo…' })); MV.library.embeddedLyrics(t).then(() => { if (on && st.currentId === t.id) render(); }); return; }
    if (!lines.length) { box.replaceChildren(el('p', { className: 'none', textContent: 'Esta canción no trae letra. Usa «Cargar otra letra» para elegir un archivo .lrc (con tiempos) o .txt.' })); return; }
    lines.forEach(l => { l.node = el('p', { className: l.text ? '' : 'gap', textContent: l.text || '♪', onclick: () => MV.engine.seek(l.at) }); });
    box.replaceChildren(...lines.map(l => l.node));
    requestAnimationFrame(() => { box.style.transition = ''; follow(true); });
  }

  /* Línea actual según el reloj real del audio; las demás se apagan y desenfocan con la distancia */
  /* Letra cinética: la línea actual en grande, palabra por palabra, con brillo del color de la portada */
  function kinetic(i) {
    const box = $('#lyKin'); if (!box) return;
    const text = i < 0 ? '' : (lines[i].node.textContent || '').trim();
    const words = text.split(/\s+/).filter(Boolean);
    box.replaceChildren(...words.map((w, k) => el('span', { textContent: w, style: `--i:${k}` })));
    box.dataset.n = words.length > 7 ? 'long' : words.length > 4 ? 'mid' : 'short';
  }
  function follow(force) {
    if (!lines.length) return;
    const now = MV.engine.audio.currentTime + .15;
    let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].at <= now) i = k; else break; }
    if (i === idx && !force) return;
    idx = i;
    const body = $('#lyBody'), cur = lines[Math.max(0, i)].node;
    if (st.lyKin) kinetic(i);
    lines.forEach((l, k) => { l.node.classList.toggle('now', k === i); l.node.style.setProperty('--d', Math.min(5, Math.abs(k - i))); l.node.style.opacity = k === i ? 1 : Math.max(.3, 1 - Math.abs(k - i) * .17); });
    $('#lyLines').style.transform = `translateY(${Math.round(body.clientHeight * .3 - (cur.offsetTop + cur.offsetHeight / 2))}px)`;
  }
  function tick() { if (!on) return; if (shownId !== st.currentId) render(); else follow(); raf = requestAnimationFrame(tick); }

  MV.lyrics = {
    get on() { return on; },
    open() {
      if (on) return; on = true;
      MV.skins.enterLyrics(); document.body.classList.add('lyrics'); $('#lyricStage').hidden = false; $('#lyr').classList.add('on');
      shownId = null; cancelAnimationFrame(raf); tick();
    },
    close() {
      if (!on) return; on = false; cancelAnimationFrame(raf);
      document.body.classList.remove('lyrics'); $('#lyricStage').hidden = true; $('#lyr').classList.remove('on'); MV.skins.leaveLyrics();
    },
    toggle() { on ? MV.lyrics.close() : MV.lyrics.open(); },
    load() {
      const f = $('#fileExtra'); f.value = ''; f.accept = '';
      f.onchange = async () => { const file = f.files[0]; if (!file) return; const t = S.current(); t.lyrics = await file.text(); await MV.library.update(t); shownId = null; MV.toast('Letra cargada'); };
      f.click();
    },
    init() {
      $('#lyr').onclick = () => MV.lyrics.toggle();
      $('#lyClose').onclick = () => MV.lyrics.close();
      $('#lyLoad').onclick = () => MV.lyrics.load();
      addEventListener('keydown', e => { if (e.key === 'Escape' && on && $('#overlay').hidden) MV.lyrics.close(); });
      const mode = () => { $('#lyricStage').classList.toggle('kin', !!st.lyKin); $('#lyMode').classList.toggle('on', !!st.lyKin); if (st.lyKin) kinetic(idx); };
      $('#lyMode').onclick = () => { S.set({ lyKin: !st.lyKin }); mode(); }; mode();
      $('#lyPrev').onclick = () => MV.engine.prev(); $('#lyNext').onclick = () => MV.engine.next(); $('#lyPlay').onclick = () => MV.engine.toggle();
      $('#lySeek').oninput = e => { seeking = true; const r = e.target.value / 1000; e.target.style.setProperty('--p', r * 100 + '%'); $('#lyCur').textContent = MV.time(r * st.duration); };
      $('#lySeek').onchange = e => { seeking = false; MV.engine.seek(e.target.value / 1000 * st.duration); };
      S.on((s, c) => { if (on && ('time' in c || 'duration' in c || 'playing' in c)) bar(); });
    }
  };
})();
