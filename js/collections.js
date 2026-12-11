 function getFallbackLogoForSet(era,s){
  if(s.logo)return assetUrl(s.logo,'png');
  const id=String(s.id||'').toLowerCase(),name=String(s.name||'').toLowerCase();
  if(name.includes('celebrations')||id.startsWith('cel25'))return 'https://assets.tcgdex.net/en/swsh/cel25/logo.png';
  if(name.includes('generations')||id==='g1')return 'https://assets.tcgdex.net/en/xy/g1/logo.png';
  if(id.endsWith('tg')){
   const parentId=id.replace(/tg$/,'');
   const parent=state.sets.find(x=>x.id.toLowerCase()===parentId);
   if(parent?.logo)return assetUrl(parent.logo,'png');
  }
  return '';
 }

 function isSpecial(s){
  const id=String(s?.id||'').toLowerCase(),name=String(s?.name||'').toLowerCase();
  return /\b(promo|celebrations|generations|30th|30 aniversario|mcdonald|pop|trainer kit|legendary collection|call of legends|pocket|shining|hidden fates|champion|crown zenith|paldean fates|prismatic|151|trainer gallery)\b/i.test(id+' '+name);
 }

 function getEraForSet(set){
  const id=String(set?.id||'').toLowerCase();
  const name=String(set?.name||'').toLowerCase();
  const seriesId=typeof set.serie==='object'?String(set.serie?.id||'').toLowerCase():String(set.serie||'').toLowerCase();
  const seriesName=typeof set.serie==='object'?String(set.serie?.name||'').toLowerCase():'';

  const specialMatch=eraDefinitions.filter(e=>e.ids).find(e=>
   e.ids.some(x=>id===x||id.startsWith(x)||seriesId===x)||
   e.names.some(x=>name.includes(x)||seriesName.includes(x))
  );
  if(specialMatch)return specialMatch;

  return eraDefinitions.filter(e=>!e.ids).find(e=>
   e.match.some(m=>seriesName.includes(m)||seriesId===m||seriesId.startsWith(m)||id.startsWith(m))
  )||null;
 }

 function eraSets(era){
  const found=state.sets.filter(s=>{
   const matched=getEraForSet(s);
   if(matched)return matched.id===era.id;
   // Cualquier set extra en TCGdex que no encaje en una era principal va a Colecciones Especiales (POP/Promos) para que no falte ninguno
   return era.id==='pop';
  });
  const fb=makeFallbackSets(era);
  if(!found.length)return fb;
  const merged=[...found];
  for(const item of fb){
   const itemId=item.id.toLowerCase();
   const itemName=item.name.toLowerCase().replace(/[^a-z0-9]/g,'');
   const exists=merged.some(f=>{
    const fId=String(f.id||'').toLowerCase();
    const fName=String(f.name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
    return fId===itemId || (itemName&&fName.includes(itemName));
   });
   if(!exists)merged.push(item);
  }
  return merged;
 }



 async function init(){
  if(state.initialized)return;
  $('eraGrid').innerHTML='<div class="loading"><div class="spinner"></div>Cargando las colecciones Pokémon…</div>';
  try{
   const [seriesList,setsList]=await Promise.all([api('/series').catch(()=>[]),api('/sets')]);
   state.series=Array.isArray(seriesList)?seriesList:[];
   state.sets=Array.isArray(setsList)?setsList:[];
   if(!state.sets.length)throw new Error('Catálogo vacío');
  }catch(err){
   state.series=[];
   state.sets=eraDefinitions.flatMap(era=>makeFallbackSets(era));
  }
  const orderedDefs=[...eraDefinitions].sort((a,b)=>a.order-b.order);
  state.eras=orderedDefs.map(era=>({...era,sets:eraSets(era)}));
  for(const era of state.eras){
   for(const s of era.sets){if(!state.sets.some(x=>x.id===s.id))state.sets.push(s);}
  }
  state.initialized=true;
  renderEras();
  if(typeof updateHomeAlbumStats==='function')updateHomeAlbumStats();
 }

 function renderEras(){
  $('eraGrid').innerHTML=eraGroups.map(grp=>{
   const groupEras=state.eras.filter(e=>e.group===grp.id);
   if(!groupEras.length)return '';
   const cardsHtml=groupEras.map(era=>{
    const count=era.sets.reduce((n,set)=>n+(set.cardCount?.total||0),0);
    const years=era.sets.map(set=>setYear(era,set)).filter(y=>/^\d{4}$/.test(y)).sort();
    const yearRange=years.length?(years[0]===years[years.length-1]?years[0]:`${years[years.length-1]}–${years[0]}`):era.year;
    const repSet=era.sets.find(s=>s.id===era.repSetId&&s.logo)||era.sets.find(s=>s.logo&&!/promo/i.test(s.name)&&!/p$/i.test(s.id))||era.sets.find(s=>s.logo);
    const logoSrc=repSet?.logo?assetUrl(repSet.logo,'png'):era.logoUrl;
    const bgCardSrc=era.heroCard||'';
    return `<article class="era-card" data-era="${esc(era.id)}" style="--era-accent:${era.accent};--era-glow:${era.glow}">
     <div class="era-art">
      ${bgCardSrc?`<img class="era-bg-card" src="${esc(bgCardSrc)}" alt="" loading="lazy" onerror="this.remove()">`:''}
      <div class="era-art-title">${esc(era.title)}</div>
      <div class="era-visual">
       ${logoSrc?`<img class="era-logo-img" src="${esc(logoSrc)}" alt="${esc(era.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><div class="era-placeholder" style="display:none">${esc(era.emoji||'✦')}</div>`:`<div class="era-placeholder">${esc(era.emoji||'✦')}</div>`}
      </div>
     </div>
     <div class="era-card-info"><p><span class="era-year-inline">AÑOS ${esc(yearRange)}</span><span class="era-meta-label">${count?count.toLocaleString('es-ES')+' cartas':era.sets.length+(era.sets.length===1?' expansión':' expansiones')} · ${esc(era.label)}</span></p></div>
    </article>`;
   }).join('');
   return `<section class="era-section" data-group="${esc(grp.id)}">
    <div class="era-section-header">
     <div class="era-section-header-left"><div class="era-section-badge">${esc(grp.icon)}</div><div><h3>${esc(grp.title)}</h3><small>${esc(grp.subtitle)}</small></div></div>
     <span class="era-section-range">${esc(grp.range)}</span>
    </div>
    <div class="era-grid">${cardsHtml}</div>
   </section>`;
  }).join('');
  $('eraGrid').querySelectorAll('.era-card').forEach(el=>el.addEventListener('click',()=>openEra(el.dataset.era)));
 }

 const artPalettes=[['#143b5b','#1b8caa','#10182f'],['#49244f','#b34d85','#15162d'],['#6a321e','#d28a36','#20172c'],['#173e36','#4c9c78','#101d2a'],['#3c285f','#8066c9','#11172e'],['#5b2630','#c15b50','#1d1727'],['#17445a','#3e83bd','#101b31'],['#4a3b1c','#b28b3c','#1c1b24']];
 function paletteForSet(s){let h=0;for(const c of String(s.id||s.name||''))h=(h*31+c.charCodeAt(0))>>>0;return artPalettes[h%artPalettes.length];}
 function setArtStyle(s){const p=paletteForSet(s);return `background-image:radial-gradient(ellipse at 20% 20%,${p[1]}99,transparent 60%),radial-gradient(ellipse at 85% 85%,${p[0]},transparent 65%),linear-gradient(135deg,${p[2]},${p[0]});`;}

 function attachExpBg(node,src){
  if(!node||!src||!node.isConnected||node.querySelector('.exp-bg-card'))return;
  const img=document.createElement('img');img.className='exp-bg-card';img.alt='';img.loading='lazy';img.src=src;img.onerror=()=>img.remove();node.prepend(img);
 }

 async function loadExpansionArtwork(era,sets){
  const batchSize=6;
  for(let i=0;i<sets.length;i+=batchSize){
   const slice=sets.slice(i,i+batchSize);
   await Promise.all(slice.map(async s=>{
    const node=document.getElementById(`exp-art-${s.id}`);
    if(!node||node.querySelector('.exp-bg-card'))return;
    const sid=String(s.id||'').toLowerCase();
    if(curatedExpansionArt[sid]){attachExpBg(node,curatedExpansionArt[sid]);return;}
    try{
     const full=await api('/sets/'+encodeURIComponent(s.id));
     const cardsWithImg=(full.cards||[]).filter(c=>c.image);
     if(cardsWithImg.length){
      const chosen=cardsWithImg[Math.min(cardsWithImg.length-1,Math.max(0,Math.floor(cardsWithImg.length*0.72)))]||cardsWithImg[0];
      attachExpBg(node,imageUrl(chosen.image,'high'));return;
     }
     const parentId=sid.replace(/(tg|c)$/,'');
     if(parentId&&parentId!==sid){
      const parentFull=await api('/sets/'+encodeURIComponent(parentId)).catch(()=>null);
      const pCards=(parentFull?.cards||[]).filter(c=>c.image);
      if(pCards.length){attachExpBg(node,imageUrl((pCards[Math.floor(pCards.length*0.7)]||pCards[0]).image,'high'));return;}
     }
     if(era?.heroCard)attachExpBg(node,era.heroCard);
    }catch(e){if(era?.heroCard)attachExpBg(node,era.heroCard);}
   }));
  }
 }

 function openEra(id,options={}){
  const era=state.eras.find(e=>e.id===id);if(!era)return;
  if(!options.fromHistory)history.pushState({view:'era',era:id},'',`#colecciones/${encodeURIComponent(id)}`);
  state.activeEra=era;state.eraSort='newest';state.eraSpecial=false;
  $('collectionsLanding').hidden=true;$('eraDetail').hidden=false;$('cardsSection').hidden=true;
  $('eraTitle').textContent=era.title.toUpperCase();
  const years=era.sets.map(s=>setYear(era,s)).filter(Boolean).sort(),total=era.sets.reduce((n,s)=>n+Number(s.cardCount?.total||0),0);
  const range=years.length?(years[0]===years[years.length-1]?years[0]:years[years.length-1]+' – '+years[0]):era.year;
  $('eraSubtitle').innerHTML=`<span>✧</span>${range}<b> • </b>${era.sets.length} ${era.sets.length===1?'expansión':'expansiones'}${total?`<b> • </b>${total.toLocaleString('es-ES')} cartas totales`:''}<span>✧</span>`;
  $('eraSearch').value='';$('eraSortMenu').hidden=true;
  document.querySelectorAll('#eraSortMenu [data-sort]').forEach(b=>b.classList.toggle('on',b.dataset.sort==='newest'));
  $('eraSpecialOnly').checked=false;
  renderEraSets();window.scrollTo({top:0,behavior:'smooth'});
 }

 function renderEraSets(){
  const era=state.activeEra;if(!era)return;
  const q=$('eraSearch').value.trim().toLowerCase();
  let list=era.sets.map((s,i)=>({s,i,year:setYear(era,s),n:Number(s.cardCount?.total||0)}));
  if(q)list=list.filter(x=>(x.s.name||'').toLowerCase().includes(q));
  if(state.eraSpecial)list=list.filter(x=>isSpecial(x.s));
  const dk=x=>x.s.releaseDate||(x.year+'-01-01');
  list.sort((a,b)=>state.eraSort==='cards'?(b.n-a.n||a.i-b.i):state.eraSort==='az'?a.s.name.localeCompare(b.s.name):state.eraSort==='oldest'?(dk(a).localeCompare(dk(b))||b.i-a.i):(dk(b).localeCompare(dk(a))||a.i-b.i));
  $('eraSetGrid').innerHTML=list.length?list.map(x=>{
   const s=x.s,logo=getFallbackLogoForSet(era,s),sym=assetUrl(s.symbol,'png'),label=getExpansionLabel(era,s),date=s.releaseDate?dateText(s.releaseDate):'',badgeSub=era.id==='anniv30'?label:(x.year||era.title);
   return `<article class="exp-card" tabindex="0" data-set="${esc(s.id)}" style="--era-accent:${era.accent}">
    <div class="exp-art" id="exp-art-${esc(s.id)}" style="${setArtStyle(s)}">
     <div class="exp-title">${esc(s.name)}</div>
     ${logo?`<img class="exp-logo" src="${esc(logo)}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex'"><div class="exp-emblem-fallback" style="display:none"><strong>${esc(s.name)}</strong><span>${esc(badgeSub)}</span></div>`:`<div class="exp-emblem-fallback"><strong>${esc(s.name)}</strong><span>${esc(badgeSub)}</span></div>`}
     <div class="exp-symbol">${sym?`<img src="${esc(sym)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'◉'}))">`:'<i>◉</i>'}</div>
    </div>
    <div class="exp-info"><span class="era-year-inline">${esc(x.year||era.year)}${date&&date!==String(x.year)?' · '+esc(date):''}</span><span>${x.n?x.n.toLocaleString('es-ES')+' cartas':'Ver cartas'} • ${esc(label)}</span></div>
   </article>`;
  }).join(''):'<div class="empty" style="grid-column:1/-1">No hay expansiones que coincidan con tu búsqueda.</div>';
  $('eraSetGrid').querySelectorAll('.exp-card').forEach(el=>{const go=()=>openSet(el.dataset.set);el.addEventListener('click',go);el.addEventListener('keydown',e=>{if(e.key==='Enter')go();});});
  loadExpansionArtwork(era,list.map(x=>x.s));
 }

 const RARITIES_BY_SCHEME={
  pocket:['One Diamond','Two Diamond','Three Diamond','Four Diamond','One Star','Two Star','Three Star','Crown'],
  sv_mega:['Common','Uncommon','Rare','Holo Rare','Double Rare','Ultra Rare','Illustration Rare','Special Illustration Rare','Hyper Rare','Mega Hyper Rare','Mega Attack Rare','Futuristic Rare','Pikachu Rare','ACE SPEC Rare','Shiny Rare','Shiny Ultra Rare','Black White Rare'],
  swsh:['Common','Uncommon','Rare','Holo Rare','Holo Rare V','Holo Rare VMAX','Holo Rare VSTAR','Ultra Rare','Secret Rare','Rare Rainbow','Full Art Trainer','Trainer Gallery Rare Holo','Radiant Rare','Amazing Rare','Shiny Rare','Shiny Ultra Rare','Classic Collection'],
  sm:['Common','Uncommon','Rare','Holo Rare','Rare Holo GX','Rare Prism Star','Ultra Rare','Secret Rare','Rare Rainbow','Rare Shiny','Rare Shiny GX'],
  xy_bw:['Common','Uncommon','Rare','Holo Rare','Rare Holo EX','Rare BREAK','Rare ACE','ACE SPEC Rare','Ultra Rare','Secret Rare'],
  classic_nintendo:['Common','Uncommon','Rare','Holo Rare','Rare Holo ex','Rare Holo LV.X','Rare PRIME','LEGEND','Ultra Rare','Secret Rare','Rare Shining'],
  wotc:['Common','Uncommon','Rare','Holo Rare','Secret Rare','Rare Shining']
 };

 const ERA_LEGEND_SCHEMES={
  pocket:{
   title:'✦ Rarezas · TCG Pocket:',
   items:[
    ['rar-common','◊','Común (1 Rombo)'],
    ['rar-uncommon','◊◊','Infrecuente (2 Rombos)'],
    ['rar-rare','◊◊◊','Rara (3 Rombos)'],
    ['rar-double','◊◊◊◊','Rara ex (4 Rombos)'],
    ['rar-ir','☆','1 Estrella (Arte Alt.)'],
    ['rar-sir','☆☆','2 Estrellas (Full Art/SAR)'],
    ['rar-hyper','☆☆☆','3 Estrellas (Inmersiva)'],
    ['rar-crown','👑','Corona Rara']
   ]
  },
  sv_mega:{
   title:'✦ Rarezas · Escarlata y Púrpura / Mega:',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara'],
    ['rar-double','★★','Rara Doble (ex)'],
    ['rar-acespec','★','ACE SPEC'],
    ['rar-ir','★','Rara Ilustración'],
    ['rar-silver','★★','Rara Ultra (Plata)'],
    ['rar-sir','★★','Ilustr. Especial (Oro)'],
    ['rar-hyper','★★★','Rara Híper (Gold)'],
    ['rar-shiny','✦','Variocolor']
   ]
  },
  swsh:{
   title:'✦ Rarezas · Espada y Escudo:',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara'],
    ['rar-holo','★H','Rara Holo'],
    ['rar-double','★V','Pokémon V'],
    ['rar-silver','★★','VMAX / VSTAR / Full Art'],
    ['rar-ir','★TG','Trainer / Galarian Gallery'],
    ['rar-rainbow','🌈','Secreta Arcoíris'],
    ['rar-hyper','★★★','Secreta Dorada'],
    ['rar-shiny','✦','Radiante / Variocolor']
   ]
  },
  sm:{
   title:'✦ Rarezas · Sol y Luna:',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara'],
    ['rar-holo','★H','Rara Holo'],
    ['rar-double','★GX','Pokémon-GX'],
    ['rar-prism','❖','Estrella Prisma'],
    ['rar-silver','★★','Full Art / Ultra Rara'],
    ['rar-rainbow','🌈','Secreta Arcoíris'],
    ['rar-hyper','★★★','Secreta Dorada'],
    ['rar-shiny','✦','Variocolor']
   ]
  },
  xy_bw:{
   title:'✦ Rarezas · XY / Negro y Blanco:',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara'],
    ['rar-holo','★H','Rara Holo'],
    ['rar-double','★EX','Pokémon-EX / BREAK'],
    ['rar-acespec','★','ACE SPEC'],
    ['rar-silver','★★','Full Art / Mega EX'],
    ['rar-hyper','★★★','Rara Secreta Dorada']
   ]
  },
  classic_nintendo:{
   title:'✦ Rarezas · EX / DP / Platinum / HGSS:',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara'],
    ['rar-holo','★H','Rara Holo'],
    ['rar-double','★ex','ex / PRIME / LV.X'],
    ['rar-silver','★★','LEGEND / Ultra Rara'],
    ['rar-shiny','✦✦','Gold Star (★) / Shiny'],
    ['rar-hyper','★★★','Secreta']
   ]
  },
  wotc:{
   title:'✦ Rarezas · Era Clásica (1999–2003):',
   items:[
    ['rar-common','●','Común'],
    ['rar-uncommon','◆','Infrecuente'],
    ['rar-rare','★','Rara (No Holo)'],
    ['rar-holo','★H','Rara Holo'],
    ['rar-shiny','✦✦','Shining / Crystal'],
    ['rar-hyper','★★★','Rara Secreta']
   ]
  }
 };

 function getLegendSchemeKey(setObj){
  const era=getEraForSet(setObj||{});
  const eid=era?.id||'';
  const sid=String(setObj?.id||'').toLowerCase();
  if(eid==='tcgp'||/^(a1|a2|p-a)/i.test(sid))return 'pocket';
  if(eid==='mega'||eid==='sv'||/^(sv|me)/i.test(sid))return 'sv_mega';
  if(eid==='swsh'||/^swsh|^cel25/i.test(sid))return 'swsh';
  if(eid==='sm'||/^sm/i.test(sid))return 'sm';
  if(eid==='xy'||eid==='bw'||/^(xy|bw|g1)/i.test(sid))return 'xy_bw';
  if(['ex','dp','platinum','hgss','col','pop','tk'].includes(eid))return 'classic_nintendo';
  if(['base','gym','neo','ecard','lc'].includes(eid))return 'wotc';
  return 'sv_mega';
 }

 function renderRarityLegend(targetId,setObj){
  const el=$(targetId);
  if(!el)return;
  const scheme=ERA_LEGEND_SCHEMES[getLegendSchemeKey(setObj)]||ERA_LEGEND_SCHEMES.sv_mega;
  el.innerHTML=`<span class="rarity-legend-title">${esc(scheme.title)}</span><div class="rarity-legend-items">${scheme.items.map(([cls,sym,label])=>`<span class="rl-item"><span class="rarity-pip ${esc(cls)}">${esc(sym)}</span> ${esc(label)}</span>`).join('')}</div>`;
 }

 // Rangos conocidos de cartas PRIME y Holo clásicos cuando la API solo devuelve "Rare"
 const HGSS_PRIME_RANGES={
  hgss1:[105,110],
  hgss2:[84,89],
  hgss3:[80,84],
  hgss4:[91,98]
 };
 const WOTC_HOLO_MAX={
  base1:16,base2:16,base3:15,base4:20,base5:17,
  gym1:19,gym2:20,
  neo1:19,neo2:17,neo3:14,neo4:16,
  ecard1:32
 };

 function refineCardBadgeByEraRules(c,baseBadge,officialCount,setObj){
  const sid=String(setObj?.id||c.set?.id||'').toLowerCase();
  const rawId=String(c.localId||'').trim();
  const num=parseInt(rawId.replace(/\D/g,''),10);
  const name=String(c.name||'');
  const scheme=getLegendSchemeKey(setObj);
  const isOverOfficial=officialCount>0&&!isNaN(num)&&num>officialCount;

  // 1. Subsets especiales por prefijo de número (todas las eras)
  if(/^TG\d+/i.test(rawId))return {sym:'★TG',label:'Trainer Gallery',cls:'rar-ir',ultra:true};
  if(/^GG\d+/i.test(rawId))return {sym:'★★',label:'Galarian Gallery',cls:'rar-sir',ultra:true};
  if(/^SV\d+/i.test(rawId))return / (ex|gx|v|vmax|vstar) /i.test(' '+name+' ')?{sym:'✦✦',label:'Ultra Rara Variocolor',cls:'rar-shiny',ultra:true}:{sym:'✦',label:'Rara Variocolor',cls:'rar-shiny',ultra:true};
  if(/^SH\d+/i.test(rawId)||/^SL\d+/i.test(rawId))return {sym:'✦✦',label:'Pokémon Variocolor Secreto',cls:'rar-shiny',ultra:true};
  if(/^H\d+/i.test(rawId))return {sym:'★H',label:'Rara Holo (e-Card)',cls:'rar-holo',ultra:true};
  if(/^RC\d+/i.test(rawId))return {sym:'★★',label:'Radiant Collection',cls:'rar-silver',ultra:true};

  // 2. Cartas identificables por título oficial en cartas antiguas y modernas
  if(/★|\bGold Star\b/i.test(name))return {sym:'✦✦',label:'Pokémon Estrella (Gold Star)',cls:'rar-shiny',ultra:true};
  if(/\bShining\b/i.test(name))return {sym:'✦✦',label:'Shining Pokémon',cls:'rar-shiny',ultra:true};
  if(/\bLEGEND\b/i.test(name))return {sym:'★★',label:'Carta LEGEND',cls:'rar-silver',ultra:true};
  if(/\bLV\.X\b/i.test(name))return {sym:'★LV.X',label:'Pokémon LV.X',cls:'rar-double',ultra:true};
  if(/\bBREAK\b/i.test(name))return {sym:'★BR',label:'Pokémon BREAK',cls:'rar-double',ultra:true};
  if(/◇|\bPrism\b/i.test(name))return {sym:'❖',label:'Estrella Prisma',cls:'rar-prism',ultra:true};

  // 3. Era Clásica (1999–2003): Shining/Crystal por encima del set oficial + Holo Rares clásicos
  if(scheme==='wotc'){
   if(isOverOfficial){
    if(sid==='base5')return {sym:'★★★',label:'Rara Secreta (Dark Raichu)',cls:'rar-hyper',ultra:true};
    return {sym:'✦✦',label:'Shining / Crystal Pokémon',cls:'rar-shiny',ultra:true};
   }
   if(baseBadge&&baseBadge.label==='Rara (No Holo)'&&!isNaN(num)&&WOTC_HOLO_MAX[sid]&&num<=WOTC_HOLO_MAX[sid]){
    return {sym:'★H',label:'Rara Holo',cls:'rar-holo',ultra:true};
   }
  }

  // 4. Era Clásica Nintendo (EX / DP / Platinum / HGSS)
  if(scheme==='classic_nintendo'){
   // En EX (ex1-ex16), los Pokémon-ex llevan " ex" en el nombre y TCGdex los guarda como Rare/Holo Rare
   if(/\bex\b/.test(name))return {sym:'★ex',label:'Pokémon-ex (Ultra Rara)',cls:'rar-double',ultra:true};
   // En HGSS, los Pokémon PRIME tienen rangos numéricos fijos si TCGdex no devolvió Rare PRIME
   if(HGSS_PRIME_RANGES[sid]&&!isNaN(num)){
    const [pMin,pMax]=HGSS_PRIME_RANGES[sid];
    if(num>=pMin&&num<=pMax)return {sym:'★PR',label:'Pokémon PRIME',cls:'rar-double',ultra:true};
   }
   // Alph Lithograph (ONE/TWO/THREE/FOUR) y secretas por encima del set oficial
   if(/^(ONE|TWO|THREE|FOUR)$/i.test(rawId)||isOverOfficial){
    return {sym:'★★★',label:'Rara Secreta / Ultra Rara',cls:'rar-hyper',ultra:true};
   }
  }

  // 5. BW / XY / SM / SWSH: distinguir Full Arts / Secretas / VMAX / GX / EX cuando TCGdex los agrupa
  if(scheme==='xy_bw'){
   if(/\b(M |Mega )?[A-Za-z0-9' .-]+-EX\b/i.test(name)||/\bEX\b/.test(name)){
    return isOverOfficial
     ?{sym:'★★',label:'Pokémon-EX Full Art',cls:'rar-silver',ultra:true}
     :{sym:'★EX',label:'Pokémon-EX',cls:'rar-double',ultra:false};
   }
   if(isOverOfficial)return {sym:'★★★',label:'Rara Secreta Dorada',cls:'rar-hyper',ultra:true};
  }

  if(scheme==='sm'){
   if(/-GX\b/i.test(name)||/\bGX\b/.test(name)){
    if(baseBadge?.cls==='rar-rainbow')return baseBadge;
    return isOverOfficial
     ?{sym:'★★',label:'Pokémon-GX Full Art',cls:'rar-silver',ultra:true}
     :{sym:'★GX',label:'Pokémon-GX',cls:'rar-double',ultra:false};
   }
   if(isOverOfficial&&baseBadge?.cls!=='rar-rainbow')return {sym:'★★★',label:'Rara Secreta',cls:'rar-hyper',ultra:true};
  }

  if(scheme==='swsh'){
   if(/\b(VMAX|VSTAR)\b/i.test(name)){
    if(baseBadge?.cls==='rar-rainbow')return baseBadge;
    return {sym:'★★',label:'Pokémon VMAX / VSTAR',cls:'rar-silver',ultra:true};
   }
   if(/\bV\b/.test(name)){
    return isOverOfficial
     ?{sym:'★★',label:'Pokémon V Full Art / Alt Art',cls:'rar-silver',ultra:true}
     :{sym:'★V',label:'Pokémon V',cls:'rar-double',ultra:false};
   }
   if(isOverOfficial&&baseBadge?.cls!=='rar-rainbow')return {sym:'★★★',label:'Rara Secreta',cls:'rar-hyper',ultra:true};
  }

  return baseBadge;
 }

 function mapOfficialRarityToBadge(rarityRaw,setObj){
  const r=String(rarityRaw||'').trim().toLowerCase();
  if(!r)return null;
  const scheme=getLegendSchemeKey(setObj);

  // Pokémon TCG Pocket
  if(r==='one diamond')return {sym:'◊',label:'Común (1 Rombo)',cls:'rar-common',ultra:false};
  if(r==='two diamond')return {sym:'◊◊',label:'Infrecuente (2 Rombos)',cls:'rar-uncommon',ultra:false};
  if(r==='three diamond')return {sym:'◊◊◊',label:'Rara (3 Rombos)',cls:'rar-rare',ultra:false};
  if(r==='four diamond')return {sym:'◊◊◊◊',label:'Rara ex (4 Rombos)',cls:'rar-double',ultra:true};
  if(r==='one star')return {sym:'☆',label:'1 Estrella (Arte Alternativo)',cls:'rar-ir',ultra:true};
  if(r==='two star')return {sym:'☆☆',label:'2 Estrellas (Full Art / SAR)',cls:'rar-sir',ultra:true};
  if(r==='three star')return {sym:'☆☆☆',label:'3 Estrellas (Inmersiva)',cls:'rar-hyper',ultra:true};
  if(r==='crown')return {sym:'👑',label:'Corona Rara',cls:'rar-crown',ultra:true};

  // Base comunes / infrecuentes / raras
  if(r==='common')return {sym:'●',label:'Común',cls:'rar-common',ultra:false};
  if(r==='uncommon')return {sym:'◆',label:'Infrecuente',cls:'rar-uncommon',ultra:false};
  if(r==='rare')return {sym:'★',label:scheme==='wotc'?'Rara (No Holo)':'Rara',cls:'rar-rare',ultra:false};
  if(r==='holo rare'||r==='rare holo'){
   if(scheme==='sv_mega')return {sym:'★',label:'Rara Holo',cls:'rar-rare',ultra:false};
   return {sym:'★H',label:'Rara Holo',cls:'rar-holo',ultra:scheme==='wotc'};
  }

  // Escarlata y Púrpura / Mega Evolution
  if(r==='double rare')return {sym:'★★',label:'Rara Doble (ex)',cls:'rar-double',ultra:false};
  if(r==='ace spec rare'||r==='rare ace')return {sym:'★',label:'ACE SPEC Rara',cls:'rar-acespec',ultra:true};
  if(r==='illustration rare')return {sym:'★',label:'Rara Ilustración (1 Estrella Dorada)',cls:'rar-ir',ultra:true};
  if(r==='special illustration rare')return {sym:'★★',label:'Rara Ilustración Especial (2 Estrellas Doradas)',cls:'rar-sir',ultra:true};
  if(r==='hyper rare'||r==='mega hyper rare'||r==='black white rare'||r==='futuristic rare')return {sym:'★★★',label:'Rara Híper (3 Estrellas Doradas)',cls:'rar-hyper',ultra:true};
  if(r==='mega attack rare'||r==='pikachu rare')return {sym:'★★',label:rarityRaw,cls:'rar-sir',ultra:true};

  // Espada y Escudo
  if(r==='holo rare v'||r==='rare holo v')return {sym:'★V',label:'Pokémon V',cls:'rar-double',ultra:false};
  if(r==='holo rare vmax'||r==='rare holo vmax')return {sym:'★★',label:'Pokémon VMAX',cls:'rar-silver',ultra:true};
  if(r==='holo rare vstar'||r==='rare holo vstar')return {sym:'★★',label:'Pokémon VSTAR',cls:'rar-silver',ultra:true};
  if(r==='trainer gallery rare holo')return {sym:'★TG',label:'Trainer Gallery',cls:'rar-ir',ultra:true};

  // Sol y Luna
  if(r==='rare holo gx')return {sym:'★GX',label:'Pokémon-GX',cls:'rar-double',ultra:false};
  if(r==='rare prism star')return {sym:'❖',label:'Estrella Prisma',cls:'rar-prism',ultra:true};

  // XY / BW / Clásicas Nintendo
  if(r==='rare holo ex')return {sym:scheme==='classic_nintendo'?'★ex':'★EX',label:scheme==='classic_nintendo'?'Pokémon-ex (Ultra Rara)':'Pokémon-EX',cls:'rar-double',ultra:scheme==='classic_nintendo'};
  if(r==='rare break')return {sym:'★BR',label:'Pokémon BREAK',cls:'rar-double',ultra:true};
  if(r==='rare holo lv.x')return {sym:'★LV.X',label:'Pokémon LV.X',cls:'rar-double',ultra:true};
  if(r==='rare prime')return {sym:'★PR',label:'Pokémon PRIME',cls:'rar-double',ultra:true};
  if(r==='legend')return {sym:'★★',label:'Carta LEGEND',cls:'rar-silver',ultra:true};

  // Ultra / Arcoíris / Secretas / Variocolor
  if(r==='ultra rare'||r==='full art trainer'||r==='classic collection')return {sym:'★★',label:r==='classic collection'?'Colección Clásica':'Rara Ultra / Full Art',cls:'rar-silver',ultra:true};
  if(r==='rare rainbow')return {sym:'🌈',label:'Rara Secreta Arcoíris',cls:'rar-rainbow',ultra:true};
  if(r==='secret rare'||r==='rare secret')return {sym:'★★★',label:'Rara Secreta',cls:'rar-hyper',ultra:true};
  if(r==='shiny rare'||r==='rare shiny'||r==='rare shining'||r==='radiant rare'||r==='amazing rare')return {sym:'✦',label:r==='rare shining'?'Shining Pokémon':r==='radiant rare'?'Pokémon Radiante':'Rara Variocolor',cls:'rar-shiny',ultra:true};
  if(r==='shiny ultra rare'||r==='rare shiny gx')return {sym:'✦✦',label:'Ultra Rara Variocolor',cls:'rar-shiny',ultra:true};
  if(r==='promo')return {sym:'★P',label:'Promocional',cls:'rar-promo',ultra:false};
  return {sym:'★',label:rarityRaw,cls:'rar-rare',ultra:false};
 }

 function inferFallbackRarityBadge(c,officialCount,setObj){
  const rawId=String(c.localId||'').trim();
  const num=parseInt(rawId.replace(/\D/g,''),10);
  const name=String(c.name||'');
  const activeSet=setObj||state.selectedSet||state.albSelectedSet||{};
  const scheme=getLegendSchemeKey(activeSet);

  if(officialCount>0&&!isNaN(num)&&num>officialCount){
   const over=num-officialCount;
   const isExOrMega=/\b(ex|gx|v|vmax|vstar|mega)\b/i.test(name);
   if(scheme==='sv_mega'){
    if(!isExOrMega&&over<=18)return {sym:'★',label:'Rara Ilustración (1 Estrella Dorada)',cls:'rar-ir',ultra:true};
    if(isExOrMega&&over<=26)return {sym:'★★',label:'Rara Ultra (2 Estrellas Plateadas)',cls:'rar-silver',ultra:true};
    if(over>26&&!isExOrMega)return {sym:'★★',label:'Rara Ilustración Especial (2 Estrellas Doradas)',cls:'rar-sir',ultra:true};
    return {sym:'★★★',label:'Rara Híper (3 Estrellas Doradas)',cls:'rar-hyper',ultra:true};
   }
   return isExOrMega?{sym:'★★',label:'Rara Ultra / Full Art',cls:'rar-silver',ultra:true}:{sym:'★★★',label:'Rara Secreta',cls:'rar-hyper',ultra:true};
  }

  if(/\b(vmax|vstar|legend)\b/i.test(name))return {sym:'★★',label:'Rara VMAX / VSTAR',cls:'rar-silver',ultra:true};
  if(/\bgx\b/i.test(name))return {sym:'★GX',label:'Pokémon-GX',cls:'rar-double',ultra:false};
  if(/\bv\b/i.test(name)&&scheme==='swsh')return {sym:'★V',label:'Pokémon V',cls:'rar-double',ultra:false};
  if(/\bex\b/i.test(name)){
   if(scheme==='sv_mega')return {sym:'★★',label:'Rara Doble (ex)',cls:'rar-double',ultra:false};
   if(scheme==='classic_nintendo')return {sym:'★ex',label:'Pokémon-ex (Ultra Rara)',cls:'rar-double',ultra:true};
   return {sym:'★EX',label:'Pokémon-EX',cls:'rar-double',ultra:false};
  }
  if(/\b(prime|lv\.x)\b/i.test(name))return {sym:'★PR',label:'PRIME / LV.X',cls:'rar-double',ultra:true};
  if(/\b(radiant|shining)\b/i.test(name))return {sym:'✦',label:'Shining / Radiante',cls:'rar-shiny',ultra:true};
  if(/\bprism\b/i.test(name))return {sym:'❖',label:'Estrella Prisma',cls:'rar-prism',ultra:true};
  return {sym:'●◆',label:'Set Base',cls:'rar-common',ultra:false};
 }

 function cardRarityBadge(c,officialCount,setObj){
  const targetSet=setObj||state.selectedSet||state.albSelectedSet;
  let badge=null;
  if(c&&c.rarity){
   badge=mapOfficialRarityToBadge(c.rarity,targetSet);
  }
  if(!badge)badge=inferFallbackRarityBadge(c,officialCount,targetSet);
  return refineCardBadgeByEraRules(c,badge,officialCount,targetSet);
 }

 function isCardUltraOrSecret(c,officialCount,setObj){
  return Boolean(cardRarityBadge(c,officialCount,setObj)?.ultra);
 }

 async function enrichSetCardRarities(setId,cards,onUpdated){
  if(!setId||!Array.isArray(cards)||!cards.length)return;
  const targetSet=state.sets.find(s=>s.id===setId)||state.selectedSet||state.albSelectedSet||{id:setId};
  const scheme=getLegendSchemeKey(targetSet);
  const raritiesToQuery=RARITIES_BY_SCHEME[scheme]||RARITIES_BY_SCHEME.sv_mega;
  const cacheKey=`pokevault:rarities:v3:${setId}`;
  let rarityMap=readCache(cacheKey);
  if(!rarityMap){
   rarityMap={};
   // Consultamos en pequeños lotes de 4 para evitar límites de tasa de TCGdex
   for(let i=0;i<raritiesToQuery.length;i+=4){
    const batch=raritiesToQuery.slice(i,i+4);
    await Promise.all(batch.map(async rar=>{
     try{
      const res=await fetch(`${base('en')}/cards?set=${encodeURIComponent(setId)}&rarity=${encodeURIComponent(rar)}`);
      if(!res.ok)return;
      const list=await res.json();
      if(Array.isArray(list)){
       for(const item of list){
        if(item&&item.id)rarityMap[item.id]=rar;
       }
      }
     }catch(e){}
    }));
   }
   if(Object.keys(rarityMap).length)writeCache(cacheKey,rarityMap);
  }
  let changed=false;
  for(const c of cards){
   if(rarityMap[c.id]&&c.rarity!==rarityMap[c.id]){
    c.rarity=rarityMap[c.id];
    changed=true;
   }
  }
  if(changed&&typeof onUpdated==='function')onUpdated();
 }

 function cardBackFallbackHtml(c){
  return `<div class="card-back-art"><b>${esc(c.name)}</b><small>#${esc(c.localId||'—')} · Sin escaneo en TCGdex</small></div>`;
 }

 async function fetchSetCardsWithFallback(id){
  const full=await api('/sets/'+encodeURIComponent(id));
  let cards=full.cards||[];
  if(cards.length&&cards.every(c=>!c.image)){
   const parentId=String(id).toLowerCase().replace(/(tg|c)$/,'');
   if(parentId&&parentId!==String(id).toLowerCase()){
    const parentSet=await api('/sets/'+encodeURIComponent(parentId)).catch(()=>null);
    if(parentSet?.cards?.length){
     const byLocal=new Map(parentSet.cards.filter(c=>c.image).map(c=>[String(c.localId||'').toLowerCase(),c.image]));
     const byName=new Map(parentSet.cards.filter(c=>c.image).map(c=>[String(c.name||'').toLowerCase(),c.image]));
     cards=cards.map(c=>({...c,image:c.image||byLocal.get(String(c.localId||'').toLowerCase())||byName.get(String(c.name||'').toLowerCase())||''}));
    }
   }
  }
  return {full,cards};
 }

 function syncAlbumButtonState(){
  const set=state.selectedSet;if(!set)return;
  const inAlbum=state.albums.includes(set.id);
  const btn=$('toggleAlbumSetBtn');
  btn.classList.toggle('added',inAlbum);
  btn.textContent=inAlbum?'✓ En Mis álbumes · Abrir Guía ETB →':'＋ Añadir set a Mis álbumes';
 }

 // =========================================================
 // SECCIÓN 1: COLECCIONES Y SETS (Catálogo Visual Limpio)
 // =========================================================
 async function openSet(id,options={}){
  const set=state.sets.find(s=>s.id===id);if(!set)return;
  if(!options.fromHistory)history.pushState({view:'set',era:state.activeEra?.id||'',set:id},'',`#colecciones/${encodeURIComponent(state.activeEra?.id||'')}/${encodeURIComponent(id)}`);
  state.selectedSet=set;state.page=1;state.catFilter='all';
  document.querySelectorAll('#catFilterPills .pg-pill').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));
  $('collectionsLanding').hidden=true;$('eraDetail').hidden=true;$('cardsSection').hidden=false;
  syncAlbumButtonState();

  const era=state.activeEra||getEraForSet(set);
  $('setCover').style.setProperty('--era-accent',era?.accent||'#d6b46c');
  const bgArt=curatedExpansionArt[String(id).toLowerCase()]||era?.heroCard||'';
  $('setCoverBg').src=bgArt;$('setCoverBg').style.display=bgArt?'block':'none';
  const subLabel=era?getExpansionLabel(era,set):'Pokémon TCG';
  $('selectedEraPill').textContent=`✦ ${era?era.title.toUpperCase():'POKÉMON TCG'}`;
  $('selectedName').textContent=set.name;
  $('selectedMeta').textContent=`${subLabel} · ${set.cardCount?.total||'—'} cartas catalogadas`;
  const logoSrc=getFallbackLogoForSet(era||{},set)||assetUrl(set.symbol,'png');
  $('selectedLogo').src=logoSrc;$('selectedLogo').style.display=logoSrc?'block':'none';
  $('selectedLogo').onerror=()=>{$('selectedLogo').style.display='none';};

  $('specCode').textContent=String(set.id||'').toUpperCase();
  $('specDate').textContent=dateText(set.releaseDate)||setYear(era||{},set)||'—';
  $('specBase').textContent=set.cardCount?.official?`${set.cardCount.official} cartas`:'—';
  $('specSecret').textContent='Calculando…';
  renderRarityLegend('catRarityLegend',set);

  $('cardGrid').innerHTML='<div class="loading" style="grid-column:1/-1"><div class="spinner"></div>Cargando catálogo de la expansión…</div>';
  $('cardCount').textContent='Cargando…';$('cardPagination').innerHTML='';

  try{
   const {full,cards}=await fetchSetCardsWithFallback(id);
   if(full.cardCount)set.cardCount=full.cardCount;
   state.cards=cards;
   const firstWithImg=cards.find(c=>c.image);
   if(firstWithImg&&!curatedExpansionArt[String(id).toLowerCase()]){
    $('setCoverBg').src=imageUrl(firstWithImg.image,'high');$('setCoverBg').style.display='block';
   }
   const official=Number(set.cardCount?.official||0);
   const secretCnt=cards.filter(c=>isCardUltraOrSecret(c,official)).length;
   const baseCnt=official||Math.max(0,cards.length-secretCnt);
   $('specBase').textContent=`${baseCnt} cartas`;
   $('specSecret').textContent=`${secretCnt} cartas`;
   $('selectedMeta').textContent=`${subLabel} · ${cards.length} cartas en total`;
   renderCatalogCards();
   enrichSetCardRarities(id,state.cards,()=>{
    if(state.selectedSet?.id!==id)return;
    const updatedSecret=state.cards.filter(c=>isCardUltraOrSecret(c,official)).length;
    const updatedBase=official||Math.max(0,state.cards.length-updatedSecret);
    $('specBase').textContent=`${updatedBase} cartas`;
    $('specSecret').textContent=`${updatedSecret} cartas`;
    renderCatalogCards();
   });
  }catch(e){
   state.cards=[];
   $('specSecret').textContent='—';
   if(set.fallback){
    $('cardGrid').innerHTML=`<div class="empty" style="grid-column:1/-1">✨ <b>${esc(set.name)} (${esc(setYear(era||{},set))})</b>: Esta expansión ya está catalogada en PokeVault y su lista de cartas se sincronizará automáticamente en cuanto TCGdex publique el escaneo completo.</div>`;
    $('cardCount').textContent='Pendiente de sincronización en TCGdex';
   }else{
    showError('cardGrid','No se han podido cargar las cartas de esta expansión.');
   }
  }
  window.scrollTo({top:0,behavior:'smooth'});
 }

 function renderCatalogCards(){
  let list=[...state.cards],q=$('cardSearch').value.trim().toLowerCase();
  const official=Number(state.selectedSet?.cardCount?.official||0);
  if(q)list=list.filter(c=>(c.name||'').toLowerCase().includes(q)||String(c.localId||'').toLowerCase().includes(q)||String(c.id||'').toLowerCase().includes(q));
  if(state.catFilter==='base')list=list.filter(c=>!isCardUltraOrSecret(c,official));
  else if(state.catFilter==='ultra')list=list.filter(c=>isCardUltraOrSecret(c,official));

  if($('cardSort').value==='az')list.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  else list.sort((a,b)=>String(a.localId||'').localeCompare(String(b.localId||''),undefined,{numeric:true}));

  const pages=Math.max(1,Math.ceil(list.length/state.pageSize));
  state.page=Math.min(state.page,pages);
  const items=list.slice((state.page-1)*state.pageSize,state.page*state.pageSize);

  $('cardGrid').innerHTML=items.length?items.map(c=>{
   const badge=cardRarityBadge(c,official,state.selectedSet);
   return `<article class="pokemon-card" data-card="${esc(c.id)}">
    ${c.image?`<img src="${esc(imageUrl(c.image,'low'))}" alt="${esc(c.name)}" loading="lazy" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(cardBackFallbackHtml(c))}')">`:cardBackFallbackHtml(c)}
    <h3>${esc(c.name)}</h3>
    <div class="card-number"><span>#${esc(c.localId||'')}</span><span class="rarity-pip ${esc(badge.cls||'')}" title="${esc(badge.label)}">${esc(badge.sym)}</span></div>
   </article>`;
  }).join(''):'<div class="empty" style="grid-column:1/-1">No hay cartas que coincidan con este filtro.</div>';

  $('cardGrid').querySelectorAll('[data-card]').forEach(el=>el.addEventListener('click',()=>openCard(el.dataset.card,state.selectedSet)));
  $('cardPagination').innerHTML=pages>1?`<button id="prevPage" ${state.page===1?'disabled':''}>← Página anterior</button><span>Página ${state.page} de ${pages}</span><button id="nextPage" ${state.page===pages?'disabled':''}>Página siguiente →</button>`:'';
  if($('prevPage'))$('prevPage').onclick=()=>{state.page--;renderCatalogCards();};
  if($('nextPage'))$('nextPage').onclick=()=>{state.page++;renderCatalogCards();};
  $('cardCount').textContent=`${list.length} cartas · mostrando ${items.length}`;
 }

 // =========================================================
