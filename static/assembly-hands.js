const $=id=>document.getElementById(id);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const fingers=[[8,6],[12,10],[16,14],[20,18]];

export function pose(hands, previousMode){
  const readings=hands.map(hand=>{
    const palm=Math.max(.025,distance(hand[0],hand[9]));
    const pinch=distance(hand[4],hand[8])/palm;
    const open=fingers.filter(([tip,joint])=>distance(hand[tip],hand[0])>distance(hand[joint],hand[0])*1.16).length;
    return {centre:hand[9],point:midpoint(hand[4],hand[8]),pinch,open};
  });
  const pinches=readings.filter(h=>h.pinch<((previousMode==="Scale"||previousMode==="Move") ? .48 : .34));
  if(pinches.length===2)return {mode:"Scale",x:distance(pinches[0].point,pinches[1].point)};
  if(pinches.length===1)return {mode:"Move",...pinches[0].point};
  const palm=readings.find(h=>h.open>=3&&h.pinch>.62);
  if(palm)return {mode:"Rotate",...palm.centre};
  return null;
}

export function headAngles(matrix){
  if(!matrix||matrix.length!==16)return null;
  return [Math.atan2(matrix[2],matrix[10]),Math.atan2(-matrix[6],Math.hypot(matrix[2],matrix[10]))];
}

