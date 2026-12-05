const $ = id => document.getElementById(id);
const sides = {buddhist:"Buddhist Sculpture Archive",western:"Western Deity Archive"};
const boards = {buddhist:[],western:[]};
let selected, snapshot, live, inputSide='buddhist';
const westernModels = new Map();
const pending=new Set();
const photo = row => "/photo?key="+encodeURIComponent(row.key);
const png = result => "data:image/png;base64,"+result.png;
const other = side => side==="buddhist" ? "western" : "buddhist";

async function api(url,body){
  const r=await fetch(url,body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {});
  const data=await r.json();
  if(!r.ok) throw Error(data.error);
  return data;
}
function element(tag,text,props={}){
  const node=document.createElement(tag);
  node.textContent=text;
  return Object.assign(node,props);
}
let workspaceEntered=false;
function show(page,publish=true){
  const anchor=null;
  const leavingWorkshop=!$("collage").hidden;
  if(page!=='garden'&&!$('garden').hidden)import('./garden.js').then(m=>m.hideGarden());
  if(page!=="assembly"&&!$("assembly").hidden)live?.hideAssembly();
  for(const section of document.querySelectorAll("main > section")) section.hidden=section.id!==page;
  for(const tab of document.querySelectorAll("[data-page]")) {
    if(tab.dataset.page===page) tab.setAttribute("aria-current","page");
    else tab.removeAttribute("aria-current");
  }
  if(page==="assembly"||page==="collage"){
    import("/live.js").then(async module=>{
      live=module;
      if(page==="assembly"){
        if(leavingWorkshop&&publish)await live.save();
        if(!$("assembly").hidden)return live.showGallery();
        return;
      }
      updatePreview();

    }).catch(error=>$(page==="assembly"?"saved-status":"live-status").textContent=error.message);
  }
  if(page==='database')import('./garden.js').then(m=>m.showGarden()).catch(e=>$('garden-status').textContent=e.message);
  if(page==='works')import('./work-library.js').then(m=>m.showWorks()).catch(e=>$('work-status').textContent=e.message);
  if(page==='garden')import('./garden.js').then(async m=>{await m.showGarden();$('garden-map-button').click();if(anchor)$(anchor).scrollIntoView({block:'start'});}).catch(e=>$('garden-status').textContent=e.message);
  history.replaceState(null,'','#'+page);
  window.dispatchEvent(new CustomEvent('sculpture-page-changed',{detail:page}));
  if(workspaceEntered&&page!=='assembly'&&page!=='garden')requestAnimationFrame(()=>window.scrollTo({top:page==='database'?$('workspace-start').offsetTop:0,behavior:'instant'}));
  if(anchor)requestAnimationFrame(()=>$(anchor).scrollIntoView({block:'start',behavior:'instant'}));
  workspaceEntered=true;
}
document.querySelectorAll("[data-page],[data-jump]").forEach(button=>{
  button.onclick=()=>show(button.dataset.page||button.dataset.jump,!button.hasAttribute("data-saved"));
});
window.addEventListener('sculpture-navigate',event=>{if(['garden','works','assembly','collage','database'].includes(event.detail))show(event.detail,false);});
window.addEventListener('sculpture-open-record',event=>{const row=event.detail;if(!row?.key)return;show('database',false);detail(row);panels[row.side].panel.querySelector('.detail').scrollIntoView({block:'start'});});
window.addEventListener('sculpture-garden-search',async event=>{show('database',false);const side=event.detail.side||'buddhist',form=panels[side].panel.querySelector('form');form.reset();form.elements.q.value=event.detail.keyword;form.elements.mode.value='keyword';form.elements.model.checked=false;form.elements.translation.checked=false;panels[side].start=0;await load(side);$('catalogues').scrollIntoView({block:'start'});});
window.addEventListener('sculpture-relief-image',async event=>{
 show('collage',false);const image=event.detail;const raw=image.png.includes(',')?image.png.split(',')[1]:image.png;
 setInputSide(image.side||((image.key||'').startsWith('western/')?'western':'buddhist'));
 addPiece({side:inputSide,title:image.title,key:image.key,source_url:image.source},{png:raw});
 $('preview-board').value=inputSide;updatePreview();$('boards').scrollIntoView({block:'start'});
});

