import json
from pathlib import Path
root=Path("outputs/Western_Deity_Archive")
def cell(kind,source):
    value={"cell_type":kind,"metadata":{},"source":source.splitlines(keepends=True)}
    if kind=="code":
        value.update(execution_count=None,outputs=[])
    return value
cells=[
    cell("markdown","# Western Deity Archive\n\nCollect open museum photographs, provenance and museum-linked 3D records. Run this notebook beside collect.py. The same collector can run from a terminal.\n"),
    cell("code","from collections import Counter\nfrom pathlib import Path\nfrom collect import collect, materialize, national_gallery, walters\n"),
    cell("code","candidates = collect(include_met=True)\nobjects = Path('objects.csv')\nimages = Path('published_images.csv')\nif objects.is_file() and images.is_file():\n    candidates.extend(national_gallery(objects, images))\nart = Path('art.csv')\nmedia = Path('media.csv')\nif art.is_file() and media.is_file():\n    candidates.extend(walters(art, media))\nprint(len(candidates), 'candidate objects')\n"),
    cell("code","rows = materialize(candidates)\nprint(Counter(row['dataset'] for row in rows))\nprint(Counter(row['museum'] for row in rows))\nprint(sum(bool(row['viewer_url']) for row in rows), 'museum-linked 3D viewers')\n"),
    cell("code","from analysis import index\nindex()\n")]
(root/"Museum_Collection.ipynb").write_text(json.dumps(dict(cells=cells,metadata={"kernelspec":{"display_name":"Python 3","language":"python","name":"python3"}},nbformat=4,nbformat_minor=4),indent=2),encoding="utf8")


