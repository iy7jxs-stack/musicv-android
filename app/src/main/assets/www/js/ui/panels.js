/* Paneles, menú principal y menú de canción. */
(() => {
  const { $, el } = MV, S = MV.store, st = S.state;
  let onTick = null;
  const sheet = $('#sheet'), overlay = $('#overlay'), pop = $('#pop');

  function open(title, ...body) {
    onTick = null; pop.hidden = true; sheet.classList.remove('wide');
    sheet.replaceChildren(el('div', { className: 'shead' }, el('h2', { textContent: title }), el('button', { className: 'btn', textContent: 'Volver', onclick: close })), ...body.flat(Infinity).filter(Boolean));
    overlay.hidden = false;
  }
  function close() { if (st.dj === 'manual') MV.engine.djMode(null); overlay.hidden = true; pop.hidden = true; onTick = null; }
  const note = t => el('p', { className: 'note', textContent: t });
  const btn = (text, onclick, cls = '') => el('button', { className: 'btn ' + cls, textContent: text, onclick });
  const enqueue = id => { if (st.queue.includes(id)) return MV.toast('Ya está en la cola'); S.set({ queue: [...st.queue, id] }); MV.toast('Agregada a la cola'); };
  const row = (t, type = 'Canción') => el('div', { className: 'item' }, el('img', { src: t.cover, alt: '' }),
    el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: `${t.artist} · ${type}` })),
    btn('Reproducir', () => MV.engine.play(t.id)), btn('A la cola', () => enqueue(t.id)));
  const rows = (ids, empty) => ids.length ? ids.map(id => row(S.track(id))) : [note(empty)];
  const playList = ids => { if (!ids.length) return; S.set({ queue: [...ids] }); MV.engine.play(ids[0]); close(); };
  const group = key => [...new Set(st.tracks.map(t => t[key]))].map(name => {
    const list = st.tracks.filter(t => t[key] === name);
    return el('div', { className: 'item' }, el('img', { src: list[0].cover, alt: '' }),
      el('div', { className: 'txt' }, el('b', { textContent: name }), el('small', { textContent: `${key === 'album' ? 'Álbum' : 'Artista'} · ${list.length} canciones` })),
      btn('Ver', () => open(name, list.map(t => row(t)))), btn('Reproducir', () => playList(list.map(t => t.id))));
  });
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
  const libRow = (t, again) => el('div', { className: 'item' }, el('img', { src: t.cover, alt: '' }),
    el('div', { className: 'txt' }, el('b', { textContent: t.title }), el('small', { textContent: `${t.artist}${t.isVideo ? ' · con video' : ''}${t.local ? '' : ' · demostración'}` })),
    btn('Reproducir', () => MV.engine.play(t.id)), btn('A la cola', () => enqueue(t.id)), trashBtn(t, again));

  function library(tab = 'Mi música', q = '') {
    const tabs = ['Mi música', 'Favoritos', 'Playlists', 'Álbumes', 'Artistas', 'Historial'];
    const body = {
      'Mi música': () => {
        const list = el('div'), count = el('p', { className: 'note' });
        let fill = () => { const f = input.value.trim().toLowerCase(), items = st.tracks.filter(t => !f || `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(f));
          count.textContent = `${st.tracks.length} canciones en tu biblioteca` + (f ? ` · ${items.length} coinciden` : '');
          list.replaceChildren(...(items.length ? items.map(t => libRow(t, () => library('Mi música', input.value))) : [note('Ninguna canción coincide.')])); };
        const input = el('input', { className: 'field', type: 'search', placeholder: 'Buscar canción o artista', value: q, oninput: fill });
        const artists = [...new Set(st.tracks.map(t => t.artist))].filter(a => !/desconocido/i.test(a)).sort();
        const chips = el('div', { className: 'row' }, artists.slice(0, 12).map(a => btn(a, () => { input.value = a; fill(); })));
        const playAll = (ids, shuffle) => { const l = shuffle ? [...ids].sort(() => Math.random() - .5) : ids; S.set({ queue: l }); MV.engine.play(l[0]); };
        const head = el('div', { className: 'row' });
        const fill0 = fill; fill = () => { fill0(); const f = input.value.trim().toLowerCase(), hit = artists.find(a => f && a.toLowerCase() === f) || (f.length > 2 ? artists.find(a => a.toLowerCase().includes(f)) : null), ids = (hit ? st.tracks.filter(t => t.artist === hit) : st.tracks.filter(t => !f || `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(f))).map(t => t.id);
          head.replaceChildren(...(ids.length ? [btn(hit ? `Reproducir todo de ${hit} (${ids.length})` : `Reproducir todo (${ids.length})`, () => playAll(ids), 'on'), btn('Aleatorio', () => playAll(ids, true))] : [])); };
        input.oninput = fill; fill();
        return [el('div', { className: 'row' }, btn('Agregar música o videos', () => $('#fileMusic').click(), 'on'), !window.AndroidBridge && btn('Salida de audio', output),
          st.hidden.length ? btn('Restaurar demostración', () => { MV.library.restoreDemos(); setTimeout(() => library('Mi música'), 200); }) : null),
          note('Tu biblioteca completa. El tachito elimina la canción de MusicV (tus archivos originales no se tocan). MusicV solo accede a los archivos que tú selecciones.'), chips, head, input, count, list];
      },
      Favoritos: () => rows(st.favorites, 'Toca el corazón del reproductor para guardar canciones aquí.'),
      Playlists: () => [el('div', { className: 'row' }, btn('Nueva playlist', () => newPlaylist())), ...(st.playlists.length ? st.playlists.map(playlistRow) : [note('Aún no hay playlists.')])],
      Álbumes: () => group('album'), Artistas: () => group('artist'),
      Historial: () => rows(st.history, 'Sin reproducciones todavía.')
    }[tab]();
    open('Mi música', el('div', { className: 'row' }, tabs.map(n => btn(n, () => library(n), n === tab ? 'on' : ''))), body);
  }

  function search() {
    const input = el('input', { className: 'field', type: 'search', placeholder: 'Canciones, artistas, álbumes o playlists' }), out = el('div');
    input.oninput = () => {
      const q = input.value.trim().toLowerCase(), has = s => s.toLowerCase().includes(q);
      if (!q) return out.replaceChildren();
      const hits = [...st.tracks.filter(t => has(t.title)).map(t => row(t)),
        ...group('artist').filter(n => has(n.querySelector('b').textContent)),
        ...group('album').filter(n => has(n.querySelector('b').textContent)),
        ...st.playlists.filter(p => has(p.name)).map(playlistRow)];
      out.replaceChildren(...(hits.length ? hits : [note('Sin resultados en tu biblioteca.')]));
    };
    open('Buscar', input, out); input.focus();
  }
  function explore() {
    const c = S.current();
    const related = st.tracks.filter(t => t.id !== c.id && (t.artist === c.artist || t.album === c.album));
    const unheard = st.tracks.filter(t => !st.history.includes(t.id)).slice(0, 4);
    open('Explorar', note(`Relacionado con «${c.title}» (mismo artista o álbum)`), related.length ? related.map(t => row(t)) : note('Nada relacionado todavía.'),
      note('Sin escuchar'), unheard.length ? unheard.map(t => row(t)) : note('Ya escuchaste todo.'), note('Álbumes'), group('album'), note('Artistas'), group('artist'),
      st.playlists.length ? [note('Playlists'), ...st.playlists.map(playlistRow)] : null);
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

  /* Actividad de reproducción: lista chica que sube con las fuentes de música */
  const SRC = [['apple', 'Apple Music', '#fa243c', 'A', 'https://music.apple.com'], ['spotify', 'Spotify', '#1db954', 'S', 'https://open.spotify.com'], ['youtube', 'YouTube Music', '#ff0033', 'Y', 'https://music.youtube.com']];
  function sources(anchor) {
    const pop = $('#srcPop'), t = S.current(), sv = st.services || {};
    if (!pop.hidden) { pop.hidden = true; return; }
    const go = k => { pop.hidden = true; const x = SRC.find(v => v[0] === k); window.open(x[4], '_blank', 'noopener'); MV.toast(`Abriendo ${x[1]}`); };
    pop.replaceChildren(
      el('button', { className: 'src', onclick: () => { pop.hidden = true; library(); } }, el('img', { src: t.cover, alt: '' }), el('div', { className: 'nm' }, el('b', { textContent: 'MusicV' }), el('small', { textContent: `${t.title} · ${t.artist}` })), el('span', { className: 'ok', textContent: '✓' })),
      ...SRC.map(([k, name, color, ch]) => el('button', { className: 'src', onclick: () => go(k) },
        el('span', { className: 'dot', style: `background:${color}`, textContent: ch }), el('div', { className: 'nm' }, el('b', { textContent: name })), el('span', { className: 'chip', textContent: 'Abrir' }))));
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(), h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left - 20)) + 'px'; pop.style.top = Math.max(8, r.top - h - 10) + 'px';
  }
  function online() {
    open('Música en línea', note(navigator.onLine ? 'Estado: tu equipo tiene conexión a internet.' : 'Estado: sin conexión a internet.'),
      note('Todavía no hay ninguna fuente de música en línea conectada, así que no se muestra catálogo. Falta elegir una cuya licencia permita reproducir dentro de MusicV.'));
  }
  async function output() {
    const list = el('div');
    open('Salida de audio', list);
    if (!MV.engine.canPickOutput() || !navigator.mediaDevices?.enumerateDevices)
      return list.append(note('Este navegador no permite elegir la salida. Se usa la salida predeterminada del sistema.'));
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    const named = devices.filter(d => d.label);
    named.forEach(d => list.append(el('div', { className: 'item' }, el('div', { className: 'txt' }, el('b', { textContent: d.label })),
      btn(d.deviceId === (MV.engine.sinkId || 'default') ? 'Seleccionado' : 'Usar', async () => { try { await MV.engine.setOutput(d.deviceId === 'default' ? '' : d.deviceId); output(); } catch { MV.toast('No se pudo cambiar la salida'); } }))));
    if (!named.length) list.append(note('Salida actual: la predeterminada del sistema. El navegador no muestra los nombres de los dispositivos sin tu permiso.'),
      navigator.mediaDevices.selectAudioOutput ? btn('Elegir dispositivo', async () => { try { const d = await navigator.mediaDevices.selectAudioOutput(); await MV.engine.setOutput(d.deviceId); MV.toast('Salida: ' + d.label); } catch { MV.toast('No se cambió la salida'); } })
        : btn('Permitir ver dispositivos', async () => { try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); output(); } catch { MV.toast('Permiso no concedido'); } }),
      note('El segundo botón puede pedir permiso de micrófono: es la forma en que el navegador autoriza ver los nombres. No se graba nada.'));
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
      el('div', { className: 'row' }, btn('Cerrar sesión', () => { MV.account.logout(); MV.toast('Sesión cerrada'); account(); })),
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
      note('El desenfoque se aplica a la portada del fondo. Si la canción tiene video, el video siempre se ve nítido detrás.'),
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
    open('Efectos visuales', fxSlider('Desenfoque', 'blur', 40), fxSlider('Reflejos', 'shine', 40), fxSlider('Intensidad Glass', 'glass', 85),
      el('div', { className: 'row' }, fxToggle('Animaciones', 'anim', effects)));
  }
  const dj = () => MV.dj(open);
  const info = () => open('Información', el('div', { className: 'row' }, el('img', { src: 'assets/logo.svg', width: 72, height: 72, alt: 'Logotipo MusicV' }), el('h2', { textContent: 'MusicV' })),
    note('Versión 0.6.0 · Android.'), note('Audio, portadas y videos de demostración generados para este proyecto. Iconos propios.'));
  const quit = () => open('Cerrar', note('¿Cerrar MusicV?'), el('div', { className: 'row' }, btn('Cerrar la aplicación', () => {
    MV.engine.audio.pause(); if (window.AndroidBridge) return AndroidBridge.exit(); window.close(); setTimeout(() => open('Cerrar', note('La música se detuvo. El navegador no permite cerrar esta pestaña desde la página: ciérrala con Ctrl + W.')), 300);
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

  const details = () => { const t = S.current(); open('Información de la canción', row(t), note(`Álbum: ${t.album}`), note(`Duración: ${MV.time(st.duration)}`), note(`Fuente: ${t.local ? 'archivo de tu equipo' : 'demostración'}`), note(`Videoclip: ${t.video || t.videoBlob ? 'sí' : 'no'}`)); };
  function songMenu(a) {
    const t = S.current(), of = key => open(t[key], st.tracks.filter(x => x[key] === t[key]).map(x => row(x)));
    popup(a, [
      ['Agregar a playlist', () => st.playlists.length ? open('Agregar a playlist', st.playlists.map(p => el('div', { className: 'row' }, btn(p.name, () => {
        if (!p.ids.includes(t.id)) p.ids.push(t.id); S.set({ playlists: [...st.playlists] }); close(); MV.toast('Agregada a ' + p.name); }))), btn('Nueva playlist', () => newPlaylist(t.id))) : newPlaylist(t.id)],
      ...(st.queue.includes(t.id) ? [] : [['Agregar a la cola', () => enqueue(t.id)]]),
      ['Ver álbum', () => of('album')], ['Ver artista', () => of('artist')], ['Ver información', details],
      ['Asignar videoclip propio', () => pickFile('video/*', async f => { t.videoBlob = f; await MV.library.update(t); MV.background.refresh(); })],
      ...(st.queue.length > 1 && st.queue.includes(t.id) ? [['Quitar de la cola', () => { const was = st.playing; MV.engine.next(); S.set({ queue: st.queue.filter(x => x !== t.id) }); if (!was) MV.engine.audio.pause(); }]] : [])
    ]);
  }

  MV.panels = {
    sleepMenu, trackMenu, library, account, close,
    init() {
      const acts = { add: () => $('#fileMusic').click(), profile: account, search, explore, eq, lib: () => library(), look: appearance, dj, fx: effects, info, quit };
      const side = $('#side'), items = [['play', 'Mi música', 'lib'], ['plus', 'Agregar música', 'add'], ['target', 'Apariencia', 'look'], ['shuffle', 'DJ Music Mix', 'dj'], ['sliders', 'Efectos visuales', 'fx'], ['sliders', 'Ecualizador', 'eq'], ['search', 'Buscar', 'search'], 'hr', ['user', 'Perfil y cuenta', 'profile'], ['bubble', 'Información', 'info'], ['dots', 'Cerrar MusicV', 'quit']];
      const who = el('div', { className: 'who' }); side.append(who);
      items.forEach(i => { if (i === 'hr') return side.append(el('hr')); const b = el('button', { onclick: () => { document.body.classList.remove('side'); acts[i[2]](b); } }, el('span'), i[1]); MV.icon(b.firstChild, i[0]); side.append(b); });
      const refreshWho = () => who.textContent = MV.account.user ? `Sesión: ${MV.account.user.name}` : 'Sin cuenta · regístrate en Perfil'; refreshWho(); S.on((s2, c) => 'session' in c && refreshWho());
      $('#sideTab').onclick = e => { e.stopPropagation(); document.body.classList.toggle('side'); };
      document.addEventListener('click', e => { if (!e.target.closest('#side')) document.body.classList.remove('side'); if (!e.target.closest('#srcPop,#activity,#nActivity')) $('#srcPop').hidden = true; });
      const clock = () => { const d = new Date(); $('#stClock').textContent = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + '  ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
      clock(); setInterval(clock, 15000);
      navigator.getBattery?.().then(bat => { const u = () => { $('#stBatt').hidden = false; $('#stBatt b').style.width = Math.round(bat.level * 100) + '%'; $('#stBatt>span').textContent = Math.round(bat.level * 100) + '%'; }; u(); bat.onlevelchange = u; bat.onchargingchange = u; }).catch(() => {});
      document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => acts[b.dataset.act](b));
      $('#more').onclick = e => songMenu(e.currentTarget);
      for (const id of ['#activity', '#nActivity']) { const n = $(id); n.onclick = e => { e.stopPropagation(); sources(n); }; n.tabIndex = 0; n.setAttribute('role', 'button'); n.removeAttribute('aria-hidden'); n.style.cursor = 'pointer'; }
      $('#thumb').onclick = details;
      $('#fileMusic').onchange = async e => { const ids = await MV.library.import([...e.target.files]); e.target.value = ''; MV.toast(ids.length ? `${ids.length} canción(es) agregada(s)` : 'No se agregaron canciones nuevas'); if (ids.length) { close(); MV.engine.play(ids[0]); } };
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
