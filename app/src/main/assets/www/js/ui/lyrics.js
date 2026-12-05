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


  function covers() {
    const q = st.queue, c = Math.max(0, q.indexOf(st.currentId)), box = $('#lyCovers');
    const ids = [0, 1, 2, 3, 4].map(i => q[(c + i) % q.length]).filter((x, i, a) => x && a.indexOf(x) === i);
    box.replaceChildren(...ids.map((id, i) => {
      const n = el('img', { className: 'lc' + (i ? '' : ' front'), src: S.track(id).cover, alt: '', title: S.track(id).title, onclick: () => i && MV.engine.play(id) });
      n.style.transform = `translate(calc(${i * 46} * var(--u)), calc(${-i * 14} * var(--u))) scale(${1 - i * .075})`;
      n.style.zIndex = 10 - i; n.style.opacity = 1 - i * .16; n.style.filter = `brightness(${1 - i * .13})`;
      return n;
    }));
  }

  function render() {
    const t = S.current(); if (!t) return;
    shownId = t.id; idx = -1; lines = parse(t); covers();
    const box = $('#lyLines'); box.style.transition = 'none'; box.style.transform = 'translateY(0)';
    if (!lines.length && !t.lyrics && !t._looked) { box.replaceChildren(el('p', { className: 'none', textContent: 'Leyendo la letra del archivo…' })); MV.library.embeddedLyrics(t).then(() => { if (on && st.currentId === t.id) render(); }); return; }
    if (!lines.length) { box.replaceChildren(el('p', { className: 'none', textContent: 'Esta canción no trae letra. Usa «Cargar otra letra» para elegir un archivo .lrc (con tiempos) o .txt.' })); return; }
    lines.forEach(l => { l.node = el('p', { className: l.text ? '' : 'gap', textContent: l.text || '♪', onclick: () => MV.engine.seek(l.at) }); });
    box.replaceChildren(...lines.map(l => l.node));
    requestAnimationFrame(() => { box.style.transition = ''; follow(true); });
  }

  /* Línea actual según el reloj real del audio; las demás se apagan y desenfocan con la distancia */
  function follow(force) {
    if (!lines.length) return;
    const now = MV.engine.audio.currentTime + .15;
    let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].at <= now) i = k; else break; }
    if (i === idx && !force) return;
    idx = i;
    const body = $('#lyBody'), cur = lines[Math.max(0, i)].node;
    lines.forEach((l, k) => { l.node.classList.toggle('now', k === i); l.node.style.setProperty('--d', Math.min(5, Math.abs(k - i))); l.node.style.opacity = k === i ? 1 : Math.max(.3, 1 - Math.abs(k - i) * .17); });
    $('#lyLines').style.transform = `translateY(${Math.round(body.clientHeight * .38 - (cur.offsetTop + cur.offsetHeight / 2))}px)`;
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
      S.on((s, c) => { if (on && ('queue' in c)) covers(); });
    }
  };
})();
