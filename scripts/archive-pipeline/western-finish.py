import json,sys,collections
from pathlib import Path
root=Path("outputs/Western_Deity_Archive").resolve()
sys.path.insert(0,str(root))
import collect as c
existing=json.loads((root/"data/catalogue.json").read_text(encoding="utf-8"))
rows=[]
for row in existing:
    if c.REJECT.search(row["title"]) or c.re.search(r"^detached|fragment of goat skin|refashioned as a weight|\((obverse|reverse)\)",row["title"],c.re.I):
        continue
    rows.append({k:v for k,v in row.items() if k not in {"filename","text_file","sha256"}})
rows.extend(json.loads(Path("work/western-met.json").read_text()))
rows.extend(c.national_gallery(Path("work/western-nga-objects.csv"),Path("work/western-nga-images.csv")))
rows.sort(key=lambda r:(not bool(r["viewer_url"]),r["id"]))
print(collections.Counter((r["museum"],r["dataset"]) for r in rows),flush=True)
Path("work/western-final-candidates.json").write_text(json.dumps(rows),encoding="utf-8")
c.materialize(rows,Path("work/western-clean"))
