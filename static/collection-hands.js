import {pose} from './assembly-hands.js';
// Camera access starts only from the preview's explicit gesture button.
export function collectionHands(view,status){
 let stream,detector,frame=0,version=0,baseline,video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.className='collection-hand-video';
 function stop(){version++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;video.remove();baseline=null;status.textContent='Hand gestures off.';}
 function apply(current){
  if(!current||current.mode==='Move'){baseline=null;return;}
  if(baseline?.mode===current.mode){
   const dx=current.x-baseline.x,dy=(current.y||0)-(baseline.y||0);
   if(current.mode==='Scale'){
    const offset=view.camera.position.clone().sub(view.controls.target);offset.multiplyScalar(Math.exp(Math.max(-.15,Math.min(.15,-dx*3))));view.camera.position.copy(view.controls.target).add(offset);
   }else if(Math.abs(dx)<.18&&Math.abs(dy)<.18){view.group.rotation.y-=dx*5;view.group.rotation.x+=dy*5;}
   view.controls.update();view.render();
  }
  baseline=current;
 }
 async function start(host){
  stop();const token=version;status.textContent='Starting hand tracking…';
  try{
   const capture=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480},audio:false});
   if(token!==version){capture.getTracks().forEach(t=>t.stop());return;}stream=capture;video.srcObject=stream;host.append(video);await video.play();
   const ob=await import('/vendor/hands/vision_bundle.mjs');
   const files=await ob.FilesetResolver.forVisionTasks('/vendor/hands/wasm');
   detector??=await ob.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/vendor/hands/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2});
   if(token!==version)return;let last=0,time=-1;
   function tick(now){if(token!==version)return;frame=requestAnimationFrame(tick);if(now-last<70||video.readyState<2||video.currentTime===time)return;last=now;time=video.currentTime;
    try{const result=detector.detectForVideo(video,now),current=pose(result.landmarks,baseline?.mode);apply(current);status.textContent=current?.mode==='Scale'?'Two pinches · spread to zoom in, bring together to zoom out':current?.mode==='Rotate'?'Open palm · move to rotate':'Open palm to rotate · pinch with both hands to zoom';}catch(e){stop();status.textContent=e.message;}}
   frame=requestAnimationFrame(tick);
  }catch(e){stop();status.textContent='Hand tracking unavailable: '+e.message;}
 }
 return {start,stop};
}
