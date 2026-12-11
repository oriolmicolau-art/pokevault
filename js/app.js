 function setVisibleView(view){
  $('homePage').hidden=view!=='home';
  $('databasePage').hidden=view!=='collections';
  $('albumsPage').hidden=view!=='albums';
  $('marketPage').hidden=view!=='market';
  $('tradesPage').hidden=view!=='trades';
  $('newsPage').hidden=view!=='news';
  document.body.classList.toggle('database-mode',view==='collections');
  document.body.classList.toggle('albums-mode',view==='albums');
  document.body.classList.toggle('market-mode',view==='market');
  document.body.classList.toggle('trades-mode',view==='trades');
  document.body.classList.toggle('home-mode',view==='home');
  document.querySelectorAll('.nav a').forEach(a=>a.classList.remove('active'));
  if(view==='home')$('navHome').classList.add('active');
  else if(view==='collections')$('navSets').classList.add('active');
  else if(view==='albums')$('navAlbums').classList.add('active');
  else if(view==='market'&&$('navMarket'))$('navMarket').classList.add('active');
  else if(view==='trades')$('navTrades').classList.add('active');
  else if(view==='news')$('navNews').classList.add('active');
 }

 async function showPage(page,options={}){
  if(!options.fromHistory){
   const hash=page==='home'?'#inicio':page==='albums'?'#albumes':page==='market'?'#mercado':page==='trades'?'#intercambios':page==='news'?'#noticias':'#colecciones';
   history.pushState({view:page},'',hash);
  }
  setVisibleView(page);
  if(page==='collections'){
   await init();
   $('collectionsLanding').hidden=false;$('eraDetail').hidden=true;$('cardsSection').hidden=true;
  }else if(page==='albums'){
   await init();
   renderAlbumsShelf();
  }else if(page==='news'){
   if(window.PokeNews)window.PokeNews.mount($('newsPage'));
  }else if(page==='trades'){
   if(window.PokeTrades)await window.PokeTrades.mount($('tradesPage'));
  }else if(page==='market'){
   await init();
   if(options.presetTab&&typeof window.mktSwitchTab==='function'){
    window.mktSwitchTab(options.presetTab);
   }
   if(typeof renderAll==='function')renderAll();
  }
  window.scrollTo({top:0,behavior:'smooth'});
 }

 async function restoreFromHash(){
  const parts=decodeURIComponent(location.hash.replace(/^#/,'')).split('/');
  if(parts[0]==='mercado'||parts[0]==='precios'){
   setVisibleView('market');
   if(parts[1]==='sellado'&&typeof window.mktSwitchTab==='function')window.mktSwitchTab('sealed');
   else if(parts[1]==='gradeadas'&&typeof window.mktSwitchTab==='function')window.mktSwitchTab('graded');
   else if(parts[1]==='singles'&&typeof window.mktSwitchTab==='function')window.mktSwitchTab('singles');
   if(typeof renderAll==='function')renderAll();
   return;
  }
  if(parts[0]==='noticias'){
   setVisibleView('news');
   if(window.PokeNews)window.PokeNews.mount($('newsPage'));
   return;
  }
  if(parts[0]==='intercambios'){
   setVisibleView('trades');
   if(window.PokeTrades)await window.PokeTrades.mount($('tradesPage'));
   return;
  }
  if(parts[0]==='albumes'){
   setVisibleView('albums');
   await init();
   if(parts[1])await openAlbumBooklet(parts[1],{fromHistory:true});
   else renderAlbumsShelf();
   return;
  }
  if(parts[0]==='colecciones'){
   setVisibleView('collections');
   await init();
   const eraId=parts[1],setId=parts[2];
   if(!eraId||!state.eras.some(e=>e.id===eraId)){$('collectionsLanding').hidden=false;$('eraDetail').hidden=true;$('cardsSection').hidden=true;return;}
   openEra(eraId,{fromHistory:true});
   if(setId)await openSet(setId,{fromHistory:true});
   return;
  }
  setVisibleView('home');
 }

 $('navHome').addEventListener('click',e=>{e.preventDefault();showPage('home');});
 $('navDatabase').addEventListener('click',e=>{e.preventDefault();showPage('collections');});
 $('navSets').addEventListener('click',e=>{e.preventDefault();showPage('collections');});
 $('navPopular').addEventListener('click',e=>{e.preventDefault();showPage('market',{presetTab:'singles'});});
 $('navFinder').addEventListener('click',e=>{e.preventDefault();showPage('collections');});
 $('navAlbums').addEventListener('click',e=>{e.preventDefault();showPage('albums');});
 $('navTrades').addEventListener('click',e=>{e.preventDefault();showPage('trades');});
 $('navNews').addEventListener('click',e=>{e.preventDefault();showPage('news');});
 document.querySelectorAll('#homePage .hv-tile').forEach(t=>t.addEventListener('click',e=>{e.preventDefault();showPage({news:'news',market:'market',albums:'albums'}[t.dataset.go]||'home');}));
 window.showPageTrades=()=>showPage('trades');
 if($('navMarket'))$('navMarket').addEventListener('click',e=>{e.preventDefault();showPage('market');});
 if($('homeExplore'))$('homeExplore').addEventListener('click',e=>{e.preventDefault();showPage('collections');});
 if($('homeHeroExplore'))$('homeHeroExplore').addEventListener('click',e=>{e.preventDefault();showPage('collections');});
 if($('homeAlbumsLink'))$('homeAlbumsLink').addEventListener('click',e=>{e.preventDefault();showPage('albums');});
 $('focusSearch').addEventListener('click',()=>showPage('market'));

 $('backEras').addEventListener('click',()=>{
  if(history.state?.view==='era')history.back();
  else{history.replaceState({view:'collections'},'','#colecciones');restoreFromHash();}
 });
 $('backSets').addEventListener('click',()=>{
  if(history.state?.view==='set')history.back();
  else if(state.activeEra){history.replaceState({view:'era',era:state.activeEra.id},'',`#colecciones/${encodeURIComponent(state.activeEra.id)}`);restoreFromHash();}
 });
 $('backAlbumsBtn').addEventListener('click',()=>{
  if(history.state?.view==='album-set')history.back();
  else{history.replaceState({view:'albums'},'','#albumes');renderAlbumsShelf();}
 });

 $('toggleAlbumSetBtn').addEventListener('click',()=>{
  const set=state.selectedSet;if(!set)return;
  if(state.albums.includes(set.id)){
   showPage('albums',{fromHistory:true});
   openAlbumBooklet(set.id);
  }else{
   ensureSetInAlbums(set.id);
   syncAlbumButtonState();
  }
 });

 $('globalSearch').addEventListener('keydown',async e=>{
  if(e.key!=='Enter')return;
  const q=$('globalSearch').value.trim().toLowerCase();if(!q)return;
  await showPage('collections');
  const exactSet=state.sets.find(s=>(s.name||'').toLowerCase().includes(q));
  if(exactSet){const era=getEraForSet(exactSet);if(era){openEra(era.id);openSet(exactSet.id);return;}}
  const exactEra=state.eras.find(era=>(era.title+' '+era.label).toLowerCase().includes(q)||era.sets.some(s=>(s.name||'').toLowerCase().includes(q)));
  if(exactEra){openEra(exactEra.id);$('eraSearch').value=q;renderEraSets();}
 });

 $('cardSearch').addEventListener('input',()=>{state.page=1;renderCatalogCards();});
 $('cardSort').addEventListener('change',()=>{state.page=1;renderCatalogCards();});
 document.querySelectorAll('#catFilterPills .pg-pill').forEach(pill=>pill.addEventListener('click',()=>{
  state.catFilter=pill.dataset.filter;state.page=1;
  document.querySelectorAll('#catFilterPills .pg-pill').forEach(p=>p.classList.toggle('active',p===pill));
  renderCatalogCards();
 }));

 $('quickAlbumOpenBtn').addEventListener('click',()=>{
  const sid=$('quickAlbumSelect').value;
  if(!sid)return;
  ensureSetInAlbums(sid);
  openAlbumBooklet(sid);
 });
 document.querySelectorAll('#etbChapterTabs .etb-tab').forEach(tab=>tab.addEventListener('click',()=>{
  const sp=Number(tab.dataset.spread);
  state.albPage=sp===0?1:2;
  renderAlbumCards();
 }));
 const scrollBookletIntoView=()=>document.querySelector('.etb-booklet-stage')?.scrollIntoView({behavior:'smooth',block:'center'});
 const goPrevAlbPage=()=>{if(state.albPage>1){state.albPage--;renderAlbumCards();scrollBookletIntoView();}};
 const goNextAlbPage=()=>{state.albPage++;renderAlbumCards();scrollBookletIntoView();};
 $('etbPrevSpreadBtn').addEventListener('click',goPrevAlbPage);
 $('etbNextSpreadBtn').addEventListener('click',goNextAlbPage);
 $('etbSidePrevBtn').addEventListener('click',goPrevAlbPage);
 $('etbSideNextBtn').addEventListener('click',goNextAlbPage);
 $('albCardSearch').addEventListener('input',()=>{state.albPage=1;renderAlbumCards();});
 $('albCardSort').addEventListener('change',()=>{state.albPage=1;renderAlbumCards();});
 document.querySelectorAll('.pg-view-btn').forEach(btn=>btn.addEventListener('click',()=>{
  state.albView=btn.dataset.view;state.albPage=1;
  document.querySelectorAll('.pg-view-btn').forEach(b=>b.classList.toggle('active',b===btn));
  renderAlbumCards();
 }));
 document.querySelectorAll('#albFilterPills .pg-pill').forEach(pill=>pill.addEventListener('click',()=>{
  state.albFilter=pill.dataset.filter;state.albPage=1;
  document.querySelectorAll('#albFilterPills .pg-pill').forEach(p=>p.classList.toggle('active',p===pill));
  renderAlbumCards();
 }));

 updateHomeAlbumStats();
 // Paneles independientes de la portada; el estado se conserva entre visitas.
 (function initHomePanels(){
  const KEY='pokevault_home_panels_v1';
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){saved={};}
  document.querySelectorAll('#homePage .home-pack-row').forEach(row=>{
   const track=row.querySelector('.photo-packs');
   const arrows=row.querySelectorAll('.home-carousel-arrow');
   if(!track||arrows.length!==2)return;
   arrows[0].addEventListener('click',()=>track.scrollBy({left:-150,behavior:'smooth'}));
   arrows[1].addEventListener('click',()=>track.scrollBy({left:150,behavior:'smooth'}));
  });
  document.querySelectorAll('#homePage .home-panel').forEach((panel,index)=>{
   const button=panel.querySelector('.home-panel-toggle');
   const content=panel.querySelector('.home-panel-content');
   if(!button||!content)return;
   const panelKey=['collections','albums','prices'][index]||String(index);
   const setExpanded=(expanded)=>{
    panel.classList.toggle('is-expanded',expanded);
    button.setAttribute('aria-expanded',String(expanded));
    button.setAttribute('aria-label',(expanded?'Contraer ':'Desplegar ')+panel.querySelector('h3')?.textContent.toLowerCase());
    button.textContent=expanded?'⌃':'⌄';
   };
   setExpanded(saved[panelKey]===undefined ? true : Boolean(saved[panelKey]));
   button.addEventListener('click',()=>{
    const expanded=!panel.classList.contains('is-expanded');
    setExpanded(expanded);
    saved[panelKey]=expanded;
    try{localStorage.setItem(KEY,JSON.stringify(saved));}catch(e){}
   });
  });
 })();
 $('closeModal').onclick=()=>$('cardModal').classList.remove('open');
 $('cardModal').addEventListener('click',e=>{if(e.target===$('cardModal'))$('cardModal').classList.remove('open');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('cardModal').classList.remove('open');});
 $('eraSearch').addEventListener('input',renderEraSets);
 $('eraSortBtn').addEventListener('click',e=>{e.stopPropagation();$('eraSortMenu').hidden=!$('eraSortMenu').hidden;});
 $('eraSortMenu').addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('[data-sort]');if(!b)return;state.eraSort=b.dataset.sort;document.querySelectorAll('#eraSortMenu [data-sort]').forEach(x=>x.classList.toggle('on',x===b));renderEraSets();});
 $('eraSpecialOnly').addEventListener('change',e=>{state.eraSpecial=e.target.checked;renderEraSets();});
 window.addEventListener('hashchange',restoreFromHash);
 if(location.hash)restoreFromHash();else setVisibleView('home');
 document.addEventListener('click',()=>{$('eraSortMenu').hidden=true;});

 // === CONTROLES MINIMIZAR / EXPANDIR SIDEBAR Y TOPBAR ===
 (function initLayoutToggles(){
  const LAYOUT_KEY='pokevault_layout_prefs_v1';
  let prefs={sidebarCollapsed:false,topbarCollapsed:false};
  try{
   const saved=JSON.parse(localStorage.getItem(LAYOUT_KEY)||'null');
   if(saved&&typeof saved==='object')prefs={...prefs,...saved};
  }catch(e){}

  // Añadir title a cada enlace del menú para cuando esté minimizado
  document.querySelectorAll('#appSidebar .nav a').forEach(a=>{
   const txt=a.textContent.replace(/^[^a-zA-Z0-9ÁÉÍÓÚÑáéíóúñ]+/,'').trim();
   if(txt&&!a.title)a.title=txt;
  });

  function applyLayoutPrefs(){
   document.body.classList.toggle('sidebar-collapsed',Boolean(prefs.sidebarCollapsed));
   document.body.classList.toggle('topbar-collapsed',Boolean(prefs.topbarCollapsed));
   const sbBtn=$('toggleSidebarBtn');
   if(sbBtn){
    sbBtn.textContent=prefs.sidebarCollapsed?'▶':'◀';
    sbBtn.title=prefs.sidebarCollapsed?'Expandir menú lateral':'Minimizar menú lateral';
   }
   const restoreWrap=$('topbarRestoreWrap');
   if(restoreWrap){
    restoreWrap.classList.toggle('hidden',!prefs.topbarCollapsed);
    restoreWrap.setAttribute('aria-hidden',String(!prefs.topbarCollapsed));
   }
   const topbar=$('appTopbar');
   if(topbar)topbar.setAttribute('aria-hidden',String(Boolean(prefs.topbarCollapsed)));
  }

  function saveLayoutPrefs(){
   try{localStorage.setItem(LAYOUT_KEY,JSON.stringify(prefs));}catch(e){}
  }

  if($('toggleSidebarBtn')){
   $('toggleSidebarBtn').addEventListener('click',()=>{
    prefs.sidebarCollapsed=!prefs.sidebarCollapsed;
    saveLayoutPrefs();
    applyLayoutPrefs();
   });
  }
  if($('toggleTopbarBtn')){
   $('toggleTopbarBtn').addEventListener('click',()=>{
    prefs.topbarCollapsed=true;
    saveLayoutPrefs();
    applyLayoutPrefs();
   });
  }
  if($('restoreTopbarBtn')){
   $('restoreTopbarBtn').addEventListener('click',()=>{
    prefs.topbarCollapsed=false;
    saveLayoutPrefs();
    applyLayoutPrefs();
   });
  }

  applyLayoutPrefs();
 })();
