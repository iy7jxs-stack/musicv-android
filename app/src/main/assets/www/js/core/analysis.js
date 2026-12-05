/* Análisis de audio local para el DJ con IA: tempo (BPM), cuadrícula de compases, tonalidad y energía.
   No usa internet ni envía nada fuera del equipo. Las funciones puras se pueden probar sin navegador. */
(() => {
  const SR = 22050, FPS = 100;
  const NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const keyName = k => k == null ? '—' : NAMES[k % 12] + (k >= 12 ? ' menor' : ' mayor');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 0; };

  /* ---------- tonalidad ---------- */
  function detectKey(x, sr) {
    const win = 8192, hann = new Float32Array(win), bins = [];
    for (let i = 0; i < win; i++) hann[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (win - 1));
    for (let m = 36; m < 84; m++) bins.push({ pc: m % 12, w: 2 * Math.cos(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / sr) });
    const chroma = new Float64Array(12), count = Math.min(28, Math.floor(x.length / win) - 1);
    if (count < 4) return { key: null, conf: 0 };
    for (let k = 0; k < count; k++) {
      const off = Math.floor((.08 + .84 * k / (count - 1)) * (x.length - win));
      for (const b of bins) {
        let s1 = 0, s2 = 0;
        for (let i = 0; i < win; i++) { const s = x[off + i] * hann[i] + b.w * s1 - s2; s2 = s1; s1 = s; }
        chroma[b.pc] += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - b.w * s1 * s2));
      }
    }
    let best = -2, key = null, second = -2;
    const corr = (p, r) => { const mp = p.reduce((a, b) => a + b) / 12, mc = chroma.reduce((a, b) => a + b) / 12; let n = 0, d1 = 0, d2 = 0;
      for (let i = 0; i < 12; i++) { const a = p[(i - r + 12) % 12] - mp, b = chroma[i] - mc; n += a * b; d1 += a * a; d2 += b * b; } return n / Math.sqrt(d1 * d2 || 1); };
    for (let r = 0; r < 12; r++) for (const [p, off] of [[MAJ, 0], [MIN, 12]]) {
      const c = corr(p, r); if (c > best) { second = best; best = c; key = r + off; } else if (c > second) second = c;
    }
    return { key, conf: best - second };
  }
  /* Compatibilidad armónica 0..1 (misma, quinta, relativa mayor/menor) */
  function keyCompat(a, b) {
    if (a == null || b == null) return .5;
    const pa = a % 12, pb = b % 12, ma = a >= 12, mb = b >= 12, d = (pb - pa + 12) % 12;
    if (ma === mb) return d === 0 ? 1 : (d === 7 || d === 5) ? .85 : (d === 2 || d === 10) ? .4 : .12;
    if (!ma && mb) return d === 9 ? .9 : d === 0 ? .5 : .2;
    return d === 3 ? .9 : d === 0 ? .5 : .2;
  }

  /* ---------- tempo, compases y energía ---------- */
  function analyzeSamples(x, sr = SR) {
    const hop = Math.round(sr / FPS), n = Math.floor(x.length / hop), duration = x.length / sr;
    if (n < 600) return null;
    const rms = new Float32Array(n), low = new Float32Array(n), a = 1 - Math.exp(-2 * Math.PI * 150 / sr);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      let s = 0, l = 0;
      for (let j = 0; j < hop; j++) { const v = x[i * hop + j]; s += v * v; lp += a * (v - lp); l += lp * lp; }
      rms[i] = Math.sqrt(s / hop); low[i] = Math.sqrt(l / hop);
    }
    const flux = new Float32Array(n), kick = new Float32Array(n);
    for (let i = 1; i < n; i++) { kick[i] = Math.max(0, low[i] - low[i - 1]); flux[i] = Math.max(0, rms[i] - rms[i - 1]) + 1.5 * kick[i]; }
    const on = new Float32Array(n);      /* quita el nivel local para quedarse con los golpes */
    for (let i = 0, run = 0; i < n; i++) { run += flux[i]; if (i >= 60) run -= flux[i - 60]; on[i] = Math.max(0, flux[i] - run / Math.min(i + 1, 60) * 1.2); }
    const sm = new Float32Array(n); for (let i = 1; i < n - 1; i++) sm[i] = .25 * on[i - 1] + .5 * on[i] + .25 * on[i + 1];

    const span = Math.min(n - 400, 18000), ac = [];
    for (let l = 0; l <= 320; l++) { let s = 0; for (let i = 0; i + l < span; i++) s += sm[i] * sm[i + l]; ac[l] = s / span; }
    let bestL = 50, bestS = -1;
    for (let l = 30; l <= 100; l++) {
      const bpm = 6000 / l, prior = Math.exp(-.5 * (Math.log2(bpm / 118) / .75) ** 2);
      const sc = (ac[l] + .5 * ac[2 * l] + .35 * ac[3 * l]) * prior;
      if (sc > bestS) { bestS = sc; bestL = l; }
    }
    /* afinado: busca el periodo y la fase que mejor encajan con los golpes de toda la pista */
    let P = bestL, phase = 0, top = -1;
    const end = Math.min(n, 24000);
    for (let p = bestL - 1.2; p <= bestL + 1.2; p += .03) {
      for (let f = 0; f < p; f += 1) {
        let s = 0; for (let t = f; t < end; t += p) s += sm[Math.round(t)];
        if (s > top) { top = s; P = p; phase = f; }
      }
    }
    /* refina la fase en pasos de 0.25 cuadros */
    for (let f = phase - 1; f <= phase + 1; f += .25) { let s = 0; for (let t = f; t < end; t += P) s += sm[Math.max(0, Math.round(t))]; if (s > top) { top = s; phase = f; } }
    while (phase < 0) phase += P;
    /* cuál de los 4 tiempos es el 1 del compás: el que más bombo carga */
    let bar = 0, kb = -1;
    for (let r = 0; r < 4; r++) { let s = 0; for (let t = phase + r * P; t < end; t += 4 * P) s += kick[Math.round(t)]; if (s > kb) { kb = s; bar = r; } }
    const bars = [], L = [], barFrames = 4 * P, t0 = phase + bar * P;
    let first = t0; while (first - barFrames >= 0) first -= barFrames;
    for (let t = first; t + barFrames <= n; t += barFrames) {
      let s = 0, c = 0; for (let i = Math.round(t); i < Math.round(t + barFrames); i++) { s += rms[i]; c++; }
      bars.push(t / FPS); L.push(s / (c || 1));
    }
    if (bars.length < 8) return null;
    const med = median(L) || 1e-6;
    let ib = L.findIndex(v => v >= .8 * med); if (ib < 0) ib = 0;
    let ob = bars.length; while (ob > ib + 4 && L[ob - 1] < .7 * med) ob--;
    const outro = ob < bars.length - 1 ? bars[ob] : null;
    let drop = bars[ib], gain = 0;
    for (let k = Math.max(4, ib); k < bars.length - 4; k++) {
      const before = (L[k - 1] + L[k - 2] + L[k - 3] + L[k - 4]) / 4, rise = (L[k] - before) / med;
      if (rise > gain && L[k] >= .9 * med) { gain = rise; drop = bars[k]; }
    }
    if (gain < .12) drop = bars[ib];
    const mono = x.length > 400000 ? x.subarray(0, 400000) : x, k = detectKey(mono, sr);
    return { ok: true, bpm: 6000 / P, period: P / FPS, beat0: phase / FPS, bars, loud: L, med, introEnd: bars[ib], outro, drop, key: k.key, keyConf: k.conf, duration };
  }

  /* ---------- planificador de mezcla ---------- */
  const barAt = (an, t, dir) => {   /* inicio de compás más cercano a t (dir -1 antes, 1 después, 0 cercano) */
    let best = an.bars[0], bd = Infinity;
    for (const b of an.bars) { const d = dir < 0 ? (b <= t ? t - b : Infinity) : dir > 0 ? (b >= t ? b - t : Infinity) : Math.abs(b - t); if (d < bd) { bd = d; best = b; } }
    return best;
  };
  function plan(A, B, pos, o = {}) {
    const style = o.style || 'club', now = !!o.now, pA = A.period, barA = 4 * pA;
    let m = 1, bd = Infinity;
    for (const k of [1, 2, .5]) { const d = Math.abs(Math.log(A.bpm / (B.bpm * k))); if (d < bd) { bd = d; m = k; } }
    const ratio = A.bpm / (B.bpm * m), diff = Math.abs(ratio - 1), key = keyCompat(A.key, B.key);
    let type = diff <= .07 ? 'blend' : 'echo', beats = type === 'echo' ? 4 : key >= .8 ? 16 : key >= .5 ? 12 : 8;
    const longA = A.outro != null && A.duration - A.outro >= 32 * pA, longB = B.introEnd - B.bars[0] >= 32 * B.period / m;
    if (type === 'blend' && key >= .8 && longA && longB && !now) beats = 32;
    let len = clamp(beats * pA, 2, 20), rate = type === 'blend' ? ratio : 1;
    const dur = A.duration;
    let exit, mid = false;
    const target = Math.min(dur * .6, 140);
    if (now) { exit = A.bars.find(b => b >= pos + .4) ?? pos; if (type === 'blend') { beats = 8; len = clamp(beats * pA, 2, 12); } }
    else if (style === 'club' && dur > 180 && pos < target - 6) {
      let best = Infinity;
      A.bars.forEach((b, k) => { if (k % 8 || b < pos + 6 || b > dur - 40) return; const sc = Math.abs(b - target) / 20 + A.loud[k] / A.med; if (sc < best) { best = sc; exit = b; } });
      if (exit != null) { mid = true; if (type === 'blend') { beats = 8; len = clamp(beats * pA, 2, 12); } }
    }
    if (exit == null) {
      const limit = dur - len - .3;
      exit = barAt(A, Math.min(limit, Math.max(A.outro ?? 0, limit)), -1);
      if (exit < pos + 1.5) exit = A.bars.find(b => b >= pos + 1.5 && b + len <= dur - .1) ?? Math.max(pos + 1.5, dur - len - .3);
    }
    exit = Math.max(exit, pos + .3);
    let cue;
    if (mid && type === 'blend' && key >= .5) { type = 'drop'; cue = B.drop; }
    else if (mid && type === 'echo') cue = B.drop;
    else cue = B.introEnd - B.bars[0] > 24 && !now ? Math.max(B.bars[0], barAt(B, B.introEnd - len * rate * .8, -1)) : B.bars[0];
    const label = { blend: 'Mezcla armónica sobre el compás', drop: 'Entra directo al punto fuerte', echo: 'Eco y corte sobre el compás' }[type];
    return { exitAt: exit, cue, rate, len, type, m, mid, key, diff, bpmA: A.bpm, bpmB: B.bpm * m, beats,
      text: `${label} · ${Math.round(A.bpm)} → ${Math.round(B.bpm * m)} BPM · ${keyName(A.key)} → ${keyName(B.key)}` };
  }

  /* ---------- decodificación (solo navegador) ---------- */
  async function analyze(blob) {
    const ctx = new OfflineAudioContext(1, 1, SR), buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const len = Math.min(buf.length, SR * 720), x = new Float32Array(len), ch = buf.numberOfChannels;
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) x[i] += d[i] / ch; }
    await new Promise(r => setTimeout(r));
    return inWorker(x).catch(() => analyzeSamples(x, SR));
  }
  /* El análisis del DJ va en un hilo aparte para no frenar la pantalla ni las mezclas */
  function inWorker(x) {
    return new Promise((ok, fail) => {
      const w = new Worker('js/core/analysis.worker.js'), end = fn => v => { w.terminate(); fn(v); };
      w.onmessage = e => end(ok)(e.data);
      w.onerror = end(fail);
      w.postMessage({ x, sr: SR });
    });
  }
  MV.analysis = { analyze, analyzeSamples, plan, keyCompat, keyName, detectKey };
  if (typeof module !== 'undefined') module.exports = MV.analysis;
})();
