/* Música importada: se guarda en el navegador (IndexedDB), no sale del equipo. */
MV.db = (() => {
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('musicv', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const tx = db.transaction('tracks', mode); const rq = fn(tx.objectStore('tracks')); tx.oncomplete = () => ok(rq.result); tx.onerror = () => no(tx.error); }); };
  return { all: () => run('readonly', s => s.getAll()), put: t => run('readwrite', s => s.put(t)), del: id => run('readwrite', s => s.delete(id)) };
})();
