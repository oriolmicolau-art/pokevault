 const $=id=>document.getElementById(id);
 const loadJson=(k,def)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v!==null?v:def;}catch(e){return def;}};
 const state={
  lang:'en',sets:[],series:[],eras:[],activeEra:null,
  selectedSet:null,cards:[],page:1,pageSize:48,catFilter:'all',
  eraSort:'newest',eraSpecial:false,initialized:false,
  albums:loadJson('pokevault:albums',[]),
  owned:loadJson('pokevault:owned',{}),
  prices:loadJson('pokevault:prices:v3',{}),
  priceSyncing:false,
  albSelectedSet:null,albCards:[],albPage:1,albView:'booklet',albFilter:'all'
 };

 const PRICE_TTL_MS=24*60*60*1000; // Actualización cada 24 horas
 const USD_TO_EUR=0.92;
 const fmtEur=val=>{
  const n=Number(val);
  if(!isFinite(n)||n<=0)return '€0,00';
  return '€'+n.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
 };

 function pickTcgVariantPrice(v){
  if(!v||typeof v!=='object')return {mid:0,low:0};
  const mid=Number(v.marketPrice||v.midPrice||v.directLowPrice||v.lowPrice||v.highPrice||0);
  const low=Number(v.lowPrice||v.directLowPrice||mid||0);
  return {mid,low};
 }

 function extractCardPricing(c){
  const cm=c?.pricing?.cardmarket||null;
  const tcg=c?.pricing?.tcgplayer||null;
  let normal=0,reverse=0,low=0,avg30=0,source='Cardmarket';
  let cmEur=0,cmLowEur=0,tcgEur=0,tcgUsd=0;

  if(cm&&typeof cm==='object'){
   const cmNormal=Number(cm.trend||cm.avg||cm.avg7||cm.avg30||cm.low||0);
   const cmHolo=Number(cm['trend-holo']||cm['avg-holo']||cm['avg7-holo']||cm['avg30-holo']||cm['low-holo']||0);
   cmEur=cmNormal||cmHolo;
   cmLowEur=Number(cm.low||cm['low-holo']||0);
   normal=cmEur;
   reverse=cmHolo||cmNormal;
   low=cmLowEur;
   avg30=Number(cm.avg30||cm['avg30-holo']||cm.avg7||cm['avg7-holo']||normal||0);
  }

  if(tcg&&typeof tcg==='object'){
   const variantKeys=Object.keys(tcg).filter(k=>tcg[k]&&typeof tcg[k]==='object');
   const priorityOrder=['normal','unlimited','holofoil','unlimited-holofoil','unlimitedHolofoil','1st-edition-holofoil','1stEditionHolofoil','1st-edition','1stEdition'];
   let chosenNormal={mid:0,low:0};
   for(const k of priorityOrder){
    if(tcg[k]){
     const p=pickTcgVariantPrice(tcg[k]);
     if(p.mid>0){chosenNormal=p;break;}
    }
   }
   if(!chosenNormal.mid){
    for(const k of variantKeys){
     if(/reverse/i.test(k))continue;
     const p=pickTcgVariantPrice(tcg[k]);
     if(p.mid>0){chosenNormal=p;break;}
    }
   }
   const revKey=variantKeys.find(k=>/reverse/i.test(k));
   const chosenRev=revKey?pickTcgVariantPrice(tcg[revKey]):{mid:0,low:0};

   if(chosenNormal.mid>0){
    tcgUsd=chosenNormal.mid;
    tcgEur=chosenNormal.mid*USD_TO_EUR;
   }

   if(!normal&&chosenNormal.mid>0){
    normal=tcgEur;
    low=(chosenNormal.low||chosenNormal.mid)*USD_TO_EUR;
    avg30=normal;
    source='TCGplayer (≈EUR)';
   }
   if(!reverse){
    reverse=(chosenRev.mid>0?chosenRev.mid*USD_TO_EUR:normal);
   }
  }

  if(!reverse&&normal)reverse=normal;
  return {
   normal:Math.round(normal*100)/100,
   reverse:Math.round(reverse*100)/100,
   low:Math.round(low*100)/100,
   avg30:Math.round(avg30*100)/100,
   cmEur:Math.round(cmEur*100)/100,
   cmLowEur:Math.round(cmLowEur*100)/100,
   tcgEur:Math.round(tcgEur*100)/100,
   tcgUsd:Math.round(tcgUsd*100)/100,
   name:c?.name||'',
   setId:c?.set?.id||'',
   source,
   updatedAt:Date.now()
  };
 }

 async function fetchFallbackCardPrice(cardObj){
  const name=String(cardObj?.name||'').trim();
  const localId=String(cardObj?.localId||'').replace(/^0+/,'').trim();
  if(!name)return null;

  // 1. Buscar otras ediciones de la misma carta en TCGdex que ya tengan precio de Cardmarket
  try{
   const res=await fetch(`${base('en')}/cards?name=${encodeURIComponent(name)}`);
   if(res.ok){
    const list=await res.json();
    if(Array.isArray(list)&&list.length){
     const exactMatches=list.filter(x=>String(x.name||'').toLowerCase()===name.toLowerCase()&&x.id!==cardObj?.id);
     const pool=(exactMatches.length?exactMatches:list.filter(x=>x.id!==cardObj?.id)).slice(-6).reverse();
     for(const candidate of pool){
      const cRes=await fetch(`${base('en')}/cards/${encodeURIComponent(candidate.id)}`);
      if(!cRes.ok)continue;
      const cData=await cRes.json();
      const parsed=extractCardPricing(cData);
      if(parsed.normal>0){
       parsed.name=cardObj?.name||parsed.name;
       parsed.setId=cardObj?.set?.id||parsed.setId;
       parsed.source=parsed.source+' (ref.)';
       return parsed;
      }
     }
    }
   }
  }catch(e){}

  // 2. Respaldo secundario en Pokémon TCG API (primero con número, luego solo por nombre)
  try{
   const cleanName=name.replace(/"/g,'');
   const queries=localId?[ `name:"${cleanName}" number:"${localId}"`, `name:"${cleanName}"` ]:[ `name:"${cleanName}"` ];
   for(const q of queries){
    const res=await fetch(`https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(q)}&pageSize=5`);
    if(!res.ok)continue;
    const json=await res.json();
    const candidates=Array.isArray(json?.data)?json.data:[];
    for(const item of candidates){
     const cm=item?.cardmarket?.prices;
     if(cm&&(cm.trendPrice||cm.averageSellPrice||cm.lowPrice)){
      const n=Number(cm.trendPrice||cm.averageSellPrice||cm.lowPrice||0);
      const r=Number(cm.reverseHoloTrend||cm.reverseHoloSell||n||0);
      if(n>0){
       return {
        normal:Math.round(n*100)/100,
        reverse:Math.round((r||n)*100)/100,
        low:Math.round(Number(cm.lowPrice||n)*100)/100,
        avg30:Math.round(Number(cm.avg30||cm.averageSellPrice||n)*100)/100,
        name:cardObj?.name||item.name||'',
        setId:cardObj?.set?.id||'',
        source:'Cardmarket',
        updatedAt:Date.now()
       };
      }
     }
     const tcg=item?.tcgplayer?.prices;
     if(tcg&&typeof tcg==='object'){
      const firstVar=tcg.holofoil||tcg.normal||tcg.unlimitedHolofoil||tcg['1stEditionHolofoil']||Object.values(tcg)[0];
      const revVar=tcg.reverseHolofoil;
      const usd=Number(firstVar?.market||firstVar?.mid||firstVar?.low||0);
      if(usd>0){
       const n=usd*USD_TO_EUR;
       const r=revVar?Number(revVar.market||revVar.mid||usd)*USD_TO_EUR:n;
       return {
        normal:Math.round(n*100)/100,
        reverse:Math.round(r*100)/100,
        low:Math.round(Number(firstVar?.low||usd)*USD_TO_EUR*100)/100,
        avg30:Math.round(n*100)/100,
        name:cardObj?.name||item.name||'',
        setId:cardObj?.set?.id||'',
        source:'TCGplayer (≈EUR)',
        updatedAt:Date.now()
       };
      }
     }
    }
   }
  }catch(e){}
  return null;
 }

 function savePrices(){
  if(window.VaultDB&&typeof window.VaultDB.set==='function'){
   window.VaultDB.set('pokevault:prices:v3',state.prices);
  }
  try{localStorage.setItem('pokevault:prices:v3',JSON.stringify(state.prices));}catch(e){}
 }

 (async function hydratePricesFromVaultDB(){
  if(window.VaultDB&&typeof window.VaultDB.get==='function'){
   const dbPrices=await window.VaultDB.get('pokevault:prices:v3',null);
   if(dbPrices&&typeof dbPrices==='object'&&Object.keys(dbPrices).length>Object.keys(state.prices||{}).length){
    state.prices=dbPrices;
    if(typeof refreshAllValueDisplays==='function')refreshAllValueDisplays();
   }
  }
 })();

 async function ensureCardPrice(cardId,force=false){
  if(!cardId)return null;
  const cached=state.prices[cardId];
  if(!force&&cached&&cached.normal>0&&(Date.now()-(cached.updatedAt||0)<PRICE_TTL_MS))return cached;
  try{
   const res=await fetch(`${base('en')}/cards/${encodeURIComponent(cardId)}`);
   let data=null;
   if(res.ok)data=await res.json();
   else{
    const localCard=state.albCards.find(x=>x.id===cardId)||state.cards.find(x=>x.id===cardId);
    if(localCard)data={id:cardId,name:localCard.name,localId:localCard.localId,set:{id:localCard.set?.id||cardId.split('-')[0]}};
   }
   if(!data)return cached||null;
   let parsed=extractCardPricing(data);
   if(!parsed.normal){
    const fb=await fetchFallbackCardPrice(data);
    if(fb&&fb.normal>0)parsed=fb;
   }
   if(cached?.setId&&!parsed.setId)parsed.setId=cached.setId;
   // No reemplazar una cotización válida por un resultado vacío/pendiente.
   const previous=state.prices[cardId]||cached||{};
   const hasAnyPrice=Number(parsed.normal||0)>0||Number(parsed.reverse||0)>0;
   if(!hasAnyPrice&&Number(previous.normal||0)>0){
    return previous;
   }
   parsed={...previous,...parsed,
    normal:Number(parsed.normal||previous.normal||0),
    reverse:Number(parsed.reverse||previous.reverse||parsed.normal||previous.normal||0),
    setId:parsed.setId||previous.setId||state.owned[cardId]?.setId||''
   };
   state.prices[cardId]=parsed;
   savePrices();
   refreshAllValueDisplays();
   return parsed;
  }catch(e){return cached||null;}
 }

 function computeCollectionStats(){
  let totalValue=0;
  const bySet={};
  let topCard={name:'',val:0};
  for(const [cid,own] of Object.entries(state.owned)){
   if(!own||(!own.normal&&!own.reverse))continue;
   const p=state.prices[cid]||{normal:0,reverse:0,name:''};
   const nQty=own.normal?(own.normalCount||1):0;
   const rQty=own.reverse?(own.reverseCount||1):0;
   const normalPrice=Number(p.normal||p.reverse||0);
   const reversePrice=Number(p.reverse||p.normal||0);
   const unitMax=Math.max(own.normal?normalPrice:0,own.reverse?reversePrice:0);
   if(unitMax>topCard.val){topCard={name:p.name||cid,val:unitMax};}
   const cardVal=(nQty*normalPrice)+(rQty*reversePrice);
   totalValue+=cardVal;
   const sid=own.setId||p.setId||cid.split('-')[0];
   if(sid)bySet[sid]=(bySet[sid]||0)+cardVal;
  }
  return {totalValue,bySet,topCard};
 }

 function refreshAllValueDisplays(){
  const {totalValue,bySet,topCard}=computeCollectionStats();
  if($('topbarTotalValue'))$('topbarTotalValue').textContent=fmtEur(totalValue);
  if($('homeTotalValue'))$('homeTotalValue').textContent=fmtEur(totalValue);
  if($('homePricesSummary'))$('homePricesSummary').textContent=`${fmtEur(totalValue)} · Top: ${topCard.val>0?`${topCard.name} ${fmtEur(topCard.val)}`:'—'}`;

  const ownedEntries=Object.entries(state.owned).filter(([,v])=>v&&(v.normal||v.reverse));
  const pricedCount=ownedEntries.filter(([cid])=>state.prices[cid]&&(Date.now()-(state.prices[cid].updatedAt||0)<PRICE_TTL_MS)).length;
  if($('homePriceStatus')){
   $('homePriceStatus').textContent=ownedEntries.length?`${pricedCount}/${ownedEntries.length} cotizadas hoy`:'Actualización diaria';
  }
  if($('homeTopCardPill')){
   $('homeTopCardPill').innerHTML=topCard.val>0
    ?`<span>💎 Top carta: <b style="color:#eef4ff;font-family:Inter,sans-serif">${esc(topCard.name)}</b></span><b>${fmtEur(topCard.val)}</b>`
    :`<span>💎 Carta más valiosa: marca cartas en tu álbum</span><b>€0,00</b>`;
  }
  let bestSetId='',bestSetVal=0;
  for(const [sid,val] of Object.entries(bySet)){
   if(val>bestSetVal){bestSetVal=val;bestSetId=sid;}
  }
  if($('homeTopAlbumVal'))$('homeTopAlbumVal').textContent=fmtEur(bestSetVal);
  if($('homeTopAlbumName')){
   const bestSet=state.sets.find(s=>s.id===bestSetId);
   $('homeTopAlbumName').textContent=bestSet?bestSet.name:(bestSetId?bestSetId.toUpperCase():'Sin álbumes aún');
  }
  if(!$('albumBookletSection').hidden&&state.albSelectedSet){
   const albVal=bySet[state.albSelectedSet.id]||0;
   if($('pgAlbumValue'))$('pgAlbumValue').textContent=fmtEur(albVal);
  }
  document.querySelectorAll('[data-binder-val]').forEach(el=>{
   const sid=el.dataset.binderVal;
   el.textContent=fmtEur(bySet[sid]||0);
  });
 }

 async function syncDailyOwnedPrices(force=false){
  if(state.priceSyncing)return;
  const ownedIds=Object.keys(state.owned).filter(cid=>state.owned[cid]&&(state.owned[cid].normal||state.owned[cid].reverse));
  const staleIds=ownedIds.filter(cid=>{
   const p=state.prices[cid];
   return force||!p||!(p.normal>0)||(Date.now()-(p.updatedAt||0)>=PRICE_TTL_MS);
  });
  refreshAllValueDisplays();
  if(!staleIds.length)return;
  state.priceSyncing=true;
  const btn=$('syncPricesBtn');
  if(btn){btn.classList.add('syncing');btn.textContent='↻ Actualizando…';}
  for(let i=0;i<staleIds.length;i+=4){
   const batch=staleIds.slice(i,i+4);
   await Promise.all(batch.map(cid=>ensureCardPrice(cid,force)));
  }
  state.priceSyncing=false;
  if(btn){btn.classList.remove('syncing');btn.textContent='● Hoy';}
  refreshAllValueDisplays();
 }

 function saveState(){
  try{
   localStorage.setItem('pokevault:albums',JSON.stringify(state.albums));
   localStorage.setItem('pokevault:owned',JSON.stringify(state.owned));
  }catch(e){}
  updateHomeAlbumStats();
  refreshAllValueDisplays();
  syncDailyOwnedPrices(false);
 }
 if($('syncPricesBtn'))$('syncPricesBtn').addEventListener('click',()=>syncDailyOwnedPrices(true));
 if($('homePricesLink'))$('homePricesLink').addEventListener('click',e=>{e.preventDefault();showPage('market');});
 // Recalcular y recuperar precios al iniciar, también para álbumes ya guardados.
 syncDailyOwnedPrices(false);

 function ensureSetInAlbums(setId){
  if(setId&&!state.albums.includes(setId)){
   state.albums.unshift(setId);
   saveState();
  }
 }

 function updateHomeAlbumStats(){
  const albumCount=state.albums.length;
  const uniqueCards=Object.values(state.owned).filter(v=>v&&(v.normal||v.reverse)).length;
  const albumStrong=document.querySelector('#album .album-info strong');
  const albumSmall=document.querySelector('#album .album-info small');
  if(albumStrong)albumStrong.textContent=`${albumCount} ${albumCount===1?'álbum':'álbumes'}`;
  if(albumSmall)albumSmall.textContent=uniqueCards?`${uniqueCards} ${uniqueCards===1?'carta marcada':'cartas marcadas'}`:'Añade sets para llevar su checklist';
  const copies=Object.values(state.owned).reduce((sum,v)=>sum+(v?.normal?(Number(v.normalCount)||1):0)+(v?.reverse?(Number(v.reverseCount)||1):0),0);
  if($('homeOwnedCards'))$('homeOwnedCards').textContent=uniqueCards.toLocaleString('es-ES');
  if($('homeAlbumCopies'))$('homeAlbumCopies').textContent=copies.toLocaleString('es-ES');
  if($('homeSetCount'))$('homeSetCount').textContent=(state.sets?.length||0).toLocaleString('es-ES');
  if($('homeEraCount'))$('homeEraCount').textContent=state.eras?.length?`${state.eras.length} eras`:'Todas las eras';
  if($('homeAlbumsSummary'))$('homeAlbumsSummary').textContent=`${albumCount.toLocaleString('es-ES')} ${albumCount===1?'álbum':'álbumes'} · ${uniqueCards.toLocaleString('es-ES')} ${uniqueCards===1?'carta':'cartas'} · ${copies.toLocaleString('es-ES')} ${copies===1?'copia':'copias'}`;
  if($('homeEmptyCta'))$('homeEmptyCta').hidden=copies>0;
  if($('homeCollectionsSummary'))$('homeCollectionsSummary').textContent=`${(state.sets?.length||0).toLocaleString('es-ES')} expansiones · ${state.eras?.length||0} eras disponibles`;
  if(typeof refreshAllValueDisplays==='function')refreshAllValueDisplays();
 }

 const base=(lang=state.lang)=>`https://api.tcgdex.net/v2/${lang}`;
 const CACHE_TTL=60*60*1000;
 function readCache(key){
  try{const item=JSON.parse(sessionStorage.getItem(key)||'null');if(item&&Date.now()-item.time<CACHE_TTL)return item.value;if(item)sessionStorage.removeItem(key);}catch(e){}
  return null;
 }
 function writeCache(key,value){try{sessionStorage.setItem(key,JSON.stringify({time:Date.now(),value}));}catch(e){}}
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const imageUrl=(url,size='high')=>url?`${url}/${size}.webp`:'';
 const assetUrl=(url,ext='png')=>{if(!url)return '';return /\.(png|webp|svg|jpg)$/i.test(url)?url:`${url}.${ext}`;};
 const dateText=d=>{if(!d)return '';const x=new Date(d+'T00:00:00');return isNaN(x)?d:x.toLocaleDateString('es-ES',{year:'numeric',month:'short'});};

 async function api(path){
  const cacheKey=`pokevault:${state.lang}:${path}`,cached=readCache(cacheKey);
  if(cached!==null)return cached;
  let response=await fetch(base()+path);
  if(!response.ok&&state.lang!=='en')response=await fetch(base('en')+path);
  if(!response.ok)throw new Error(`Error ${response.status}`);
  const data=await response.json();writeCache(cacheKey,data);return data;
 }
 function showError(target,msg){$(target).innerHTML=`<div class="error">⚠️ ${esc(msg)}<br><button class="back" onclick="location.reload()" style="margin-top:12px">Reintentar</button></div>`;}

