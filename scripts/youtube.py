"""Synchronize the recent public uploads from the official YouTube Atom feed."""
import json
import re
import time
from datetime import datetime, timezone
from urllib.parse import urlencode, urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
from collect import ROOT, iso, stamp
from validate import validate

NS={"a":"http://www.w3.org/2005/Atom","yt":"http://www.youtube.com/xml/schemas/2015","m":"http://search.yahoo.com/mrss/"}
CHANNEL_RE=re.compile(r"UC[A-Za-z0-9_-]{22}")
VIDEO_RE=re.compile(r"[A-Za-z0-9_-]{11}")

def parse_feed(raw,channel,now):
    if not CHANNEL_RE.fullmatch(channel):
        raise ValueError("Invalid channel ID")
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("Unexpected XML declaration")
    root=ET.fromstring(raw)
    if root.tag!="{"+NS["a"]+"}feed":
        raise ValueError("Not an Atom feed")
    if root.findtext("yt:channelId",namespaces=NS) not in (channel,channel[2:]):
        raise ValueError("Wrong feed channel")
    videos={}
    for entry in root.findall("a:entry",NS):
        vid=entry.findtext("yt:videoId",namespaces=NS) or ""
        if not VIDEO_RE.fullmatch(vid) or entry.findtext("yt:channelId",namespaces=NS)!=channel:
            raise ValueError("Unexpected video or channel")
        published=stamp(entry.findtext("a:published",namespaces=NS) or "")
        if not published:
            raise ValueError("Missing publication date")
        if published>now:
            continue
        title=(entry.findtext("a:title",namespaces=NS) or "").strip()
        if not title:
            raise ValueError("Missing title")
        thumbnail=entry.find("m:group/m:thumbnail",NS)
        thumb=thumbnail.get("url","") if thumbnail is not None else ""
        u=urlsplit(thumb)
        if u.scheme!="https" or not (u.hostname or "").endswith(".ytimg.com") or not u.path.startswith("/vi/"+vid+"/"):
            thumb="https://i.ytimg.com/vi/"+vid+"/hqdefault.jpg"
        videos[vid]={"id":"youtube:"+vid,"videoId":vid,"channelId":channel,
            "title":title,"url":"https://www.youtube.com/watch?v="+vid,"thumbnail":thumb,
            "description":(entry.findtext("m:group/m:description",namespaces=NS) or "").strip(),
            "publishedAt":iso(published)}
    return sorted(videos.values(),key=lambda x:x["publishedAt"],reverse=True)

def fetch(channel):
    url="https://www.youtube.com/feeds/videos.xml?"+urlencode({"channel_id":channel})
    request=Request(url,headers={"User-Agent":"JGNextGenRadar/0.1 (RSS reader)","Accept":"application/atom+xml"})
    for attempt in range(4):
        try:
            with urlopen(request,timeout=15) as response:
                if urlsplit(response.url).hostname!="www.youtube.com":
                    raise ValueError("Unexpected feed redirect")
                raw=response.read(2*1024*1024+1)
            if len(raw)>2*1024*1024:
                raise ValueError("Oversize feed")
            return raw
        except (OSError,ValueError):
            if attempt==3: raise
            time.sleep(5*2**attempt)

def unavailable(exc):
    """YouTube-side outage (5xx, timeout, network): keep the last snapshot instead of failing."""
    if isinstance(exc,HTTPError):return exc.code>=500
    return isinstance(exc,(URLError,TimeoutError,ConnectionError))

def main():
    config=json.loads((ROOT/"config/sources.json").read_text())
    channel=config["youtube"]["channelId"]
    if not isinstance(channel,str) or not CHANNEL_RE.fullmatch(channel):
        raise ValueError("Channel not configured")
    path=ROOT/"site/data/radar.json"
    data=json.loads(path.read_text())
    now=datetime.now(timezone.utc)
    try:
        raw=fetch(channel)
    except OSError as exc:
        if not unavailable(exc):raise
        print("::warning title=YouTube no disponible::El feed oficial no respondió ("+type(exc).__name__+"); se conserva la última edición. Radar Health vuelve a comprobarlo.")
        return
    videos=parse_feed(raw,channel,now)
    if not videos and data["videos"]:
        raise ValueError("Unexpected empty feed; preserving last successful snapshot")
    if videos==data["videos"]:
        print("UNCHANGED",len(videos),"videos")
        return
    data["videos"]=videos
    data["updatedAt"]=iso(now)
    validate(config,data)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    tmp.replace(path)
    print("SYNCED",len(videos),"recent public videos")

if __name__=="__main__":
    main()
