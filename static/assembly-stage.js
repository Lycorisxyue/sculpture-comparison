import * as THREE from "three";

const capacity=4200;
const clamp=THREE.MathUtils.clamp;

export function assemblyStage(view,onTransform){
  const {scene,camera,renderer,controls,render}=view;
  let group;
  scene.background=new THREE.Color(0x131712);
  controls.enabled=false;
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute("aria-label","Interactive sculpture. Use arrow keys to rotate, Shift and arrows to move, and plus or minus to scale.");

  const positions=new Float32Array(capacity*3);
  const velocity=new Float32Array(capacity*3);
  const life=new Float32Array(capacity);
  const opacity=new Float32Array(capacity);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("opacity",new THREE.BufferAttribute(opacity,1).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{density:{value:renderer.getPixelRatio()}},
    vertexShader:`
      attribute float opacity;
      uniform float density;
      varying float strength;
      void main(){
        strength=opacity;
        vec4 p=modelViewMatrix*vec4(position,1.0);
        gl_Position=projectionMatrix*p;
        gl_PointSize=density*(1.0+2.4*opacity);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        float d=length(gl_PointCoord-vec2(0.5));
        float glow=(1.0-smoothstep(0.10,0.5,d))*strength;
        vec3 color=mix(vec3(0.24,0.68,0.59),vec3(1.0,0.65,0.30),strength);
        gl_FragColor=vec4(color,glow);
      }`
  });
  const cloud=new THREE.Points(geometry,material);
  cloud.frustumCulled=false;
  scene.add(cloud);

  const toggle=document.getElementById("assembly-particles");
  toggle.checked=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const intensity=document.getElementById("assembly-intensity");
  const selection=new Float32Array(2700*3);
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), point=new THREE.Vector3();
  const previous=new THREE.Matrix4(), current=new THREE.Matrix4();
  const start=new THREE.Vector3(), end=new THREE.Vector3();
  const right=new THREE.Vector3(), up=new THREE.Vector3();
  const inverse=new THREE.Matrix4();
  let samples=0, cursor=0, frame=0, clock=0, span=2, drag;
  function clear(){
    cancelAnimationFrame(frame);
    frame=clock=cursor=0;
    life.fill(0);
    opacity.fill(0);
    geometry.attributes.opacity.needsUpdate=true;
    canvas.dataset.particles="0";
  }
  toggle.onchange=()=>{clear();render();};
  function bind(target,burst=false){
    group=target;
    clear();
    if(!group){samples=0;return;}
    const bounds=new THREE.Box3().setFromObject(group);
    span=Math.max(.1,...bounds.getSize(new THREE.Vector3()).toArray());
    samples=0;
    const meshes=[];
    group.updateMatrixWorld(true);
    inverse.copy(group.matrixWorld).invert();
    group.traverse(mesh=>{if(mesh.isMesh && mesh.geometry.attributes.position)meshes.push(mesh);});
    const perMesh=Math.floor(2700/Math.max(1,meshes.length));
    for(const mesh of meshes){
      const attr=mesh.geometry.attributes.position, index=mesh.geometry.index;
      const faces=Math.floor((index?.count??attr.count)/3);
      if(!faces)continue;
      for(let i=0;i<perMesh;i++){
        const base=3*Math.floor(Math.random()*faces);
        const id=offset=>index?index.getX(base+offset):base+offset;
        a.fromBufferAttribute(attr,id(0)).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(attr,id(1)).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(attr,id(2)).applyMatrix4(mesh.matrixWorld);
        const u=Math.sqrt(Math.random()), v=Math.random();
        point.copy(a).multiplyScalar(1-u).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v);
        point.applyMatrix4(inverse).toArray(selection,3*samples++);
      }
    }
    previous.copy(group.matrixWorld);
    current.copy(previous);
    if(burst)emit(.28);
  }
  function animate(now){
    frame=0;
    const dt=clock?Math.min(.045,(now-clock)/1000):.016;
    clock=now;
    let visible=0;
    for(let i=0;i<capacity;i++){
      if(life[i]<=0)continue;
      life[i]-=dt;
      opacity[i]=clamp(life[i]*1.25,0,1);
      for(let axis=0;axis<3;axis++)positions[3*i+axis]+=velocity[3*i+axis]*dt;
      if(life[i]>0)visible++;
    }
    geometry.attributes.position.needsUpdate=true;
    geometry.attributes.opacity.needsUpdate=true;
    canvas.dataset.particles=String(visible);
    render();
    if(visible)frame=requestAnimationFrame(animate);
    else clock=0;
  }
  function emit(strength){
    if(!toggle.checked||!samples)return;
    const amount=Math.min(200,Math.ceil((12+strength*620)*Number(intensity.value)));
    for(let i=0;i<amount;i++){
      const slot=cursor++%capacity, offset=slot*3;
      point.fromArray(selection,3*Math.floor(Math.random()*samples));
      start.copy(point).applyMatrix4(previous).toArray(positions,offset);
      end.copy(point).applyMatrix4(current);
      start.sub(end).multiplyScalar(2.6).toArray(velocity,offset);
      for(let axis=0;axis<3;axis++)velocity[offset+axis]+=(Math.random()-.5)*span*(.45+strength*3);
      life[slot]=.55+Math.random()*.5;
    }
    if(!frame)frame=requestAnimationFrame(animate);
  }
  function move(mode,x,y=0){
    if(!samples||!Number.isFinite(x)||!Number.isFinite(y))return;
    group.updateMatrixWorld(true);
    previous.copy(group.matrixWorld);
    const strength=Math.abs(x)+Math.abs(y);
    if(strength<.002)return;
    if(mode==="Move"){
      right.set(1,0,0).applyQuaternion(camera.quaternion);
      up.set(0,1,0).applyQuaternion(camera.quaternion);
      const reach=Math.max(span,group.position.distanceTo(camera.position)*.45);
      group.position.addScaledVector(right,x*reach*2).addScaledVector(up,-y*reach*2);
    }else if(mode==="Scale"){
      group.scale.multiplyScalar(clamp(group.scale.x*Math.exp(x*1.8),.1,8)/group.scale.x);
    }else{
      group.rotation.y+=x*5;
      group.rotation.x+=y*5;
    }
    group.updateMatrixWorld(true);
    current.copy(group.matrixWorld);
    emit(strength);
    onTransform(group);
    render();
  }
  return {bind,move,clear};
}
