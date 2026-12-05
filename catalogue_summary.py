from collections import Counter
import re

def material(row):
 text=row.get('medium','').lower()
 for label,pattern in [('Bronze / copper',r'bronze|copper|brass'),('Stone / marble',r'stone|marble|limestone|sandstone|schist|granite'),('Wood',r'wood'),('Ceramic / clay',r'terracotta|clay|ceramic|porcelain|earthenware'),('Painting / textile',r'paint|pigment|silk|cotton|canvas|ink|paper'),('Other metal',r'gold|silver|iron|metal|lead')]:
  if re.search(pattern,text):return label
 return 'Other / unspecified'

def figure(row):
 text=row.get('title','').lower()
 for label,pattern in [('Buddha',r'buddha|shakyamuni|sakyamuni|amitabha|amitayus'),('Bodhisattva / Tara',r'bodhisattva|avalok|guanyin|manjushri|tara\b'),('Guardians / wrathful deities',r'guardian|vajrapani|yamantaka|achala|acala|mahakala|hevajra|chakrasamvara'),('Classical deities',r'aphrodite|venus|apollo|eros|herak|hercul|artemis|diana|demeter|zeus|jupiter|bacch|dionys|satyr|muse'),('Christian figures',r'christ|virgin|mary|saint|angel|madonna|crucifix')]:
  if re.search(pattern,text):return label
 return 'Other / unidentified'

def summary(rows):
 rows=list(rows.values())
 def counts(key):return [dict(label=k,count=v) for k,v in sorted(Counter(key(r) for r in rows).items(),key=lambda p:(-p[1],p[0]))]
 return dict(total=len(rows),dimensions={'collections':counts(lambda r:'Buddhist collection' if r['side']=='buddhist' else 'Western collection'),'museums':counts(lambda r:r.get('museum') or 'Unspecified'),'materials':counts(material),'figures':counts(figure),'access':counts(lambda r:'Official 3D link' if r.get('viewer_url') else '2D record only')},note='Counts describe catalogue records, not unique physical objects. Material groups use the first matching medium term; figure groups use title keywords. These browsing categories may need scholarly review.')
