/* Contenido de demostración 100 % original: portadas dibujadas y audio sintetizado en el equipo. */
(() => {
  const list = [
    ['Luz de Neón', 'Aurora Norte', 'Medianoche', ['#e8842c', '#3a1405'], 220, 96, 1],
    ['Marea Violeta', 'Aurora Norte', 'Medianoche', ['#6a5acd', '#0b0a24'], 196, 84, 2],
    ['Dilo Despacio', 'Vía Clara', 'Cartas', ['#c4476a', '#2a0914'], 247, 104, 3],
    ['Ciudad Quieta', 'Vía Clara', 'Cartas', ['#d9d9d9', '#4a4a4a'], 174, 76, 0],
    ['Interludio 5', 'Los Faros', 'Costa', ['#1fa7b8', '#04232b'], 262, 112, 0],
    ['Última Parada', 'Los Faros', 'Costa', ['#3f9d63', '#061c10'], 185, 90, 0],
    ['Cuando Termine', 'Aurora Norte', 'Medianoche', ['#b83b2e', '#1d0504'], 233, 100, 0],
    ['Te Lo Dije', 'Vía Clara', 'Cartas', ['#a89070', '#1f180f'], 208, 88, 0]
  ];
  const verses = [
    'La calle se enciende despacio|y yo camino sin mirar|queda tu nombre en los letreros|que no se quieren apagar|Luz de neón, quédate un rato|que todavía no me voy',
    'Sube la marea en la ventana|todo se pinta de violeta|dejo el reloj sobre la mesa|que hoy nadie venga a preguntar|Ola que vuelve, ola que sabe|lo que no supe contestar',
    'Dilo despacio, que te escucho|no tengo prisa por saber|cada palabra que se queda|me enseña cómo responder|Habla bajito, la noche es larga|y hay tiempo para entender',
    'Ciudad quieta de madrugada|ni un solo coche en la avenida|solo mis pasos y los tuyos|buscando dónde está la salida|Duerme la gente, sueña la plaza|y yo despierto todavía',
    'Cinco minutos junto al faro|sal en las manos y en la voz|no hace falta decir nada|el mar lo dice por los dos|Interludio, respira hondo|antes de la otra canción',
    'Última parada del camino|bajo contigo en la estación|llevo la tarde en la mochila|y una promesa en el cajón|Si el tren se marcha sin nosotros|no pediremos perdón',
    'Cuando termine la tormenta|vamos a abrir de par en par|tengo una silla en el balcón|para el que quiera regresar|Cuando termine, cuando termine|vuelve la luz a este lugar',
    'Te lo dije mirando al suelo|y lo repito sin temblar|hay cosas simples que se dicen|una sola vez y nada más|Te lo dije, ya lo sabes|ahora te toca a ti hablar'
  ];
  const timed = text => text.split('|').map((line, i) => `[00:${(3 + i * 3.6).toFixed(2).padStart(5, '0')}]${line}`).join('\n');

  function cover([a, b], i, album) {
    const c = document.createElement('canvas'); c.width = c.height = 500; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 500, 500); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 500, 500);
    for (let k = 0; k < 9; k++) {
      x.beginPath();
      const px = (i * 97 + k * 143) % 500, py = (i * 61 + k * 89) % 500;
      x.arc(px, py, 30 + ((k * 37 + i * 11) % 110), 0, 7);
      x.fillStyle = k % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.18)'; x.fill();
    }
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3;
    for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(250, 230, 60 + k * 22, i + k, i + k + 3.6); x.stroke(); }
    x.fillStyle = '#fff'; x.font = '600 30px Inter, Segoe UI, sans-serif'; x.textAlign = 'center'; x.fillText(album.toUpperCase(), 250, 455);
    return c.toDataURL('image/jpeg', .85);
  }
  /* Bucle musical corto: bajo, acorde arpegiado y pulso. Devuelve un WAV. */
  MV.synth = (root, bpm, seconds = 48) => {
    const rate = 22050, n = rate * seconds, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    const beat = 60 / bpm, chords = [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], f = s => root * 2 ** (s / 12);
    for (let i = 0; i < n; i++) {
      const t = i / rate, ch = chords[Math.floor(t / (beat * 4)) % 4], tb = t % beat, te = t % (beat / 2);
      const note = ch[Math.floor(t / (beat / 2)) % 4];
      let s = Math.sin(6.2832 * f(note) * t) * Math.exp(-te * 7) * .22
        + Math.sin(6.2832 * f(ch[0] - 12) * t) * .16
        + Math.sin(6.2832 * (48 + 70 * Math.exp(-tb * 30)) * tb) * Math.exp(-tb * 12) * .38;
      for (const c of ch) s += Math.sin(6.2832 * f(c) * t) * .025;
      s *= Math.min(1, t * 2, (seconds - t) * 2);
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  };
  MV.demoTracks = () => list.map(([title, artist, album, colors, root, bpm, vid], i) => ({
    id: 'demo-' + i, title, artist, album, cover: cover(colors, i, album), demo: { root, bpm }, duration: 48, lyrics: timed(verses[i]),
    video: vid ? `assets/video/demo-${vid}.webm` : null
  }));
})();
