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
function matches(item,query){return !query||fold([item.title,item.summary,item.description,item.category,item.name,item.useCase,item.impact,...(item.sources||[]).map(s=>s.name)].filter(Boolean).join(" ")).includes(query)}
function newsCard(item){const card=el("article","news-card");card.id="news-"+item.id;card.dataset.radarKind="news";const meta=el("div","meta");meta.append(el("span","verified",({primary_announcement:"Anuncio oficial",independent_corroboration:"Contrastada",research_publication:"Investigación",preprint:"Preprint"})[item.basis]||"Revisada"),el("span","",item.category||"Inteligencia artificial"),el("span","",prettyDay(editorialDay(item))));card.append(meta,el("h3","",item.title),el("p","",item.summary));if(item.reviewMode==="source_only")card.append(el("div","meta","Comprobación de fuente · Titular original"));if(item.impact)card.append(el("p","","Por qué importa: "+item.impact));card.append(el("div","meta","Incorporada al Radar: "+formatDate(item.publishedAt)));const sources=el("div","sources");sources.append(el("span","","Fuentes:"));for(const source of item.sources||[]){const a=link(source.url,source.name||source.id);if(a)sources.append(a)}card.append(sources);const a=link(item.url,"Leer fuente original ↗","article-link");if(a)card.append(a);return card}
function inPeriod(item){const day=editorialDay(item),today=dayOf(new Date());if(state.period==="today")return day===today;if(state.period==="week")return day>=monday(today)&&day<=shift(monday(today),6);if(state.period==="date")return day===$("archive-date").value;return true}
function renderNews(){const host=$("news");host.replaceChildren();if(!state.ready)return;const q=fold($("search").value.trim()),category=$("category").value;const items=state.news.filter(i=>inPeriod(i)&&(!category||category===i.category)&&matches(i,q));$("news-count").textContent=items.length+" de "+state.news.length+" noticias";if(!items.length)empty(host,"No hay coincidencias","Probá otros filtros o términos de búsqueda.");else items.forEach(item=>host.append(newsCard(item)));setupCarousel("news",host)}
function renderRepos(){const host=$("repo-list");host.replaceChildren();const q=fold($("repo-search").value.trim());const items=state.repositories.filter(i=>matches(i,q));$("repo-count").textContent=items.length+" de "+state.repositories.length+" repositorios";if(!items.length)empty(host,"No hay repositorios que coincidan","Probá otro término.");else for(const item of items){const card=el("article","news-card");card.id="repo-"+item.id.replace(/[^a-zA-Z0-9_-]/g,"-");card.dataset.radarKind="repo";card.append(el("div","meta",item.license+" · "+(item.language||"")+" · "+formatDate(item.publishedAt)),el("h3","",item.title),el("p","",item.summary),el("p","","Aplicación: "+item.useCase),el("p","","Requisitos: "+item.requirements),el("p","","Precaución: "+item.caution));const a=link(item.url,"Ver repositorio original ↗","article-link");if(a)card.append(a);host.append(card)}setupCarousel("repo",host)}
function renderVideos(){const host=$("video-list");host.replaceChildren();if(!state.videos.length){empty(host,"Próximamente, nuestros videos","Las publicaciones públicas aparecerán automáticamente.");return}for(const item of state.videos){const card=el("article","video-card");card.id="video-"+item.videoId;card.dataset.radarKind="video";const imgURL=safeURL(item.thumbnail);if(imgURL){const img=el("img");img.src=imgURL;img.alt="";img.loading="lazy";card.append(img)}card.append(el("div","meta",formatDate(item.publishedAt)),el("h3","",item.title));if(item.description){const details=el("details","video-description");details.append(el("summary","","Descripción"),el("p","",item.description));card.append(details)}const a=link(item.url,"Ver en YouTube ↗","article-link");if(a)card.append(a);host.append(card)}}
function setPeriod(period){state.period=period;document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.period===period)));if(period!=="date")$("archive-date").value="";renderNews()}
document.querySelectorAll("[data-period]").forEach(b=>b.addEventListener("click",()=>setPeriod(b.dataset.period)));
$("archive-date").addEventListener("change",()=>setPeriod($("archive-date").value?"date":"all"));
$("search").addEventListener("input",renderNews);$("category").addEventListener("change",renderNews);$("repo-search").addEventListener("input",renderRepos);
const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
const decks=new Map();
function setupCarousel(kind,host){
  const shell=host.closest("[data-carousel]"), previous=decks.get(kind), cards=[...host.querySelectorAll("article")];
  const remembered=previous?.cards[previous.index]?.id;previous?.animation?.cancel();
  const index=Math.max(0,cards.findIndex(c=>c.id===remembered));
  const deck={kind,host,shell,cards,index,animation:null};
  decks.set(kind,deck);
  const dots=shell.querySelector(".carousel-dots");dots.replaceChildren();
  cards.forEach((card,i)=>{const b=el("button","carousel-dot");b.type="button";b.setAttribute("aria-label","Ir a "+card.querySelector("h3").textContent);b.addEventListener("click",()=>showCard(deck,i,i>=deck.index?1:-1));dots.append(b)});
  if(cards.length>12){dots.hidden=true;const selector=shell.querySelector(".carousel-select")||el("select","carousel-select");selector.setAttribute("aria-label",kind==="news"?"Elegir noticia":"Elegir herramienta");selector.replaceChildren();cards.forEach((card,i)=>{const o=el("option","",card.querySelector("h3").textContent);o.value=i;selector.append(o)});selector.onchange=()=>showCard(deck,Number(selector.value),Number(selector.value)>=deck.index?1:-1);if(!selector.parentElement)shell.append(selector);selector.hidden=false}else{dots.hidden=false;const selector=shell.querySelector(".carousel-select");if(selector)selector.hidden=true}
  showCard(deck,index,0);
}
function showCard(deck,index,direction){
  const {cards,shell,host,kind}=deck,n=cards.length;
  if(!n){shell.dataset.empty="true";shell.querySelector(".carousel-count").textContent="0 / 0";shell.querySelectorAll("[data-step]").forEach(b=>b.disabled=true);scheduleFocus();return}
  shell.dataset.empty="false";
  const old=cards[deck.index],next=cards[(index+n)%n],change=old!==next;
  const oldFocused=old?.contains(document.activeElement);
  deck.animation?.cancel();host.querySelectorAll(".carousel-ghost").forEach(x=>x.remove());
  if(change&&direction&&!reduceMotion.matches&&old&&!old.hidden){
    const ghost=old.cloneNode(true);ghost.removeAttribute("id");ghost.removeAttribute("data-radar-kind");ghost.removeAttribute("data-active");ghost.classList.add("carousel-ghost");ghost.setAttribute("aria-hidden","true");ghost.inert=true;
    host.append(ghost);
    const transform=kind==="news"?"translateY("+(-direction*46)+"%) rotateX("+(direction*25)+"deg) scale(.86)":"translateX("+(-direction*104)+"%)";
    const out=ghost.animate([{opacity:1,transform:"none"},{opacity:0,transform}],{duration:400,easing:"cubic-bezier(.22,.7,.25,1)",fill:"forwards"});out.onfinish=()=>ghost.remove();out.oncancel=()=>ghost.remove();
  }
  deck.index=(index+n)%n;
  cards.forEach((c,i)=>{c.hidden=i!==deck.index;c.inert=i!==deck.index;c.classList.toggle("carousel-current",i===deck.index)});
  if(change&&direction&&!reduceMotion.matches){
    const start=kind==="news"?"translateY("+(direction*34)+"%) rotateX("+(-direction*28)+"deg) scale(.91)":"translateX("+(direction*104)+"%)";
    deck.animation=next.animate([{opacity:.35,transform:start},{opacity:1,transform:"none"}],{duration:490,easing:"cubic-bezier(.2,.75,.2,1)"});
  }
  shell.querySelector(".carousel-count").textContent=String(deck.index+1).padStart(2,"0")+" / "+String(n).padStart(2,"0");
  shell.querySelectorAll("[data-step]").forEach(b=>b.disabled=n<2);
  const selector=shell.querySelector(".carousel-select");if(selector)selector.value=String(deck.index);
  shell.querySelectorAll(".carousel-dot").forEach((b,i)=>b.setAttribute("aria-current",i===deck.index?"true":"false"));
  if(kind==="news"){for(const [selector,offset] of [[".wheel-prev",-1],[".wheel-next",1]]){const b=shell.querySelector(selector);b.querySelector("strong").textContent=cards[(deck.index+offset+n)%n].querySelector("h3").textContent}}
  if(oldFocused&&change)shell.querySelector(".carousel-controls button:not(:disabled)")?.focus({preventScroll:true});
  deck.direction=direction;
  refreshFocus();
}
for(const shell of document.querySelectorAll("[data-carousel]")){
  const kind=shell.dataset.carousel;
  const step=d=>{const deck=decks.get(kind);if(deck?.cards.length>1)showCard(deck,deck.index+d,d)};
  shell.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>step(Number(b.dataset.step))));
  shell.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea"))return;const keys=kind==="news"?["ArrowUp","ArrowDown"]:["ArrowLeft","ArrowRight"];if(keys.includes(e.key)){e.preventDefault();step(e.key===keys[0]?-1:1)}});
  let x=0,y=0;
  shell.addEventListener("touchstart",e=>{x=e.changedTouches[0].clientX;y=e.changedTouches[0].clientY},{passive:true});
  shell.addEventListener("touchend",e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.3)step(dx<0?1:-1)},{passive:true});
  let wheelAt=0;
  shell.addEventListener("wheel",e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>15&&decks.get(kind)?.cards.length>1){e.preventDefault();if(performance.now()-wheelAt>500){wheelAt=performance.now();step(e.deltaX>0?1:-1)}}},{passive:false});
}
fetch("./data/radar.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("HTTP");return r.json()}).then(data=>{const sort=(a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt);state.news=data.news.filter(n=>n.editorialStatus==="verified").sort((a,b)=>editorialDay(b).localeCompare(editorialDay(a))||sort(a,b));state.videos=data.videos.sort(sort);state.repositories=(data.repositories||[]).filter(x=>x.editorialStatus==="verified").sort(sort);state.ready=true;[...new Set(state.news.map(n=>n.category).filter(Boolean))].sort().forEach(c=>{const o=el("option","",c);o.value=c;$("category").append(o)});[...new Set(state.news.map(editorialDay))].forEach(day=>{const o=el("option","",prettyDay(day));o.value=day;$("archive-date").append(o)});$("status").textContent=data.updatedAt?"Actualizado "+formatDate(data.updatedAt):"Sin publicaciones";$("total-news").textContent=state.news.length;$("total-repos").textContent=state.repositories.length;$("total-videos").textContent=state.videos.length;renderNews();renderRepos();renderVideos();document.body.dataset.dataState="ready"}).catch(()=>{$("status").textContent="No se pudo cargar el contenido." ;document.body.dataset.dataState="error"});

// Scroll-driven entrances remain reversible; vertical page navigation is never captured.
const guide=$("otto-guide"),guideTitle=$("guide-title"),guideKind=$("guide-kind"),guideIndex=$("guide-index"),guideBar=$("guide-progress"),guideLink=$("guide-link");
let focusFrame=0,activeCard=null,focusCards=[],lastScroll=scrollY,travel=0;
const sections=[...document.querySelectorAll("main > section")];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
function refreshFocus(){focusCards=Array.from(document.querySelectorAll("main article[data-radar-kind]:not([hidden])"));scheduleFocus()}
function scheduleFocus(){if(!focusFrame){focusFrame=1;queueMicrotask(updateFocus)}}
function updateFocus(){
  focusFrame=0;const focusY=innerHeight*.46;
  let section=sections[0],bestSection=Infinity;
  for(const sec of sections){const r=sec.getBoundingClientRect(),d=focusY>=r.top&&focusY<=r.bottom?0:Math.min(Math.abs(r.top-focusY),Math.abs(r.bottom-focusY));if(d<bestSection){bestSection=d;section=sec}const entry=clamp((innerHeight*.96-r.top)/(innerHeight*.45));sec.style.setProperty("--entry",reduceMotion.matches?1:entry)}
  const mode=section.id==="noticias"?"news":section.id==="repositorios"?"repo":section.id==="videos"?"video":"idle";
  const sr=section.getBoundingClientRect(),local=clamp((focusY-sr.top)/Math.max(sr.height,1));
  let best=null,distance=Infinity,relative=0;
  for(const card of focusCards){if(card.hidden||card.dataset.radarKind!==mode)continue;const r=card.getBoundingClientRect();if(r.bottom<innerHeight*.12||r.top>innerHeight*.88)continue;const center=(r.top+r.bottom)/2;const d=focusY>=r.top&&focusY<=r.bottom?0:Math.min(Math.abs(r.top-focusY),Math.abs(r.bottom-focusY));if(d<distance){best=card;distance=d;relative=(center-focusY)/innerHeight}}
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
  window.radarFocus={active:!!best,relative,progress,mode,local,travel,slide:deck&&deck.cards.length>1?deck.index/(deck.cards.length-1):0,slideDirection:deck?.direction||0};
  document.dispatchEvent(new CustomEvent("radar:focus",{detail:window.radarFocus}));
}
addEventListener("scroll",scheduleFocus,{passive:true});
addEventListener("resize",scheduleFocus,{passive:true});
document.addEventListener("focusin",scheduleFocus);
reduceMotion.addEventListener("change",scheduleFocus);
for(const id of ["news","repo-list","video-list"])new MutationObserver(refreshFocus).observe($(id),{childList:true});
refreshFocus();
