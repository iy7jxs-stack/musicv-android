/* Fondo: la portada casi nítida, dibujada una sola vez por canción para no gastar gráficos. */
(() => {
  const { $ } = MV, S = MV.store, st = S.state;
  let last = '', cover = [192, 192, 192], image = null;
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
  function colors(img) {
    const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) { const k = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) + 1; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k; }
    cover = [r, g, b].map(v => Math.round(v / w)); paint();
  }
  /* 100 % del control = 40 px de desenfoque; por defecto 7 % */
  function draw() {
    if (!image) return;
    const c = $('#bgCover'), w = c.width = 360, h = c.height = Math.round(360 * innerHeight / innerWidth), x = c.getContext('2d');
    const k = Math.max(w / image.width, h / image.height) * 1.08;
    x.filter = `blur(${(st.fx.bg / 100 * 40).toFixed(1)}px) brightness(.6)`;
    x.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
  }
  function update() {
    const t = S.current(); if (!t || t.id === last) return;
    last = t.id;
    const img = new Image();
    img.onload = () => { if (t.id !== last) return; image = img; draw(); try { colors(img); } catch {} };
    img.src = t.cover;
  }
  MV.background = {
    paint,
    init() { paint(); S.on((s, c) => { if ('currentId' in c || 'tracks' in c) update(); if ('fx' in c) { draw(); paint(); } }); },
    refresh() { last = ''; update(); paint(); }
  };
})();
