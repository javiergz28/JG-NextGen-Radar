"use strict";
const $=id=>document.getElementById(id);
const state={news:[],repositories:[],videos:[],period:"all",ready:false};
const tz="America/Montevideo";
const dateFormat=new Intl.DateTimeFormat("es-UY",{dateStyle:"medium",timeZone:tz});
const dayFormat=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:tz});
const dayOf=value=>dayFormat.format(new Date(value));
const editorialDay=item=>item.eventDate||dayOf(item.sourcePublishedAt||item.publishedAt);
const prettyDay=day=>new Intl.DateTimeFormat("es-UY",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(day+"T12:00:00Z"));
const shift=(day,n)=>{const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const monday=day=>shift(day,-((new Date(day+"T12:00:00Z").getUTCDay()+6)%7));
const safeURL=raw=>{try{const u=new URL(raw);return u.protocol==="https:"?u.href:null}catch{return null}};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
function link(url,text,cls){const href=safeURL(url);if(!href)return null;const a=el("a",cls,text);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a}
function empty(host,title,description){const card=el("div","empty");card.append(el("strong","",title),el("p","",description));host.append(card)}
function formatDate(value){try{return dateFormat.format(new Date(value))}catch{return ""}}
const fold=text=>String(text||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es");
function matches(item,query){return !query||fold([item.title,item.summary,item.description,item.category,item.name,item.useCase,item.impact,item.requirements,...(item.steps||[]),...(item.sources||[]).map(s=>s.name)].filter(Boolean).join(" ")).includes(query)}
function newsCard(item){const card=el("article","news-card");card.id="news-"+item.id;card.dataset.radarKind="news";const meta=el("div","meta");meta.append(el("span","verified",({primary_announcement:"Anuncio oficial",independent_corroboration:"Contrastada",research_publication:"Investigación",preprint:"Preprint"})[item.basis]||"Revisada"),el("span","",item.category||"Inteligencia artificial"),el("span","",prettyDay(editorialDay(item))));card.append(meta,el("h3","",item.title),el("p","",item.summary));if(item.reviewMode==="source_only")card.append(el("div","meta","Anuncio original · Sin evaluación independiente"));if(item.sections?.length){const read=el("button","read-news","Leer noticia completa");read.type="button";read.addEventListener("click",()=>openArticle(item,read));card.append(read)}else if(item.impact)card.append(el("p","","Por qué importa: "+item.impact));card.append(el("div","meta","Incorporada al Radar: "+formatDate(item.publishedAt)));const sources=el("div","sources");sources.append(el("span","","Fuentes:"));for(const source of item.sources||[]){const a=link(source.url,source.name||source.id);if(a)sources.append(a)}card.append(sources);const a=link(item.url,"Leer fuente original ↗","article-link");if(a)card.append(a);return card}
function inPeriod(item){const day=editorialDay(item),today=dayOf(new Date());if(state.period==="today")return day===today;if(state.period==="week")return day>=monday(today)&&day<=shift(monday(today),6);if(state.period==="date")return day===$("archive-date").value;return true}
function renderNews(){const host=$("news");host.replaceChildren();if(!state.ready)return;const q=fold($("search").value.trim()),category=$("category").value;const items=state.news.filter(i=>inPeriod(i)&&(!category||category===i.category)&&matches(i,q));$("news-count").textContent=items.length+" de "+state.news.length+" noticias";if(!items.length)empty(host,"No hay coincidencias","Probá otros filtros o términos de búsqueda.");else items.forEach(item=>host.append(newsCard(item)));setupCarousel("news",host)}
function repoCard(item){
  const card=el("article","news-card tool-card");card.id="repo-"+item.id.replace(/[^a-zA-Z0-9_-]/g,"-");card.dataset.radarKind="repo";
  const meta=el("div","meta tool-meta");meta.append(el("span","tool-license",item.license),el("span","",item.language||"Open source"),el("span","",formatDate(item.publishedAt)));
  card.append(meta,el("h3","",item.title),el("p","tool-summary",item.summary));
  const example=el("div","tool-example");example.append(el("span","tool-label","PARA QUÉ SIRVE"),el("p","",item.useCase));card.append(example);
  const actions=el("div","tool-actions");const read=el("button","read-news","Cómo usarla");read.type="button";read.addEventListener("click",()=>openTool(item,read));actions.append(read);
  const a=link(item.url,"Ver repositorio ↗","article-link");if(a)actions.append(a);card.append(actions);return card;
}
function renderRepos(){const host=$("repo-list");host.replaceChildren();const q=fold($("repo-search").value.trim());const items=state.repositories.filter(i=>matches(i,q));$("repo-count").textContent=items.length+" de "+state.repositories.length+" herramientas";if(!items.length)empty(host,"No hay herramientas que coincidan","Probá otro término.");else items.forEach(item=>host.append(repoCard(item)));setupCarousel("repo",host)}
function renderVideos(){const host=$("video-list");host.replaceChildren();if(!state.videos.length){empty(host,"Próximamente, nuestros videos","Las publicaciones públicas aparecerán automáticamente.");return}for(const item of state.videos){const card=el("article","video-card");card.id="video-"+item.videoId;card.dataset.radarKind="video";const imgURL=safeURL(item.thumbnail);if(imgURL){const img=el("img");img.src=imgURL;img.alt="";img.loading="lazy";card.append(img)}card.append(el("div","meta",formatDate(item.publishedAt)),el("h3","",item.title));if(item.description){const details=el("details","video-description");details.append(el("summary","","Descripción"),el("p","",item.description));card.append(details)}const a=link(item.url,"Ver en YouTube ↗","article-link");if(a)card.append(a);host.append(card)}}
function setPeriod(period){state.period=period;document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.period===period)));if(period!=="date")$("archive-date").value="";renderNews()}
document.querySelectorAll("[data-period]").forEach(b=>b.addEventListener("click",()=>setPeriod(b.dataset.period)));
$("archive-date").addEventListener("change",()=>setPeriod($("archive-date").value?"date":"all"));
$("search").addEventListener("input",renderNews);$("category").addEventListener("change",renderNews);$("repo-search").addEventListener("input",renderRepos);
const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
const decks=new Map();
const track=$("news-track");
let newsResize;
function setupCarousel(kind,host){
  const shell=host.closest("[data-carousel]"), previous=decks.get(kind), cards=[...host.querySelectorAll("article")];
  if(previous?.raf)cancelAnimationFrame(previous.raf);if(previous?.timer)clearTimeout(previous.timer);
  const remembered=previous?.cards[previous.index]?.id;
  const index=Math.max(0,cards.findIndex(c=>c.id===remembered));
  const deck={kind,host,shell,cards,index:-1,position:index,direction:0,raf:0,timer:0,travel:0,stickyTop:0};
  decks.set(kind,deck);
  const dots=shell.querySelector(".carousel-dots");dots.replaceChildren();
  if(cards.length<=12)cards.forEach((card,i)=>{const b=el("button","carousel-dot");b.type="button";b.setAttribute("aria-label","Ir a "+card.querySelector("h3").textContent);b.addEventListener("click",()=>selectCard(deck,i));dots.append(b)});
  let selector=shell.querySelector(".carousel-select");
  if(cards.length>12){dots.hidden=true;selector=selector||el("select","carousel-select");selector.setAttribute("aria-label",kind==="news"?"Elegir noticia":"Elegir herramienta");selector.replaceChildren();cards.forEach((card,i)=>{const o=el("option","",card.querySelector("h3").textContent);o.value=i;selector.append(o)});selector.onchange=()=>selectCard(deck,Number(selector.value));if(!selector.parentElement)shell.append(selector);selector.hidden=false}else{dots.hidden=false;if(selector)selector.hidden=true}
  shell.dataset.empty=cards.length?"false":"true";
  shell.dataset.single=cards.length<2?"true":"false";
  host.dataset.deck=kind;
  if(!cards.length){shell.querySelector(".carousel-count").textContent="0 / 0";shell.querySelectorAll("[data-step]").forEach(b=>b.disabled=true)}
  drawDeck(deck,index);
  if(kind==="news"){newsResize?.disconnect();newsResize=new ResizeObserver(scheduleFocus);newsResize.observe(shell);measureNews(deck)}
  refreshFocus();
}
function measureNews(deck){
  // Native sticky travel, bounded so a large archive does not make the page endless.
  const n=deck.cards.length;
  const travel=n>1?Math.min(900,(n-1)*205):0;
  const top=Math.min(innerWidth<761?82:100,innerHeight-deck.shell.offsetHeight-16);
  deck.travel=travel;deck.stickyTop=top;
  track.style.setProperty("--wheel-travel",travel+"px");
  track.style.setProperty("--wheel-top",top+"px");
}
function drawDeck(deck,position){
  const {cards,shell,kind}=deck,n=cards.length;if(!n)return;
  const previous=deck.index;deck.direction=Math.sign(position-deck.position)||deck.direction;
  deck.position=Math.max(0,Math.min(n-1,position));deck.index=Math.round(deck.position);
  const vertical=kind==="news",still=reduceMotion.matches;
  for(let i=0;i<n;i++){
    const card=cards[i],d=i-deck.position,a=Math.abs(d),active=i===deck.index;
    const near=a<=1.6;
    const theta=Math.max(-1.6,Math.min(1.6,d))*Math.PI/3;
    const shift=vertical?Math.sin(theta)*92:d*100;
    const scale=vertical?1-Math.min(a,1.5)*.20:1;
    const rot=d*(vertical?-38:-31);
    card.classList.toggle("carousel-current",active);
    card.classList.toggle("carousel-neighbor",!active&&near);
    card.inert=!active;card.setAttribute("aria-hidden",String(!active));
    card.style.visibility=near&&(!still||active)?"visible":"hidden";
    card.style.zIndex=String(10-Math.round(a*5));
    card.style.opacity=String(still?(active?1:0):Math.max(0,1-a*.54));
    card.style.filter=still?"none":"blur("+Math.min(a,1.5)*3.3+"px)";
    card.style.transform=still?"none":(vertical?"translate3d(0,"+shift+"%,"+(-a*105)+"px) rotateX("+rot+"deg)":"translate3d("+shift+"%,0,0)")+" scale("+scale+")";
  }
  if(previous!==deck.index){
    shell.querySelector(".carousel-count").textContent=String(deck.index+1).padStart(2,"0")+" / "+String(n).padStart(2,"0");
    shell.querySelectorAll("[data-step]").forEach(b=>b.disabled=Number(b.dataset.step)<0?deck.index===0:deck.index===n-1);
    const selector=shell.querySelector(".carousel-select");if(selector)selector.value=String(deck.index);
    shell.querySelectorAll(".carousel-dot").forEach((b,i)=>b.setAttribute("aria-current",i===deck.index?"true":"false"));
  }
}
function syncNews(){
  const deck=decks.get("news");if(!deck)return;
  measureNews(deck);
  if(deck.cards.length<2)return;
  const progress=Math.max(0,Math.min(1,(deck.stickyTop-track.getBoundingClientRect().top)/deck.travel));
  drawDeck(deck,progress*(deck.cards.length-1));
}
function selectCard(deck,index){
  const n=deck.cards.length;if(!n)return;
  index=Math.max(0,Math.min(n-1,index));
  if(deck.kind==="news"){
    measureNews(deck);
    const target=scrollY+track.getBoundingClientRect().top-deck.stickyTop+(n>1?index/(n-1)*deck.travel:0);
    window.scrollTo({top:target,behavior:reduceMotion.matches?"instant":"smooth"});
    return;
  }
  cancelAnimationFrame(deck.raf);clearTimeout(deck.timer);
  if(reduceMotion.matches){drawDeck(deck,index);scheduleFocus();return}
  const from=deck.position,start=performance.now();
  function finish(){cancelAnimationFrame(deck.raf);clearTimeout(deck.timer);drawDeck(deck,index);scheduleFocus()}
  function tick(t){const f=Math.max(0,Math.min(1,(t-start)/560)),ease=f*f*(3-2*f);drawDeck(deck,from+(index-from)*ease);scheduleFocus();if(f<1)deck.raf=requestAnimationFrame(tick);else finish()}
  deck.raf=requestAnimationFrame(tick);deck.timer=setTimeout(finish,620);
}
for(const shell of document.querySelectorAll("[data-carousel]")){
  const kind=shell.dataset.carousel;
  const step=d=>{const deck=decks.get(kind);if(deck?.cards.length>1)selectCard(deck,deck.index+d)};
  shell.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>step(Number(b.dataset.step))));
  shell.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea"))return;const keys=kind==="news"?["ArrowUp","ArrowDown"]:["ArrowLeft","ArrowRight"];if(keys.includes(e.key)){e.preventDefault();step(e.key===keys[0]?-1:1)}});
  let x=0,y=0;
  shell.addEventListener("touchstart",e=>{x=e.changedTouches[0].clientX;y=e.changedTouches[0].clientY},{passive:true});
  shell.addEventListener("touchend",e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.3)step(dx<0?1:-1)},{passive:true});
  let wheelAt=0;
  shell.addEventListener("wheel",e=>{if(kind==="repo"&&Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>15&&decks.get(kind)?.cards.length>1){e.preventDefault();if(performance.now()-wheelAt>500){wheelAt=performance.now();step(e.deltaX>0?1:-1)}}},{passive:false});
}
Promise.all([fetch("./data/radar.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("HTTP");return r.json()}),fetch("./data/editorial-status.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{days:{}})]).then(([data,editorial])=>{const sort=(a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt);state.news=data.news.filter(n=>n.editorialStatus==="verified").sort((a,b)=>editorialDay(b).localeCompare(editorialDay(a))||sort(a,b));state.videos=data.videos.sort(sort);state.repositories=(data.repositories||[]).filter(x=>x.editorialStatus==="verified").sort(sort);state.ready=true;[...new Set(state.news.map(n=>n.category).filter(Boolean))].sort().forEach(c=>{const o=el("option","",c);o.value=c;$("category").append(o)});[...new Set(state.news.map(editorialDay))].forEach(day=>{const o=el("option","",prettyDay(day));o.value=day;$("archive-date").append(o)});const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Montevideo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const dayState=editorial.days?.[today];$("status").textContent=dayState?.newsStatus==="no_verified_news"?(dayState.noNewsStreak>=4?"Alerta editorial: cuatro días sin novedades verificadas. Estamos revisando las fuentes.":"Hoy no encontramos novedades que cumplan nuestros criterios de relevancia y verificación."):dayState?.newsStatus==="source_unavailable"?"No pudimos completar la consulta a las fuentes. Mostramos la última edición verificada.":dayState?.newsStatus==="news_published"?"Edición verificada de hoy · "+(data.updatedAt?"Actualizado "+formatDate(data.updatedAt):"Radar activo"):data.updatedAt?"Actualizado "+formatDate(data.updatedAt):"Sin publicaciones";$("total-news").textContent=state.news.length;$("total-repos").textContent=state.repositories.length;$("total-videos").textContent=state.videos.length;renderNews();renderRepos();renderVideos();document.body.dataset.dataState="ready"}).catch(()=>{$("status").textContent="No se pudo cargar el contenido." ;document.body.dataset.dataState="error"});

