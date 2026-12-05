/* Fondo: portada casi nítida o video nítido detrás. Colores desde la portada o elegidos a mano. */
(() => {
  const { $ } = MV, S = MV.store, st = S.state;
  let last = '', videoUrl = null, own = false, cover = [192, 192, 192];
  const hex = h => { const n = parseInt((h || '#c0c0c0').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const fx = () => ({ edge: 100, ui: 90, artColors: true, c1: '#ff7a59', c2: '#ff9f43', ...st.fx });
  function paint() {
    const f = fx(), root = document.documentElement.style;
    let amb = cover, accent, edge;
    const mean = (cover[0] + cover[1] + cover[2]) / 3, vivid = cover.map(v => Math.max(0, mean + (v - mean) * 2.2)), vt = Math.max(...vivid, 1);
    if (f.ambient === false) { amb = [192, 192, 192]; accent = '#C0C0C0'; edge = amb; }
    else if (f.artColors === false) { amb = hex(f.c1); accent = f.c1; edge = hex(f.c2); }
    else { const top = Math.max(...cover, 1); accent = `rgb(${cover.map(v => Math.round(v / top * 215 + 40)).join(',')})`; edge = vivid.map(v => Math.round(v / vt * 235 + 20)); }
    root.setProperty('--amb', amb.join(',')); root.setProperty('--accent', accent); root.setProperty('--edge', edge.join(','));
    root.setProperty('--edgek', f.edge / 100); root.setProperty('--ui', f.ui / 100);
  }
  function ambient(src) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, w = 0;
      for (let i = 0; i < d.length; i += 4) { const k = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) + 1; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k; }
      cover = [r, g, b].map(v => Math.round(v / w)); paint();
    };
    img.src = src;
  }
  /* 100 % del control = 40 px de desenfoque; por defecto 7 % (≈ 2.8 px) */
  function blur() { document.documentElement.style.setProperty('--bgblur', (st.fx.bg / 100 * 40).toFixed(1) + 'px'); }
  function update() {
    const t = S.current(); if (!t) return;
    const key = t.id + (t.videoBlob ? t.videoBlob.size : t.video);
    if (key === last) return;
    last = key;
    $('#bgCover').style.backgroundImage = `url("${t.cover}")`;
    ambient(t.cover);
    const v = $('#bgVideo');
    v.classList.remove('on'); v.pause(); v.removeAttribute('src'); v.load();
    if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = null; }
    own = !!(t.videoBlob && t.isVideo);
    const src = t.videoBlob ? (videoUrl = URL.createObjectURL(t.videoBlob)) : t.video;
    if (src) { v.muted = true; v.loop = !own; v.src = src; v.oncanplay = () => { v.classList.add('on'); sync(true); }; v.onerror = () => v.classList.remove('on'); }
  }
  function sync(force) {
    const v = $('#bgVideo'); if (!v.classList.contains('on') && !force) return;
    if (st.playing && v.paused) v.play().catch(() => {}); else if (!st.playing && !v.paused) v.pause();
    if (own && isFinite(v.duration) && Math.abs(v.currentTime - st.time) > .3) v.currentTime = st.time;
  }
  MV.background = {
    paint,
    init() { blur(); paint(); S.on((s, c) => { update(); if ('playing' in c || 'time' in c) sync(); if ('fx' in c) { blur(); paint(); } }); },
    refresh() { last = ''; update(); blur(); paint(); }
  };
})();
