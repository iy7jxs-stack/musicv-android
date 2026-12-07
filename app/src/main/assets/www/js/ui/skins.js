/* Apariencias: Principal + 5. Cambian la distribución; los colores salen de la portada. */
(() => {
  const { $, el, icon } = MV, S = MV.store, st = S.state;
  const SKINS = {
    main: { name: 'Principal', max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] },
    s1: { name: 'Portada grande', max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] },
    s2: { name: 'Galería', max: 3, xs: [0, 160, 285, 402], sc: [1, .72, .68, .61], rot: [0, 14, 18, 18] },
    s3: { name: 'Radial', max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] },
    s4: { name: 'Lista lateral', max: 2, xs: [0, 144, 247], sc: [1, .74, .54], rot: [0, 8, 10] },
    s5: { name: 'Paneles', max: 2, xs: [0, 180, 286, 360], sc: [1, .86, .76, .6], rot: [0, 22, 32, 38] }
  };
  /* Dibujos esquemáticos para el selector */
  const R = (x, y, w, h, o = .5, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" opacity="${o}"/>`;
  const preview = {
    main: R(44, 4, 32, 14, .6) + [8, 26, 44, 62, 80].map((x, i) => R(x + 6 - (i === 2 ? 4 : 0), 30, i === 2 ? 26 : 18, i === 2 ? 26 : 18, .4)).join('') + R(30, 54, 60, 8, .35, 4) + R(8, 24, 18, 30, .15),
    s1: R(44, 3, 32, 12, .6) + R(8, 20, 24, 36, .15) + R(42, 24, 30, 32, .55, 3) + R(36, 58, 48, 4, .3) + R(82, 44, 4, 4, .5, 2),
    s2: R(44, 3, 32, 12, .6) + [6, 22, 38, 62, 76, 90, 104].map((x, i) => R(x, i === 3 ? 22 : 26, i === 3 ? 22 : 14, i === 3 ? 22 : 14, .45)).join('') + R(20, 52, 80, 3, .3) + R(30, 60, 60, 4, .3),
    s3: R(44, 3, 32, 12, .6) + `<circle cx="60" cy="36" r="17" fill="#fff" opacity=".5"/><circle cx="60" cy="36" r="22" fill="none" stroke="#fff" opacity=".4" stroke-dasharray="3 3"/>` + [0, 1, 2, 3].map(i => R(88 + (i % 2 ? 3 : 0), 18 + i * 9, 8, 6, .4)).join('') + R(8, 20, 24, 32, .15) + R(30, 58, 60, 4, .3),
    s4: R(44, 3, 32, 12, .6) + [6, 16, 28, 44, 56].map((x, i) => R(x, i === 2 ? 22 : 26, i === 2 ? 20 : 12, i === 2 ? 20 : 12, .45)).join('') + R(78, 16, 36, 44, .2, 4) + R(6, 50, 60, 3, .3) + R(10, 58, 52, 4, .3),
    s5: R(44, 3, 32, 12, .6) + R(6, 20, 26, 34, .2, 3) + R(36, 18, 48, 38, .45, 3) + R(88, 20, 26, 34, .2, 3) + R(40, 58, 40, 6, .4, 3)
  };
  const D = n => ['main', 's1', 's2', 's3', 's4', 's5'].includes(n) ? n : 'main';
  let before = null;  /* apariencia guardada mientras se ve la letra */

  function apply(name) {
    const n = D(name);
    document.body.dataset.skin = n; document.body.classList.toggle('alt', n !== 'main');
    $('#queue').classList.remove('closed');
    MV.home.carousel(); renderAll();
  }
  const fmt = MV.time;

  /* ---------- Portada grande y Galería ---------- */
  function simple() {
    const t = S.current(); if (!t) return;
    $('#bigCard img').src = t.cover; $('#bigCard b').textContent = t.title; $('#bigCard small').textContent = t.album && t.album !== 'Sin álbum' ? t.album : 'Álbum';
    $('#subTitle b').textContent = t.album && t.album !== 'Sin álbum' ? t.album : t.title; $('#subTitle small').textContent = t.artist;
  }

  /* ---------- Radial: anillo de progreso y volumen + rueda ---------- */
  const pt = (deg, r) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
  const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const PR = [-52, 52], VR = [128, 232], RAD = 152;
  function ring() {
    const t = S.current(); if (!t) return;
    const p = st.duration ? Math.min(1, st.time / st.duration) : 0, v = st.muted ? 0 : st.volume / 100;
    $('#rpTrack').setAttribute('d', arc(PR[0], PR[1], RAD)); $('#rpHit').setAttribute('d', arc(PR[0], PR[1], RAD));
    $('#rvTrack').setAttribute('d', arc(VR[0], VR[1], RAD)); $('#rvHit').setAttribute('d', arc(VR[0], VR[1], RAD));
    const pa = PR[0] + (PR[1] - PR[0]) * p, va = VR[0] + (VR[1] - VR[0]) * v;
    $('#rpFill').setAttribute('d', p > .002 ? arc(PR[0], pa, RAD) : ''); $('#rvFill').setAttribute('d', v > .002 ? arc(VR[0], va, RAD) : '');
    const [px, py] = pt(pa, RAD), [vx, vy] = pt(va, RAD);
    $('#rpDot').setAttribute('cx', px); $('#rpDot').setAttribute('cy', py); $('#rvDot').setAttribute('cx', vx); $('#rvDot').setAttribute('cy', vy);
    const img = $('#ringCover img'); if (img.dataset.id !== t.id) { img.dataset.id = t.id; img.src = t.cover; $('#rTitle').textContent = t.title; $('#rArtist').textContent = t.artist; }
    $('#rTime').textContent = `${fmt(st.time)}   ${fmt(st.duration)}`;
  }
  function dragArc(hit, apply) {
    hit.addEventListener('pointerdown', e => {
      const svg = hit.ownerSVGElement, r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      hit.setPointerCapture(e.pointerId);
      const move = ev => { let a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI; apply(a); };
      const up = () => { hit.removeEventListener('pointermove', move); hit.removeEventListener('pointerup', up); };
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerup', up); move(e);
    });
  }
  let wheelOff = 0, wheelFor = null;
  function wheel() {
    const box = $('#wheel'), q = st.queue, c = Math.max(0, q.indexOf(st.currentId));
    if (!q.length) return box.replaceChildren();
    if (wheelFor !== st.currentId) { wheelFor = st.currentId; wheelOff = 0; }
    const f = ((c + wheelOff) % q.length + q.length) % q.length;
    box.replaceChildren(...[-3, -2, -1, 0, 1, 2, 3].filter(o => q.length > Math.abs(o) * 2 || o === 0).map(o => {
      const id = q[((f + o) % q.length + q.length) % q.length], t = S.track(id);
      const n = el('div', { className: 'wi' + (o === 0 ? ' c' : ''), title: t.title, onclick: () => MV.engine.play(id) }, el('img', { src: t.cover, alt: '' }), el('span', { textContent: t.title }));
      n.style.transform = `rotate(${o * 14}deg) translate(calc(190 * var(--u)), -50%)`;
      n.style.opacity = [1, .85, .6, .38][Math.abs(o)];
      return n;
    }));
  }

  /* ---------- Paneles ---------- */
  function panels() {
    const t = S.current(); if (!t) return;
    const main = (t.artists || [t.artist])[0], by = (MV.library.artistIndex().get(main.toLowerCase())?.tracks || [t]).slice(0, 4), albums = [...new Set(st.tracks.filter(x => x.artist === t.artist).map(x => x.album))].slice(0, 3);
    $('.acBg').style.backgroundImage = `url("${t.cover}")`;
    $('#acName').textContent = (t.artists || [t.artist]).join(', '); $('#acPlaying').textContent = `Reproduciendo «${t.title}»`;
    $('#acPop').replaceChildren(...by.map((x, i) => el('li', { onclick: () => MV.engine.play(x.id) }, el('em', { textContent: i + 1 }), el('img', { src: x.cover, alt: '' }),
      el('div', { className: 'txt' }, el('b', { textContent: x.title }), el('small', { textContent: x.album })), el('span', { textContent: x.duration ? fmt(x.duration) : '' }))));
    $('#acAlb').replaceChildren(...albums.map(a => { const l = st.tracks.filter(x => x.artist === t.artist && x.album === a);
      return el('div', { className: 'alb', onclick: () => MV.engine.play(l[0].id) }, el('img', { src: l[0].cover, alt: '' }), el('div', { className: 'txt' }, el('b', { textContent: a }), el('small', { textContent: `Álbum · ${l.length}` }))); }));
    $('#nowCard>img').src = t.cover; $('#nTitle').textContent = t.title; $('#nArtist').textContent = t.artist;
  }
  function state(changed) {
    icon($('#acPlay'), st.playing ? 'pause' : 'play');
    $('#acFav').classList.toggle('on', st.favorites.includes(st.currentId)); $('#nFav').classList.toggle('on', st.favorites.includes(st.currentId));
    icon($('#nVol'), st.muted || !st.volume ? 'muted' : 'vol');
  }

  /* ---------- barras de progreso adicionales ---------- */
  const seeks = [['#seek2', '#sCur', '#sDur'], ['#seek3', '#nCur', '#nDur']];
  let dragging = false;
  const paint = (i, r) => i.style.setProperty('--p', r * 100 + '%');
  function seekBars() {
    const r = st.duration ? st.time / st.duration : 0;
    for (const [i, c, d] of seeks) { if (!dragging) { $(i).value = r * 1000; paint($(i), r); $(c).textContent = fmt(st.time); } $(d).textContent = fmt(st.duration); }
  }

  function renderAll(changed = {}) {
    const k = st.skin, onlyTime = Object.keys(changed).length === 1 && 'time' in changed;
    if (k === 's1' || k === 's2') simple();
    if (k === 's3') { ring(); if (!Object.keys(changed).length || 'currentId' in changed || 'queue' in changed) wheel(); }
    if (k === 's5') { if (!onlyTime && ('currentId' in changed || 'tracks' in changed || !Object.keys(changed).length)) panels(); state(); }
    seekBars();
  }

  MV.skins = {
    cfg: () => SKINS[D(st.skin)], list: SKINS, preview,
    set(name) { S.set({ skin: D(name) }); apply(name); },
    /* la letra usa siempre el diseño base; al cerrar vuelve la apariencia elegida */
    enterLyrics() { before = st.skin; document.body.dataset.skin = 'main'; document.body.classList.remove('alt'); MV.home.carousel(); },
    leaveLyrics() { if (before) apply(before); before = null; },
    init() {
      $('#qRefresh').onclick = () => { const cur = st.currentId, rest = st.queue.filter(x => x !== cur); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } S.set({ queue: [cur, ...rest] }); MV.toast('Lista mezclada'); };
      $('#qSearch').onclick = () => $('[data-act=search]').click();
      $('#otherLyrics').onclick = () => MV.lyrics.load();
      $('#acPlay').onclick = () => MV.engine.toggle();
      for (const id of ['#acFav', '#nFav']) $(id).onclick = () => $('#fav').click();
      $('#acMore').onclick = e => $('#more').click();
      $('#acSearch').onclick = () => $('[data-act=search]').click();
      $('#nVol').onclick = () => $('#volBtn').click();
      for (const [i, c] of seeks) { const inp = $(i); inp.oninput = e => { dragging = true; const r = e.target.value / 1000; paint(inp, r); $(c).textContent = fmt(r * st.duration); };
        inp.onchange = e => { dragging = false; MV.engine.seek(e.target.value / 1000 * st.duration); }; }
      dragArc($('#rpHit'), a => { MV.engine.seek(Math.min(1, Math.max(0, (a - PR[0]) / (PR[1] - PR[0]))) * st.duration); });
      dragArc($('#rvHit'), a => { if (a < 0) a += 360; MV.engine.volume(Math.round(Math.min(1, Math.max(0, (a - VR[0]) / (VR[1] - VR[0]))) * 100), false); });
      $('#wheel').addEventListener('wheel', e => { e.preventDefault(); wheelOff += Math.sign(e.deltaY); wheel(); }, { passive: false });
      $('#ringCover').style.pointerEvents = 'none';
      S.on((s, c) => {
        if ('skin' in c || before != null) return;   /* con la letra abierta no se dibuja la apariencia */
        renderAll(c);
      });
      st.skin = D(st.skin); apply(st.skin);
    }
  };
})();
