"""Report real editorial failures without publishing private details."""
import json,os,subprocess
from datetime import datetime,timezone
from editorial import daily_status,read_json
from collect import ROOT

def gh(*args):
    return subprocess.check_output(["gh",*args],text=True,timeout=25)
def main():
    cfg=read_json(ROOT/"config/sources.json")
    data=read_json(ROOT/"site/data/radar.json")
    s=daily_status(data,cfg,datetime.now(timezone.utc))
    title="Radar: recuperación editorial pendiente "+s["date"]
    needs_recovery=(os.environ.get("JOB_STATUS")!="success" or not s["newsMinimumMet"] or s["counts"]["repositories"]<cfg["editorial"]["dailyTargets"]["repositories"])
    existing=json.loads(gh("issue","list","--state","open","--search",title+" in:title","--json","number,title"))
    same=[x for x in existing if x["title"]==title]
    if needs_recovery and not same:
        gh("issue","create","--title",title,"--body","El flujo no completó todos los objetivos editoriales o falló al guardar/desplegar la edición. Consultar Radar Cloud. Radar Health intentará recuperar únicamente los faltantes; nunca publicar material sin validar.")
    elif not needs_recovery:
        for x in same:gh("issue","close",str(x["number"]),"--comment","Los objetivos editoriales del día están completos en el flujo; Radar Health comprueba la web pública por separado.")
if __name__=="__main__":main()
