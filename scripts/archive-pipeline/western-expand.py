import sys,json,collections
from pathlib import Path
root=Path("outputs/Western_Deity_Archive").resolve()
sys.path.insert(0,str(root))
import collect as c
extra=("virgin","mary","saint michael","saint gabriel","annunciation","pieta","crucifix","crucifixion","angel","seraph","cherub","putto","holy family","nativity","resurrection","dionysos","artemis","satyr","nereid","nike","victory","tyche","fortuna","silensus","silenus","psyche","hebe","ganymede","perseus","medusa","prometheus","triton","muse","hygieia","hermaphrodite","ariadne","pluto","hades","persephone","proserpina","vulcan","hephaestus","castor","pollux","dioscuri","selene","luna","sol","helios","hestia","vesta","gorgon","bellona")
c.TERMS+=extra
c.SUBJECT=c.re.compile(r"\b(?:"+"|".join(c.TERMS)+r"|jesus|angels|cupids)\b",c.re.I)
old=json.loads((root/"data/catalogue.json").read_text(encoding="utf8"))
seen={r["id"] for r in old}
def met_search(term):
 ids=[]
 for dept in (13,12,17,7):
  data=c.query(c.MET+"/v1.1/search",q=term,hasImages="true",departmentId=dept,limit=40)
  ids.extend(data.get("objectIDs") or [])
 return ids
def save(name,rows):
 path=Path("work")/("western-extra-"+name+".json")
 rows=list({r["id"]:r for r in rows if r and r["id"] not in seen}.values())
 path.write_text(json.dumps(rows),encoding="utf8")
 print(name,len(rows),flush=True)
mode=sys.argv[1]
if mode=="met":
 ids=list(dict.fromkeys(i for batch in c.parallel(met_search,c.TERMS,12) for i in batch))
 print("Met IDs",len(ids),flush=True)
 for off in range(0,len(ids),160):
  save("met-"+str(off),c.parallel(c.met_item,ids[off:off+160],12))
else:
 save("nga",c.national_gallery(Path("work/western-nga-objects.csv"),Path("work/western-nga-images.csv")))
 save("cma",(r for batch in c.parallel(c.cleveland,extra,10) for r in batch))
