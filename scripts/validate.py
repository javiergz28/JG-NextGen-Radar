"""Validate the initial public data contract; not an editorial fact checker."""
import json
from pathlib import Path
from urllib.parse import urlparse
from datetime import datetime

ROOT = Path(__file__).resolve().parents[1]
def check(condition, message):
    if not condition:
        raise ValueError(message)
def https(url):
    p = urlparse(url)
    return p.scheme == "https" and bool(p.hostname)
def date(value):
    return isinstance(value, str) and bool(datetime.fromisoformat(value.replace("Z", "+00:00")).tzinfo)
config = json.loads((ROOT / "config/sources.json").read_text())
data = json.loads((ROOT / "site/data/radar.json").read_text())
sources = {s["id"]: s for s in config["sources"]}
check(len(sources) == len(config["sources"]), "Duplicate source ID")
check(all(https(s["url"]) for s in sources.values()), "Invalid source URL")
check(data["schemaVersion"] == 1, "Unknown schema")
check(data["updatedAt"] is None or date(data["updatedAt"]), "Invalid updatedAt")
ids = set()
for collection in ("news", "videos"):
    check(isinstance(data[collection], list), "Expected list")
    for item in data[collection]:
        check(bool(item["id"]) and item["id"] not in ids, "Duplicate or missing ID")
        ids.add(item["id"])
        check(bool(item["title"].strip()) and https(item["url"]), "Invalid title or URL")
        check(date(item["publishedAt"]), "Missing timezone-aware publication date")
        if collection == "news":
            check(bool(item["summary"].strip()), "Missing summary")
            check(item["editorialStatus"] == "verified", "Unverified news")
            check(bool(item["sources"]), "Missing sources")
            for ref in item["sources"]:
                check(ref["id"] in sources and https(ref["url"]), "Unknown or invalid source")
                host = urlparse(ref["url"]).hostname
                expected = urlparse(sources[ref["id"]]["url"]).hostname.removeprefix("www.")
                check(host == expected or host.endswith("." + expected), "Source hostname mismatch")
        else:
            check(urlparse(item["url"]).hostname in ("youtube.com", "www.youtube.com", "youtu.be"), "Invalid YouTube URL")
if ids:
    check(data["updatedAt"] is not None, "Missing update date")
print(f"Validation OK: {len(sources)} sources, {len(data['news'])} news, {len(data['videos'])} videos")
