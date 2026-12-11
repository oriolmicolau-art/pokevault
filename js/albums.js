 function populateQuickAlbumSelect(){
  const sel=$('quickAlbumSelect');
  if(!sel)return;
  const current=sel.value;
  const options=['<option value="">Selecciona cualquier colección para abrir su Guía ETB…</option>'];
  for(const era of state.eras){
   options.push(`<optgroup label="${esc(era.title)}">`);
   for(const s of era.sets){
    options.push(`<option value="${esc(s.id)}">${esc(s.name)} (${esc(setYear(era,s))})</option>`);
   }
   options.push('</optgroup>');
  }
  sel.innerHTML=options.join('');
  if(current)sel.value=current;
 }

 async function renderAlbumsShelf(){
  $('albumsShelfSection').hidden=false;
  $('albumBookletSection').hidden=true;
  populateQuickAlbumSelect();

  const uniqueCards=Object.values(state.owned).filter(v=>v&&(v.normal||v.reverse)).length;
  const totalCopies=Object.values(state.owned).reduce((acc,v)=>acc+(v?.normal?(v.normalCount||1):0)+(v?.reverse?(v.reverseCount||1):0),0);
  $('kpiAlbumsCount').textContent=state.albums.length;
  $('kpiUniqueCards').textContent=uniqueCards;
  $('kpiTotalCopies').textContent=totalCopies;

  if(!state.albums.length){
   const suggestions=[['sv03.5','Pokémon 151'],['sv01','Escarlata y Púrpura'],['swsh7','Cielos Evolutivos'],['base1','Base Set'],['cel25','Celebraciones']];
   $('albumsShelfContainer').innerHTML=`<div class="albums-empty">
    <h3>Tu estantería de álbumes está vacía</h3>
    <p>Elige una colección en el selector superior o empieza con una de estas expansiones para abrir su <b>Guía para Jugadores (ETB)</b> completa con portada, índice y checklist.</p>
    <button class="add-album-btn" id="emptyExploreBtn">🔥 Explorar Colecciones y sets</button>
    <div class="quick-sets">
     ${suggestions.map(([sid,label])=>`<button type="button" class="quick-set-chip" data-quick-set="${esc(sid)}">＋ ${esc(label)}</button>`).join('')}
    </div>
   </div>`;
   $('emptyExploreBtn').onclick=()=>showPage('collections');
   $('albumsShelfContainer').querySelectorAll('[data-quick-set]').forEach(btn=>btn.addEventListener('click',()=>{
    ensureSetInAlbums(btn.dataset.quickSet);
    openAlbumBooklet(btn.dataset.quickSet);
   }));
   return;
  }

  $('albumsShelfContainer').innerHTML=`<div class="albums-shelf">${state.albums.map(sid=>{
   const s=state.sets.find(x=>x.id===sid)||{id:sid,name:sid.toUpperCase(),cardCount:{total:0}};
   const era=getEraForSet(s);
   const logo=getFallbackLogoForSet(era||{},s);
   const bg=curatedExpansionArt[String(sid).toLowerCase()]||era?.heroCard||'';
   const total=Number(s.cardCount?.total||0);
   const prefix=String(sid).toLowerCase()+'-';
   let ownedInSet=0;
   for(const [cid,val] of Object.entries(state.owned)){
    if((val?.setId===sid||cid.toLowerCase().startsWith(prefix))&&(val.normal||val.reverse))ownedInSet++;
   }
   const pct=total?Math.min(100,Math.round((ownedInSet/total)*100)):0;

   return `<article class="binder-card" style="--era-accent:${era?.accent||'#c8a355'}">
    <div class="binder-top" data-open-alb="${esc(sid)}">
     <div class="binder-spine"></div>
     <div class="binder-val-badge" data-binder-val="${esc(sid)}" title="Valor estimado de las cartas que tienes en este álbum">${fmtEur(computeCollectionStats().bySet[sid]||0)}</div>
     ${bg?`<img class="bg" src="${esc(bg)}" alt="" loading="lazy">`:''}
     ${logo?`<img class="logo" src="${esc(logo)}" alt="${esc(s.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><div class="binder-fallback-title" style="display:none">${esc(s.name)}</div>`:`<div class="binder-fallback-title">${esc(s.name)}</div>`}
     <div class="binder-etb-ribbon">Guía para Jugadores</div>
    </div>
    <div class="binder-body">
     <div>
      <h3>${esc(s.name)}</h3>
      <small>${esc(era?era.title:'Pokémon TCG')} · ${total?total+' cartas':'Guía ETB'}</small>
     </div>
     <div>
      <div class="binder-prog-row"><span>Completado</span><b>${ownedInSet}${total?' / '+total:''} (${pct}%)</b></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
     </div>
     <div class="binder-actions">
      <button type="button" class="binder-open" data-open-alb="${esc(sid)}">📖 Abrir Guía ETB</button>
      <button type="button" class="binder-del" data-del-alb="${esc(sid)}" title="Quitar de Mis álbumes">✕</button>
     </div>
    </div>
   </article>`;
  }).join('')}</div>`;

  $('albumsShelfContainer').querySelectorAll('[data-open-alb]').forEach(el=>el.addEventListener('click',()=>openAlbumBooklet(el.dataset.openAlb)));
  $('albumsShelfContainer').querySelectorAll('[data-del-alb]').forEach(btn=>btn.addEventListener('click',e=>{
   e.stopPropagation();
   state.albums=state.albums.filter(x=>x!==btn.dataset.delAlb);
   saveState();
   renderAlbumsShelf();
  }));
 }

 function updateAlbumProgress(){
  const set=state.albSelectedSet;if(!set)return;
  const total=state.albCards.length||Number(set.cardCount?.total||0);
  let completed=0,normalCnt=0,revCnt=0;
  for(const c of state.albCards){
   const entry=state.owned[c.id];
   if(entry?.normal)normalCnt++;
   if(entry?.reverse)revCnt++;
   if(entry&&(entry.normal||entry.reverse))completed++;
  }
  const pct=total?Math.round((completed/total)*100):0;
  $('pgProgressText').textContent=`${completed} / ${total} (${pct}%)`;
  $('pgProgressBar').style.width=`${pct}%`;
  $('pgNormalCount').textContent=`Normal: ${normalCnt}`;
  $('pgReverseCount').textContent=`Reverse Holo: ${revCnt}`;
  const albVal=computeCollectionStats().bySet[set.id]||0;
  if($('pgAlbumValue'))$('pgAlbumValue').textContent=fmtEur(albVal);
 }

 function getAlbumChasePicks(){
  const cardsWithImg=state.albCards.filter(c=>c.image);
  if(!cardsWithImg.length)return [];
  const official=Number(state.albSelectedSet?.cardCount?.official||0);
  const flagshipRegex=/\b(charizard|pikachu|mewtwo|rayquaza|lugia|umbreon|gengar|giratina|arceus|dialga|palkia|blaziken|gardevoir|lucario|greninja|eevee|sylveon|espeon|dragonite|gyarados|celebi|ho-oh|kyogre|groudon|darkrai|reshiram|zekrom|xerneas|yveltal|solgaleo|lunala|necrozma|zacian|zamazenta|eternatus|koraidon|miraidon|ogerpon|terapagos|blastoise|venusaur|alakazam|machamp|snorlax|zapdos|articuno|moltres)\b/i;

  const scored=cardsWithImg.map(c=>{
   const badge=cardRarityBadge(c,official,state.albSelectedSet);
   const isTrainer=/^(professor|boss|iono|lillie|marnie|cynthia|n|red|blue|misty|brock|erika|giovanni|team rocket|ultra ball|switch|energy|potion|stadium|pokégear|rare candy)/i.test(c.name||'');
   let score=0;
   if(badge?.ultra)score+=45;
   if(badge?.cls==='rar-sir'||badge?.cls==='rar-hyper'||badge?.cls==='rar-crown'||badge?.cls==='rar-rainbow')score+=35;
   if(badge?.cls==='rar-double'||badge?.cls==='rar-holo'||badge?.cls==='rar-shiny')score+=25;
   if(flagshipRegex.test(c.name||''))score+=40;
   if(isTrainer)score-=30;
   return {c,score};
  });

  scored.sort((a,b)=>b.score-a.score);
  const picks=[];
  for(const item of scored){
   if(!picks.some(p=>p.name===item.c.name))picks.push(item.c);
   if(picks.length>=3)break;
  }
  while(picks.length<3&&cardsWithImg.length){
   const fallback=cardsWithImg[Math.floor((picks.length*cardsWithImg.length)/3)];
   if(fallback&&!picks.some(p=>p.id===fallback.id))picks.push(fallback);
   else break;
  }
  return picks;
 }

 async function openAlbumBooklet(id,options={}){
  const set=state.sets.find(s=>s.id===id);if(!set)return;
  ensureSetInAlbums(id);
  if(!options.fromHistory)history.pushState({view:'album-set',set:id},'',`#albumes/${encodeURIComponent(id)}`);
  state.albSelectedSet=set;state.albPage=1;state.albFilter='all';
  document.querySelectorAll('#albFilterPills .pg-pill').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));
  $('albumsShelfSection').hidden=true;$('albumBookletSection').hidden=false;

  const era=getEraForSet(set);
  $('albCover').style.setProperty('--era-accent',era?.accent||'#d6b46c');
  const bgArt=curatedExpansionArt[String(id).toLowerCase()]||era?.heroCard||'';
  $('albCoverBg').src=bgArt;$('albCoverBg').style.display=bgArt?'block':'none';
  const subLabel=era?getExpansionLabel(era,set):'Pokémon TCG';
  $('albSelectedName').textContent=set.name;
  $('albSelectedMeta').textContent=`${subLabel} · ${dateText(set.releaseDate)} · ${set.cardCount?.total||'—'} cartas`;
  const logoSrc=getFallbackLogoForSet(era||{},set)||assetUrl(set.symbol,'png');
  $('albSelectedLogo').src=logoSrc;$('albSelectedLogo').style.display=logoSrc?'block':'none';
  $('albSelectedLogo').onerror=()=>{$('albSelectedLogo').style.display='none';};
  renderRarityLegend('albRarityLegend',set);

  $('albCardGrid').className='card-grid';
  $('albCardGrid').innerHTML='<div class="loading" style="grid-column:1/-1"><div class="spinner"></div>Preparando Guía para Jugadores…</div>';
  $('albCardCount').textContent='Cargando…';$('albCardPagination').innerHTML='';

  try{
   const {full,cards}=await fetchSetCardsWithFallback(id);
   if(full.cardCount)set.cardCount=full.cardCount;
   state.albCards=cards;
   const firstWithImg=cards.find(c=>c.image);
   if(firstWithImg&&!curatedExpansionArt[String(id).toLowerCase()]){
    $('albCoverBg').src=imageUrl(firstWithImg.image,'high');$('albCoverBg').style.display='block';
   }
   updateAlbumProgress();
   renderAlbumCards();
   enrichSetCardRarities(id,state.albCards,()=>{
    if(state.albSelectedSet?.id!==id)return;
    renderAlbumCards();
   });
  }catch(e){
   state.albCards=[];
   updateAlbumProgress();
   renderAlbumCards();
  }
  window.scrollTo({top:0,behavior:'smooth'});
 }

 function toggleCardOwned(cardId,variant,setId){
  const cur=state.owned[cardId]||{normal:false,reverse:false,setId:setId||state.albSelectedSet?.id||''};
  cur[variant]=!cur[variant];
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

 function renderVisualEtbSlot(c,official){
  const own=state.owned[c.id]||{};
  const isOwned=Boolean(own.normal||own.reverse);
  const badge=cardRarityBadge(c,official,state.albSelectedSet);
  const numStr=String(c.localId||'—').padStart(3,'0');
  return `<div class="etb-slot ${isOwned?'owned':''}" data-card="${esc(c.id)}">
   <div class="etb-slot-top">
    <span class="etb-slot-num">${esc(numStr)}</span>
    <button type="button" class="pg-ink-box ${own.normal?'checked':''}" data-check="normal" data-id="${esc(c.id)}" title="Marcar Normal (${esc(c.name)})">${own.normal?'✓':''}</button>
    <button type="button" class="pg-ink-box rev ${own.reverse?'checked':''}" data-check="reverse" data-id="${esc(c.id)}" title="Marcar Reverse Holo (${esc(c.name)})">${own.reverse?'✓':''}</button>
    <span class="pg-entry-rarity etb-slot-rar ${esc(badge.cls||'')}" title="${esc(badge.label)}">${esc(badge.sym)}</span>
   </div>
   <div class="etb-slot-name" title="${esc(c.name)}">${esc(c.name)}</div>
   <div class="etb-slot-art">
    ${c.image?`<img src="${esc(imageUrl(c.image,'low'))}" alt="${esc(c.name)}" loading="lazy" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(cardBackFallbackHtml(c))}')">`:cardBackFallbackHtml(c)}
    ${isOwned?'<span class="etb-owned-pill">✓ TENGO</span>':''}
   </div>
   <button type="button" class="etb-quick-own-btn" data-check="normal" data-id="${esc(c.id)}">${isOwned?'✓ En mi colección':'＋ Marcar que la tengo'}</button>
  </div>`;
 }

 function renderBookletEntry(c,official){
  const own=state.owned[c.id]||{};
  const isOwned=Boolean(own.normal||own.reverse);
  const isSecret=isCardUltraOrSecret(c,official);
  const badge=cardRarityBadge(c,official,state.albSelectedSet);
  const numStr=String(c.localId||'—').padStart(3,'0');
  return `<div class="pg-entry ${isOwned?'owned':''} ${isSecret?'secret':''}" data-card="${esc(c.id)}">
   <div class="pg-entry-checks">
    <button type="button" class="pg-ink-box ${own.normal?'checked':''}" data-check="normal" data-id="${esc(c.id)}" title="Marcar Normal (${esc(c.name)})">${own.normal?'✓':''}</button>
    <button type="button" class="pg-ink-box rev ${own.reverse?'checked':''}" data-check="reverse" data-id="${esc(c.id)}" title="Marcar Reverse Holo (${esc(c.name)})">${own.reverse?'✓':''}</button>
   </div>
   <span class="pg-entry-num">${esc(numStr)}</span>
   ${c.image?`<img class="pg-entry-thumb" src="${esc(imageUrl(c.image,'low'))}" alt="" loading="lazy" onerror="this.style.display='none'">`:''}
   <span class="pg-entry-name" title="${esc(c.name)}">${esc(c.name)}</span>
   <span class="pg-entry-rarity ${esc(badge.cls||'')}" title="${esc(badge.label)}">${esc(badge.sym)}</span>
  </div>`;
 }

 function renderAlbumCards(){
  const set=state.albSelectedSet;if(!set)return;
  const era=getEraForSet(set)||{title:'Pokémon TCG',accent:'#d8ab37',glow:'#2b5685',desc:'Una expansión llena de Pokémon increíbles y cartas coleccionables.'};
  const setName=set.name||'Álbum';
  const logoSrc=getFallbackLogoForSet(era,set)||assetUrl(set.symbol,'png');
  const chasePicks=getAlbumChasePicks();
  const coverHeroImg=chasePicks[0]?.image?imageUrl(chasePicks[0].image,'high'):(curatedExpansionArt[String(set.id).toLowerCase()]||era.heroCard||'');

  let list=[...state.albCards],q=$('albCardSearch').value.trim().toLowerCase();
  const official=Number(set.cardCount?.official||state.albCards.length||0);
  const hasFilter=Boolean(q)||state.albFilter!=='all';

  if(q)list=list.filter(c=>(c.name||'').toLowerCase().includes(q)||String(c.localId||'').toLowerCase().includes(q)||String(c.id||'').toLowerCase().includes(q));
  if(state.albFilter==='base')list=list.filter(c=>!isCardUltraOrSecret(c,official));
  else if(state.albFilter==='ultra')list=list.filter(c=>isCardUltraOrSecret(c,official));
  else if(state.albFilter==='owned')list=list.filter(c=>Boolean(state.owned[c.id]?.normal||state.owned[c.id]?.reverse));
  else if(state.albFilter==='missing')list=list.filter(c=>!(state.owned[c.id]?.normal||state.owned[c.id]?.reverse));

  if($('albCardSort').value==='az')list.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  else list.sort((a,b)=>String(a.localId||'').localeCompare(String(b.localId||''),undefined,{numeric:true}));

  // Si hay búsqueda o filtro activo, abre directamente la primera página 4x4
  if(hasFilter&&state.albView==='booklet'&&state.albPage===1){
   state.albPage=2;
  }

  const isVisualBooklet=state.albView==='booklet';
  const isCompactBooklet=state.albView==='compact';
  const chapterBar=$('etbChapterBar');
  const sidePrev=$('etbSidePrevBtn');
  const sideNext=$('etbSideNextBtn');

  if(isVisualBooklet){
   chapterBar.hidden=false;
   if(sidePrev)sidePrev.hidden=false;
   if(sideNext)sideNext.hidden=false;

   const cardsPerSpread=32; // 16 cartas por página (4x4) x 2 páginas
   const cardSpreads=Math.max(1,Math.ceil(list.length/cardsPerSpread));
   const totalSpreads=1+cardSpreads; // Pliego 1: Portada única, Pliegos 2+: Doble página 4x4
   state.albPage=Math.min(Math.max(1,state.albPage),totalSpreads);

   const activeChapter=state.albPage===1?0:1;
   document.querySelectorAll('#etbChapterTabs .etb-tab').forEach(t=>t.classList.toggle('active',Number(t.dataset.spread)===activeChapter));

   const isFirst=state.albPage<=1;
   const isLast=state.albPage>=totalSpreads;
   $('etbPrevSpreadBtn').disabled=isFirst;
   $('etbNextSpreadBtn').disabled=isLast;
   if(sidePrev)sidePrev.disabled=isFirst;
   if(sideNext)sideNext.disabled=isLast;

   $('etbSpreadIndicator').textContent=state.albPage===1?'Portada':`Págs. ${(state.albPage-2)*2+1}–${(state.albPage-2)*2+2} · 4×4`;
   $('albCardGrid').style.setProperty('--era-accent',era.accent||'#d8ab37');

   if(state.albPage===1){
    // PORTADA CERRADA A ESCALA DEL ÁLBUM CON FONDO ILUSTRADO PROPIO DE LA COLECCIÓN
    const totalCardsLabel=state.albCards.length||set.cardCount?.total||'—';
    const symSrc=assetUrl(set.symbol,'png');
    const centerCard=chasePicks[0]?.image?imageUrl(chasePicks[0].image,'high'):coverHeroImg;
    const leftCard=chasePicks[1]?.image?imageUrl(chasePicks[1].image,'high'):centerCard;
    const rightCard=chasePicks[2]?.image?imageUrl(chasePicks[2].image,'high'):centerCard;
    const muralCard=curatedExpansionArt[String(set.id).toLowerCase()]||centerCard||coverHeroImg;
    $('albCardGrid').className='pg-booklet-spread is-cover';
    $('albCardGrid').innerHTML=`
     <div class="pg-booklet-page etb-cover-page" data-jump-spread="2" title="Haz clic o pulsa › para abrir el álbum" style="--era-accent:${era.accent||'#d8ab37'};--era-glow:${era.glow||'#2b5685'}">
      ${muralCard?`<img class="etb-cover-mural" src="${esc(muralCard)}" alt="" onerror="this.style.display='none'">`:''}
      <div class="etb-cover-mural-tint"></div>
      <div class="etb-cover-spine"></div>
      <div class="etb-cover-frame"></div>
      <div class="etb-cover-foil"></div>
      <div class="etb-cover-stars"></div>
      <div class="etb-cover-rays"></div>
      ${symSrc?`<img class="etb-cover-watermark" src="${esc(symSrc)}" alt="" onerror="this.style.display='none'">`:''}
      <div class="etb-cover-era-tag">✦ ${esc(era.title)} · ${esc(totalCardsLabel)} CARTAS</div>
      <div class="etb-cover-art-wrap">
       <div class="etb-cover-aura"></div>
       ${centerCard?`<div class="etb-cover-fan">
        ${leftCard?`<img class="etb-fan-card left" src="${esc(leftCard)}" alt="">`:''}
        ${rightCard?`<img class="etb-fan-card right" src="${esc(rightCard)}" alt="">`:''}
        <img class="etb-fan-card center" src="${esc(centerCard)}" alt="${esc(setName)}">
       </div>`:''}
      </div>
      <div class="etb-cover-footer">
       <div class="etb-cover-logos">
        <div class="etb-tcg-pill">POKÉMON<small>Juego de Cartas Coleccionables</small></div>
        ${logoSrc?`<img class="etb-cover-set-logo" src="${esc(logoSrc)}" alt="${esc(setName)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><div class="etb-cover-set-title" style="display:none">${esc(setName)}</div>`:`<div class="etb-cover-set-title">${esc(setName)}</div>`}
       </div>
       <div class="etb-cover-hint">Haz clic en la portada o pulsa <b>›</b> para abrir</div>
       <div class="etb-cover-ribbon">ÁLBUM DE COLECCIÓN</div>
      </div>
     </div>`;
   }else{
    // PLIEGOS 2+: DOBLE PÁGINA 4x4 (16 cartas a la izquierda + 16 cartas a la derecha)
    $('albCardGrid').className='pg-booklet-spread';
    const cardSpreadIdx=state.albPage-2;
    const slice=list.slice(cardSpreadIdx*cardsPerSpread,(cardSpreadIdx+1)*cardsPerSpread);
    const leftItems=slice.slice(0,16);
    const rightItems=slice.slice(16,32);
    const leftPageNum=String(cardSpreadIdx*2+1).padStart(2,'0');
    const rightPageNum=String(cardSpreadIdx*2+2).padStart(2,'0');
    const leftRange=leftItems.length?`#${leftItems[0].localId||'1'} – #${leftItems[leftItems.length-1].localId||''}`:'Sin resultados';
    const rightRange=rightItems.length?`#${rightItems[0].localId||''} – #${rightItems[rightItems.length-1].localId||''}`:'Fin de colección';

    $('albCardGrid').innerHTML=`
     <div class="pg-booklet-page left">
      <div class="pg-page-header">
       <div class="pg-page-header-title"><span></span>Página ${leftPageNum} · ${esc(leftRange)}</div>
       <div class="pg-page-legend">4×4 · □ Normal · □ Rev</div>
      </div>
      ${leftItems.length?`<div class="etb-visual-grid">${leftItems.map(c=>renderVisualEtbSlot(c,official)).join('')}</div>`:`<div style="padding:36px 16px;text-align:center;color:#5f697a;font-size:12px">No hay cartas en este filtro.</div>`}
      <div class="etb-bottom-trim">
       <span>${esc(setName)}</span>
       <span class="etb-page-badge">${leftPageNum}</span>
      </div>
     </div>
     <div class="pg-booklet-page right">
      <div class="pg-page-header">
       <div class="pg-page-header-title"><span></span>Página ${rightPageNum} · ${esc(rightRange)}</div>
       <div class="pg-page-legend">Haz clic en ✓ para marcar</div>
      </div>
      ${rightItems.length?`<div class="etb-visual-grid">${rightItems.map(c=>renderVisualEtbSlot(c,official)).join('')}</div>`:`<div style="padding:36px 16px;text-align:center;color:#6c7687;font-size:11.5px">Fin de este pliego del álbum.</div>`}
      <div class="etb-bottom-trim">
       <span>Álbum 4×4</span>
       <span class="etb-page-badge">${rightPageNum}</span>
      </div>
     </div>`;
   }

   $('albCardPagination').innerHTML='';
   $('albCardCount').textContent=state.albPage===1?`${list.length} cartas · Portada`:`${list.length} cartas · Pliego ${state.albPage-1} de ${cardSpreads}`;
  }else if(isCompactBooklet){
   chapterBar.hidden=true;
   const perPage=120;
   const pages=Math.max(1,Math.ceil(list.length/perPage));
   state.albPage=Math.min(state.albPage,pages);
   if(sidePrev){sidePrev.hidden=pages<=1;sidePrev.disabled=state.albPage<=1;}
   if(sideNext){sideNext.hidden=pages<=1;sideNext.disabled=state.albPage>=pages;}
   const items=list.slice((state.albPage-1)*perPage,state.albPage*perPage);
   const half=Math.ceil(items.length/2);
   const leftItems=items.slice(0,half);
   const rightItems=items.slice(half);
   const leftPageNum=String((state.albPage-1)*2+1).padStart(2,'0');
   const rightPageNum=String((state.albPage-1)*2+2).padStart(2,'0');
   const leftRange=leftItems.length?`#${leftItems[0].localId||'1'} – #${leftItems[leftItems.length-1].localId||''}`:'';
   const rightRange=rightItems.length?`#${rightItems[0].localId||''} – #${rightItems[rightItems.length-1].localId||''}`:'Fin de lista';

   $('albCardGrid').className='pg-booklet-spread';
   $('albCardGrid').style.setProperty('--era-accent',era.accent||'#c8a355');
   $('albCardGrid').innerHTML=`
    <div class="pg-booklet-page left">
     <div class="pg-page-header">
      <div class="pg-page-header-title"><span></span>Checklist Compacta · ${esc(leftRange)}</div>
      <div class="pg-page-legend">□ Normal · □ Rev</div>
     </div>
     <div class="pg-page-cols">${leftItems.map(c=>renderBookletEntry(c,official)).join('')}</div>
     <div class="etb-bottom-trim"><span>${esc(setName)}</span><span class="etb-page-badge">${leftPageNum}</span></div>
    </div>
    <div class="pg-booklet-page right">
     <div class="pg-page-header">
      <div class="pg-page-header-title"><span></span>Checklist Compacta · ${esc(rightRange)}</div>
      <div class="pg-page-legend">Marca tus cartas</div>
     </div>
     <div class="pg-page-cols">${rightItems.length?rightItems.map(c=>renderBookletEntry(c,official)).join(''):'<div style="grid-column:1/-1;padding:24px;text-align:center;color:#7a8394;font-size:11px">Fin del listado.</div>'}</div>
     <div class="etb-bottom-trim"><span>Guía para Jugadores</span><span class="etb-page-badge">${rightPageNum}</span></div>
    </div>`;

   $('albCardPagination').innerHTML='';
   $('albCardCount').textContent=`${list.length} cartas · mostrando ${items.length}`;
  }else{
   chapterBar.hidden=true;
   const perPage=state.pageSize;
   const pages=Math.max(1,Math.ceil(list.length/perPage));
   state.albPage=Math.min(state.albPage,pages);
   if(sidePrev){sidePrev.hidden=pages<=1;sidePrev.disabled=state.albPage<=1;}
   if(sideNext){sideNext.hidden=pages<=1;sideNext.disabled=state.albPage>=pages;}
   const items=list.slice((state.albPage-1)*perPage,state.albPage*perPage);
   $('albCardGrid').className='card-grid';
   $('albCardGrid').innerHTML=items.length?items.map(c=>{
    const own=state.owned[c.id]||{};
    const isOwned=Boolean(own.normal||own.reverse);
    const badge=cardRarityBadge(c,official,state.albSelectedSet);
    return `<article class="pokemon-card ${isOwned?'owned':''}" data-card="${esc(c.id)}">
     ${c.image?`<img src="${esc(imageUrl(c.image,'low'))}" alt="${esc(c.name)}" loading="lazy" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(cardBackFallbackHtml(c))}')">`:cardBackFallbackHtml(c)}
     <h3>${esc(c.name)}</h3>
     <div class="card-number"><span>#${esc(c.localId||'')}</span><span class="rarity-pip ${esc(badge.cls||'')}" title="${esc(badge.label)}">${esc(badge.sym)}</span></div>
     <div class="etb-checks">
      <button type="button" class="etb-box ${own.normal?'checked':''}" data-check="normal" data-id="${esc(c.id)}"><i>${own.normal?'☑':'☐'}</i> Normal</button>
      <button type="button" class="etb-box rev ${own.reverse?'checked':''}" data-check="reverse" data-id="${esc(c.id)}"><i>${own.reverse?'☑':'☐'}</i> Reverse</button>
     </div>
    </article>`;
   }).join(''):'<div class="empty" style="grid-column:1/-1">No hay cartas que coincidan con este filtro.</div>';

   $('albCardPagination').innerHTML='';
   $('albCardCount').textContent=`${list.length} cartas · mostrando ${items.length}`;
  }

  $('albCardGrid').querySelectorAll('[data-jump-spread]').forEach(btn=>btn.addEventListener('click',()=>{
   state.albPage=Number(btn.dataset.jumpSpread)||1;
   renderAlbumCards();
   scrollBookletIntoView();
  }));
  $('albCardGrid').querySelectorAll('[data-check]').forEach(btn=>btn.addEventListener('click',e=>{
   e.stopPropagation();
   toggleCardOwned(btn.dataset.id,btn.dataset.check,state.albSelectedSet?.id);
  }));
  $('albCardGrid').querySelectorAll('[data-card]').forEach(el=>el.addEventListener('click',e=>{
   if(e.target.closest('[data-check]'))return;
   openCard(el.dataset.card,state.albSelectedSet);
  }));
 }

