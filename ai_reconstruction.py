"""D-drive local textured single-image 3D reconstruction adapter."""
import base64,io,json,os,subprocess,threading,uuid
from pathlib import Path
from PIL import Image
AI=Path(os.environ.get('SCULPTURE_AI_HOME','D:/SculptureAI'));LOCK=threading.Lock()
def generate(body):
 import studio_backend as studio
 raw=studio.unpack(body.get('png'),'png',8_000_000)
 if not raw:raise ValueError('Add PNG fragments to the selected board first.')
 if not (AI/'venv/Scripts/python.exe').exists() or not (AI/'run_tripo.py').exists():raise ValueError('Install the local D-drive AI reconstruction runtime first.')
 with Image.open(io.BytesIO(raw)) as source:
  if max(source.size)>2048:raise ValueError('Use a PNG under 2048 pixels per side.')
  im=source.convert('RGBA');box=im.getchannel('A').getbbox()
  if not box:raise ValueError('The selected board is empty.')
  im=im.crop(box);im.thumbnail((440,440));canvas=Image.new('RGBA',(512,512));canvas.alpha_composite(im,((512-im.width)//2,(512-im.height)//2))
 folder=AI/'outputs'/('web-'+uuid.uuid4().hex);folder.mkdir(parents=True);path=folder/'input.png';canvas.save(path)
 if not LOCK.acquire(blocking=False):raise ValueError('Another reconstruction is running. Wait for it to finish.')
 try:
  env=os.environ.copy();env.update(HF_HOME=str(AI/'cache/huggingface'),TORCH_HOME=str(AI/'cache/torch'),PYTHONUTF8='1',TEMP=str(AI/'cache'),TMP=str(AI/'cache'))
  with (folder/'inference.log').open('w',encoding='utf8') as log:
   subprocess.run([str(AI/'venv/Scripts/python.exe'),'-u',str(AI/'run_tripo.py'),str(path)],cwd=AI,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=360,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  model=folder/'input-3d/model.glb';metadata=json.loads((folder/'input-3d/result.json').read_text())
  result=studio.save_work({'title':body.get('title') or 'AI collage reconstruction','png':base64.b64encode(path.read_bytes()).decode(),'glb':base64.b64encode(model.read_bytes()).decode(),'method':'ai-reconstruction','notes':'TripoSR single-image AI reconstruction with baked UV texture. Unseen surfaces are estimated, not museum scan evidence. '+str(body.get('notes',''))[:1000],'provenance':body.get('provenance',[]),'study':True})
  return {'work':result,'geometry':metadata}
 except subprocess.CalledProcessError as e:raise ValueError('3D reconstruction failed. Inspect '+str(folder/'inference.log')) from e
 finally:LOCK.release()

def segment(body):
 import studio_backend as studio
 raw=studio.unpack(body.get('png'),'png',8_000_000)
 if not raw:raise ValueError('Provide a source PNG.')
 if not (AI/'models/sam3/sam3.pt').exists():raise ValueError('SAM3 checkpoint download is not complete yet. Use the point-based mask meanwhile.')
 with Image.open(io.BytesIO(raw)) as im:
  if max(im.size)>2048:raise ValueError('Use an image under 2048 pixels per side.')
 folder=AI/'outputs'/('mask-'+uuid.uuid4().hex);folder.mkdir(parents=True);source=folder/'source.png';source.write_bytes(raw)
 if not LOCK.acquire(blocking=False):raise ValueError('Another local AI task is running. Wait for it to finish.')
 try:
  env=os.environ.copy();env.update(HF_HOME=str(AI/'cache/huggingface'),TRITON_CACHE_DIR=str(AI/'cache/triton'),PYTHONUTF8='1')
  with (folder/'inference.log').open('w',encoding='utf8') as log:
   subprocess.run([str(AI/'venv/Scripts/python.exe'),'-u',str(AI/'run_sam3.py'),str(source),str(body.get('prompt','statue'))[:120]],cwd=AI,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=300,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  return {**json.loads((folder/'sam3-result.json').read_text()),'png':base64.b64encode((folder/'sam3-cutout.png').read_bytes()).decode()}
 except subprocess.CalledProcessError as e:raise ValueError('SAM3 segmentation failed. Inspect '+str(folder/'inference.log')) from e
 finally:LOCK.release()

def related(body):
 import studio_backend as studio
 ident=studio.work_id(body.get('id',''));rows=[r for r in studio.list_works() if r['png']];source=next((r for r in rows if r['id']==ident),None)
 if not source:raise ValueError('This work needs a PNG preview for image analysis.')
 selected=[source]+[r for r in rows if r['id']!=ident][:19]
 if not LOCK.acquire(blocking=False):raise ValueError('Another local AI task is running. Wait for it to finish.')
 try:
  env=os.environ.copy();env.update(HF_HOME=str(AI/'cache/huggingface'),PYTHONUTF8='1')
  with (AI/'logs/dinov3-web.log').open('w',encoding='utf8') as log:
   subprocess.run([str(AI/'venv/Scripts/python.exe'),str(AI/'run_dinov3.py'),*[str(studio.file_for(r['id'],'preview.png')) for r in selected]],cwd=AI,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=180,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  data=json.loads((AI/'outputs/dinov3-analysis.json').read_text());matches=[{'id':r['id'],'title':r['title'],'similarity':round(data['similarity'][0][i]*100,1)} for i,r in enumerate(selected) if i]
  return {'engine':'DINOv3 ViT-L/16','matches':sorted(matches,key=lambda r:r['similarity'],reverse=True)}
 except subprocess.CalledProcessError as e:raise ValueError('DINOv3 analysis failed. Inspect D:/SculptureAI/logs/dinov3-web.log') from e
 finally:LOCK.release()
