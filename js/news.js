// PokéVault — Noticias. Lee data/noticias.json (lo genera actualizar_noticias.py cada día)
// y las separa en Hoy / Esta semana / Destacadas del mes según la fecha de cada una.
(function () {
  'use strict';
  var esc = window.escapeHtml || function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var DAY = 86400000, data = null, loading = null, filter = 'all';
  var TAGS = { lanzamiento: '🆕 Lanzamiento', mercado: '💶 Mercado', torneos: '🏆 Torneos', general: '📰 General' };

  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = fetch('data/noticias.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .catch(function () { return { items: [] }; })
      .then(function (d) {
        d = d && Array.isArray(d.items) ? d : { items: [] };
        d.items = d.items.filter(function (n) { return n && n.titulo && /^https?:\/\//i.test(n.enlace || '') && !isNaN(Date.parse(n.fecha)); })
          .sort(function (a, b) { return Date.parse(b.fecha) - Date.parse(a.fecha); });
        return (data = d);
      });
    return loading;
  }
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
  function buckets(items) {
    var now = Date.now(), t0 = startOfDay(now), out = { hoy: [], semana: [], destacadas: [] };
    items.forEach(function (n) {
      var t = Date.parse(n.fecha); if (t > now + DAY) return;
      if (t >= t0) out.hoy.push(n);
      else if (t >= t0 - 6 * DAY) out.semana.push(n);
      if (n.destacada && t >= now - 30 * DAY) out.destacadas.push(n);
    });
    out.destacadas.sort(function (a, b) { return (b.puntuacion || 0) - (a.puntuacion || 0); });
    out.destacadas = out.destacadas.slice(0, 9);
    return out;
  }
  function ago(iso) {
    var s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 3600) return 'hace ' + Math.max(1, Math.round(s / 60)) + ' min';
    if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
    var d = Math.round(s / 86400); return d === 1 ? 'ayer' : 'hace ' + d + ' d';
  }
  var ICON = { lanzamiento: '🆕', mercado: '💶', torneos: '🏆', general: '📰' };
  function safeImg(u) { return /^https:\/\//i.test(u || '') ? u : ''; }
  function card(n, top, big) {
    var tag = TAGS[n.categoria] ? n.categoria : 'general';
    var img = safeImg(n.imagen);
    var logo = n.dominio ? 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(n.dominio) : '';
    var banner = '<div class="nw-banner b-' + tag + (img ? ' has-img' : '') + '">' +
      (img ? '<img class="nw-photo" src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="var b=this.parentNode;b.classList.remove(\'has-img\');this.remove()">' : '') +
      '<span class="nw-bigico">' + ICON[tag] + '</span>' +
      '<span class="nw-tag t-' + tag + '">' + TAGS[tag] + '</span><span class="nw-time">' + ago(n.fecha) + '</span></div>';
    return '<a class="nw-card' + (top ? ' top' : '') + (big ? ' big' : '') + '" href="' + esc(n.enlace) + '" target="_blank" rel="noopener noreferrer">' + banner +
      '<div class="nw-body"><h4>' + esc(n.titulo) + '</h4>' +
      '<div class="nw-src"><span class="nw-from">' + (logo ? '<img src="' + esc(logo) + '" alt="" width="18" height="18" loading="lazy" onerror="this.remove()">' : '') + esc(n.fuente || '') + '</span><span class="nw-read">Leer ↗</span></div></div></a>';
  }
  function section(cls, title, sub, list) {
    if (!list.length) return '';
    return '<section class="nw-sec ' + cls + '"><h3>' + title + ' <small>' + sub + '</small></h3><div class="nw-grid">' +
      list.map(function (n, i) { return card(n, cls === 'star', i === 0 && list.length > 2); }).join('') + '</div></section>';
  }
  function render(el) {
    var items = data.items, b = buckets(items);
    var keep = function (n) { return filter === 'all' || n.categoria === filter; };
    var f = { hoy: b.hoy.filter(keep), semana: b.semana.filter(keep), destacadas: b.destacadas.filter(keep) };
    var upd = data.updated ? new Date(data.updated).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }) : null;
    var chips = [['all', 'Todas']].concat(Object.keys(TAGS).map(function (k) { return [k, TAGS[k]]; }))
      .map(function (c) { return '<button type="button" class="nw-chip' + (filter === c[0] ? ' on' : '') + '" data-f="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    var body;
    if (!items.length) {
      body = '<div class="nw-empty"><b>Todavía no hay noticias cargadas.</b><br>Las noticias las recoge el script <code>actualizar_noticias.py</code> (una o varias veces al día con GitHub Actions) y las guarda en <code>data/noticias.json</code>. Cuando se ejecute por primera vez, aparecerán aquí separadas en <b>Hoy</b>, <b>Esta semana</b> y <b>Destacadas del mes</b>. Mira <code>LEEME_NOTICIAS.md</code> para activarlo.</div>';
    } else {
      body = section('', '🔥 Hoy', f.hoy.length + (f.hoy.length === 1 ? ' noticia' : ' noticias'), f.hoy) +
        section('', '🗓 Esta semana', 'últimos 7 días', f.semana) +
        section('star', '⭐ Destacadas del mes', 'lo más importante', f.destacadas);
      if (!body) body = '<div class="nw-empty">No hay noticias en esta categoría ahora mismo.</div>';
    }
    el.innerHTML = '<div class="nw-wrap"><header class="nw-head"><h2>NOTICIAS <b>POKÉMON TCG</b></h2><p>Lanzamientos, mercado y torneos del mundo Pokémon, recogidos cada día.</p>' +
      '<div class="nw-meta">' + (upd ? '<span>🕒 Actualizado: ' + esc(upd) + '</span>' : '') + '<span>Las noticias pertenecen a sus medios; PokéVault solo enlaza.</span></div></header>' +
      '<div class="nw-chips">' + chips + '</div>' + body + '</div>';
    el.querySelectorAll('.nw-chip').forEach(function (c) { c.addEventListener('click', function () { filter = c.dataset.f; render(el); }); });
  }
  function mount(el) {
    if (!el) return;
    el.innerHTML = '<div class="nw-wrap"><div class="nw-empty">Cargando noticias…</div></div>';
    load().then(function () { render(el); });
  }
  // Portada: fecha del lema y resumen del acceso a Noticias
  function home() {
    var d = document.getElementById('hvDate');
    if (d) { var t = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); d.textContent = t; }
    load().then(function (dt) {
      var s = document.getElementById('homeNewsSummary'); if (!s || !dt.items.length) return;
      var n = buckets(dt.items).hoy.length;
      s.textContent = n ? n + (n === 1 ? ' noticia hoy' : ' noticias hoy') : 'Lo último del mundo Pokémon TCG';
    });
  }
  window.PokeNews = { mount: mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', home); else home();
})();
