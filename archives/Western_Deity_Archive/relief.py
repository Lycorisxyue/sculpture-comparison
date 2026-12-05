from __future__ import annotations
import json
from PIL import Image, ImageFilter

def geometry(image, alpha, depth):
    bounds=alpha.getbbox()
    gray=image.convert("L").crop(bounds)
    mask=alpha.crop(bounds)
    gray.thumbnail((96,96))
    mask=mask.resize(gray.size,Image.Resampling.NEAREST)
    gray=gray.filter(ImageFilter.GaussianBlur(1))
    width,height=gray.size
    unit=2/max(width,height)
    vertices,faces,indices={},[],{}
    def vertex(x,y,front):
        key=(x,y,front)
        if key not in indices:
            indices[key]=len(vertices)
            vertices[key]=((x-width/2)*unit,(height/2-y)*unit,
                depth*(0.35+0.65*gray.getpixel((min(width-1,x),min(height-1,y)))/255) if front else 0)
        return indices[key]
    solid={(x,y) for y in range(height) for x in range(width) if mask.getpixel((x,y))>=128}
    for x,y in sorted(solid):
        corners=[(x,y),(x,y+1),(x+1,y+1),(x+1,y)]
        top=[vertex(*p,True) for p in corners]
        bottom=[vertex(*p,False) for p in corners]
        faces.extend((top,bottom[::-1]))
        for edge, neighbor in enumerate(((x-1,y),(x,y+1),(x+1,y),(x,y-1))):
            if neighbor not in solid:
                n=(edge+1)%4
                faces.append([top[n],top[edge],bottom[edge],bottom[n]])
    if not faces:
        raise ValueError("Mask has no printable geometry")
    return list(vertices.values()),faces

def blender_code(row, image, alpha, depth):
    vertices,faces=geometry(image,alpha,depth)
    payload=json.dumps([row["id"],row["title"],vertices,faces],ensure_ascii=True,separators=(",",":"))
    return f"""import bpy, json
key, title, vertices, faces = json.loads({payload!r})
collection = bpy.data.collections.get("Western Deity Reliefs")
if collection is None:
    collection = bpy.data.collections.new("Western Deity Reliefs")
    bpy.context.scene.collection.children.link(collection)
mesh = bpy.data.meshes.new(title + " / shallow relief")
mesh.from_pydata(vertices, [], faces)
mesh.update()
obj = bpy.data.objects.new(title + " / shallow relief", mesh)
obj["archive_id"] = key
collection.objects.link(obj)
result = dict(object_name=obj.name, vertices=len(mesh.vertices), faces=len(mesh.polygons))
"""


