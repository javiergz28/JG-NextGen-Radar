"""Collect source candidates, never publish or mark as verified."""
import argparse
import concurrent.futures
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 16 * 1024 * 1024

def host_ok(url, allowed):
    p = urlsplit(url)
    return p.scheme == "https" and p.username is None and p.password is None and any(
        p.hostname == h or (p.hostname or "").endswith("." + h) for h in allowed)

def canonical(url, allowed):
    p = urlsplit(url.strip())
    if p.scheme == "http":
        p = p._replace(scheme="https")
    if not host_ok(p.geturl(), allowed):
        return None
    query = urlencode([(k,v) for k,v in parse_qsl(p.query, keep_blank_values=True)
                       if not k.lower().startswith("utm_") and k.lower() not in ("fbclid","gclid")])
    return urlunsplit(("https", p.netloc.lower(), p.path.rstrip("/") or "/", query, ""))

def stamp(value):
    try:
        d = parsedate_to_datetime(value)
    except (ValueError, TypeError, OverflowError):
        try:
            d = datetime.fromisoformat(value.replace("Z","+00:00"))
        except (ValueError, AttributeError):
            return None
    return d.astimezone(timezone.utc) if d.tzinfo else None

def iso(d):
    return d.isoformat().replace("+00:00","Z")

def key(title):
    return " ".join(re.findall(r"\w+", unicodedata.normalize("NFKC", title).casefold()))

def field(node, *names):
    for name in names:
        for child in node:
            if child.tag.split("}")[-1] == name and child.text:
                return child.text.strip()
    return ""

def parse(raw, source, now, days):
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("XML declarations not supported")
    root = ET.fromstring(raw)
    if root.tag.split("}")[-1] not in ("rss", "feed", "RDF"):
        raise ValueError("Not an RSS/Atom feed")
    items = []
    count = 0
    for node in root.iter():
        if node.tag.split("}")[-1] not in ("item","entry"):
            continue
        count += 1
        title = " ".join(field(node,"title").split())
        url = field(node,"link")
        if not url:
            url = next((c.get("href","") for c in node if c.tag.split("}")[-1]=="link"
                        and c.get("rel","alternate")=="alternate"), "")
        published = stamp(field(node,"pubDate","published","date"))
        url = canonical(url, source["allowedHosts"])
        if not title or not url or not published or published > now or published < now-timedelta(days=days):
            continue
        items.append({"id":hashlib.sha256(url.encode()).hexdigest()[:24],
                      "title":title,"url":url,"publishedAt":iso(published),
                      "sourceId":source["id"],"sourceName":source["name"],
                      "sourceType":source["type"],"editorialStatus":"pending",
                      "eventDate":None,"titleKey":key(title)})
    return items, count

def collect(source, now, days):
    if not source.get("feed"):
        return [], {"sourceId":source["id"],"state":"pending_adapter"}
    try:
        if not host_ok(source["feed"],source["allowedHosts"]):
            raise ValueError("Feed host not authorized")
        request = Request(source["feed"],headers={"User-Agent":"JGNextGenRadar/0.1 (RSS reader)","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"})
        with urlopen(request, timeout=15) as response:
            if not host_ok(response.url,source["allowedHosts"]):
                raise ValueError("Redirect outside authorized domains")
            raw = response.read(MAX_BYTES+1)
        if len(raw)>MAX_BYTES:
            raise ValueError("Feed exceeds technical size limit")
        items,total = parse(raw, source, now, days)
        return items, {"sourceId":source["id"],"state":"ok","read":total,"candidates":len(items)}
    except Exception as exc:
        return [], {"sourceId":source["id"],"state":"error","error":str(exc)}

def deduplicate(items):
    by_url = {}
    for item in sorted(items,key=lambda x:(x["publishedAt"],x["sourceId"]),reverse=True):
        if item["url"] not in by_url:
            by_url[item["url"]] = item
    unique = list(by_url.values())
    groups = {}
    for item in unique:
        groups.setdefault(item["titleKey"],[]).append(item)
    for group in groups.values():
        if len(group)>1:
            for item in group:
                item["possibleDuplicates"] = [x["id"] for x in group if x is not item]
    return unique

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--days",type=int,default=7,help="Lookback; adjustable")
    p.add_argument("--output",type=Path,default=ROOT/".cache/candidates.json")
    args=p.parse_args()
    if args.days<1:
        p.error("--days must be positive")
    config=json.loads((ROOT/"config/sources.json").read_text())
    now=datetime.now(timezone.utc)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results=list(pool.map(lambda s:collect(s,now,args.days),config["sources"]))
    items=[i for batch,_ in results for i in batch]
    unique=deduplicate(items)
    reports=[report for _,report in results]
    output={"collectedAt":iso(now),"lookbackDays":args.days,"sources":reports,"duplicatesRemoved":len(items)-len(unique),"candidates":unique}
    path=args.output.resolve()
    if path.is_relative_to((ROOT/"site").resolve()):
        p.error("Candidate output cannot be in the public site")
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    temp.replace(path)
    for report in reports:
        print(report["sourceId"],report["state"],report.get("candidates",""),report.get("error",""))
    print("CANDIDATES",len(unique),"EXACT DUPLICATES REMOVED",output["duplicatesRemoved"],"POSSIBLE DUPLICATES",sum("possibleDuplicates" in x for x in unique))
    print("OUTPUT",path)
    return 0 if any(r["state"]=="ok" for r in reports) else 1

if __name__=="__main__":
    raise SystemExit(main())
