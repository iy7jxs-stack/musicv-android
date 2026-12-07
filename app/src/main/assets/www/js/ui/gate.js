/* Bienvenida: primero se crea el perfil, luego se da acceso a la música y recién entonces se entra a la app. */
(() => {
  const { $, el } = MV, st = MV.store.state;
  const box = () => $('#gate');
  const logo = () => el('img', { className: 'gLogo', src: 'assets/logo.png', alt: 'MusicV', width: 104, height: 104 });
  const allowed = () => !window.AndroidBridge || AndroidBridge.allowed();
  let mode = 'register', skipped = false;

  function profile() {
    const f = {}, err = el('p', { className: 'gErr' });
    const field = (k, ph, type = 'text', ac = 'off') => (f[k] = el('input', { className: 'gField', placeholder: ph, type, autocomplete: ac, autocapitalize: k === 'name' ? 'words' : 'none', spellcheck: false }));
    const reg = mode === 'register';
    const go = async () => {
      go.busy = true; err.textContent = '';
      const e = await MV.account[reg ? 'register' : 'login'](Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.value])));
      go.busy = false;
      if (e) { err.textContent = e; return; }
      next();
    };
    box().replaceChildren(el('div', { className: 'gCard glass' }, logo(),
      el('h1', { textContent: reg ? 'Crea tu perfil' : 'Bienvenido de nuevo' }),
      el('p', { className: 'gSub', textContent: reg ? 'Antes de entrar, crea tu perfil. Se guarda solo en este teléfono.' : 'Entra con tu correo y contraseña.' }),
      reg ? field('name', 'Nombre de usuario', 'text', 'username') : null,
      field('email', 'Correo electrónico', 'email', 'email'),
      field('pass', 'Contraseña', 'password', reg ? 'new-password' : 'current-password'),
      reg ? field('pass2', 'Repite la contraseña', 'password', 'new-password') : null,
      err,
      el('button', { className: 'gBtn', id: 'gGo', textContent: reg ? 'Crear perfil' : 'Entrar', onclick: () => go.busy || go() }),
      el('button', { className: 'gLink', id: 'gSwap', textContent: reg ? 'Ya tengo un perfil' : 'Crear un perfil nuevo', onclick: () => { mode = reg ? 'login' : 'register'; profile(); } })));
    Object.values(f).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
  }

  function permission() {
    box().replaceChildren(el('div', { className: 'gCard glass' }, logo(),
      el('h1', { textContent: 'Tu música, en MusicV' }),
      el('p', { className: 'gSub', textContent: 'Para mostrar tus canciones y sus portadas, MusicV necesita leer los audios de tu teléfono. No sale nada de tu teléfono: no hay internet.' }),
      el('p', { className: 'gSub', textContent: 'También te pedirá avisarte en la barra de notificaciones, para que controles la música con la pantalla bloqueada.' }),
      el('button', { className: 'gBtn', id: 'gAllow', textContent: 'Permitir acceso', onclick: () => AndroidBridge.askPermission() }),
      el('button', { className: 'gLink', id: 'gLater', textContent: 'Ahora no', onclick: () => { skipped = true; next(); } })));
  }

  function next() {
    console.info('MusicV gate: usuario=' + !!MV.account.user + ' permiso=' + allowed());
    document.body.classList.toggle('gated', !MV.account.user || (!allowed() && !skipped));   // mientras se ve la bienvenida, lo de atrás no gasta vidrio
    if (!MV.account.user) { profile(); box().hidden = false; return; }
    if (!allowed() && !skipped) { permission(); box().hidden = false; return; }
    if (!box().hidden) { box().hidden = true; box().replaceChildren(); }
    MV.library.load();
  }

  MV.gate = { start: next, check: () => { if (!box().hidden && MV.account.user) next(); } };
})();
