from pathlib import Path
from collections import Counter
from PIL import Image
from io import BytesIO
import json,struct
root=Path("outputs/Sculpture_Comparison_Complete")
index=json.loads((root/"western_views/index.json").read_text(encoding="utf8"))
assert len(index)==598
counts=Counter()
for path in (root/"static/western-models").glob("*.glb"):
    data=path.read_bytes()
    magic,version,length,jsize=struct.unpack_from("<4sIII",data)
    assert magic==b"glTF" and version==2 and length==len(data)
    model=json.loads(data[20:20+jsize])
    primitive=model["meshes"][0]["primitives"][0]
    assert "TEXCOORD_0" in primitive["attributes"]
    art=model["nodes"][0]["extras"]
    assert len(art["views"])>=3 and art["source"]==index[path.stem]["source"]
    image=model["bufferViews"][model["images"][0]["bufferView"]]
    start=28+jsize+image["byteOffset"]
    with Image.open(BytesIO(data[start:start+image["byteLength"]])) as png:
        png.verify()
    counts[art["method"]]+=1
assert sum(counts.values())==9
print(dict(counts))
print("Records",len(index),"3+ photos",sum(len(row.get("candidates",[]))>=3 for row in index.values()))
