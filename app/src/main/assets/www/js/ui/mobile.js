/* Navegación propia del celular: pestañas, mini-reproductor, gestos, botón Atrás y avisos de Android. */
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
  function progress() {
    $('#npElapsed').textContent = MV.time(st.time);
    $('#npLeft').textContent = '-' + MV.time(Math.max(0, st.duration - st.time));
    const v = $('#npVol'); v.value = st.muted ? 0 : st.volume; v.style.setProperty('--p', v.value + '%');
  }
  MV.mobile = {
    event: e => MV.engine.apply(e),
    libraryChanged: () => { MV.gate.check(); if ($('#gate').hidden) MV.library.load(); },
    /* Devuelve true si había algo que cerrar */
    back() {
      if (document.body.classList.contains('side')) { document.body.classList.remove('side'); return true; }
      for (const q of ['#pop', '#volPop']) if (!$(q).hidden) { $(q).hidden = true; return true; }
      if (!$('#gate').hidden) return false;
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
      $('#empty button').onclick = () => AndroidBridge.allowed() ? MV.library.load() : AndroidBridge.askPermission();
      MV.icon($('#sideTab'), 'dots');
      new MutationObserver(() => { if ($('#overlay').hidden) mark('home'); }).observe($('#overlay'), { attributes: true });
      new MutationObserver(swatches).observe($('#sheet'), { childList: true, subtree: true });
      let x = null;
      for (const q of ['#bigCard', '#ringCover']) {
        const n = $(q);
        n.addEventListener('touchstart', e => x = e.touches[0].clientX, { passive: true });
        n.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - x; if (Math.abs(d) > 50) d < 0 ? MV.engine.next() : MV.engine.prev(); });
      }
      MV.store.on((s, c) => { if ('time' in c || 'duration' in c || 'volume' in c || 'muted' in c) progress(); });
      $('#npVol').oninput = e => MV.engine.volume(+e.target.value, false);
    }
  };
})();

/* El vidrio con desenfoque en vivo es lo más pesado de dibujar. Se empieza en modo ligero (mismo brillo y bordes, sin desenfoque)
   y solo se activa el desenfoque si el equipo parece potente y, ya dentro de la app, dibuja fluido. Emuladores y equipos justos se quedan ligeros. */
(() => {
  const ua = navigator.userAgent, weak = /sdk_gphone|emulator|generic_x86|Android SDK/i.test(ua) || (navigator.hardwareConcurrency || 4) < 6;
  if (weak) return;
  const wait = setInterval(() => {
    if (!document.querySelector('#gate').hidden) return;
    clearInterval(wait);
    let last = 0, slow = 0, n = 0;
    const frame = t => {
      if (last && t - last > 40) slow++;
      last = t;
      if (slow >= 3) return;                                   // va justo: se queda ligero
      if (++n < 40) requestAnimationFrame(frame); else document.body.classList.remove('lite');
    };
    requestAnimationFrame(frame);
  }, 400);
})();