const panels={};
for(const [side,title] of Object.entries(sides)){
  const panel=element("div","",{className:"panel"});
  panel.innerHTML='<header><h2></h2><small role="status"></small></header><form><input type="search" name="q" aria-label="Search collection"><button class="primary">Search</button><select name="mode" aria-label="Search mode"><option value="keyword">Keyword</option><option value="visual">CLIP visual search</option></select><label><input type="checkbox" name="model" value="1"> Official 3D</label></form><div class="grid"></div><div class="controls"><button data-prev>Previous</button><button data-next>Next</button></div><div class="detail"></div>';
  $("catalogues").append(panel);
  const translationFilter=element('label','');translationFilter.append(element('input','',{type:'checkbox',name:'translation',value:'1'}),' Needs translation');panel.querySelector('form').append(translationFilter);
  panel.querySelector("h2").textContent=title;
  panel.querySelector("input").placeholder=side==="buddhist"?"Try Guanyin or bronze":"Try Aphrodite or marble";
  const state=panels[side]={panel,start:0,version:0};
  const form=panel.querySelector("form");
  form.onsubmit=e=>{e.preventDefault();state.start=0;load(side);};
  panel.querySelector("[data-prev]").onclick=()=>{state.start=Math.max(0,state.start-12);load(side);};
  panel.querySelector("[data-next]").onclick=()=>{state.start+=12;load(side);};
  load(side);
}
async function load(side){
  const {panel,start}=panels[side], version=++panels[side].version;
  const status=panel.querySelector("header small");
  status.textContent="Searching…";
  try {
    const params=new URLSearchParams(new FormData(panel.querySelector("form")));
    params.set("side",side); params.set("start",start);
    const result=await api("/api/search?"+params);
    if(version!==panels[side].version)return;
    status.textContent=result.total+" objects";
    cards(side,result.rows);
    panel.querySelector("[data-prev]").disabled=!start;
    panel.querySelector("[data-next]").disabled=start+12>=result.total;
  }catch(error){if(version===panels[side].version) status.textContent=error.message;}
}
function cards(side,rows){
  const grid=panels[side].panel.querySelector(".grid");
  grid.replaceChildren();
  for(const row of rows){
    const button=element("button","",{className:"card"});
    button.append(element("img","",{src:photo(row),alt:"",loading:"lazy"}),
      element("strong",row.display_title||row.title),
      element("small",[row.date,row.viewer_url?"Official 3D":"",row.similarity===undefined?"":"CLIP "+row.similarity.toFixed(2)].filter(Boolean).join(" · ")));
    button.onclick=()=>detail(row);
    grid.append(button);
  }
}
function detail(row){
  const box=panels[row.side].panel.querySelector(".detail");
  const status=element("p","Click the figure to isolate a fragment.",{className:"notice"});
  status.setAttribute("role","status");
  const figure=element("figure","");
  const image=element("img","",{src:photo(row),alt:row.title});
  figure.append(image);
  const preview=element("img","",{className:"thumb",hidden:true,alt:"Transparent fragment"});
  const source=element("a","Museum record",{href:row.source_url,target:"_blank",rel:"noopener"});
  const meta=element("p",[row.museum,row.accession,row.medium].filter(Boolean).join(" · "),{className:"hint"});
  const tools=element("div","",{className:"controls"});
  let result=null, request=0;
  const add=element("button","Add to board",{disabled:true,className:"primary"});
  const pair=element("button","Find visual counterparts");
  const centre=element("button","Segment centre");
  const save=element("a","Download PNG",{hidden:true,download:"fragment.png",className:"button"});
  const sam3=element('button','SAM 3 text cutout');const prompt=element('input','',{value:'statue',placeholder:'SAM3 foreground prompt'});prompt.setAttribute('aria-label','SAM3 foreground prompt');prompt.style.maxWidth='160px';tools.append(centre,prompt,sam3,add,pair,save);sam3.onclick=async()=>{sam3.disabled=true;status.textContent='Segmenting with local SAM 3…';try{await image.decode();const c=element('canvas','',{width:Math.round(image.naturalWidth*Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight))),height:Math.round(image.naturalHeight*Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)))});c.getContext('2d').drawImage(image,0,0,c.width,c.height);result=await api('/api/studio/ai-mask',{png:c.toDataURL('image/png'),prompt:prompt.value});preview.src=save.href=png(result);preview.hidden=save.hidden=false;add.disabled=false;status.textContent='SAM 3 · '+result.instances+' matched regions · '+result.coverage+'% foreground';}catch(e){status.textContent=e.message;}finally{sam3.disabled=false;}};
  box.replaceChildren(element("h2",row.display_title||row.title),meta,source);
  if(row.translation_status){box.append(element('p',row.translation_status+'. The label above is a browsing category, not a full translation.',{className:'translation-note'}),element('p','Original title: '+row.title,{className:'original-title'}));}
  if(row.viewer_url) box.append(" · ",element("a","Official 3D",{href:row.viewer_url,target:"_blank",rel:"noopener"}));
  const description=element("details","");
  description.append(element("summary",row.translation_status?'Original catalogue description · English translation needed':'Catalogue description'),element("p",row.description));
  if(row.original_description){const original=element('details','');original.append(element('summary','Original-language catalogue record'),element('p',row.original_title),element('p',row.original_description));description.append(original);}
  if(row.translation_status||row.original_title){
    const translation=element('details',''),form=element('form','',{className:'stack-form'}),title=element('input','',{placeholder:'Reviewed English title',value:row.original_title?row.display_title:''}),body=element('textarea','',{placeholder:'Reviewed English description',rows:5,value:row.original_title?row.description:''}),button=element('button','Save reviewed English translation',{type:'submit'}),notice=element('p','',{className:'notice'});
    title.setAttribute('aria-label','Reviewed English title');body.setAttribute('aria-label','Reviewed English description');translation.append(element('summary','Add or edit English translation'));form.append(title,body,button,notice);translation.append(form);description.append(translation);
    form.onsubmit=async event=>{event.preventDefault();button.disabled=true;try{await api('/api/studio/translation',{key:row.key,title:title.value,description:body.value});notice.textContent='Translation saved. Search again to see the reviewed English record.';}catch(e){notice.textContent=e.message;}finally{button.disabled=false;}};
  }
  box.append(description,figure,status,preview,tools);
  async function cut(x,y){
    const version=++request;
    result=null;add.disabled=true;save.hidden=preview.hidden=true;
    status.textContent="Segmenting with SAM…";
    try{
      const response=await api("/api/mask",{key:row.key,x,y});
      if(version!==request||!status.isConnected)return;
      result=response; preview.src=save.href=png(result);
      save.hidden=preview.hidden=false; add.disabled=false;
      status.textContent="Mask covers "+result.coverage+"% of the photograph.";
    }catch(error){if(version===request) status.textContent=error.message;}
  }
  image.onclick=e=>{const b=image.getBoundingClientRect();cut((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);};
  centre.onclick=()=>cut(.5,.5);
  add.onclick=()=>{if(result){addPiece(row,result);show("collage");}};
  pair.onclick=async()=>{
    pair.disabled=true;
    status.textContent="Comparing visual features…";
    const target=other(row.side);
    const version=++panels[target].version;
    try{
      const matches=await api("/api/match",{key:row.key,png:result?.png});
      if(version!==panels[target].version||!status.isConnected)return;
      panels[target].panel.querySelector("header small").textContent="Closest visual counterparts";
      panels[target].panel.querySelector("[data-prev]").disabled=panels[target].panel.querySelector("[data-next]").disabled=true;
      cards(target,matches);
      status.textContent="Matches are shown in the opposite collection.";
    }catch(error){status.textContent=error.message;}
    finally{pair.disabled=false;}
  };
}

