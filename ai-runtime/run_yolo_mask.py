import os,sys,json
from pathlib import Path
os.environ['YOLO_CONFIG_DIR']='D:/SculptureAI/cache/yolo'
from ultralytics import YOLO
from PIL import Image
import numpy as np
path=Path(sys.argv[1]);im=Image.open(path).convert('RGBA');rgb=Image.new('RGBA',im.size,(127,127,127,255));rgb.alpha_composite(im)
model=YOLO('D:/SculptureAI/models/yolo26x-seg.pt');result=model.predict(rgb.convert('RGB'),imgsz=640,conf=.15,device=0,verbose=False)[0]
if result.masks is None:raise RuntimeError('YOLO26 found no foreground instance. Use the existing point-prompted SAM mask instead.')
a=np.max(result.masks.data.cpu().numpy(),axis=0);alpha=Image.fromarray((a*255).astype('uint8')).resize(im.size,Image.Resampling.BILINEAR);im.putalpha(alpha);box=alpha.getbbox()
if not box:raise RuntimeError('YOLO26 returned an empty foreground.')
im.crop(box).save(path.parent/'cutout.png');(path.parent/'segmentation.json').write_text(json.dumps({'engine':'YOLO26x-seg','instances':len(result.boxes),'coverage':round(float((np.asarray(alpha)>127).mean()*100),2)}));print('YOLO26 mask saved',flush=True)
