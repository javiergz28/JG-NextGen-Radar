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
function newsCard(item){const card=el("article","news-card");card.id="news-"+item.id;card.dataset.radarKind="news";const meta=el("div","meta");meta.append(el("span","verified",({primary_announcement:"Anuncio oficial",independent_corroboration:"Contrastada",research_publication:"Investigación",preprint:"Preprint"})[item.basis]||"Revisada"),el("span","",item.category||"Inteligencia artificial"));card.append(meta,el("h3","",item.title),el("p","",item.summary));if(item.reviewMode==="source_only")card.append(el("div","meta","Comprobación de fuente · Titular original"));if(item.impact)card.append(el("p","","Por qué importa: "+item.impact));card.append(el("div","meta","Incorporada al Radar: "+formatDate(item.publishedAt)));const sources=el("div","sources");sources.append(el("span","","Fuentes:"));for(const source of item.sources||[]){const a=link(source.url,source.name||source.id);if(a)sources.append(a)}card.append(sources);const a=link(item.url,"Leer fuente original ↗","article-link");if(a)card.append(a);return card}
function inPeriod(item){const day=editorialDay(item),today=dayOf(new Date());if(state.period==="today")return day===today;if(state.period==="week")return day>=monday(today)&&day<=shift(monday(today),6);if(state.period==="date")return day===$("archive-date").value;return true}
function renderNews(){const host=$("news");host.replaceChildren();if(!state.ready)return;const q=fold($("search").value.trim()),category=$("category").value;const items=state.news.filter(i=>inPeriod(i)&&(!category||category===i.category)&&matches(i,q));$("news-count").textContent=items.length+" de "+state.news.length+" noticias";if(!items.length){empty(host,"No hay coincidencias","Probá otros filtros o términos de búsqueda.");return}let previous="";for(const item of items){const day=editorialDay(item);if(day!==previous){const heading=el("h3","day-heading",prettyDay(day));host.append(heading);previous=day}host.append(newsCard(item))}}
function renderRepos(){const host=$("repo-list");host.replaceChildren();const q=fold($("repo-search").value.trim());const items=state.repositories.filter(i=>matches(i,q));$("repo-count").textContent=items.length+" de "+state.repositories.length+" repositorios";if(!items.length){empty(host,"No hay repositorios que coincidan","Probá otro término.");return}for(const item of items){const card=el("article","news-card");card.id="repo-"+item.id.replace(/[^a-zA-Z0-9_-]/g,"-");card.dataset.radarKind="repo";card.append(el("div","meta",item.license+" · "+(item.language||"")+" · "+formatDate(item.publishedAt)),el("h3","",item.title),el("p","",item.summary),el("p","","Aplicación: "+item.useCase),el("p","","Requisitos: "+item.requirements),el("p","","Precaución: "+item.caution));const a=link(item.url,"Ver repositorio original ↗","article-link");if(a)card.append(a);host.append(card)}}
function renderVideos(){const host=$("video-list");host.replaceChildren();if(!state.videos.length){empty(host,"Próximamente, nuestros videos","Las publicaciones públicas aparecerán automáticamente.");return}for(const item of state.videos){const card=el("article","video-card");card.id="video-"+item.videoId;card.dataset.radarKind="video";const imgURL=safeURL(item.thumbnail);if(imgURL){const img=el("img");img.src=imgURL;img.alt="";img.loading="lazy";card.append(img)}card.append(el("div","meta",formatDate(item.publishedAt)),el("h3","",item.title));if(item.description){const details=el("details","video-description");details.append(el("summary","","Descripción"),el("p","",item.description));card.append(details)}const a=link(item.url,"Ver en YouTube ↗","article-link");if(a)card.append(a);host.append(card)}}
function setPeriod(period){state.period=period;document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.period===period)));if(period!=="date")$("archive-date").value="";renderNews()}
document.querySelectorAll("[data-period]").forEach(b=>b.addEventListener("click",()=>setPeriod(b.dataset.period)));
$("archive-date").addEventListener("change",()=>setPeriod($("archive-date").value?"date":"all"));
$("search").addEventListener("input",renderNews);$("category").addEventListener("change",renderNews);$("repo-search").addEventListener("input",renderRepos);
fetch("./data/radar.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("HTTP");return r.json()}).then(data=>{const sort=(a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt);state.news=data.news.filter(n=>n.editorialStatus==="verified").sort((a,b)=>editorialDay(b).localeCompare(editorialDay(a))||sort(a,b));state.videos=data.videos.sort(sort);state.repositories=(data.repositories||[]).filter(x=>x.editorialStatus==="verified").sort(sort);state.ready=true;[...new Set(state.news.map(n=>n.category).filter(Boolean))].sort().forEach(c=>{const o=el("option","",c);o.value=c;$("category").append(o)});[...new Set(state.news.map(editorialDay))].forEach(day=>{const o=el("option","",prettyDay(day));o.value=day;$("archive-date").append(o)});$("status").textContent=data.updatedAt?"Actualizado "+formatDate(data.updatedAt):"Sin publicaciones";$("total-news").textContent=state.news.length;$("total-repos").textContent=state.repositories.length;$("total-videos").textContent=state.videos.length;renderNews();renderRepos();renderVideos();document.body.dataset.dataState="ready"}).catch(()=>{$("status").textContent="No se pudo cargar el contenido." ;document.body.dataset.dataState="error"});

// A reversible, scroll-driven focus layer. No content is hidden while reading.
const guide=$("otto-guide"),guideTitle=$("guide-title"),guideKind=$("guide-kind"),guideIndex=$("guide-index"),guideBar=$("guide-progress"),guideLink=$("guide-link");
let focusFrame=0,activeCard=null,focusCards=[];
function refreshFocus(){
  focusCards=Array.from(document.querySelectorAll("main article[data-radar-kind]"));
  scheduleFocus();
}
function scheduleFocus(){if(!focusFrame){focusFrame=1;queueMicrotask(updateFocus)}}
function updateFocus(){
  focusFrame=0;
  const focusY=innerHeight*.43;
  let best=null,distance=Infinity,relative=0;
  for(const card of focusCards){
    const r=card.getBoundingClientRect();
    if(r.bottom<innerHeight*.16||r.top>innerHeight*.84)continue;
    const center=(r.top+r.bottom)/2;
    const d=focusY>=r.top&&focusY<=r.bottom?0:Math.min(Math.abs(r.top-focusY),Math.abs(r.bottom-focusY));
    if(d<distance){best=card;distance=d;relative=(center-focusY)/innerHeight;}
  }
  const index=best?focusCards.indexOf(best):-1;
  if(best!==activeCard){
    activeCard?.classList.remove("is-focused");
    if(activeCard)activeCard.removeAttribute("data-active");
    activeCard=best;
    if(best){best.classList.add("is-focused");best.dataset.active="true";}
    guide.dataset.active=best?"true":"false";
    document.body.dataset.radarMode=best?best.dataset.radarKind:"idle";
    if(best){
      guideKind.textContent=best.dataset.radarKind==="news"?"NOTICIA EN FOCO":best.dataset.radarKind==="repo"?"REPOSITORIO EN FOCO":"VIDEO EN FOCO";
      guideTitle.textContent=best.querySelector("h3")?.textContent||"";
      guideIndex.textContent=String(index+1).padStart(2,"0")+" / "+String(focusCards.length).padStart(2,"0");
      guideLink.href="#"+best.id;
    }else{
      guideKind.textContent="OTTO / GUÍA DEL RADAR";
      guideTitle.textContent="Explorá el radar";
      guideIndex.textContent="";
      guideLink.href="#noticias";
    }
  }
  const scrollMax=Math.max(document.documentElement.scrollHeight-innerHeight,1);
  const progress=Math.max(0,Math.min(1,scrollY/scrollMax));
  guideBar.style.transform="scaleX("+progress+")";
  window.radarFocus={active:!!best,relative,progress};
  document.dispatchEvent(new CustomEvent("radar:focus",{detail:window.radarFocus}));
}
addEventListener("scroll",scheduleFocus,{passive:true});
addEventListener("resize",scheduleFocus,{passive:true});
document.addEventListener("focusin",scheduleFocus);
new MutationObserver(refreshFocus).observe($("news"),{childList:true});
new MutationObserver(refreshFocus).observe($("repo-list"),{childList:true});
new MutationObserver(refreshFocus).observe($("video-list"),{childList:true});
refreshFocus();
