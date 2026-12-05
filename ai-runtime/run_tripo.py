import os,sys,json,time
from pathlib import Path
os.environ['HF_HOME']='D:/SculptureAI/cache/huggingface';os.environ['TORCH_HOME']='D:/SculptureAI/cache/torch';os.environ['U2NET_HOME']='D:/SculptureAI/models/rembg';os.environ['HF_HUB_OFFLINE']='1'
sys.path.insert(0,'D:/SculptureAI/sources/TripoSR')
import torch,numpy as np,trimesh
from PIL import Image
from tsr.system import TSR
from tsr.bake_texture import bake_texture
inputs=sys.argv[1:];torch.set_num_threads(6)
print('Loading TripoSR on CUDA',flush=True);model=TSR.from_pretrained('D:/SculptureAI/models/TripoSR','config.yaml','model.ckpt').to('cuda');model.renderer.set_chunk_size(4096)
for file in inputs:
 p=Path(file);out=p.parent/(p.stem+'-3d');out.mkdir(exist_ok=True);start=time.time()
 im=Image.open(p).convert('RGBA');canvas=Image.new('RGBA',im.size,(128,128,128,255));canvas.alpha_composite(im);im=canvas.convert('RGB')
 with torch.inference_mode():codes=model([im],device='cuda')
 print(p.name,'extracting',flush=True);mesh=model.extract_mesh(codes,False,resolution=128)[0]
 print('Baking UV texture',len(mesh.faces),flush=True);b=bake_texture(mesh,model,codes[0],512)
 tex=Image.fromarray(np.clip(b['colors']*255,0,255).astype('uint8')).transpose(Image.Transpose.FLIP_TOP_BOTTOM);tex.save(out/'texture.png')
 baked=trimesh.Trimesh(vertices=mesh.vertices[b['vmapping']],faces=b['indices'],process=False,visual=trimesh.visual.texture.TextureVisuals(uv=b['uvs'],image=tex));baked.visual.material=trimesh.visual.material.PBRMaterial(baseColorTexture=tex,baseColorFactor=[255,255,255,255],metallicFactor=0,roughnessFactor=.85,doubleSided=True);baked.apply_transform(trimesh.transformations.rotation_matrix(-np.pi/2,[1,0,0]));baked.export(out/'model.glb')
 data={'method':'TripoSR AI full 3D','input':str(p),'vertices':len(baked.vertices),'faces':len(baked.faces),'textured':True,'seconds':round(time.time()-start,2),'bounds':baked.bounds.tolist()};(out/'result.json').write_text(json.dumps(data,indent=2));print(json.dumps(data),flush=True)
 del codes;torch.cuda.empty_cache()
