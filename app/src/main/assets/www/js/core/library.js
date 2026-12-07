/* La biblioteca es la música que ya está en el teléfono. */
(() => {
  const { $ } = MV, S = MV.store, st = S.state;
  let lyrics = {};
  try { lyrics = JSON.parse(localStorage.getItem('musicv.lyrics')) || {}; } catch {}
  let signature = null, first = true;

  /* Orden A–Z que respeta tildes y números */
  const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true, ignorePunctuation: true });
  const byTitle = (a, b) => collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist);
  const sortIds = list => [...list].sort((x, y) => { const a = S.track(x), b = S.track(y); return a && b ? byTitle(a, b) : 0; });

  /* Todos los artistas de una canción: «A, B & C», «feat. D», «(con E)» en el título */
  const SPLIT = /\s*(?:,|;|\/|&|\sx\s|\s(?:feat\.?|ft\.?|featuring|con|with)\s)\s*/i;
  function artistsOf(t) {
    const names = [], add = n => { n = n.replace(/^[\s(\[]+|[\s)\]]+$/g, '').trim(); if (n.length > 1 && !/desconocido/i.test(n) && !names.some(x => x.toLowerCase() === n.toLowerCase())) names.push(n); };
    t.artist.split(SPLIT).forEach(add);
    const m = t.title.match(/[(\[]\s*(?:feat\.?|ft\.?|featuring|con|with|prod\.?\s*by)\s+([^)\]]+)[)\]]/i) || t.title.match(/\s(?:feat\.?|ft\.?|featuring)\s+(.+)$/i);
    if (m && !/^prod/i.test(m[0].replace(/^[(\[]\s*/, ''))) m[1].split(SPLIT).forEach(add);
    return names.length ? names : [t.artist];
  }
  let index = null, indexOf = null;
  /* Artistas -> canciones donde participan (se arma una vez por biblioteca) */
  function artistIndex() {
    if (index && indexOf === st.tracks) return index;
    index = new Map(); indexOf = st.tracks;
    for (const t of st.tracks) for (const name of t.artists || artistsOf(t)) {
      const k = name.toLowerCase(); if (!index.has(k)) index.set(k, { name, tracks: [] });
      index.get(k).tracks.push(t);
    }
    return index;
  }

  function empty() {
    const box = $('#empty'), has = st.tracks.length > 0;
    box.hidden = has;
    document.body.classList.toggle('nomusic', !has);
    if (has) return;
    const ok = AndroidBridge.allowed();
    box.querySelector('h2').textContent = ok ? 'Todavía no hay música' : 'Permite el acceso a tu música';
    box.querySelector('p').textContent = ok ? 'Cuando descargues o copies canciones a tu teléfono aparecerán aquí solas.' : 'MusicV necesita permiso para leer los audios de tu teléfono. No se suben a ningún lado.';
    box.querySelector('button').textContent = ok ? 'Buscar otra vez' : 'Dar permiso';
  }

  /* Letra incrustada en el archivo (ID3, M4A o FLAC) */
  async function embedded(file) {
    const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    const head = String.fromCharCode(...await read(0, 12)), utf8 = b => new TextDecoder().decode(b);
    const be = (a, o) => ((a[o] << 24) | (a[o + 1] << 16) | (a[o + 2] << 8) | a[o + 3]) >>> 0;
    if (head.startsWith('ID3')) {
      const h = await read(0, 10), safe = (a, o) => (a[o] << 21) | (a[o + 1] << 14) | (a[o + 2] << 7) | a[o + 3], d = await read(10, 10 + safe(h, 6));
      for (let p = 0; p + 10 <= d.length;) {
        const id = String.fromCharCode(...d.slice(p, p + 4)), len = h[3] === 4 ? safe(d, p + 4) : be(d, p + 4);
        if (!/^[A-Z0-9]{4}$/.test(id) || !len) break;
        if (id === 'USLT') {
          const f = d.slice(p + 10, p + 10 + len), wide = f[0] === 1 || f[0] === 2; let i = 4;
          if (wide) { while (i + 1 < f.length && (f[i] || f[i + 1])) i += 2; i += 2; } else { while (i < f.length && f[i]) i++; i++; }
          return new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][f[0]] || 'utf-8').decode(f.slice(i)).replace(/\0+$/, '');
        }
        p += 10 + len;
      }
    } else if (head.startsWith('fLaC')) {
      for (let p = 4, last = false; !last && p + 4 <= file.size;) {
        const h = await read(p, p + 4), len = (h[1] << 16) | (h[2] << 8) | h[3];
        last = !!(h[0] & 128);
        if ((h[0] & 127) === 4) {
          const d = await read(p + 4, p + 4 + len), le = o => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
          let o = 4 + le(0); const n = le(o); o += 4;
          for (let i = 0; i < n; i++) { const size = le(o), s = utf8(d.slice(o + 4, o + 4 + size)); o += 4 + size; if (/^lyrics=/i.test(s)) return s.slice(7); }
        }
        p += 4 + len;
      }
    } else if (head.slice(4, 8) === 'ftyp') {
      let found = '';
      const walk = async (start, end, depth) => {
        for (let p = start; !found && p + 8 <= end && depth < 7;) {
          const h = await read(p, p + 8), size = be(h, 0), type = String.fromCharCode(...h.slice(4));
          if (size < 8) break;
          if (['moov', 'udta', 'ilst'].includes(type)) await walk(p + 8, p + size, depth + 1);
          else if (type === 'meta') await walk(p + 12, p + size, depth + 1);
          else if (type === '©lyr' && size > 24) found = utf8(await read(p + 24, p + size));
          p += size;
        }
      };
      await walk(0, file.size, 0);
      return found;
    }
    return '';
  }

  MV.library = {
    byTitle, collator, artistsOf, artistIndex, sortIds,
    /* Lee la música del teléfono; no hace nada si no cambió */
    load() {
      if (!window.AndroidBridge) return;
      const raw = AndroidBridge.library(), key = raw + st.hidden.join();
      if (key === signature) return empty();
      signature = key;
      const hidden = new Set(st.hidden), old = new Map(st.tracks.map(t => [t.id, t]));
      const tracks = JSON.parse(raw).filter(t => !hidden.has(t.id)).map(t => ({ ...t, local: true, genre: t.genre || '', cover: 'art/' + t.id, lyrics: lyrics[t.id] || old.get(t.id)?.lyrics || '' })).map(t => ({ ...t, artists: artistsOf(t) }));
      tracks.sort(byTitle);
      const ids = tracks.map(t => t.id), known = new Set(ids), had = new Set(st.queue);
      const added = ids.filter(i => !old.has(i)).length;
      let queue = first ? ids : [...st.queue.filter(i => known.has(i)), ...ids.filter(i => !had.has(i) && !old.has(i))];
      S.set({ tracks });
      if (!first) { const sorted = sortIds(st.queue.filter(i => known.has(i))); if (st.queue.filter(i => known.has(i)).every((v, i) => v === sorted[i])) queue = sortIds(queue); }
      S.set({ queue });
      empty();
      if (first) {
        first = false;
        const now = JSON.parse(AndroidBridge.state() || '{}');
        MV.engine.syncQueue(); MV.engine.sendOptions();
        if (now.id && known.has(now.id)) MV.engine.apply(now);
        else if (ids.length) MV.engine.load(st.history.find(i => known.has(i)) || ids[0]);
      } else {
        if (added) MV.toast(added === 1 ? '1 canción nueva en tu biblioteca' : `${added} canciones nuevas en tu biblioteca`);
        if (!known.has(st.currentId) && ids.length) MV.engine.load(ids[0]);
      }
    },
    async embeddedLyrics(t) {
      if (t.lyrics || t._looked) return t.lyrics;
      t._looked = true;
      try { const r = await fetch('audio/' + t.id); if (r.ok) t.lyrics = await embedded(await r.blob()); } catch {}
      return t.lyrics;
    },
    /* Quita la canción de MusicV; el archivo del teléfono no se borra */
    async remove(id) {
      if (st.tracks.length < 2) { MV.toast('Debe quedar al menos una canción'); return false; }
      const wasCurrent = id === st.currentId, wasPlaying = st.playing, i = st.queue.indexOf(id), next = st.queue[i + 1] || st.queue[i - 1];
      const keep = x => x !== id;
      S.set({ hidden: [...st.hidden, id], tracks: st.tracks.filter(x => x.id !== id), queue: st.queue.filter(keep), favorites: st.favorites.filter(keep),
        history: st.history.filter(keep), playlists: st.playlists.map(p => ({ ...p, ids: p.ids.filter(keep) })) });
      signature = null;
      if (wasCurrent) MV.engine.load(next && S.track(next) ? next : st.queue[0], wasPlaying);
      return true;
    },
    restore() { S.set({ hidden: [] }); signature = null; MV.library.load(); },
    async update(t) {
      lyrics[t.id] = t.lyrics;
      try { localStorage.setItem('musicv.lyrics', JSON.stringify(lyrics)); } catch {}
      S.set({ tracks: [...st.tracks] });
    }
  };
})();
