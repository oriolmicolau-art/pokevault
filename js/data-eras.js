 const eraGroups=[
  {id:'actualidad',title:'Nueva Era & Actualidad',subtitle:'Mega Evoluciones y la región de Paldea',range:'2023 – Presente',icon:'✨'},
  {id:'moderna',title:'Era Moderna · Switch & 3DS',subtitle:'Galar, Alola y Kalos',range:'2014 – 2022',icon:'⚔️'},
  {id:'clasica',title:'Era Clásica · Nintendo DS & GBA',subtitle:'Teselia, Johto, Sinnoh y Hoenn',range:'2003 – 2013',icon:'💎'},
  {id:'vintage',title:'Era Vintage · Wizards of the Coast',subtitle:'Los orígenes del juego de cartas coleccionables',range:'1999 – 2003',icon:'🔥'},
  {id:'especiales',title:'Colecciones Especiales, Aniversarios y Promos',subtitle:'Ediciones conmemorativas (20.º, 25.º y 30.º), sets digitales y promocionales',range:'2002 – 2026',icon:'🏆'}
 ];

 const eraDefinitions=[
  // BLOQUE 1: ACTUALIDAD
  {id:'mega',order:1,group:'actualidad',title:'Mega Evolution',year:'2025',label:'Nueva era',emoji:'💫',accent:'#d8a4ed',glow:'#744e9c',
   repSetId:'me1',logoUrl:'https://assets.tcgdex.net/en/me/me01/logo.png',heroCard:'https://assets.tcgdex.net/en/xy/xy1/69/high.webp',
   match:['mega evolution','mega-evolution','mega'],desc:'Una nueva etapa del Juego de Cartas Coleccionables Pokémon.'},
  {id:'sv',order:2,group:'actualidad',title:'Escarlata y Púrpura',year:'2023',label:'Era Paldea',emoji:'✨',accent:'#c27bcf',glow:'#76458e',
   repSetId:'sv01',logoUrl:'https://assets.tcgdex.net/en/sv/sv01/logo.png',heroCard:'https://assets.tcgdex.net/en/sv/sv01/125/high.webp',
   match:['scarlet & violet','scarlet and violet','escarlata y púrpura','sv'],desc:'La era de Paldea, los Pokémon ex y el fenómeno Teracristal.'},

  // BLOQUE 2: ERA MODERNA
  {id:'swsh',order:3,group:'moderna',title:'Espada y Escudo',year:'2020',label:'Era Galar',emoji:'⚔️',accent:'#78a9e0',glow:'#3c649c',
   repSetId:'swsh1',logoUrl:'https://assets.tcgdex.net/en/swsh/swsh1/logo.png',heroCard:'https://assets.tcgdex.net/en/swsh/swsh1/138/high.webp',
   match:['sword & shield','sword and shield','espada y escudo','swsh'],desc:'La era de Galar, los Pokémon V, VMAX y las aventuras Dynamax.'},
  {id:'sm',order:4,group:'moderna',title:'Sol y Luna',year:'2017',label:'Era Alola',emoji:'☀️',accent:'#c8ae6d',glow:'#7760a1',
   repSetId:'sm1',logoUrl:'https://assets.tcgdex.net/en/sm/sm1/logo.png',heroCard:'https://assets.tcgdex.net/en/sm/sm1/89/high.webp',
   match:['sun & moon','sun and moon','sol y luna','sm'],desc:'Explora Alola y descubre los Pokémon-GX y las formas regionales.'},
  {id:'xy',order:5,group:'moderna',title:'XY',year:'2014',label:'Era Kalos',emoji:'🔥',accent:'#d89a68',glow:'#9b522a',
   repSetId:'xy1',logoUrl:'https://assets.tcgdex.net/en/xy/xy1/logo.png',heroCard:'https://assets.tcgdex.net/en/xy/xy1/96/high.webp',
   match:['xy'],desc:'La era de Kalos, las megaevoluciones y grandes Pokémon legendarios.'},

  // BLOQUE 3: ERA CLÁSICA
  {id:'bw',order:6,group:'clasica',title:'Negro y Blanco',year:'2011',label:'Era Teselia',emoji:'⚫',accent:'#aab9ca',glow:'#65798d',
   repSetId:'bw1',logoUrl:'https://assets.tcgdex.net/en/bw/bw1/logo.png',heroCard:'https://assets.tcgdex.net/en/bw/bw1/113/high.webp',
   match:['black & white','black and white','negro y blanco','bw'],desc:'La era de Teselia y una nueva generación de Pokémon.'},
  {id:'hgss',order:7,group:'clasica',title:'HeartGold & SoulSilver',year:'2010',label:'Era HGSS',emoji:'🌟',accent:'#c9ae69',glow:'#9b7832',
   repSetId:'hgss1',logoUrl:'https://assets.tcgdex.net/en/hgss/hgss1/logo.png',heroCard:'https://assets.tcgdex.net/en/hgss/hgss1/111/high.webp',
   match:['heartgold','soul silver','hgss'],desc:'El regreso a Johto con cartas especiales y Pokémon legendarios.'},
  {id:'platinum',order:8,group:'clasica',title:'Platinum',year:'2009',label:'Era Platinum',emoji:'💎',accent:'#9caec9',glow:'#4d638b',
   repSetId:'pl1',logoUrl:'https://assets.tcgdex.net/en/pl/pl1/logo.png',heroCard:'https://assets.tcgdex.net/en/pl/pl1/124/high.webp',
   match:['platinum'],desc:'Las expansiones Platinum y la llegada de formas y Pokémon especiales.'},
  {id:'dp',order:9,group:'clasica',title:'Diamante y Perla',year:'2007',label:'Era Sinnoh',emoji:'💠',accent:'#83a9e3',glow:'#365b9b',
   repSetId:'dp1',logoUrl:'https://assets.tcgdex.net/en/dp/dp1/logo.png',heroCard:'https://assets.tcgdex.net/en/dp/dp1/1/high.webp',
   match:['diamond & pearl','diamante y perla','dp'],desc:'La era de Sinnoh, con Dialga, Palkia y nuevas mecánicas.'},
  {id:'ex',order:10,group:'clasica',title:'Era EX',year:'2003',label:'Hoenn & Kanto',emoji:'💎',accent:'#d77b7b',glow:'#9d3e3d',
   repSetId:'ex1',logoUrl:'https://assets.tcgdex.net/en/ex/ex1/logo.png',heroCard:'https://assets.tcgdex.net/en/ex/ex3/97/high.webp',
   match:['ex'],desc:'Una etapa marcada por las cartas Pokémon-ex y nuevas aventuras.'},

  // BLOQUE 4: ERA VINTAGE
  {id:'ecard',order:11,group:'vintage',title:'e-Card',year:'2002',label:'Expedition · Aquapolis · Skyridge',emoji:'📘',accent:'#81c4c7',glow:'#316d7b',
   repSetId:'ecard1',logoUrl:'https://assets.tcgdex.net/en/ecard/ecard1/logo.png',heroCard:'https://assets.tcgdex.net/en/ecard/ecard2/H15/high.webp',
   match:['ecard','e-card'],desc:'Una etapa clásica con las expansiones Expedition, Aquapolis y Skyridge.'},
  {id:'neo',order:12,group:'vintage',title:'Neo',year:'2000',label:'Segunda Generación',emoji:'🌌',accent:'#70cbd0',glow:'#276a79',
   repSetId:'neo1',logoUrl:'https://assets.tcgdex.net/en/neo/neo1/logo.png',heroCard:'https://assets.tcgdex.net/en/neo/neo1/9/high.webp',
   match:['neo'],desc:'La llegada de Johto y una nueva generación de Pokémon.'},
  {id:'gym',order:13,group:'vintage',title:'Gym',year:'2000',label:'Gym Heroes & Challenge',emoji:'🏅',accent:'#d9b36b',glow:'#8b5a36',
   repSetId:'gym1',logoUrl:'https://assets.tcgdex.net/en/gym/gym1/logo.png',heroCard:'https://assets.tcgdex.net/en/gym/gym2/2/high.webp',
   match:['gym'],desc:'Los líderes de gimnasio y sus Pokémon protagonizan estas expansiones clásicas.'},
  {id:'base',order:14,group:'vintage',title:'Base Set',year:'1999',label:'Primera Generación',emoji:'🔥',accent:'#d7b85f',glow:'#9b542b',
   repSetId:'base1',logoUrl:'https://assets.tcgdex.net/en/base/base1/logo.png',heroCard:'https://assets.tcgdex.net/en/base/base1/4/high.webp',
   match:['base'],desc:'El comienzo de Pokémon TCG: las primeras cartas que iniciaron el fenómeno.'},

  // BLOQUE 5: COLECCIONES ESPECIALES (Aniversarios 20.º, 25.º y 30.º bien identificados)
  {id:'anniv30',order:15,group:'especiales',title:'Aniversarios (20.º · 25.º · 30.º)',year:'2016–2026',label:'20.º, 25.º y 30.º Aniversario',emoji:'🎂',accent:'#ffd86b',glow:'#a86b24',
   repSetId:'cel25',logoUrl:'https://assets.tcgdex.net/en/swsh/cel25/logo.png',heroCard:'https://assets.tcgdex.net/en/swsh/cel25/25/high.webp',
   match:[],ids:['30th','anniv30','cel25','g1'],names:['30th','30 aniversario','celebrations','generations'],desc:'Colecciones conmemorativas del 20.º Aniversario (Generations), 25.º Aniversario (Celebrations) y 30.º Aniversario (2026).'},
  {id:'tcgp',order:16,group:'especiales',title:'Pokémon TCG Pocket',year:'2024',label:'Edición digital',emoji:'📱',accent:'#7fd1c8',glow:'#2e7b78',
   repSetId:'A1',logoUrl:'https://assets.tcgdex.net/en/tcgp/A1/logo.png',heroCard:'https://assets.tcgdex.net/en/tcgp/A1/280/high.webp',
   match:[],ids:['tcgp'],names:['pocket'],desc:'El juego de cartas Pokémon para el móvil, con sus propias expansiones.'},
  {id:'mc',order:17,group:'especiales',title:"McDonald's Collection",year:'2011',label:'Promociones Happy Meal',emoji:'🍟',accent:'#e0b04f',glow:'#9b6a1f',
   repSetId:'2019sm',logoUrl:'https://assets.tcgdex.net/en/mc/2019sm/logo.png',heroCard:'https://assets.tcgdex.net/en/mc/2019sm/1/high.webp',
   match:[],ids:['mc'],names:['mcdonald'],desc:'Las cartas promocionales repartidas en los menús infantiles.'},
  {id:'col',order:18,group:'especiales',title:'Call of Legends',year:'2011',label:'Leyendas de HGSS',emoji:'📜',accent:'#c9a0e0',glow:'#6a4a8f',
   repSetId:'col1',logoUrl:'https://assets.tcgdex.net/en/col/col1/logo.png',heroCard:'https://assets.tcgdex.net/en/col/col1/SL6/high.webp',
   match:[],ids:['col'],names:['call of legends'],desc:'Un homenaje a los Pokémon legendarios con cartas de gran acabado.'},
  {id:'tk',order:19,group:'especiales',title:'Trainer Kits',year:'2004',label:'Kits de entrenador',emoji:'🎒',accent:'#9fc88a',glow:'#456f3a',
   repSetId:'tk-xy-sy',logoUrl:'https://assets.tcgdex.net/en/tk/tk-xy-sy/logo.png',heroCard:'https://assets.tcgdex.net/en/xy/xy1/96/high.webp',
   match:[],ids:['tk'],names:['trainer kit'],desc:'Los mazos de iniciación con cartas exclusivas.'},
  {id:'pop',order:20,group:'especiales',title:'POP',year:'2004',label:'Pokémon Organized Play',emoji:'🎟️',accent:'#7fb6d9',glow:'#2f6a8f',
   repSetId:'pop5',logoUrl:'https://assets.tcgdex.net/en/pop/pop5/logo.png',heroCard:'https://assets.tcgdex.net/en/pop/pop5/17/high.webp',
   match:[],ids:['pop'],names:['pop series','pop'],desc:'Las series promocionales del programa de juego organizado.'},
  {id:'lc',order:21,group:'especiales',title:'Legendary Collection',year:'2002',label:'Reedición de la Primera Generación',emoji:'🏆',accent:'#e0bd6a',glow:'#8b5a36',
   repSetId:'base6',logoUrl:'https://assets.tcgdex.net/en/lc/base6/logo.png',heroCard:'https://assets.tcgdex.net/en/lc/base6/3/high.webp',
   match:[],ids:['lc'],names:['legendary collection'],desc:'La gran reedición que recupera las cartas más queridas de la etapa clásica.'}
 ];

 const fallbackSetsByEra={
  mega:[['me06','Delta Reign','2026-11-06'],['me05','Pitch Black','2026-07-17'],['me04','Chaos Rising','2026-05-22'],['me03','Perfect Order','2026-03-27'],['me02.5','Ascended Heroes','2026-01-30'],['me02','Phantasmal Flames','2025-11-14'],['me01','Mega Evolution','2025-09-26'],['mep','Mega Evolution Black Star Promos','2025-09-26']],
  sv:[['sv10.5w','White Flare','2025-07-18'],['sv10.5b','Black Bolt','2025-07-18'],['sv10','Destined Rivals','2025-05-30'],['sv09','Journey Together','2025-03-28'],['sv08.5','Prismatic Evolutions','2025-01-17'],['sv08','Surging Sparks','2024-11-08'],['sv07','Stellar Crown','2024-09-13'],['sv06.5','Shrouded Fable','2024-08-02'],['sv06','Twilight Masquerade','2024-05-24'],['sv05','Temporal Forces','2024-03-22'],['sv04.5','Paldean Fates','2024-01-26'],['sv04','Paradox Rift','2023-11-03'],['sv03.5','Pokémon 151','2023-09-22'],['sv03','Obsidian Flames','2023-08-11'],['sv02','Paldea Evolved','2023-06-09'],['sv01','Scarlet & Violet','2023-03-31']],
  swsh:[['swsh12','Silver Tempest','2022'],['swsh11','Lost Origin','2022'],['swsh10','Astral Radiance','2022'],['swsh9','Brilliant Stars','2022'],['swsh8','Fusion Strike','2021'],['swsh7','Evolving Skies','2021'],['swsh6','Chilling Reign','2021'],['swsh5','Battle Styles','2021'],['swsh4','Vivid Voltage','2020'],['swsh3','Darkness Ablaze','2020'],['swsh2','Rebel Clash','2020'],['swsh1','Sword & Shield','2020']],
  sm:[['sm12','Cosmic Eclipse','2019'],['sm11','Unified Minds','2019'],['sm10','Unbroken Bonds','2019'],['sm9','Team Up','2019'],['sm8','Lost Thunder','2018'],['sm7','Celestial Storm','2018'],['sm6','Forbidden Light','2018'],['sm5','Ultra Prism','2018'],['sm4','Crimson Invasion','2017'],['sm3','Burning Shadows','2017'],['sm2','Guardians Rising','2017'],['sm1','Sun & Moon','2017']],
  xy:[['xy12','Evolutions','2016'],['xy11','Steam Siege','2016'],['xy10','Fates Collide','2016'],['xy9','BREAKpoint','2016'],['xy8','BREAKthrough','2015'],['xy7','Ancient Origins','2015'],['xy6','Roaring Skies','2015'],['xy5','Primal Clash','2015'],['xy4','Phantom Forces','2014'],['xy3','Furious Fists','2014'],['xy2','Flashfire','2014'],['xy1','XY','2014']],
  bw:[['bw11','Legendary Treasures','2013'],['bw10','Plasma Blast','2013'],['bw9','Plasma Freeze','2013'],['bw8','Plasma Storm','2013'],['bw7','Boundaries Crossed','2012'],['bw6','Dragons Exalted','2012'],['bw5','Dark Explorers','2012'],['bw4','Next Destinies','2012'],['bw3','Noble Victories','2011'],['bw2','Emerging Powers','2011'],['bw1','Black & White','2011']],
  hgss:[['hgss4','Triumphant','2010'],['hgss3','Undaunted','2010'],['hgss2','Unleashed','2010'],['hgss1','HeartGold & SoulSilver','2010']],
  platinum:[['pl4','Arceus','2009'],['pl3','Supreme Victors','2009'],['pl2','Rising Rivals','2009'],['pl1','Platinum','2009']],
  dp:[['dp7','Stormfront','2008'],['dp6','Legends Awakened','2008'],['dp5','Majestic Dawn','2008'],['dp4','Great Encounters','2008'],['dp3','Secret Wonders','2007'],['dp2','Mysterious Treasures','2007'],['dp1','Diamond & Pearl','2007']],
  ex:[['ex16','EX Power Keepers','2007'],['ex15','EX Dragon Frontiers','2006'],['ex14','EX Crystal Guardians','2006'],['ex13','EX Holon Phantoms','2006'],['ex12','EX Legend Maker','2006'],['ex11','EX Delta Species','2005'],['ex10','EX Unseen Forces','2005'],['ex9','EX Emerald','2005'],['ex8','EX Deoxys','2005'],['ex7','EX Team Rocket Returns','2004'],['ex6','EX FireRed & LeafGreen','2004'],['ex5','EX Hidden Legends','2004'],['ex4','EX Team Magma vs Team Aqua','2004'],['ex3','EX Dragon','2003'],['ex2','EX Sandstorm','2003'],['ex1','EX Ruby & Sapphire','2003']],
  ecard:[['ecard3','Skyridge','2003'],['ecard2','Aquapolis','2003'],['ecard1','Expedition Base Set','2002']],
  neo:[['neo4','Neo Destiny','2002'],['neo3','Neo Revelation','2001'],['neo2','Neo Discovery','2001'],['neo1','Neo Genesis','2000']],
  gym:[['gym2','Gym Challenge','2000'],['gym1','Gym Heroes','2000']],
  base:[['base5','Team Rocket','2000'],['base4','Base Set 2','2000'],['base3','Fossil','1999'],['base2','Jungle','1999'],['base1','Base Set','1999']],
  anniv30:[['30th','30th Celebration','2026-09-16'],['30thc','30th Celebration Classic Collection','2026-09-16'],['cel25','Celebrations','2021-10-08'],['cel25c','Celebrations Classic Collection','2021-10-08'],['g1','Generations','2016-02-21']],
  tcgp:[['A2b','Shining Revelry','2025'],['A2a','Triumphant Light','2025'],['A2','Space-Time Smackdown','2024'],['A1a','Mythical Island','2024'],['A1','Genetic Apex','2024']],
  mc:[['2026mc',"McDonald's Collection 2026",'2026-11-10'],['2025sv',"McDonald's Collection 2025",'2025-01-21'],['2024sv',"McDonald's Collection 2024",'2024'],['2023sv',"McDonald's Collection 2023",'2023-08-23'],['2022swsh',"McDonald's Collection 2022",'2022-08-03'],['2021swsh',"McDonald's Collection 2021",'2021-02-09'],['2019sm',"McDonald's Collection 2019",'2019'],['2018sm',"McDonald's Collection 2018",'2018'],['2017sm',"McDonald's Collection 2017",'2017'],['2016xy',"McDonald's Collection 2016",'2016'],['2015xy',"McDonald's Collection 2015",'2015'],['2014xy',"McDonald's Collection 2014",'2014'],['2012bw',"McDonald's Collection 2012",'2012'],['2011bw',"McDonald's Collection 2011",'2011']],
  col:[['col1','Call of Legends','2011']],
  tk:[['tk-xy-sy','XY Trainer Kit Sylveon & Noivern','2014'],['tk-bw-z','BW Trainer Kit Zoroark & Excadrill','2011'],['tk-hs-g','HGSS Trainer Kit Gyarados & Raichu','2010'],['tk-dp-m','DP Trainer Kit Manaphy & Lucario','2007'],['tk-ex-latio','EX Trainer Kit 2 Plusle & Minun','2005'],['tk-ex-latia','EX Trainer Kit Latias & Latios','2004']],
  pop:[['pop9','POP Series 9','2009'],['pop8','POP Series 8','2008'],['pop7','POP Series 7','2008'],['pop6','POP Series 6','2007'],['pop5','POP Series 5','2007'],['pop4','POP Series 4','2006'],['pop3','POP Series 3','2006'],['pop2','POP Series 2','2005'],['pop1','POP Series 1','2004']],
  lc:[['base6','Legendary Collection','2002']]
 };

 const fallbackCount={base1:102,base2:64,base3:62,base4:130,base5:83,gym1:132,gym2:132,base6:110,cel25:25,g1:83,me06:141,me02:94,'me02.5':295,me03:120};
 const fallbackYear={};Object.values(fallbackSetsByEra).flat().forEach(([id,,d])=>{fallbackYear[id]=String(d).slice(0,4);});
 const setYear=(era,s)=>{const y=(s.releaseDate||'').slice(0,4);return /^\d{4}$/.test(y)?y:(fallbackYear[s.id]||era.year||'');};
 function makeFallbackSets(era){
  return (fallbackSetsByEra[era.id]||[]).map(([id,name,date])=>({
   id,name,releaseDate:String(date).length===4?date+'-01-01':date,cardCount:{total:fallbackCount[id]||0},
   logo:`https://assets.tcgdex.net/en/${era.id==='anniv30'&&id==='cel25'?'swsh':era.id==='anniv30'&&id==='g1'?'xy':era.id==='platinum'?'pl':era.id==='mega'?'me':era.id}/${id}/logo`,
   symbol:`https://assets.tcgdex.net/univ/${era.id==='anniv30'&&id==='cel25'?'swsh':era.id==='anniv30'&&id==='g1'?'xy':era.id==='platinum'?'pl':era.id==='mega'?'me':era.id}/${id}/symbol`,
   serie:{id:era.id,name:era.title},fallback:true
  }));
 }

 // Etiqueta específica para cada colección dentro de Aniversarios (20.º, 25.º o 30.º)
 function getExpansionLabel(era,s){
  if(era.id==='gym')return s.name;
  if(era.id==='anniv30'){
   const id=String(s.id||'').toLowerCase(),name=String(s.name||'').toLowerCase(),yr=setYear(era,s);
   if(id==='g1'||name.includes('generations')||yr==='2016')return '20.º Aniversario (2016)';
   if(id.startsWith('cel25')||name.includes('celebrations')||yr==='2021')return '25.º Aniversario (2021)';
   return '30.º Aniversario (2026)';
  }
  return era.label;
 }

 // Artwork de respaldo garantizado por expansión cuando TCGdex no tiene escaneo en ese sub-set
 const curatedExpansionArt={
  'cel25':'https://assets.tcgdex.net/en/swsh/cel25/25/high.webp',
  'cel25c':'https://assets.tcgdex.net/en/swsh/cel25/15/high.webp',
  'g1':'https://assets.tcgdex.net/en/xy/g1/RC29/high.webp',
  '30th':'https://assets.tcgdex.net/en/swsh/cel25/24/high.webp',
  '30thc':'https://assets.tcgdex.net/en/base/base1/4/high.webp',
  'me06':'https://assets.tcgdex.net/en/xy/xy6/76/high.webp',
  'me05':'https://assets.tcgdex.net/en/xy/xy4/35/high.webp',
  'me04':'https://assets.tcgdex.net/en/xy/xy10/55/high.webp',
  'me03':'https://assets.tcgdex.net/en/sm/sm11/152/high.webp',
  'me02.5':'https://assets.tcgdex.net/en/xy/xy6/52/high.webp',
  'swsh10tg':'https://assets.tcgdex.net/en/swsh/swsh10/167/high.webp',
  'swsh9tg':'https://assets.tcgdex.net/en/swsh/swsh9/154/high.webp',
  'swsh11tg':'https://assets.tcgdex.net/en/swsh/swsh11/177/high.webp',
  'swsh12tg':'https://assets.tcgdex.net/en/swsh/swsh12/184/high.webp'
 };

