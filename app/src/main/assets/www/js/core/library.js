/* Importación de archivos locales y lectura de etiquetas ID3v2 (MP3). */
(() => {
  const S = MV.store, st = S.state;
  async function id3(file) {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (String.fromCharCode(...head.slice(0, 3)) !== 'ID3') return {};
    const ver = head[3], safe = (a, o) => (a[o] << 21) | (a[o + 1] << 14) | (a[o + 2] << 7) | a[o + 3];
    const size = safe(head, 6), d = new Uint8Array(await file.slice(10, 10 + size).arrayBuffer()), out = {};
    const text = (enc, bytes) => new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][enc] || 'utf-8').decode(bytes).replace(/\0+$/, '');
    if (ver < 3) return {};
    for (let p = 0; p + 10 <= d.length;) {
      const id = String.fromCharCode(...d.slice(p, p + 4));
      const len = ver === 4 ? safe(d, p + 4) : ((d[p + 4] << 24) | (d[p + 5] << 16) | (d[p + 6] << 8) | d[p + 7]) >>> 0;
      if (!/^[A-Z0-9]{4}$/.test(id) || !len || p + 10 + len > d.length) break;
      const f = d.slice(p + 10, p + 10 + len);
      const key = { TIT2: 'title', TPE1: 'artist', TALB: 'album' }[id];
      if (key) out[key] = text(f[0], f.slice(1));
      if (id === 'USLT') {
        const wide = f[0] === 1 || f[0] === 2; let i = 4;
        if (wide) { while (i + 1 < f.length && (f[i] || f[i + 1])) i += 2; i += 2; } else { while (i < f.length && f[i]) i++; i++; }
        out.lyrics = text(f[0], f.slice(i));
      }
      if (id === 'APIC') {
        let i = 1; while (i < f.length && f[i]) i++;
        const mime = text(0, f.slice(1, i)); i += 2;
        if (f[0] === 1 || f[0] === 2) { while (i + 1 < f.length && (f[i] || f[i + 1])) i += 2; i += 2; }
        else { while (i < f.length && f[i]) i++; i++; }
        out.picture = new Blob([f.slice(i)], { type: mime });
      }
      p += 10 + len;
    }
    return out;
  }
  const utf8 = b => new TextDecoder().decode(b);
  const be = (a, o) => ((a[o] << 24) | (a[o + 1] << 16) | (a[o + 2] << 8) | a[o + 3]) >>> 0;
  async function m4a(file) {
    const out = {}, names = { '\u00a9nam': 'title', '\u00a9ART': 'artist', '\u00a9alb': 'album', '\u00a9lyr': 'lyrics' };
    const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    async function walk(start, end, depth) {
      for (let p = start; p + 8 <= end && depth < 7;) {
        const h = await read(p, p + 8), size = be(h, 0), type = String.fromCharCode(...h.slice(4));
        if (size < 8) break;
        if (['moov', 'udta', 'ilst'].includes(type)) await walk(p + 8, p + size, depth + 1);
        else if (type === 'meta') await walk(p + 12, p + size, depth + 1);
        else if ((names[type] || type === 'covr') && size > 24) {
          const body = await read(p + 24, p + 8 + be(await read(p + 8, p + 12), 0));
          if (type === 'covr') out.picture = new Blob([body], { type: body[0] === 0x89 ? 'image/png' : 'image/jpeg' });
          else out[names[type]] = utf8(body);
        }
        p += size;
      }
    }
    await walk(0, file.size, 0);
    return out;
  }
  async function flac(file) {
    const out = {}, read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    for (let p = 4, last = false; !last && p + 4 <= file.size;) {
      const h = await read(p, p + 4), type = h[0] & 127, len = (h[1] << 16) | (h[2] << 8) | h[3];
      last = !!(h[0] & 128);
      if (type === 4) {
        const d = await read(p + 4, p + 4 + len), le = o => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
        let o = 4 + le(0); const n = le(o); o += 4;
        for (let i = 0; i < n; i++) {
          const size = le(o), s = utf8(d.slice(o + 4, o + 4 + size)), eq = s.indexOf('='); o += 4 + size;
          const key = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album', LYRICS: 'lyrics' }[s.slice(0, eq).toUpperCase()];
          if (key) out[key] = s.slice(eq + 1);
        }
      }
      if (type === 6) {
        const d = await read(p + 4, p + 4 + len), ml = be(d, 4), dl = be(d, 8 + ml), o = 12 + ml + dl + 16;
        out.picture = new Blob([d.slice(o + 4, o + 4 + be(d, o))], { type: utf8(d.slice(8, 8 + ml)) });
      }
      p += 4 + len;
    }
    return out;
  }
  async function readTags(file) {
    const h = new Uint8Array(await file.slice(0, 12).arrayBuffer()), s = String.fromCharCode(...h);
    if (s.startsWith('fLaC')) return flac(file);
    if (s.slice(4, 8) === 'ftyp') return m4a(file);
    return id3(file);
  }
  const base = f => f.name.replace(/\.[^.]+$/, '');

  const dataUrl = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  const plainCover = name => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#303030"/><text x="50" y="66" font-family="sans-serif" font-size="46" text-anchor="middle" fill="#C0C0C0">${(name.match(/[\p{L}\p{N}]/u) || ['♪'])[0].toUpperCase()}</text></svg>`);

  /* Fotograma del video para usarlo como portada */
  const videoFrame = file => new Promise(ok => {
    const v = document.createElement('video'), u = URL.createObjectURL(file), done = r => { clearTimeout(h); URL.revokeObjectURL(u); ok(r); }, h = setTimeout(() => done(null), 6000);
    v.muted = true; v.preload = 'auto'; v.src = u;
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = () => { try { const c = document.createElement('canvas'); c.width = c.height = 500; const m = Math.min(v.videoWidth, v.videoHeight);
      c.getContext('2d').drawImage(v, (v.videoWidth - m) / 2, (v.videoHeight - m) / 2, m, m, 0, 0, 500, 500); done(c.toDataURL('image/jpeg', .85)); } catch { done(null); } };
    v.onerror = () => done(null);
  });
  MV.dataUrl = dataUrl;
  MV.library = {
    async load() {
      let local = [];
      try { local = await MV.db.all(); } catch { MV.toast('Este navegador no permite guardar tu música entre sesiones.'); }
      const tracks = [...MV.demoTracks().filter(t => !st.hidden.includes(t.id)), ...local];
      const ids = tracks.map(t => t.id);
      S.set({ tracks, queue: ids, favorites: st.favorites.filter(i => ids.includes(i)), history: st.history.filter(i => ids.includes(i)) });
      MV.engine.load(st.history[0] || ids[0]);
    },
    async import(files) {
      const added = [];
      const isText = f => /\.(lrc|txt)$/i.test(f.name);
      const isVid = f => f.type.startsWith('video/') || /\.(mp4|m4v|webm|mkv|mov)$/i.test(f.name);
      const texts = new Map();
      for (const f of files.filter(isText)) texts.set(base(f).toLowerCase(), await f.text());
      for (const t of st.tracks) if (t.local && texts.has((t.file || '').toLowerCase())) { t.lyrics = texts.get(t.file.toLowerCase()); await MV.library.update(t); }
      const media = files.filter(f => !isText(f)), audios = media.filter(f => !isVid(f)), videos = media.filter(isVid);
      const clipFor = f => videos.find(v => v !== f && base(v).toLowerCase() === base(f).toLowerCase());
      /* Un video con el mismo nombre que un audio es su videoclip; un video solo es la canción misma */
      const list = [...audios, ...videos.filter(v => !audios.some(a => base(a).toLowerCase() === base(v).toLowerCase()))];
      for (const file of list) {
        const id = `local-${file.name}-${file.size}`;
        if (S.track(id)) continue;
        const video = isVid(file), clip = video ? file : clipFor(file);
        const tags = video ? {} : await readTags(file).catch(() => ({}));
        const name = base(file), parts = name.split(' - ');
        const frame = clip && !tags.picture ? await videoFrame(clip) : null;
        const t = { id, local: true, blob: file, title: tags.title || parts.slice(1).join(' - ') || name,
          artist: tags.artist || (parts.length > 1 ? parts[0] : 'Artista desconocido'), album: tags.album || 'Sin álbum',
          cover: tags.picture ? await dataUrl(tags.picture) : (frame || plainCover(tags.title || name)), video: null, videoBlob: clip || null, isVideo: !!clip,
          file: name, lyrics: texts.get(name.toLowerCase()) || tags.lyrics || '' };
        S.set({ tracks: [...st.tracks, t], queue: [...st.queue, id] });
        try { await MV.db.put(t); } catch { MV.toast('Sin espacio para guardar; la canción durará solo esta sesión.'); }
        added.push(id);
      }
      return added;
    },
    /* Elimina de Mi música: las propias se borran del equipo; las de demostración se ocultan */
    async remove(id) {
      const t = S.track(id); if (!t) return false;
      if (st.tracks.length < 2) { MV.toast('Debe quedar al menos una canción en Mi música'); return false; }
      const wasCurrent = id === st.currentId, wasPlaying = st.playing, i = st.queue.indexOf(id), next = st.queue[i + 1] || st.queue[i - 1];
      if (t.local) { try { await MV.db.del(id); } catch {} }
      const tracks = st.tracks.filter(x => x.id !== id), keep = x => x !== id;
      S.set({ tracks, queue: st.queue.filter(keep), favorites: st.favorites.filter(keep), history: st.history.filter(keep),
        playlists: st.playlists.map(p => ({ ...p, ids: p.ids.filter(keep) })), hidden: t.local ? st.hidden : [...st.hidden, id] });
      if (wasCurrent) { MV.engine.load(next && S.track(next) ? next : st.queue[0]); if (wasPlaying) MV.engine.play(); }
      return true;
    },
    restoreDemos() { S.set({ hidden: [] }); MV.library.load(); },
    async update(t) { S.set({ tracks: [...st.tracks] }); if (t.local) await MV.db.put(t); else MV.toast('En canciones de demostración el cambio dura solo esta sesión.'); }
  };
})();
