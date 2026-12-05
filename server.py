import base64, io, json, mimetypes, os, threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from functools import lru_cache
import sys

sys.modules.setdefault("server", sys.modules[__name__])
ROOT=Path(__file__).resolve().parent
ARCHIVES={"buddhist":ROOT/"archives"/"Buddhist_Sculpture_Archive","western":ROOT/"archives"/"Western_Deity_Archive"}
sys.path.insert(0,str(ARCHIVES["western"]))
from analysis import load_clip, mask, vectors

ROWS={}
for side, folder in ARCHIVES.items():
    for row in json.loads((folder/"data/catalogue.json").read_text(encoding="utf-8")):
        key=side+"/"+row["id"]
        ROWS[key]=dict(row,key=key,side=side)
garden_catalogue=ROOT/'static/garden/catalogue.json'
if garden_catalogue.is_file():
    for row in json.loads(garden_catalogue.read_text(encoding='utf-8')):
        side=row.get('side','buddhist');key=side+'/'+row['id'];ROWS[key]=dict(row,key=key,side=side)

LOCK=threading.Lock()
PORT=int(os.environ.get("SCULPTURE_PORT",8845))

def display_row(row):
    import studio_backend as studio
    result=dict(row)
    translated=studio.translations().get(row.get('key',''))
    if translated:
        result.update(display_title=translated['title'],description=translated['description'],original_title=row['title'],original_description=row['description'],translation_status='')
        return result
    if any('\u4e00'<=c<='\u9fff' for c in row['title']):
        result['display_title']=(row.get('tags','Sculpture').split(',')[0] or 'Sculpture')+' · '+row['id']
        result['translation_status']='English catalogue translation needed'
    else:
        result['display_title']=row['title']
        result['translation_status']=''
    return result

def studio_fragments():
    import studio_backend as studio
    items=[]
    for i,entry in enumerate(json.loads((ROOT/'static/assembly.json').read_text(encoding='utf-8'))):
        row=next((r for r in ROWS.values() if r['source_url']==entry['source']),{})
        items.append(dict(id='study-part-'+str(i+1),title=entry['role']+' · '+entry['title'],
            source=entry['source'],side=row.get('side','study'),description=row.get('description','')[:1800],
            method='photo-relief',url='/assembly.glb',node='Part_'+str(i+1),
            image='/photo?key='+__import__('urllib.parse',fromlist=['quote']).quote(row['key']) if row else ''))
    for model in western_models():
        row=ROWS[model['key']]
        items.append(dict(id=model['key'],title=model['title'],source=model['source'],side='western',
            description=row['description'][:1800],method='reconstructed-volume',url=model['url'],node=None,
            image='/photo?key='+__import__('urllib.parse',fromlist=['quote']).quote(row['key'])))
    for work in studio.list_works():
        if work['glb'] and not work.get('study',False):
            items.append(dict(id='work:'+work['id'],title=work['title'],source='',side='own-work',
                description=work['notes'][:1800],method=work['method'],url='/api/studio/file/'+work['id']+'/sculpture.glb',
                node=None,image='/api/studio/file/'+work['id']+'/preview.png' if work['png'] else ''))
    return items

@lru_cache
def embeddings(side):
    import numpy as np
    with np.load(ARCHIVES[side]/"data/clip_index.npz",allow_pickle=False) as index:
        ids,matrix=index['ids'].tolist(),index['vectors']
    extra=ROOT/'static/garden/clip_index.npz'
    if side=='buddhist' and extra.is_file():
        with np.load(extra,allow_pickle=False) as index:ids+=index['ids'].tolist();matrix=np.concatenate([matrix,index['vectors']],axis=0)
    return ids,matrix

@lru_cache
def clip():
    import torch
    torch.set_num_threads(4)
    return load_clip(local=True)

def photo(row):
    if row.get('dataset')=='garden':
        target=(ROOT/'static'/row['image_path']).resolve()
        if not target.is_relative_to(ROOT/'static/garden'):raise ValueError('Invalid garden image.')
        return target
    return ARCHIVES[row["side"]]/"data"/row["dataset"]/row["filename"]

