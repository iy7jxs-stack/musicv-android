/* DJ Music Mix: automático, manual (dos decks) y continuo. */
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

  MV.dj = function render(open) {
    const E = MV.engine, tabs = el('div', { className: 'row' },
      MODES.map(([k, n]) => btn(n, () => { E.djMode(k); if (k !== 'manual' && !st.playing) E.play(); render(open); }, st.dj === k ? 'on' : '')),
      btn('Apagado', () => { E.djMode(null); render(open); }, st.dj ? '' : 'on'));
    let body = [note('Elige un modo.')], tick = null;

    if (st.dj === 'auto') {
      const next = el('p', { className: 'note' });
      body = [note('Antes de que termine cada canción, mezcla la siguiente de la cola con un crossfade. No analiza BPM ni tonalidad.'),
        slider('Mezcla', 2, 12, 1, st.fade, v => S.set({ fade: v }), v => v + ' s').node, next,
        btn('Mezclar ahora', () => E.next())];
      tick = () => { const t = S.track(E.nextId); next.textContent = `Suena: ${S.current().title}` + (st.shuffle ? ' · siguiente al azar' : t ? ` · Siguiente: ${t.title}` : ''); };
    }
    if (st.dj === 'ai') {
      const info = el('div', { className: 'aiBox' }), style = el('div', { className: 'row' },
        [['club', 'Club (mezcla en cualquier parte)'], ['smooth', 'Suave (del final al inicio)']].map(([k, n]) => btn(n, () => { S.set({ aiStyle: k }); render(open); }, st.aiStyle === k ? 'on' : '')));
      body = [note('Un DJ integrado que trabaja solo, sin internet: analiza cada canción de tu equipo (tempo, tonalidad, compases y energía), ajusta el tempo, intercambia los graves y entra sobre el compás. En modo Club también mezcla a mitad de canción y entra directo al punto fuerte, como en una discoteca.'),
        style, info, btn('Mezclar ahora', () => { if (!E.ai.mixNow()) MV.toast('Espera un momento: todavía analiza las canciones'); })];
      tick = () => {
        const a = E.ai.status(), c = S.current(), nx = a.next, cur = a.cur;
        const key = MV.analysis.keyName;
        const lines = [];
        lines.push(`Suena: ${c.title}` + (cur ? ` · ${Math.round(cur.bpm)} BPM · ${key(cur.key)}` : a.busy ? ' · analizando…' : ' · sin análisis (se usará fundido simple)'));
        if (nx) lines.push(`Siguiente: ${nx.title}` + (a.nextAna ? ` · ${Math.round(a.nextAna.bpm)} BPM · ${key(a.nextAna.key)}` : ' · analizando…'));
        else lines.push(st.shuffle ? 'Siguiente: al azar al llegar el momento' : 'Siguiente: —');
        if (a.mixing) lines.push('● Mezclando ahora…');
        else if (a.plan) lines.push(`Plan: ${a.plan.text}`, `Empieza en ${MV.time(a.plan.exitAt)} y dura ${a.plan.len.toFixed(1)} s${a.plan.mid ? ' (a mitad de la canción)' : ''}`);
        info.replaceChildren(...lines.map(t => el('p', { className: 'note', textContent: t })));
      };
    }
    if (st.dj === 'continuous') body = [note('Reproduce la cola sin detenerse: prepara la siguiente canción antes de que termine la actual y vuelve a empezar al llegar al final.')];

    if (st.dj === 'manual') {
      const decks = [0, 1].map(n => {
        const c = E.ch[n], img = el('img', { alt: '' }), name = el('b'), who = el('small'), time = el('span', { className: 'note' });
        const select = el('select', { className: 'field', 'aria-label': 'Canción del deck', onchange: e => { E.deckLoad(n, e.target.value); tick(); } },
          st.tracks.map(t => el('option', { value: t.id, textContent: `${t.title} — ${t.artist}` })));
        const play = btn('Reproducir', () => E.deckToggle(n));
        const pos = slider('Posición', 0, 1000, 1, 0, v => { if (isFinite(c.audio.duration)) c.audio.currentTime = v / 1000 * c.audio.duration; }, () => '');
        const node = el('div', { className: 'deck' }, el('h3', { textContent: 'Deck ' + 'AB'[n] }),
          el('div', { className: 'row' }, img, el('div', { className: 'txt' }, name, who)), select,
          el('div', { className: 'row' }, play, time), pos.node,
          slider('Volumen', 0, 100, 1, Math.round(c.vol * 100), v => E.deckVolume(n, v / 100), v => v + '%').node,
          ['Graves', 'Medios', 'Agudos'].map((l, i) => slider(l, -24, 12, 1, c.eq[i], v => E.deckEq(n, i, v), v => v + ' dB').node),
          slider('Tempo', .85, 1.15, .01, c.audio.playbackRate, v => E.deckRate(n, v), v => Math.round(v * 100) + '%').node);
        return { node, update() {
          const t = S.track(c.id);
          if (img.dataset.id !== t.id) { img.dataset.id = t.id; img.src = t.cover; name.textContent = t.title; who.textContent = t.artist; select.value = t.id; }
          const d = c.audio.duration || t.duration || 0;
          play.textContent = c.audio.paused ? 'Reproducir' : 'Pausar';
          time.textContent = `${MV.time(c.audio.currentTime)} / ${MV.time(d)}`;
          if (document.activeElement !== pos.input) { pos.input.value = d ? c.audio.currentTime / d * 1000 : 0; pos.paint(); }
          node.classList.toggle('live', E.active === n);
        } };
      });
      const x = slider('A ⇄ B', 0, 1, .01, E.cross, v => { clearInterval(E.mixing); E.setCross(v); }, () => '');
      let secs = 6;
      body = [el('div', { className: 'decks' }, decks.map(d => d.node)), x.node,
        slider('Transición', 2, 12, 1, secs, v => secs = v, v => v + ' s').node,
        btn('Hacer transición', () => E.transition(secs, () => { x.input.value = E.cross; x.paint(); }), 'on'),
        note('Al salir del modo manual sigue sonando el deck dominante.')];
      tick = () => decks.forEach(d => d.update());
    }
    open('DJ Music Mix', [tabs, ...body]);
    document.querySelector('#sheet').classList.toggle('wide', st.dj === 'manual');
    if (tick) { tick(); const h = setInterval(() => tabs.isConnected && !document.querySelector('#overlay').hidden ? tick() : clearInterval(h), 250); }
  };
})();
