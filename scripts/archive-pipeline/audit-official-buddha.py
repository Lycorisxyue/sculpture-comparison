import urllib.request,concurrent.futures,json
from pathlib import Path
rows=json.loads(Path('work/live-buddha-broken.json').read_text(encoding='utf8'))
def check(row):
 result={'id':row['id'],'title':row['title'],'image_url':row['image_url'],'source_url':row['source_url']}
 for name in ('image','source'):
  try:
   req=urllib.request.Request(row[name+'_url'],headers={'User-Agent':'Mozilla/5.0'})
   with urllib.request.urlopen(req,timeout=7) as response:
    head=response.read(24)
    result[name]=str(response.status)
    if name=='image':result['image_valid']=head.startswith((b'\xff\xd8\xff',b'\x89PNG',b'RIFF'))
  except Exception as e:result[name]=str(e)
 return result
with concurrent.futures.ThreadPoolExecutor(8) as pool: results=list(pool.map(check,rows))
Path('work/official-link-audit.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print(len(results),sum(r.get('image_valid',False) for r in results))
