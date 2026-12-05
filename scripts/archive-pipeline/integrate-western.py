from pathlib import Path
root=Path("outputs/Sculpture_Comparison_Complete")
p=root/"server.py"
s=p.read_text(encoding="utf-8")
template='''def western_models():
    directory = ROOT / "static/western-models"
    models = []
    for path in sorted(directory.glob("*.glb")):
        row = ROWS.get("western/" + path.stem)
        if row:
            models.append({"key": row["key"], "title": row["title"], "source": row["source_url"],
                           "url": "/western-models/" + path.name})
    return models


'''
s=s.replace('class Handler(BaseHTTPRequestHandler):',template+'class Handler(BaseHTTPRequestHandler):')
s=s.replace('            if url.path=="/api/search":','            if url.path=="/api/western-models":\n                return self.json(western_models())\n            if url.path=="/api/search":')
p.write_text(s,encoding="utf-8")
p=root/"static/index.html"
s=p.read_text(encoding="utf-8")
s=s.replace('<p class="hint">Each Western cutout becomes a shallow relief. Drag the model to orbit.</p>','''<p class="hint">Ready sculptures use museum photographs as surface textures. Other matches use a photo-textured relief. Drag to orbit.</p>
<div class="controls" id="western-model-picker" hidden>
<label for="western-model-select">Textured model</label>
<select id="western-model-select"></select><button id="western-model-add">Add to Western board</button>
</div>''')
p.write_text(s,encoding="utf-8")
p=root/"static/app.js"
s=p.read_text(encoding="utf-8")
s=s.replace('let selected, snapshot, live;','let selected, snapshot, live;\nconst westernModels = new Map();')
s=s.replace('const item={id:crypto.randomUUID(),side:row.side,url:png(result),title:row.title,','const item={id:crypto.randomUUID(),side:row.side,url:png(result),title:row.title,key:row.key,source:row.source_url,')
s=s.replace('title:match.title,source:match.source,fit:match.fit,url:png(match),mesh:match.mesh','title:match.title,key:match.key,source:match.source,fit:match.fit,url:png(match),mesh:match.mesh')
s=s.replace('if(live&&!$("collage").hidden)live.update(boards.western.filter(piece=>piece.mesh));','''if(!live||$("collage").hidden)return;
  live.update(boards.western.map(piece=>({...piece, modelUrl:westernModels.get(piece.key)?.url}))
    .filter(piece=>piece.mesh||piece.modelUrl));''')
s += '''
async function loadWesternModels(){
  const list=await api("/api/western-models");
  westernModels.clear();
  const select=$("western-model-select");
  select.replaceChildren();
  for(const entry of list){
    westernModels.set(entry.key,entry);
    const option=element("option",entry.title,{value:entry.key});
    select.append(option);
  }
  $("western-model-picker").hidden=!list.length;
  updatePreview();
}
loadWesternModels().catch(error=>console.warn(error));
$("western-model-add").onclick=async()=>{
  const row=westernModels.get($("western-model-select").value);
  if(!row)return;
  const button=$("western-model-add");
  button.disabled=true;
  try{
    const result=await api("/api/mask",{key:row.key,x:.5,y:.49});
    addPiece({...row,side:"western",source_url:row.source},result);
  }catch(error){$("pair-status").textContent=error.message;}
  finally{button.disabled=false;}
};
'''
p.write_text(s,encoding="utf-8")
p=root/"static/live.js"
s=p.read_text(encoding="utf-8")
s=s.replace('  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({\n    color:0xc1ad91,roughness:.9,side:THREE.DoubleSide\n  }));','''  const box=geometry.boundingBox;
  const size=box.getSize(new THREE.Vector3());
  const positions=geometry.getAttribute("position");
  const uv=[];
  for(let i=0;i<positions.count;i++){
    uv.push((positions.getX(i)-box.min.x)/size.x,(positions.getY(i)-box.min.y)/size.y);
  }
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92,side:THREE.DoubleSide});
  const texture=new THREE.TextureLoader().load(piece.url,()=>liveView?.render());
  texture.colorSpace=THREE.SRGBColorSpace;
  material.map=texture;
  const mesh=new THREE.Mesh(geometry,material);''')
