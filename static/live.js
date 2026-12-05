import {cameraAgents} from './museum-session.js';
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {GLTFExporter} from "three/addons/exporters/GLTFExporter.js";
import { assemblyStage } from "./assembly-stage.js";
import { museum } from "./museum.js";
import {directAssembly} from './direct-assembly.js';
import {componentExchange} from "./component-exchange.js";
import { handControls } from "./assembly-hands.js";

const $=id=>document.getElementById(id);
let observers, direct, exchange, liveView, savedView, savedStage, hands, museumView, currentModel, active, downloadUrl, galleryVersion=0;
const meshes=new Map();
let hasParts=false, draftSignature="", savedSignature="", saving;
const exhibits=new Map();
const removedKey="sculpture-comparison-removed-exhibits";
let removed=new Set();try{removed=new Set(JSON.parse(localStorage.getItem(removedKey)||'[]'));}catch{}
function persistRemoved(){localStorage.setItem(removedKey,JSON.stringify([...removed]));}
function editFields(){const object=exhibits.get(currentModel?.id)?.object;for(const id of ['x','y','z','size','depth'])$("exhibit-"+id).disabled=!object;if(!object)return;for(const axis of ['x','y','z'])$("exhibit-"+axis).value=object.position[axis].toFixed(3);$("exhibit-size").value=object.scale.x.toFixed(3);$("exhibit-depth").value=(object.scale.z/object.scale.x).toFixed(3);}
function applyEdits(){const object=exhibits.get(currentModel?.id)?.object;if(!object)return;const values=['x','y','z','size','depth'].map(id=>Number($("exhibit-"+id).value));if(!values.every(Number.isFinite)||Math.abs(values[0])>150||values[1]<-5||values[1]>10||Math.abs(values[2])>150||values[3]<.1||values[3]>8||values[4]<.05||values[4]>8){$("exhibit-edit-status").textContent='Enter valid positions, size 0.1–8 and depth 0.05–8.';return;}object.position.set(...values.slice(0,3));object.scale.set(values[3],values[3],values[3]*values[4]);rememberPlacement(object);savedStage.bind(object);savedView.render();$("exhibit-edit-status").textContent='Placement, size and thickness saved in this browser.';return object;}

const layoutKey="sculpture-comparison-gallery-layout-spacious-v2";
let layouts={};
try{layouts=JSON.parse(localStorage.getItem(layoutKey)??"{}")??{};}catch{}

function viewport(host,resetButton,immersive=false){
  const scene=new THREE.Scene(), group=new THREE.Group();
  scene.background=new THREE.Color(0x100b12);
  const camera=new THREE.PerspectiveCamera(39,1,.05,100);
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.toneMapping=THREE.NeutralToneMapping;
  host.append(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement);
  scene.add(group,new THREE.HemisphereLight(0xffffff,0x8b8075,1.45));
  const light=new THREE.DirectionalLight(0xfff7ec,1.6);
  light.position.set(-3,5,6);
  scene.add(light);
  let renderPending=false;const render=()=>{if(renderPending)return;renderPending=true;requestAnimationFrame(()=>{renderPending=false;renderer.render(scene,camera);});};
  function reset(){
    const box=new THREE.Box3().setFromObject(group);
    const size=box.isEmpty()?new THREE.Vector3(3,3,.2):box.getSize(new THREE.Vector3());
    const target=box.isEmpty()?new THREE.Vector3():box.getCenter(new THREE.Vector3());
    const distance=Math.max(size.y,size.x/Math.max(.2,camera.aspect),1)*1.8;
    controls.target.copy(target);
    camera.position.copy(target).add(new THREE.Vector3(.7,.24,1).normalize().multiplyScalar(distance));
    controls.update();
    render();
  }
  new ResizeObserver(()=>{
    if(!host.clientWidth||!host.clientHeight)return;
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    camera.aspect=host.clientWidth/host.clientHeight;
    camera.updateProjectionMatrix();
    if(immersive)render();else reset();
  }).observe(host);
  controls.addEventListener("change",render);
  resetButton.onclick=reset;
  return {scene,group,renderer,controls,camera,render,reset};
}

