import sys,json,re
from pathlib import Path
from PIL import Image
from io import BytesIO
root=Path('outputs/Buddhist_Sculpture_Archive').resolve()
sys.path.insert(0,str(root))
from collect import materialize, fetch, parallel
data=root/'data'
rows=json.loads((data/'catalogue.json').read_text(encoding='utf8'))
bad=re.compile(r'embroider|textile|painting|觀音鈕銅印',re.I)
removed=[r for r in rows if bad.search(r['title']+' '+r['medium'])]
kept=[r for r in rows if r not in removed]
assert len(removed)<30
audit=json.loads(Path('work/official-link-audit.json').read_text(encoding='utf8'))
reachable={r['id'] for r in audit if r.get('image_valid')}
seen={r['id'] for r in rows}
pool=json.loads(Path('work/buddha-final.json').read_text(encoding='utf8'))
pool += json.loads(Path('work/buddha-overseas.json').read_text(encoding='utf8'))
pool=list({r['id']:r for r in pool if r['id'] not in seen and r['dataset']=='statues'}.values())
def valid(r):
 title=r['title']+' '+r['medium']
 if re.search(r'paint|embroider|finial|mandorla|lotus pedestal|serpent hoods|\(base\)|portable temple|procession|halo for|vase|scroll|silk|觀音瓶|[瓶盞盒盆盤碗缽杯爐硯壺鐘觚]$',title,re.I):
  return False
 return bool(re.search(r'bronze|wood|stone|marble|sandstone|copper|lacquer|佛像|菩薩像|坐像|立像',title,re.I))
pool=[r for r in pool if valid(r)]
pool.sort(key=lambda r:(r['id']!='met-1993.477.3', r['id'] not in reachable, not r['id'].startswith('aic-')))
replacement=[]
for r in pool:
 if len(replacement)>=len(removed):break
 try:
  with Image.open(BytesIO(fetch(r['image_url']))) as im: im.load()
 except Exception:continue
 replacement.append(r)
assert len(replacement)==len(removed),(len(removed),len(replacement))
print('Removed:',[(r['id'],r['title']) for r in removed],flush=True)
print('Replacements:',[(r['id'],r['title']) for r in replacement],flush=True)
new=materialize(kept+replacement,data)
assert len(new)==419
(data/'photo_link_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf8')
