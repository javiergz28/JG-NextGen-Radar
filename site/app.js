"use strict";
function render(target, items, empty) {
  const host = document.getElementById(target);
  host.replaceChildren();
  if (!items.length) { const p = document.createElement("p"); p.textContent = empty; host.append(p); return; }
  for (const item of items) {
    const card = document.createElement("article");
    const heading = document.createElement("h3");
    const link = document.createElement("a");
    try { const url = new URL(item.url); if (url.protocol !== "https:") continue; link.href = url.href; } catch { continue; }
    link.textContent = item.title; heading.append(link); card.append(heading);
    const p = document.createElement("p"); p.textContent = item.summary || item.publishedAt || ""; card.append(p);
    if (item.sources) for (const source of item.sources) {
      try { const url = new URL(source.url); if (url.protocol !== "https:") continue; const a = document.createElement("a"); a.href = url.href; a.textContent = source.name; card.append(a, document.createTextNode(" ")); } catch { continue; }
    }
    host.append(card);
  }
}
fetch("./data/radar.json").then(r => { if (!r.ok) throw Error("HTTP"); return r.json(); }).then(data => {
  render("news", data.news, "Todavía no hay noticias publicadas.");
  render("videos", data.videos, "La sincronización del canal aún no está activa.");
  document.getElementById("status").textContent = data.updatedAt ? "Última actualización: " + new Date(data.updatedAt).toLocaleString("es-UY") : "Base en desarrollo · Sin publicaciones";
}).catch(() => { document.getElementById("status").textContent = "No se pudo cargar el contenido."; });
