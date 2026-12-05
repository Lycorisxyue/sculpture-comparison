import io,json,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent

def export_tour(scene_id):
    from garden_backend import manifest,materials
    from server import ROWS
    data=manifest();scene=next((s for s in data['scenes'] if s['id']==scene_id),None)
    if not scene or not scene.get('panorama'):raise ValueError('Choose a prepared panorama.')
    scene=dict(scene);scene['panorama']='./assets/panorama.png';scene['image']='./assets/original.jpg';scene['cutouts']=[dict(c,image='./assets/'+c['id']+'.png') for c in scene.get('cutouts',[])]
    scene['linked_materials']={}
    for h in scene['hotspots']:
        scene['linked_materials'][h['role']]=[dict(title=r['title'],museum=r['museum'],source=r['source_url'],viewer=r.get('viewer_url','')) for r in materials(h['role'],ROWS,scene_id,h['id'])['rows'][:6]]
    html='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Painting / immersive tour</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f1e9;color:#171713;font:16px/1.5 Arial,sans-serif}main{max-width:1000px;margin:4rem auto;padding:1rem;display:grid;grid-template-columns:1fr 1fr;gap:3rem}main img{max-width:100%;max-height:70vh;object-fit:contain}h1{font-size:clamp(2rem,5vw,4rem);line-height:1;letter-spacing:-.06em}button,a{font:inherit;color:inherit}button{border:1px solid #111;background:#f4f1e9;padding:.6rem .8rem;cursor:pointer}dialog{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:0;overflow:hidden;color:#171713}#garden-immersive-view,#garden-immersive-view canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}.hud{position:absolute;inset:0 0 auto;padding:1rem;background:linear-gradient(#f4f1e9ee,transparent);pointer-events:none;display:flex;justify-content:space-between;gap:1rem}.hud button{pointer-events:auto}.hud h2{font-size:1.4rem;margin:.4rem 0;line-height:1.1}.hud small{font-size:.7rem}#garden-immersive-card{position:absolute;right:1rem;top:9rem;bottom:5rem;max-height:65vh;overflow:auto;width:290px;background:#f4f1e9f5;padding:1rem;display:none}#garden-immersive-card:not(:empty){display:block}#garden-immersive-card h3{font-size:1.5rem;line-height:1.1}#garden-immersive-card a{display:block;margin:.6rem 0;font-size:.8rem}#garden-xr-control{position:absolute;bottom:1.5rem;left:1rem}#garden-immersive-status{position:absolute;bottom:0;right:1rem;font-size:.65rem;background:#f4f1e9dd;max-width:60ch}.garden-point{position:absolute;transform:translate(-50%,-50%);border:1px solid #111;background:#f5f0d9;width:28px;height:28px;border-radius:50%;padding:0;font-size:.7rem;z-index:2}@media(max-width:600px){main{grid-template-columns:1fr;margin:1rem}#garden-immersive-card{top:auto;bottom:5rem;max-height:36vh;width:calc(100% - 2rem)}}
</style><main><img id="poster" alt="Original museum painting"><article><small>ORIGINAL FIGURES / AI-EXPANDED WORLD</small><h1 id="title"></h1><p id="description"></p><p><a id="source" target="_blank" rel="noopener">Museum source ↗</a></p><button id="enter">Enter 360° artwork world</button><p>Drag to look. Wheel to walk. Right-drag, horizontal wheel or Shift + wheel to strafe. Click a figure marker.</p><p><small>AI-generated artistic extension, not a historical reconstruction. Original-image figure masks may need review. Serve this folder over HTTP; HTTPS is required for headset VR away from localhost.</small></p></article></main>
<dialog id="garden-immersive"><div id="garden-immersive-view"></div><div class="hud"><div><small>ORIGINAL FIGURES / AI-GENERATED 360° ENVIRONMENT</small><h2 id="garden-immersive-title"></h2><small>Drag / wheel / right-drag to explore</small></div><button id="garden-exit-immersive">Exit image ×</button></div><aside id="garden-immersive-card"></aside><div id="garden-xr-control"></div><p id="garden-immersive-status"></p></dialog>
<script type="module">
import {enterImage} from './assets/garden-immersive.js';
import {scenePopup} from './assets/scene-popup.js';
const art=await fetch('./scene.json').then(r=>r.json()),$=id=>document.getElementById(id);$('title').textContent=art.title;$('poster').src=art.image;$('description').textContent=art.description;$('source').href=art.source_url;
$('enter').onclick=()=>enterImage(art,(h,scene)=>{const box=$('garden-immersive-card');box.replaceChildren();scenePopup(box,h.label);const title=document.createElement('h3');title.textContent=h.label;const note=document.createElement('p');note.textContent=h.identification+'. '+h.note;box.append(title,note);const cut=art.cutouts.find(c=>c.id===h.id);if(cut){const link=document.createElement('a');link.href=cut.image;link.download=h.id+'.png';link.textContent='Download original-image cutout PNG';box.append(link);}for(const r of art.linked_materials[h.role]||[]){const a=document.createElement('a');a.href=r.source;a.target='_blank';a.rel='noopener';a.textContent=r.title+' — '+r.museum;box.append(a);if(r.viewer){const v=a.cloneNode();v.href=r.viewer;v.textContent='Official 3D viewer ↗';box.append(v);}}}).catch(e=>alert(e.message));
</script></html>'''
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('index.html',html);z.writestr('scene.json',json.dumps(scene,ensure_ascii=False,indent=2))
        z.writestr('assets/studio-common.js','export const $=id=>document.getElementById(id);')
        source=(ROOT/'static/garden-immersive.js').read_text(encoding='utf-8').replace("from 'three'","from './three.module.js'")
        z.writestr('assets/garden-immersive.js',source)
        z.write(ROOT/'static/scene-popup.js','assets/scene-popup.js')
        z.write(ROOT/'static/vendor/package/build/three.module.js','assets/three.module.js')
        z.write(ROOT/'static/garden/panoramas'/(scene_id+'.png'),'assets/panorama.png')
        original=next(s for s in data['scenes'] if s['id']==scene_id)
        z.write(ROOT/'static'/original['image'].lstrip('/'),'assets/original.jpg')
        for c in original.get('cutouts',[]):z.write(ROOT/'static'/c['image'].lstrip('/'),'assets/'+c['id']+'.png')
        prompts=json.loads((ROOT/'static/garden/panoramas/prompts.json').read_text(encoding='utf-8'));z.writestr('sources.json',json.dumps(dict(museum=scene['museum'],source=scene['source_url'],license=scene['license'],panorama='AI-generated artistic extension',original_figures='SAM masks from original museum pixels; review required',prompt=next((p for p in prompts['prompts'] if p['id']==scene_id),{'id':scene_id,'method':scene.get('panorama_method','AI artistic extension')})),ensure_ascii=False,indent=2))
        z.writestr('README.txt','Painting / immersive tour\n\nUnzip all files. From this folder run: python -m http.server 8000\nOpen http://localhost:8000/\nFor public sharing deploy the entire folder to an HTTPS static host.\nA compatible WebXR browser and headset are required for headset VR.\n\nDrag to look, wheel to walk, right-drag / Shift+wheel to strafe.\nThe 360 image is an AI artistic extension, not historical documentation. Foreground figure layers preserve original image pixels; masks may include surrounding motifs. This is a panorama with foreground parallax, not a full measured 3D reconstruction.\nOriginal museum records and official 3D viewers require network access.\nThree.js MIT license: included at the top of assets/three.module.js.\n')
    return output.getvalue()
