/* DJ Music Mix: DJ con IA (habla y elige), automático, manual (dos platos) y continuo. */
(() => {
  const { el } = MV, S = MV.store, st = S.state;
  const MODES = [['ai', 'DJ con IA'], ['auto', 'Automático'], ['manual', 'Manual'], ['continuous', 'Continuo']];
  const btn = (text, onclick, cls = '') => el('button', { className: 'btn ' + cls, textContent: text, onclick });
  const note = t => el('p', { className: 'note', textContent: t });
  function slider(label, min, max, step, value, onInput, fmt = v => v) {
    const out = el('output', { textContent: fmt(value) });
    const input = el('input', { type: 'range', min, max, step, 'aria-label': label });
    input.value = value;
    const paint = () => input.style.setProperty('--p', (input.value - min) / (max - min) * 100 + '%');
    input.oninput = () => { paint(); out.textContent = fmt(+input.value); onInput(+input.value); };
    paint();
    return { node: el('div', { className: 'band' }, el('span', { textContent: label }), input, out), input, paint };
  }
  let session = 0;

  MV.dj = function render(open) {
    const E = MV.engine, again = () => render(open), mine = ++session;
    const tabs = el('div', { className: 'row' },
      MODES.map(([k, n]) => btn(n, () => { E.djMode(k); if (k !== 'manual' && !st.playing) E.play(); again(); }, st.dj === k ? 'on' : '')),
      btn('Apagado', () => { E.djMode(null); again(); }, st.dj ? '' : 'on'));
    const length = () => slider('Mezcla', 2, 30, 1, st.fade, v => { S.set({ fade: v }); E.replan(); }, v => v + ' s').node;
    let body = [note('Elige un modo.')], tick = null;
    const key = MV.analysis.keyName;
    const sheetLine = (t, a) => `${t.title}` + (a ? ` · ${Math.round(a.bpm)} BPM · ${key(a.key)} (${E.camelot(a.key)})` : '');

    if (st.dj === 'auto') {
      const next = note('');
      body = [note('Antes de que termine cada canción, mezcla la siguiente de la cola.'), length(), next, btn('Mezclar ahora', () => E.mixNow())];
      tick = () => { const c = S.current(), t = S.track(E.nextId); next.textContent = `Suena: ${c?.title || '—'}` + (st.shuffle ? ' · siguiente al azar' : t ? ` · Siguiente: ${t.title}` : ''); };
    }
    if (st.dj === 'ai') {
      const info = el('div', { className: 'aiBox' }), ideas = el('div');
      const energy = el('div', { className: 'row' }, [[-1, 'Más calma'], [0, 'Mantener'], [1, 'Más energía']].map(([v, n]) =>
        btn(n, () => { S.set({ energy: v }); E.replan(); again(); }, (st.energy || 0) === v ? 'on' : '')));
      const style = el('div', { className: 'row' }, [['club', 'Club (entra a mitad)'], ['smooth', 'Suave (al final)']].map(([k, n]) =>
        btn(n, () => { S.set({ aiStyle: k }); E.replan(); again(); }, st.aiStyle === k ? 'on' : '')));
      const voice = el('div', { className: 'row' },
        btn(`Voz del DJ: ${st.djVoice ? 'sí' : 'no'}`, () => { S.set({ djVoice: !st.djVoice }); E.replan(); again(); }, st.djVoice ? 'on' : ''),
        btn('Que hable ahora', () => { const c = S.current(), a = E.ana(c.id); E.say(`Estás escuchando ${c.title}` + (a ? `, a ${Math.round(a.bpm)} pulsos por minuto, en ${key(a.key).replace('#', ' sostenido')}` : '') + '. Esto es MusicV.'); }));
      body = [note('El DJ trabaja dentro de tu teléfono: mide tempo, tonalidad y energía de tus canciones, arma un set de hasta 18 canciones, elige la que mejor combina, ajusta el tempo y cambia los graves. Al activarlo te saluda una sola vez; luego las canciones corren seguidas sin anunciarlas. No entiende preguntas habladas.'),
        voice, energy, style, length(), info,
        el('div', { className: 'row' }, btn('Mezclar ahora', () => E.mixNow(), 'on'), btn('Elegir otra siguiente', () => E.replan()),
          btn('Analizar mi música', async () => { for (const t of st.tracks.filter(t => E.ana(t.id) === undefined)) { if (session !== mine || document.querySelector('#overlay').hidden) return; await E.analyze(t.id); } MV.toast('Análisis terminado'); })),
        el('h3', { textContent: 'Combinan con esta canción' }), ideas];
      let shown = '';
      tick = () => {
        const c = S.current(); if (!c) return;
        const a = E.ana(c.id), p = E.ai.plan, nx = p && S.track(p.to);
        const lines = ['Suena: ' + sheetLine(c, a) + (a === undefined ? ' · analizando…' : a === false ? ' · sin análisis' : '')];
        lines.push(nx ? 'Siguiente: ' + sheetLine(nx, E.ana(nx.id)) : 'Siguiente: eligiendo…');
        if (E.mixing) lines.push('● Mezclando ahora…');
        else if (p) lines.push(`${p.plan.text}`, `Empieza en ${MV.time(p.plan.exitAt)} y dura ${Math.round(p.plan.len)} s`);
        const done = st.tracks.filter(t => E.ana(t.id) !== undefined).length;
        lines.push(`Canciones analizadas: ${done} de ${st.tracks.length}`);
        if (st.djVoice && E.voiceStatus === 'sin voz en español') lines.push('Tu teléfono no tiene voz en español instalada: actívala en Ajustes > Texto a voz.');
        info.replaceChildren(...lines.map(t => el('p', { className: 'note', textContent: t })));
        const best = E.matches(c.id, 4), sig = best.map(m => m.t.id).join();
        if (sig !== shown || !ideas.firstChild) {
          shown = sig;
          ideas.replaceChildren(...(best.length ? best.map(m => el('div', { className: 'item' }, el('img', { src: m.t.cover, alt: '' }),
            el('div', { className: 'txt' }, el('b', { textContent: m.t.title }), el('small', { textContent: `${Math.round(m.a.bpm)} BPM · ${E.camelot(m.a.key)} · ${Math.round(Math.max(0, Math.min(1, m.s)) * 100)} % compatible` })),
            btn('Poner', () => E.play(m.t.id)))) : [note('Aparecerán cuando haya más canciones analizadas.')]));
        }
      };
    }
    if (st.dj === 'continuous') body = [note('Reproduce la cola sin detenerse, uniendo una canción con la siguiente.')];

    if (st.dj === 'manual') {
      const decks = [0, 1].map(n => {
        const img = el('img', { alt: '' }), name = el('b'), who = el('small'), time = el('span', { className: 'note' });
        const select = el('select', { className: 'field', 'aria-label': 'Canción del deck', onchange: e => E.deckLoad(n, e.target.value) },
          st.tracks.slice(0, 500).map(t => el('option', { value: t.id, textContent: `${t.title} — ${t.artist}` })));
        const play = btn('Reproducir', () => E.deckToggle(n));
        const node = el('div', { className: 'deck' }, el('h3', { textContent: 'Deck ' + 'AB'[n] }),
          el('div', { className: 'row' }, img, el('div', { className: 'txt' }, name, who)), select, el('div', { className: 'row' }, play, time),
          slider('Volumen', 0, 100, 1, 100, v => E.deck(n, { vol: v / 100 }), v => v + '%').node,
          slider('Graves', -12, 12, 1, 0, v => E.deck(n, { bass: v }), v => v + ' dB').node,
          slider('Tempo', .9, 1.1, .01, 1, v => E.deck(n, { rate: v }), v => Math.round(v * 100) + '%').node);
        return { node, update() {
          const d = E.decks[n] || {}, t = S.track(d.id);
          if (t && img.dataset.id !== t.id) { img.dataset.id = t.id; img.src = t.cover; name.textContent = t.title; who.textContent = t.artist; select.value = t.id; }
          play.textContent = d.playing ? 'Pausar' : 'Reproducir';
          time.textContent = `${MV.time(d.time || 0)} / ${MV.time(d.duration || 0)}`;
          node.classList.toggle('live', E.active === n);
        } };
      });
      const x = slider('A ⇄ B', 0, 1, .01, E.cross || 0, v => E.setCross(v), () => '');
      body = [el('div', { className: 'decks' }, decks.map(d => d.node)), x.node, note('Al salir del modo manual sigue sonando el deck dominante.')];
      tick = () => decks.forEach(d => d.update());
    }
    open('DJ Music Mix', [tabs, ...body]);
    document.querySelector('#sheet').classList.toggle('wide', st.dj === 'manual');
    if (tick) { tick(); const h = setInterval(() => session === mine && tabs.isConnected && !document.querySelector('#overlay').hidden ? tick() : clearInterval(h), 500); }
  };
})();
