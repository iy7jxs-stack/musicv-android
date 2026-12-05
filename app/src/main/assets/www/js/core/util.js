window.MV = {};
MV.$ = s => document.querySelector(s);
MV.el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
  return n;
};
MV.time = s => !isFinite(s) ? '0:00' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
MV.toast = msg => { const t = MV.$('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3200); };
const P = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const F = d => P(`<g fill="currentColor" stroke-width="1">${d}</g>`);
MV.icons = {
  wifi: P('<path d="M2 8.5a15 15 0 0 1 20 0M5 12.2a10.5 10.5 0 0 1 14 0M8.5 15.8a5.5 5.5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>'),
  phones: P('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>'),
  user: F('<circle cx="12" cy="7.5" r="4"/><path d="M4 21c0-5 3.5-7.5 8-7.5s8 2.5 8 7.5z"/>'),
  down: F('<path d="M6 9h12l-6 7z"/>'), chev: P('<path d="M6 9l6 6 6-6"/>'),
  play: F('<path d="M7 4.5l13 7.5-13 7.5z"/>'), pause: F('<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'),
  prev: F('<path d="M12 6v12L3 12zM21 6v12l-9-6z"/>'), next: F('<path d="M12 6v12l9-6zM3 6v12l9-6z"/>'),
  repeat: P('<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>'),
  heart: P('<path d="M12 20S3.5 14.8 3.5 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.500 2.400C20.500 14.800 12 20 12 20z"/>'),
  dots: F('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'),
  bubble: P('<path d="M4 5h16v11h-5l-3 4-3-4H4z"/><path d="M8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01"/>'),
  sliders: P('<path d="M6 4v16M12 4v16M18 4v16"/><path d="M4 9h4M10 15h4M16 8h4"/>'),
  vol: P('<path d="M4 9h4l5-4v14l-5-4H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>'),
  muted: P('<path d="M4 9h4l5-4v14l-5-4H4zM17 9.500l5 5M22 9.500l-5 5"/>'),
  search: P('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>'),
  target: P('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  moon: P('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'),
  trash: P('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  refresh: P('<path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5"/>'),
  check: F('<path d="M12 2l2.400 1.800 3-.1.9 2.900 2.400 1.800-.9 2.900.9 2.900-2.400 1.800-.9 2.900-3-.1L12 22l-2.400-1.800-3 .1-.9-2.900-2.400-1.800.9-2.900-.9-2.900 2.400-1.800.9-2.900 3 .1z"/><path d="M8 12l3 3 5-6" fill="none" stroke="#000" stroke-width="2"/>'),
  user2: P('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>'),
  shuffle: P('<path d="M3 7h3c5 0 6 10 11 10h4M3 17h3c5 0 6-10 11-10h4M18 4l3 3-3 3M18 14l3 3-3 3"/>')
};
MV.icon = (node, name) => { if (node.dataset.icon !== name || !node.firstChild) { node.dataset.icon = name; node.innerHTML = MV.icons[name]; } };
