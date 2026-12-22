"""Validate public data contract, not factual accuracy."""
import json
from pathlib import Path
from urllib.parse import urlsplit
from datetime import date as calendar_date, datetime, timezone
from zoneinfo import ZoneInfo
from collect import canonical, stamp

ROOT=Path(__file__).resolve().parents[1]
def check(condition,message):
    if not condition: raise ValueError(message)
def https(url):
    p=urlsplit(url)
    return p.scheme=="https" and bool(p.hostname) and not p.username and not p.password
def date(value):
    return isinstance(value,str) and stamp(value) is not None
def validate(config,data):
    sources={s["id"]:s for s in config["sources"]}
    check(len(sources)==len(config["sources"]),"Duplicate source")
    check(all(https(s["url"]) for s in sources.values()),"Invalid source URL")
    check(data["schemaVersion"]==1,"Unknown schema")
    check(data["updatedAt"] is None or date(data["updatedAt"]),"Invalid updatedAt")
    ids=set();urls=set()
    for collection in ("news","videos","repositories"):
        check(isinstance(data[collection],list),"Expected list")
        for item in data[collection]:
            check(bool(item["id"]) and item["id"] not in ids,"Duplicate or missing ID")
            ids.add(item["id"])
            check(bool(item["title"].strip()) and https(item["url"]),"Invalid title or URL")
            check(item["url"] not in urls,"Duplicate URL");urls.add(item["url"])
            check(date(item["publishedAt"]),"Missing timezone-aware publication date")
            if collection=="news":
                check(item["editorialStatus"]=="verified","Unverified news")
                check(all(item.get(k) for k in ("summary","impact","category","reviewNote","basis","sources")),"Missing editorial data")
                if item.get("reviewMode") in ("source_article","reviewed_article"):
                    check(isinstance(item.get("sections"),list) and 2<=len(item["sections"])<=3,"Missing full article")
                    check(all(isinstance(s,dict) and isinstance(s.get("heading"),str) and s["heading"].strip() and isinstance(s.get("text"),str) and s["text"].strip() for s in item["sections"]),"Invalid article section")
                check(date(item["sourcePublishedAt"]) and stamp(item["sourcePublishedAt"])<=stamp(item["publishedAt"]),"Invalid source date")
                if "editionDate" in item:
                    day=calendar_date.fromisoformat(item["editionDate"])
                    zone=ZoneInfo(config["editorial"]["timezone"])
                    pub=stamp(item["publishedAt"]).astimezone(zone).date()
                    source_day=stamp(item["sourcePublishedAt"]).astimezone(zone).date()
                    check(item.get("reviewMode")=="reviewed_article" and item.get("eventDate")==day.isoformat() and source_day==day<pub,"Invalid recovered edition date")
                check(item["basis"] in ("primary_announcement","independent_corroboration","research_publication","preprint"),"Invalid evidence basis")
                for ref in item["sources"]:
                    check(ref["id"] in sources and bool(ref.get("supports")),"Unknown or unsupported source")
                    source=sources[ref["id"]]
                    hosts=source.get("allowedHosts",[urlsplit(source["url"]).hostname.removeprefix("www.")])
                    check(https(ref["url"]) and canonical(ref["url"],hosts)==ref["url"],"Source hostname mismatch")
                check(any(r["url"]==item["url"] for r in item["sources"]),"Original source required")
                if item["basis"]=="independent_corroboration":
                    check(len({r["id"] for r in item["sources"]})>=2 and any(sources[r["id"]]["type"]=="independent" for r in item["sources"]),"Missing independent corroboration")
                if item["basis"]=="primary_announcement":
                    check(any(r["url"]==item["url"] and sources[r["id"]]["type"]=="primary" for r in item["sources"]),"Missing primary source")
                if any(sources[r["id"]]["type"]=="preprint" and r["url"]==item["url"] for r in item["sources"]):
                    check(item["basis"]=="preprint","Preprint not identified")
            elif collection=="repositories":
                check(item["editorialStatus"]=="verified" and item["url"]=="https://github.com/"+item["name"],"Invalid repo")
                check(all(item.get(k) for k in ("license","summary","useCase","requirements","caution","reviewNote","readmeUrl")),"Missing repository review")
                if item.get("reviewMode") in ("reviewed_guide","source_guide"):
                    check(isinstance(item.get("steps"),list) and 2<=len(item["steps"])<=4 and all(isinstance(x,str) and x.strip() for x in item["steps"]),"Invalid tool guide")
                check(item["license"]!="NOASSERTION" and date(item["lastPushAt"]) and https(item["readmeUrl"]),"Invalid repo metadata")
            else:
                check(item.get("channelId")==config["youtube"]["channelId"],"Wrong YouTube channel")
                check(item["url"]=="https://www.youtube.com/watch?v="+item["videoId"],"Invalid YouTube URL")
                check(item["id"]=="youtube:"+item["videoId"],"Invalid video ID")
                check(https(item["thumbnail"]) and urlsplit(item["thumbnail"]).hostname.endswith(".ytimg.com"),"Invalid thumbnail")
                check(isinstance(item["description"],str),"Invalid description")
    if ids: check(data["updatedAt"] is not None,"Missing update date")
    return True

def validate_editorial_status(state):
    check(state.get("schemaVersion")==1 and isinstance(state.get("days"),dict),"Invalid editorial status schema")
    for day,entry in state["days"].items():
        check(bool(__import__("re").fullmatch(r"\d{4}-\d{2}-\d{2}",day)),"Invalid editorial status date")
        check(entry.get("newsStatus") in ("news_published","no_verified_news","source_unavailable","search_not_run"),"Invalid news status")
        check(entry.get("executionStatus") in ("success","technical_incident","incomplete"),"Invalid execution status")
        check(entry.get("repoStatus") in ("recommended","not_found"),"Invalid repository status")
        check(isinstance(entry.get("noNewsStreak"),int) and entry["noNewsStreak"]>=0,"Invalid no-news streak")
        check((entry["noNewsStreak"]>0)==(entry["newsStatus"]=="no_verified_news"),"Inconsistent no-news streak")
        if entry["executionStatus"]=="success":
            check(entry["newsStatus"] in ("news_published","no_verified_news") and entry["repoStatus"]=="recommended","Incomplete edition marked successful")
    return True

if __name__=="__main__":
    config=json.loads((ROOT/"config/sources.json").read_text())
    data=json.loads((ROOT/"site/data/radar.json").read_text())
    validate(config,data)
    state_path=ROOT/"site/data/editorial-status.json"
    if state_path.exists():validate_editorial_status(json.loads(state_path.read_text()))
    print(f"Validation OK: {len(config['sources'])} sources, {len(data['news'])} news, {len(data['repositories'])} repositories, {len(data['videos'])} videos")
