/* Pantalla principal: reloj, Continue Playing, carrusel, puntos y reproductor. */
(() => {
  const { $, el, icon } = MV, S = MV.store, st = S.state;

  /* Reloj: dígitos vectoriales para que se vea igual en cualquier equipo */
  const D = ['M12 40C12 2 72 2 72 40V160C72 198 12 198 12 160Z', 'M22 42L48 13V187', 'M12 52C12-1 72-1 72 52C72 82 40 120 12 187H74', 'M13 42C18 1 72 3 71 50C71 84 52 94 34 94C56 94 73 108 73 145C73 199 16 199 11 158', 'M56 187V13L9 137H77', 'M68 13H20L15 96C32 74 73 74 73 132C73 199 18 199 11 160', 'M66 36C54 0 12 8 12 92V140C12 202 73 200 73 138C73 80 24 78 12 118', 'M10 13H73L32 187', 'M42 94C8 94 8 13 42 13S76 94 42 94C4 94 4 187 42 187S80 94 42 94Z', 'M18 164C30 200 72 192 72 108V60C72-2 11 0 11 62C11 120 60 122 72 82'];
  const glyph = c => c === ':' ? `<svg viewBox="0 0 24 200" class="colon"><g fill="url(#m)"><circle cx="12" cy="68" r="10"/><circle cx="12" cy="145" r="10"/></g></svg>`
    : `<svg class="digit" viewBox="0 0 84 200" preserveAspectRatio="none"><path d="${D[c]}" fill="none" stroke="url(#m)" stroke-width="17" stroke-linejoin="round"/></svg>`;
  const grad = '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="m" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="60" y2="200"><stop offset="0" style="stop-color:var(--accent)"/><stop offset=".45" stop-color="#C0C0C0" style="stop-color:var(--accent)"/><stop offset=".55" stop-color="#fff"/><stop offset="1" style="stop-color:var(--accent)"/></linearGradient></defs></svg>';
  let shown = '';
  function clock() {
    const d = new Date(), t = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
    const date = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
    $('#date').textContent = date;
    if (t !== shown) { shown = t; $('#clock').innerHTML = grad + [...t].map(glyph).join(''); $('#clock').setAttribute('aria-label', t); }
  }

  function queue() {
    $('#qPlay').replaceChildren(...[0, 1, 2, 3].map(i => el('img', { src: S.track(st.queue[i % st.queue.length])?.cover || '', alt: '' })));
    $('#qList').replaceChildren(...st.queue.map(id => {
      const t = S.track(id), active = id === st.currentId;
      const li = el('li', { tabIndex: 0, className: active ? 'active' : '', onclick: () => MV.engine.play(id), onkeydown: e => { if (e.key === 'Enter') MV.engine.play(id); } },
        el('span', { className: 'num', textContent: st.queue.indexOf(id) + 1 }),
        el('img', { src: t.cover, alt: '' }), el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: t.artist })),
        el('span', { className: 'dur', textContent: t.duration ? MV.time(t.duration) : '' }),
        el('button', { className: 'dots3', title: 'Opciones', onclick: e => { e.stopPropagation(); MV.panels.trackMenu(e.currentTarget, id); } }));
      if (active) li.append(el('span', { className: 'bars' }, el('i'), el('i'), el('i')));
      const d = li.querySelector('.dots3'); MV.icon(d, 'dots');
      return li;
    }));
  }

  const cards = new Map();
  function carousel() {
    const box = $('#carousel'), q = st.queue, n = q.length, c = Math.max(0, q.indexOf(st.currentId));
    for (const [id, node] of cards) if (!q.includes(id)) { node.remove(); cards.delete(id); }
    q.forEach((id, i) => {
      const t = S.track(id);
      let card = cards.get(id);
      if (!card) {
        card = el('div', { className: 'card glass', tabIndex: 0, onclick: () => MV.engine.play(id), onkeydown: e => { if (e.key === 'Enter') MV.engine.play(id); } },
          el('img', { src: t.cover, alt: '' }), el('b', { textContent: t.title }), el('small', { textContent: t.artist }));
        cards.set(id, card); box.append(card);
      }
      let o = i - c; if (o > n / 2) o -= n; if (o < -n / 2) o += n;
      const a = Math.abs(o), s = Math.sign(o);
      const k = MV.skins ? MV.skins.cfg() : { max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] }, ix = Math.min(a, k.xs.length - 1);
      card.style.transform = `translateX(calc(${k.xs[ix] * s} * var(--u))) rotateY(${-s * k.rot[ix]}deg) scale(${k.sc[ix]})`;
      card.style.zIndex = 10 - a;
      card.style.opacity = a > k.max ? 0 : 1;
      card.style.pointerEvents = a > k.max ? 'none' : 'auto';
      card.tabIndex = a > k.max ? -1 : 0;
      card.classList.toggle('center', a === 0);
    });
  }

  function dots() {
    const n = st.queue.length, size = 6, c = Math.max(0, st.queue.indexOf(st.currentId)), page = Math.floor(c / size) * size;
    $('#dots').replaceChildren(...st.queue.slice(page, page + size).map((id, i) =>
      el('button', { className: page + i === c ? 'on' : '', title: S.track(id).title, onclick: () => MV.engine.play(id) })));
  }

  const range = (input, ratio) => input.style.setProperty('--p', ratio * 100 + '%');
  let seeking = false;
  function bar(changed) {
    const t = S.current();
    if (t && ('currentId' in changed || 'tracks' in changed)) {
      $('#thumb img').src = t.cover; $('#title').textContent = t.title; $('#artist').textContent = t.album && t.album !== 'Sin álbum' ? `${t.artist} — ${t.album}` : t.artist;
      document.title = `${t.title} · MusicV`;
    }
    icon($('#play'), st.playing ? 'pause' : 'play');
    document.body.classList.toggle('playing', st.playing);
    if (!seeking) { const r = st.duration ? st.time / st.duration : 0; $('#seek').value = r * 1000; range($('#seek'), r); $('#tCur').textContent = MV.time(st.time); }
    $('#tDur').textContent = MV.time(st.duration);
    $('#fav').classList.toggle('on', st.favorites.includes(st.currentId));
    $('#shuffle').classList.toggle('on', st.shuffle);
    $('#repeat').classList.toggle('on', st.repeat !== 'off');
    $('#repeat').classList.toggle('one', st.repeat === 'one');
    ['#mute', '#volBtn'].forEach(q => icon($(q), st.muted || !st.volume ? 'muted' : 'vol'));
    $('#volume').value = st.volume; range($('#volume'), st.volume / 100);
    $('#volOut').textContent = st.muted ? 'Silencio' : st.volume + '%';
    $('#eqBtn').classList.toggle('on', st.eq.some(v => v !== 0));
    $('#sleepBtn').classList.toggle('on', !!st.sleepAt);
  }

  MV.home = {
    carousel,
    init() {
      document.querySelectorAll('[data-icon]').forEach(b => icon(b, b.dataset.icon));
      clock(); setInterval(clock, 1000);
      const E = MV.engine;
      $('#play').onclick = E.toggle; $('#next').onclick = () => E.next(); $('#prev').onclick = E.prev;
      $('#qPlay').onclick = () => st.currentId ? E.play() : st.queue[0] && E.play(st.queue[0]);
      $('#qToggle').onclick = () => $('#queue').classList.toggle('closed');
      $('#shuffle').onclick = () => { S.set({ shuffle: !st.shuffle }); MV.toast(st.shuffle ? 'Aleatorio activado' : 'Aleatorio desactivado'); };
      $('#repeat').onclick = () => { const r = { off: 'all', all: 'one', one: 'off' }[st.repeat]; S.set({ repeat: r }); MV.toast({ off: 'Repetición desactivada', all: 'Repetir lista', one: 'Repetir canción' }[r]); };
      $('#fav').onclick = () => { const id = st.currentId; id && S.set({ favorites: st.favorites.includes(id) ? st.favorites.filter(x => x !== id) : [...st.favorites, id] }); };
      $('#seek').oninput = e => { seeking = true; const r = e.target.value / 1000; range(e.target, r); $('#tCur').textContent = MV.time(r * st.duration); };
      $('#seek').onchange = e => { seeking = false; E.seek(e.target.value / 1000 * st.duration); };
      $('#sleepBtn').onclick = e => MV.panels.sleepMenu(e.currentTarget);
      $('#volBtn').onclick = () => $('#volPop').hidden = !$('#volPop').hidden;
      addEventListener('pointerdown', e => { if (!e.target.closest('#volPop,#volBtn')) $('#volPop').hidden = true; });
      $('#volume').oninput = e => E.volume(+e.target.value, false);
      $('#mute').onclick = () => E.volume(st.volume || 50, !st.muted && st.volume > 0);
      S.on((s, changed) => {
        if ('queue' in changed || 'currentId' in changed || 'tracks' in changed) { queue(); carousel(); dots(); }
        bar(changed);
      });
    }
  };
})();
