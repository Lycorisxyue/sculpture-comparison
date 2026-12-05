import base64,io,json,math,re,unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parent
GARDEN=ROOT/'static/garden'

def manifest():
    data=json.loads((GARDEN/'manifest.json').read_text(encoding='utf-8'))
    extra=json.loads((GARDEN/'enhancements.json').read_text(encoding='utf-8')) if (GARDEN/'enhancements.json').is_file() else {'scenes':{}}
    for scene in data['scenes']:
        scene.update(extra['scenes'].get(scene['id'],{}))
        panorama=GARDEN/'panoramas'/(scene['id']+'.png')
        if panorama.is_file():scene['panorama']='/garden/panoramas/'+panorama.name;scene['panorama_method']='AI-generated artistic extension, not a historical reconstruction'
    return data
def normalize(value):return ''.join(c for c in unicodedata.normalize('NFKD',value).lower() if not unicodedata.combining(c))

def materials(role,rows,scene_id=None,hotspot_id=None):
    info=manifest()['roles'].get(role)
    if not info:raise ValueError('Unknown role.')
    data=manifest();scene=next((s for s in data['scenes'] if s['id']==scene_id),None)
    hotspot=next((h for h in scene['hotspots'] if h['id']==hotspot_id),None) if scene else None
    explicit=set(hotspot.get('linked_keys',[])) if hotspot else set(info.get('linked_keys',[]))
    result=[]
    for key,row in rows.items():
        if scene and row.get('source_url')==scene.get('source_url'):continue
        if explicit and key not in explicit:continue
        if not explicit and row['side']!=info.get('side','buddhist'):continue
        exact=role in row.get('role_ids',[])
        if explicit or exact or any(re.search(r'(?<!\w)'+re.escape(normalize(a))+r'(?!\w)',normalize(row['title'])) for a in info['aliases']):
            result.append(dict(row,match='curated' if exact else 'title / keyword',image_available=row.get('image_available',True)))
    result.sort(key=lambda r:(not bool(r.get('viewer_url')),not r['image_available'],r.get('dataset')=='garden'))
    return dict(role=role,label=info['label'],total=len(result),official_3d=sum(bool(r.get('viewer_url')) for r in result),rows=result[:30])

def relief(body):
    from PIL import Image
    from relief import geometry
    encoded=body.get('png','')
    if not isinstance(encoded,str) or len(encoded)>12_000_000:raise ValueError('Use a PNG under 8 MB.')
    depth=body.get('depth',.3)
    if isinstance(depth,bool) or not isinstance(depth,(float,int)) or not math.isfinite(depth) or not .02<=depth<=2:
        raise ValueError('Relief thickness must be between 0.02 and 2.')
    raw=base64.b64decode(encoded.split(',')[-1],validate=True)
    if not raw.startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('Use a PNG image.')
    with Image.open(io.BytesIO(raw)) as source:
        if max(source.size)>2048 or min(source.size)<2:raise ValueError('Use an image from 2 to 2048 pixels per side.')
        image=source.convert('RGBA');alpha=image.getchannel('A')
        if not alpha.getbbox():raise ValueError('The image is entirely transparent.')
        image=image.crop(alpha.getbbox());alpha=image.getchannel('A')
        vertices,faces=geometry(image,alpha,float(depth))
        output=io.BytesIO();image.save(output,format='PNG')
    return dict(vertices=vertices,faces=faces,method='single-image photo relief / 2.5D',depth=depth,
                png='data:image/png;base64,'+base64.b64encode(output.getvalue()).decode(),
                note='Depth is an editable interpretation, not a recovered back surface or museum scan.')