function makeMesh(piece){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(piece.mesh.vertices.flat(),3));
  const indices=[];
  for(const face of piece.mesh.faces){if(face.length===4){const [a,b,c,d]=face;indices.push(a,b,c,a,c,d);}else indices.push(...face);}
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const box=geometry.boundingBox;
  const size=box.getSize(new THREE.Vector3());
  const positions=geometry.getAttribute("position");
  const uv=[];
  for(let i=0;i<positions.count;i++){
    uv.push((positions.getX(i)-box.min.x)/size.x,(positions.getY(i)-box.min.y)/size.y);
  }
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92,side:THREE.DoubleSide});
  const texture=new THREE.TextureLoader().load(piece.url,()=>{
    liveView?.render();
    liveStatus();
  });
  texture.colorSpace=THREE.SRGBColorSpace;
  material.map=texture;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=piece.title;
  mesh.userData={source:piece.source,silhouetteFit:piece.fit};
  return mesh;
}

const loader=new GLTFLoader();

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
  const part={group,url:piece.modelUrl,state:"loading",width:1,depth:1,piece,index:0};
  if(piece.mesh){
    const mesh=makeMesh(piece);
    group.add(mesh);
    const dimensions=mesh.geometry.boundingBox.getSize(new THREE.Vector3());part.width=dimensions.x;part.depth=Math.max(.001,dimensions.z);
    part.state=piece.modelUrl?"loading":"relief";
  }
  meshes.set(piece.id,part);
  liveView.group.add(group);
  if(piece.modelUrl){
    loader.loadAsync(piece.modelUrl).then(({scene})=>{
      if(meshes.get(piece.id)!==part){disposePart(scene);return;}
      const bounds=new THREE.Box3().setFromObject(scene);
      const dimensions=bounds.getSize(new THREE.Vector3()),width=dimensions.x;part.depth=Math.max(.001,dimensions.z);
      if(!Number.isFinite(width)||width<=0){disposePart(scene);throw Error("Model has invalid bounds.");}
      const centre=bounds.getCenter(new THREE.Vector3());
      scene.position.sub(centre);
      const previousWidth=part.width;
      part.width=width;
      group.scale.multiplyScalar(previousWidth/width);
      for(const object of [...group.children]){group.remove(object);disposePart(object);}
      group.add(scene);
      part.state="sculpture";placePart(part,part.piece,part.index);
      liveStatus();
      liveView.reset();
    }).catch(()=>{
      if(meshes.get(piece.id)!==part)return;
      part.state=part.group.children.length?"relief":"unavailable";
      liveStatus();
    });
  }
  if(!piece.mesh&&!piece.modelUrl){
    fetch('/api/garden/relief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({png:piece.url,depth:.3})}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.error);return result;}).then(result=>{
      if(meshes.get(piece.id)!==part)return;const mesh=makeMesh({...piece,url:result.png,mesh:result});group.add(mesh);const dimensions=mesh.geometry.boundingBox.getSize(new THREE.Vector3());part.width=dimensions.x;part.depth=Math.max(.001,dimensions.z);part.state='relief';placePart(part,part.piece,part.index);liveStatus();liveView.reset();
    }).catch(error=>{if(meshes.get(piece.id)!==part)return;part.state='unavailable';liveStatus();$('live-status').textContent+=' · '+error.message;});
  }
  return part;
}
function placePart(part,piece,index){
 part.piece=piece;part.index=index;const scale=piece.size*.04/part.width,thickness=Number(piece.thickness??.3);
 part.group.scale.set(scale*piece.flip,scale,thickness/part.depth);
 part.group.position.set((piece.x-50)*.04,(50-piece.y)*.05,index*.037);part.group.rotation.z=-piece.angle*Math.PI/180;
 part.group.userData.thickness=thickness;part.group.userData.partId=piece.id;
}
export function focusPart(id){const part=meshes.get(id);if(!part||!part.group.children.length)return;const box=new THREE.Box3().setFromObject(part.group),size=box.getSize(new THREE.Vector3()),centre=box.getCenter(new THREE.Vector3()),distance=Math.max(size.x,size.y,1)*2.2;liveView.controls.target.copy(centre);liveView.camera.position.copy(centre).add(new THREE.Vector3(.85,.2,1).normalize().multiplyScalar(distance));liveView.controls.update();liveView.render();}

function liveStatus(){
  const states=[...meshes.values()].map(part=>part.state);
  const labels=[["sculpture","estimated 3D"],["relief","photo relief / 2.5D"],
                ["loading","loading"],["unavailable","unavailable"]];
  const counts=labels.map(([key,label])=>[states.filter(state=>state===key).length,label]);
  hasParts=states.some(state=>state==="sculpture"||state==="relief");
  $("live-status").textContent=states.length?counts.filter(([count])=>count)
    .map(([count,label])=>count+" "+label).join(" · "):"Add a fragment from either collection to find its counterpart.";
  $("save-assembly").disabled=!hasParts||states.includes("loading");
}

