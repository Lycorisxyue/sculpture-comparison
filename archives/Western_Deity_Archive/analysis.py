from __future__ import annotations
import argparse, json, os
from pathlib import Path

ROOT=Path(__file__).resolve().parent
CLIP_ID="openai/clip-vit-base-patch32"
SAM_NAME="sam2.1_b.pt"
LABELS=["Greek or Roman marble statue", "bronze deity statuette", "sculpted deity head or bust", "mythological relief", "Christian devotional sculpture", "carved devotional relief", "standing deity figure", "seated deity figure"]

def load_clip(local=False):
    from transformers import CLIPModel, CLIPProcessor
    directory=ROOT/"models"/"clip"
    source=str(directory) if any((directory/name).is_file() and (directory/name).stat().st_size > 600_000_000 for name in ("model.safetensors","pytorch_model.bin")) else CLIP_ID
    model=CLIPModel.from_pretrained(source,local_files_only=local,use_safetensors=False if source!=CLIP_ID and (directory/"pytorch_model.bin").is_file() else None).eval()
    processor=CLIPProcessor.from_pretrained(source,local_files_only=local)
    return model,processor

def vectors(model, processor, *, images=None, text=None):
    import torch
    inputs=processor(images=images, text=text, padding=True, return_tensors="pt")
    with torch.inference_mode():
        result=model.get_image_features(**inputs) if images is not None else model.get_text_features(**inputs)
        if not isinstance(result, torch.Tensor):
            result=result.pooler_output
        return torch.nn.functional.normalize(result,dim=-1).cpu().numpy()

def index():
    from PIL import Image, ImageOps
    import numpy as np
    import torch
    torch.set_num_threads(min(6,os.cpu_count() or 2))
    data=json.loads((ROOT/"data/catalogue.json").read_text(encoding="utf-8"))
    model,processor=load_clip()
    labels=vectors(model,processor,text=LABELS)
    ids,embeddings,classes=[],[],{}
    for start in range(0,len(data),12):
        batch=data[start:start+12]
        images=[]
        for row in batch:
            with Image.open(ROOT/"data"/row["dataset"]/row["filename"]) as im:
                images.append(ImageOps.exif_transpose(im).convert("RGB"))
        vec=vectors(model,processor,images=images)
        embeddings.extend(vec)
        for row, scores in zip(batch,vec@labels.T):
            ids.append(row["id"])
            classes[row["id"]]=LABELS[int(scores.argmax())]
        print(f"CLIP {len(ids)}/{len(data)}",flush=True)
    if not ids:
        raise RuntimeError("No catalogue images found")
    np.savez_compressed(ROOT/"data/clip_index.npz",ids=np.array(ids),vectors=np.array(embeddings))
    (ROOT/"data/clip_labels.json").write_text(json.dumps(classes,indent=2),encoding="utf-8")

def mask(row, x, y):
    import numpy as np
    from PIL import Image, ImageOps
    from ultralytics import SAM
    im=ImageOps.exif_transpose(Image.open(ROOT/"data"/row["dataset"]/row["filename"])).convert("RGB")
    im.thumbnail((960,960))
    model_path=ROOT/"models"/SAM_NAME
    if not model_path.exists():
        raise RuntimeError("Download the SAM checkpoint using the setup instructions.")
    model=SAM(str(model_path))
    result=model.predict(source=np.asarray(im)[:,:,::-1].copy(), points=[[x*(im.width-1),y*(im.height-1)]],labels=[1],verbose=False,device="cpu")[0]
    if result.masks is None or not len(result.masks.data):
        raise RuntimeError("No region found at the selected point.")
    alpha=Image.fromarray((result.masks.data[0].cpu().numpy()*255).astype("uint8")).resize(im.size,Image.Resampling.NEAREST)
    if not alpha.getbbox():
        raise RuntimeError("The selected mask is empty.")
    return im,alpha

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=["index","download-clip"])
    args=parser.parse_args()
    if args.action=="index": index()
    else: load_clip()