a=s.index('export function update(pieces){')
b=s.index('function database()',a)
s=s[:a]+'''const loader=new GLTFLoader();

function disposePart(node){
  node.traverse(object=>{
    if(!object.isMesh)return;
    object.geometry.dispose();
    for(const material of [object.material].flat()){
      for(const value of Object.values(material))if(value?.isTexture)value.dispose();
      material.dispose();
    }
  });
}

function addPart(piece){
  const group=new THREE.Group();
  group.name=piece.title;
  group.userData={source:piece.source,archiveKey:piece.key,silhouetteFit:piece.fit};
  const part={group,url:piece.modelUrl,state:"loading",width:1};
  if(piece.mesh){
    const mesh=makeMesh(piece);
    group.add(mesh);
    part.width=mesh.geometry.boundingBox.getSize(new THREE.Vector3()).x;
    part.state="relief";
  }
  meshes.set(piece.id,part);
  liveView.group.add(group);
  if(piece.modelUrl){
    loader.loadAsync(piece.modelUrl).then(({scene})=>{
      if(meshes.get(piece.id)!==part){disposePart(scene);return;}
      const bounds=new THREE.Box3().setFromObject(scene);
      const width=bounds.getSize(new THREE.Vector3()).x;
      if(!Number.isFinite(width)||width<=0){disposePart(scene);throw Error("Model has invalid bounds.");}
      const centre=bounds.getCenter(new THREE.Vector3());
      scene.position.sub(centre);
      const previousWidth=part.width;
      part.width=width;
      group.scale.multiplyScalar(previousWidth/width);
      for(const object of [...group.children]){group.remove(object);disposePart(object);}
      group.add(scene);
      part.state="sculpture";
      liveStatus();
      liveView.reset();
    }).catch(()=>{
      if(meshes.get(piece.id)!==part)return;
      part.state=part.group.children.length?"relief":"unavailable";
      liveStatus();
    });
  }
  return part;
}

function liveStatus(){
  const states=[...meshes.values()].map(part=>part.state);
  const labels=[["sculpture","textured 3D"],["relief","textured relief"],
                ["loading","loading"],["unavailable","unavailable"]];
  const counts=labels.map(([key,label])=>[states.filter(state=>state===key).length,label]);
  hasParts=states.some(state=>state==="sculpture"||state==="relief");
  $("live-status").textContent=states.length?counts.filter(([count])=>count)
    .map(([count,label])=>count+" "+label).join(" · "):"Add a fragment to find its Western counterpart.";
  $("save-assembly").disabled=!hasParts;
}

export function update(pieces){
  if(!pieces.length&&!liveView){liveStatus();return;}
  liveView ||= viewport($("live-model"),$("live-reset"));
  const next=new Map(pieces.map(piece=>[piece.id,piece.modelUrl]));
  let changed=meshes.size!==pieces.length;
  for(const [id,part] of meshes){
    if(next.has(id)&&next.get(id)===part.url)continue;
    liveView.group.remove(part.group);
    disposePart(part.group);
    meshes.delete(id);
    changed=true;
  }
  pieces.forEach((piece,i)=>{
    let part=meshes.get(piece.id);
    if(!part){part=addPart(piece);changed=true;}
    const scale=piece.size*.04/part.width;
    part.group.scale.set(scale*piece.flip,scale,scale);
    part.group.position.set((piece.x-50)*.04,(50-piece.y)*.05,i*.037);
    part.group.rotation.z=-piece.angle*Math.PI/180;
  });
  liveStatus();
  if(changed)liveView.reset();else liveView.render();
}

'''+s[b:]
p.write_text(s,encoding="utf-8")
