/* Pantalla principal: reloj, Continue Playing, carrusel, puntos y reproductor. */
(() => {
  const { $, el, icon } = MV, S = MV.store, st = S.state;

  function queue() {
    if (!st.queue.length) return $('#qList').replaceChildren();
    $('#qPlay').replaceChildren(...[0, 1, 2, 3].map(i => el('img', { src: S.track(st.queue[i % st.queue.length])?.cover || '', alt: '' })));
    const from = Math.max(0, st.queue.indexOf(st.currentId) - 3);
    $('#qList').replaceChildren(...st.queue.slice(from, from + 40).map(id => {
      const t = S.track(id), active = id === st.currentId;
      const li = el('li', { tabIndex: 0, className: active ? 'active' : '', onclick: () => MV.engine.play(id), onkeydown: e => { if (e.key === 'Enter') MV.engine.play(id); } },
        el('span', { className: 'num', textContent: st.queue.indexOf(id) + 1 }),
        el('img', { src: t.cover, alt: '', loading: 'lazy' }), el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: t.artist })),
        el('span', { className: 'dur', textContent: t.duration ? MV.time(t.duration) : '' }),
        el('button', { className: 'dots3', title: 'Opciones', onclick: e => { e.stopPropagation(); MV.panels.trackMenu(e.currentTarget, id); } }));
      if (active) li.append(el('span', { className: 'bars' }, el('i'), el('i'), el('i')));
      const d = li.querySelector('.dots3'); MV.icon(d, 'dots');
      return li;
    }));
  }

  const cards = new Map();
  const cfg = () => MV.skins ? MV.skins.cfg() : { max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] };
  /* Coloca una portada según su distancia (también fraccionaria, para poder arrastrarla) al centro */
  function place(card, o) {
    const k = cfg(), a = Math.abs(o), s = Math.sign(o), top = k.xs.length - 1, lo = Math.min(Math.floor(a), top), hi = Math.min(lo + 1, top), f = Math.min(1, a - lo);
    const mix = arr => arr[lo] + (arr[hi] - arr[lo]) * f;
    card.style.transform = `translateX(calc(${mix(k.xs) * s} * var(--u))) rotateY(${-s * mix(k.rot)}deg) scale(${mix(k.sc)})`;
    card.style.zIndex = 10 - Math.round(a);
    const op = Math.max(0, Math.min(1, k.max + 1 - a));
    card.style.opacity = op; card.style.pointerEvents = op < .5 ? 'none' : 'auto';
  }
  /* Arrastre continuo: la portada sigue al dedo y, al soltar, se acomoda en la más cercana y suena */
  let moved = false;
  function drag() {
    const box = $('#carousel'); let x0 = 0, last = 0, lt = 0, v = 0, on = false, shift = 0;
    const unit = () => { const w = box.querySelector('.card'); return w ? Math.max(40, w.offsetWidth * cfg().xs[1] / 218) : 120; };
    const apply = d => cards.forEach(c => place(c, c._o + d));
    box.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; on = true; moved = false; x0 = last = e.clientX; lt = e.timeStamp; v = 0; shift = 0; });
    addEventListener('pointermove', e => {
      if (!on) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 8) return;
      if (!moved) { moved = true; box.classList.add('drag'); }
      const dt = Math.max(1, e.timeStamp - lt); v = v * .6 + (e.clientX - last) / dt * .4; last = e.clientX; lt = e.timeStamp;
      shift = Math.max(-3, Math.min(3, dx / unit()));
      requestAnimationFrame(() => on && apply(shift));
    });
    const end = () => {
      if (!on) return; on = false;
      if (!moved) return;
      box.classList.remove('drag');
      const n = st.queue.length, target = Math.max(-3, Math.min(3, Math.round(shift + v * 220 / unit()))), c = Math.max(0, st.queue.indexOf(st.currentId));
      apply(target);
      setTimeout(() => { moved = false; }, 60);
      if (target && n) { const id = st.queue[(((c - target) % n) + n) % n]; setTimeout(() => MV.engine.play(id), 140); }
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  function carousel() {
    const box = $('#carousel'), q = st.queue, n = q.length, c = Math.max(0, q.indexOf(st.currentId));
    if (!n) { cards.forEach(x => x.remove()); cards.clear(); return; }
    const near = [];
    for (let d = -3; d <= 3; d++) { const i = ((c + d) % n + n) % n; if (!near.includes(i)) near.push(i); }
    const keep = new Set(near.map(i => q[i]));
    for (const [id, node] of cards) if (!keep.has(id)) { node.remove(); cards.delete(id); }
    near.forEach(i => {
      const id = q[i];
      const t = S.track(id);
      let card = cards.get(id);
      if (!card) {
        card = el('div', { className: 'card glass', tabIndex: 0, onclick: () => { if (!moved) MV.engine.play(id); }, onkeydown: e => { if (e.key === 'Enter') MV.engine.play(id); } },
          el('img', { src: t.cover, alt: '', draggable: false }), el('b', { textContent: t.title }), el('small', { textContent: t.artist }));
        cards.set(id, card); box.append(card);
      }
      let o = i - c; if (o > n / 2) o -= n; if (o < -n / 2) o += n;
      card._o = o; place(card, o);
      card.tabIndex = Math.abs(o) > cfg().max ? -1 : 0;
      card.classList.toggle('center', o === 0);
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
      drag();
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
        if ('playing' in changed) document.body.classList.toggle('playing', st.playing);
        bar(changed);
      });
    }
  };
})();
