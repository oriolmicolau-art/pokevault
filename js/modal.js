 const TYPE_THEMES={
  Fire:{label:'Fuego',icon:'🔥',accent:'#f58b3c',glow:'rgba(245,115,42,.38)',gradStart:'#ffe59e',gradEnd:'#ea6c32',orbBg:'radial-gradient(circle at 35% 30%,#ff9e5e,#c83814)'},
  Water:{label:'Agua',icon:'💧',accent:'#46b8ff',glow:'rgba(56,178,255,.36)',gradStart:'#bae6fd',gradEnd:'#3898ec',orbBg:'radial-gradient(circle at 35% 30%,#7dd3fc,#0369a1)'},
  Grass:{label:'Planta',icon:'🌿',accent:'#4ade80',glow:'rgba(52,211,115,.34)',gradStart:'#bbf7d0',gradEnd:'#22c55e',orbBg:'radial-gradient(circle at 35% 30%,#86efac,#15803d)'},
  Lightning:{label:'Rayo',icon:'⚡',accent:'#facc15',glow:'rgba(250,204,21,.34)',gradStart:'#fef08a',gradEnd:'#eab308',orbBg:'radial-gradient(circle at 35% 30%,#fef08a,#ca8a04)'},
  Psychic:{label:'Psíquico',icon:'👁️',accent:'#c084fc',glow:'rgba(182,112,252,.36)',gradStart:'#f3e8ff',gradEnd:'#a855f7',orbBg:'radial-gradient(circle at 35% 30%,#e9d5ff,#7e22ce)'},
  Fighting:{label:'Lucha',icon:'✊',accent:'#ea7c48',glow:'rgba(218,108,56,.36)',gradStart:'#fed7aa',gradEnd:'#c2410c',orbBg:'radial-gradient(circle at 35% 30%,#fdba74,#9a3412)'},
  Darkness:{label:'Oscuridad',icon:'🌙',accent:'#6488b8',glow:'rgba(71,112,168,.38)',gradStart:'#cbd5e1',gradEnd:'#475569',orbBg:'radial-gradient(circle at 35% 30%,#64748b,#0f172a)'},
  Metal:{label:'Metálica',icon:'⚙️',accent:'#94a3b8',glow:'rgba(148,163,184,.34)',gradStart:'#f1f5f9',gradEnd:'#64748b',orbBg:'radial-gradient(circle at 35% 30%,#e2e8f0,#475569)'},
  Dragon:{label:'Dragón',icon:'🐉',accent:'#eab308',glow:'rgba(212,164,42,.36)',gradStart:'#fef08a',gradEnd:'#b45309',orbBg:'radial-gradient(circle at 35% 30%,#fde047,#854d0e)'},
  Fairy:{label:'Hada',icon:'✨',accent:'#f472b6',glow:'rgba(244,114,182,.35)',gradStart:'#fbcfe8',gradEnd:'#db2777',orbBg:'radial-gradient(circle at 35% 30%,#f9a8d4,#9d174d)'},
  Colorless:{label:'Incolora',icon:'✳️',accent:'#cbd5e1',glow:'rgba(203,213,225,.28)',gradStart:'#ffffff',gradEnd:'#94a3b8',orbBg:'radial-gradient(circle at 35% 30%,#f8fafc,#64748b)'}
 };
 const STAGE_LABELS={Basic:'Básico',Stage1:'Fase 1',Stage2:'Fase 2',VMAX:'VMAX',VSTAR:'VSTAR',GX:'GX',EX:'EX',MEGA:'Mega',Restored:'Restaurado',LevelUp:'Nivel X'};
 const CATEGORY_LABELS={Pokemon:'Pokémon',Trainer:'Entrenador',Energy:'Energía'};

 function getTypeTheme(typeName){
  return TYPE_THEMES[typeName]||TYPE_THEMES.Colorless;
 }

 function renderEnergyOrbs(costList){
  if(!Array.isArray(costList)||!costList.length)return '<span class="energy-orb" style="background:radial-gradient(circle at 35% 30%,#e2e8f0,#475569)" title="Sin coste">✦</span>';
  return costList.map(t=>{
   const th=getTypeTheme(t);
   return `<span class="energy-orb" style="background:${th.orbBg}" title="${esc(th.label)}">${th.icon}</span>`;
  }).join('');
 }

 function adjustCardCopyCount(cardId,variant,delta,setId){
  const cur=state.owned[cardId]||{normal:false,reverse:false,setId:setId||''};
  const countKey=variant==='normal'?'normalCount':'reverseCount';
  const currentCount=cur[variant]?(cur[countKey]||1):0;
  const nextCount=Math.max(0,currentCount+delta);
  if(nextCount===0){
   cur[variant]=false;
   delete cur[countKey];
  }else{
   cur[variant]=true;
   cur[countKey]=nextCount;
  }
  if(setId)cur.setId=setId;
  if(!cur.normal&&!cur.reverse)delete state.owned[cardId];
  else{
   state.owned[cardId]=cur;
   ensureCardPrice(cardId);
  }
  saveState();
  if(!$('albumBookletSection').hidden){
   updateAlbumProgress();
   renderAlbumCards();
  }
 }

 // Modal de ficha de carta
 async function openCard(id,contextSet=null){
  const modalBox=document.querySelector('#cardModal .modal-box');
  $('cardModal').classList.add('open');$('modalContent').innerHTML='<div class="loading"><div class="spinner"></div>Cargando ficha…</div>';
  try{
   const c=await api('/cards/'+encodeURIComponent(id));
   const localMatch=(state.albCards.find(x=>x.id===id)||state.cards.find(x=>x.id===id));
   if(c.rarity&&localMatch&&localMatch.rarity!==c.rarity){localMatch.rarity=c.rarity;}
   const img=imageUrl(c.image||localMatch?.image,'high');
   const setObj=c.set||contextSet||{};
   const setId=setObj.id||contextSet?.id||'';
   const fullSet=state.sets.find(s=>s.id===setId)||contextSet||setObj;
   const primaryType=Array.isArray(c.types)&&c.types.length?c.types[0]:'Colorless';
   const secondaryType=Array.isArray(c.types)&&c.types.length>1?c.types[1]:primaryType;
   const theme=getTypeTheme(primaryType);
   const theme2=getTypeTheme(secondaryType);
   if(modalBox){
    modalBox.style.setProperty('--type-accent',theme.accent);
    modalBox.style.setProperty('--type-glow',theme.glow);
    modalBox.style.setProperty('--type-glow-2',theme2.glow);
    modalBox.style.setProperty('--type-grad-start',theme.gradStart);
    modalBox.style.setProperty('--type-grad-end',theme.gradEnd);
   }

   let pricing=extractCardPricing(c);
   if(!pricing.normal){
    const fb=await fetchFallbackCardPrice(c);
    if(fb&&fb.normal>0)pricing=fb;
   }
   if(setId&&!pricing.setId)pricing.setId=setId;
   state.prices[id]=pricing;
   savePrices();
   refreshAllValueDisplays();

   const own=state.owned[id]||{};
   const normalCount=own.normal?(own.normalCount||1):0;
   const reverseCount=own.reverse?(own.reverseCount||1):0;
   const userCardTotal=(normalCount*(pricing.normal||0))+(reverseCount*(pricing.reverse||pricing.normal||0));

   const paddedNum=String(c.localId||'—').padStart(3,'0');
   const totalOfficial=fullSet?.cardCount?.official||fullSet?.cardCount?.total||'';
   const numDisplay=totalOfficial?`${paddedNum} / ${totalOfficial}`:paddedNum;
   const rarityBadge=cardRarityBadge(c,Number(fullSet?.cardCount?.official||0),fullSet);
   const setSymbol=assetUrl(fullSet?.symbol||setObj?.symbol,'png');
   const catLabel=CATEGORY_LABELS[c.category]||c.category||'Pokémon';
   const stageLabel=c.stage?(STAGE_LABELS[c.stage]||c.stage):'';
   const fullCategory=stageLabel?`${catLabel} — ${stageLabel}`:catLabel;
   const typeDisplay=Array.isArray(c.types)&&c.types.length
    ?c.types.map(t=>`${getTypeTheme(t).icon} ${getTypeTheme(t).label}`).join(' · ')
    :catLabel;

   const hasAbilities=Array.isArray(c.abilities)&&c.abilities.length>0;
   const hasAttacks=Array.isArray(c.attacks)&&c.attacks.length>0;
   const hasCombatStats=(Array.isArray(c.weaknesses)&&c.weaknesses.length)||(Array.isArray(c.resistances)&&c.resistances.length)||typeof c.retreat==='number';

   const weaknessHtml=Array.isArray(c.weaknesses)&&c.weaknesses.length
    ?c.weaknesses.map(w=>`${getTypeTheme(w.type).icon} <b>${esc(w.value||'×2')}</b>`).join(' ')
    :'<b>—</b>';
   const resistanceHtml=Array.isArray(c.resistances)&&c.resistances.length
    ?c.resistances.map(r=>`${getTypeTheme(r.type).icon} <b>${esc(r.value||'')}</b>`).join(' ')
    :'<b>-</b>';
   const retreatCount=typeof c.retreat==='number'?c.retreat:0;
   const retreatHtml=retreatCount>0
    ?Array.from({length:retreatCount},()=>'<span class="energy-orb" style="width:15px;height:15px;font-size:8px;background:radial-gradient(circle at 35% 30%,#e2e8f0,#475569)">★</span>').join('')
    :'<b>0</b>';

   $('modalContent').innerHTML=`<div class="detail">
    <div class="detail-art-col">
     <div class="detail-art-aura"></div>
     ${img?`<img src="${esc(img)}" alt="${esc(c.name)}" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(cardBackFallbackHtml(c))}')">`:cardBackFallbackHtml(c)}
    </div>
    <div class="detail-info">
     <div class="detail-set-pill">${theme.icon} ${esc((fullSet?.name||setObj?.name||'POKÉMON TCG').toUpperCase())} • EXPANSIÓN #${esc(paddedNum)}</div>
     <h2 class="detail-title">${esc(c.name)}</h2>
     <p class="detail-subtitle">Ficha de carta Pokémon TCG</p>

     <div class="detail-own-row">
      <div class="detail-own-pill ${own.normal?'active':''}" id="modalCheckNormal" role="button" tabindex="0">
       <div class="detail-own-top-line">
        <span class="detail-own-left">
         <span class="detail-own-box">${own.normal?'✓':''}</span>
         <span>Tengo Normal</span>
        </span>
        ${own.normal?`<span class="detail-copy-stepper" id="normalStepper">
         <button type="button" class="detail-copy-btn" data-delta="-1" data-var="normal" title="Quitar copia">−</button>
         <span class="detail-copy-count">${String(normalCount).padStart(2,'0')}</span>
         <button type="button" class="detail-copy-btn" data-delta="1" data-var="normal" title="Añadir copia">+</button>
        </span>`:''}
       </div>
       <div class="detail-own-sub-line">
        <span class="detail-var-label">Tendencia Normal</span>
        <span class="detail-var-price ${pricing.normal>0?'':'muted'}">${pricing.normal>0?fmtEur(pricing.normal):'Sin dato'}</span>
       </div>
      </div>
      <div class="detail-own-pill rev ${own.reverse?'active':''}" id="modalCheckRev" role="button" tabindex="0">
       <div class="detail-own-top-line">
        <span class="detail-own-left">
         <span class="detail-own-box">${own.reverse?'✓':''}</span>
         <span>Tengo Reverse Holo</span>
         <span class="detail-holo-chip" title="Acabado Reverse Holo"></span>
        </span>
        ${own.reverse?`<span class="detail-copy-stepper" id="reverseStepper">
         <button type="button" class="detail-copy-btn" data-delta="-1" data-var="reverse" title="Quitar copia">−</button>
         <span class="detail-copy-count">${String(reverseCount).padStart(2,'0')}</span>
         <button type="button" class="detail-copy-btn" data-delta="1" data-var="reverse" title="Añadir copia">+</button>
        </span>`:''}
       </div>
       <div class="detail-own-sub-line">
        <span class="detail-var-label">Tendencia Reverse</span>
        <span class="detail-var-price ${pricing.reverse>0?'':'muted'}">${pricing.reverse>0?fmtEur(pricing.reverse):'Sin dato'}</span>
       </div>
      </div>
     </div>

     <div class="detail-market-strip">
      <div class="detail-mkt-cell highlight"><small>Tendencia · ${esc(pricing.source)}</small><b>${pricing.normal>0?fmtEur(pricing.normal):'—'}</b></div>
      <div class="detail-mkt-cell"><small>Mínimo mercado</small><b>${pricing.low>0?fmtEur(pricing.low):'—'}</b></div>
      <div class="detail-mkt-cell"><small>Media 30 días</small><b>${pricing.avg30>0?fmtEur(pricing.avg30):'—'}</b></div>
      <div class="detail-mkt-cell gold"><small>Tus copias (${normalCount+reverseCount})</small><b>${fmtEur(userCardTotal)}</b></div>
     </div>
     <div style="display:flex;justify-content:flex-end;margin:-7px 0 11px">
      <a href="https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(c.name||'')}" target="_blank" rel="noopener" style="font-size:10.5px;color:#7cc4ff;text-decoration:none;font-weight:600">↗ Ver anuncios en Cardmarket</a>
     </div>

     <div class="detail-meta-grid">
      <div class="detail-meta-row-2">
       <div class="detail-card-box">
        <div style="min-width:0"><small>Expansión</small><b>${esc(fullSet?.name||setObj?.name||'—')}</b></div>
        ${setSymbol?`<img class="detail-set-sym" src="${esc(setSymbol)}" alt="" onerror="this.style.display='none'">`:''}
       </div>
       <div class="detail-card-box">
        <div><small>Número</small><b>${esc(numDisplay)}</b></div>
        <div class="detail-split-right"><small>Rareza</small><span class="detail-rar-inline">${esc(c.rarity||rarityBadge.label)} <span class="rarity-pip ${esc(rarityBadge.cls||'')}" style="font-size:9px;padding:1px 5px">${esc(rarityBadge.sym)}</span></span></div>
       </div>
      </div>

      ${(c.types?.length||c.hp)?`<div class="detail-meta-row-2">
       <div class="detail-card-box"><div><small>Tipo</small><b>${typeDisplay}</b></div></div>
       <div class="detail-card-box"><div><small>PS</small><b>${c.hp?`${esc(c.hp)} HP`:'—'}</b></div></div>
      </div>`:''}

      <div class="${c.regulationMark?'detail-meta-row-3':'detail-meta-row-2'}">
       <div class="detail-card-box"><div><small>Categoría</small><b>${esc(fullCategory)}</b></div></div>
       <div class="detail-card-box"><div><small>Artista</small><b>${esc(c.illustrator||'—')}</b></div></div>
       ${c.regulationMark?`<div class="detail-card-box"><div><small>Regulación</small><b>${esc(c.regulationMark)}</b></div></div>`:''}
      </div>
     </div>

     ${(hasAbilities||hasAttacks||hasCombatStats)?`
      <div class="detail-section-heading">${hasAbilities&&hasAttacks?'Habilidad y Ataques':hasAbilities?'Habilidad':hasAttacks?'Ataques':'Datos de combate'}</div>
      <div class="detail-combat-box">
       ${hasAbilities?c.abilities.map(ab=>`<div class="detail-ability-block">
        <div class="detail-ability-head">${theme.icon} <span>${esc(ab.type||'Habilidad')}: ${esc(ab.name)}</span></div>
        <p>${esc(ab.effect||'')}</p>
       </div>`).join(''):''}
       ${hasAttacks?c.attacks.map(a=>`<div class="detail-attack-item">
        <div class="detail-attack-head">
         <div class="detail-attack-left">
          <span class="detail-energy-costs">${renderEnergyOrbs(a.cost)}</span>
          <span class="detail-attack-name">${esc(a.name)}</span>
         </div>
         ${a.damage?`<span class="detail-attack-dmg">${esc(a.damage)}</span>`:''}
        </div>
        ${a.effect?`<p class="detail-attack-effect">${esc(a.effect)}</p>`:''}
       </div>`).join(''):''}
       ${hasCombatStats?`<div class="detail-combat-footer">
        <span class="detail-combat-stat">Debilidad: ${weaknessHtml}</span>
        <span class="detail-combat-stat">Resistencia: ${resistanceHtml}</span>
        <span class="detail-combat-stat">Coste de retirada: ${retreatHtml}</span>
       </div>`:''}
      </div>`:(c.description?`<div class="detail-combat-box"><div class="detail-attack-item"><p class="detail-attack-effect">${esc(c.description)}</p></div></div>`:'')}
    </div>
   </div>`;

   $('modalCheckNormal').onclick=e=>{
    if(e.target.closest('.detail-copy-btn'))return;
    if(setId)ensureSetInAlbums(setId);
    toggleCardOwned(id,'normal',setId);
    syncAlbumButtonState();
    openCard(id,contextSet);
   };
   $('modalCheckRev').onclick=e=>{
    if(e.target.closest('.detail-copy-btn'))return;
    if(setId)ensureSetInAlbums(setId);
    toggleCardOwned(id,'reverse',setId);
    syncAlbumButtonState();
    openCard(id,contextSet);
   };
   $('modalContent').querySelectorAll('.detail-copy-btn').forEach(btn=>btn.addEventListener('click',e=>{
    e.stopPropagation();
    if(setId)ensureSetInAlbums(setId);
    adjustCardCopyCount(id,btn.dataset.var,Number(btn.dataset.delta),setId);
    syncAlbumButtonState();
    openCard(id,contextSet);
   }));
  }catch(e){$('modalContent').innerHTML='<div class="error">No se ha podido cargar la ficha completa de esta carta.</div>';}
 }

 // =========================================================
