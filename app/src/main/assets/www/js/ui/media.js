/* Teclas multimedia del teclado/portátil, controles del sistema (Windows, Chrome, Edge) y temporizador de sueño. */
(() => {
  const S = MV.store, st = S.state, E = () => MV.engine;
  const ms = navigator.mediaSession;
  const act = {
    play: () => { if (!st.playing) E().play(); },
    pause: () => { if (st.playing) E().toggle(); },
    playpause: () => E().toggle(),
    next: () => E().next(),
    prev: () => E().prev(),
    stop: () => { if (st.playing) E().toggle(); },
    forward: (s = 10) => E().seek(Math.min(st.duration, st.time + s)),
    back: (s = 10) => E().seek(Math.max(0, st.time - s))
  };
  /* Si ya hay una acción del sistema o del teclado, la página responde igual */
  const keys = { MediaPlayPause: 'playpause', MediaTrackNext: 'next', MediaTrackPrevious: 'prev', MediaStop: 'stop', MediaPlay: 'play', MediaPause: 'pause', MediaFastForward: 'forward', MediaRewind: 'back' };
  let lastCover = '';
  function metadata() {
    const t = S.current(); if (!t || !ms) return;
    try { ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || '', artwork: t.cover ? [{ src: t.cover, sizes: '500x500', type: t.cover.startsWith('data:image/png') ? 'image/png' : t.cover.startsWith('data:image/svg') ? 'image/svg+xml' : 'image/jpeg' }] : [] }); } catch {}
  }
  let sleepTimer = null, sleepEnd = 0;
  MV.sleep = {
    set(min) {
      clearTimeout(sleepTimer); sleepTimer = null; sleepEnd = 0;
      if (!min) { MV.toast('Temporizador apagado'); S.set({ sleepAt: 0 }); return; }
      sleepEnd = Date.now() + min * 60000; S.set({ sleepAt: sleepEnd });
      sleepTimer = setTimeout(() => { MV.engine.fadeOut(8); S.set({ sleepAt: 0 }); MV.toast('Temporizador: música detenida'); }, min * 60000);
      MV.toast(`La música se apagará en ${min} min`);
    }
  };
  MV.media = {
    init() {
      if (ms) {
        for (const [name, fn] of [['play', act.play], ['pause', act.pause], ['previoustrack', act.prev], ['nexttrack', act.next], ['stop', act.stop],
          ['seekforward', d => act.forward(d?.seekOffset || 10)], ['seekbackward', d => act.back(d?.seekOffset || 10)],
          ['seekto', d => { if (d.seekTime != null) E().seek(d.seekTime); }]]) { try { ms.setActionHandler(name, fn); } catch {} }
      }
      S.on((s, c) => {
        if ('currentId' in c || 'tracks' in c) metadata();
        if (ms && 'playing' in c) ms.playbackState = st.playing ? 'playing' : 'paused';
        if (ms && 'duration' in c && st.duration) { try { ms.setPositionState({ duration: st.duration, position: Math.min(st.time, st.duration), playbackRate: 1 }); } catch {} }
      });
      /* Respaldo: algunos teclados envían la tecla directamente a la página */
      addEventListener('keydown', e => { const a = keys[e.key]; if (a) { e.preventDefault(); act[a](); } });
      metadata();
    }
  };
})();
