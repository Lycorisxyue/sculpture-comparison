import * as THREE from 'three';
import {$,viewer,glb,download,dispose} from './studio-common.js';
import {saveCapturedWork} from './work-library.js';
let view,mesh,imageData,provenance=[],busy=false,initialized=false,latest;
const params=[['relief-x','x',-5,5],['relief-y','y',-5,5],['relief-z','z',-5,5],['relief-scale','scale',.1,5]];
function placement(){
 if(!mesh)return;const values={};for(const [id,key,min,max]of params){const n=Number($(id).value);if(!Number.isFinite(n)||n<min||n>max)throw Error('Use positions within ±5 and a size between 0.1 and 5.');values[key]=n;}
 mesh.position.set(values.x,values.y,values.z);mesh.scale.setScalar(values.scale);view.render();
 view.renderer.domElement.dataset.position=JSON.stringify(mesh.position.toArray());view.renderer.domElement.dataset.depth=$('relief-depth').value;
}
function ready(){return Boolean(mesh)&&!busy;}
async function build(){
 if(busy)return;if(!imageData){$('relief-status').textContent='Choose a PNG or take a region from a Garden image.';return;}
 busy=true;$('relief-build').disabled=true;$('relief-status').textContent='Building a closed, editable photo relief…';
 try{
  const response=await fetch('/api/garden/relief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({png:imageData,depth:Number($('relief-depth').value)})});
  const result=await response.json();if(!response.ok)throw Error(result.error);
  const first=!mesh;imageData=result.png;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(result.vertices.flat(),3));const indices=[];
  for(const f of result.faces){if(f.length===4)indices.push(f[0],f[1],f[2],f[0],f[2],f[3]);else indices.push(...f);}
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();const box=geometry.boundingBox,size=box.getSize(new THREE.Vector3()),p=geometry.attributes.position,uv=[];
  for(let i=0;i<p.count;i++)uv.push((p.getX(i)-box.min.x)/Math.max(.001,size.x),(p.getY(i)-box.min.y)/Math.max(.001,size.y));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const texture=await new THREE.TextureLoader().loadAsync(imageData);texture.colorSpace=THREE.SRGBColorSpace;
  if(mesh){view.group.remove(mesh);dispose(mesh);}
  mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,roughness:.88,side:THREE.DoubleSide}));mesh.name=$('relief-name').value||'Single-image relief';mesh.userData={method:'single-image photo relief / 2.5D',sources:provenance,depth:result.depth};
  view.group.add(mesh);placement();if(first)view.reset();latest=null;
  $('relief-status').textContent='Relief built. Adjust front/back Z, height, size or rebuild the thickness. The back surface is interpreted, not recovered from the photograph.';
 }catch(e){$('relief-status').textContent=e.message;}finally{busy=false;$('relief-build').disabled=false;$('relief-save').disabled=$('relief-download').disabled=!ready();}
}
function initialize(){
 if(initialized)return;initialized=true;view=viewer($('relief-viewer'));
 $('relief-file').onchange=async()=>{
  const file=$('relief-file').files[0];if(!file)return;
  try{if(file.size>8_000_000||file.type!=='image/png')throw Error('Choose a PNG under 8 MB.');
   const bitmap=await createImageBitmap(file);try{const factor=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*factor);canvas.height=Math.round(bitmap.height*factor);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);imageData=canvas.toDataURL('image/png');latest=null;$('relief-save').disabled=$('relief-download').disabled=$('relief-open-exhibit').disabled=true;provenance=[];$('relief-name').value=file.name.replace(/\.png$/i,'');$('relief-status').textContent='Image ready. Choose thickness and build the relief.';}finally{bitmap.close();}
  }catch(e){$('relief-status').textContent=e.message;}
 };
 $('relief-build').onclick=build;$('relief-transform').onclick=()=>{try{placement();latest=null;}catch(e){$('relief-status').textContent=e.message;}};
 $('relief-use-selected').onclick=()=>window.dispatchEvent(new Event('sculpture-relief-selected'));
 $('relief-download').onclick=async()=>{try{placement();download(await glb(view.group),'edited-photo-relief.glb','model/gltf-binary');}catch(e){$('relief-status').textContent=e.message;}};
 const open=document.createElement('button');open.textContent='Open saved relief in exhibition';open.id='relief-open-exhibit';open.disabled=true;$('relief-save').parentElement.append(open);
 open.onclick=async()=>{if(!latest)return;const live=await import('./live.js');live.preferExhibit(latest.id);window.dispatchEvent(new CustomEvent('sculpture-navigate',{detail:'assembly'}));};
 $('relief-save').onclick=async()=>{
  if(!ready())return;$('relief-save').disabled=true;
  try{placement();view.render();latest=await saveCapturedWork({title:$('relief-name').value.trim()||'Single-image relief',png:imageData,buffer:await glb(view.group),provenance,method:'photo-relief',notes:'Single-image interpreted relief. Thickness '+$('relief-depth').value+'; position '+mesh.position.toArray().join(', ')+'; scale '+mesh.scale.x+'. No complete side or rear reference was supplied.'});open.disabled=false;$('relief-status').textContent='Edited relief saved with its image and source record. Open it in the exhibition to position it, change depth or remove it from the room.';
  }catch(e){$('relief-status').textContent=e.message;}finally{$('relief-save').disabled=false;}
 };
}
export function showRelief(){initialize();}
export function prepareRelief(payload){initialize();latest=null;$('relief-save').disabled=$('relief-download').disabled=$('relief-open-exhibit').disabled=true;imageData=payload.png;provenance=[{title:payload.title,key:payload.key||'',source:payload.source||'',method:'photo-relief'}];$('relief-name').value=payload.title||'Image-region relief';$('relief-status').textContent=payload.note||'Image ready. Build a relief, then inspect and edit it.';$('single-relief').scrollIntoView({behavior:'smooth',block:'start'});}
