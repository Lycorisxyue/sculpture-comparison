import json,urllib.request,urllib.parse,concurrent.futures
from pathlib import Path
base='http://127.0.0.1:8842'
rows=[]
for offset in range(0,750,32):
 p=json.load(urllib.request.urlopen(f'{base}/api/search?start={offset}'))
 rows+=p['records']
 if len(rows)>=p['total']:break
def probe(r):
 try:
  with urllib.request.urlopen(base+'/photo/'+urllib.parse.quote(r['id']),timeout=4) as h: h.read(20)
 except Exception as e:return dict(r,error=str(e))
with concurrent.futures.ThreadPoolExecutor(12) as pool: bad=list(filter(None,pool.map(probe,rows)))
Path('work/live-buddha-broken.json').write_text(json.dumps(bad,ensure_ascii=False),encoding='utf8')
print(len(rows),len(bad))
print([(x['id'],x['title'],x['image_url']) for x in bad[:8]])
