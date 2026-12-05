import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

const $=id=>document.getElementById(id);
const rooms={
  sculpture_exhibition:"https://polyhaven.com/a/sculpture_exhibition",
  museum_of_ethnography:"https://polyhaven.com/a/museum_of_ethnography"
};
const clamp=THREE.MathUtils.clamp;

export function museum(view, select, move, selected){
  const {camera,scene,renderer,group,render}=view;
  const page=$("assembly"), host=$("saved-model"), canvas=renderer.domElement;
  const roomMenu=$("museum-room"), cache=new Map(), keys=new Set();
  const ray=new THREE.Raycaster(), screen=new THREE.Vector2(), direction=new THREE.Vector3();
  let frame=0, last=0, pointer, yaw=0, pitch=0, headYaw=0, headPitch=0, revision=0;
  camera.rotation.order="YXZ";
  const architecture=new THREE.Group();scene.add(architecture);
  const wallMaterial=new THREE.MeshStandardMaterial({color:0x171014,emissive:0x3b080e,emissiveIntensity:.12,roughness:.95});
  // Inward-facing walls retain the room while keeping the open front clear.
  const floor=new THREE.Mesh(new THREE.BoxGeometry(1,.12,1),wallMaterial);architecture.add(floor);
  const walls=[0,1,2].map(()=>new THREE.Mesh(new THREE.PlaneGeometry(1,1),wallMaterial));
  walls[1].rotation.y=Math.PI/2;walls[2].rotation.y=-Math.PI/2;architecture.add(...walls);
  let overviewActive=true,designActive=false,displayBounds={minX:-20,maxX:20,minZ:-26,maxZ:14};
  // Fixed room-sized box: scan lines live on its six faces, never on the screen.
  const scanMaterial=new THREE.ShaderMaterial({side:THREE.BackSide,transparent:true,depthWrite:false,uniforms:{time:{value:0},pulse:{value:new THREE.Vector3(0,0,0)},hitTime:{value:-100},sweepMin:{value:-26},sweepDepth:{value:40}},vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,fragmentShader:`varying vec3 world;uniform float time;uniform vec3 pulse;uniform float hitTime;uniform float sweepMin;uniform float sweepDepth;void main(){vec3 q=world*.8;vec3 edge=abs(fract(q-.5)-.5)/max(fwidth(q),vec3(.001));float grid=1.-min(min(edge.x,edge.y),edge.z);grid=clamp(grid,0.,1.);float scan=exp(-pow((world.z-sweepMin-mod(time*2.,sweepDepth))*.8,2.));float ring=exp(-pow((distance(world,pulse)-(time-hitTime)*4.)*3.,2.))*exp(-max(0.,time-hitTime)*.7);vec3 color=mix(vec3(.24,.035,.07),vec3(1.,.13,.24),max(scan,ring));gl_FragColor=vec4(color,grid*(.22+.7*scan)+ring*.5);}`});
  const scanBox=new THREE.Mesh(new THREE.BoxGeometry(23.6,7.8,29.6),scanMaterial);scanBox.position.set(0,2.9,-.2);scene.add(scanBox);canvas.dataset.scanSpace='world-box';
  const scanRay=new THREE.Raycaster();
  canvas.addEventListener('pointerdown',event=>{const b=canvas.getBoundingClientRect();scanRay.setFromCamera(new THREE.Vector2((event.clientX-b.left)/b.width*2-1,1-(event.clientY-b.top)/b.height*2),camera);const hit=scanRay.intersectObject(scanBox)[0];if(hit){scanMaterial.uniforms.pulse.value.copy(hit.point);scanMaterial.uniforms.hitTime.value=scanMaterial.uniforms.time.value;}});
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let lastScan=0;function animateScan(now){requestAnimationFrame(animateScan);if(now-lastScan<50)return;lastScan=now;if(document.querySelector('dialog[open]')||page.hidden||!scanBox.visible)return;scanMaterial.uniforms.time.value=reduced?0:now/1000;canvas.dataset.scanBoxRotation=scanBox.rotation.toArray().slice(0,3).join(',');render();}requestAnimationFrame(animateScan);
  const grid=new THREE.GridHelper(36,36,0x621b28,0x25131b);grid.position.set(0,-1,-6);architecture.add(grid);
  addEventListener('museum-design-mode',e=>{designActive=!!e.detail;architecture.visible=!designActive;scanBox.visible=!designActive;});
  addEventListener('museum-design-overview',()=>{camera.position.set(28,27,30);camera.lookAt(0,1,-8);yaw=camera.rotation.y;pitch=camera.rotation.x;head(0,0);});
  function pose(){canvas.dataset.cameraX=camera.position.x.toFixed(3);canvas.dataset.cameraZ=camera.position.z.toFixed(3);$("museum-position").textContent=`Position: ${camera.position.x.toFixed(1)}, ${camera.position.z.toFixed(1)}`;}
  function step(x,z,amount){direction.set(x,0,z).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw+headYaw);camera.position.addScaledVector(direction,amount);camera.position.x=clamp(camera.position.x,displayBounds.minX,displayBounds.maxX);camera.position.z=clamp(camera.position.z,displayBounds.minZ,displayBounds.maxZ);pose();render();}
  for(const button of document.querySelectorAll('[data-museum-walk]'))button.onclick=()=>{const [x,z]={forward:[0,-1],back:[0,1],left:[-1,0],right:[1,0]}[button.dataset.museumWalk];step(x,z,.5);};
  function orient(){
    camera.rotation.set(clamp(pitch+headPitch,-1.45,1.45),yaw+headYaw,0);
    canvas.dataset.viewYaw=camera.rotation.y.toFixed(4);pose();
    render();
  }
  function head(y,p){
    headYaw=y;headPitch=p;
    orient();
  }
  function focus(target){
    overviewActive=false;scanBox.visible=!designActive;
    const bounds=target?new THREE.Box3().setFromObject(target):new THREE.Box3();
    const anchor=bounds.isEmpty()?new THREE.Vector3():bounds.getCenter(new THREE.Vector3()),size=bounds.isEmpty()?new THREE.Vector3(1.8,1.8,1.8):bounds.getSize(new THREE.Vector3());
    camera.fov=39;camera.updateProjectionMatrix();
    const distance=Math.max(3,Math.max(size.x/Math.max(.2,camera.aspect),size.y)*.7/Math.tan(THREE.MathUtils.degToRad(camera.fov/2))+size.z/2);
    camera.position.copy(anchor).add(new THREE.Vector3(.12,size.y*.12,distance));
    canvas.dataset.galleryOverview='false';
    camera.lookAt(anchor);
    yaw=camera.rotation.y;pitch=camera.rotation.x;
    head(0,0);
  }
  function overview(){
    const bounds=new THREE.Box3().setFromObject(group);
    if(bounds.isEmpty()){focus(null);return;}
    const centre=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
    const width=Math.max(40,size.x+12),depth=Math.max(40,size.z+12),height=Math.max(10,size.y+5);
    floor.scale.set(width,1,depth);floor.position.set(centre.x,-1.08,centre.z);
    walls[0].scale.set(width,height,1);walls[0].position.set(centre.x,height/2-1,centre.z-depth/2);
    walls[1].scale.set(depth,height,1);walls[1].position.set(centre.x-width/2,height/2-1,centre.z);
    walls[2].scale.set(depth,height,1);walls[2].position.set(centre.x+width/2,height/2-1,centre.z);
    scanMaterial.uniforms.sweepMin.value=centre.z-depth/2;scanMaterial.uniforms.sweepDepth.value=depth;
    grid.scale.set(width/36,1,depth/36);grid.position.set(centre.x,-1,centre.z);
    displayBounds={minX:centre.x-width/2,maxX:centre.x+width/2,minZ:centre.z-depth/2,maxZ:centre.z+depth/2};
    scanBox.scale.set(width/23.6,height/7.8,depth/29.6);scanBox.position.set(centre.x,height/2-1,centre.z);
    overviewActive=true;scanBox.visible=!designActive;
    camera.fov=39;camera.position.copy(centre).add(new THREE.Vector3(0,1.2,1));camera.lookAt(centre);
    const inverse=camera.quaternion.clone().invert(),tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),tanH=tanV*camera.aspect;
    let distance=8;
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const p=new THREE.Vector3(x,y,z).sub(centre).applyQuaternion(inverse);
      distance=Math.max(distance,p.z+Math.max(Math.abs(p.x)/tanH,Math.abs(p.y)/tanV)*1.3);
    }
    camera.position.copy(centre).addScaledVector(new THREE.Vector3(0,1.2,1).normalize(),distance);
    camera.far=Math.max(250,distance+size.length()*3);camera.updateProjectionMatrix();camera.lookAt(centre);
    canvas.dataset.galleryWidth=width.toFixed(2);canvas.dataset.galleryDepth=depth.toFixed(2);canvas.dataset.galleryOverview='true';
    yaw=camera.rotation.y;pitch=camera.rotation.x;
    head(0,0);
  }
  async function room(){
    const key=roomMenu.value, request=++revision;canvas.dataset.environment=key;canvas.dataset.environmentReady="false";
    const status=$("museum-room-status");
    architecture.visible=key==="white_study"&&!designActive;scanBox.visible=!designActive;
    $("museum-source").hidden=architecture.visible;
    if(architecture.visible){scene.environment=null;scene.background=new THREE.Color(0x09090c);canvas.dataset.environmentReady="true";status.textContent="Walkable study room · drag to look, wheel to walk, right-drag to strafe.";render();return;}
    $("museum-source").href=rooms[key];
    status.textContent="Loading museum lighting…";
    if(!cache.has(key))cache.set(key,new RGBELoader().loadAsync("/environments/"+key+".hdr")
      .then(texture=>{texture.mapping=THREE.EquirectangularReflectionMapping;return texture;})
      .catch(error=>{cache.delete(key);throw error;}));
    try{
      const texture=await cache.get(key);
      if(revision!==request)return;
      scene.environment=scene.background=texture;canvas.dataset.environmentReady="true";
      scene.environmentIntensity=.53;
      scene.backgroundIntensity=.83;
      status.textContent="";
      if(!page.hidden)render();
    }catch{
      if(request===revision)status.textContent="Museum lighting could not be loaded.";
    }
  }
  function walk(now){
    frame=0;
    const dt=last?Math.min(.05,(now-last)/1000):0;
    last=now;
    const x=Number(keys.has("KeyD"))-Number(keys.has("KeyA"));
    const z=Number(keys.has("KeyS"))-Number(keys.has("KeyW"));
    if(document.querySelector('dialog[open]')||page.hidden||(!x&&!z)){last=0;return;}
    direction.set(x,0,z).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw+headYaw);
    step(x,z,dt*2.2);
    render();
    frame=requestAnimationFrame(walk);
  }
  function hit(event){
    const rect=canvas.getBoundingClientRect();
    screen.set(2*(event.clientX-rect.x)/rect.width-1,1-2*(event.clientY-rect.y)/rect.height);
    ray.setFromCamera(screen,camera);
    let object=ray.intersectObjects(group.children,true)[0]?.object;
    while(object&&object.parent!==group)object=object.parent;
    return object;
  }
  canvas.onpointerdown=event=>{
    if(![0,1,2].includes(event.button))return;
    const object=hit(event);
    if(object)select(object.userData.exhibitId,false);
    const mode=event.button===1?(event.shiftKey?"Pan":"Look"):$("museum-interaction").value==="walk" ? (event.button===2||event.shiftKey?"Walk":"Look") : object ? (event.altKey||event.button===2?"Rotate":"Move") : event.shiftKey?"Move":"Look";
    pointer={mode,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove=event=>{
    if(!pointer)return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    if(pointer.mode==="Look"){
      yaw-=dx*.005;
      pitch=clamp(pitch-dy*.005,-1.45,1.45);
      orient();
    }else if(pointer.mode==="Pan"){
      const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);camera.position.addScaledVector(right,-dx*.01).addScaledVector(up,dy*.01);pose();render();
    }else if(pointer.mode==="Walk")step(dx,dy,Math.min(1,Math.hypot(dx,dy)*.012));else move(pointer.mode,dx/canvas.clientWidth,dy/canvas.clientHeight);
    pointer.x=event.clientX;pointer.y=event.clientY;
  };
  canvas.onlostpointercapture=()=>{pointer=null;};
  canvas.oncontextmenu=event=>event.preventDefault();
  canvas.addEventListener("wheel",event=>{
    if($("museum-interaction").value==="walk"){
      event.preventDefault();if(event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY))step(1,0,clamp((event.shiftKey?event.deltaY:event.deltaX)*.006,-1,1));else step(0,1,clamp(event.deltaY*.006,-1,1));return;
    }
    if(!selected())return;
    event.preventDefault();
    move("Scale",clamp(-event.deltaY/600,-.3,.3));
  },{passive:false});
  canvas.setAttribute("aria-label","Interactive museum. Drag to look. Wheel walks; right-drag or Shift plus wheel strafes. WASD also walks. Shift and arrows move the selected exhibit. Alt and arrows rotate it. Plus or minus scales it.");
  addEventListener("keydown",event=>{
    if(document.querySelector('dialog[open]')||page.hidden||event.target.matches("select,input,video,textarea"))return;
    if(["KeyW","KeyA","KeyS","KeyD"].includes(event.code)){
      keys.add(event.code);
      if(!frame)frame=requestAnimationFrame(walk);
      event.preventDefault();
    }
    const delta={ArrowLeft:[-.07,0],ArrowRight:[.07,0],ArrowUp:[0,-.07],ArrowDown:[0,.07]}[event.code];
    if(delta){
      if(event.shiftKey||event.altKey)move(event.shiftKey?"Move":"Rotate",...delta);
      else{
        yaw-=delta[0];pitch=clamp(pitch-delta[1],-1.45,1.45);
        orient();
      }
      event.preventDefault();
    }else if(event.key==="+"||event.key==="="||event.key==="-"){
      move("Scale",event.key==="-"?-.1:.1);
      event.preventDefault();
    }
  });
  addEventListener("keyup",event=>keys.delete(event.code));
  addEventListener("blur",()=>keys.clear());
  function close(){
    keys.clear();pointer=null;cancelAnimationFrame(frame);frame=last=0;
    if(document.fullscreenElement===page)document.exitFullscreen().catch(()=>{});
  }
  $("museum-fullscreen").onclick=()=>{
    if(document.fullscreenElement===page)document.exitFullscreen().catch(()=>{});
    else page.requestFullscreen?.().catch(()=>{});
  };
  document.addEventListener("fullscreenchange",()=>{
    $("museum-fullscreen").textContent=document.fullscreenElement===page?"Exit fullscreen":"Fullscreen";
  });
  roomMenu.value="white_study";
  roomMenu.onchange=room;
  focus(null);
  room();
  return {close,focus,overview,head};
}