def search(params):
    side=params["side"][0]
    query=params.get("q",[""])[0].strip()
    mode=params.get("mode",["keyword"])[0]
    rows=[r for r in ROWS.values() if r["side"]==side]
    if params.get('museum',[''])[0]:rows=[r for r in rows if r.get('museum')==params['museum'][0]]
    if params.get('material',[''])[0]:
        from catalogue_summary import material
        rows=[r for r in rows if material(r)==params['material'][0]]
    if params.get('figure',[''])[0]:
        from catalogue_summary import figure
        rows=[r for r in rows if figure(r)==params['figure'][0]]
    if params.get('sort',[''])[0]=='title':rows.sort(key=lambda r:r['title'].casefold())
    if params.get("model")==["1"]:
        rows=[r for r in rows if r["viewer_url"]]
    if params.get('translation')==['1']:
        rows=[r for r in rows if display_row(r)['translation_status']]
    if query and mode=="visual":
        ids,matrix=embeddings(side)
        with LOCK:
            target=vectors(*clip(),text=[query])[0]
        scores=dict(zip(ids,matrix@target))
        rows.sort(key=lambda r:float(scores.get(r["id"],-1)),reverse=True)
    elif query:
        tokens=query.casefold().split()
        rows=[r for r in rows if all(t in (' '.join(str(r[k]) for k in
              ('title','description','medium','tags','museum','accession'))+' '+display_row(r)['display_title']+' '+display_row(r)['description']).casefold() for t in tokens)]
    start=max(0,int(params.get("start",["0"])[0]))
    return dict(total=len(rows),rows=[display_row(r) for r in rows[start:start+12]])

def segment(body):
    row=ROWS[body["key"]]
    x,y=float(body["x"]),float(body["y"])
    if not 0<=x<=1 or not 0<=y<=1:
        raise ValueError("Choose a point on the photograph.")
    with LOCK:
        image,alpha=mask(dict(row,filename=str(photo(row))),x,y)
    rgba=image.convert("RGBA")
    rgba.putalpha(alpha)
    output=io.BytesIO()
    rgba.crop(alpha.getbbox()).save(output,format="PNG")
    return dict(png=base64.b64encode(output.getvalue()).decode(),
                coverage=round(100*alpha.histogram()[255]/(image.width*image.height),1))

def matches(key, png=None):
    row=ROWS[key]
    side="western" if row["side"]=="buddhist" else "buddhist"
    ids,matrix=embeddings(side)
    source_ids,source=embeddings(row["side"])
    if row['id'] in source_ids:target=source[source_ids.index(row['id'])]
    else:
        if row.get('image_available') is False:raise ValueError('The museum image is unavailable locally. Open its museum record instead.')
        from PIL import Image
        with Image.open(photo(row)) as im:
            with LOCK:target=vectors(*clip(),images=[im.convert('RGB')])[0]
    if png:
        from PIL import Image
        im=Image.open(io.BytesIO(base64.b64decode(png,validate=True))).convert("RGBA")
        white=Image.new("RGBA",im.size,"white")
        white.alpha_composite(im)
        with LOCK:
            target=vectors(*clip(),images=[white.convert("RGB")])[0]
    scores=matrix@target
    return [display_row(dict(ROWS[side+"/"+ids[i]],similarity=round(float(scores[i]),3)))
            for i in scores.argsort()[-8:][::-1]]

def western_models():
    directory = ROOT / "static/western-models"
    models = []
    for path in sorted(directory.glob("*.glb")):
        row = ROWS.get("western/" + path.stem)
        if row:
            models.append({"key": row["key"], "title": display_row(row)["display_title"], "source": row["source_url"],
                           "url": "/western-models/" + path.name})
    return models


