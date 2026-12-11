// PokéVault — Intercambios: anuncios (busco / vendo / cambio), fotos, respuestas y chat privado.
// Necesita cuentas (cloud.js) y supabase_intercambios.sql ejecutado en Supabase.
(function () {
  'use strict';
  const C = window.PokeCloud;
  if (!C) return;
  const esc = window.escapeHtml;
  const $ = (id) => document.getElementById(id);
  const sb = () => C.client;
  const BUCKET = 'listing-photos';
  const TYPES = {
    busco: { label: 'Compro', want: 'Quiero comprar', cls: 't-busco', ask: 'La tengo', ico: '🔎' },
    vendo: { want: 'Quiero vender', label: 'Vendo', cls: 't-vendo', ask: 'Me interesa', ico: '💶' },
    cambio: { want: 'Quiero intercambiar', label: 'Cambio', cls: 't-cambio', ask: 'Me interesa', ico: '⇄' }
  };
  const CONDS = { MINT: 'Mint', NM: 'Casi nueva (NM)', LP: 'Poco uso (LP)', MP: 'Uso moderado (MP)', HP: 'Muy usada (HP)', DMG: 'Dañada' };
  const IMG_OK = /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io)\//;
  const PAGE = 24;

  let profile = null, setupError = null, tab = 'feed', mountEl = null, loadingUser = null;
  let filters = { type: 'all', q: '' }, feedItems = [], feedMore = false;
  let inbox = [], counts = {}, chat = null, chatTimer = null, inboxTimer = null, bgTimer = null;
  const full = {}; // caché de cartas completas

  // ---------- utilidades ----------
  const ago = (iso) => {
    const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'ahora';
    if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
    return 'hace ' + Math.round(s / 86400) + ' d';
  };
  const hhmm = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const eur = (n) => (n == null ? '' : Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }));
  const photoUrl = (p) => sb().storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
  const safeImg = (u) => (u && IMG_OK.test(u) ? u : '');
  function humanErr(e) {
    const m = (e && (e.message || e.details)) || '';
    if (/relation .* does not exist|schema cache|Could not find the (table|function)/i.test(m)) return 'Falta preparar la base de datos: ejecuta supabase_intercambios.sql en Supabase (ver LEEME_INTERCAMBIOS.md).';
    if (/permission denied/i.test(m)) return 'Faltan permisos en Supabase: vuelve a ejecutar supabase_intercambios.sql.';
    if (/profiles_username_lower|duplicate key.*username/i.test(m)) return 'Ese nombre de usuario ya está en uso.';
    if (/profiles_username_ok/.test(m)) return 'El nombre debe tener 3-20 caracteres: letras, números o _.';
    if (/máximo de 30/i.test(m)) return 'Has alcanzado el máximo de 30 anuncios abiertos. Cierra alguno para publicar otro.';
    if (/row-level security|violates row/i.test(m)) return 'No se pudo completar: el anuncio puede estar cerrado o hay un bloqueo entre vosotros.';
    if (/fetch|network|Failed/i.test(m)) return 'Sin conexión con el servidor. Inténtalo de nuevo.';
    return m || 'Ha ocurrido un error. Inténtalo de nuevo.';
  }
  const toast = (t, bad) => {
    let el = $('trToast');
    if (!el) { el = document.createElement('div'); el.id = 'trToast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.className = 'tr-toast show ' + (bad ? 'bad' : '');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 3200);
  };


  // ---------- seguridad: consejos, aviso legal y bloqueos ----------
  const SAFETY_HTML = '<details class="tr-safe"><summary>🛡 Consejos para intercambiar con seguridad</summary><div class="tr-safe-in"><ul>' +
    '<li><b>PokéVault solo pone en contacto.</b> No gestiona pagos, envíos ni garantías: el trato es entre vosotros y bajo vuestra responsabilidad.</li>' +
    '<li>Desconfía de precios demasiado buenos y de la prisa. Pide <b>fotos reales</b> de la carta (anverso, reverso y esquinas) con tu nombre o la fecha de hoy en un papel.</li>' +
    '<li>Para pagar usa métodos con protección al comprador (PayPal «Bienes y servicios»). <b>Evita</b> transferencias directas, Bizum a desconocidos, criptomonedas o tarjetas regalo.</li>' +
    '<li>Envía con <b>seguimiento y seguro</b> (certificado) y guarda el justificante. En cartas de valor, valora quedar en persona en un lugar público.</li>' +
    '<li>No compartas datos personales (dirección, teléfono, DNI) hasta que el trato esté claro, ni subas fotos con ellos. Las fotos de los anuncios son públicas para quien tenga el enlace.</li>' +
    '<li>¿Algo no cuadra? Usa <b>⚑ Reportar</b> en el anuncio o <b>🚫 Bloquear</b> al usuario.</li>' +
    '</ul><p>Al usar Intercambios aceptas los <a href="legal.html" target="_blank" rel="noopener">términos y la política de privacidad</a>. <button type="button" class="tr-link" id="trBlocked">Gestionar usuarios bloqueados</button></p></div></details>';

  async function blockUser(userId, name, after) {
    if (!userId || userId === C.user.id) return;
    const { error } = await sb().from('blocks').insert({ blocker_id: C.user.id, blocked_id: userId });
    if (error && !/duplicate/i.test(error.message || '')) return toast(humanErr(error), true);
    toast('Has bloqueado a @' + name + '. Ya no veréis vuestros anuncios ni podréis escribiros.');
    if (after) after();
  }
  async function openBlocked() {
    const el = openModal('<h2>Usuarios bloqueados</h2><div id="trBlockList"><div class="tr-loading">Cargando…</div></div>');
    const { data, error } = await sb().from('blocks').select('blocked_id, profiles!blocks_blocked_id_fkey(username)').eq('blocker_id', C.user.id);
    const box = el.querySelector('#trBlockList'); if (!box) return;
    if (error) { box.innerHTML = '<div class="tr-empty-s">' + esc(humanErr(error)) + '</div>'; return; }
    if (!data.length) { box.innerHTML = '<p class="tr-note">No has bloqueado a nadie.</p>'; return; }
    box.innerHTML = data.map((b) => '<div class="tr-blk"><b>@' + esc(b.profiles && b.profiles.username || 'usuario') + '</b><button type="button" class="tr-btn" data-id="' + esc(b.blocked_id) + '">Desbloquear</button></div>').join('');
    box.querySelectorAll('button[data-id]').forEach((btn) => btn.addEventListener('click', async () => {
      const { error: e2 } = await sb().from('blocks').delete().eq('blocker_id', C.user.id).eq('blocked_id', btn.dataset.id);
      if (e2) return toast(humanErr(e2), true);
      btn.closest('.tr-blk').remove(); toast('Usuario desbloqueado'); setTab(tab);
    }));
  }

  // ---------- ventana modal ----------
  let modal = null;
  function openModal(html, cls) {
    closeModal();
    modal = document.createElement('div');
    modal.className = 'tr-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = '<div class="tr-modal-box ' + (cls || '') + '"><button type="button" class="tr-x" aria-label="Cerrar">✕</button><div class="tr-modal-in">' + html + '</div></div>';
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    modal.querySelector('.tr-x').addEventListener('click', closeModal);
    document.body.appendChild(modal);
    return modal.querySelector('.tr-modal-in');
  }
  function closeModal() { if (modal) { modal.remove(); modal = null; } }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal) closeModal(); });

  // ---------- estado de cuenta ----------
  async function ensureProfile() {
    if (!C.user) return null;
    if (profile && profile.user_id === C.user.id) return profile;
    if (loadingUser) return loadingUser;
    loadingUser = (async () => {
      const { data, error } = await sb().from('profiles').select('user_id,username').eq('user_id', C.user.id).maybeSingle();
      if (error) throw error;
      profile = data || null;
      return profile;
    })();
    try { return await loadingUser; } finally { loadingUser = null; }
  }
  function openAccount() { const b = $('accountBtn'); if (b) b.click(); }

  // ---------- montaje ----------
  async function mount(el) {
    if (mountEl && mountEl !== el) mountEl.innerHTML = '';
    mountEl = el;
    stopChatPoll();
    if (!C.configured) { el.innerHTML = gateCard('Las cuentas no están configuradas', 'Para usar Intercambios hay que activar las cuentas (ver LEEME_CUENTAS.md).'); return; }
    await C.ready;
    if (!C.user) {
      el.innerHTML = gateCard('Inicia sesión para ver los anuncios', 'Intercambios es solo para usuarios registrados: así sabemos con quién hablas y nadie ve tu email.', '<button type="button" class="tr-btn tr-primary" id="trLogin">Iniciar sesión / Crear cuenta</button>');
      $('trLogin').addEventListener('click', openAccount);
      return;
    }
    el.innerHTML = '<div class="tr-loading">Cargando…</div>';
    try { await ensureProfile(); } catch (e) { el.innerHTML = gateCard('No se pudo cargar', humanErr(e)); return; }
    if (!profile) { renderUsernameSetup(); return; }
    renderShell();
    refreshInbox().catch(() => {});
    setTab(tab);
  }
  const gateCard = (title, text, extra) => '<div class="tr-gate"><div class="tr-gate-ico">⇄</div><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' + (extra || '') + '</div>';

  function renderUsernameSetup() {
    mountEl.innerHTML = '<div class="tr-gate"><div class="tr-gate-ico">👋</div><h2>Elige tu nombre de entrenador</h2><p>Es lo que verán los demás en tus anuncios y mensajes. Tu email nunca se muestra.</p><form id="trUserForm" class="tr-userform" novalidate><input id="trUserInput" maxlength="20" placeholder="p. ej. AshKetchum_92" autocomplete="off" aria-label="Nombre de usuario"><button class="tr-btn tr-primary" type="submit">Guardar</button></form><div class="tr-msg" id="trUserMsg" role="alert"></div><small>3-20 caracteres: letras, números o _</small></div>';
    $('trUserForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const u = $('trUserInput').value.trim(), msg = $('trUserMsg');
      if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) { msg.textContent = 'Usa 3-20 caracteres: letras, números o _.'; return; }
      msg.textContent = '';
      const { data, error } = await sb().from('profiles').insert({ user_id: C.user.id, username: u }).select('user_id,username').single();
      if (error) { msg.textContent = humanErr(error); return; }
      profile = data; mount(mountEl);
    });
  }

  function renderShell() {
    const tabBtn = (t, label) => '<button type="button" role="tab" data-tab="' + t + '">' + label + '</button>';
    mountEl.innerHTML =
      '<div class="tr-wrap"><header class="tr-hub"><div class="tr-hicon" aria-hidden="true">⇄</div><div class="tr-htitle"><h2>Vault Exchange</h2><p>Compra, vende y cambia con otros entrenadores</p></div>' +
      '<nav class="tr-tabs" role="tablist">' + tabBtn('feed', '⇄ Intercambios') + tabBtn('mine', '🏷 Mis ofertas') + tabBtn('inbox', '💬 Mensajes <span class="tr-badge" id="trUnread" hidden>0</span>') + '</nav>' +
      '<button type="button" class="tr-user" id="trUser">⚡ @' + esc(profile.username) + '</button></header>' + SAFETY_HTML + '<div id="trBody"></div></div>';
    mountEl.querySelectorAll('.tr-tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    $('trUser').addEventListener('click', openAccount);
    const bl = $('trBlocked'); if (bl) bl.addEventListener('click', openBlocked);
    paintUnread();
  }
  function setTab(t) {
    tab = t; stopChatPoll();
    if (!$('trBody')) return;
    mountEl.querySelectorAll('.tr-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'feed') renderFeed(); else if (t === 'mine') renderMine(); else renderInbox();
  }

  // ---------- tarjeta de anuncio ----------
  const FAV_KEY = () => 'pokevault:trade_favs:' + C.user.id;
  const favs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY())) || []; } catch (_) { return []; } };
  function toggleFav(id) {
    const f = favs(), next = f.includes(id) ? f.filter((x) => x !== id) : f.concat(id);
    try { localStorage.setItem(FAV_KEY(), JSON.stringify(next)); } catch (_) {}
    return next.includes(id);
  }
  function cardHtml(l, mine, feat) {
    const T = TYPES[l.type] || TYPES.vendo;
    const img = (l.photos && l.photos[0] && photoUrl(l.photos[0])) || safeImg(l.card_image);
    const user = l.profiles && l.profiles.username ? '@' + l.profiles.username : (mine ? '@' + profile.username : '');
    const price = l.price != null ? eur(l.price) : '';
    const fav = favs().includes(l.id);
    const heart = '<button type="button" class="tr-fav' + (fav ? ' on' : '') + '" aria-pressed="' + fav + '" aria-label="Favorito">' + (fav ? '♥' : '♡') + '</button>';
    const kind = '<b class="tr-kind k-' + esc(l.type) + '">' + T.want + '</b>';
    const cond = l.condition ? '<span class="tr-chip c-' + esc(l.condition) + '">Estado ' + esc(l.condition) + '</span>' : '';
    const cta = l.user_id === C.user.id ? 'Ver anuncio' : '⇄ Proponer trato';
    const pic = img ? '<img class="tr-blur" src="' + esc(img) + '" alt="" aria-hidden="true"><img class="tr-main" src="' + esc(img) + '" alt="' + esc(l.card_name) + '" loading="lazy">' : '<span class="tr-noimg">🃏</span>';
    const art = '<div class="tr-img">' + pic + ((l.photos || []).length ? '<span class="tr-photos">📷 ' + l.photos.length + '</span>' : '') + (l.status === 'closed' ? '<span class="tr-closed">Cerrado</span>' : '') + '</div>';
    const open = '<article class="tr-card ' + 'feat ' + (feat ? 'big ' : '') + (l.status === 'closed' ? 'is-closed' : '') + '" data-id="' + esc(l.id) + '" tabindex="0">';
    {
      const card = '<b>' + esc(l.card_name) + '</b>' + (price && l.type !== 'busco' ? '<strong>' + price + '</strong>' : '');
      const other = l.type === 'busco' ? (price ? 'Hasta ' + price : 'Escucho ofertas') : l.type === 'cambio' ? (l.wants || 'Cualquier oferta') : (price || 'Ofertas');
      const side = (t, h) => '<div><small>' + t + '</small>' + h + '</div>';
      return open + '<div class="tr-fhead"><div><h3>' + esc(l.card_name) + '</h3><p class="tr-set">' + esc(l.card_set || '') + '</p></div><div class="tr-tags">' + kind + cond + '</div></div>' + art +
        '<div class="tr-info">' + (l.type === 'cambio'
          ? '<div class="tr-vs">' + side('Ofrezco', card) + '<i>⇄</i>' + side('A cambio de', '<b>' + esc(other) + '</b>') + '</div>'
          : '<div class="tr-deal-box d-' + esc(l.type) + '"><small>' + (l.type === 'busco' ? 'Pago hasta' : 'Precio de venta') + '</small><strong>' + (price || 'Escucho ofertas') + '</strong></div>') +
        (l.description ? '<p class="tr-desc">' + esc(l.description) + '</p>' : '') +
        '<div class="tr-who"><b>' + esc(user) + '</b><small>' + (mine ? '💬 ' + inbox.filter((c) => c.lst_id === l.id).length + ' · ' : '') + 'Publicado ' + ago(l.created_at) + '</small></div><div class="tr-foot"><span class="tr-btn tr-neon">' + cta + '</span>' + heart + '</div></div></article>';
    }
  }
  function bindCards(root, list) {
    root.querySelectorAll('.tr-card').forEach((el) => {
      const open = () => { const l = list.find((x) => x.id === el.dataset.id); if (l) openDetail(l); };
      el.addEventListener('click', open);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) open(); });
      const h = el.querySelector('.tr-fav');
      if (h) h.addEventListener('click', (e) => {
        e.stopPropagation();
        const on = toggleFav(el.dataset.id);
        h.classList.toggle('on', on); h.textContent = on ? '♥' : '♡'; h.setAttribute('aria-pressed', on);
        if ($('trFavN')) $('trFavN').textContent = favs().length;
      });
    });
  }
  document.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'IMG' && e.target.closest('.tr-wrap,.tr-modal')) e.target.classList.add('tr-broken'); }, true);

  // ---------- anuncios ----------
  async function renderFeed() {
    const body = $('trBody');
    const opt = (v, t, cur) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t + '</option>';
    body.innerHTML =
      '<div class="tr-search"><input type="search" id="trSearch" class="tr-bigsearch" placeholder="🔍 Buscar cartas…" value="' + esc(filters.q) + '" aria-label="Buscar anuncios"><button type="button" class="tr-btn tr-neon" id="trNew">＋ Publicar propuesta</button></div>' +
      '<div class="tr-filters"><div class="tr-chips" role="group" aria-label="Tipo de anuncio">' +
      [['all', '⚡ Todos'], ['busco', '🛒 Comprar'], ['vendo', '💶 Vender'], ['cambio', '⇄ Intercambiar'], ['fav', '⭐ Favoritos']].map((x) => '<button type="button" data-f="' + x[0] + '" class="' + (filters.type === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') +
      '</div><details class="tr-adv"' + (filters.cond || filters.max || filters.sort ? ' open' : '') + '><summary>Filtros avanzados</summary><div>' +
      '<select data-k="cond" aria-label="Estado">' + opt('', 'Cualquier estado', filters.cond || '') + ['MINT', 'NM', 'LP', 'MP', 'HP', 'DMG'].map((c) => opt(c, c, filters.cond)).join('') + '</select>' +
      '<input data-k="max" type="number" min="0" placeholder="Precio máx. €" aria-label="Precio máximo" value="' + esc(filters.max || '') + '">' +
      '</div></details></div>' +
      '<div class="tr-layout"><section><div class="tr-sec"><h3>⇄ Ofertas de intercambio</h3><select data-k="sort" aria-label="Orden">' + opt('', 'Más recientes', filters.sort || '') + opt('price', 'Más baratos', filters.sort) + '</select></div><div id="trList" class="tr-grid"></div><div class="tr-more" id="trMore"></div></section>' +
      '<aside class="tr-side"><h3>Panel de intercambios</h3><div class="tr-stats"><button type="button" data-go="mine">Activas<b id="trMineN">–</b></button><button type="button" data-go="fav">Favoritos<b id="trFavN">' + favs().length + '</b></button><button type="button" data-go="inbox">Chats<b id="trChatN">–</b></button></div>' +
      '<h4>Cartas con más anuncios</h4><div id="trTrend"></div><h4>Tus conversaciones</h4><div id="trTalks"></div></aside></div>';
    $('trNew').addEventListener('click', () => openCreate());
    paintSide();
    body.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { filters.type = b.dataset.f; renderFeed(); }));
    body.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.go === 'fav') { filters.type = 'fav'; renderFeed(); } else setTab(b.dataset.go); }));
    body.querySelectorAll('[data-k]').forEach((f) => f.addEventListener('change', () => { filters[f.dataset.k] = f.value; loadFeed(true); }));
    let t; $('trSearch').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { filters.q = e.target.value.trim(); loadFeed(true); }, 300); });
    loadFeed(true);
    const { count } = await sb().from('listings').select('id', { count: 'exact', head: true }).eq('user_id', C.user.id).eq('status', 'open');
    if ($('trMineN')) $('trMineN').textContent = count == null ? '–' : count;
  }
  async function paintSide() {
    const row = (img, a, b, attr) => '<button type="button" class="tr-row-s" ' + attr + '>' + (safeImg(img) ? '<img src="' + esc(img) + '" alt="">' : '<span>🃏</span>') + '<span><b>' + esc(a) + '</b><small>' + esc(b) + '</small></span></button>';
    const { data } = await sb().from('listings').select('card_name,card_image,card_set').eq('status', 'open').order('created_at', { ascending: false }).limit(100);
    if (!$('trTrend')) return;
    const top = {};
    (data || []).forEach((l) => { (top[l.card_name] = top[l.card_name] || { l, n: 0 }).n++; });
    $('trTrend').innerHTML = Object.values(top).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => row(x.l.card_image, x.l.card_name, x.n + (x.n === 1 ? ' anuncio' : ' anuncios'), 'data-q="' + esc(x.l.card_name) + '"')).join('') || '<small>Aún no hay anuncios.</small>';
    $('trTrend').querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { filters.q = b.dataset.q; $('trSearch').value = filters.q; loadFeed(true); }));
    try { await refreshInbox(); } catch (_) { return; }
    if (!$('trTalks')) return;
    $('trChatN').textContent = inbox.length;
    $('trTalks').innerHTML = inbox.slice(0, 3).map((c) => row(c.card_image, c.card_name, '@' + c.other_user + (c.unread ? ' · ' + c.unread + ' sin leer' : ''), 'data-c="' + esc(c.conv_id) + '"')).join('') || '<small>Sin conversaciones todavía.</small>';
    $('trTalks').querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => goChat(b.dataset.c)));
  }
  async function loadFeed(reset) {
    const list = $('trList'); if (!list) return;
    if (reset) { feedItems = []; list.innerHTML = '<div class="tr-loading">Cargando anuncios…</div>'; }
    let q = sb().from('listings').select('*, profiles(username)').eq('status', 'open').range(feedItems.length, feedItems.length + PAGE - 1);
    if (filters.type === 'fav') q = q.in('id', favs().length ? favs() : ['00000000-0000-0000-0000-000000000000']);
    else if (filters.type !== 'all') q = q.eq('type', filters.type);
    if (filters.cond) q = q.eq('condition', filters.cond);
    if (Number(filters.max) > 0) q = q.lte('price', Number(filters.max));
    q = filters.sort === 'price' ? q.order('price', { ascending: true, nullsFirst: false }) : q.order('created_at', { ascending: false });
    if (filters.q) q = q.ilike('card_name', '%' + filters.q.replace(/[%_,()]/g, ' ') + '%');
    const { data, error } = await q;
    if (!$('trList')) return;
    if (error) { $('trList').innerHTML = '<div class="tr-empty">' + esc(humanErr(error)) + '</div>'; return; }
    feedItems = feedItems.concat(data || []); feedMore = (data || []).length === PAGE;
    paintFeed();
  }
  function paintFeed() {
    const list = $('trList'); if (!list) return;
    list.innerHTML = feedItems.length ? feedItems.map((l, i) => cardHtml(l, false, i === 0)).join('') : '<div class="tr-empty"><div>🃏</div><b>Todavía no hay anuncios' + (filters.q || filters.type !== 'all' ? ' con estos filtros' : '') + '</b><p>Sé el primero: publica lo que buscas, vendes o quieres cambiar.</p></div>';
    bindCards(list, feedItems);
    const more = $('trMore');
    more.innerHTML = feedMore ? '<button type="button" class="tr-btn" id="trMoreBtn">Ver más anuncios</button>' : '';
    if (feedMore) $('trMoreBtn').addEventListener('click', async (e) => { e.target.disabled = true; await loadFeed(false); });
  }

  async function renderMine() {
    const body = $('trBody');
    body.innerHTML = '<div class="tr-loading">Cargando tus anuncios…</div>';
    const { data, error } = await sb().from('listings').select('*').eq('user_id', C.user.id).order('created_at', { ascending: false });
    if (!$('trBody')) return;
    if (error) { body.innerHTML = '<div class="tr-empty">' + esc(humanErr(error)) + '</div>'; return; }
    if (!data.length) { body.innerHTML = '<div class="tr-empty"><div>📭</div><b>No tienes anuncios</b><p>Publica una carta que busques, vendas o quieras cambiar.</p><button type="button" class="tr-btn tr-neon" id="trNewEmpty">＋ Publicar propuesta</button></div>'; $('trNewEmpty').addEventListener('click', () => openCreate()); return; }
    body.innerHTML = '<div class="tr-grid" id="trMineList">' + data.map((l) => cardHtml(l, true, false)).join('') + '</div>';
    bindCards($('trMineList'), data);
    body.insertAdjacentHTML('afterbegin', '<p><button type="button" class="tr-btn tr-neon" id="trNewMine">＋ Publicar propuesta</button></p>');
    $('trNewMine').addEventListener('click', () => openCreate());
  }

  // ---------- detalle ----------
  async function openDetail(l) {
    const T = TYPES[l.type] || TYPES.vendo, mine = l.user_id === C.user.id;
    const pics = (l.photos || []).map(photoUrl), official = safeImg(l.card_image);
    const user = l.profiles && l.profiles.username ? '@' + l.profiles.username : mine ? '@' + profile.username : '';
    const existing = inbox.find((c) => c.lst_id === l.id);
    const el = openModal(
      '<div class="tr-detail"><div class="tr-gallery"><div class="tr-gmain">' + ((pics[0] || official) ? '<img id="trGMain" src="' + esc(pics[0] || official) + '" alt="' + esc(l.card_name) + '">' : '<span class="tr-noimg">🃏</span>') + '</div>' +
      ((pics.length + (official ? 1 : 0)) > 1 ? '<div class="tr-thumbs">' + pics.map((p) => '<button type="button" data-src="' + esc(p) + '"><img src="' + esc(p) + '" alt="Foto del estado"></button>').join('') + (official ? '<button type="button" data-src="' + esc(official) + '" title="Imagen oficial"><img src="' + esc(official) + '" alt="Imagen oficial"></button>' : '') + '</div>' : '') + '</div>' +
      '<div class="tr-dinfo"><span class="tr-type ' + T.cls + '">' + T.ico + ' ' + T.label + '</span><h2>' + esc(l.card_name) + '</h2><p class="tr-set">' + esc(l.card_set || '') + '</p>' +
      '<div class="tr-meta">' + (l.condition ? '<span class="tr-chip">' + esc(CONDS[l.condition] || l.condition) + '</span>' : '') + (l.price != null ? '<b class="tr-price">' + eur(l.price) + '</b>' : '') + '</div>' +
      (l.type === 'cambio' && l.wants ? '<p class="tr-line"><b>A cambio de:</b> ' + esc(l.wants) + '</p>' : '') +
      (l.description ? '<p class="tr-line tr-pre">' + esc(l.description) + '</p>' : '') +
      '<p class="tr-by">Publicado por <b>' + esc(user) + '</b> · ' + ago(l.created_at) + (l.status === 'closed' ? ' · <b>Cerrado</b>' : '') + '</p>' +
      '<div class="tr-actions" id="trActions"></div></div></div>', 'wide');
    el.querySelectorAll('.tr-thumbs button').forEach((b) => b.addEventListener('click', () => { $('trGMain').src = b.dataset.src; }));
    const act = el.querySelector('#trActions');
    if (mine) {
      act.innerHTML = '<button type="button" class="tr-btn" id="trToggle">' + (l.status === 'open' ? '✔ Marcar como cerrado' : '↺ Reabrir') + '</button><button type="button" class="tr-btn tr-danger" id="trDel">🗑 Eliminar</button>';
      el.querySelector('#trToggle').addEventListener('click', async () => {
        const { error } = await sb().from('listings').update({ status: l.status === 'open' ? 'closed' : 'open' }).eq('id', l.id);
        if (error) return toast(humanErr(error), true);
        closeModal(); toast(l.status === 'open' ? 'Anuncio cerrado' : 'Anuncio reabierto'); refreshCounts(); setTab(tab);
      });
      el.querySelector('#trDel').addEventListener('click', async (e) => {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = '¿Seguro? Pulsa otra vez'; return; }
        const { error } = await sb().from('listings').delete().eq('id', l.id);
        if (error) return toast(humanErr(error), true);
        if ((l.photos || []).length) sb().storage.from(BUCKET).remove(l.photos).catch(() => {});
        closeModal(); toast('Anuncio eliminado'); refreshCounts(); refreshInbox().catch(() => {}); setTab(tab);
      });
    } else if (l.status === 'closed') {
      act.innerHTML = '<p class="tr-note">Este anuncio ya está cerrado.</p>';
    } else {
      act.innerHTML = (existing
        ? '<button type="button" class="tr-btn tr-primary" id="trOpenChat">💬 Abrir conversación</button>'
        : '<button type="button" class="tr-btn tr-primary" id="trAsk">💬 ' + T.ask + '</button>') + '<button type="button" class="tr-btn tr-ghost" id="trReport">⚑ Reportar</button><button type="button" class="tr-btn tr-ghost" id="trBlock">🚫 Bloquear</button>';
      if (existing) el.querySelector('#trOpenChat').addEventListener('click', () => { closeModal(); goChat(existing.conv_id); });
      else el.querySelector('#trAsk').addEventListener('click', () => openContact(l));
      el.querySelector('#trReport').addEventListener('click', () => openReport(l));
      el.querySelector('#trBlock').addEventListener('click', (e) => {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = '¿Seguro? Pulsa otra vez'; return; }
        blockUser(l.user_id, l.profiles && l.profiles.username || '', () => { closeModal(); refreshInbox().catch(() => {}); setTab(tab); });
      });
    }
  }

  function openContact(l) {
    const T = TYPES[l.type];
    const owner = l.profiles && l.profiles.username ? l.profiles.username : '';
    const def = l.type === 'busco' ? 'Hola @' + owner + ', tengo ' + l.card_name + '. ¿Seguimos por aquí?' : l.type === 'vendo' ? 'Hola @' + owner + ', me interesa tu ' + l.card_name + '. ¿Sigue disponible?' : 'Hola @' + owner + ', me interesa cambiar por tu ' + l.card_name + '. Te cuento lo que tengo:';
    const el = openModal('<h2>' + T.ask + ': ' + esc(l.card_name) + '</h2><p class="tr-note">Se abrirá un chat privado con @' + esc(owner) + '. Nadie más lo verá y no compartes tu email.</p><p class="tr-note tr-warn">⚠ PokéVault no gestiona pagos ni envíos. No pagues por adelantado a desconocidos sin protección (usa PayPal «Bienes y servicios») y pide fotos reales.</p><textarea id="trFirst" rows="4" maxlength="1000" aria-label="Mensaje">' + esc(def) + '</textarea><div class="tr-msg" id="trMsg" role="alert"></div><div class="tr-actions"><button type="button" class="tr-btn tr-primary" id="trSend">Enviar mensaje</button></div>');
    el.querySelector('#trSend').addEventListener('click', async (e) => {
      const body = el.querySelector('#trFirst').value.trim(); if (!body) return;
      e.target.disabled = true;
      try {
        let convId;
        const ins = await sb().from('conversations').insert({ listing_id: l.id, owner_id: l.user_id, responder_id: C.user.id }).select('id').single();
        if (ins.error) {
          if (ins.error.code === '23505') { const ex = await sb().from('conversations').select('id').eq('listing_id', l.id).eq('responder_id', C.user.id).single(); if (ex.error) throw ex.error; convId = ex.data.id; }
          else throw ins.error;
        } else convId = ins.data.id;
        const m = await sb().from('messages').insert({ conversation_id: convId, sender_id: C.user.id, body });
        if (m.error) throw m.error;
        closeModal(); await refreshInbox(); goChat(convId); toast('Mensaje enviado');
      } catch (err) { el.querySelector('#trMsg').textContent = humanErr(err); e.target.disabled = false; }
    });
  }
  function openReport(l) {
    const el = openModal('<h2>Reportar anuncio</h2><p class="tr-note">Cuéntanos qué pasa (spam, estafa, contenido inadecuado…).</p><textarea id="trReason" rows="3" maxlength="500" aria-label="Motivo"></textarea><div class="tr-msg" id="trMsg" role="alert"></div><div class="tr-actions"><button type="button" class="tr-btn tr-primary" id="trRep">Enviar reporte</button></div>');
    el.querySelector('#trRep').addEventListener('click', async (e) => {
      const reason = el.querySelector('#trReason').value.trim(); if (!reason) { el.querySelector('#trMsg').textContent = 'Escribe un motivo.'; return; }
      e.target.disabled = true;
      const { error } = await sb().from('reports').insert({ reporter_id: C.user.id, listing_id: l.id, reason });
      if (error) { el.querySelector('#trMsg').textContent = humanErr(error); e.target.disabled = false; return; }
      closeModal(); toast('Gracias, lo revisaremos');
    });
  }

  // ---------- crear anuncio ----------
  async function openCreate(pre) {
    if (!C.user) { openAccount(); return; }
    try { await ensureProfile(); } catch (e) { toast(humanErr(e), true); return; }
    if (!profile) { if (mountEl) mount(mountEl); else toast('Elige primero tu nombre en Intercambios', true); return; }
    let card = pre && pre.cardId ? { id: pre.cardId, name: pre.name, set: pre.set || '', image: safeImg(pre.image) } : null;
    let files = []; // {blob,url}
    const el = openModal(
      '<h2>Publicar anuncio</h2><form id="trForm" novalidate>' +
      '<div class="tr-field"><label>¿Qué quieres hacer?</label><div class="tr-radios" id="trType">' + Object.keys(TYPES).map((k, i) => '<label class="' + (i === 0 ? 'on' : '') + '"><input type="radio" name="type" value="' + k + '" ' + (i === 0 ? 'checked' : '') + '>' + TYPES[k].ico + ' ' + TYPES[k].label + '</label>').join('') + '</div></div>' +
      '<div class="tr-field"><label>Carta</label><div id="trCardPick"></div></div>' +
      '<div class="tr-row"><div class="tr-field"><label for="trCond">Estado <span id="trCondReq"></span></label><select id="trCond"><option value="">—</option>' + Object.keys(CONDS).map((k) => '<option value="' + k + '">' + CONDS[k] + '</option>').join('') + '</select></div>' +
      '<div class="tr-field"><label for="trPrice" id="trPriceLbl">Precio (€)</label><input id="trPrice" type="number" min="0" max="999999" step="0.01" inputmode="decimal" placeholder="0,00"></div></div>' +
      '<div class="tr-field" id="trWantsBox" hidden><label for="trWants">¿Qué quieres a cambio?</label><input id="trWants" maxlength="300" placeholder="p. ej. Pikachu VMAX o Mew ex"></div>' +
      '<div class="tr-field"><label for="trDesc">Descripción</label><textarea id="trDesc" rows="3" maxlength="1000" placeholder="Idioma, edición, defectos, qué buscas exactamente…"></textarea></div>' +
      '<div class="tr-field"><label>Fotos del estado <small id="trPhotoHint">(hasta 4)</small></label><div class="tr-photos-edit" id="trPhotoList"></div><input type="file" id="trFile" accept="image/*" multiple hidden></div>' +
      '<div class="tr-msg" id="trMsg" role="alert"></div><div class="tr-actions"><button type="submit" class="tr-btn tr-primary" id="trPublish">Publicar</button></div></form>', 'wide');
    const $$ = (s) => el.querySelector(s);
    const curType = () => el.querySelector('input[name=type]:checked').value;
    function syncType() {
      const t = curType();
      el.querySelectorAll('#trType label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
      $$('#trWantsBox').hidden = t !== 'cambio';
      $$('#trPriceLbl').textContent = t === 'vendo' ? 'Precio (€)' : t === 'busco' ? 'Precio que ofreces (€)' : 'Valor aprox. (€)';
      $$('#trCondReq').textContent = t === 'busco' ? '(mínimo aceptado)' : '(obligatorio)';
      $$('#trPhotoHint').textContent = t === 'busco' ? '(opcional, hasta 4)' : '(al menos 1, hasta 4)';
    }
    el.querySelectorAll('input[name=type]').forEach((r) => r.addEventListener('change', syncType)); syncType();

    function paintCard() {
      const box = $$('#trCardPick');
      if (card) {
        box.innerHTML = '<div class="tr-picked">' + (card.image ? '<img src="' + esc(card.image) + '" alt="">' : '<span class="tr-noimg">🃏</span>') + '<div><b>' + esc(card.name) + '</b><small>' + esc(card.set || card.id) + '</small></div><button type="button" class="tr-btn tr-ghost" id="trChange">Cambiar</button></div>';
        $$('#trChange').addEventListener('click', () => { card = null; paintCard(); });
      } else {
        box.innerHTML = '<input type="search" id="trCardQ" placeholder="Busca la carta por nombre (ej. Charizard, Pikachu…)" autocomplete="off"><div class="tr-results" id="trCardRes"></div>';
        let t; $$('#trCardQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => searchCards(e.target.value.trim()), 400); });
        $$('#trCardQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); searchCards(e.target.value.trim()); } });
      }
    }
    async function searchCards(q) {
      const res = $$('#trCardRes'); if (!res) return;
      if (q.length < 2) { res.innerHTML = ''; return; }
      res.innerHTML = '<div class="tr-loading">Buscando…</div>';
      try {
        const seen = new Set(), out = [];
        for (const lang of ['en', 'es']) {
          const r = await fetch('https://api.tcgdex.net/v2/' + lang + '/cards?name=' + encodeURIComponent(q)).catch(() => null);
          if (r && r.ok) (await r.json()).forEach((c) => { if (c && c.id && !seen.has(c.id)) { seen.add(c.id); out.push(c); } });
          if (out.length >= 18) break;
        }
        const list = out.filter((c) => c.image).concat(out.filter((c) => !c.image)).slice(0, 24);
        if (!$$('#trCardRes')) return;
        res.innerHTML = list.length ? list.map((c, i) => '<button type="button" class="tr-res" data-i="' + i + '">' + (c.image ? '<img loading="lazy" src="' + esc(c.image) + '/low.webp" alt="">' : '<span class="tr-noimg">🃏</span>') + '<span>' + esc(c.name) + '</span><small>' + esc(c.id) + '</small></button>').join('') : '<div class="tr-empty-s">No se encontró ninguna carta. Prueba con otro nombre.</div>';
        res.querySelectorAll('.tr-res').forEach((b) => b.addEventListener('click', async () => {
          const c = list[+b.dataset.i]; b.disabled = true;
          let setName = '';
          try { const f = full[c.id] || (full[c.id] = await (await fetch('https://api.tcgdex.net/v2/en/cards/' + encodeURIComponent(c.id))).json()); setName = (f.set && f.set.name) || ''; } catch (_) {}
          card = { id: c.id, name: c.name, set: setName, image: c.image ? safeImg(c.image + '/high.webp') : '' }; paintCard();
        }));
      } catch (_) { res.innerHTML = '<div class="tr-empty-s">No se pudo buscar ahora mismo.</div>'; }
    }
    paintCard();

    function paintPhotos() {
      $$('#trPhotoList').innerHTML = files.map((f, i) => '<div class="tr-ph"><img src="' + f.url + '" alt="Foto ' + (i + 1) + '"><button type="button" data-i="' + i + '" aria-label="Quitar foto">✕</button></div>').join('') + (files.length < 4 ? '<button type="button" class="tr-addph" id="trAddPh">＋<small>Añadir foto</small></button>' : '');
      $$('#trPhotoList').querySelectorAll('.tr-ph button').forEach((b) => b.addEventListener('click', () => { URL.revokeObjectURL(files[+b.dataset.i].url); files.splice(+b.dataset.i, 1); paintPhotos(); }));
      const add = $$('#trAddPh'); if (add) add.addEventListener('click', () => $$('#trFile').click());
    }
    $$('#trFile').addEventListener('change', async (e) => {
      const picked = Array.from(e.target.files || []).slice(0, 4 - files.length); e.target.value = '';
      for (const f of picked) {
        try { const blob = await compress(f); files.push({ blob, url: URL.createObjectURL(blob) }); } catch (_) { $$('#trMsg').textContent = 'No se pudo leer una de las imágenes.'; }
      }
      paintPhotos();
    });
    paintPhotos();

    $$('#trForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $$('#trMsg'), t = curType(), cond = $$('#trCond').value, priceRaw = $$('#trPrice').value.trim(), wants = $$('#trWants').value.trim();
      const fail = (m) => { msg.textContent = m; };
      if (!card) return fail('Elige la carta del catálogo.');
      if (t !== 'busco' && !cond) return fail('Indica el estado de la carta.');
      if (t === 'vendo' && priceRaw === '') return fail('Indica el precio.');
      if (priceRaw !== '' && (isNaN(+priceRaw) || +priceRaw < 0 || +priceRaw >= 1e6)) return fail('El precio no es válido.');
      if (t === 'cambio' && !wants) return fail('Cuéntanos qué quieres a cambio.');
      if (t !== 'busco' && files.length < 1) return fail('Sube al menos una foto del estado de la carta.');
      msg.textContent = ''; const btn = $$('#trPublish'); btn.disabled = true; btn.textContent = 'Publicando…';
      const uploaded = [];
      try {
        for (const f of files) {
          const path = C.user.id + '/' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '.jpg';
          const up = await sb().storage.from(BUCKET).upload(path, f.blob, { contentType: 'image/jpeg', upsert: false });
          if (up.error) throw up.error; uploaded.push(path);
        }
        const row = { user_id: C.user.id, type: t, card_id: card.id, card_name: card.name, card_set: card.set || null, card_image: card.image || null, condition: cond || null, price: priceRaw === '' ? null : +priceRaw, wants: t === 'cambio' ? wants : null, description: $$('#trDesc').value.trim() || null, photos: uploaded };
        const { error } = await sb().from('listings').insert(row);
        if (error) throw error;
        files.forEach((f) => URL.revokeObjectURL(f.url));
        closeModal(); toast('¡Anuncio publicado!'); refreshCounts();
        if ($('trBody')) { tab = 'mine'; setTab('mine'); } else if (mountEl) { tab = 'mine'; mount(mountEl); }
      } catch (err) {
        if (uploaded.length) sb().storage.from(BUCKET).remove(uploaded).catch(() => {});
        msg.textContent = humanErr(err); btn.disabled = false; btn.textContent = 'Publicar';
      }
    });
  }
  // Reduce la foto (máx. 1200 px, JPEG) para ahorrar espacio y datos
  function compress(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
      img.src = url;
    });
  }

  // ---------- mensajes ----------
  async function refreshInbox() {
    if (!C.user || !profile) return;
    const { data, error } = await sb().rpc('my_inbox');
    if (error) throw error;
    inbox = data || []; paintUnread();
  }
  function paintUnread() {
    const n = inbox.reduce((a, c) => a + (c.unread || 0), 0);
    const b = $('trUnread'); if (b) { b.textContent = n; b.hidden = !n; }
    const nav = $('navTrades');
    if (nav) { let s = nav.querySelector('.nav-badge'); if (!s) { s = document.createElement('span'); s.className = 'nav-badge'; nav.appendChild(s); } s.textContent = n; s.hidden = !n; }
  }
  function renderInbox() {
    const body = $('trBody');
    body.innerHTML = '<div class="tr-inbox ' + (chat ? 'in-chat' : '') + '"><div class="tr-convs" id="trConvs"></div><div class="tr-chat" id="trChat"></div></div>';
    paintConvs();
    if (chat) openChat(chat.id, true); else $('trChat').innerHTML = '<div class="tr-empty"><div>💬</div><b>Tus conversaciones</b><p>Cuando respondas a un anuncio, o alguien responda al tuyo, aparecerá aquí.</p></div>';
    stopInboxPoll(); inboxTimer = setInterval(async () => { if (!visible()) return; try { await refreshInbox(); paintConvs(); } catch (_) {} }, 10000);
  }
  function paintConvs() {
    const box = $('trConvs'); if (!box) return;
    box.innerHTML = inbox.length ? inbox.map((c) => '<button type="button" class="tr-conv ' + (chat && chat.id === c.conv_id ? 'on' : '') + '" data-id="' + esc(c.conv_id) + '">' +
      '<div class="tr-cthumb">' + (safeImg(c.card_image) ? '<img src="' + esc(safeImg(c.card_image)) + '" alt="">' : '🃏') + '</div><div class="tr-ctext"><b>@' + esc(c.other_user) + '</b><span>' + esc(c.card_name) + '</span><small>' + esc((c.last_body || '').slice(0, 60)) + '</small></div>' +
      (c.unread ? '<span class="tr-badge">' + c.unread + '</span>' : '') + '</button>').join('') : '<div class="tr-empty-s">Sin conversaciones</div>';
    box.querySelectorAll('.tr-conv').forEach((b) => b.addEventListener('click', () => openChat(b.dataset.id)));
  }
  function goChat(id) { tab = 'inbox'; chat = { id }; if ($('trBody')) { mountEl.querySelectorAll('.tr-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === 'inbox')); renderInbox(); } else if (mountEl) mount(mountEl); }

  async function openChat(id, quiet) {
    chat = { id, last: null };
    const c = inbox.find((x) => x.conv_id === id); const box = $('trChat'); if (!box) return;
    mountEl.querySelector('.tr-inbox').classList.add('in-chat');
    box.innerHTML = '<div class="tr-chat-head"><button type="button" class="tr-back" id="trBack" aria-label="Volver">←</button><div><b>@' + esc(c ? c.other_user : '') + '</b><span>' + esc(c ? (TYPES[c.lst_type] || {}).label + ' · ' + c.card_name : '') + '</span></div>' + (c ? '<button type="button" class="tr-btn tr-ghost" id="trSeeListing">Ver anuncio</button>' : '') + (c && c.other_id ? '<button type="button" class="tr-btn tr-ghost" id="trBlockChat">🚫 Bloquear</button>' : '') + '</div><div class="tr-msgs" id="trMsgs" aria-live="polite"></div><form class="tr-compose" id="trCompose"><input id="trMsgInput" maxlength="1000" placeholder="Escribe un mensaje…" autocomplete="off" aria-label="Mensaje"><button class="tr-btn tr-primary" type="submit">Enviar</button></form>';
    paintConvs();
    $('trBack').addEventListener('click', () => { chat = null; stopChatPoll(); mountEl.querySelector('.tr-inbox').classList.remove('in-chat'); paintConvs(); $('trChat').innerHTML = ''; });
    const blk = $('trBlockChat'); if (blk) blk.addEventListener('click', () => {
      if (!blk.dataset.sure) { blk.dataset.sure = '1'; blk.textContent = '¿Seguro?'; return; }
      blockUser(c.other_id, c.other_user, () => { chat = null; stopChatPoll(); refreshInbox().then(() => setTab('inbox')).catch(() => setTab('inbox')); });
    });
    const see = $('trSeeListing'); if (see) see.addEventListener('click', async () => {
      const { data } = await sb().from('listings').select('*, profiles(username)').eq('id', c.lst_id).maybeSingle();
      if (data) openDetail(data); else toast('El anuncio ya no está disponible', true);
    });
    $('trCompose').addEventListener('submit', async (e) => {
      e.preventDefault(); const inp = $('trMsgInput'), body = inp.value.trim(); if (!body) return;
      inp.value = '';
      const { error } = await sb().from('messages').insert({ conversation_id: id, sender_id: C.user.id, body });
      if (error) { inp.value = body; toast(humanErr(error), true); return; }
      await loadMsgs(true);
    });
    await loadMsgs(true);
    stopChatPoll(); chatTimer = setInterval(() => { if (!document.hidden && visible()) loadMsgs(false); }, 4000);
  }
  async function loadMsgs(force) {
    if (!chat) return; const id = chat.id;
    const { data, error } = await sb().from('messages').select('id,sender_id,body,created_at').eq('conversation_id', id).order('created_at', { ascending: true }).limit(300);
    const box = $('trMsgs'); if (error || !box || !chat || chat.id !== id) return;
    const sig = data.length + ':' + (data.length ? data[data.length - 1].id : '');
    if (!force && chat.sig === sig) return;
    chat.sig = sig;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = data.map((m) => '<div class="tr-msgrow ' + (m.sender_id === C.user.id ? 'me' : 'them') + '"><div class="tr-bubble">' + esc(m.body) + '<time>' + hhmm(m.created_at) + '</time></div></div>').join('');
    if (force || near) box.scrollTop = box.scrollHeight;
    await sb().from('conversation_reads').upsert({ conversation_id: id, user_id: C.user.id, last_read_at: new Date().toISOString() }, { onConflict: 'conversation_id,user_id' });
    refreshInbox().then(paintConvs).catch(() => {});
  }
  const visible = () => Boolean(mountEl && mountEl.offsetParent !== null);
  function stopChatPoll() { clearInterval(chatTimer); chatTimer = null; clearInterval(inboxTimer); inboxTimer = null; }
  function stopInboxPoll() { clearInterval(inboxTimer); inboxTimer = null; }

  // ---------- integración con Mercado: contadores y anuncios por carta ----------
  async function refreshCounts() {
    if (!C.user || !C.client) return;
    const { data, error } = await sb().from('listings').select('card_id').eq('status', 'open').limit(2000);
    if (error) return;
    counts = {}; (data || []).forEach((r) => { counts[r.card_id] = (counts[r.card_id] || 0) + 1; });
    decorate();
  }
  function decorate() {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const tb = $('community-count-badge'); if (tb && tb.textContent !== String(total)) tb.textContent = total;
    document.querySelectorAll('[data-trade-card]').forEach((el) => {
      const n = counts[el.dataset.tradeCard] || 0, s = el.querySelector('.n'), txt = n ? String(n) : '';
      if (s && s.textContent !== txt) s.textContent = txt;
      if (el.classList.contains('has') !== (n > 0)) el.classList.toggle('has', n > 0);
    });
  }
  async function openCard(cardId, name, extra) {
    await C.ready;
    if (!C.user) { openAccount(); return; }
    try { await ensureProfile(); } catch (e) { toast(humanErr(e), true); return; }
    if (!profile) { toast('Elige tu nombre de entrenador en Intercambios para empezar', true); if (window.showPageTrades) window.showPageTrades(); return; }
    const el = openModal('<h2>Anuncios de ' + esc(name) + '</h2><div id="trCardList" class="tr-grid small"><div class="tr-loading">Cargando…</div></div><div class="tr-actions"><button type="button" class="tr-btn tr-primary" id="trPubHere">＋ Publicar anuncio de esta carta</button></div>', 'wide');
    el.querySelector('#trPubHere').addEventListener('click', () => { closeModal(); openCreate({ cardId, name: (extra && extra.cleanName) || name, set: extra && extra.set, image: extra && extra.image }); });
    const { data, error } = await sb().from('listings').select('*, profiles(username)').eq('card_id', cardId).eq('status', 'open').order('created_at', { ascending: false }).limit(30);
    const list = el.querySelector('#trCardList'); if (!list) return;
    if (error) { list.innerHTML = '<div class="tr-empty-s">' + esc(humanErr(error)) + '</div>'; return; }
    list.innerHTML = data.length ? data.map((l) => cardHtml(l, false)).join('') : '<div class="tr-empty-s">Nadie ha publicado esta carta todavía.</div>';
    list.querySelectorAll('.tr-card').forEach((c) => c.addEventListener('click', () => { const l = data.find((x) => x.id === c.dataset.id); if (l) openDetail(l); }));
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-trade-card]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    openCard(b.dataset.tradeCard, b.dataset.tradeName || 'esta carta', { image: b.dataset.tradeImg, set: b.dataset.tradeSet });
  }, true);
  let deco;
  if (window.MutationObserver && $('marketPage')) new MutationObserver(() => { clearTimeout(deco); deco = setTimeout(decorate, 250); }).observe($('marketPage'), { childList: true, subtree: true });

  window.PokeTrades = { mount, openCard, openCreate, decorate, refreshCounts, get counts() { return counts; } };

  // Si se entra directamente por #intercambios, app.js se ejecutó antes que este archivo: montamos aquí
  if (/^#intercambios/.test(location.hash) && $('tradesPage') && !$('tradesPage').hidden && !$('tradesPage').innerHTML) mount($('tradesPage'));

  // Segundo plano: contador de mensajes sin leer en el menú
  (async function boot() {
    if (!C.configured) return;
    try { await C.ready; if (!C.user) return; await ensureProfile(); if (!profile) return; await refreshInbox(); refreshCounts(); } catch (_) { return; }
    bgTimer = setInterval(() => { if (!document.hidden) refreshInbox().catch(() => {}); }, 30000);
  })();
})();
