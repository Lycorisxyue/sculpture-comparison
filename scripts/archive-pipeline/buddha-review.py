from pathlib import Path
from PIL import Image,ImageDraw
import cv2,json
p=next(Path('D:/xue/ucl/s1/Coding/w4').glob('*/4.mp4'))
v=cv2.VideoCapture(str(p)); n=int(v.get(cv2.CAP_PROP_FRAME_COUNT)); fps=v.get(cv2.CAP_PROP_FPS); print(n,fps)
out=Image.new('RGB',(1200,930),'white'); d=ImageDraw.Draw(out)
for i in range(12):
 frame=int((n-1)*i/11); v.set(cv2.CAP_PROP_POS_FRAMES,frame); ok,b=v.read()
 if ok:
  im=Image.fromarray(cv2.cvtColor(b,cv2.COLOR_BGR2RGB)); im.thumbnail((390,210)); x=i%3*400;y=i//3*230;out.paste(im,(x,y));d.text((x+4,y+211),f'{frame/fps:.1f}s',fill='black')
out.save('work/buddha-video-frames.jpg')
root=Path('outputs/Buddhist_Sculpture_Archive/data')
rows=json.loads((root/'catalogue.json').read_text(encoding='utf-8'));bad=[]
for row in rows:
 try:
  with Image.open(root/row['dataset']/row['filename']) as image: image.load()
 except Exception as e: bad.append((row['id'],row['image_url'],str(e)))
print('Decoded',len(rows)-len(bad),'bad',bad)
