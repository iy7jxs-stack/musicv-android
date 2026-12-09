/* Estado global único. Toda la interfaz se dibuja a partir de aquí. */
(() => {
  const KEY = 'musicv.v2';
  const defaults = { volume: 80, muted: false, repeat: 'off', shuffle: false, favorites: [], history: [], recent: [], lyKin: false, playlists: [],
    eq: [0, 0, 0, 0, 0], profile: { name: '', bio: '', photo: '' }, fx: { blur: 22, glass: 46, shine: 18, anim: true, ambient: true, bg: 7 }, skin: 'main', hidden: [], session: null, aiStyle: 'club', djVoice: true, fade: 8, energy: 0 };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const state = { ...defaults, ...saved, tracks: [], queue: [], currentId: null, playing: false, time: 0, duration: 0 };
  const subs = [];
  MV.store = {
    state,
    on: fn => subs.push(fn),
    set(patch) {
      Object.assign(state, patch);
      if (Object.keys(patch).some(k => k in defaults)) try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.keys(defaults).map(k => [k, state[k]])))); } catch {}
      subs.forEach(fn => fn(state, patch));
    },
    track: id => state.tracks.find(t => t.id === id),
    current: () => state.tracks.find(t => t.id === state.currentId)
  };
})();
