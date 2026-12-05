"""Persistent, idempotent museum-run records backed by Collection GLBs."""
import json,time,uuid
from pathlib import Path
import studio_backend as studio
HOME=studio.DATA/'museum-runs'
def list_runs():
 rows=[]
 with studio.LOCK:
  for p in HOME.glob('*.json'):
   try:
    row=json.loads(p.read_text(encoding='utf8'));folder=studio.DATA/'works'/row['work']['id']
    if not (folder/'record.json').exists() or not (folder/'sculpture.glb').exists():continue
    row['work']=json.loads((folder/'record.json').read_text(encoding='utf8'));rows.append(row)
   except (OSError,ValueError):continue
 return sorted(rows,key=lambda r:r['created'],reverse=True)
def save(body):
 ident=studio.work_id(body.get('run_id'))
 with studio.LOCK:
  HOME.mkdir(parents=True,exist_ok=True);path=HOME/(ident+'.json')
  if path.exists():return json.loads(path.read_text(encoding='utf8'))
  raw=studio.unpack(body.get('glb'),'glb',96_000_000);png=studio.unpack(body.get('png'),'png',8_000_000)
  if not raw:raise ValueError('Provide a complete museum GLB.')
  workid=uuid.uuid5(uuid.NAMESPACE_URL,'museum-session:'+ident).hex
  folder=studio.DATA/'works'/workid;folder.mkdir(parents=True,exist_ok=True)
  provenance=body.get('provenance',[])[:100]
  cleaned=[{k:studio.text(p.get(k,''),1500 if k=='source' else 300) for k in ('title','key','source','method')} for p in provenance]
  work=dict(id=workid,title=studio.text(body.get('title','Museum run'),120),created=time.time(),notes=studio.text(body.get('notes',''),3000),method='agent-composition',provenance=cleaned,png=bool(png),glb=True,review='needs-author-review',study=True,museum_run=ident)
  (folder/'sculpture.glb').write_bytes(raw)
  if png:(folder/'preview.png').write_bytes(png)
  studio.atomic_json(folder/'record.json',work)
  timeline=body.get('timeline',[])
  if not isinstance(timeline,list):timeline=[]
  row={'id':ident,'created':time.time(),'work':work,'duration':max(0,min(360,float(body.get('duration',360)))),'status':'complete' if body.get('status')=='complete' else 'interrupted','timeline':timeline[-1200:]}
  studio.atomic_json(path,row);return row
