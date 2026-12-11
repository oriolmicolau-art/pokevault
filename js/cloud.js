// PokéVault — Cuentas y sincronización (Supabase)
// - Modo invitado: todo sigue funcionando en local, como antes.
// - Con sesión: álbumes, colección y mercado se guardan en la cuenta (tabla user_data)
//   y se sincronizan entre dispositivos. Al iniciar sesión se migran los datos del invitado.
(function () {
  'use strict';
  const CFG = window.POKEVAULT_CONFIG || {};
  const KEYS = ['pokevault:albums', 'pokevault:owned', 'pokevault_market_state_v3'];
  const MKT_KEY = 'pokevault_market_state_v3';
  const M_UID = 'pokevault:cloud_uid';
  const M_AT = 'pokevault:cloud_synced_at';
  const M_DIRTY = 'pokevault:cloud_dirty';
  const configured = Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase && window.supabase.createClient);

  const ls = window.localStorage;
  const rawSet = Storage.prototype.setItem;
  const rawGet = (k) => { try { return ls.getItem(k); } catch (_) { return null; } };
  const rawPut = (k, v) => { try { rawSet.call(ls, k, v); } catch (_) {} };
  const rawDel = (k) => { try { ls.removeItem(k); } catch (_) {} };

  let client = null, user = null, applying = false, pushTimer = null, pushing = false;
  let status = 'guest'; // guest | idle | saving | offline | error
  const listeners = [];
  const setStatus = (s) => { status = s; listeners.forEach((fn) => fn()); };

  // ---------- Detectar cambios locales y subirlos ----------
  Storage.prototype.setItem = function (k, v) {
    rawSet.apply(this, arguments);
    if (this === ls && !applying && user && KEYS.indexOf(k) !== -1) schedulePush();
  };
  function schedulePush() {
    rawPut(M_DIRTY, '1');
    setStatus('saving');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushAll, 1500);
  }
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && rawGet(M_DIRTY)) { clearTimeout(pushTimer); pushAll(); } });
  window.addEventListener('online', () => { if (user && rawGet(M_DIRTY)) pushAll(); });

  function readLocal() {
    const out = {};
    KEYS.forEach((k) => { const r = rawGet(k); if (r) { try { out[k] = JSON.parse(r); } catch (_) {} } });
    return out;
  }
  async function pushAll(dataOverride) {
    if (!client || !user) return true;
    if (pushing) { schedulePush(); return false; }
    pushing = true;
    try {
      const data = dataOverride || readLocal();
      const at = new Date().toISOString();
      const rows = Object.keys(data).map((k) => ({ user_id: user.id, key: k, value: data[k], updated_at: at }));
      if (rows.length) {
        const { error } = await client.from('user_data').upsert(rows, { onConflict: 'user_id,key' });
        if (error) throw error;
      }
      rawPut(M_AT, at); rawDel(M_DIRTY);
      setStatus('idle');
      return true;
    } catch (e) {
      setStatus(navigator.onLine === false ? 'offline' : 'error');
      return false;
    } finally { pushing = false; }
  }
  async function pullAll() {
    const { data, error } = await client.from('user_data').select('key,value,updated_at');
    if (error) throw error;
    const map = {}; let max = '';
    (data || []).forEach((r) => { map[r.key] = r.value; if (r.updated_at > max) max = r.updated_at; });
    return { map, max };
  }

  // ---------- Fusionar datos de invitado con los de la cuenta ----------
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  function mergeAll(local, cloud) {
    const out = {};
    // Álbumes: unión
    const a = Array.isArray(local[KEYS[0]]) ? local[KEYS[0]] : [], b = Array.isArray(cloud[KEYS[0]]) ? cloud[KEYS[0]] : [];
    if (a.length || b.length) out[KEYS[0]] = Array.from(new Set(b.concat(a)));
    // Cartas conseguidas: normal/reverse si alguna de las dos las tiene
    const oa = isObj(local[KEYS[1]]) ? local[KEYS[1]] : {}, ob = isObj(cloud[KEYS[1]]) ? cloud[KEYS[1]] : {};
    if (Object.keys(oa).length || Object.keys(ob).length) {
      const o = {};
      new Set(Object.keys(oa).concat(Object.keys(ob))).forEach((id) => {
        const x = oa[id] || {}, y = ob[id] || {};
        o[id] = { ...x, ...y, normal: Boolean(x.normal || y.normal), reverse: Boolean(x.reverse || y.reverse) };
      });
      out[KEYS[1]] = o;
    }
    // Mercado
    const ma = isObj(local[MKT_KEY]) ? local[MKT_KEY] : null, mb = isObj(cloud[MKT_KEY]) ? cloud[MKT_KEY] : null;
    if (ma || mb) {
      const x = ma || {}, y = mb || {};
      const col = {}, cx = isObj(x.collection) ? x.collection : {}, cy = isObj(y.collection) ? y.collection : {};
      new Set(Object.keys(cx).concat(Object.keys(cy))).forEach((id) => { col[id] = Math.max(Number(cx[id]) || 0, Number(cy[id]) || 0); });
      const items = [], seen = new Set();
      (Array.isArray(y.customItems) ? y.customItems : []).concat(Array.isArray(x.customItems) ? x.customItems : []).forEach((it) => { if (it && it.id && !seen.has(it.id)) { seen.add(it.id); items.push(it); } });
      const hist = Array.from(new Set((Array.isArray(y.history) ? y.history : []).concat(Array.isArray(x.history) ? x.history : []))).slice(0, 8);
      out[MKT_KEY] = { collection: col, customItems: items, history: hist, targets: { ...(x.targets || {}), ...(y.targets || {}) }, sources: y.sources || x.sources || {} };
    }
    return out;
  }

  async function applyLocal(data) {
    applying = true;
    try {
      KEYS.forEach((k) => { if (k in data) rawPut(k, JSON.stringify(data[k])); else rawDel(k); });
      if (window.VaultDB) { if (MKT_KEY in data) await window.VaultDB.set(MKT_KEY, data[MKT_KEY]); else await window.VaultDB.remove(MKT_KEY); }
    } finally { applying = false; }
  }
  function safeReload() {
    const last = Number(sessionStorage.getItem('pokevault:reloaded') || 0);
    if (Date.now() - last < 8000) return;
    try { sessionStorage.setItem('pokevault:reloaded', String(Date.now())); } catch (_) {}
    location.reload();
  }

  // Tras iniciar sesión (o al detectar una sesión sin marcar): fusiona invitado + cuenta
  async function migrateAndReload() {
    const { map } = await pullAll();
    const local = readLocal();
    const merged = Object.keys(map).length ? mergeAll(local, map) : local;
    await applyLocal(merged);
    const ok = await pushAll(merged);
    if (!ok) throw new Error('No se pudo guardar en la cuenta');
    rawPut(M_UID, user.id);
    safeReload();
  }

  // Al cargar la web con sesión ya iniciada
  async function reconcileOnLoad() {
    try {
      if (rawGet(M_UID) !== user.id) { await migrateAndReload(); return; }
      if (rawGet(M_DIRTY)) { await pushAll(); return; }
      const { map, max } = await pullAll();
      const syncedAt = rawGet(M_AT) || '';
      if (max && max > syncedAt) { await applyLocal(map); rawPut(M_AT, max); safeReload(); }
      else setStatus('idle');
    } catch (_) { setStatus(navigator.onLine === false ? 'offline' : 'error'); }
  }

  // ---------- Acciones de cuenta ----------
  const ERR = {
    'Invalid login credentials': 'Email o contraseña incorrectos.',
    'User already registered': 'Ese email ya tiene una cuenta. Prueba a iniciar sesión.',
    'Email not confirmed': 'Primero confirma tu email (te enviamos un enlace).',
    'Signup requires a valid password': 'Escribe una contraseña válida.'
  };
  const humanError = (e) => {
    const m = (e && e.message) || '';
    if (ERR[m]) return ERR[m];
    if (/at least \d+ char/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera un momento.';
    if (/valid email|invalid.*email/i.test(m)) return 'Escribe un email válido.';
    if (/fetch|network/i.test(m)) return 'Sin conexión con el servidor. Inténtalo de nuevo.';
    return m || 'Ha ocurrido un error. Inténtalo de nuevo.';
  };
  async function signIn(email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user; await migrateAndReload();
  }
  async function signUp(email, password) {
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('User already registered');
    if (data.session) { user = data.user; await migrateAndReload(); return 'ok'; }
    return 'confirm';
  }
  async function resetPassword(email) {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
  }
  async function setNewPassword(password) {
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;
  }
  async function signOut() {
    clearTimeout(pushTimer);
    if (rawGet(M_DIRTY)) await pushAll();
    try { await client.auth.signOut(); } catch (_) {}
    applying = true;
    KEYS.concat([M_UID, M_AT, M_DIRTY]).forEach(rawDel);
    if (window.VaultDB) await window.VaultDB.remove(MKT_KEY);
    applying = false;
    user = null;
    location.hash = '';
    location.reload();
  }

  window.PokeCloud = {
    configured,
    get user() { return user; },
    get client() { return client; },
    get status() { return status; },
    onChange(fn) { listeners.push(fn); },
    signIn, signUp, signOut, resetPassword, setNewPassword, humanError,
    onRecovery: null
  };

  async function init() {
    if (!configured) return;
    client = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && typeof window.PokeCloud.onRecovery === 'function') setTimeout(window.PokeCloud.onRecovery, 0);
    });
    try {
      const { data } = await client.auth.getSession();
      user = data && data.session ? data.session.user : null;
    } catch (_) { user = null; }
    if (/access_token|type=recovery|error_description/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    if (user) { setStatus('saving'); await reconcileOnLoad(); } else setStatus('guest');
    listeners.forEach((fn) => fn());
  }
  window.PokeCloud.ready = init();
})();
