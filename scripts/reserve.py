"""Bounded, reviewed editorial reserve; never exposed in the site tree."""
from datetime import timedelta
from article import validate_draft, validate_tool_draft, tool_source
from editorial import add_unique, news_record, repo_record, read_json
from collect import ROOT, stamp, iso

def available(reserve,data,kind,now):
    seen_ids={i["id"] for k in ("news","repositories","videos") for i in data[k]}
    seen_urls={i["url"] for k in ("news","repositories","videos") for i in data[k]}
    result=[]
    for entry in reserve[kind]:
        candidate=entry["candidate"]
        if candidate["id"] in seen_ids or candidate["url"] in seen_urls:continue
        if not stamp(entry["reviewedAt"])<=now<stamp(entry["expiresAt"]):continue
        if kind=="news" and not now-timedelta(days=7)<=stamp(candidate["publishedAt"])<=now:continue
        result.append(entry)
    return result

def recover(data,config,now,kind,verify_page,repo_metadata,readme,root=ROOT):
    reserve=read_json(root/"config/editorial-reserve.json")
    if reserve["schemaVersion"]!=1:raise ValueError("Invalid reserve schema")
    sources={s["id"]:s for s in config["sources"]}
    for entry in available(reserve,data,kind,now):
        c=entry["candidate"]
        try:
            if kind=="news":
                if sources[c["sourceId"]]["type"]!="primary":raise ValueError("Primary source required")
                body=verify_page(c,sources[c["sourceId"]])
                draft=validate_draft(entry["draft"],c["title"]+"\n"+body)
                r=news_record({"candidateId":c["id"],"decision":"approved","basis":"primary_announcement",**draft,
                  "category":entry["category"],"eventDate":None,"reviewNote":"Reserva editorial revisada; evidencia revalidada en la fuente oficial al publicar. No constituye verificación independiente.",
                  "sources":[{"id":c["sourceId"],"url":c["url"],"supports":"Anuncio original y alcance de la novedad."}]},c,config,now)
                r.update(sourceTitle=c["title"],reviewMode="reviewed_article",sections=draft["sections"])
            else:
                m=repo_metadata(c["name"])
                if any(m[k]!=c[k] for k in ("id","name","url","license")):raise ValueError("Repository identity or license changed")
                draft=validate_tool_draft(entry["draft"],tool_source(readme(m["name"])))
                r=repo_record({"decision":"approved","title":entry["title"],**draft,"reviewNote":"Reserva editorial revisada; README y licencia revalidados al publicar. No implica auditoría ni prueba práctica."},m,now)
                r.update(reviewMode="reviewed_guide",steps=draft["steps"])
            if add_unique(data,kind,r):
                print("RESERVE USED",kind,c["id"])
                return True
        except Exception as exc:print("Reserve rejected",kind,c["id"],type(exc).__name__)
    return False

def inventory(data,now,root=ROOT):
    r=read_json(root/"config/editorial-reserve.json")
    return {k:len(available(r,data,k,now)) for k in ("news","repositories")}
