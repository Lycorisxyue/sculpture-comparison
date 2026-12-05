const ids=["front","right","top"];
const views={};
const $=id=>document.getElementById(id);
const status=$("view-status");
const build=$("view-build");
const sample=$("view-sample");
const result=$("view-result");
const inputs=ids.map(id=>$("view-"+id));
const read=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error);
  reader.readAsDataURL(blob);
});

function assign(id,data){
  views[id]=data;
  const preview=$("view-"+id).nextElementSibling;
  preview.hidden=!data;
  if(data) preview.src=data;
  else preview.removeAttribute("src");
  result.hidden=true;
  status.textContent="";
  build.disabled=ids.some(key=>!views[key]);
}

for(const id of ids){
  const input=$("view-"+id);
  input.onchange=async()=>{
    const file=input.files[0];
    assign(id,null);
    if(!file)return;
    try{
      const bitmap=await createImageBitmap(file);
      try{
        if(file.type!=="image/png" || bitmap.width!==bitmap.height) throw Error("Choose a square PNG with a transparent background.");
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=Math.min(bitmap.width,256);
        canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
        if(input.files[0]===file && !input.disabled) assign(id,canvas.toDataURL("image/png"));
      }finally{bitmap.close();}
    }catch(error){status.textContent=error.message;}
  };
}

sample.onclick=async()=>{
  sample.disabled=true;
  build.disabled=true;
  inputs.forEach(input=>input.disabled=true);
  try{
    const images=await Promise.all(ids.map(async id=>{
      const response=await fetch("/example-views/"+id+".png");
      if(!response.ok)throw Error("Could not load example views.");
      return read(await response.blob());
    }));
    ids.forEach((id,index)=>assign(id,images[index]));
    inputs.forEach(input=>input.value="");
  }catch(error){status.textContent=error.message;}
  finally{
    sample.disabled=false;
    inputs.forEach(input=>input.disabled=false);
    build.disabled=ids.some(id=>!views[id]);
  }
};

build.onclick=async()=>{
  build.disabled=sample.disabled=true;
  inputs.forEach(input=>input.disabled=true);
  result.hidden=true;
  status.textContent="Intersecting the three silhouettes…";
  try{
    const response=await fetch("/api/reconstruct",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({views})
    });
    const model=await response.json();
    if(!response.ok)throw Error(model.error);
    const live=await import("/live.js");
    result.hidden=false;
    live.previewReconstruction(model);
    await live.saveReconstruction();
    const coverage=model.coverage.map(value=>Math.round(value*100)+"%").join(" / ");
    status.textContent="Exhibit added. Silhouette coverage (front / right / top) "+coverage+".";
    $("view-save-status").textContent="";
  }catch(error){
    result.hidden=true;
    status.textContent=error.message;
  }finally{
    build.disabled=sample.disabled=false;
    inputs.forEach(input=>input.disabled=false);
  }
};

