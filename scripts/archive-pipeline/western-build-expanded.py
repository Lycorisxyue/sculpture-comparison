import sys,json,collections
from pathlib import Path
root=Path("outputs/Western_Deity_Archive").resolve()
sys.path.insert(0,str(root))
import collect as c
old=json.loads((root/"data/catalogue.json").read_text(encoding="utf8"))
seen={r["id"] for r in old}
previous=[]
for row in old:
    source=root/"data"/row["dataset"]/row["filename"]
    previous.append(dict({k:v for k,v in row.items() if k not in ("filename","text_file","sha256")},_local_photo=str(source)))
candidates=list(c.walters(Path("work/walters-art.csv"),Path("work/walters-media.csv")))
for name in ("cma","nga"):
    candidates.extend(json.loads(Path(f"work/western-extra-{name}.json").read_text(encoding="utf8")))
reject=c.re.compile(r"\b(?:intaglio|cameo|coin|medallion|pendant|vessel|ewer|lamp|dish|spoon|candelabr\w*|kottabos|handle|watch|seal)\b|\[(?:obverse|reverse)\]",c.re.I)
added=[r for r in candidates if r["id"] not in seen and c.SUBJECT.search(r["title"]) and not reject.search(r["title"])]
print("New candidates",collections.Counter((r["museum"],r["dataset"]) for r in added),flush=True)
rows=c.materialize(previous+added,Path("work/western-expanded"))
print(collections.Counter((r["museum"],r["dataset"]) for r in rows),flush=True)
