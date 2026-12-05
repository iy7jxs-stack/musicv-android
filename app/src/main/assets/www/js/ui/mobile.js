/* Navegación propia del celular: pestañas, mini-reproductor, gestos y botón Atrás. */
(() => {
  const { $, el } = MV, st = MV.store.state;
  const full = on => document.body.classList.toggle('npFull', on);
  const mark = tab => document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  function go(tab) {
    full(false); MV.lyrics.close(); MV.panels.close(); document.body.classList.remove('side'); mark(tab);
    if (tab === 'search') $('#quick [data-act=search]').click();
    if (tab === 'library') MV.panels.library();
    if (tab === 'profile') MV.panels.account();
  }
  /* El selector de color del sistema no existe dentro de la app: se ofrecen muestras */
  function swatches() {
    $('#sheet').querySelectorAll('input[type=color]:not([hidden])').forEach(input => {
      input.hidden = true;
      input.after(el('span', { className: 'swatches' }, ['#ff7a59', '#ff9f43', '#e0405c', '#4aa3ff', '#3fcf8e', '#b98cff', '#C0C0C0'].map(c =>
        el('button', { type: 'button', title: c, style: `background:${c}`, onclick: e => { e.preventDefault(); input.value = c; input.dispatchEvent(new Event('input')); } }))));
    });
  }
  /* Datos de la canción para la notificación y la pantalla bloqueada */
  let sentId = null, sentArt = null, last = { playing: null, dur: 0, time: 0, at: 0 }, started = false;
  function artwork(src, done) {
    const img = new Image();
    img.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 384; const k = Math.max(384 / img.width, 384 / img.height);
      c.getContext('2d').drawImage(img, (384 - img.width * k) / 2, (384 - img.height * k) / 2, img.width * k, img.height * k); done(c.toDataURL('image/jpeg', .85).split(',')[1]); } catch { done(''); } };
    img.onerror = () => done('');
    img.src = src;
  }
  function report() {
    const t = MV.store.current();
    if (!window.AndroidBridge || !t) return;
    started = started || st.playing;
    if (!started) return;
    const expected = last.time + (last.playing ? (Date.now() - last.at) / 1000 : 0);
    const changed = t.id !== sentId || st.playing !== last.playing || st.duration !== last.dur || Math.abs(st.time - expected) > 1.5;
    if (!changed) return;
    last = { playing: st.playing, dur: st.duration, time: st.time, at: Date.now() };
    sentId = t.id;
    AndroidBridge.update(t.title, t.artist, st.playing, st.time || 0, st.duration || 0);
    if (sentArt !== t.id) { sentArt = t.id; artwork(t.cover, data => st.currentId === t.id && AndroidBridge.artwork(data)); }
  }
  function nowPlaying() {
    const now = new Date();
    $('#npDate').textContent = now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#npTime').textContent = now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0');
  }
  function progress() {
    $('#npElapsed').textContent = MV.time(st.time);
    $('#npLeft').textContent = '-' + MV.time(Math.max(0, st.duration - st.time));
    const v = $('#npVol'); v.value = st.muted ? 0 : st.volume; v.style.setProperty('--p', v.value + '%');
  }
  MV.mobile = {
    /* Órdenes que llegan desde la notificación, la pantalla bloqueada o los audífonos */
    control(cmd, value) {
      const E = MV.engine;
      console.log('control ' + cmd + ' playing=' + st.playing + ' paused=' + E.audio.paused + ' t=' + E.audio.currentTime.toFixed(1));
      if (cmd === 'play' && !st.playing) E.play();
      if (cmd === 'pause' && st.playing) E.toggle();
      if (cmd === 'toggle') E.toggle();
      if (cmd === 'next') E.next();
      if (cmd === 'prev') E.prev();
      if (cmd === 'seek') { E.seek(value); last.at = 0; last.time = -99; }
    },
    /* Devuelve true si había algo que cerrar */
    back() {
      if (document.body.classList.contains('side')) { document.body.classList.remove('side'); return true; }
      for (const q of ['#pop', '#srcPop', '#volPop']) if (!$(q).hidden) { $(q).hidden = true; return true; }
      if (!$('#overlay').hidden) { MV.panels.close(); mark('home'); return true; }
      if (MV.lyrics.on) { MV.lyrics.close(); return true; }
      if (document.body.classList.contains('npFull')) { full(false); return true; }
      return false;
    },
    init() {
      document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
      $('#meta').addEventListener('click', e => { if (!e.target.matches('input')) full(true); });
      $('#thumb').onclick = () => full(true);
      $('#npClose').onclick = () => full(false);
      MV.icon($('#sideTab'), 'dots');
      new MutationObserver(() => { if ($('#overlay').hidden) mark('home'); }).observe($('#overlay'), { attributes: true });
      new MutationObserver(swatches).observe($('#sheet'), { childList: true, subtree: true });
      let x = null;
      for (const q of ['#carousel', '#bigCard', '#ringCover']) {
        const n = $(q);
        n.addEventListener('touchstart', e => x = e.touches[0].clientX, { passive: true });
        n.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - x; if (Math.abs(d) > 50) d < 0 ? MV.engine.next() : MV.engine.prev(); });
      }
      MV.store.on(() => { if (!document.hidden) progress(); report(); });
      $('#npVol').oninput = e => MV.engine.volume(+e.target.value, false);
      nowPlaying(); setInterval(nowPlaying, 5000);
      /* Con la app en segundo plano solo sigue el audio: el video de fondo se detiene */
      document.addEventListener('visibilitychange', () => {
        const v = $('#bgVideo');
        if (document.hidden) v.pause();
        else { if (v.classList.contains('on') && st.playing) v.play().catch(() => {}); nowPlaying(); progress(); }
      });
    }
  };
})();
