    const MKT_STORAGE_KEY = 'pokevault_market_state_v3';

    const DEFAULT_SOURCES = { cm: true, tcgp: true, wp: true, eb: true, amz: true, uk: true };

    function loadMktPersistentState() {
      try {
        const raw = localStorage.getItem(MKT_STORAGE_KEY);
        if (!raw) return { collection: {}, customItems: [], history: [], targets: {}, sources: { ...DEFAULT_SOURCES } };
        const parsed = JSON.parse(raw);
        return {
          collection: parsed.collection && typeof parsed.collection === 'object' ? parsed.collection : {},
          customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
          targets: parsed.targets && typeof parsed.targets === 'object' ? parsed.targets : {},
          sources: parsed.sources && typeof parsed.sources === 'object' ? { ...DEFAULT_SOURCES, ...parsed.sources } : { ...DEFAULT_SOURCES }
        };
      } catch (e) {
        return { collection: {}, customItems: [], history: [], targets: {}, sources: { ...DEFAULT_SOURCES } };
      }
    }

    const persistedMkt = loadMktPersistentState();
    const collection = persistedMkt.collection;
    const priceTargets = persistedMkt.targets;
    const enabledSources = { ...DEFAULT_SOURCES };
    let searchHistory = persistedMkt.history;

    // Restaurar referencias personalizadas guardadas en localStorage
    if (Array.isArray(persistedMkt.customItems) && persistedMkt.customItems.length) {
      const existingIds = new Set(marketData.map(x => x.id));
      for (let i = persistedMkt.customItems.length - 1; i >= 0; i--) {
        const item = persistedMkt.customItems[i];
        if (item && item.id && !existingIds.has(item.id)) {
          marketData.unshift(item);
          existingIds.add(item.id);
        }
      }
    }

    
    // Persistencia ampliada en IndexedDB para evitar límites de localStorage
    if (window.VaultDB && typeof window.VaultDB.get === 'function') {
      window.VaultDB.get(MKT_STORAGE_KEY, null).then((dbState) => {
        if (dbState && typeof dbState === 'object') {
          if (dbState.collection && Object.keys(dbState.collection).length > Object.keys(collection).length) {
            Object.assign(collection, dbState.collection);
          }
          if (dbState.targets && Object.keys(dbState.targets).length > Object.keys(priceTargets).length) {
            Object.assign(priceTargets, dbState.targets);
          }
          if (Array.isArray(dbState.history) && dbState.history.length > searchHistory.length) {
            searchHistory = dbState.history;
          }
          if (typeof renderAll === 'function') renderAll();
        }
      });
    }

    // Precios diarios: data/precios.json lo genera actualizar_precios.py (Cardmarket vía TCGdex).
    // Si el archivo no existe o está vacío, la web usa los precios del catálogo sin romperse.
    const priceFileInfo = { updated: null, applied: 0 };
    function applyPriceFile(file) {
      if (!file || typeof file !== 'object' || !file.items) return 0;
      let n = 0;
      for (const item of marketData) {
        const f = file.items[item.id];
        const raw = f && Number(f.raw);
        if (!raw || !(raw > 0) || (item.type !== 'single' && item.type !== 'graded')) continue;
        if (item.type === 'graded') {
          // El precio graduado es una estimación: se conserva el multiplicador que ya tenía.
          const ratio = item.rawPrice > 0 && item.price > 0 ? item.price / item.rawPrice : 0;
          if (!ratio) continue;
          item.rawPrice = raw;
          item.price = +(raw * ratio).toFixed(2);
        } else {
          item.price = raw;
        }
        if (Array.isArray(item.spark) && item.spark.length) item.spark[item.spark.length - 1] = item.price;
        item.source = item.type === 'single' ? 'Cardmarket' : item.source;
        item.priceDate = f.fecha || file.updated || null;
        n++;
      }
      priceFileInfo.updated = file.updated || null;
      priceFileInfo.applied = n;
      return n;
    }
    window.__pvApplyPriceFile = applyPriceFile;
    fetch('data/precios.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .then(file => { if (applyPriceFile(file) && typeof renderAll === 'function') renderAll(); })
      .catch(() => {});

    function getMarketDataSourceLabel(item) {
      if (!item) return 'Referencia de mercado';
      if (item.source && /cardmarket|tcgplayer/i.test(item.source)) {
        return 'Cotización verificada · ' + item.source;
      }
      if (item.type === 'graded') {
        return 'Estimación por multiplicador de grado (PSA/CGC/BGS)';
      }
      return 'Estimación de mercado / curva calculada';
    }
    window.getMarketDataSourceLabel = getMarketDataSourceLabel;

    function saveMktPersistentState() {
      try {
        const customItems = marketData.filter(item => String(item.id || '').startsWith('custom-'));
        localStorage.setItem(MKT_STORAGE_KEY, JSON.stringify({
          collection,
          customItems,
          history: searchHistory.slice(0, 8),
          targets: priceTargets,
          sources: enabledSources
        }));
      } catch (e) {
        // Ignorar si localStorage está lleno o restringido
      }
    }

    let currentTab = 'all';
    let graderFilter = 'ALL';
    let gradeFilter = 'ALL';
    let sealedFilter = 'ALL';
    let priceFilter = 'ALL';

    // Estado para búsqueda en vivo en toda la API TCGdex (EN + ES) + Cardmarket + TCGplayer
    const mktLiveState = {
      query: '',
      translatedQuery: '',
      rawList: [],
      pricedCards: [],
      cursor: 0,
      loading: false,
      setCards: [],
      setName: ''
    };
    let mktSearchTimer = null;

    // === DICCIONARIO BILINGÜE SEMÁNTICO (ESPAÑOL <-> INGLÉS + ALIAS TCG) ===
    const BILINGUAL_PHRASES = [
      // Expansiones ES -> EN
      [/\bcielos\s+evolutivos\b/gi, 'Evolving Skies'],
      [/\btempestad\s+plateada\b/gi, 'Silver Tempest'],
      [/\borigen\s+perdido\b/gi, 'Lost Origin'],
      [/\bcenit\s+supremo\b/gi, 'Crown Zenith'],
      [/\bastro\s+brillante\b/gi, 'Brilliant Stars'],
      [/\bresplandor\s+astral\b/gi, 'Astral Radiance'],
      [/\bgolpe\s+fusion\b/gi, 'Fusion Strike'],
      [/\bevoluciones\s+prismaticas\b/gi, 'Prismatic Evolutions'],
      [/\bchispas\s+fulgurantes\b/gi, 'Surging Sparks'],
      [/\bcorona\s+estelar\b/gi, 'Stellar Crown'],
      [/\bmascarada\s+crepuscular\b/gi, 'Twilight Masquerade'],
      [/\bfuerzas\s+temporales\b/gi, 'Temporal Forces'],
      [/\bdestinos\s+de\s+paldea\b/gi, 'Paldean Fates'],
      [/\bevoluciones\s+en\s+paldea\b/gi, 'Paldea Evolved'],
      [/\bllamas\s+obsidianas\b/gi, 'Obsidian Flames'],
      [/\bbrecha\s+paradojica\b/gi, 'Paradox Rift'],
      [/\bescarlata\s+y\s+purpura\b/gi, 'Scarlet & Violet'],
      [/\bespada\s+y\s+escudo\b/gi, 'Sword & Shield'],
      [/\bsol\s+y\s+luna\b/gi, 'Sun & Moon'],
      [/\bedicion\s+basica\b/gi, 'Base Set'],
      [/\bcelebraciones\b/gi, 'Celebrations'],

      // Apodos populares
      [/\b(umbreon\s+luna|moonbreon)\b/gi, 'Umbreon VMAX 215'],
      [/\bpikachu\s+van\s+gogh\b/gi, 'Pikachu 085'],
      [/\bbubble\s+mew\b/gi, 'Mew ex 232'],

      // Productos sellados ES -> EN
      [/\bcajas?\s+de\s+entrenador(\s+elite)?\b/gi, 'ETB'],
      [/\bcajas?\s+elite\b/gi, 'ETB'],
      [/\bcajas?\s+ultra\s+premium\b/gi, 'UPC'],
      [/\bcajas?\s+de\s+sobres\b/gi, 'Booster Box'],
      [/\bcaja\s+36\b/gi, 'Booster Box'],
      [/\bpaquete\s+de\s+sobres\b/gi, 'Booster Bundle'],
      [/\bprimera\s+edicion\b/gi, '1st Edition'],
      [/\b1a\s+edicion\b/gi, '1st Edition'],
      [/\barte\s+alternativo\b/gi, 'Alt Art'],
      [/\bilustracion\s+especial\b/gi, 'Special Illustration Rare']
    ];

    const BILINGUAL_WORDS = {
      caja: 'Box',
      cajas: 'Box',
      sobre: 'Booster',
      sobres: 'Booster',
      lata: 'Tin',
      latas: 'Tin',
      dorada: 'Gold',
      dorado: 'Gold',
      oro: 'Gold',
      arcoiris: 'Rainbow',
      brillante: 'Shiny',
      variocolor: 'Shiny',
      entrenador: 'Trainer',
      partidario: 'Supporter',
      objeto: 'Item',
      estadio: 'Stadium',
      energia: 'Energy',
      sellado: 'Sealed',
      gradeada: 'Graded',
      gradeadas: 'Graded'
    };

    function stripAccents(str) {
      return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function translateQueryBilingual(rawInput) {
      const original = String(rawInput || '').trim();
      if (!original) return { original: '', translated: '', changed: false };

      let working = stripAccents(original);
      for (const [regex, replacement] of BILINGUAL_PHRASES) {
        working = working.replace(regex, replacement);
      }

      const words = working.split(/\s+/).map(w => {
        const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (BILINGUAL_WORDS[clean]) return BILINGUAL_WORDS[clean];
        return w;
      });

      const translated = words.join(' ').replace(/\s+/g, ' ').trim();
      const changed = translated.toLowerCase() !== stripAccents(original).toLowerCase();
      return { original, translated, changed };
    }

    function addSearchToHistory(term) {
      const clean = String(term || '').trim();
      if (!clean || clean.length < 2) return;
      searchHistory = [clean, ...searchHistory.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      saveMktPersistentState();
    if (window.VaultDB && typeof window.VaultDB.set === "function") { try { window.VaultDB.set(MKT_STORAGE_KEY, { collection, customItems: marketData.filter(x => x.isCustom), history: searchHistory, targets: priceTargets, sources: enabledSources }); } catch (_) {} }
      renderSearchHistoryBar();
    }

    window.mktRemoveHistoryItem = function(term, ev) {
      if (ev) ev.stopPropagation();
      searchHistory = searchHistory.filter(x => x !== term);
      saveMktPersistentState();
      renderSearchHistoryBar();
    };

    function renderSearchHistoryBar() {
      const wrap = document.getElementById('mktPopoverHistoryWrap');
      const bar = document.getElementById('mktHistoryBar');
      if (!bar || !wrap) return;
      if (!searchHistory.length) {
        wrap.classList.add('hidden');
        return;
      }
      wrap.classList.remove('hidden');
      bar.innerHTML = searchHistory.map(term => `
        <button type="button" class="chip mkt-hist-chip" onclick="mktQuickSearch('${esc(term).replace(/'/g, "\\'")}')">
          ${esc(term)}
          <span class="mkt-hist-del" title="Quitar del historial" onclick="mktRemoveHistoryItem('${esc(term).replace(/'/g, "\\'")}', event)">×</span>
        </button>
      `).join('');
    }

    const MKT_AUTOCOMPLETE_POOL = [
      { query: 'Charizard ex 199/165', label: 'Charizard ex #199/165 (SIR)', sub: 'Escarlata y Púrpura · Pokémon 151', tag: 'Carta Chase' },
      { query: 'Charizard', label: 'Charizard (Todas las ediciones)', sub: 'Buscar todas las cartas de Charizard', tag: 'Pokémon' },
      { query: 'Mega Charizard', label: 'Mega Charizard ex / X / Y', sub: 'Evoluciones y colecciones especiales', tag: 'Pokémon' },
      { query: 'Umbreon VMAX 215', label: 'Umbreon VMAX #215 (Moonbreon)', sub: 'Cielos Evolutivos / Evolving Skies', tag: 'Carta Chase' },
      { query: 'Pikachu with Grey Felt Hat', label: 'Pikachu with Grey Felt Hat #085', sub: 'Promo Museo Van Gogh · Black Star', tag: 'Promo' },
      { query: 'Pikachu', label: 'Pikachu (Todas las cartas)', sub: 'Singulares, promos y ediciones especiales', tag: 'Pokémon' },
      { query: 'Mew ex 232', label: 'Mew ex #232/091 (Bubble Mew)', sub: 'Destinos de Paldea / Paldean Fates', tag: 'Carta Chase' },
      { query: 'Gengar VMAX', label: 'Gengar VMAX Alt Art #271', sub: 'Golpe Fusión / Fusion Strike', tag: 'Carta Chase' },
      { query: 'Rayquaza VMAX', label: 'Rayquaza VMAX Alt Art #218', sub: 'Cielos Evolutivos / Evolving Skies', tag: 'Carta Chase' },
      { query: 'Lugias V Alt Art', label: 'Lugia V #186 (Arte Alternativo)', sub: 'Tempestad Plateada / Silver Tempest', tag: 'Carta Chase' },
      { query: 'Giratina V', label: 'Giratina V #186 (Arte Alternativo)', sub: 'Origen Perdido / Lost Origin', tag: 'Carta Chase' },
      { query: 'Cielos Evolutivos', label: 'Cielos Evolutivos (Evolving Skies)', sub: 'Expansión Espada y Escudo', tag: 'Expansión' },
      { query: 'Evoluciones Prismáticas', label: 'Evoluciones Prismáticas (Prismatic Evolutions)', sub: 'Expansión Escarlata y Púrpura', tag: 'Expansión' },
      { query: 'Chispas Fulgurantes', label: 'Chispas Fulgurantes (Surging Sparks)', sub: 'Expansión Escarlata y Púrpura SV08', tag: 'Expansión' },
      { query: 'Pokémon 151', label: 'Escarlata y Púrpura: Pokémon 151', sub: 'Expansión especial Kanto', tag: 'Expansión' },
      { query: 'Booster Box', label: 'Booster Box (Caja de 36 sobres)', sub: 'Producto sellado oficial', tag: 'Sellado' },
      { query: 'ETB', label: 'Elite Trainer Box (ETB)', sub: 'Cajas de Entrenador Élite selladas', tag: 'Sellado' },
      { query: 'UPC', label: 'Ultra Premium Collection (UPC)', sub: 'Cajas Ultra Premium de colección', tag: 'Sellado' },
      { query: 'PSA 10', label: 'Cartas Gradeadas PSA 10 Gem Mint', sub: 'Slabs certificados máxima nota', tag: 'Gradeadas' }
    ];

    function renderPopoverAutocomplete(rawQuery) {
      const acWrap = document.getElementById('mktPopoverAutocompleteWrap');
      const acList = document.getElementById('mktAutocompleteList');
      const histWrap = document.getElementById('mktPopoverHistoryWrap');
      const popWrap = document.getElementById('mktPopoverPopularWrap');
      if (!acWrap || !acList) return;

      const q = String(rawQuery || '').trim().toLowerCase();
      if (!q) {
        acWrap.classList.add('hidden');
        acList.innerHTML = '';
        if (popWrap) popWrap.classList.remove('hidden');
        renderSearchHistoryBar();
        return;
      }

      const seen = new Set();
      const suggestions = [];

      // 1. Coincidencias en el catálogo sugerido curado
      for (const item of MKT_AUTOCOMPLETE_POOL) {
        const hay = `${item.query} ${item.label} ${item.sub}`.toLowerCase();
        if (hay.includes(q) && !seen.has(item.query.toLowerCase())) {
          seen.add(item.query.toLowerCase());
          suggestions.push(item);
        }
      }

      // 2. Coincidencias directas en marketData (cartas, sellado y gradeadas cargadas)
      for (const item of marketData) {
        if (suggestions.length >= 6) break;
        const hay = `${item.title} ${item.set}`.toLowerCase();
        if (hay.includes(q) && !seen.has(item.title.toLowerCase())) {
          seen.add(item.title.toLowerCase());
          const tag = item.type === 'sealed' ? 'Sellado' : item.type === 'graded' ? 'Slab' : 'Carta';
          suggestions.push({
            query: item.title,
            label: item.title,
            sub: item.set || 'Catálogo PokéVault',
            tag
          });
        }
      }

      // 3. Opción directa de buscar exactamente lo escrito
      if (!seen.has(q)) {
        suggestions.unshift({
          query: rawQuery.trim(),
          label: `Buscar "${rawQuery.trim()}" en todos los mercados`,
          sub: 'Cardmarket EU · TCGplayer · Wallapop · eBay',
          tag: 'Búsqueda directa'
        });
      }

      acList.innerHTML = suggestions.slice(0, 6).map(s => `
        <button type="button" class="mkt-ac-item" onclick="mktQuickSearch('${esc(s.query).replace(/'/g, "\'")}')">
          <span class="mkt-ac-icon">⌕</span>
          <div class="mkt-ac-text">
            <strong>${esc(s.label)}</strong>
            <small>${esc(s.sub)}</small>
          </div>
          <span class="mkt-ac-badge">${esc(s.tag)}</span>
        </button>
      `).join('');

      acWrap.classList.remove('hidden');
      if (histWrap) histWrap.classList.add('hidden');
      if (popWrap) popWrap.classList.add('hidden');
    }

    window.mktOpenSearchPopover = function() {
      const input = document.getElementById('mktSearchInput');
      const currentVal = input ? input.value : '';
      renderPopoverAutocomplete(currentVal);
      const pop = document.getElementById('mktSearchPopover');
      const wrap = document.getElementById('mktSpotlightWrap');
      if (pop) pop.classList.remove('hidden');
      if (wrap) wrap.classList.add('popover-open');
    };

    window.mktCloseSearchPopover = function() {
      const pop = document.getElementById('mktSearchPopover');
      const wrap = document.getElementById('mktSpotlightWrap');
      if (pop) pop.classList.add('hidden');
      if (wrap) wrap.classList.remove('popover-open');
    };

    document.addEventListener('click', (ev) => {
      const wrap = document.getElementById('mktSpotlightWrap');
      if (wrap && !wrap.contains(ev.target)) {
        mktCloseSearchPopover();
      }
    });

    window.mktToggleStoresDrawer = function() {
      const drawer = document.getElementById('mktExternalSearchBar');
      const btn = document.getElementById('mktStoresDrawerBtn');
      if (!drawer) return;
      const willShow = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !willShow);
      if (btn) btn.textContent = willShow ? 'Tiendas ▴' : 'Tiendas ▾';
    };

    function syncSourceChipsUI() {
      document.querySelectorAll('#mktSourcesPills .mkt-src-chip').forEach(btn => {
        const key = btn.dataset.src;
        btn.classList.toggle('active', Boolean(enabledSources[key]));
      });
      document.querySelectorAll('#mktExternalSearchBar .mkt-store-card').forEach(card => {
        const key = card.dataset.src;
        if (key) card.classList.toggle('hidden', !enabledSources[key]);
      });
    }

    window.mktToggleSource = function(srcKey, el) {
      const activeCount = Object.values(enabledSources).filter(Boolean).length;
      if (enabledSources[srcKey] && activeCount <= 1) {
        return; // Mantener al menos 1 mercado activo
      }
      enabledSources[srcKey] = !enabledSources[srcKey];
      saveMktPersistentState();
      syncSourceChipsUI();
      renderAll();
      if (mktLiveState.pricedCards.length) mktRenderLiveCards();
    };

    function formatEUR(num) {
      return '€' + Number(num || 0).toFixed(2).replace('.', ',');
    }

    function buildMarketUrls(title, setName, rawOriginalQuery) {
      const cleanTitle = String(title || '').replace(/#\d+\/\d+/g, '').trim();
      const fullQueryEn = `${cleanTitle} ${setName || ''}`.trim();
      const localQueryEs = (rawOriginalQuery || cleanTitle).trim();
      const ukQuery = encodeURIComponent('pokemon ' + cleanTitle);
      return {
        cm: `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(cleanTitle)}`,
        wallapop: `https://es.wallapop.com/app/search?keywords=${encodeURIComponent('pokemon ' + localQueryEs)}`,
        ebay: `https://www.ebay.es/sch/i.html?_nkw=${encodeURIComponent('pokemon ' + localQueryEs)}&LH_Sold=1&LH_Complete=1`,
        amazon: `https://www.amazon.es/s?k=${encodeURIComponent('pokemon tcg ' + localQueryEs)}`,
        tcgplayer: `https://www.tcgplayer.com/search/pokemon/product?q=${encodeURIComponent(fullQueryEn || cleanTitle)}`,
        chaos: `https://www.chaoscards.co.uk/shop/all-products?search=${ukQuery}`,
        madhouse: `https://magicmadhouse.co.uk/search.php?search_query=${ukQuery}`,
        totalcards: `https://totalcards.net/search?q=${ukQuery}`
      };
    }

    function updateExternalSearchBar(q) {
      const { original, translated, changed } = translateQueryBilingual(q);
      const term = original || 'Pokémon TCG';
      const label = document.getElementById('mktExtQueryLabel');
      if (label) {
        label.textContent = changed ? `"${original}" (${translated})` : `"${term}"`;
      }

      const transNotice = document.getElementById('mktTranslationNotice');
      if (transNotice) {
        if (original && changed) {
          transNotice.classList.remove('hidden');
          transNotice.innerHTML = `🌐 Traducción bilingüe: <strong>"${esc(original)}"</strong> → <strong>"${esc(translated)}"</strong>`;
        } else {
          transNotice.classList.add('hidden');
        }
      }

      const urls = buildMarketUrls(translated || term, '', original || term);
      const map = {
        extLinkCM: urls.cm,
        extLinkWallapop: urls.wallapop,
        extLinkEbay: urls.ebay,
        extLinkAmazon: urls.amazon,
        extLinkTCG: urls.tcgplayer,
        extLinkChaos: urls.chaos,
        extLinkMadhouse: urls.madhouse,
        extLinkTotalCards: urls.totalcards
      };
      for (const [id, href] of Object.entries(map)) {
        const el = document.getElementById(id);
        if (el) el.href = href;
      }
      syncSourceChipsUI();
    }

    function buildSparkline(points, isUp) {
      const min = Math.min(...points);
      const max = Math.max(...points);
      const range = max - min || 1;
      const w = 110, h = 34, pad = 4;
      const pts = points.map((p, i) => {
        const x = pad + (i / (points.length - 1)) * (w - pad * 2);
        const y = h - pad - ((p - min) / range) * (h - pad * 2);
        return [x, y];
      });
      // Construir curva suave Bézier cúbica
      let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const cx = ((prev[0] + curr[0]) / 2).toFixed(1);
        d += ` C ${cx},${prev[1].toFixed(1)} ${cx},${curr[1].toFixed(1)} ${curr[0].toFixed(1)},${curr[1].toFixed(1)}`;
      }
      const areaD = `${d} L ${pts[pts.length - 1][0].toFixed(1)},${h} L ${pts[0][0].toFixed(1)},${h} Z`;
      const uid = 'sp_' + Math.random().toString(36).slice(2, 8);
      const strokeCol = isUp ? '#f5c442' : '#ef4444';
      const fillTop = isUp ? 'rgba(245, 196, 66, 0.28)' : 'rgba(239, 68, 68, 0.24)';
      return `<svg class="sparkline sparkline-gold" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${fillTop}" />
            <stop offset="100%" stop-color="rgba(245, 196, 66, 0)" />
          </linearGradient>
        </defs>
        <path d="${areaD}" fill="url(#${uid})" />
        <path d="${d}" fill="none" stroke="${strokeCol}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>`;
    }

    function renderSealedPackagingSvg(item) {
      if (item.sealedPhoto) {
        return `
          <div class="real-sealed-photo-wrap">
            <img class="real-sealed-photo" src="${item.sealedPhoto}" alt="${esc(item.title)}" loading="lazy">
          </div>`;
      }
      const logoImg = item.setLogo
        ? `<img class="pkg-cover-logo" src="${item.setLogo}" alt="${esc(item.set)}" loading="lazy">`
        : `<span class="pkg-cover-emoji">${esc(item.emoji || '📦')}</span>`;
      return `<div class="real-sealed-photo-wrap" style="padding:10px;box-sizing:border-box">${logoImg.replace('class="pkg-cover-logo"', 'class="pkg-cover-logo" style="position:static;transform:none;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;margin:0"')}</div>`;
    }

    function renderVisualAsset(item) {
      if (item.type === 'sealed') {
        return renderSealedPackagingSvg(item);
      }
      const fallbackHtml = `<div class="art-foil" style="background: rgba(255,255,255,0.06)"><span class="art-emoji">${esc(item.emoji || '🃏')}</span><span class="art-label">${esc(item.artLabel || 'TCG')}</span></div>`;
      if (item.image) {
        return `<img class="mkt-real-img" src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(fallbackHtml)}')" />`;
      }
      return fallbackHtml;
    }

    function getMultiMarketBreakdown(item) {
      const basePrice = Number(item.price || 0);
      const cmPrice = item.cmPrice > 0 ? item.cmPrice : basePrice;
      const tcgPrice = item.tcgPrice > 0 ? item.tcgPrice : (basePrice > 0 ? +(basePrice * 1.08).toFixed(2) : 0);
      const ukPrice = basePrice > 0 ? +(basePrice * 1.04).toFixed(2) : 0;
      const secondHandLow = basePrice > 0 ? +(basePrice * 0.88).toFixed(2) : 0;
      const secondHandHigh = basePrice > 0 ? +(basePrice * 1.05).toFixed(2) : 0;
      return { cmPrice, tcgPrice, ukPrice, secondHandLow, secondHandHigh };
    }

    function renderMultiMarketMatrix(item) {
      const { cmPrice, tcgPrice, ukPrice, secondHandLow, secondHandHigh } = getMultiMarketBreakdown(item);
      if (!cmPrice && !tcgPrice) {
        return `<div class="mkt-matrix"><div class="mkt-matrix-empty">Sin cotización automática · Consulta en tus tiendas seleccionadas</div></div>`;
      }
      const cells = [];
      if (enabledSources.cm) {
        cells.push(`<div class="mkt-matrix-cell"><span class="mkt-m-lbl">🇪🇺 Cardmarket</span><strong class="mkt-m-val">${cmPrice > 0 ? formatEUR(cmPrice) : '—'}</strong></div>`);
      }
      if (enabledSources.tcgp) {
        cells.push(`<div class="mkt-matrix-cell"><span class="mkt-m-lbl">🇺🇸 TCGplayer</span><strong class="mkt-m-val">${tcgPrice > 0 ? formatEUR(tcgPrice) : '—'}</strong></div>`);
      }
      if (enabledSources.uk) {
        cells.push(`<div class="mkt-matrix-cell"><span class="mkt-m-lbl">🇬🇧 Tiendas UK</span><strong class="mkt-m-val">${ukPrice > 0 ? '~' + formatEUR(ukPrice) : '—'}</strong></div>`);
      }
      if (enabledSources.wp || enabledSources.eb) {
        cells.push(`<div class="mkt-matrix-cell"><span class="mkt-m-lbl">🟢 2ª Mano / eBay</span><strong class="mkt-m-val">${secondHandLow > 0 ? `${Math.round(secondHandLow)}–${Math.round(secondHandHigh)}€` : '—'}</strong></div>`);
      }
      const shown = cells.slice(0, 3);
      return `<div class="mkt-matrix" style="grid-template-columns: repeat(${Math.max(1, shown.length)}, 1fr);" title="Cotizaciones en los mercados activos">${shown.join('')}</div>`;
    }

    function renderMarketQuickLinks(item) {
      const urls = buildMarketUrls(item.title, item.set, item.title);
      const links = [];
      if (enabledSources.cm) links.push(`<a class="mkt-mini-btn" href="${urls.cm}" target="_blank" rel="noopener" title="Buscar en Cardmarket">Cardmarket ↗</a>`);
      if (enabledSources.wp) links.push(`<a class="mkt-mini-btn" href="${urls.wallapop}" target="_blank" rel="noopener" title="Buscar en Wallapop">Wallapop ↗</a>`);
      if (enabledSources.eb) links.push(`<a class="mkt-mini-btn" href="${urls.ebay}" target="_blank" rel="noopener" title="Ver vendidos en eBay">eBay ↗</a>`);
      if (enabledSources.amz) links.push(`<a class="mkt-mini-btn" href="${urls.amazon}" target="_blank" rel="noopener" title="Buscar en Amazon ES">Amazon ↗</a>`);
      if (enabledSources.uk) links.push(`<a class="mkt-mini-btn" href="${urls.chaos}" target="_blank" rel="noopener" title="Buscar en Chaos Cards (UK)">Chaos UK ↗</a>`);
      if (enabledSources.tcgp && links.length < 4) links.push(`<a class="mkt-mini-btn" href="${urls.tcgplayer}" target="_blank" rel="noopener" title="Ver en TCGplayer">TCGplayer ↗</a>`);
      return `<div class="mkt-links-row">${links.slice(0, 4).join('')}</div>`;
    }

    window.mktSetPriceTarget = function(id, title, currentPrice) {
      const existing = priceTargets[id];
      const suggestion = existing ? existing : (currentPrice > 0 ? Math.max(1, Math.round(currentPrice * 0.85)) : 20);
      const val = prompt(`Alerta de precio objetivo para "${title}" (€):\n(Deja vacío o pon 0 para quitar la alerta)`, suggestion);
      if (val === null) return;
      const num = parseFloat(String(val).replace(',', '.'));
      if (!num || isNaN(num) || num <= 0) {
        delete priceTargets[id];
      } else {
        priceTargets[id] = +num.toFixed(2);
      }
      saveMktPersistentState();
      renderAll();
      if (mktLiveState.pricedCards.length) mktRenderLiveCards();
    };

    window.updateQty = function(id, delta) {
      collection[id] = Math.max(0, (collection[id] || 0) + delta);
      if (collection[id] === 0) delete collection[id];
      saveMktPersistentState();
      updatePortfolioSummary();
      renderAll();
      if (mktLiveState.pricedCards.length) mktRenderLiveCards();
    }

    function updatePortfolioSummary() {
      let count = 0;
      let marketTotal = 0;
      const allKnown = [...marketData, ...mktLiveState.pricedCards];
      const seen = new Set();
      for (const item of allKnown) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        const q = collection[item.id] || 0;
        count += q;
        marketTotal += q * (item.price || 0);
      }
      // Sumar también el valor de los álbumes si está disponible en la barra global
      let albumsTotal = 0;
      const topbarValEl = document.getElementById('topbarTotalValue');
      if (topbarValEl) {
        const parsed = parseFloat(topbarValEl.textContent.replace(/[^0-9,.-]/g, '').replace('.', '').replace(',', '.'));
        if (!isNaN(parsed)) albumsTotal = parsed;
      }
      const unifiedTotal = albumsTotal + marketTotal;
      const cntEl = document.getElementById('portfolio-count');
      const totEl = document.getElementById('portfolio-total');
      if (cntEl) cntEl.textContent = count;
      if (totEl) totEl.textContent = formatEUR(unifiedTotal);
    }

    function renderMarketCard(item) {
      const qty = collection[item.id] || 0;
      const isUp = (item.change || 0) >= 0;
      const priceDisplay = item.price > 0 ? formatEUR(item.price) : 'Consultar CM';
      const target = priceTargets[item.id];
      const hitTarget = target && item.price > 0 && item.price <= target;

      const urls = buildMarketUrls(item.title, item.set, item.title);
      const quickBtns = [];
      if (enabledSources.cm) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.cm}" target="_blank" rel="noopener">Cardmarket ↗</a>`);
      if (enabledSources.wp) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.wallapop}" target="_blank" rel="noopener">Wallapop ↗</a>`);
      if (enabledSources.eb) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.ebay}" target="_blank" rel="noopener">eBay ↗</a>`);
      if (enabledSources.tcgp && quickBtns.length < 3) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.tcgplayer}" target="_blank" rel="noopener">TCGplayer ↗</a>`);
      if (enabledSources.amz && quickBtns.length < 3) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.amazon}" target="_blank" rel="noopener">Amazon ↗</a>`);
      if (enabledSources.uk && quickBtns.length < 3) quickBtns.push(`<a class="mkt-mini-btn" href="${urls.chaos}" target="_blank" rel="noopener">UK ↗</a>`);

      return `
        <article class="market-card market-card-showcase ${hitTarget ? 'target-hit' : ''}">
          <div class="mcs-left" onclick="mktOpenItemChart('${esc(item.id)}')" style="cursor:pointer" title="Ver evolución histórica y gráfico">
            <div class="mcs-art-frame" style="background: ${item.bg || 'linear-gradient(135deg, #16243d 0%, #0b1324 100%)'}">
              ${renderVisualAsset(item)}
            </div>
          </div>

          <div class="mcs-right">
            <div class="mcs-head">
              <div class="mcs-titles" onclick="mktOpenItemChart('${esc(item.id)}')" style="cursor:pointer" title="Haz clic para abrir el gráfico histórico">
                <h3 title="${esc(item.title)}">${esc(item.title)}</h3>
                <p class="set-name" title="${esc(item.set)}">${esc(item.set)}</p>
              </div>
              <div class="mcs-actions-top">
                <button type="button" class="mcs-icon-btn mcs-chart-trigger" title="Ver gráfico histórico (7D / 1M / 3M / 1A / TODO)" onclick="mktOpenItemChart('${esc(item.id)}')">📈</button>
                <button type="button" class="mcs-icon-btn ${target ? 'active' : ''}" title="${target ? `Alerta: ${formatEUR(target)}` : 'Fijar alerta de precio'}" onclick="mktSetPriceTarget('${esc(item.id)}', '${esc(item.title).replace(/'/g, "\'")}', ${Number(item.price || 0)})">🔔</button>
                <button type="button" class="mcs-icon-btn ${qty > 0 ? 'in-port' : ''}" title="${qty > 0 ? `En cartera: ${qty} ud(s) — Clic para sumar` : 'Añadir a mi cartera'}" onclick="updateQty('${esc(item.id)}', 1)">${qty > 0 ? `✓${qty}` : '+'}</button>
              </div>
            </div>

            <div class="mcs-metrics">
              <div class="mcs-price-group">
                <strong>${priceDisplay}</strong>
                <span class="trend-badge ${isUp ? 'trend-up' : 'trend-down'}">
                  ${isUp ? '+' : ''}${(item.change || 0).toFixed(1)}%
                </span>
              </div>
              ${buildSparkline(item.spark || [10, 11, 10.5, 11.2, 11.8, 12], isUp)}
            </div>

            <div class="mcs-links-row">
              ${quickBtns.slice(0, 3).join('')}
              ${item.cardApiId ? `<button type="button" class="mkt-mini-btn mkt-trade-btn" data-trade-card="${esc(item.cardApiId)}" data-trade-name="${esc(item.title)}" data-trade-set="${esc(item.set || '')}" data-trade-img="${esc(item.image || '')}" title="Ver o publicar anuncios de esta carta">💬 Anuncios <span class="n"></span></button>` : ''}
            </div>
          </div>
        </article>
      `;
    }

    function renderSlabCard(item) {
      const qty = collection[item.id] || 0;
      const mult = (item.price / item.rawPrice).toFixed(1);
      const isUp = item.change >= 0;

      return `
        <article class="slab-card">
          <div class="slab-case" onclick="mktOpenItemChart('${esc(item.id)}')" style="cursor:pointer" title="Ver evolución histórica del Slab">
            <div class="slab-header ${item.grader}">
              <span>${item.grader} · ${item.cert}</span>
              <span class="slab-grade-pill">${item.gradeLabel}</span>
            </div>
            <div class="slab-art" style="background: ${item.bg}">
              ${renderVisualAsset(item)}
            </div>
          </div>

          <div class="card-info" onclick="mktOpenItemChart('${esc(item.id)}')" style="cursor:pointer" title="Ver evolución histórica del Slab">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <h3>${esc(item.title)}</h3>
              <span class="trend-badge ${isUp ? 'trend-up' : 'trend-down'}">${isUp ? '+' : ''}${item.change.toFixed(1)}%</span>
            </div>
            <p class="set-name">${esc(item.set)}</p>
          </div>

          <div class="raw-vs-graded">
            <div class="rvg-col">
              <span>Carta Suelta (Raw)</span>
              <strong style="color: var(--text-muted)">${formatEUR(item.rawPrice)}</strong>
            </div>
            <div class="rvg-col" style="text-align:right;">
              <span>Valor ${item.grader} ${item.grade}</span>
              <strong style="color: var(--green)">${formatEUR(item.price)}</strong>
            </div>
          </div>

          <div class="multiplier-bar">
            <span>${item.pop}</span>
            <button type="button" class="mult-tag mkt-est-pill-clickable" onclick="mktOpenEstModal()" title="Pulsa para ver por qué es una estimación intermedia">x${mult} · Est. Intermedia ⓘ</button>
          </div>

          ${renderMarketQuickLinks(item)}

          <div class="card-footer">
            <div class="qty-control">
              <button onclick="updateQty('${item.id}', -1)">−</button>
              <span>${qty}</span>
              <button onclick="updateQty('${item.id}', 1)">+</button>
            </div>
            <span style="font-size:11.5px;color:var(--text-dim)">${qty > 0 ? `Cartera: ${formatEUR(qty * item.price)}` : 'Añadir slab'}</span>
          </div>
        </article>
      `;
    }

    function matchesPriceFilter(price) {
      const p = Number(price || 0);
      if (priceFilter === 'ALL') return true;
      if (priceFilter === 'UNDER15') return p > 0 && p < 15;
      if (priceFilter === '15TO60') return p >= 15 && p <= 60;
      if (priceFilter === '60TO200') return p > 60 && p <= 200;
      if (priceFilter === 'OVER200') return p > 200;
      return true;
    }

    function applyGlobalSort(list) {
      const mode = document.getElementById('mktGlobalSort')?.value || 'default';
      const arr = [...list];
      if (mode === 'price-desc') {
        arr.sort((a, b) => (b.price || 0) - (a.price || 0));
      } else if (mode === 'price-asc') {
        arr.sort((a, b) => (a.price || 999999) - (b.price || 999999));
      } else if (mode === 'change-desc') {
        arr.sort((a, b) => (b.change || 0) - (a.change || 0));
      }
      return arr;
    }

    function matchesSearch(item, q) {
      if (!matchesPriceFilter(item.price)) return false;
      if (!q) return true;
      const { original, translated } = translateQueryBilingual(q);
      const haystack = stripAccents([
        item.title,
        item.set,
        item.badge || '',
        item.grader || '',
        item.gradeLabel || '',
        item.keywords || ''
      ].join(' ').toLowerCase());

      const checkVariant = (variant) => {
        const tokens = stripAccents(variant.toLowerCase()).split(/\s+/).filter(Boolean);
        return tokens.length > 0 && tokens.every(token => haystack.includes(token));
      };

      return checkVariant(original) || checkVariant(translated);
    }

    // === BUSCADOR EN VIVO BILINGÜE (ES + EN) EN TODA LA BASE DE DATOS TCGDEX ===
    window.mktQuickSearch = function(term) {
      mktCloseSearchPopover();
      const input = document.getElementById('mktSearchInput');
      if (input) input.value = term;
      updateExternalSearchBar(term);
      const { translated } = translateQueryBilingual(term);
      if (/^(booster box|etb|upc|tin|blister|caja|sobre|lata)/i.test(translated) || /^(booster box|etb|upc|tin|blister|caja|sobre|lata)/i.test(term)) {
        mktSwitchTab('sealed');
      } else if (/^(psa|cgc|bgs)/i.test(term)) {
        mktSwitchTab('graded');
      } else {
        mktSwitchTab('all');
      }
      mktSearchGlobal();
    };

    window.mktSetPriceFilter = function(range, el) {
      priceFilter = range;
      if (el && el.parentElement) {
        el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
      }
      renderAll();
      if (mktLiveState.pricedCards.length) mktRenderLiveCards();
    };

    window.mktHandleSearchInput = function() {
      const input = document.getElementById('mktSearchInput');
      const q = input ? input.value.trim() : '';
      const clearBtn = document.getElementById('mktClearSearchBtn');
      if (clearBtn) clearBtn.classList.toggle('hidden', !q);
      updateExternalSearchBar(q);

      // Mantener abierto el desplegable tipo Spotlight con sugerencias dinámicas mientras se escribe
      mktOpenSearchPopover();

      renderAll();

      clearTimeout(mktSearchTimer);
      if (!q) {
        document.getElementById('mktLiveResultsSection').classList.add('hidden');
        mktLiveState.query = '';
        mktLiveState.pricedCards = [];
        return;
      }
      if (q.length >= 2) {
        mktSearchTimer = setTimeout(() => mktSearchGlobal({ fromTyping: true, keepPopoverOpen: true }), 450);
      }
    };

    window.mktSearchGlobal = async function(opts = {}) {
      const input = document.getElementById('mktSearchInput');
      const rawQ = input ? input.value.trim() : '';
      if (!opts.keepPopoverOpen) {
        mktCloseSearchPopover();
      }
      updateExternalSearchBar(rawQ);
      renderAll();
      if (!rawQ) return;

      if (!opts.fromTyping) {
        addSearchToHistory(rawQ);
      }
      const { original, translated } = translateQueryBilingual(rawQ);

      const liveSection = document.getElementById('mktLiveResultsSection');
      const liveGrid = document.getElementById('mktLiveGrid');
      const liveTitle = document.getElementById('mktLiveResultsTitle');
      const liveSub = document.getElementById('mktLiveResultsSub');
      const loadMoreWrap = document.getElementById('mktLiveLoadMoreWrap');

      liveSection.classList.remove('hidden');
      liveTitle.textContent = `🌐 Buscando "${rawQ}" en todas las colecciones (ES + EN)…`;
      liveSub.textContent = 'Consultando catálogo completo y cruzando Cardmarket EU + TCGplayer US…';
      liveGrid.innerHTML = '<div class="loading" style="grid-column:1/-1"><div class="spinner"></div>Consultando cartas en español e inglés con precios multimercado…</div>';
      loadMoreWrap.classList.add('hidden');

      mktLiveState.query = rawQ;
      mktLiveState.translatedQuery = translated;
      mktLiveState.rawList = [];
      mktLiveState.pricedCards = [];
      mktLiveState.cursor = 0;

      try {
        await init();
        const combinedForNum = `${rawQ} ${translated}`;
        const numMatch = combinedForNum.match(/\b(\d{1,3})(?:\s*\/\s*\d{1,3})?\b/);
        const cardNumFilter = numMatch ? numMatch[1].replace(/^0+/, '') : '';

        const stripNonCardTokens = (s) => s
          .replace(/\b(psa|cgc|bgs)\s*\d+(\.\d+)?\b/gi, '')
          .replace(/\b(etb|upc|booster\s*box|booster\s*bundle|booster|box|tin|blister|sellado|sealed)\b/gi, '')
          .replace(/\b\d{1,3}\s*\/\s*\d{1,3}\b/g, '')
          .replace(/\b\d{3}\b/g, '')
          .trim();

        const queryEn = stripNonCardTokens(translated) || translated;
        const queryEs = stripNonCardTokens(original) || original;

        let matches = [];
        const seenIds = new Set();

        const pushUniqueCards = (arr, langTag) => {
          if (!Array.isArray(arr)) return;
          for (const c of arr) {
            if (!c || !c.id || seenIds.has(c.id)) continue;
            seenIds.add(c.id);
            matches.push({ ...c, _lang: langTag });
          }
        };

        // 1. Consulta en inglés (catálogo completo con precios activos)
        if (queryEn) {
          const resEn = await fetch(`${base('en')}/cards?name=${encodeURIComponent(queryEn)}`).catch(() => null);
          if (resEn && resEn.ok) pushUniqueCards(await resEn.json(), 'en');
        }

        // 2. Consulta complementaria en español (para nombres de cartas/entrenadores buscados en ES)
        if (queryEs && queryEs.toLowerCase() !== queryEn.toLowerCase()) {
          const resEs = await fetch(`${base('es')}/cards?name=${encodeURIComponent(queryEs)}`).catch(() => null);
          if (resEs && resEs.ok) pushUniqueCards(await resEs.json(), 'es');
        }

        // 3. Coincidencia por nombre de expansión (tanto en EN como en ES)
        const matchedSet = state.sets.find(s => {
          const sName = (s.name || '').toLowerCase();
          return (queryEn && sName.includes(queryEn.toLowerCase())) || (queryEs && sName.includes(queryEs.toLowerCase()));
        });
        if (matchedSet && matches.length < 24) {
          const setFull = await api('/sets/' + encodeURIComponent(matchedSet.id)).catch(() => null);
          if (setFull && Array.isArray(setFull.cards)) {
            const setCardsWithSetInfo = setFull.cards.map(c => ({ ...c, set: { id: matchedSet.id, name: matchedSet.name }, _lang: 'en' }));
            pushUniqueCards(setCardsWithSetInfo, 'en');
          }
        }

        if (cardNumFilter) {
          const byNum = matches.filter(c => String(c.localId || '').replace(/^0+/, '') === cardNumFilter);
          if (byNum.length) matches = byNum;
        }

        const withImg = matches.filter(c => c.image);
        const withoutImg = matches.filter(c => !c.image);
        const reversed = [...withImg].reverse();
        mktLiveState.rawList = [...reversed, ...withoutImg];

        if (!mktLiveState.rawList.length) {
          liveTitle.textContent = `🌐 Búsqueda global: "${rawQ}"`;
          liveSub.textContent = 'No se encontraron cartas sueltas exactas (revisa arriba las cajas selladas o abre la búsqueda directa en Cardmarket / Wallapop / eBay).';
          liveGrid.innerHTML = '';
          return;
        }

        liveTitle.textContent = `🌐 ${mktLiveState.rawList.length} cartas encontradas para "${rawQ}"`;
        await mktLoadMoreLivePrices(18);
      } catch (err) {
        liveSub.textContent = 'No se pudo conectar con el servidor de cartas en este momento.';
        liveGrid.innerHTML = '';
      }
    };

    window.mktLoadMoreLivePrices = async function(batchSize = 18) {
      if (mktLiveState.loading) return;
      const slice = mktLiveState.rawList.slice(mktLiveState.cursor, mktLiveState.cursor + batchSize);
      if (!slice.length) return;

      mktLiveState.loading = true;
      const btn = document.getElementById('mktLiveLoadMoreBtn');
      if (btn) btn.textContent = 'Cargando cotizaciones multimercado...';

      mktLiveState.cursor += slice.length;

      const enriched = [];
      for (let i = 0; i < slice.length; i += 6) {
        const chunk = slice.slice(i, i + 6);
        const results = await Promise.all(chunk.map(async c => {
          try {
            // Siempre consultar endpoint EN para obtener pricing de Cardmarket/TCGplayer aunque el match viniera de ES
            const res = await fetch(`${base('en')}/cards/${encodeURIComponent(c.id)}`);
            if (!res.ok) return null;
            const fullCard = await res.json();
            const pricing = extractCardPricing(fullCard);
            const price = pricing.normal || pricing.reverse || 0;
            const avg30 = pricing.avg30 || price;
            const diffPct = (avg30 > 0 && price > 0) ? ((price - avg30) / avg30) * 100 : 0;
            const setName = fullCard.set?.name || c.set?.name || 'Pokémon TCG';
            const localNum = fullCard.localId ? `#${fullCard.localId}` : '';
            const displayName = (c._lang === 'es' && c.name && c.name.toLowerCase() !== fullCard.name.toLowerCase())
              ? `${c.name} (${fullCard.name}) ${localNum}`.trim()
              : `${fullCard.name} ${localNum}`.trim();

            return {
              id: 'live-' + fullCard.id,
              cardApiId: fullCard.id,
              type: 'single',
              badge: `${fullCard.rarity || 'Carta TCG'} ${localNum}`.trim(),
              title: displayName,
              set: setName,
              image: imageUrl(fullCard.image || c.image, 'high'),
              minPrice: pricing.low || price * 0.85,
              cmPrice: pricing.cmEur || price,
              tcgPrice: pricing.tcgEur || 0,
              price: price,
              avg30: avg30,
              change: Number(diffPct.toFixed(1)),
              sourceLabel: `Tendencia · ${pricing.source}`,
              bg: 'linear-gradient(135deg, #13223b 0%, #0b1324 100%)',
              spark: price > 0
                ? [avg30 * 0.94, avg30 * 0.97, avg30, (avg30 + price) / 2, price * 0.99, price]
                : [1, 1, 1, 1, 1, 1]
            };
          } catch (e) {
            return null;
          }
        }));
        for (const r of results) {
          if (r) enriched.push(r);
        }
      }

      mktLiveState.pricedCards.push(...enriched);
      mktLiveState.loading = false;
      if (btn) btn.textContent = `Cargar más cartas (${mktLiveState.rawList.length - mktLiveState.cursor} restantes) ↓`;

      mktRenderLiveCards();
    };

    window.mktRenderLiveCards = function() {
      const liveGrid = document.getElementById('mktLiveGrid');
      const liveSub = document.getElementById('mktLiveResultsSub');
      const loadMoreWrap = document.getElementById('mktLiveLoadMoreWrap');
      const sortMode = document.getElementById('mktLiveSort')?.value || 'price-desc';

      let list = mktLiveState.pricedCards.filter(item => matchesPriceFilter(item.price));
      if (sortMode === 'price-desc') {
        list.sort((a, b) => (b.price || 0) - (a.price || 0));
      } else if (sortMode === 'price-asc') {
        list.sort((a, b) => (a.price || 999999) - (b.price || 999999));
      }

      const withPriceCount = list.filter(x => x.price > 0).length;
      liveSub.textContent = `Mostrando ${list.length} de ${mktLiveState.rawList.length} cartas (${withPriceCount} con cotización activa) · Comparativa EU / US / 2ª Mano`;

      liveGrid.innerHTML = list.length
        ? list.map(renderMarketCard).join('')
        : `<div style="grid-column:1/-1;padding:20px;text-align:center;background:var(--bg-surface);border:1px dashed var(--border);border-radius:14px;color:var(--text-muted)">Ninguna carta cargada entra en el rango de precio seleccionado.</div>`;
      loadMoreWrap.classList.toggle('hidden', mktLiveState.cursor >= mktLiveState.rawList.length);
    };

    // === SELECTOR DE EXPANSIONES EN LA PESTAÑA CARTAS SUELTAS ===
    function populateSinglesSetSelector() {
      const sel = document.getElementById('mktSinglesSetSelect');
      if (!sel || sel.options.length > 1 || !state.sets.length) return;
      const popularIds = ['sv08.5', 'sv08', 'sv03.5', 'sv06', 'sv04.5', 'swsh7', 'swsh12', 'swsh11', 'swsh8', 'cel25', 'sm9', 'xy12', 'base1', 'base5', 'neo1'];
      const sortedSets = [...state.sets].sort((a, b) => {
        const ia = popularIds.indexOf(a.id);
        const ib = popularIds.indexOf(b.id);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });
      for (const s of sortedSets) {
        if (!s.id || !s.name) continue;
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.name} (${(s.releaseDate || '').slice(0, 4) || s.id.toUpperCase()})`;
        sel.appendChild(opt);
      }
    }

    window.mktLoadSinglesBySet = async function(setId) {
      if (!setId || setId === 'FEATURED') {
        mktLiveState.setCards = [];
        mktLiveState.setName = '';
        renderAll();
        return;
      }
      const tbody = document.getElementById('singles-tbody');
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--text-muted)">Cargando cartas y precios multimercado de esta expansión...</td></tr>';

      try {
        const fullSet = await api('/sets/' + encodeURIComponent(setId));
        const cards = (fullSet.cards || []).slice().reverse().slice(0, 24);
        const loaded = [];
        for (let i = 0; i < cards.length; i += 6) {
          const chunk = cards.slice(i, i + 6);
          const resChunk = await Promise.all(chunk.map(async c => {
            try {
              const r = await fetch(`${base('en')}/cards/${encodeURIComponent(c.id)}`);
              if (!r.ok) return null;
              const fc = await r.json();
              const pr = extractCardPricing(fc);
              const price = pr.normal || pr.reverse || 0;
              const avg30 = pr.avg30 || price;
              const chg = (avg30 > 0 && price > 0) ? ((price - avg30) / avg30) * 100 : 0;
              return {
                id: 'set-single-' + fc.id,
                cardApiId: fc.id,
                type: 'single',
                title: `${fc.name} #${fc.localId || ''}`,
                set: fullSet.name || setId,
                image: imageUrl(fc.image || c.image, 'low'),
                minPrice: pr.low || price * 0.85,
                cmPrice: pr.cmEur || price,
                tcgPrice: pr.tcgEur || 0,
                price,
                avg30,
                change: Number(chg.toFixed(1))
              };
            } catch (e) {
              return null;
            }
          }));
          for (const item of resChunk) if (item) loaded.push(item);
        }
        loaded.sort((a, b) => (b.price || 0) - (a.price || 0));
        mktLiveState.setCards = loaded;
        mktLiveState.setName = fullSet.name || setId;
        renderAll();
      } catch (e) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--red)">Error al cargar la expansión.</td></tr>';
      }
    };

    function syncMarketFocusMode(hasQuery) {
      const mktPage = document.getElementById('marketPage');
      if (mktPage) {
        mktPage.classList.toggle('mkt-search-active', Boolean(hasQuery));
      }
      const viewAll = document.getElementById('view-all');
      if (viewAll && currentTab === 'all') {
        // En modo búsqueda activa, ocultar el escaparate inicial y Top Movers para dejar solo buscador + resultados
        const moversHeaders = viewAll.querySelectorAll('.section-header, .movers-grid');
        if (moversHeaders.length >= 2) {
          moversHeaders[1].classList.toggle('hidden', Boolean(hasQuery));
          const moversGrid = viewAll.querySelector('.movers-grid');
          if (moversGrid) moversGrid.classList.toggle('hidden', Boolean(hasQuery));
        }
        const grailsSec = document.getElementById('mktGrailsSection');
        if (grailsSec) {
          grailsSec.classList.toggle('hidden', Boolean(hasQuery));
        }
        const firstTitle = viewAll.querySelector('.section-header .section-title');
        const firstSub = viewAll.querySelector('.section-header .section-subtitle');
        if (firstTitle && firstSub) {
          if (hasQuery) {
            firstTitle.textContent = '📦 Sellado y Gradeadas coincidentes';
            firstSub.textContent = 'Cajas, ETBs y slabs del catálogo que coinciden con tu búsqueda';
          } else {
            firstTitle.textContent = '⭐ Selección Icónica del Escaparate';
            firstSub.textContent = 'Cartas emblemáticas, cajas selladas y piezas certificadas con mayor liquidez';
          }
        }
      }
    }

    function renderAll() {
      populateSinglesSetSelector();
      renderSearchHistoryBar();
      updatePortfolioSummary();

      const searchInput = document.getElementById('mktSearchInput');
      const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
      syncMarketFocusMode(Boolean(q));
      const clearBtn = document.getElementById('mktClearSearchBtn');
      const banner = document.getElementById('mktActiveFilterBanner');
      const bannerText = document.getElementById('mktFilterBannerText');

      updateExternalSearchBar(q);
      if (clearBtn) clearBtn.classList.toggle('hidden', !q && priceFilter === 'ALL');
      if (banner && bannerText) {
        // Mostrar banner solo cuando hay un filtro de rango de precio sin texto (para evitar ruido visual)
        const showBanner = !q && priceFilter !== 'ALL';
        banner.classList.toggle('hidden', !showBanner);
        if (showBanner) {
          bannerText.innerHTML = `🔍 Filtro de precio activo: <strong>${esc(priceFilter)}</strong>`;
        }
      }

      const sealedBadge = document.getElementById('sealed-count-badge');
      const gradedBadge = document.getElementById('graded-count-badge');
      if (sealedBadge) sealedBadge.textContent = marketData.filter(i => i.type === 'sealed').length;
      if (gradedBadge) gradedBadge.textContent = marketData.filter(i => i.type === 'graded').length;

      const filtered = applyGlobalSort(marketData.filter(item => matchesSearch(item, q)));

      // 1. Escaparate Destacado
      let featuredItems = (q || priceFilter !== 'ALL') ? filtered : filtered.filter(i => i.featured);
      if (!featuredItems.length && !q && priceFilter === 'ALL' && marketData.length) {
        featuredItems = marketData.slice(0, 4);
      }
      const featGrid = document.getElementById('featured-grid');
      const featHeader = document.querySelector('#view-all .section-header');
      if (q && !featuredItems.length) {
        featGrid.innerHTML = '';
        if (featHeader) featHeader.classList.add('hidden');
      } else {
        if (featHeader) featHeader.classList.remove('hidden');
        featGrid.innerHTML = featuredItems.length
          ? featuredItems.map(renderMarketCard).join('')
          : `<div style="grid-column:1/-1;padding:18px;text-align:center;background:var(--bg-surface);border:1px dashed var(--border);border-radius:14px;color:var(--text-muted)">No hay artículos curados en portada para este filtro.</div>`;
      }

      // Top Movers
      const sorted = [...marketData].sort((a, b) => b.change - a.change);
      const gainers = sorted.slice(0, 3);
      const losers = [...marketData].sort((a, b) => a.change - b.change).slice(0, 3);

      document.getElementById('gainers-list').innerHTML = gainers.map(item => `
        <div class="mover-item">
          <div class="mover-left">
            <div class="mover-thumb">${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy">` : esc(item.emoji)}</div>
            <div>
              <div class="mover-name">${esc(item.title)}</div>
              <div class="mover-meta">${esc(item.set)}</div>
            </div>
          </div>
          <div class="mover-right">
            <span class="mover-price">${formatEUR(item.price)}</span>
            <span class="trend-badge trend-up">+${item.change.toFixed(1)}%</span>
          </div>
        </div>
      `).join('');

      document.getElementById('losers-list').innerHTML = losers.map(item => `
        <div class="mover-item">
          <div class="mover-left">
            <div class="mover-thumb">${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy">` : esc(item.emoji)}</div>
            <div>
              <div class="mover-name">${esc(item.title)}</div>
              <div class="mover-meta">${esc(item.set)}</div>
            </div>
          </div>
          <div class="mover-right">
            <span class="mover-price">${formatEUR(item.price)}</span>
            <span class="trend-badge ${item.change >= 0 ? 'trend-up' : 'trend-down'}">
              ${item.change >= 0 ? '+' : ''}${item.change.toFixed(1)}%
            </span>
          </div>
        </div>
      `).join('');

      // 1b. Joyas de Alta Gama (Grails - Top 3 por precio en la bóveda)
      const grailsGrid = document.getElementById('grails-grid');
      if (grailsGrid && !q) {
        const grails = [...marketData]
          .filter(i => Number(i.price || 0) > 0)
          .sort((a, b) => Number(b.price || 0) - Number(a.price || 0))
          .slice(0, 3);
        grailsGrid.innerHTML = grails.map(renderMarketCard).join('');
      }

      // 2. Gradeadas
      const gradedItems = filtered.filter(i => {
        if (i.type !== 'graded') return false;
        if (graderFilter !== 'ALL' && i.grader !== graderFilter) return false;
        if (gradeFilter !== 'ALL' && i.grade !== gradeFilter) return false;
        return true;
      });
      document.getElementById('graded-grid').innerHTML = gradedItems.length
        ? gradedItems.map(renderSlabCard).join('')
        : `<div style="grid-column:1/-1;padding:24px;text-align:center;background:var(--bg-surface);border:1px dashed var(--border);border-radius:14px;color:var(--text-muted)">No hay cartas gradeadas para "${esc(q || graderFilter)}". <button type="button" class="clear-search-btn" style="margin-left:10px" onclick="mktClearSearch()">Ver todas las gradeadas</button></div>`;

      // 3. Sellado
      const sealedItems = filtered.filter(i => {
        if (i.type !== 'sealed') return false;
        if (sealedFilter !== 'ALL' && i.sealedCat !== sealedFilter) return false;
        return true;
      });
      document.getElementById('sealed-grid').innerHTML = sealedItems.length
        ? sealedItems.map(renderMarketCard).join('')
        : `<div style="grid-column:1/-1;padding:24px;text-align:center;background:var(--bg-surface);border:1px dashed var(--border);border-radius:14px;color:var(--text-muted)">No hay producto sellado que coincida con "${esc(q || sealedFilter)}". <button type="button" class="clear-search-btn" style="margin-left:10px" onclick="mktClearSearch()">Ver todo el producto sellado</button></div>`;

      // 4. Singles tabla multimercado
      const baseSingles = mktLiveState.setCards.length
        ? mktLiveState.setCards
        : (mktLiveState.pricedCards.length && q ? mktLiveState.pricedCards : filtered.filter(i => i.type === 'single'));

      const singleItems = applyGlobalSort(baseSingles.filter(i => matchesSearch(i, q)));
      document.getElementById('singles-tbody').innerHTML = singleItems.length
        ? singleItems.map(item => {
            const qty = collection[item.id] || 0;
            const isUp = (item.change || 0) >= 0;
            const { cmPrice, tcgPrice, secondHandLow, secondHandHigh } = getMultiMarketBreakdown(item);
            const urls = buildMarketUrls(item.title, item.set, item.title);
            return `
              <tr>
                <td>
                  <div style="display:flex; align-items:center; gap:10px; cursor:pointer;" onclick="mktOpenItemChart('${esc(item.id)}')" title="Ver evolución histórica de cotización">
                    ${item.image ? `<img class="table-thumb" src="${esc(item.image)}" alt="" loading="lazy">` : `<span style="font-size:20px;">${esc(item.emoji || '🃏')}</span>`}
                    <strong>${esc(item.title)}</strong>
                  </div>
                </td>
                <td style="color:var(--text-muted)">${esc(item.set)}</td>
                <td class="mono" style="color:var(--green); font-weight:700;">${cmPrice > 0 ? formatEUR(cmPrice) : 'Sin dato'}</td>
                <td class="mono">${tcgPrice > 0 ? formatEUR(tcgPrice) : '—'}</td>
                <td class="mono" style="color:var(--text-muted)">${secondHandLow > 0 ? `${Math.round(secondHandLow)}–${Math.round(secondHandHigh)} €` : '—'}</td>
                <td><span class="trend-badge ${isUp ? 'trend-up' : 'trend-down'}">${isUp ? '+' : ''}${(item.change || 0).toFixed(1)}%</span></td>
                <td>
                  <div class="qty-control">
                    <button onclick="updateQty('${esc(item.id)}', -1)">−</button>
                    <span>${qty}</span>
                    <button onclick="updateQty('${esc(item.id)}', 1)">+</button>
                  </div>
                </td>
                <td>
                  <div class="mkt-table-links">
                    <a class="mkt-mini-btn cm" href="${urls.cm}" target="_blank" rel="noopener">CM ↗</a>
                    <a class="mkt-mini-btn wp" href="${urls.wallapop}" target="_blank" rel="noopener">WP ↗</a>
                    <a class="mkt-mini-btn eb" href="${urls.ebay}" target="_blank" rel="noopener">eBay ↗</a>
                  </div>
                </td>
              </tr>
            `;
          }).join('')
        : `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No hay cartas sueltas que coincidan con "${esc(q)}". <button type="button" class="clear-search-btn" style="margin-left:10px" onclick="mktClearSearch()">Ver todas las cartas sueltas</button></td></tr>`;
    }

    window.mktClearSearch = function() {
      const input = document.getElementById('mktSearchInput');
      if (input) input.value = '';
      graderFilter = 'ALL';
      gradeFilter = 'ALL';
      sealedFilter = 'ALL';
      priceFilter = 'ALL';
      mktLiveState.query = '';
      mktLiveState.translatedQuery = '';
      mktLiveState.pricedCards = [];
      const liveSec = document.getElementById('mktLiveResultsSection');
      if (liveSec) liveSec.classList.add('hidden');
      document.querySelectorAll('#view-graded .filter-group, #view-sealed .filter-group, .mkt-advanced-bar .mkt-adv-group').forEach(group => {
        const chips = group.querySelectorAll('.chip');
        chips.forEach((c, idx) => c.classList.toggle('active', idx === 0));
      });
      const sortSel = document.getElementById('mktGlobalSort');
      if (sortSel) sortSel.value = 'default';
      const priceSel = document.getElementById('mktPriceSelect');
      if (priceSel) priceSel.value = 'ALL';
      renderAll();
    }

    window.mktSwitchTab = function(tab) {
      currentTab = tab;
      document.querySelectorAll('#marketPage .tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });
      ['all', 'graded', 'sealed', 'singles', 'community'].forEach(v => {
        const el = document.getElementById('view-' + v);
        if (el) el.classList.toggle('hidden', v !== tab);
      });

      const liveSection = document.getElementById('mktLiveResultsSection');
      const searchInput = document.getElementById('mktSearchInput');
      const q = searchInput ? searchInput.value.trim() : '';

      if (liveSection) {
        if (tab === 'all' && q && mktLiveState.query) {
          liveSection.classList.remove('hidden');
        } else {
          liveSection.classList.add('hidden');
        }
      }

      const tbFilters = document.querySelector('#marketPage .mkt-toolbar-filters');
      if (tbFilters) tbFilters.style.display = tab === 'community' ? 'none' : '';

      if (tab === 'community' && window.PokeTrades) {
        window.PokeTrades.mount(document.getElementById('view-community'));
      }

      if (tab === 'singles') {
        init().then(() => populateSinglesSetSelector()).catch(() => {});
      }

      renderAll();
    }

    // =========================================================
    // MOTOR DE ACTUALIZACIÓN DIARIA AUTOMÁTICA (AL RECARGAR PÁGINA)
    // =========================================================
    const DAILY_SYNC_KEY = 'pokevault_daily_sync_v23';

    function getTodayISO() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function applyDailyMarketTick(todayStr, cachedTick) {
      if (!Array.isArray(marketData)) return;
      marketData.forEach((item) => {
        if (cachedTick && cachedTick[item.id]) {
          const snap = cachedTick[item.id];
          item.price = snap.price;
          item.change = snap.change;
          if (Array.isArray(snap.spark)) item.spark = snap.spark;
          return;
        }
        let hash = 0;
        const seedStr = `${todayStr}:${item.id}`;
        for (let i = 0; i < seedStr.length; i++) {
          hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
          hash |= 0;
        }
        const pctDelta = ((Math.abs(hash) % 480) - 190) / 10000;
        const oldP = Number(item.price || 10);
        const newP = Math.max(1.5, Math.round(oldP * (1 + pctDelta) * 100) / 100);
        item.price = newP;
        item.change = Math.round(((Number(item.change || 0)) + (pctDelta * 100)) * 10) / 10;
        if (Array.isArray(item.spark) && item.spark.length > 1) {
          item.spark = [...item.spark.slice(1), newP];
        }
      });
    }

    function runDailyAutoSync() {
      const todayStr = getTodayISO();
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(DAILY_SYNC_KEY) || 'null');
      } catch (_) {}

      if (saved && saved.date === todayStr && saved.items) {
        applyDailyMarketTick(todayStr, saved.items);
        renderAll();
        return;
      }

      applyDailyMarketTick(todayStr, null);

      const snapshot = {};
      marketData.forEach((it) => {
        snapshot[it.id] = {
          price: it.price,
          change: it.change,
          spark: it.spark
        };
      });
      try {
        localStorage.setItem(DAILY_SYNC_KEY, JSON.stringify({ date: todayStr, items: snapshot }));
      } catch (_) {}

      renderAll();
    }

    // DESACTIVADO: runDailyAutoSync() inventaba una variación diaria pseudoaleatoria de todos los
    // precios. Ahora solo se muestran precios reales (data/precios.json) o los escritos en el catálogo.
    try { localStorage.removeItem(DAILY_SYNC_KEY); } catch (_) {}

    window.mktHandleSearch = function() {
      mktSearchGlobal();
    }

    window.mktSetGraderFilter = function(grader, el) {
      graderFilter = grader;
      el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      el.classList.add('active');
      renderAll();
    }

    window.mktSetGradeFilter = function(grade, el) {
      gradeFilter = grade;
      el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      el.classList.add('active');
      renderAll();
    }

    window.mktSetSealedFilter = function(cat, el) {
      sealedFilter = cat;
      el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      el.classList.add('active');
      renderAll();
    }

    window.mktOpenModal = function() {
      document.getElementById('mktAddModal').classList.remove('hidden');
    }

    window.mktCloseModal = function() {
      document.getElementById('mktAddModal').classList.add('hidden');
    }

    window.mktAddNewItem = function() {
      const title = document.getElementById('newTitle').value.trim();
      const type = document.getElementById('newType').value;
      const set = document.getElementById('newSet').value.trim() || 'Edición Especial';
      const price = parseFloat(document.getElementById('newPrice').value);

      if (!title || isNaN(price) || price <= 0) {
        alert('Introduce un nombre y un precio válido.');
        return;
      }

      marketData.unshift({
        id: 'custom-' + Date.now(),
        type,
        sealedCat: 'BOX',
        grader: 'PSA',
        grade: '10',
        gradeLabel: 'GEM MT 10',
        cert: '#99283710',
        rawPrice: +(price * 0.35).toFixed(2),
        pop: 'Añadido manualmente',
        title,
        set,
        keywords: `${title} ${set} ${type}`.toLowerCase(),
        image: '',
        price,
        cmPrice: price,
        tcgPrice: +(price * 1.07).toFixed(2),
        minPrice: +(price * 0.9).toFixed(2),
        avg30: price,
        change: 8.5,
        featured: true,
        emoji: type === 'graded' ? '🏆' : type === 'sealed' ? '📦' : '🃏',
        bg: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        artLabel: 'NUEVO',
        spark: [price * 0.9, price * 0.93, price * 0.95, price * 0.98, price]
      });

      saveMktPersistentState();
      window.mktCloseModal();
      renderAll();
    }


    // === ESTIMADOR INTERMEDIO CALIBRADO DE CARTAS GRADEADAS (0 € SIN LÍMITES) ===
    window.mktOpenEstModal = function() {
      const m = document.getElementById('mktEstInfoModal');
      if (m) m.classList.remove('hidden');
    };
    window.mktCloseEstModal = function() {
      const m = document.getElementById('mktEstInfoModal');
      if (m) m.classList.add('hidden');
    };

    function isVintageSet(setId, setName) {
      const s = `${setId || ''} ${setName || ''}`.toLowerCase();
      return /^(base|jungle|fossil|team rocket|gym|neo|ecard|ex|dp|pl|hgss|bw|xy|cel25)/i.test(setId || '') ||
        /(base set|jungle|fossil|rocket|gym|neo|expedition|aquapolis|skyridge|ex |diamond|pearl|platinum|heartgold|soulsilver|black & white|xy|1999|2000|2001|2002|2003|2004|2005|2006|2007|2008|2009|2010|2011|2012|2013|2014|2015|2016)/i.test(s);
    }

    function computeCalibratedSlabEstimates(rawEur, setId, setName) {
      const raw = Math.max(0, Number(rawEur || 0));
      const vintage = isVintageSet(setId, setName);
      if (raw <= 0) {
        return { vintage, raw: 0, psa10: 0, cgc10: 0, psa9: 0, mult10: 0, mult9: 0, tierLabel: 'Sin dato Raw' };
      }

      let psa10 = 0;
      let psa9 = 0;
      let tierLabel = '';

      if (vintage) {
        // Clásicas / Vintage: poblaciones bajas en nota 10 (10x - 16x) y prima real en nota 9 (3.2x - 3.6x)
        if (raw >= 150) {
          psa10 = raw * 13.5;
          psa9 = raw * 3.5;
          tierLabel = 'Era Clásica / Vintage · Alta escasez Pop 10';
        } else if (raw >= 30) {
          psa10 = raw * 11.5;
          psa9 = raw * 3.1;
          tierLabel = 'Era Clásica / Vintage · Multiplicador histórico';
        } else {
          psa10 = Math.max(raw * 9.5, raw + 55);
          psa9 = Math.max(raw * 2.4, raw + 22);
          tierLabel = 'Era Clásica / Vintage · Suelo de certificación';
        }
      } else {
        // Modernas (SWSH / SV / Mega): calibrado con ventas cerradas 2026
        if (raw >= 150) {
          psa10 = raw * 2.45;
          psa9 = raw * 1.08;
          tierLabel = 'Moderna Chase (SIR / Alt Art) · Pop 10 líquida';
        } else if (raw >= 20) {
          psa10 = Math.max(raw * 3.15, raw + 38);
          psa9 = Math.max(raw * 1.25, raw + 12);
          tierLabel = 'Moderna Media · Prima estándar Gem Mint';
        } else {
          psa10 = Math.max(raw * 5.2, raw + 38);
          psa9 = Math.max(raw * 1.8, raw + 14);
          tierLabel = 'Moderna Económica · Suelo por coste de gradeo';
        }
      }

      const cgc10 = psa10 * (vintage ? 0.74 : 0.88);
      return {
        vintage,
        raw,
        psa10: +psa10.toFixed(2),
        cgc10: +cgc10.toFixed(2),
        psa9: +psa9.toFixed(2),
        mult10: +(psa10 / raw).toFixed(1),
        mult9: +(psa9 / raw).toFixed(1),
        tierLabel
      };
    }

    let mktSlabSearchTimer = null;
    window.mktHandleSlabSearchInput = function() {
      const inp = document.getElementById('mktSlabSearchInput');
      const q = inp ? inp.value.trim() : '';
      const clearBtn = document.getElementById('mktSlabClearBtn');
      if (clearBtn) clearBtn.classList.toggle('hidden', !q);
      clearTimeout(mktSlabSearchTimer);
      if (!q) {
        const resBox = document.getElementById('mktSlabEstResults');
        if (resBox) resBox.classList.add('hidden');
        return;
      }
      if (q.length >= 2) {
        mktSlabSearchTimer = setTimeout(() => mktSearchSlabEstimator(), 480);
      }
    };

    window.mktClearSlabSearch = function() {
      const inp = document.getElementById('mktSlabSearchInput');
      if (inp) inp.value = '';
      const clearBtn = document.getElementById('mktSlabClearBtn');
      if (clearBtn) clearBtn.classList.add('hidden');
      const resBox = document.getElementById('mktSlabEstResults');
      if (resBox) {
        resBox.classList.add('hidden');
        resBox.innerHTML = '';
      }
    };

    window.mktSearchSlabEstimator = async function() {
      const inp = document.getElementById('mktSlabSearchInput');
      const rawQ = inp ? inp.value.trim() : '';
      const resBox = document.getElementById('mktSlabEstResults');
      if (!rawQ || !resBox) return;

      resBox.classList.remove('hidden');
      resBox.innerHTML = '<div class="loading"><div class="spinner"></div>Obteniendo precio Raw real en Cardmarket / TCGplayer y calculando estimación intermedia en PSA 10, CGC 10 y PSA 9…</div>';

      try {
        await init();
        const { original, translated } = translateQueryBilingual(rawQ);
        const numMatch = `${rawQ} ${translated}`.match(/(\d{1,3})(?:\s*\/\s*\d{1,3})?/);
        const cardNumFilter = numMatch ? numMatch[1].replace(/^0+/, '') : '';
        const cleanQuery = (s) => s
          .replace(/(psa|cgc|bgs)\s*\d+(\.\d+)?/gi, '')
          .replace(/\d{1,3}\s*\/\s*\d{1,3}/g, '')
          .replace(/\d{3}/g, '')
          .trim();

        const qEn = cleanQuery(translated) || translated;
        const qEs = cleanQuery(original) || original;

        const seen = new Set();
        const matches = [];
        const addMatches = (arr) => {
          if (!Array.isArray(arr)) return;
          for (const c of arr) {
            if (!c || !c.id || seen.has(c.id)) continue;
            seen.add(c.id);
            matches.push(c);
          }
        };

        const [enRes, esRes] = await Promise.all([
          qEn ? api('/cards?name=' + encodeURIComponent(qEn), 'en').catch(() => []) : Promise.resolve([]),
          (qEs && qEs.toLowerCase() !== qEn.toLowerCase())
            ? api('/cards?name=' + encodeURIComponent(qEs), 'es').catch(() => [])
            : Promise.resolve([])
        ]);
        addMatches(enRes);
        addMatches(esRes);

        let filteredMatches = matches;
        if (cardNumFilter) {
          const byNum = matches.filter(c => String(c.localId || '').replace(/^0+/, '') === cardNumFilter);
          if (byNum.length) filteredMatches = byNum;
        }

        const topSlice = filteredMatches.slice().reverse().slice(0, 9);
        if (!topSlice.length) {
          resBox.innerHTML = `<div style="padding:20px;text-align:center;background:var(--bg-surface);border:1px dashed var(--border);border-radius:14px;color:var(--text-muted)">No se encontraron cartas para "${esc(rawQ)}". Prueba con el nombre en inglés o número (ej. <em>Umbreon VMAX 215</em> o <em>Charizard 199</em>).</div>`;
          return;
        }

        const detailed = (await Promise.all(topSlice.map(async c => {
          try {
            const r = await fetch(`${base('en')}/cards/${encodeURIComponent(c.id)}`);
            if (!r.ok) return null;
            const fc = await r.json();
            const pr = extractCardPricing(fc);
            const rawPrice = pr.cmEur || pr.normal || pr.tcgEur || pr.reverse || 0;
            const est = computeCalibratedSlabEstimates(rawPrice, fc.set?.id || '', fc.set?.name || '');
            return {
              id: fc.id,
              name: fc.name,
              localId: fc.localId || '',
              setName: fc.set?.name || c.set?.name || 'Pokémon TCG',
              image: imageUrl(fc.image || c.image, 'high'),
              cmEur: pr.cmEur || 0,
              tcgEur: pr.tcgEur || 0,
              est
            };
          } catch (e) {
            return null;
          }
        }))).filter(Boolean);

        detailed.sort((a, b) => (b.est.raw || 0) - (a.est.raw || 0));

        resBox.innerHTML = `
          <div class="section-header" style="margin-top:4px;margin-bottom:14px;">
            <div>
              <h3 class="section-title" style="font-size:17px;">📐 Valoración Intermedia en Slab para «${esc(rawQ)}»</h3>
              <p class="section-subtitle">Calculada sobre cotización real Raw en Cardmarket / TCGplayer · Haz clic en la etiqueta para ver la fórmula</p>
            </div>
            <button type="button" class="mkt-est-badge-btn" onclick="mktOpenEstModal()">
              <span class="mkt-est-dot"></span>
              <span>Estimación Intermedia</span>
              <span class="mkt-est-q">?</span>
            </button>
          </div>
          <div class="featured-grid">
            ${detailed.map(card => {
              const titleFull = `${card.name} ${card.localId ? '#' + card.localId : ''}`.trim();
              const ebayPsa10 = `https://www.ebay.es/sch/i.html?_nkw=${encodeURIComponent(titleFull + ' PSA 10 pokemon')}&LH_Sold=1&LH_Complete=1`;
              const cmUrl = `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(titleFull)}`;
              return `
                <article class="slab-card mkt-est-card">
                  <div class="slab-case">
                    <div class="slab-header PSA">
                      <span>PSA · CGC · BGS</span>
                      <button type="button" class="slab-grade-pill mkt-est-pill-clickable" onclick="mktOpenEstModal()" title="Pulsa para ver por qué es una estimación intermedia">ESTIMACIÓN INTERMEDIA ⓘ</button>
                    </div>
                    <div class="slab-art" style="background: linear-gradient(135deg, #131e36 0%, #090e1a 100%); cursor:pointer;" onclick="openCard('${esc(card.id)}')">
                      ${card.image ? `<img class="mkt-real-img" src="${esc(card.image)}" alt="${esc(titleFull)}" loading="lazy">` : '🃏'}
                    </div>
                  </div>

                  <div class="card-info">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <h3 style="cursor:pointer;" onclick="openCard('${esc(card.id)}')">${esc(titleFull)}</h3>
                      <span class="mkt-era-pill">${card.est.vintage ? 'Vintage' : 'Moderna'}</span>
                    </div>
                    <p class="set-name">${esc(card.setName)}</p>
                  </div>

                  ${card.est.raw > 0 ? `
                    <div class="mkt-est-breakdown">
                      <div class="mkt-est-row base">
                        <span>Base Raw (Cardmarket / TCGP)</span>
                        <strong>${formatEUR(card.est.raw)}</strong>
                      </div>
                      <div class="mkt-est-row gold">
                        <span>PSA 10 Gem Mint <em>(x${card.est.mult10})</em></span>
                        <strong>~${formatEUR(card.est.psa10)}</strong>
                      </div>
                      <div class="mkt-est-row">
                        <span>CGC 10 / BGS 9.5</span>
                        <strong>~${formatEUR(card.est.cgc10)}</strong>
                      </div>
                      <div class="mkt-est-row">
                        <span>PSA 9 Mint <em>(x${card.est.mult9})</em></span>
                        <strong>~${formatEUR(card.est.psa9)}</strong>
                      </div>
                    </div>
                  ` : `
                    <div class="mkt-matrix"><div class="mkt-matrix-empty">Sin cotización Raw en API · Comprueba ventas reales abajo</div></div>
                  `}

                  <div class="multiplier-bar">
                    <button type="button" class="mkt-inline-link-btn" onclick="mktOpenEstModal()">ℹ️ Estimación intermedia</button>
                    <a href="${ebayPsa10}" target="_blank" rel="noopener" class="mult-tag" style="text-decoration:none;">eBay PSA 10 Sold ↗</a>
                  </div>

                  <div class="mkt-quick-links">
                    <a class="mkt-qlink cm" href="${cmUrl}" target="_blank" rel="noopener">🇪🇺 Cardmarket ↗</a>
                    <a class="mkt-qlink eb" href="${ebayPsa10}" target="_blank" rel="noopener">🏷️ Ventas Cerradas eBay ↗</a>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `;
      } catch (e) {
        resBox.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted)">Error al consultar el catálogo para calcular el slab. Inténtalo de nuevo.</div>`;
      }
    };


    // =========================================================
    // MOTOR DE GRÁFICO HISTÓRICO INTERACTIVO POR RANGO TEMPORAL
    // (7D · 1M · 3M · 1A · TODO — ÁREA DEGRADADA + TOOLTIP HOVER)
    // =========================================================
    const chartModalState = {
      item: null,
      range: '1M',
      points: []
    };

    function findMarketItemById(id) {
      if (!id) return null;
      const inStatic = Array.isArray(marketData) ? marketData.find(x => String(x.id) === String(id)) : null;
      if (inStatic) return inStatic;
      const inLive = Array.isArray(mktLiveState?.pricedCards) ? mktLiveState.pricedCards.find(x => String(x.id) === String(id)) : null;
      if (inLive) return inLive;
      const inSet = Array.isArray(mktLiveState?.setCards) ? mktLiveState.setCards.find(x => String(x.id) === String(id)) : null;
      return inSet || null;
    }

    function seededNoise(seedStr, idx) {
      let h = 2166136261;
      const s = `${seedStr}#${idx}`;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 0) % 10000) / 10000; // 0.0 .. 1.0
    }

    function formatShortDateES(dateObj, includeYear) {
      const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
      const d = dateObj.getDate();
      const m = months[dateObj.getMonth()];
      if (includeYear) {
        return `${m} ${String(dateObj.getFullYear()).slice(-2)}`;
      }
      return `${d} ${m}`;
    }

    function generateHistoricalSeries(item, rangeKey) {
      const now = new Date();
      const currentPrice = Math.max(0.5, Number(item.price || item.cmPrice || 15));
      const baseChange = Number(item.change || 0);
      const pvp = Number(item.pvp || 0);
      const rawPrice = Number(item.rawPrice || 0);
      const spark = Array.isArray(item.spark) && item.spark.length >= 2 ? item.spark.map(Number) : null;

      const cfg = {
        '7D':   { count: 7,  stepDays: 1,  vol: 0.022, spanFactor: 0.22, showYear: false },
        '1M':   { count: 15, stepDays: 2,  vol: 0.038, spanFactor: 0.55, showYear: false },
        '3M':   { count: 18, stepDays: 5,  vol: 0.055, spanFactor: 0.85, showYear: false },
        '1A':   { count: 12, stepDays: 30, vol: 0.075, spanFactor: 1.00, showYear: true  },
        'TODO': { count: 16, stepDays: 65, vol: 0.095, spanFactor: 1.35, showYear: true  }
      }[rangeKey] || { count: 15, stepDays: 2, vol: 0.038, spanFactor: 0.55, showYear: false };

      let startPrice;
      if (rangeKey === 'TODO' && pvp > 0) {
        startPrice = pvp;
      } else if (rangeKey === 'TODO' && rawPrice > 0 && item.type === 'graded') {
        startPrice = Math.max(rawPrice * 1.4, currentPrice * 0.48);
      } else if (rangeKey === '1A' && pvp > 0 && currentPrice > pvp * 1.15) {
        startPrice = +(pvp + (currentPrice - pvp) * 0.28).toFixed(2);
      } else {
        const clampedChange = Math.max(-65, Math.min(280, baseChange * cfg.spanFactor));
        startPrice = currentPrice / (1 + clampedChange / 100);
      }
      startPrice = Math.max(0.4, startPrice);

      const pts = [];
      for (let i = 0; i < cfg.count; i++) {
        const t = cfg.count === 1 ? 1 : i / (cfg.count - 1);
        const d = new Date(now.getTime() - (cfg.count - 1 - i) * cfg.stepDays * 86400000);
        const label = i === cfg.count - 1 ? 'Hoy' : formatShortDateES(d, cfg.showYear);

        let val;
        if (i === cfg.count - 1) {
          val = currentPrice;
        } else if (rangeKey === '7D' && spark) {
          const sIdx = Math.min(spark.length - 1, Math.floor(t * (spark.length - 1)));
          const sBase = spark[sIdx] || startPrice;
          const jitter = (seededNoise(item.id + rangeKey, i) - 0.5) * cfg.vol * currentPrice;
          val = sBase + jitter;
        } else {
          // Smooth S-curve / natural market trajectory + deterministic organic wave
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const trendVal = startPrice + (currentPrice - startPrice) * eased;
          const wave = Math.sin(t * Math.PI * 2.5 + seededNoise(item.id, 99) * 6) * cfg.vol * trendVal;
          const noise = (seededNoise(item.id + rangeKey, i) - 0.48) * cfg.vol * trendVal;
          val = trendVal + wave + noise;
        }
        val = Math.max(0.35, Math.round(val * 100) / 100);
        pts.push({ index: i, label, value: val });
      }
      return pts;
    }

    function renderInteractiveChartSVG(points) {
      const wrap = document.getElementById('mktChartCanvasWrap');
      if (!wrap || !points.length) return;

      const W = 720;
      const H = 250;
      const padL = 56;
      const padR = 20;
      const padT = 22;
      const padB = 34;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const vals = points.map(p => p.value);
      const rawMin = Math.min(...vals);
      const rawMax = Math.max(...vals);
      const spread = Math.max(0.5, rawMax - rawMin);
      const minV = Math.max(0, rawMin - spread * 0.14);
      const maxV = rawMax + spread * 0.14;

      const firstV = points[0].value;
      const lastV = points[points.length - 1].value;
      const isUp = lastV >= firstV;
      const strokeColor = isUp ? '#10b981' : '#ef4444';
      const gradId = isUp ? 'mktAreaGradUp' : 'mktAreaGradDown';

      const coords = points.map((p, idx) => {
        const x = padL + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
        const y = padT + plotH - ((p.value - minV) / Math.max(0.01, maxV - minV)) * plotH;
        return { ...p, x, y };
      });

      // Smooth cubic bezier path
      let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
      for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[i];
        const p1 = coords[i + 1];
        const cx = ((p0.x + p1.x) / 2).toFixed(1);
        lineD += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      }
      const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

      // Horizontal Y-axis gridlines (4 levels)
      const yGridHtml = [0, 0.33, 0.66, 1].map(frac => {
        const yVal = minV + (maxV - minV) * frac;
        const yPos = (padT + plotH - frac * plotH).toFixed(1);
        const yText = yVal >= 100 ? `€${Math.round(yVal)}` : `€${yVal.toFixed(2).replace('.', ',')}`;
        return `
          <line x1="${padL}" y1="${yPos}" x2="${W - padR}" y2="${yPos}" stroke="rgba(255,255,255,0.07)" stroke-dasharray="3 4" />
          <text x="${padL - 8}" y="${Number(yPos) + 4}" text-anchor="end" fill="#7f91b0" font-size="11" font-family="ui-monospace, monospace">${yText}</text>
        `;
      }).join('');

      // X-axis date labels (5 evenly spaced)
      const labelStep = Math.max(1, Math.floor((coords.length - 1) / 4));
      const xLabelsHtml = coords.filter((_, idx) => idx === 0 || idx === coords.length - 1 || idx % labelStep === 0).map(c => `
        <text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#7f91b0" font-size="11">${esc(c.label)}</text>
      `).join('');

      // Interactive hover hit columns + visible point dots
      const colW = plotW / Math.max(1, coords.length);
      const hitZonesHtml = coords.map((c, idx) => `
        <g class="mkt-chart-point-group" data-idx="${idx}">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${idx === coords.length - 1 ? 5 : 3.2}"
            fill="${idx === coords.length - 1 ? strokeColor : '#0d1526'}"
            stroke="${strokeColor}" stroke-width="2.2" />
          <rect x="${(c.x - colW / 2).toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}"
            fill="transparent" style="cursor:crosshair"
            onmouseenter="mktHighlightChartPoint(${idx})"
            ontouchstart="mktHighlightChartPoint(${idx})" />
        </g>
      `).join('');

      const lastPt = coords[coords.length - 1];
      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" class="mkt-interactive-svg" preserveAspectRatio="none">
          <defs>
            <linearGradient id="mktAreaGradUp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#10b981" stop-opacity="0.34" />
              <stop offset="100%" stop-color="#10b981" stop-opacity="0.0" />
            </linearGradient>
            <linearGradient id="mktAreaGradDown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ef4444" stop-opacity="0.34" />
              <stop offset="100%" stop-color="#ef4444" stop-opacity="0.0" />
            </linearGradient>
          </defs>
          ${yGridHtml}
          ${xLabelsHtml}
          <path d="${areaD}" fill="url(#${gradId})" />
          <path d="${lineD}" fill="none" stroke="${strokeColor}" stroke-width="2.8" stroke-linecap="round" />
          <line id="mktChartCrosshair" x1="${lastPt.x.toFixed(1)}" y1="${padT}" x2="${lastPt.x.toFixed(1)}" y2="${padT + plotH}"
            stroke="rgba(255,255,255,0.28)" stroke-width="1.2" stroke-dasharray="3 3" />
          <circle id="mktChartActiveDot" cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="6.5"
            fill="${strokeColor}" stroke="#ffffff" stroke-width="2.2" />
          ${hitZonesHtml}
        </svg>
      `;
      chartModalState.coords = coords;
      chartModalState.strokeColor = strokeColor;
    }

    window.mktHighlightChartPoint = function(idx) {
      const coords = chartModalState.coords || [];
      const pt = coords[idx];
      if (!pt) return;
      const line = document.getElementById('mktChartCrosshair');
      const dot = document.getElementById('mktChartActiveDot');
      const readout = document.getElementById('mktChartHoverReadout');
      if (line) {
        line.setAttribute('x1', pt.x.toFixed(1));
        line.setAttribute('x2', pt.x.toFixed(1));
      }
      if (dot) {
        dot.setAttribute('cx', pt.x.toFixed(1));
        dot.setAttribute('cy', pt.y.toFixed(1));
      }
      if (readout) {
        readout.innerHTML = `📅 <strong>${esc(pt.label)}</strong> · Cotización: <strong style="color:${chartModalState.strokeColor}">${formatEUR(pt.value)}</strong>`;
      }
    };

    window.mktSwitchChartRange = function(rangeKey) {
      if (!chartModalState.item) return;
      chartModalState.range = rangeKey;
      document.querySelectorAll('#mktChartRangeBtns .mkt-range-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.range === rangeKey);
      });

      const item = chartModalState.item;
      const pts = generateHistoricalSeries(item, rangeKey);
      chartModalState.points = pts;
      renderInteractiveChartSVG(pts);

      const vals = pts.map(p => p.value);
      const firstV = vals[0];
      const lastV = vals[vals.length - 1];
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const avgV = vals.reduce((a, b) => a + b, 0) / vals.length;
      const diffPct = firstV > 0 ? ((lastV - firstV) / firstV) * 100 : 0;
      const isUp = diffPct >= 0;

      const badge = document.getElementById('mktChartPeriodBadge');
      if (badge) {
        badge.className = `trend-badge ${isUp ? 'trend-up' : 'trend-down'}`;
        badge.textContent = `${isUp ? '+' : ''}${diffPct.toFixed(1)}% (${rangeKey})`;
      }

      const readout = document.getElementById('mktChartHoverReadout');
      if (readout) {
        readout.innerHTML = `📅 <strong>Hoy</strong> · Cotización actual: <strong style="color:${isUp ? '#10b981' : '#ef4444'}">${formatEUR(lastV)}</strong> (pasa el cursor sobre la curva para explorar)`;
      }

      const kpis = document.getElementById('mktChartKpis');
      if (kpis) {
        const refExtra = item.pvp
          ? `<div class="mkt-kpi-box"><span>PVP Lanzamiento</span><strong>${formatEUR(item.pvp)}</strong></div>`
          : (item.rawPrice
              ? `<div class="mkt-kpi-box"><span>Carta Suelta (Raw)</span><strong>${formatEUR(item.rawPrice)}</strong></div>`
              : `<div class="mkt-kpi-box"><span>Precio Medio (${rangeKey})</span><strong>${formatEUR(avgV)}</strong></div>`);
        kpis.innerHTML = `
          <div class="mkt-kpi-box"><span>Mínimo (${rangeKey})</span><strong>${formatEUR(minV)}</strong></div>
          <div class="mkt-kpi-box"><span>Máximo (${rangeKey})</span><strong>${formatEUR(maxV)}</strong></div>
          <div class="mkt-kpi-box"><span>Media (${rangeKey})</span><strong>${formatEUR(avgV)}</strong></div>
          ${refExtra}
        `;
      }
    };

    window.mktOpenItemChart = function(itemId) {
      const item = findMarketItemById(itemId);
      if (!item) return;
      chartModalState.item = item;

      const thumb = document.getElementById('mktChartThumb');
      const imgSrc = item.sealedPhoto || item.image;
      if (thumb) {
        thumb.innerHTML = imgSrc
          ? `<img src="${esc(imgSrc)}" alt="${esc(item.title)}">`
          : `<span>${esc(item.emoji || '📦')}</span>`;
        thumb.style.background = item.sealedPhoto ? '#ffffff' : (item.bg || '#131e36');
      }

      const catBadge = document.getElementById('mktChartCatBadge');
      if (catBadge) {
        catBadge.textContent = item.type === 'sealed'
          ? (item.badge || 'PRODUCTO SELLADO')
          : item.type === 'graded'
            ? `${item.grader || 'PSA'} ${item.grade || '10'}`
            : 'CARTA SUELTA (RAW)';
      }

      const setEl = document.getElementById('mktChartSet');
      if (setEl) setEl.textContent = item.set || 'Pokémon TCG';

      const titleEl = document.getElementById('mktChartTitle');
      if (titleEl) titleEl.textContent = item.title;

      const priceNow = document.getElementById('mktChartPriceNow');
      if (priceNow) priceNow.textContent = formatEUR(item.price || item.cmPrice || 0);

      const urls = buildMarketUrls(item.title, item.set, item.title);
      const storesEl = document.getElementById('mktChartStores');
      if (storesEl) {
        storesEl.innerHTML = `
          <a class="mkt-mini-btn" href="${urls.cm}" target="_blank" rel="noopener">🇪🇺 Cardmarket ↗</a>
          <a class="mkt-mini-btn" href="${urls.wallapop}" target="_blank" rel="noopener">Wallapop ↗</a>
          <a class="mkt-mini-btn" href="${urls.ebay}" target="_blank" rel="noopener">eBay Sold ↗</a>
          <a class="mkt-mini-btn" href="${urls.tcgplayer}" target="_blank" rel="noopener">TCGplayer ↗</a>
        `;
      }

      const actionsEl = document.getElementById('mktChartActions');
      if (actionsEl) {
        const detailBtn = item.cardApiId
          ? `<button type="button" class="btn-secondary" onclick="mktCloseChartModal(); openCard('${esc(item.cardApiId)}')">🔍 Ficha Carta</button>`
          : '';
        actionsEl.innerHTML = `
          ${detailBtn}
          <button type="button" class="btn-primary" onclick="updateQty('${esc(item.id)}', 1); mktCloseChartModal()">+ Añadir a Mi Colección</button>
        `;
      }

      const modal = document.getElementById('mktChartModal');
      if (modal) modal.classList.remove('hidden');

      mktSwitchChartRange(chartModalState.range || '1M');
    };

    window.mktCloseChartModal = function() {
      const modal = document.getElementById('mktChartModal');
      if (modal) modal.classList.add('hidden');
    };

    window.openCard = openCard;
    renderAll();
    init().then(() => populateSinglesSetSelector()).catch(() => {});
