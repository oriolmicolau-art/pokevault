// PokéVault — cadena de respaldo para imágenes de cartas de TCGdex.
// Si una imagen falla, prueba otro formato (webp/png), otro tamaño y el idioma inglés
// antes de que actúe el respaldo visual de cada pantalla (carta «sin escaneo»).
(function () {
  'use strict';
  var RE = /^(https:\/\/assets\.tcgdex\.net\/)([a-z]{2})\/(.+)\/(high|low)\.(webp|png|jpg)$/i;
  function candidates(src) {
    var m = RE.exec(src); if (!m) return [];
    var langs = [m[2]]; if (m[2] !== 'en') langs.push('en');
    var out = [];
    langs.forEach(function (l) {
      [m[4], m[4] === 'high' ? 'low' : 'high'].forEach(function (q) {
        ['webp', 'png'].forEach(function (x) { out.push(m[1] + l + '/' + m[3] + '/' + q + '.' + x); });
      });
    });
    return out.filter(function (u, i) { return out.indexOf(u) === i && u !== src; });
  }
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    var list = img._pvList;
    if (!list) { img._pvOrig = img.currentSrc || img.src; list = img._pvList = candidates(img._pvOrig); img._pvI = 0; }
    if (img._pvI < list.length) {
      e.stopImmediatePropagation();           // aún quedan alternativas: no actives el respaldo todavía
      img.src = list[img._pvI++];
    }                                          // sin alternativas: sigue el respaldo normal de cada pantalla
  }, true);
})();
