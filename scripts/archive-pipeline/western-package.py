import collections,csv,hashlib,json,zipfile
from pathlib import Path
import numpy as np
from PIL import Image
root=Path('outputs/Western_Deity_Archive')
data=root/'data'
rows=json.loads((data/'catalogue.json').read_text(encoding='utf8'))
assert len(rows)==len({r['id'] for r in rows})==len({r['sha256'] for r in rows})
for row in rows:
    folder=data/row['dataset']
    photo=folder/row['filename']
    assert hashlib.sha256(photo.read_bytes()).hexdigest()==row['sha256']
    with Image.open(photo) as image:
        image.load()
    assert (folder/row['text_file']).is_file()
with np.load(data/'clip_index.npz',allow_pickle=False) as index:
    assert set(index['ids'])=={r['id'] for r in rows}
    assert np.isfinite(index['vectors']).all()
for name,expected in collections.Counter(r['dataset'] for r in rows).items():
    with (data/name/'catalogue.csv').open(encoding='utf-8-sig') as stream:
        assert len(list(csv.DictReader(stream)))==expected
report=dict(counts=dict(collections.Counter(r['dataset'] for r in rows)),museums=dict(collections.Counter(r['museum'] for r in rows)),official_viewers=sum(bool(r['viewer_url']) for r in rows),model_files=sum(bool(r['model_url']) for r in rows))
(root/'verification.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(report,flush=True)
with zipfile.ZipFile(root.with_suffix('.zip'),'w',zipfile.ZIP_DEFLATED,compresslevel=1) as archive:
    for path in sorted(root.rglob('*')):
        if path.is_file() and not any(p in path.parts for p in ('__pycache__','.venv','huggingface')):
            archive.write(path,path.relative_to(root.parent))
with zipfile.ZipFile(root.with_suffix('.zip')) as archive:
    assert archive.testzip() is None
