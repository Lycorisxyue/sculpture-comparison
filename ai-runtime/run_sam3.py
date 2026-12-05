import os,sys,json
from pathlib import Path
os.environ['HF_HOME']='D:/SculptureAI/cache/huggingface';os.environ['TRITON_CACHE_DIR']='D:/SculptureAI/cache/triton';os.environ['HF_HUB_OFFLINE']='1'
import torch,numpy as np
from PIL import Image
from sam3.model_builder import build_sam3_image_model
from sam3.model.sam3_image_processor import Sam3Processor
path=Path(sys.argv[1]);prompt=sys.argv[2] if len(sys.argv)>2 else 'statue';source=Image.open(path).convert('RGBA')
print('Loading official SAM3 checkpoint',flush=True)
model=build_sam3_image_model(checkpoint_path='D:/SculptureAI/models/sam3/sam3.pt',load_from_HF=False,device='cuda',compile=False)
processor=Sam3Processor(model,device='cuda',confidence_threshold=.3)
with torch.inference_mode(),torch.autocast('cuda',dtype=torch.bfloat16):
 state=processor.set_image(source.convert('RGB'));out=processor.set_text_prompt(state=state,prompt=prompt)
if not len(out['masks']):raise RuntimeError('SAM3 found no confident matching object. Try a different text prompt or the point-based mask tool.')
a=out['masks'].detach().cpu().numpy();a=np.max(a.reshape((-1,source.height,source.width)),axis=0)>0
alpha=Image.fromarray(np.minimum(a.astype('uint8')*255,np.asarray(source.getchannel('A'))));source.putalpha(alpha);box=alpha.getbbox()
if not box:raise RuntimeError('The predicted foreground is empty.')
source.crop(box).save(path.parent/'sam3-cutout.png');(path.parent/'sam3-result.json').write_text(json.dumps({'engine':'SAM3','prompt':prompt,'instances':len(out['masks']),'coverage':round(float(a.mean()*100),2)}));print('SAM3 cutout saved',flush=True)
