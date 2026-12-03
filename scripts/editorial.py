"""Editorial discovery and reviewed publication. Never infer truth from RSS."""
import argparse
import json
import re
import subprocess
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
from collect import canonical, iso, stamp, ROOT

def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))

def gh(path):
    return json.loads(subprocess.check_output(["gh","api",path],text=True,timeout=30))

def repo_metadata(name):
    if not re.fullmatch(r"[\w.-]+/[\w.-]+",name):
        raise ValueError("Invalid repository name")
    repo=gh("repos/"+name)
    if repo["archived"] or repo["disabled"] or repo.get("private"):
        raise ValueError("Repository unavailable for recommendation")
    readme=gh("repos/"+name+"/readme")
    license_id=(repo.get("license") or {}).get("spdx_id")
    if not license_id or license_id=="NOASSERTION":
        raise ValueError("License requires review")
    return {"id":"repo:"+repo["full_name"].lower(),"name":repo["full_name"],
            "url":repo["html_url"],"license":license_id,"language":repo.get("language"),
            "lastPushAt":repo["pushed_at"],"readmeUrl":readme["html_url"]}

def discover(config, days):
    now=datetime.now(timezone.utc)
    queries=config["editorial"]["repositoryTopics"]
    items={}
    for topic in queries:
        q=f"topic:{topic} archived:false pushed:>={(now-timedelta(days=days)).date()}"
        result=gh("search/repositories?"+urlencode({"q":q,"sort":"stars","order":"desc","per_page":20}))
        for repo in result["items"]:
            license_id=(repo.get("license") or {}).get("spdx_id")
            if not repo["archived"] and not repo.get("disabled") and not repo.get("private") and license_id not in (None,"NOASSERTION"):
                items[repo["full_name"]]={"name":repo["full_name"],"url":repo["html_url"],
                    "description":repo.get("description"),"license":license_id,"lastPushAt":repo["pushed_at"],
                    "stars":repo["stargazers_count"],"editorialStatus":"pending"}
    return sorted(items.values(),key=lambda x:(-x["stars"],x["name"]))

def require(condition,message):
    if not condition:
        raise ValueError(message)

def source_hosts(source):
    from urllib.parse import urlsplit
    return source.get("allowedHosts",[urlsplit(source["url"]).hostname.removeprefix("www.")])

def news_record(review,candidate,config,now):
    sources={s["id"]:s for s in config["sources"]}
    require(review["candidateId"]==candidate["id"],"Candidate mismatch")
    require(review.get("decision")=="approved","Review required")
    require(review.get("basis") in ("primary_announcement","independent_corroboration","research_publication","preprint"),"Evidence classification required")
    for key in ("title","summary","impact","category","reviewNote"):
        require(isinstance(review.get(key),str) and review[key].strip(),"Missing "+key)
    refs=[]
    for ref in review["sources"]:
        source=sources[ref["id"]]
        url=canonical(ref["url"],source_hosts(source))
        require(url and str(ref.get("supports","")).strip(),"Invalid evidence")
        refs.append({"id":source["id"],"name":source["name"],"url":url,"supports":ref["supports"]})
    require(any(r["id"]==candidate["sourceId"] and r["url"]==candidate["url"] for r in refs),"Original source required")
    basis=review["basis"]
    if basis=="primary_announcement":
        require(sources[candidate["sourceId"]]["type"]=="primary","Official source required")
    if basis=="independent_corroboration":
        require(len({r["id"] for r in refs})>=2 and any(sources[r["id"]]["type"]=="independent" for r in refs),"Independent corroboration required")
    if sources[candidate["sourceId"]]["type"]=="preprint":
        require(basis=="preprint","Preprint must be labeled")
    if basis=="research_publication":
        require(sources[candidate["sourceId"]]["type"] in ("research","primary"),"Research source required")
    if review.get("eventDate"):
        event=datetime.fromisoformat(review["eventDate"]).date()
        require(event<=now.astimezone(ZoneInfo(config["editorial"]["timezone"])).date(),"Future event")
    return {"id":candidate["id"],"url":candidate["url"],"title":review["title"],
            "summary":review["summary"],"impact":review["impact"],"category":review["category"],
            "publishedAt":iso(now),"sourcePublishedAt":candidate["publishedAt"],"eventDate":review.get("eventDate"),
            "editorialStatus":"verified","basis":basis,"reviewNote":review["reviewNote"],"sources":refs}

def repo_record(review, metadata, now):
    require(review.get("decision")=="approved","Repository review required")
    for key in ("title","summary","useCase","requirements","caution","reviewNote"):
        require(isinstance(review.get(key),str) and review[key].strip(),"Missing "+key)
    return {**metadata,**{k:review[k] for k in ("title","summary","useCase","requirements","caution","reviewNote")},
            "editorialStatus":"verified","publishedAt":iso(now)}

def add_unique(data, collection, item):
    if any(i["id"]==item["id"] or i["url"]==item["url"] for i in data[collection]):
        return False
    data[collection].append(item)
    return True

def daily_status(data,config,now):
    tz=ZoneInfo(config["editorial"]["timezone"])
    today=now.astimezone(tz).date()
    counts={k:sum(stamp(i["publishedAt"]).astimezone(tz).date()==today for i in data.get(k,[])) for k in ("news","repositories")}
    return {"date":str(today),"counts":counts,"newsMinimumMet":counts["news"]>=config["editorial"]["dailyMinimums"]["news"]}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    d=sub.add_parser("discover");d.add_argument("--days",type=int,default=30)
    sub.add_parser("status")
    publish=sub.add_parser("publish");publish.add_argument("--review",required=True,help="Reviewed JSON file or - for stdin")
    args=p.parse_args()
    config=read_json(ROOT/"config/sources.json")
    path=ROOT/"site/data/radar.json"
    data=read_json(path);data.setdefault("repositories",[])
    now=datetime.now(timezone.utc)
    if args.command=="discover":
        require(args.days>0,"Days must be positive")
        candidates=discover(config,args.days)
        dest=ROOT/".cache/repositories.json";dest.parent.mkdir(exist_ok=True)
        dest.write_text(json.dumps(candidates,ensure_ascii=False,indent=2)+"\n")
        print("REPOSITORY CANDIDATES",len(candidates))
        return
    if args.command=="status":
        print(json.dumps(daily_status(data,config,now),ensure_ascii=False))
        return
    import sys
    review=json.load(sys.stdin) if args.review=="-" else read_json(Path(args.review))
    changed=False
    if review.get("news"):
        candidates={x["id"]:x for x in read_json(ROOT/".cache/candidates.json")["candidates"]}
        for item in review["news"]:
            changed=add_unique(data,"news",news_record(item,candidates[item["candidateId"]],config,now)) or changed
    for item in review.get("repositories",[]):
        changed=add_unique(data,"repositories",repo_record(item,repo_metadata(item["name"]),now)) or changed
    if changed:
        data["updatedAt"]=iso(now)
        from validate import validate
        validate(config,data)
        tmp=path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");tmp.replace(path)
    print("CHANGED",changed,json.dumps(daily_status(data,config,now)))

if __name__=="__main__":
    main()