export function update(pieces){
  draftSignature=JSON.stringify(pieces.map(piece=>[piece.id,piece.x,piece.y,piece.size,piece.angle,piece.flip,piece.modelUrl,piece.thickness??.3]));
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
    placePart(part,piece,i);
  });
  liveStatus();
  liveView.renderer.domElement.dataset.parts=JSON.stringify([...meshes].map(([id,p])=>({id,title:p.group.name,thickness:p.group.userData.thickness,depth:new THREE.Box3().setFromObject(p.group).getSize(new THREE.Vector3()).z,state:p.state})));
  if(changed)liveView.reset();else liveView.render();
}

function database(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("sculpture-comparison",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("assemblies",{keyPath:"id"});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function store(mode,operation){
  const db=await database();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction("assemblies",mode);
      const request=operation(tx.objectStore("assemblies"));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error||Error("Could not access saved models."));
      tx.onerror=()=>reject(tx.error);
    });
  }finally{db.close();}
}

export async function save(){
  if(!liveView||!meshes.size||draftSignature===savedSignature)return;
  if(saving)return saving;
  const button=$("save-assembly");
  saving=(async()=>{
    button.disabled=true;
    try{
      for(let attempt=0;attempt<25&&[...meshes.values()].some(part=>part.state==="loading");attempt++){
        await new Promise(resolve=>setTimeout(resolve,160));
      }
      if(!liveView.group.children.some(group=>group.children.length))return;
      const signature=draftSignature;
      await saveGroup(liveView.group,"Composition",liveView.group.children.filter(group=>group.children.length).length);
      savedSignature=signature;
    }finally{saving=null;liveStatus();}
  })();
  return saving;
}

export async function exportDraft(){
 if(!liveView||!meshes.size)return null;
 if([...meshes.values()].some(part=>part.state==='loading'))throw Error('Wait for the 3D models to finish loading.');
 if(!hasParts)return null;
 return new GLTFExporter().parseAsync(liveView.group.clone(true),{binary:true});
}

async function saveGroup(group, title, parts){
  const buffer=await new GLTFExporter().parseAsync(group.clone(true),{binary:true});
  const model={id:crypto.randomUUID(),title:title+" · "+new Date().toLocaleString(),parts,date:Date.now(),buffer};
  await store("readwrite",records=>records.put(model));
  active=model.id;
}

let reconstructionView;

export function previewReconstruction(model){
  reconstructionView ??= viewport($("view-model"), $("view-reset"));
  const group=reconstructionView.group;
  for(const mesh of [...group.children]){
    mesh.geometry.dispose();
    mesh.material.dispose();
    group.remove(mesh);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(model.vertices.flat(),3));
  geometry.setIndex(model.faces.flat());
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:0xc7a384,roughness:.85});
  group.add(new THREE.Mesh(geometry,material));
  reconstructionView.reset();
}

export async function saveReconstruction(){
  await saveGroup(reconstructionView.group,"Three-view sculpture",1);
}

function rememberPlacement(object){
  const {position,rotation,scale}=object;
  layouts[object.userData.exhibitId]=[...position.toArray(),rotation.x,rotation.y,rotation.z,...scale.toArray()];
  editFields();
  try{localStorage.setItem(layoutKey,JSON.stringify(layouts));}catch{}
}

