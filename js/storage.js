// PokéVault — Capa de persistencia escalable (IndexedDB + fallback localStorage)
const VaultDB = (() => {
  const DB_NAME = 'PokeVaultDB';
  const STORE = 'kv_store';
  const VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB no disponible'));
        return;
      }
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  return {
    async get(key, fallback = null) {
      try {
        const db = await open();
        return await new Promise((resolve) => {
          const tx = db.transaction(STORE, 'readonly');
          const req = tx.objectStore(STORE).get(key);
          req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
          req.onerror = () => resolve(fallback);
        });
      } catch (_) {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        const db = await open();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(value, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return true;
      } catch (_) {
        return false;
      }
    },
    async remove(key) {
      try {
        const db = await open();
        await new Promise((resolve) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch (_) {}
    }
  };
})();

window.VaultDB = VaultDB;

window.escapeHtml = function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"'`]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '`': '&#96;'
  }[c]));
};

window.sanitizeUrl = function sanitizeUrl(url, fallback = '') {
  const raw = String(url ?? '').trim();
  if (!raw) return fallback;
  if (/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,|\.?\/?img\/|\.?\/?assets\/)/i.test(raw)) {
    return raw;
  }
  return fallback;
};