export function handControls(move,look,{faceOnly=false}={}){
  const video=$("hand-video"), canvas=$("hand-landmarks"), panel=$("hand-feed");
  const cameraButton=$("hand-camera"), stopButton=$("hand-stop"), file=$("hand-file");
  const ctx=canvas.getContext("2d");
  const status=$("hand-status"), headToggle=$("head-look");
  let faceDetector, neutral, smoothed=[0,0];
  function recenter(){
    neutral=null;
    smoothed=[0,0];
    look(0,0);
  }
  headToggle.onchange=recenter;
  $("head-calibrate").onclick=recenter;
  let session=0, stream, url, detector, factory, timeline=0, raf=0, baseline, pending, previousTime=-1;
  const show=message=>{if(status.textContent!==message)status.textContent=message;};
  function stop(message="Face tracking is off."){
    session++;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.pause();
    video.srcObject=null;
    video.removeAttribute("src");
    video.load();
    if(url)URL.revokeObjectURL(url);
    url=null;
    baseline=pending=null;
    window.dispatchEvent(new CustomEvent('assembly-hand-pose',{detail:{active:false}}));
    recenter();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    cameraButton.disabled=file.disabled=false;
    stopButton.disabled=true;
    panel.hidden=true;
    show(message);
  }
  async function load(){
    if(!factory)factory=(async()=>{
      const ob=await import("/vendor/hands/vision_bundle.mjs");
      const files=await ob.FilesetResolver.forVisionTasks("/vendor/hands/wasm");
      const landmarker=faceOnly?null:await ob.HandLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:"/vendor/hands/hand_landmarker.task",delegate:"CPU"},
        runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.5,minTrackingConfidence:.55
      });
      let face;
      try{
        face=await ob.FaceLandmarker.createFromOptions(files,{
          baseOptions:{modelAssetPath:"/vendor/hands/face_landmarker.task",delegate:"CPU"},
          runningMode:"VIDEO",numFaces:1,outputFacialTransformationMatrixes:true
        });
      }catch(error){console.warn("Face Landmarker",error);}
      if(faceOnly&&!face)throw Error('Face tracking model could not be loaded.');
      return {ob,landmarker,face};
    })().catch(error=>{factory=null;throw error;});
    return factory;
  }
  function track(ob,mirror){
    const drawing=new ob.DrawingUtils(ctx);
    let last=0;
    function tick(now){
      raf=requestAnimationFrame(tick);
      if(now-last<64||video.readyState<2||video.currentTime===previousTime)return;
      last=now;
      previousTime=video.currentTime;
      let result;
      try{timeline=Math.max(timeline+1,now);result=faceOnly?{landmarks:[]}:detector.detectForVideo(video,timeline);}
      catch(error){stop("Hand tracking failed. "+error.message);return;}
      if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){
        canvas.width=video.videoWidth;canvas.height=video.videoHeight;
      }
      ctx.clearRect(0,0,canvas.width,canvas.height);
      for(const landmarks of result.landmarks){
        drawing.drawConnectors(landmarks,ob.HandLandmarker.HAND_CONNECTIONS,{color:"#f1b77f",lineWidth:2});
        drawing.drawLandmarks(landmarks,{color:"#e9fff4",radius:2});
      }
      let headMessage="";
      if(headToggle.checked&&faceDetector){
        const face=faceDetector.detectForVideo(video,timeline);
        const mesh=face.faceLandmarks[0];
        const angles=headAngles(face.facialTransformationMatrixes[0]?.data);
        canvas.dataset.face=mesh?"1":"0";
        if(mesh&&angles){
          neutral??=angles;
          drawing.drawConnectors(mesh,ob.FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,{color:"#a3e3d0",lineWidth:1});
          const gain=[mirror?-2.25:2.25,1.7];
          angles.forEach((value,index)=>{
            const delta=Math.atan2(Math.sin(value-neutral[index]),Math.cos(value-neutral[index]));
            const target=Math.abs(delta)>.035?Math.max(-1.1,Math.min(1.1,delta*gain[index])):0;
            smoothed[index]+=(target-smoothed[index])*.26;
          });
          look(...smoothed);
          headMessage=" · Head tracking active";
        }else headMessage=" · Face outside frame";
      }else if(headToggle.checked)headMessage=" · Head tracking unavailable";
      if(faceOnly){show(headMessage.trim()||"Face tracking active");return;}
      const current=pose(result.landmarks,baseline?.mode);
      canvas.dataset.hands=String(result.landmarks.length);
      canvas.dataset.gesture=current?.mode||"";
      window.dispatchEvent(new CustomEvent('assembly-hand-pose',{detail:{active:!!current,mode:current?.mode,x:mirror?1-(current?.x??.5):(current?.x??.5),y:current?.y??.5}}));
      if(!current){
        baseline=pending=null;
        show((result.landmarks.length?"Show an open palm or pinch":"Waiting for hands")+headMessage);
        return;
      }
      show(current.mode+" · "+result.landmarks.length+(result.landmarks.length===1?" hand":" hands")+headMessage);
      if(baseline?.mode!==current.mode){
        baseline=pending?.mode===current.mode?current:null;
        pending=current;
        return;
      }
      let dx=current.x-baseline.x, dy=(current.y??0)-(baseline.y??0);
      if(current.mode==="Scale")move(current.mode,Math.max(-.12,Math.min(.12,dx))*2);
      else if(Math.abs(dx)<.18&&Math.abs(dy)<.18)move(current.mode,mirror?-dx:dx,dy);
      baseline=current;
    }
    raf=requestAnimationFrame(tick);
  }
  async function start(clip){
    stop("Starting face tracking…");
    const version=session;
    stopButton.disabled=false;
    cameraButton.disabled=file.disabled=true;
    try{
      if(clip){
        url=URL.createObjectURL(clip);
        video.src=url;
      }else{
        if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera access is unavailable.");
        const capture=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:false});
        if(version!==session){capture.getTracks().forEach(track=>track.stop());return;}
        stream=capture;
        video.srcObject=stream;
      }
      panel.classList.toggle("mirrored",!clip);
      video.controls=Boolean(clip);
      panel.hidden=false;
      await video.play();
      const {ob,landmarker,face}=await load();
      if(version!==session)return;
      detector=landmarker;
      faceDetector=face;
      previousTime=-1;
      show("Look towards the camera, then turn your head.");
      track(ob,!clip);
    }catch(error){
      if(version!==session)return;
      stop(clip?"Could not track this video. "+error.message:
        "Camera unavailable or tracking could not start. Try a hand video, mouse or keyboard. "+error.message);
    }
  }
  cameraButton.onclick=()=>start();
  file.onchange=()=>{
    const clip=file.files[0];
    if(clip)start(clip);
    file.value="";
  };
  stopButton.onclick=()=>stop();
  video.onended=()=>{baseline=pending=null;show("Video ended. Choose another clip or replay.");};
  return {stop,reset:()=>{baseline=pending=null;},recenter};
}