function initializeGallery(){
  if(savedView)return;
  savedView=viewport($("saved-model"),$("saved-reset"),true);
  savedStage=assemblyStage(savedView,rememberPlacement);
  museumView=museum(savedView,selectExhibit,savedStage.move,()=>exhibits.get(currentModel?.id)?.object);
  hands=handControls(()=>{},museumView.head,{faceOnly:true});
  exchange=componentExchange(savedView,()=>exhibits,()=>{savedStage.bind(exhibits.get(currentModel?.id)?.object);savedView.render();});
  direct=directAssembly(savedView,()=>exhibits,exchange,selectExhibit,rememberPlacement);
  observers=cameraAgents(savedView,()=>exhibits,exchange,rememberPlacement);
  $("exhibit-apply").onclick=applyEdits;
  $("exhibit-remove").onclick=async()=>{if(!currentModel)return;removed.add(currentModel.id);persistRemoved();await showGallery();$("exhibit-edit-status").textContent='Removed from this room. Restore it at any time; source files remain in the library.';};
  $("exhibit-restore").onclick=async()=>{removed.clear();persistRemoved();await showGallery();$("exhibit-edit-status").textContent='Removed exhibits restored.';};
  $("exhibit-save-edited").onclick=async()=>{const object=applyEdits();if(!object)return;const status=$("exhibit-edit-status"),button=$("exhibit-save-edited");button.disabled=true;try{const buffer=await new GLTFExporter().parseAsync(object.clone(true),{binary:true});const {saveCapturedWork}=await import('./work-library.js');const result=await saveCapturedWork({title:currentModel.title+' · edited',buffer,provenance:[...(currentModel.provenance||[]),...(()=>{const records=[];object.traverse(n=>{if(n.userData.source)records.push({title:n.userData.componentLabel||n.userData.title||n.name,source:n.userData.source,method:n.userData.method||'Existing component geometry'});});return records;})()],method:currentModel.method||'mixed',notes:('Edited in 3D assembly: placement, scale, depth and component operations. '+JSON.stringify(object.userData.componentExchanges||[])).slice(0,2900)});status.textContent='Edited GLB saved to My sculptures. Source record: '+result.id;}catch(e){status.textContent=e.message;}finally{button.disabled=false;}};
  $("museum-overview").onclick=()=>{museumView.overview();hands.recenter();};
  $("saved-reset").onclick=()=>{
    museumView.focus(exhibits.get(currentModel?.id)?.object);
    hands.recenter();
  };
}

function addExhibit(model,gltf,index){
  const contents=new THREE.Group(), object=new THREE.Group();
  const bounds=new THREE.Box3().setFromObject(gltf.scene);
  const size=bounds.getSize(new THREE.Vector3());
  const scale=1.8/Math.max(.01,size.x,size.y,size.z);
  contents.add(gltf.scene);
  bounds.getCenter(contents.position).multiplyScalar(-scale);
  contents.scale.setScalar(scale);
  object.add(contents);
  object.userData.exhibitId=model.id;
  const layout=layouts[model.id];
  if(Array.isArray(layout)&&[7,9].includes(layout.length)&&layout.every(Number.isFinite)){
    object.position.fromArray(layout);
    object.rotation.set(...layout.slice(3,6));
    if(layout.length===9)object.scale.fromArray(layout,6);else object.scale.setScalar(layout[6]);
  }else{
    object.position.set(0,0,0);
  }
  exhibits.set(model.id,{object,model});
  savedView.group.add(object);
}

