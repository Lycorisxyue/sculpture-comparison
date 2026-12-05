import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";

export async function mount(){
  const host=document.getElementById("model");
  const status=document.getElementById("model-status");
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xf5f4f1);
  const camera=new THREE.PerspectiveCamera(38,1,.05,100);
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  host.append(renderer.domElement);
  const control=new OrbitControls(camera,renderer.domElement);
  function reset(){control.target.set(0,1.45,0);camera.position.set(3.3,1.05,5.9).multiplyScalar(Math.max(1,.98/camera.aspect)).add(control.target);control.update();}
  reset();
  scene.add(new THREE.HemisphereLight(0xffffff,0x8a7a65,2.4));
  const key=new THREE.DirectionalLight(0xfff1dc,2.2);key.position.set(-3,5,4);scene.add(key);
  scene.add(new THREE.GridHelper(7,14,0xc0b8ad,0xded9d0));
  const resize=()=>{
    if(!host.clientWidth||!host.clientHeight)return;
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    const oldAspect=camera.aspect;
    camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();
    if(Math.abs(oldAspect-camera.aspect)>.05)reset();
    renderer.render(scene,camera);
  };
  new ResizeObserver(resize).observe(host);
  control.addEventListener("change",()=>renderer.render(scene,camera));
  const [gltf,parts]=await Promise.all([new GLTFLoader().loadAsync("/assembly.glb"),fetch("/assembly.json").then(r=>r.json())]);
  scene.add(gltf.scene);
  const nodes=parts.map((_,i)=>gltf.scene.getObjectByName("Part_"+(i+1)));
  const initial=nodes.map(node=>node.position.clone());
  const offsets=[[-.1,.15,.15],[.15,.55,0],[-.8,0,0],[0,-.18,0],[.8,0,0]];
  const explode=document.getElementById("explode");
  explode.onclick=()=>{
    const separated=explode.getAttribute("aria-pressed")!=="true";
    explode.setAttribute("aria-pressed",String(separated));
    explode.textContent=separated?"Assemble parts":"Separate parts";
    nodes.forEach((node,i)=>{node.position.copy(initial[i]);if(separated)node.position.add(new THREE.Vector3(...offsets[i]));});
    renderer.render(scene,camera);
  };
  document.getElementById("reset").onclick=reset;
  for(const part of parts){
    const li=document.createElement("li"),source=document.createElement("a"),viewer=document.createElement("a");
    source.href=part.source;source.textContent=part.title;source.target="_blank";source.rel="noopener";
    viewer.href=part.viewer;viewer.textContent="Official viewer";viewer.target="_blank";viewer.rel="noopener";
    li.append(part.role+" · ",source," · ",viewer);
    document.getElementById("parts").append(li);
  }
  status.hidden=true;resize();
}

