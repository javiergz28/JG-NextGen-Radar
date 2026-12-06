"""Generate static content in the deployment workspace, without tracking duplicate data."""
import json
from pathlib import Path
from html import escape
from collect import ROOT
from validate import validate
def main():
    path=ROOT/"site/index.html"
    data=json.loads((ROOT/"site/data/radar.json").read_text())
    config=json.loads((ROOT/"config/sources.json").read_text())
    validate(config,data)
    html=path.read_text()
    for target,collection in (("news","news"),("repo-list","repositories"),("video-list","videos")):
        cards=[]
        for item in data[collection]:
            title=escape(item["title"]);url=escape(item["url"],quote=True)
            summary=escape(item.get("summary",""))
            detail=""
            if item.get("sections"):
                detail="<details><summary>Leer noticia completa</summary>"+"".join("<h4>"+escape(x["heading"])+"</h4><p>"+escape(x["text"])+"</p>" for x in item["sections"])+"</details>"
            cards.append(f'<article class="news-card"><h3><a href="{url}">{title}</a></h3><p>{summary}</p>{detail}</article>')
        marker=f'id="{target}"'
        start=html.index(">",html.index(marker))+1
        end=html.index("</div>",start)
        html=html[:start]+"".join(cards)+html[end:]
    path.write_text(html,encoding="utf-8")
if __name__=="__main__":main()
