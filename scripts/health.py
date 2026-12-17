"""Verify publication continuity and public snapshot; no credentials in web requests."""
import argparse
import json
import time
from datetime import datetime, timezone, timedelta
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from collect import ROOT, stamp
from editorial import read_json, daily_status
from validate import validate
from reserve import inventory
from editorial_policy import priority_streak_start, recovery_targets
from youtube import fetch as fetch_youtube, parse_feed

BASE="https://javiergz28.github.io/JG-NextGen-Radar/"
def missing_days(config,data,now,state=None):
    tz=ZoneInfo(config["editorial"]["timezone"])
    today=now.astimezone(tz)
    start=datetime.fromisoformat(config["editorial"]["monitoring"]["startDate"]).date()
    previous=today.date()-timedelta(days=1)
    days=[previous] if previous>=start else []
    if today.hour>=23 and today.date()>=start:days.append(today.date())
    return [str(d) for d in days if sum(
        i.get("editionDate",stamp(i["publishedAt"]).astimezone(tz).date().isoformat())==d.isoformat()
        for i in data["news"])<config["editorial"]["dailyMinimums"].get("news",1) and not (state or {}).get("days",{}).get(str(d),{}).get("newsStatus")=="no_verified_news"]

def snapshot_matches(expected,actual):
    return all(expected[k]==actual.get(k) for k in ("news","repositories","videos"))

def public_check(config,expected,expected_editorial):
    for attempt in range(3):
        try:
            req=Request(BASE+"data/radar.json?health="+str(time.time_ns()),headers={"Cache-Control":"no-cache","User-Agent":"JGNextGenRadar/0.1"})
            with urlopen(req,timeout=12) as response:
                data=json.loads(response.read(8*1024*1024))
            validate(config,data)
            with urlopen(Request(BASE+"?health="+str(time.time_ns()),headers={"Cache-Control":"no-cache"}),timeout=12) as response:
                if response.status!=200:raise ValueError("Page unavailable")
            req=Request(BASE+"data/editorial-status.json?health="+str(time.time_ns()),headers={"Cache-Control":"no-cache","User-Agent":"JGNextGenRadar/0.1"})
            with urlopen(req,timeout=12) as response:
                public_editorial=json.loads(response.read(8*1024*1024))
            if snapshot_matches(expected,data) and expected_editorial==public_editorial:return True
        except Exception:pass
        if attempt<2:time.sleep(5*(attempt+1))
    return False

def youtube_check(config,data,now,fetcher=fetch_youtube):
    """Compare the official feed with the saved edition independently of cron status."""
    channel=config["youtube"]["channelId"]
    try:
        videos=parse_feed(fetcher(channel),channel,now)
        if not videos and data["videos"]:
            raise ValueError("Unexpected empty YouTube feed")
        current={v["videoId"] for v in data["videos"]}
        return {"available":True,"matches":videos==data["videos"],
                "missingIds":[v["videoId"] for v in videos if v["videoId"] not in current],
                "latestId":videos[0]["videoId"] if videos else None}
    except Exception as exc:
        return {"available":False,"matches":False,"missingIds":[],"error":type(exc).__name__}

def main():
    p=argparse.ArgumentParser();p.add_argument("--output",required=True);args=p.parse_args()
    config=read_json(ROOT/"config/sources.json");data=read_json(ROOT/"site/data/radar.json");validate(config,data)
    now=datetime.now(timezone.utc)
    status=daily_status(data,config,now)
    state_path=ROOT/"site/data/editorial-status.json"
    editorial_state=read_json(state_path) if state_path.exists() else {"days":{}}
    today_state=editorial_state.get("days",{}).get(status["date"],{})
    targets=recovery_targets(status,today_state,config["editorial"]["dailyTargets"]["repositories"])
    result={"date":status["date"],"newsMinimumMet":status["newsMinimumMet"],"repoTargetMet":"repositories" not in targets,"reserve":inventory(data,now),"missingDays":missing_days(config,data,now,editorial_state),"editorialStatus":today_state,"recoveryTargets":targets,"priorityEditorialStreakStart":priority_streak_start(status["date"],today_state),"publicMatches":public_check(config,data,editorial_state),"youtube":youtube_check(config,data,now)}
    result["recoveredDays"]=sorted({i["editionDate"] for i in data["news"] if "editionDate" in i})
    with open(args.output,"w") as f:json.dump(result,f)
    print(json.dumps(result))
if __name__=="__main__":main()
