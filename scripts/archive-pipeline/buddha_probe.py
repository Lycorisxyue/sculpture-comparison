import concurrent.futures as cf
import json, pathlib, urllib.request, urllib.parse, time
cache=pathlib.Path("work/buddha-cache")
cache.mkdir(exist_ok=True)
def get(name,url):
 p=cache/name
 if p.exists(): return p.read_bytes()
 for n in range(2):
  try:
   with urllib.request.urlopen(url,timeout=18) as r: b=r.read()
   p.write_bytes(b)
   return b
  except Exception as e:
   if n: print(name,e,flush=True)
   time.sleep(1)
 return b""
def batch(jobs,workers=8):
 with cf.ThreadPoolExecutor(workers) as ex: return list(ex.map(lambda job:get(*job),jobs))
def query(base,**params): return base+"?"+urllib.parse.urlencode(params)
if __name__=="__main__":
 si="https://smithsonian-open-access.s3-us-west-2.amazonaws.com/metadata/edan"
 batch([(f"si-{unit}-{i:02x}",f"{si}/{unit}/{i:02x}.txt") for i in range(256) for unit in ("fsg","sackler")],12)