function selectExhibit(id,reframe=true,burst=false){
  const entry=exhibits.get(id);
  if(!entry)return;
  const {model,object}=entry;
  const changed=currentModel?.id!==id;
  if(changed||burst){
    savedStage.bind(object,burst);
    hands.reset();
  }
  if(reframe){
    museumView.focus(object);
    hands.recenter();
  }
  active=id;
  currentModel=model;
  editFields();
  for(const button of $("assembly-list").children){
    button.setAttribute("aria-pressed",String(button.dataset.id===id));
  }
  $("saved-title").textContent=model.title;
  $("saved-status").textContent=exhibits.size+(exhibits.size===1?" exhibit":" exhibits")+" in this room";
  if(downloadUrl)URL.revokeObjectURL(downloadUrl);
  downloadUrl=model.buffer?URL.createObjectURL(new Blob([model.buffer],{type:"model/gltf-binary"})):null;
  const download=$("saved-download");
  download.href=model.url||downloadUrl;
  download.download=id==="sample"?"five-part-study.glb":"assembly-"+id+".glb";
  download.hidden=false;download.onclick=async event=>{event.preventDefault();const object=exhibits.get(currentModel?.id)?.object;if(!object)return;const bytes=await new GLTFExporter().parseAsync(object.clone(true),{binary:true});const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'})),a=document.createElement('a');a.href=url;a.download='edited-sculpture.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $("blender-stage-button").disabled=false;
  if(changed){
    $("blender-stage-download").hidden=true;
    $("blender-stage-status").textContent="";
  }
}

export async function showGallery(){
  const version=++galleryVersion;
  initializeGallery();
  $("saved-status").textContent="Loading exhibits…";
  const records=await store("readonly",gallery=>gallery.getAll());
  const response=await fetch('/api/studio/works');
  if(response.ok){const library=await response.json();for(const work of library.filter(w=>w.glb&&!w.museum_run))records.push({id:work.id,title:work.title,parts:work.provenance.length,date:work.created*1000,provenance:work.provenance,method:work.method,url:'/api/studio/file/'+work.id+'/sculpture.glb'});}
  if(version!==galleryVersion)return;
  records.sort((a,b)=>a.date-b.date);
  records.unshift({id:"sample",title:"Five-part study",parts:5,url:"/assembly.glb"});
  const visible=records.filter(row=>!removed.has(row.id));
  for(const [id,entry] of exhibits){if(!visible.some(row=>row.id===id)){savedView.group.remove(entry.object);disposePart(entry.object);exhibits.delete(id);}}
  const preferred=active||visible.at(-1)?.id;
  const list=$("assembly-list");
  list.replaceChildren();
  const loader=new GLTFLoader();
  for(const [index,model] of visible.entries()){
    if(!exhibits.has(model.id)){
      try{
        const gltf=model.url?await loader.loadAsync(model.url):await loader.parseAsync(model.buffer,"");
        if(version!==galleryVersion){disposePart(gltf.scene);return;}
        addExhibit(model,gltf,index);
      }catch(error){console.warn("Exhibit could not be opened",model.id,error);continue;}
    }
    const button=document.createElement("button");
    button.textContent=model.title;
    button.dataset.id=model.id;
    button.onclick=()=>selectExhibit(model.id);
    list.prepend(button);
  }
  // Fit a broad staggered display to the actual collection, including partial rows.
  const entries=[...exhibits.values()],columns=Math.max(1,Math.ceil(Math.sqrt(entries.length*1.35))),rows=Math.ceil(entries.length/columns);
  entries.forEach((entry,index)=>{if(layouts[entry.model.id])return;const row=Math.floor(index/columns),count=Math.min(columns,entries.length-row*columns),column=index%columns;
    entry.object.position.set((column-(count-1)/2)*4.4+(row%2?.65:-.65),0,((rows-1)/2-row)*4.8-6);
  });
  savedView.renderer.domElement.dataset.galleryWorks=String(entries.length);
  savedView.renderer.domElement.dataset.galleryColumns=String(columns);
  exchange.refresh();direct.refresh();
  if(exhibits.size){selectExhibit(exhibits.has(preferred)?preferred:exhibits.keys().next().value,false,true);museumView.overview();}
  else {currentModel=null;active=null;savedStage.bind(null);editFields();$("saved-title").textContent='Empty room';$("saved-status").textContent="No exhibits in this room. Restore removed exhibits or save a new sculpture.";$("saved-download").hidden=true;$("blender-stage-button").disabled=true;savedView.render();}
}

export function preferExhibit(id){active=id;}

export function hideAssembly(){
  observers?.pause();
  direct?.close();
  galleryVersion++;
  museumView?.close();
  hands?.stop();
  savedStage?.clear();
}

$("blender-stage-button").onclick=async()=>{
  const model=currentModel;
  if(!model)return;
  const button=$("blender-stage-button"), status=$("blender-stage-status"), link=$("blender-stage-download");
  const room=$("museum-room").value;
  if(room==="white_study"){status.textContent="Choose an HDR museum room to export a Blender lighting stage. Edited GLB copies are available in My sculptures.";return;}
  button.disabled=true;
  link.hidden=true;
  status.textContent="Blender MCP is creating the stage…";
  try{
    const bytes=await new GLTFExporter().parseAsync(exhibits.get(model.id).object.clone(true),{binary:true});
    const response=await fetch("/api/blender-stage?room="+encodeURIComponent(room),{
      method:"POST",headers:{"Content-Type":"model/gltf-binary"},body:bytes
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.error);
    if(currentModel!==model)return;
    link.href=data.url;
    link.hidden=false;
    status.textContent="Blender stage is ready.";
  }catch(error){
    if(currentModel===model)status.textContent=error.message;
  }finally{
    if(currentModel===model)button.disabled=false;
  }
};


window.addEventListener('sculpture-work-deleted',async event=>{
 const id=event.detail;galleryVersion++;
 const entry=exhibits.get(id);
 if(entry){savedView.group.remove(entry.object);disposePart(entry.object);exhibits.delete(id);}
 if(active===id)active=null;
 if(currentModel?.id===id)currentModel=null;
 if(savedView){exchange?.refresh();direct?.refresh();savedView.render();}
 if(!$('assembly').hidden)await showGallery();
});
