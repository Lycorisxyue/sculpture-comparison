import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
export const $=id=>document.getElementById(id);
export async function api(path,body){
 const response=await fetch('/api/studio/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'The request failed.');return result;
}
export function el(tag,content='',props={}){const node=document.createElement(tag);node.textContent=content;return Object.assign(node,props);}
export function bytes64(bytes){let binary='';const data=new Uint8Array(bytes);for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));return btoa(binary);}
export function readFile(file){return file?file.arrayBuffer().then(bytes64):Promise.resolve(null);}
export function download(data,name,mime){const url=URL.createObjectURL(new Blob([data],{type:mime}));const a=el('a','',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export async function glb(group,options={}){return new GLTFExporter().parseAsync(group.clone(true),{binary:true,onlyVisible:true,...options});}
export function viewer(host,whiteRoom=false){
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.toneMapping=THREE.NeutralToneMapping;host.replaceChildren(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x0b0a10);
 const camera=new THREE.PerspectiveCamera(42,1,.05,150),controls=new OrbitControls(camera,renderer.domElement),group=new THREE.Group();scene.add(group);
 scene.add(new THREE.HemisphereLight(0xffffff,0xb6b7a7,2));const light=new THREE.DirectionalLight(0xffffff,2.5);light.position.set(2,8,6);scene.add(light);
 if(whiteRoom){
  const wall=new THREE.MeshStandardMaterial({color:0xf8f8f4,roughness:1}),floorMat=new THREE.MeshStandardMaterial({color:0xe5e6df,roughness:.9});
  const floor=new THREE.Mesh(new THREE.BoxGeometry(14,.12,10),floorMat);floor.position.set(0,-.1,-.5);scene.add(floor);
  const back=new THREE.Mesh(new THREE.BoxGeometry(14,3.8,.12),wall);back.position.set(0,1.8,-5.5);scene.add(back);
  const side=new THREE.Mesh(new THREE.BoxGeometry(.12,3.8,10),wall);side.position.set(-7,1.8,-.5);scene.add(side);
  const grid=new THREE.GridHelper(14,14,0xbec3b2,0xd7dacf);grid.position.y=-.03;scene.add(grid);
 }
 const render=()=>{renderer.domElement.dataset.camera=camera.position.toArray().map(v=>v.toFixed(4)).join(',');renderer.render(scene,camera);};
 function reset(){if(whiteRoom){camera.position.set(8,6.5,10);controls.target.set(0,1,-.7);}else{const box=new THREE.Box3().setFromObject(group);const centre=box.isEmpty()?new THREE.Vector3():box.getCenter(new THREE.Vector3());const size=box.isEmpty()?2:Math.max(...box.getSize(new THREE.Vector3()).toArray());controls.target.copy(centre);camera.position.copy(centre).add(new THREE.Vector3(size*.7,size*.4,size*1.8));}controls.update();render();}
 const observer=new ResizeObserver(()=>{if(!host.clientWidth||!host.clientHeight)return;renderer.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();render();});observer.observe(host);controls.addEventListener('change',render);reset();
 return {scene,camera,group,renderer,render,reset,controls};
}
export function dispose(object){object.traverse(node=>{if(!node.isMesh)return;node.geometry.dispose();for(const m of [node.material].flat()){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});}