class Handler(BaseHTTPRequestHandler):
    def send(self,data,mime,status=200):
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("X-Content-Type-Options","nosniff")
        self.end_headers()
        self.wfile.write(data)

    def json(self,payload,status=200):
        self.send(json.dumps(payload,ensure_ascii=False).encode(),"application/json; charset=utf-8",status)

    def do_GET(self):
        try:
            url=urlsplit(self.path)
            p=parse_qs(url.query)
            if url.path.startswith('/api/assembly-live/'):
                import assembly_live as live
                if url.path=='/api/assembly-live/blend': return self.send((live.job(p['job'][0])['folder']/('Live_Assembly_'+str(live.job(p['job'][0])['revision'])+'.blend')).read_bytes(),'application/octet-stream')
                if url.path=='/api/assembly-live/models': return self.json(live.models())
                if url.path=='/api/assembly-live/image': return self.send(live.image(p['job'][0],p['camera'][0]),'image/jpeg')
                return self.json({'error':'Not found'},404)
            if url.path=='/api/studio/museum-runs':
                import museum_runs
                return self.json(museum_runs.list_runs())
            if url.path=='/api/catalogue-summary':
                from catalogue_summary import summary
                return self.json(summary(ROWS))
            if url.path=='/api/garden/export':
                from panorama_export import export_tour
                return self.send(export_tour(p.get('scene',[''])[0]),'application/zip')
            if url.path=='/api/garden':
                import garden_backend
                return self.json(garden_backend.manifest())
            if url.path=='/api/garden/materials':
                import garden_backend
                result=garden_backend.materials(p.get('role',[''])[0],ROWS,p.get('scene',[None])[0],p.get('hotspot',[None])[0]);result['rows']=[display_row(r) for r in result['rows']];return self.json(result)
            if url.path.startswith('/api/studio/'):
                import studio_backend as studio
                if url.path=='/api/studio/status': return self.json(studio.ollama_status())
                if url.path=='/api/studio/works': return self.json(studio.list_works())
                if url.path=='/api/studio/fragments': return self.json(studio_fragments())
                if url.path=='/api/studio/progress':
                    works=studio.list_works()
                    return self.json(dict(works=len(works),authored_works=sum(not w.get('study',False) for w in works),rehearsal_works=sum(w.get('study',False) for w in works),translation_pending=sum(bool(display_row(r)['translation_status']) for r in ROWS.values()),
                        source_objects=len(ROWS),fragments=len(studio_fragments())))
                if url.path.startswith('/api/studio/file/'):
                    bits=url.path.split('/')
                    if len(bits)!=6: raise ValueError('Unknown work file.')
                    path=studio.file_for(bits[4],bits[5])
                    if not path.is_file(): return self.json({'error':'Work file not found.'},404)
                    return self.send(path.read_bytes(),{'.glb':'model/gltf-binary','.png':'image/png','.json':'application/json'}[path.suffix])
                return self.json({'error':'Not found'},404)
            if url.path=="/blender-project":
                from blender_mcp import JOBS
                from uuid import UUID
                job=p["job"][0]
                if UUID(job).hex!=job:
                    raise ValueError("Invalid Blender job.")
                target=JOBS/job/"Museum_Assembly.blend"
                if not target.is_file():
                    return self.json({"error":"Blender file is unavailable."},404)
                return self.send(target.read_bytes(),"application/octet-stream")
            if url.path=="/api/western-models":
                return self.json(western_models())
            if url.path=="/api/search":
                return self.json(search(p))
            if url.path=="/api/western-cutout":
                row=ROWS[p["key"][0]]
                cutout=ROOT/"western_views"/row["id"]/"front.png"
                if row["side"]=="western" and cutout.is_file():
                    return self.json({"png":base64.b64encode(cutout.read_bytes()).decode()})
                return self.json({"error":"No prepared front cutout."},404)
            if url.path=="/photo":
                path=photo(ROWS[p["key"][0]])
            else:
                directory=ROOT/"static"
                path=(directory/("index.html" if url.path=="/" else url.path.lstrip("/"))).resolve()
                if not path.is_relative_to(directory):
                    return self.json({"error":"Not found"},404)
            if not path.is_file():
                return self.json({"error":"Not found"},404)
            mime={".js":"text/javascript",".mjs":"text/javascript",".wasm":"application/wasm",".glb":"model/gltf-binary"}.get(path.suffix)
            self.send(path.read_bytes(),mime or mimetypes.guess_type(path)[0] or "application/octet-stream")
        except Exception as error:
            self.json({"error":str(error)},400)

    def do_POST(self):
        if self.headers.get("Origin") not in (None,f"http://127.0.0.1:{PORT}",f"http://localhost:{PORT}"):
            return self.json({"error":"Local origin required"},403)
        try:
            size=int(self.headers.get("Content-Length",0))
            request=urlsplit(self.path)
            if request.path.startswith('/api/assembly-live/'):
                import assembly_live as live
                if not 0<size<=90_000_000 or self.headers.get_content_type()!='application/json': raise ValueError('Use a room JSON request under 90 MB.')
                body=json.loads(self.rfile.read(size))
                action=request.path.rsplit('/',1)[1]
                methods={'start':live.start,'frame':live.frame,'discuss':live.discuss,'stop':live.stop,'applied':live.applied,'progress':live.progress}
                if action=='discuss': body['library']=studio_fragments()
                if action not in methods: raise ValueError('Unknown live assembly action.')
                return self.json(methods[action](body))
            if request.path=='/api/garden/relief':
                import garden_backend
                if not 0<size<=12_000_000 or self.headers.get_content_type()!='application/json':raise ValueError('Use a PNG in a JSON request under 12 MB.')
                return self.json(garden_backend.relief(json.loads(self.rfile.read(size))))
            if request.path.startswith('/api/studio/'):
                import studio_backend as studio
                if not 0<size<=(145_000_000 if request.path in ('/api/studio/museum-runs','/api/assembly-live/start','/api/assembly-live/frame') else 58_000_000) or self.headers.get_content_type()!='application/json':
                    raise ValueError('Use a JSON request under 58 MB.')
                body=json.loads(self.rfile.read(size))
                if not isinstance(body,dict): raise ValueError('Use a JSON object.')
                if request.path=='/api/studio/ai-related':
                    from ai_reconstruction import related
                    return self.json(related(body))
                if request.path=='/api/studio/ai-mask':
                    from ai_reconstruction import segment as segment_ai
                    return self.json(segment_ai(body))
                if request.path=='/api/studio/ai-reconstruct':
                    from ai_reconstruction import generate
                    return self.json(generate(body),201)
                if request.path=='/api/studio/museum-runs':
                    import museum_runs
                    return self.json(museum_runs.save(body),201)
                if request.path=='/api/studio/works': return self.json(studio.save_work(body),201)
                if request.path=='/api/studio/work-info': return self.json(studio.review_work(body))
                if request.path=='/api/studio/work-delete': return self.json(studio.delete_work(body))
                if request.path=='/api/studio/translation':
                    if body.get('key') not in ROWS: raise ValueError('Unknown catalogue record.')
                    return self.json(studio.save_translation(body))
                if request.path=='/api/studio/negotiate': return self.json(studio.negotiate(body,studio_fragments()))
                if request.path=='/api/studio/session': return self.json(studio.save_session(body))
                return self.json({'error':'Not found'},404)
            if request.path=="/api/blender-stage":
                import asyncio
                from blender_mcp import call_stage, ROOMS
                room=parse_qs(request.query).get("room",["sculpture_exhibition"])[0]
                if room not in ROOMS or not 12<size<=64*1024*1024 or self.headers.get_content_type()!="model/gltf-binary":
                    raise ValueError("Use a GLB up to 64 MiB and a supported museum room.")
                glb=self.rfile.read(size)
                if glb[:8]!=b"glTF\x02\x00\x00\x00" or int.from_bytes(glb[8:12],"little")!=len(glb):
                    raise ValueError("The assembly is not a complete GLB.")
                return self.json(asyncio.run(call_stage(glb,room)))
            if not 0<size<=6_000_000 or self.headers.get_content_type()!="application/json":
                return self.json({"error":"A JSON request is required"},400)
            body=json.loads(self.rfile.read(size))
            if self.path=="/api/reconstruct":
                from reconstruction import reconstruct
                return self.json(reconstruct(body["views"]))
            if self.path=="/api/counterpart":
                from pairing import counterpart
                return self.json(counterpart(body["png"],body.get("target_side","western")))
            if self.path=="/api/mask":
                return self.json(segment(body))
            if self.path=="/api/match":
                return self.json(matches(body["key"],body.get("png")))
            self.json({"error":"Not found"},404)
        except Exception as error:
            self.json({"error":str(error)},400)

if __name__=="__main__":
    print(f"Sculpture Comparison: http://127.0.0.1:{PORT}",flush=True)
    ThreadingHTTPServer(("127.0.0.1",PORT),Handler).serve_forever()