// Scroll-driven entrances remain reversible; vertical page navigation is never captured.
const guide=$("otto-guide"),guideTitle=$("guide-title"),guideKind=$("guide-kind"),guideIndex=$("guide-index"),guideBar=$("guide-progress"),guideLink=$("guide-link");
let focusFrame=0,activeCard=null,focusCards=[],lastScroll=scrollY,travel=0;
const sections=[...document.querySelectorAll("main > section")];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
function refreshFocus(){focusCards=Array.from(document.querySelectorAll("main article[data-radar-kind]"));scheduleFocus()}
function scheduleFocus(){if(!focusFrame){focusFrame=1;queueMicrotask(updateFocus)}}
function updateFocus(){
  focusFrame=0;syncNews();const focusY=innerHeight*.46;
  let section=sections[0],bestSection=Infinity;
  for(const sec of sections){const r=sec.getBoundingClientRect(),d=focusY>=r.top&&focusY<=r.bottom?0:Math.min(Math.abs(r.top-focusY),Math.abs(r.bottom-focusY));if(d<bestSection){bestSection=d;section=sec}const entry=clamp((innerHeight*.96-r.top)/(innerHeight*.45));sec.style.setProperty("--entry",reduceMotion.matches?1:entry)}
  const mode=section.id==="noticias"?"news":section.id==="repositorios"?"repo":section.id==="videos"?"video":"idle";
  const sr=section.getBoundingClientRect(),local=clamp((focusY-sr.top)/Math.max(sr.height,1));
  let best=null,distance=Infinity,relative=0;
  for(const card of focusCards){if(card.inert||card.dataset.radarKind!==mode)continue;const r=card.getBoundingClientRect();if(r.bottom<innerHeight*.12||r.top>innerHeight*.88)continue;const center=(r.top+r.bottom)/2;const d=focusY>=r.top&&focusY<=r.bottom?0:Math.min(Math.abs(r.top-focusY),Math.abs(r.bottom-focusY));if(d<distance){best=card;distance=d;relative=(center-focusY)/innerHeight}}
  if(best!==activeCard){activeCard?.classList.remove("is-focused");activeCard?.removeAttribute("data-active");activeCard=best;if(best){best.classList.add("is-focused");best.dataset.active="true"}}
  guide.dataset.active=best?"true":"false";
  document.body.dataset.radarMode=mode;
  const deck=decks.get(mode);
  const title=best?.querySelector("h3")?.textContent||"Explorá el radar";
  guideKind.textContent=mode==="news"?"NOTICIA EN FOCO":mode==="repo"?"HERRAMIENTA EN FOCO":mode==="video"?"VIDEO EN FOCO":"OTTO / GUÍA DEL RADAR";
  guideTitle.textContent=title;
  guideIndex.textContent=deck&&deck.cards.length?String(deck.index+1).padStart(2,"0")+" / "+String(deck.cards.length).padStart(2,"0"):"";
  guideLink.href=best?"#"+best.id:"#noticias";
  const scrollMax=Math.max(document.documentElement.scrollHeight-innerHeight,1),progress=clamp(scrollY/scrollMax);
  guideBar.style.transform="scaleX("+progress+")";
  if(scrollY!==lastScroll){travel=scrollY>lastScroll?1:-1;lastScroll=scrollY}
  window.radarFocus={active:!!best,relative,progress,mode,local,travel,slide:deck&&deck.cards.length>1?deck.position/(deck.cards.length-1):0,slideDirection:deck?.direction||0};
  updateEntrances();
  document.dispatchEvent(new CustomEvent("radar:focus",{detail:window.radarFocus}));
}
function layoutTop(node){let y=0;for(let e=node;e;e=e.offsetParent)y+=e.offsetTop;return y}
function updateEntrances(){
  const still=reduceMotion.matches,h=innerHeight;
  function reveal(node,delay=0,distance=45){
    const top=layoutTop(node)-scrollY,bottom=top+node.offsetHeight;
    const enter=clamp((h*(.98-delay)-top)/(h*.30)),exit=clamp((bottom-h*.035)/(h*.21));
    const value=still?1:Math.min(enter,exit);
    node.style.setProperty("--text-reveal",value);
    node.style.setProperty("--text-y",still?"0px":((1-enter)*distance-(1-exit)*distance*.85)+"px");
    if(node.matches("h1,h2"))node.classList.toggle("bloop-visible",!still&&top<h&&bottom>0);
  }
  const selectors=[
    [".hero > .eyebrow",0],[".hero > h1",.025],[".hero > p",.055],
    [".hero > .primary",.075],[".hero > .hero-counts",.095],[".hero > .otto-label",.075],
    [".section-heading .eyebrow",0],[".section-heading h2",.025],
    [".section-heading .channel-link",.055],[".section-heading .status",.06],
    [".section > .toolbar",.065],[".section > .results",.085],
    [".tool-carousel .carousel-controls",.045],[".tool-carousel .carousel-stage",.06],
    [".tool-carousel .carousel-dots",.10],[".tool-carousel .carousel-select",.10]
  ];
  for(const [selector,delay] of selectors)for(const node of document.querySelectorAll(selector))reveal(node,delay);
  // The approved sticky wheel keeps all of its geometry and continuous rotation.
  // Its controls reveal with the section, without translating the sticky container.
  const wheel=document.querySelector(".news-wheel"),tr=track.getBoundingClientRect();
  const entry=still?1:clamp((h*.99-tr.top)/(h*.32));
  wheel.style.setProperty("--wheel-assembly",entry);
  const cards=[...document.querySelectorAll("#video-list .video-card")];
  cards.forEach((card,i)=>{
    const top=layoutTop(card)-scrollY,bottom=top+card.offsetHeight,delay=(i%4)*.045;
    const enter=clamp((h*(.98-delay)-top)/(h*.38)),exit=clamp((bottom-h*.025)/(h*.25));
    const v=still?1:Math.min(enter,exit),dir=i%2===0?-1:1;
    card.style.setProperty("--video-reveal",v);
    card.style.setProperty("--video-x",still?"0px":(dir*(1-enter)*100-dir*(1-exit)*60)+"px");
    card.style.setProperty("--video-y",still?"0px":((1-enter)*76-(1-exit)*42)+"px");
    card.style.setProperty("--video-rot",still?"0deg":(dir*(1-enter)*9-dir*(1-exit)*5)+"deg");
  });
}
addEventListener("scroll",scheduleFocus,{passive:true});
addEventListener("resize",scheduleFocus,{passive:true});
document.addEventListener("focusin",scheduleFocus);
reduceMotion.addEventListener("change",()=>{for(const d of decks.values())drawDeck(d,d.position);scheduleFocus()});
for(const id of ["news","repo-list","video-list"])new MutationObserver(refreshFocus).observe($(id),{childList:true});
refreshFocus();

