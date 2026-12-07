/* Paneles, menú principal y menú de canción. */
(() => {
  const { $, el } = MV, S = MV.store, st = S.state;
  let onTick = null;
  const sheet = $('#sheet'), overlay = $('#overlay'), pop = $('#pop');

  function open(title, ...body) {
    onTick = null; pop.hidden = true; sheet.classList.remove('wide', 'search');
    sheet.replaceChildren(el('div', { className: 'shead' }, el('h2', { textContent: title }), el('button', { className: 'btn', textContent: 'Volver', onclick: close })), ...body.flat(Infinity).filter(Boolean));
    overlay.hidden = false;
  }
  function close() { if (st.dj === 'manual') MV.engine.djMode(null); overlay.hidden = true; pop.hidden = true; onTick = null; }
  const note = t => el('p', { className: 'note', textContent: t });
  const btn = (text, onclick, cls = '') => el('button', { className: 'btn ' + cls, textContent: text, onclick });
  const enqueue = id => { if (st.queue.includes(id)) return MV.toast('Ya está en la cola'); S.set({ queue: [...st.queue, id] }); MV.toast('Agregada a la cola'); };
  const row = (t, type = 'Canción') => el('div', { className: 'item' }, el('img', { src: t.cover, alt: '', loading: 'lazy' }),
    el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: `${t.artist} · ${type}` })),
    btn('Reproducir', () => MV.engine.play(t.id)), btn('A la cola', () => enqueue(t.id)));
  const rows = (ids, empty) => ids.length ? paged(ids.map(S.track), row) : [note(empty)];
  /* Las listas largas se muestran de 60 en 60 */
  function paged(items, make) {
    const box = el('div'), more = btn('Mostrar más', () => add());
    let shown = 0;
    const add = () => { items.slice(shown, shown + 60).forEach(x => box.insertBefore(make(x), more)); shown += 60; if (shown >= items.length) more.remove(); };
    box.append(more); add(); return [box];
  }
  const playList = ids => { if (!ids.length) return; S.set({ queue: [...ids] }); MV.engine.play(ids[0]); close(); };
  const L = () => MV.library, cmp = (a, b) => L().collator.compare(a, b);
  const names = t => (t.artists || [t.artist]).join(', ');
  const group = key => {
    if (key === 'artist') return [...L().artistIndex().values()].sort((x, y) => cmp(x.name, y.name)).map(a => artistRow(a));
    const albums = new Map(); st.tracks.forEach(t => { if (!albums.has(t.album)) albums.set(t.album, []); albums.get(t.album).push(t); });
    return [...albums].sort((x, y) => cmp(x[0], y[0])).map(([name, list]) => albumRow(name, list));
  };
  const albumRow = (name, list) => el('div', { className: 'item' }, el('img', { src: list[0].cover, alt: '', loading: 'lazy' }),
    el('div', { className: 'txt' }, el('b', { textContent: name }), el('small', { textContent: `Álbum · ${list.length} canciones` })),
    btn('Ver', () => open(name, list.map(t => row(t)))), btn('Reproducir', () => playList(list.map(t => t.id))));
  const artistRow = a => el('div', { className: 'item' }, el('img', { src: a.tracks[0].cover, alt: '', loading: 'lazy', style: 'border-radius:50%' }),
    el('div', { className: 'txt' }, el('b', { textContent: a.name }), el('small', { textContent: `Artista · ${a.tracks.length} ${a.tracks.length === 1 ? 'canción' : 'canciones'}` })),
    btn('Ver', () => artistPage(a.name)), btn('Reproducir', () => playList(a.tracks.map(t => t.id))));
  /* Página de un artista: todas las canciones donde participa (como principal o invitado) */
  function artistPage(name) {
    const a = L().artistIndex().get(name.toLowerCase()); if (!a) return;
    const list = [...a.tracks].sort(L().byTitle), ids = list.map(t => t.id), shuffled = () => [...ids].sort(() => Math.random() - .5);
    open(a.name, el('div', { className: 'artHero' }, el('img', { src: list[0].cover, alt: '' }), el('div', {}, el('b', { textContent: a.name }), el('small', { textContent: `${list.length} ${list.length === 1 ? 'canción' : 'canciones'} en tu biblioteca` }))),
      el('div', { className: 'row' }, btn('Reproducir', () => playList(ids), 'on'), btn('Aleatorio', () => { const l = shuffled(); S.set({ queue: l }); MV.engine.play(l[0]); close(); })),
      el('div', { className: 'srows' }, list.map(t => srow(t, () => { S.set({ queue: ids }); MV.engine.play(t.id); }))));
  }
  const playlistsSorted = () => [...st.playlists].sort((x, y) => cmp(x.name, y.name));
  /* Fila al estilo Spotify: portada, título, «Canción · artistas»; la que suena va resaltada */
  function srow(t, tap, type = 'Canción') {
    const r = el('button', { className: 'srow' + (t.id === st.currentId ? ' now' : ''), onclick: tap }, el('img', { src: t.cover, alt: '', loading: 'lazy' }),
      el('span', { className: 'stx' }, el('b', { textContent: t.title }), el('small', { textContent: `${type} · ${names(t)}` })));
    r.append(el('span', { className: 'sadd', title: 'Agregar a la cola', textContent: '+', onclick: e => { e.stopPropagation(); enqueue(t.id); } }));
    return r;
  }
  function pickFile(accept, done) { const f = $('#fileExtra'); f.value = ''; f.accept = accept; f.onchange = () => f.files[0] && done(f.files[0]); f.click(); }

  function newPlaylist(first) {
    const name = el('input', { className: 'field', placeholder: 'Nombre de la playlist', maxLength: 60 });
    open('Nueva playlist', name, btn('Crear', () => {
      if (!name.value.trim()) return MV.toast('Escribe un nombre');
      S.set({ playlists: [...st.playlists, { name: name.value.trim(), ids: first ? [first] : [] }] }); library('Playlists');
    }));
  }
  const playlistRow = p => { const ids = p.ids.filter(S.track); return el('div', { className: 'item' },
    el('div', { className: 'txt' }, el('b', { textContent: p.name }), el('small', { textContent: `Playlist · ${ids.length} canciones` })),
    btn('Ver', () => open(p.name, rows(ids, 'Playlist vacía. Agrega canciones desde el botón ··· del reproductor.'))), btn('Reproducir', () => playList(ids))); };

  /* Fila de Mi música: reproducir, poner en cola y eliminar con un tachito (pide confirmar) */
  const trashBtn = (t, again) => { const b = el('button', { className: 'trash', title: 'Eliminar de Mi música' }); MV.icon(b, 'trash');
    b.onclick = async () => {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.append(' ¿Eliminar?'); clearTimeout(b._h); b._h = setTimeout(() => { b.classList.remove('sure'); b.replaceChildren(); MV.icon(b, 'trash'); }, 3000); return; }
      if (await MV.library.remove(t.id)) { MV.toast(`«${t.title}» eliminada de Mi música`); again(); }
    }; return b; };
  const libRow = (t, again) => el('div', { className: 'item' }, el('img', { src: t.cover, alt: '', loading: 'lazy' }),
    el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: t.artist })),
    btn('Reproducir', () => MV.engine.play(t.id)), btn('A la cola', () => enqueue(t.id)), trashBtn(t, again));

  function library(tab = 'Mi música', q = '') {
    const tabs = ['Mi música', 'Favoritos', 'Playlists', 'Álbumes', 'Artistas', 'Historial'];
    const body = {
      'Mi música': () => {
        const list = el('div'), count = el('p', { className: 'note' });
        let fill = () => { const f = input.value.trim().toLowerCase(), items = st.tracks.filter(t => !f || `${t.title} ${names(t)} ${t.album}`.toLowerCase().includes(f));
          count.textContent = `${st.tracks.length} canciones en tu biblioteca` + (f ? ` · ${items.length} coinciden` : '');
          list.replaceChildren(...(items.length ? paged(items, t => libRow(t, () => library('Mi música', input.value))) : [note('Ninguna canción coincide.')])); };
        const input = el('input', { className: 'field', type: 'search', placeholder: 'Buscar canción o artista', value: q, oninput: fill });
        const artists = [...L().artistIndex().values()].map(a => a.name).sort(cmp);
        const chips = el('div', { className: 'row' }, artists.slice(0, 12).map(a => btn(a, () => { input.value = a; fill(); })));
        const playAll = (ids, shuffle) => { const l = shuffle ? [...ids].sort(() => Math.random() - .5) : ids; S.set({ queue: l }); MV.engine.play(l[0]); };
        const head = el('div', { className: 'row' });
        const fill0 = fill; fill = () => { fill0(); const f = input.value.trim().toLowerCase(), hit = artists.find(a => f && a.toLowerCase() === f) || (f.length > 2 ? artists.find(a => a.toLowerCase().includes(f)) : null), ids = (hit ? (L().artistIndex().get(hit.toLowerCase())?.tracks || []) : st.tracks.filter(t => !f || `${t.title} ${names(t)} ${t.album}`.toLowerCase().includes(f))).map(t => t.id);
          head.replaceChildren(...(ids.length ? [btn(hit ? `Reproducir todo de ${hit} (${ids.length})` : `Reproducir todo (${ids.length})`, () => playAll(ids), 'on'), btn('Aleatorio', () => playAll(ids, true))] : [])); };
        input.oninput = fill; fill();
        return [el('div', { className: 'row' }, btn('Buscar música nueva', () => { MV.library.load(); library(); }, 'on'),
          st.hidden.length ? btn('Restaurar ocultas', () => { MV.library.restore(); library(); }) : null),
          note('La música de tu teléfono aparece sola. El tachito la quita de MusicV sin borrar el archivo.'), chips, head, input, count, list];
      },
      Favoritos: () => rows(st.favorites, 'Toca el corazón del reproductor para guardar canciones aquí.'),
      Playlists: () => [el('div', { className: 'row' }, btn('Nueva playlist', () => newPlaylist())), ...(st.playlists.length ? playlistsSorted().map(playlistRow) : [note('Aún no hay playlists.')])],
      Álbumes: () => group('album'), Artistas: () => group('artist'),
      Historial: () => rows(st.history, 'Sin reproducciones todavía.')
    }[tab]();
    open('Mi música', el('div', { className: 'row' }, tabs.map(n => btn(n, () => library(n), n === tab ? 'on' : ''))), body);
  }

  /* Búsqueda estilo Spotify: recientes que se conservan, filtros y filas con portada */
  function search() {
    const input = el('input', { type: 'search', placeholder: '¿Qué quieres escuchar?', enterkeyhint: 'search', autocomplete: 'off' }), out = el('div', { className: 'sOut' });
    const bar = el('div', { className: 'sBar glass' }, el('span', { className: 'sIco' }), input), chips = el('div', { className: 'chips' });
    MV.icon(bar.firstChild, 'search');
    const kinds = [['all', 'Todo'], ['track', 'Canciones'], ['artist', 'Artistas'], ['album', 'Álbumes'], ['playlist', 'Playlists']];
    let kind = 'all';
    const remember = e => S.set({ recent: [e, ...st.recent.filter(r => !(r.k === e.k && r.v === e.v))].slice(0, 20) });
    const forget = e => { S.set({ recent: st.recent.filter(r => !(r.k === e.k && r.v === e.v)) }); draw(); };
    const albumTracks = n => st.tracks.filter(t => t.album === n);
    const open1 = (k, v) => {
      remember({ k, v });
      if (k === 'track') { const t = S.track(v); if (t) { S.set({ queue: st.queue.includes(v) ? st.queue : [...st.queue, v] }); MV.engine.play(v); draw(); } }
      if (k === 'artist') artistPage(v);
      if (k === 'album') { const l = albumTracks(v); open(v, l.map(t => row(t))); }
      if (k === 'playlist') { const p = st.playlists.find(x => x.name === v); if (p) open(p.name, rows(p.ids.filter(S.track), 'Playlist vacía.')); }
    };
    const entry = (k, v, img, title, sub, round, rm) => {
      const r = el('button', { className: 'srow' + (k === 'track' && v === st.currentId ? ' now' : ''), onclick: () => open1(k, v) },
        el('img', { src: img || 'assets/nocover.svg', alt: '', loading: 'lazy', style: round ? 'border-radius:50%' : '' }),
        el('span', { className: 'stx' }, el('b', { textContent: title }), el('small', { textContent: sub })));
      if (rm) r.append(el('span', { className: 'sx', title: 'Quitar de recientes', textContent: '✕', onclick: e => { e.stopPropagation(); forget(rm); } }));
      else if (k === 'track') r.append(el('span', { className: 'sadd', title: 'Agregar a la cola', textContent: '+', onclick: e => { e.stopPropagation(); enqueue(v); } }));
      return r;
    };
    const fromRecent = r => {
      if (r.k === 'track') { const t = S.track(r.v); return t && entry('track', t.id, t.cover, t.title, `Canción · ${names(t)}`, false, r); }
      if (r.k === 'artist') { const a = L().artistIndex().get(r.v.toLowerCase()); return a && entry('artist', a.name, a.tracks[0].cover, a.name, 'Artista', true, r); }
      if (r.k === 'album') { const l = albumTracks(r.v); return l.length && entry('album', r.v, l[0].cover, r.v, `Álbum · ${l[0].artist}`, false, r); }
      const p = st.playlists.find(x => x.name === r.v); return p && entry('playlist', p.name, S.track(p.ids[0])?.cover, p.name, `Playlist · ${p.ids.length} canciones`, false, r);
    };
    function draw() {
      const q = input.value.trim(), f = L().collator, has = s => { s = s.toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => s.includes(w)); };
      chips.replaceChildren(...(q ? kinds.map(([k, n]) => el('button', { className: 'chip' + (k === kind ? ' on' : ''), textContent: n, onclick: () => { kind = k; draw(); } })) : []));
      if (!q) {
        const rec = st.recent.map(fromRecent).filter(Boolean);
        out.replaceChildren(...(rec.length ? [el('div', { className: 'sHead' }, el('h3', { textContent: 'Búsquedas recientes' }), el('button', { className: 'sClear', textContent: 'Borrar todo', onclick: () => { S.set({ recent: [] }); draw(); } })), ...rec]
          : [el('p', { className: 'note', textContent: 'Aquí quedarán las canciones y artistas que busques.' })]));
        return;
      }
      const parts = [], want = k => kind === 'all' || kind === k;
      const artists = [...L().artistIndex().values()].filter(a => has(a.name)).sort((x, y) => f.compare(x.name, y.name));
      if (want('track')) { const l = st.tracks.filter(t => has(`${t.title} ${names(t)} ${t.album}`)); l.slice(0, kind === 'all' ? 12 : 80).forEach(t => parts.push(entry('track', t.id, t.cover, t.title, `Canción · ${names(t)}`))); }
      if (want('artist')) artists.slice(0, kind === 'all' ? 5 : 60).forEach(a => parts.push(entry('artist', a.name, a.tracks[0].cover, a.name, `Artista · ${a.tracks.length} ${a.tracks.length === 1 ? 'canción' : 'canciones'}`, true)));
      if (want('album')) { const seen = new Set(); st.tracks.filter(t => has(t.album) && !seen.has(t.album) && seen.add(t.album)).slice(0, kind === 'all' ? 5 : 60).forEach(t => parts.push(entry('album', t.album, t.cover, t.album, `Álbum · ${t.artist}`))); }
      if (want('playlist')) playlistsSorted().filter(p => has(p.name)).forEach(p => parts.push(entry('playlist', p.name, S.track(p.ids[0])?.cover, p.name, `Playlist · ${p.ids.length} canciones`)));
      out.replaceChildren(...(parts.length ? parts : [el('p', { className: 'note', textContent: `Sin resultados para «${q}» en tu biblioteca.` })]));
    }
    input.oninput = draw;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
    open('Buscar', bar, chips, out); sheet.classList.add('search'); draw(); setTimeout(() => input.focus(), 80);
  }
  function explore() {
    const c = S.current(); if (!c) return;
    const related = st.tracks.filter(t => t.id !== c.id && (t.artist === c.artist || t.album === c.album));
    const unheard = st.tracks.filter(t => !st.history.includes(t.id)).slice(0, 4);
    open('Explorar', note(`Relacionado con «${c.title}» (mismo artista o álbum)`), related.length ? related.slice(0, 20).map(t => row(t)) : note('Nada relacionado todavía.'),
      note('Sin escuchar'), unheard.length ? unheard.map(t => row(t)) : note('Ya escuchaste todo.'), note('Álbumes'), group('album'), note('Artistas'), group('artist'),
      st.playlists.length ? [note('Playlists'), ...playlistsSorted().map(playlistRow)] : null);
  }

  function eq() {
    const names = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];
    const presets = { Plano: [0, 0, 0, 0, 0], 'Más graves': [7, 4, 0, 0, 0], Voz: [-3, -1, 4, 3, 0], Brillo: [0, 0, 0, 4, 7], Fiesta: [6, 2, -1, 2, 5] };
    open('Ecualizador', el('div', { className: 'row' }, Object.entries(presets).map(([n, v]) => btn(n, () => { MV.engine.eq([...v]); eq(); }, String(v) === String(st.eq) ? 'on' : ''))),
      names.map((n, i) => {
        const out = el('output', { textContent: st.eq[i] + ' dB' });
        return el('div', { className: 'band' }, el('span', { textContent: n }), el('input', { type: 'range', min: -12, max: 12, value: st.eq[i], 'aria-label': n,
          oninput: e => { const v = [...st.eq]; v[i] = +e.target.value; out.textContent = v[i] + ' dB'; MV.engine.eq(v); } }), out);
      }), btn('Restablecer', () => { MV.engine.eq([0, 0, 0, 0, 0]); eq(); }));
    sheet.querySelectorAll('input[type=range]').forEach(r => { const paint = () => r.style.setProperty('--p', (+r.value + 12) / 24 * 100 + '%'); paint(); r.addEventListener('input', paint); });
  }

  function authForm(mode = 'register') {
    const f = {}, err = el('p', { className: 'note err' }), field = (k, ph, type = 'text') => (f[k] = el('input', { className: 'field', placeholder: ph, type, autocomplete: k === 'pass' ? (mode === 'register' ? 'new-password' : 'current-password') : k === 'email' ? 'email' : 'off' }));
    const go = async () => { const e = await MV.account[mode === 'register' ? 'register' : 'login'](Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.value]))); if (e) { err.textContent = e; return; } MV.toast(mode === 'register' ? '¡Cuenta creada! Bienvenido a MusicV' : 'Sesión iniciada'); account(); };
    open(mode === 'register' ? 'Crear cuenta' : 'Iniciar sesión',
      el('div', { className: 'row' }, btn('Registrarme', () => authForm('register'), mode === 'register' ? 'on' : ''), btn('Ya tengo cuenta', () => authForm('login'), mode === 'login' ? 'on' : '')),
      mode === 'register' ? field('name', 'Nombre de usuario') : null, field('email', 'Correo electrónico', 'email'), field('pass', 'Contraseña', 'password'),
      mode === 'register' ? field('pass2', 'Repite la contraseña', 'password') : null, err,
      btn(mode === 'register' ? 'Crear mi cuenta' : 'Entrar', go, 'on'),
      note('Por ahora tu cuenta se guarda solo en este equipo (la contraseña se guarda cifrada, nunca en texto). Usar la misma cuenta en otros dispositivos y recuperar la contraseña necesita un servidor, que es una fase posterior.'));
    Object.values(f)[0]?.focus(); sheet.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
  }
  function account() { MV.account.user ? profile() : authForm('register'); }
  function profile() {
    const p = st.profile, u = MV.account.user;
    const name = el('input', { className: 'field', value: p.name, placeholder: 'Nombre de usuario', maxLength: 40 });
    const bio = el('input', { className: 'field', value: p.bio, placeholder: 'Biografía', maxLength: 160 });
    const photo = p.photo ? el('img', { className: 'avatar', src: p.photo, alt: 'Tu foto' }) : el('div', { className: 'avatar' });
    open('Perfil', el('div', { className: 'row' }, photo, el('div', { className: 'txt' }, el('b', { textContent: u.name }), el('small', { textContent: u.email })), btn('Cambiar fotografía', () => pickFile('image/*', async f => {
      const bmp = await createImageBitmap(f), c = el('canvas', { width: 200, height: 200 }), m = Math.min(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, 200, 200);
      S.set({ profile: { ...st.profile, photo: c.toDataURL('image/jpeg', .85) } }); profile();
    }))), name, bio, btn('Guardar perfil', () => { S.set({ profile: { ...st.profile, name: name.value.trim(), bio: bio.value.trim() } }); MV.toast('Perfil guardado'); }),
      note(`Playlists: ${st.playlists.length} · Favoritos: ${st.favorites.length} · Canciones en tu historial: ${st.history.length}`),
      el('div', { className: 'row' }, btn('Ver playlists', () => library('Playlists')), btn('Ver actividad', () => library('Historial')), btn('Ver favoritos', () => library('Favoritos'))),
      el('div', { className: 'row' }, btn('Cerrar sesión', () => { MV.account.logout(); close(); MV.gate.start(); })),
      note('Seguidores y seguidos necesitarán un servidor (fase posterior).'));
  }

  function applyFx() {
    const r = document.documentElement.style, f = st.fx;
    r.setProperty('--blur', f.blur + 'px'); r.setProperty('--glass', f.glass / 100); r.setProperty('--shine', f.shine / 100);
    document.body.classList.toggle('noanim', !f.anim);
  }
  const fxSlider = (label, key, max) => {
    const input = el('input', { type: 'range', min: 0, max, value: st.fx[key], 'aria-label': label, oninput: e => { S.set({ fx: { ...st.fx, [key]: +e.target.value } }); applyFx(); e.target.style.setProperty('--p', e.target.value / max * 100 + '%'); } });
    input.style.setProperty('--p', st.fx[key] / max * 100 + '%');
    return [el('label', { textContent: label }), input];
  };
  const fxToggle = (label, key, done) => btn(`${label}: ${st.fx[key] ? 'sí' : 'no'}`, () => { S.set({ fx: { ...st.fx, [key]: !st.fx[key] } }); applyFx(); MV.background.refresh(); done(); }, st.fx[key] ? 'on' : '');
  function appearance() {
    const grid = el('div', { className: 'skins' }, Object.entries(MV.skins.list).map(([k, v]) => {
      const b = el('button', { className: 'skin' + (st.skin === k ? ' on' : ''), title: v.name, onclick: () => { MV.skins.set(k); appearance(); } });
      b.innerHTML = `<img src="assets/skins/${k}.jpg" alt="Vista previa de ${v.name}"><span>${v.name}${k === 'main' ? ' · original' : ''}</span>`; return b; }));
    const bg = el('input', { type: 'range', min: 0, max: 40, value: st.fx.bg, 'aria-label': 'Desenfoque del fondo' }), out = el('output', { textContent: st.fx.bg + ' %' });
    bg.style.setProperty('--p', st.fx.bg / 40 * 100 + '%');
    bg.oninput = () => { S.set({ fx: { ...st.fx, bg: +bg.value } }); out.textContent = bg.value + ' %'; bg.style.setProperty('--p', bg.value / 40 * 100 + '%'); };
    const preset = v => { S.set({ fx: { ...st.fx, bg: v } }); appearance(); };
    open('Apariencia', note('Elige cómo se ve MusicV. Los colores y el resplandor salen de la portada de cada canción.'), grid,
      el('div', { className: 'row' }, btn('Fondo casi nítido (7 %)', () => preset(7), st.fx.bg <= 10 ? 'on' : ''), btn('Fondo totalmente desenfocado (como antes)', () => preset(40), st.fx.bg === 40 ? 'on' : '')),
      el('div', { className: 'band' }, el('span', { textContent: 'Desenfoque del fondo' }), bg, out),
      note('El desenfoque se aplica a la portada del fondo.'),
      fxSlider('Oscuridad del vidrio', 'glass', 85), colorSection());
  }
  function colorSection() {
    const f = { edge: 100, ui: 90, artColors: true, c1: '#ff7a59', c2: '#ff9f43', ...st.fx }, set = o => { S.set({ fx: { ...st.fx, ...o } }); MV.background.paint(); };
    const range = (label, key, min, max, unit = ' %') => { const i = el('input', { type: 'range', min, max, value: f[key] }), o = el('output', { textContent: f[key] + unit });
      i.style.setProperty('--p', (f[key] - min) / (max - min) * 100 + '%'); i.oninput = () => { set({ [key]: +i.value }); o.textContent = i.value + unit; i.style.setProperty('--p', (i.value - min) / (max - min) * 100 + '%'); }; return el('div', { className: 'band' }, el('span', { textContent: label }), i, o); };
    const pick = (k, label) => el('label', { className: 'colors' }, label, Object.assign(el('input', { type: 'color', value: f[k] }), { oninput: e => { set({ artColors: false, [k]: e.target.value }); } }));
    return el('div', {}, el('h3', { textContent: 'Colores y bordes', style: 'font-size:14px;margin:14px 0 4px' }),
      el('div', { className: 'row' }, btn(`Usar colores de la portada: ${f.artColors ? 'sí' : 'no'}`, () => { set({ artColors: !f.artColors }); appearance(); }, f.artColors ? 'on' : ''), fxToggle('Iluminación', 'ambient', appearance)),
      el('div', { className: 'colors' }, pick('c1', 'Principal'), pick('c2', 'Borde')),
      range('Borde luminoso', 'edge', 0, 200), range('Tamaño de botones', 'ui', 70, 130),
      el('div', { className: 'row' }, btn('Restablecer como antes', () => { set({ edge: 100, ui: 90, artColors: true, bg: 7, ambient: true }); MV.background.refresh(); appearance(); })));
  }
  function effects() {
    open('Efectos visuales', fxSlider('Reflejos', 'shine', 40), fxSlider('Intensidad Glass', 'glass', 85),
      el('div', { className: 'row' }, fxToggle('Animaciones', 'anim', effects)));
  }
  const dj = () => MV.dj(open);
  const info = () => open('Información', el('div', { className: 'row' }, el('img', { src: 'assets/logo.png', width: 72, height: 72, alt: 'Logotipo MusicV' }), el('h2', { textContent: 'MusicV' })),
    note('Versión 0.8.0 · Android.'), note('MusicV no usa internet. Reproduce la música de tu teléfono. Iconos propios.'));
  const quit = () => open('Cerrar', note('¿Cerrar MusicV?'), el('div', { className: 'row' }, btn('Cerrar la aplicación', () => {
    AndroidBridge.exit();
  }), btn('Cancelar', close)), note('Para cerrar sesión entra en Perfil.'));

  function popup(anchor, items) {
    if (!pop.hidden && pop._anchor === anchor) return pop.hidden = true;
    pop._anchor = anchor;
    pop.replaceChildren(...items.map(([label, fn]) => el('button', { textContent: label, onclick: () => { pop.hidden = true; fn(); } })));
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    pop.style.top = (r.bottom + 8 + h < innerHeight ? r.bottom + 8 : r.top - h - 8) + 'px';
  }
  const mainMenu = a => popup(a, [['Mi música', () => library()], ['Apariencia', appearance], ['DJ Music Mix', dj], ['Efectos visuales', effects], ['Ecualizador', eq],
    ['Información', info], ['Cerrar', quit]]);
  const sleepMenu = a => popup(a, [...[15, 30, 45, 60, 90].map(m => [`Apagar en ${m} min`, () => MV.sleep.set(m)]), ...(st.sleepAt ? [['Cancelar temporizador', () => MV.sleep.set(0)]] : [])]);
  const trackMenu = (a, id) => popup(a, [['Reproducir', () => MV.engine.play(id)], ['Quitar de la cola', () => { if (st.queue.length > 1) { const was = st.currentId === id; if (was) MV.engine.next(); S.set({ queue: st.queue.filter(x => x !== id) }); } }], ['Eliminar de Mi música', async () => { if (await MV.library.remove(id)) MV.toast('Eliminada de Mi música'); }]]);

  const details = () => { const t = S.current(); if (t) open('Información de la canción', row(t), note(`Álbum: ${t.album}`), note(`Duración: ${MV.time(st.duration)}`), note('Fuente: archivo de tu teléfono')); };
  function songMenu(a) {
    const t = S.current(); if (!t) return;
    const of = key => open(t[key], st.tracks.filter(x => x[key] === t[key]).map(x => row(x)));
    popup(a, [
      ['Agregar a playlist', () => st.playlists.length ? open('Agregar a playlist', st.playlists.map(p => el('div', { className: 'row' }, btn(p.name, () => {
        if (!p.ids.includes(t.id)) p.ids.push(t.id); S.set({ playlists: [...st.playlists] }); close(); MV.toast('Agregada a ' + p.name); }))), btn('Nueva playlist', () => newPlaylist(t.id))) : newPlaylist(t.id)],
      ...(st.queue.includes(t.id) ? [] : [['Agregar a la cola', () => enqueue(t.id)]]),
      ['Ver álbum', () => of('album')], ['Ver artista', () => { const l = t.artists || [t.artist]; l.length === 1 ? artistPage(l[0]) : open('Artistas de esta canción', l.map(n => artistRow(L().artistIndex().get(n.toLowerCase())))); }], ['Ver información', details],
      ...(st.queue.length > 1 && st.queue.includes(t.id) ? [['Quitar de la cola', () => { const was = st.playing; MV.engine.next(); S.set({ queue: st.queue.filter(x => x !== t.id) }); if (!was) MV.engine.audio.pause(); }]] : [])
    ]);
  }

  MV.panels = {
    sleepMenu, trackMenu, library, account, close, artistPage,
    init() {
      const acts = { add: () => { MV.library.load(); MV.toast('Biblioteca actualizada'); }, profile: account, search, explore, eq, lib: () => library(), look: appearance, dj, fx: effects, info, quit };
      const side = $('#side'), items = [['play', 'Mi música', 'lib'], ['refresh', 'Buscar música nueva', 'add'], ['target', 'Apariencia', 'look'], ['shuffle', 'DJ Music Mix', 'dj'], ['sliders', 'Efectos visuales', 'fx'], ['sliders', 'Ecualizador', 'eq'], ['search', 'Buscar', 'search'], 'hr', ['user', 'Perfil y cuenta', 'profile'], ['bubble', 'Información', 'info'], ['dots', 'Cerrar MusicV', 'quit']];
      const who = el('div', { className: 'who' }); side.append(who);
      items.forEach(i => { if (i === 'hr') return side.append(el('hr')); const b = el('button', { onclick: () => { document.body.classList.remove('side'); acts[i[2]](b); } }, el('span'), i[1]); MV.icon(b.firstChild, i[0]); side.append(b); });
      const refreshWho = () => who.textContent = MV.account.user ? `Sesión: ${MV.account.user.name}` : 'Sin cuenta · regístrate en Perfil'; refreshWho(); S.on((s2, c) => 'session' in c && refreshWho());
      $('#sideTab').onclick = e => { e.stopPropagation(); document.body.classList.toggle('side'); };
      document.addEventListener('click', e => { if (!e.target.closest('#side')) document.body.classList.remove('side'); });
      document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => acts[b.dataset.act](b));
      $('#more').onclick = e => songMenu(e.currentTarget);
      $('#thumb').onclick = details;
      overlay.onclick = e => { if (e.target === overlay) close(); };
      addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !pop._anchor.contains(e.target)) pop.hidden = true; });
      addEventListener('keydown', e => {
        if (e.key === 'Escape') close();
        if (!overlay.hidden || e.target.closest('input,button,li,.card')) return;
        if (e.code === 'Space') { e.preventDefault(); MV.engine.toggle(); }
        if (e.key === 'ArrowRight') MV.engine.next();
        if (e.key === 'ArrowLeft') MV.engine.prev();
      });
      S.on((s, c) => 'time' in c && onTick && onTick());
      applyFx();
    }
  };
})();
