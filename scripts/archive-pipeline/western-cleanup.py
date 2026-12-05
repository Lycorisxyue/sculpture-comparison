import sys,json
from pathlib import Path
root=Path("outputs/Western_Deity_Archive").resolve()
sys.path.insert(0,str(root))
import collect as c
rows=json.loads((root/"data/catalogue.json").read_text(encoding="utf8"))
gallery={r["id"]:r for r in c.national_gallery(Path("work/western-nga-objects.csv"),Path("work/western-nga-images.csv"))}
selected=[]
for row in rows:
    if row["id"].startswith("nga-") and row["id"] not in gallery:
        continue
    if row["title"]=="Columbarium Tomb Plaque with the Monogram of Christ":
        continue
    original=root/"data"/row["dataset"]/row["filename"]
    clean=gallery.get(row["id"]) or {k:v for k,v in row.items() if k not in {"filename","text_file","sha256"}}
    selected.append(dict(clean,_local_photo=str(original)))
c.materialize(selected,Path("work/western-verified"))