function remember(){snapshot=structuredClone(boards);$("undo").disabled=false;}
function addPiece(row,result){
  setInputSide(row.side);
  remember();
  const list=boards[row.side];
  const item={id:crypto.randomUUID(),side:row.side,url:png(result),title:row.title,key:row.key,source:row.source_url,
    x:50+list.length%4*4,y:45+list.length%4*5,size:38,angle:0,flip:1,thickness:.3};
  list.push(item);
  selected=item;
  renderBoards();
  pairPiece(item);
}
async function pairPiece(item){
  if(pending.has(item.id))return;
  pending.add(item.id);
  const target=other(item.side);
  $("pair-status").textContent="Finding a "+sides[target]+" silhouette for "+item.title+"…";
  try{
    const match=await api("/api/counterpart",{png:item.url.split(",")[1],target_side:target});
    const original=boards[item.side].find(piece=>piece.id===item.id);
    if(!original)return;
    boards[target].push({...original,id:crypto.randomUUID(),pairId:original.id,side:target,
      title:match.title,key:match.key,source:match.source,fit:match.fit,url:png(match),mesh:match.mesh});
    const order=new Map(boards[item.side].map((piece,index)=>[piece.id,index]));
    boards[target].sort((a,b)=>(order.get(a.pairId)??Infinity)-(order.get(b.pairId)??Infinity));
    $("pair-status").textContent="Paired with "+match.title+" · "+match.fit+"% silhouette fit.";
    renderBoards();
  }catch(error){
    if(boards[item.side].some(piece=>piece.id===item.id))$("pair-status").textContent=error.message;
  }finally{
    pending.delete(item.id);
  }
}
$("upload").onclick=()=>$("upload-file").click();
$("upload-file").onchange=async event=>{
  const file=event.target.files[0];
  event.target.value="";
  if(!file)return;
  try{
    if(file.type!=="image/png" || file.size>4000000) throw Error("Choose a transparent PNG under 4 MB.");
    const bitmap=await createImageBitmap(file);
    const canvas=element("canvas","",{width:bitmap.width,height:bitmap.height});
    try{
      if(maxDimension(canvas)>2046) throw Error("Choose a PNG up to 2048 px per side.");
      const ctx=canvas.getContext("2d");
      ctx.drawImage(bitmap,0,0);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let xmin=canvas.width,ymin=canvas.height,xmax=-1,ymax=-1,transparent=false;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
        if(pixels[(y*canvas.width+x)*4+3]>=128){
          xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
        }else transparent=true;
      }
      if(!transparent||xmax<0)throw Error("Use a cutout PNG with a transparent background.");
      const width=xmax-xmin+1,height=ymax-ymin+1;
      const crop=element("canvas","",{width:width+2,height:height+2});
      crop.getContext("2d").drawImage(canvas,xmin,ymin,width,height,1,1,width,height);
      addPiece({side:inputSide,title:file.name},{png:crop.toDataURL("image/png").split(",")[1]});
    }finally{bitmap.close();}
  }catch(error){$("pair-status").textContent=error.message;}
};
function maxDimension(canvas){return Math.max(canvas.width,canvas.height);}
function updatePreview(){
  if(!live||$("collage").hidden)return;
  const side=$('preview-board').value;live.update(boards[side].map(piece=>({...piece,modelUrl:westernModels.get(piece.key)?.url})));
}
$("save-assembly").onclick=async()=>{
  try{await live.save();show("assembly",false);}
  catch(error){$("live-status").textContent=error.message;}
};
const boardViews={};
for(const [side,title] of Object.entries(sides)){
  const panel=element("div","",{className:"panel"});
  panel.innerHTML='<header><h2></h2><small></small></header><div class="controls"><label>Scale <input type="range" min="12" max="90" value="38"></label><label>Rotate <input type="range" min="-180" max="180" value="0"></label><label>Thickness <input data-thickness type="number" min=".02" max="2" step=".02" value=".3" aria-label="Part thickness"></label><label class="part-picker">Selected part<select data-part-picker aria-label="Selected part"><option value="">Select a part</option></select></label><output data-selected>Select a part</output><button data-mirror>Mirror</button><button data-remove>Remove</button></div><div class="board"></div><div class="controls"><button data-export>Export PNG</button></div>';
  $("boards").append(panel);
  panel.querySelector("h2").textContent=title;
  boardViews[side]=panel;
  if(side==="buddhist"){
    const library=element("div","",{className:"match-library",id:"match-library"});
    library.setAttribute("aria-label","Matched Western fragments");
    panel.append(library);
  }
  const [size,angle]=panel.querySelectorAll("input");
  for(const [input,key] of [[size,"size"],[angle,"angle"]]){
    input.onpointerdown=remember;
    input.onkeydown=e=>{if(e.key.startsWith("Arrow"))remember();};
    input.oninput=()=>{if(selected?.side===side){selected[key]=+input.value;syncPair();renderPieces();}};
  }
  panel.querySelector('[data-part-picker]').onchange=e=>{selected=boards[side].find(p=>p.id===e.target.value);$('preview-board').value=side;controls();renderPieces();};
  const thickness=panel.querySelector('[data-thickness]');thickness.onfocus=remember;thickness.oninput=()=>{if(selected?.side!==side)return;const value=Number(thickness.value);if(Number.isFinite(value)&&value>=.02&&value<=2){selected.thickness=value;$('preview-board').value=side;renderPieces();}};thickness.onchange=()=>{if(selected?.side!==side)return;const value=Number(thickness.value);if(!Number.isFinite(value)||value<.02||value>2){thickness.value=selected.thickness??.3;return;}selected.thickness=value;$('preview-board').value=side;controls();renderPieces();};
  panel.querySelector("[data-mirror]").onclick=()=>{remember();selected.flip*=-1;syncPair();renderPieces();};
  panel.querySelector("[data-remove]").onclick=()=>{
    remember();
    boards[other(side)]=boards[other(side)].filter(piece=>piece.pairId!==selected.id);
    boards[side].splice(boards[side].indexOf(selected),1);selected=null;renderBoards();
  };
  panel.querySelector("[data-export]").onclick=()=>exportBoard(side);
}
function setInputSide(side){
 if(!Object.hasOwn(sides,side))return;inputSide=side;
 const chooser=$('workshop-input-side');if(chooser)chooser.value=side;
 for(const key of Object.keys(sides)){const panel=boardViews[key];panel.style.order=key===side?'0':'1';panel.dataset.boardRole=key===side?'input':'output';panel.querySelector('h2').textContent=(key===side?'Input · ':'Output · ')+sides[key];}
 const library=$('match-library');if(library){boardViews[side].append(library);library.setAttribute('aria-label','Matched '+sides[other(side)]+' fragments');}
 $('preview-board').value=side;renderBoards();
}
const sideLabel=element('label','Input collection '),sidePicker=element('select','',{id:'workshop-input-side'});
for(const [side,title] of Object.entries(sides))sidePicker.append(element('option',title,{value:side}));sideLabel.append(sidePicker);$('collage').querySelector('.toolbar').prepend(sideLabel);sidePicker.onchange=()=>setInputSide(sidePicker.value);setInputSide(inputSide);
function syncPair(){
  if(!selected||selected.pairId)return;
  const pair=boards[other(selected.side)].find(piece=>piece.pairId===selected.id);
  if(pair)for(const key of ["x","y","size","angle","flip"])pair[key]=selected[key];
}
function renderPieces(){
  for(const [side,panel] of Object.entries(boardViews)){
    const board=panel.querySelector(".board");
    for(const node of board.querySelectorAll(".piece")){
      const piece=boards[side][+node.dataset.index];
      Object.assign(node.style,{left:piece.x+"%",top:piece.y+"%",width:piece.size+"%"});
      node.style.setProperty("--angle",piece.angle+"deg");node.style.setProperty("--flip",piece.flip);
      node.setAttribute("aria-pressed",String(piece===selected));
    }
  }
  updatePreview();
}
function controls(){
  for(const [side,panel] of Object.entries(boardViews)){
    const active=selected?.side===side&&!selected.pairId;
    const picker=panel.querySelector('[data-part-picker]');picker.replaceChildren(element('option','Select a part',{value:''}),...boards[side].map(p=>element('option',p.title,{value:p.id})));picker.value=selected?.side===side?selected.id:'';picker.disabled=!boards[side].length;
    const thickness=panel.querySelector('[data-thickness]');thickness.disabled=selected?.side!==side;thickness.value=selected?.side===side?(selected.thickness??.3):.3;panel.querySelector('[data-selected]').textContent=selected?.side===side?selected.title:'Select a part';
    const [size,angle]=panel.querySelectorAll("input");
    for(const control of [size,angle,...panel.querySelectorAll("[data-mirror],[data-remove]")])control.disabled=!active;
    if(active){size.value=selected.size;angle.value=selected.angle;}
  }
}
function renderBoards(){
  for(const [side,panel] of Object.entries(boardViews)){
    const board=panel.querySelector(".board");
    board.replaceChildren();
    panel.querySelector("header small").textContent=boards[side].length+" fragments";
    panel.querySelector("[data-export]").disabled=!boards[side].length;
    if(!boards[side].length)board.append(element("div","Add a cutout from the database",{className:"placeholder"}));
    boards[side].forEach((piece,index)=>{
      const node=element("button","",{className:"piece",title:piece.title});
      node.dataset.index=index;
      node.append(element("img","",{src:piece.url,alt:piece.title}));
      node.onclick=()=>{selected=piece;$('preview-board').value=side;controls();renderPieces();};
      node.onpointerdown=e=>{
        if(piece.pairId)return;
        selected=piece;$('preview-board').value=side;remember();controls();renderPieces();
        const bounds=board.getBoundingClientRect(), start={x:e.clientX,y:e.clientY,px:piece.x,py:piece.y};
        node.setPointerCapture(e.pointerId);
        node.onpointermove=move=>{
          piece.x=Math.max(0,Math.min(100,start.px+100*(move.clientX-start.x)/bounds.width));
          piece.y=Math.max(0,Math.min(100,start.py+100*(move.clientY-start.y)/bounds.height));
          syncPair();renderPieces();
        };
        node.onlostpointercapture=()=>{node.onpointermove=null;};
      };
      node.onkeydown=e=>{
        const delta={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]}[e.key];
        if(!delta||piece.pairId)return;
        e.preventDefault();selected=piece;remember();
        piece.x=Math.max(0,Math.min(100,piece.x+delta[0]));
        piece.y=Math.max(0,Math.min(100,piece.y+delta[1]));
        syncPair();controls();renderPieces();
      };
      board.append(node);
    });
  }
  const library=$("match-library");
  library.replaceChildren();
  for(const piece of boards[other(inputSide)].filter(piece=>piece.pairId)){
    const item=element("a","",{href:piece.source,target:"_blank",rel:"noopener"});
    item.append(element("img","",{src:piece.url,alt:""}),element("span",piece.title+" · "+piece.fit+"%"));
    library.append(item);
  }
  controls();renderPieces();
}
async function boardImage(side){
  const canvas=element("canvas","",{width:1000,height:1250}),ctx=canvas.getContext("2d");
  for(const piece of boards[side]){
    const img=element("img","",{src:piece.url});
    await img.decode();
    const w=10*piece.size,h=w*img.naturalHeight/img.naturalWidth;
    ctx.save();ctx.translate(10*piece.x,12.5*piece.y);ctx.rotate(piece.angle*Math.PI/180);ctx.scale(piece.flip,1);
    ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
  }
  return canvas.toDataURL('image/png');
}
async function exportBoard(side){
  element("a","",{href:await boardImage(side),download:side+"-collage.png"}).click();
}
$("clear").onclick=()=>{remember();for(const side in sides)boards[side]=[];selected=null;renderBoards();};
$("undo").onclick=()=>{if(!snapshot)return;Object.assign(boards,snapshot);snapshot=null;selected=null;$("undo").disabled=true;renderBoards();for(const side of Object.keys(sides))for(const item of boards[side].filter(p=>!p.pairId)){if(!boards[other(side)].some(piece=>piece.pairId===item.id))pairPiece(item);}};
$("undo").disabled=true;
renderBoards();


 
import "./views.js";
const saveWork=element('button','Save to my sculptures',{id:'save-workshop-work'});
const workName=element('input','',{id:'workshop-work-title',placeholder:'Composition title',maxLength:120});workName.setAttribute('aria-label','Workshop composition title');
$('collage').querySelector('.toolbar').append(workName,saveWork);
saveWork.onclick=async()=>{
 if(!boards.buddhist.length&&!boards.western.length){$('pair-status').textContent='Add at least one fragment before saving a sculpture.';return;}
 const title=workName.value.trim();if(!title){$('pair-status').textContent='Enter an English composition title before saving.';workName.focus();return;}
 saveWork.disabled=true;
 try{
  if(pending.size)throw Error('Wait for fragment matching to finish before saving.');
  const {saveCapturedWork}=await import('./work-library.js');
  const side=$('preview-board').value;
  const buffer=await live?.exportDraft();
  await saveCapturedWork({title,png:await boardImage(side),buffer:buffer||null,method:buffer?'mixed':'photo-relief',
   notes:'Authored in the collage workshop. Add your concept and review each fragment source and geometry method.',
   provenance:boards[side].map(p=>({title:p.title,key:p.key||'',source:p.source||'',thickness:p.thickness??.3,method:p.modelUrl||westernModels.has(p.key)?'reconstructed-volume':'photo-relief'}))});
  $('pair-status').textContent='Saved to My sculptures with a 2D preview'+(buffer?' and a 3D GLB':'')+'. Open the collection to review its source record.';
 }catch(e){$('pair-status').textContent=e.message;}finally{saveWork.disabled=false;}
};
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
    const result=await api("/api/western-cutout?"+new URLSearchParams({key:row.key}))
      .catch(()=>api("/api/mask",{key:row.key,x:.5,y:.49}));
    addPiece({...row,side:"western",source_url:row.source},result);
  }catch(error){$("pair-status").textContent=error.message;}
  finally{button.disabled=false;}
};
const initialPage=location.hash.slice(1);show(['garden','works','assembly','collage','database'].includes(initialPage)?initialPage:initialPage==='reconstruction'?'collage':initialPage==='catalogues'?'database':'database',false);

