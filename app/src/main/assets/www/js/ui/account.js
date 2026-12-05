/* Registro e inicio de sesión. Por ahora las cuentas viven en este equipo (sin servidor):
   la contraseña nunca se guarda, solo un hash PBKDF2 con sal propia. */
(() => {
  const { el } = MV, S = MV.store, st = S.state, KEY = 'musicv.accounts';
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = list => localStorage.setItem(KEY, JSON.stringify(list));
  async function hash(pass, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, key, 256));
  }
  const okMail = m => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m);
  MV.account = {
    get user() { return st.session; },
    async register({ name, email, pass, pass2 }) {
      name = name.trim(); email = email.trim().toLowerCase();
      if (name.length < 2) return 'Escribe un nombre de usuario (mínimo 2 letras).';
      if (!okMail(email)) return 'Ese correo no parece válido.';
      if (pass.length < 6) return 'La contraseña necesita al menos 6 caracteres.';
      if (pass !== pass2) return 'Las contraseñas no coinciden.';
      const list = all();
      if (list.some(a => a.email === email)) return 'Ya existe una cuenta con ese correo. Inicia sesión.';
      const salt = hex(crypto.getRandomValues(new Uint8Array(16))), acc = { id: 'u' + Date.now().toString(36), name, email, salt, hash: await hash(pass, salt), created: Date.now() };
      save([...list, acc]);
      S.set({ session: { id: acc.id, name, email }, profile: { ...st.profile, name: st.profile.name || name } });
      return null;
    },
    async login({ email, pass }) {
      email = email.trim().toLowerCase();
      const acc = all().find(a => a.email === email);
      if (!acc || acc.hash !== await hash(pass, acc.salt)) return 'Correo o contraseña incorrectos.';
      S.set({ session: { id: acc.id, name: acc.name, email: acc.email } });
      return null;
    },
    logout() { S.set({ session: null }); }
  };
})();