const reader=document.getElementById("news-reader");
let readerTrigger=null,readerScroll=0;
function openArticle(item,trigger){
  readerTrigger=trigger;
  const content=document.getElementById("reader-content");content.replaceChildren();
  content.append(el("div","meta",prettyDay(editorialDay(item))+" · "+item.category),el("h2","reader-title",item.title),el("p","reader-lead",item.summary));
  for(const section of item.sections||[])content.append(el("h3","",section.heading),el("p","",section.text));
  if(item.impact)content.append(el("h3","","Por qué importa"),el("p","",item.impact));
  content.append(el("h3","","Fuentes"));
  for(const source of item.sources||[]){const a=link(source.url,source.name||source.id,"article-link");if(a)content.append(a)}
  content.append(el("p","reader-note",item.reviewMode==="source_article"?"Redacción asistida por IA basada en la fuente original. No equivale a una comprobación independiente.":"Información elaborada a partir de las fuentes citadas."));
  reader.setAttribute("aria-label","Noticia completa");showReader(trigger);
}
function showReader(trigger){readerTrigger=trigger;readerScroll=window.scrollY;reader.showModal();reader.scrollTop=0;reader.querySelector(".reader-close").focus({preventScroll:true});}
function openTool(item,trigger){
  const content=$("reader-content");content.replaceChildren();
  content.append(el("div","meta",item.license+" · "+(item.language||"Open source")),el("h2","reader-title",item.title),el("p","reader-lead",item.summary),el("h3","","Para qué sirve"),el("p","",item.useCase),el("h3","","Cómo empezar"));
  if(item.steps?.length){const steps=el("ol","tool-steps");for(const step of item.steps)steps.append(el("li","",step));content.append(steps)}
  else content.append(el("p","","Consultá el README oficial antes de probar la herramienta."));
  content.append(el("h3","","Qué necesitás"),el("p","",item.requirements),el("h3","","Antes de utilizarla"),el("p","",item.caution),el("h3","","Enlaces oficiales"));
  const repo=link(item.url,"Abrir repositorio en GitHub ↗","article-link"),docs=link(item.readmeUrl,"Ver documentación (README) ↗","article-link");if(repo)content.append(repo);if(docs)content.append(docs);
  content.append(el("p","reader-note","Guía basada en la documentación del proyecto. No constituye una auditoría de seguridad ni una prueba de instalación."));
  reader.setAttribute("aria-label","Guía de herramienta");showReader(trigger);
}
reader.querySelector(".reader-close").addEventListener("click",()=>reader.close());
reader.addEventListener("click",e=>{if(e.target===reader)reader.close()});
reader.addEventListener("close",()=>{readerTrigger?.focus({preventScroll:true});window.scrollTo({top:readerScroll,behavior:"instant"});scheduleFocus()});