history.scrollRestoration='manual';
if(!initialPage||['database','catalogues'].includes(initialPage))history.replaceState(null,'',location.pathname+location.search);
function landingPosition(){
 if(initialPage==='works')$('works').scrollIntoView({block:'start'});
 else if(!initialPage||['database','catalogues','garden'].includes(initialPage))window.scrollTo({top:0,behavior:'instant'});
}
addEventListener('load',()=>{landingPosition();requestAnimationFrame(()=>requestAnimationFrame(landingPosition));},{once:true});
addEventListener('pageshow',landingPosition);

$('preview-board').onchange=updatePreview;$('preview-thickness').onclick=()=>{if(!selected){$('pair-status').textContent='Select a part on a board first.';return;}$('preview-board').value=selected.side;updatePreview();live?.focusPart(selected.id);$('live-model').scrollIntoView({block:'center',behavior:'smooth'});};

$('download-workshop-glb').onclick=async()=>{try{const buffer=await live?.exportDraft();if(!buffer)throw Error('Add a part first.');const url=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));element('a','',{href:url,download:'workshop-composition.glb'}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){$('live-status').textContent=e.message;}};

window.addEventListener('sculpture-library-changed',()=>{if(!$('collage').hidden)import('./work-library.js').then(m=>m.refreshWorks()).catch(e=>$('work-status').textContent=e.message);});


$('ai-reconstruct-board').onclick=async()=>{
 const button=$('ai-reconstruct-board'),side=$('preview-board').value;
 if(!boards[side].length){$('live-status').textContent='Add PNG fragments to the selected board first.';return;}
 button.disabled=true;$('live-status').textContent='Reconstructing a textured full 3D estimate on the local GPU…';
 try{let source=await boardImage(side);if($('ai-presegment').checked){$('live-status').textContent='SAM 3 foreground segmentation…';const mask=await api('/api/studio/ai-mask',{png:source,prompt:$('ai-segment-prompt').value});source='data:image/png;base64,'+mask.png;}$('live-status').textContent='TripoSR textured 3D reconstruction…';const result=await api('/api/studio/ai-reconstruct',{png:source,title:($('composition-title')?.value||'AI collage')+' · textured 3D',provenance:boards[side].map(p=>({title:p.title,key:p.key||'',source:p.source_url||'',method:'Source photograph / PNG collage'}))});$('live-status').textContent='Saved textured AI model to Collection: '+result.work.title;const library=await import('./work-library.js');await library.refreshWorks();show('works',false);}catch(e){$('live-status').textContent=e.message;}finally{button.disabled=false;}
};
