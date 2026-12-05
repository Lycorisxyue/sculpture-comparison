import sys,os,json
from pathlib import Path
os.environ['HF_HOME']='D:/SculptureAI/cache/huggingface';os.environ['HF_HUB_OFFLINE']='1';sys.path.insert(0,'D:/SculptureAI/dino-packages')
import torch
from transformers import AutoModel,AutoImageProcessor
from PIL import Image
root='D:/SculptureAI/models/dinov3-vitl16-pretrain-lvd1689m';model=AutoModel.from_pretrained(root,local_files_only=True).to('cuda').eval();processor=AutoImageProcessor.from_pretrained(root,local_files_only=True)
images=[Image.open(p).convert('RGB') for p in sys.argv[1:]]
with torch.inference_mode():out=model(**{k:v.to('cuda') for k,v in processor(images=images,return_tensors='pt').items()})
features=torch.nn.functional.normalize(out.last_hidden_state[:,0].float(),dim=-1);similarity=(features@features.T).cpu().tolist();Path('D:/SculptureAI/outputs/dinov3-analysis.json').write_text(json.dumps({'model':root,'input':sys.argv[1:],'feature_dimension':features.shape[1],'similarity':similarity},indent=2));print('DINOv3 GPU features verified',features.shape,similarity,flush=True)
