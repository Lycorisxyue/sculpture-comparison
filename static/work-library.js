import * as THREE from 'three';
import {collectionHands} from './collection-hands.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {$,api,el,readFile,viewer,dispose,bytes64} from './studio-common.js';
let workView,current,selectionVersion=0,initialized=false;
const loader=new GLTFLoader();
let previewPrepared=false,previousFocus,handPreview;
function setupPreview(){if(previewPrepared)return;previewPrepared=true;const dialog=$('work-detail'),toolbar=el('div','',{className:'collection-preview-toolbar'}),close=el('button','← Collection'),reset=el('button','Reset view'),zoom=el('button','Zoom model'),fullscreen=el('button','Fullscreen ↗');close.id='collection-preview-close';reset.id='collection-preview-reset';zoom.id='collection-preview-zoom';fullscreen.id='collection-preview-fullscreen';const remove=el('button','Delete saved work');remove.id='collection-preview-delete';remove.onclick=()=>deleteSelected();const gestures=el('button','Start hand gestures'),handStatus=el('span','Open palm rotates · two pinches zoom',{className:'hint',id:'collection-hand-status'});gestures.id='collection-gestures';gestures.onclick=()=>{if(!workView)return;handPreview??=collectionHands(workView,handStatus);if(gestures.dataset.active==='true'){handPreview.stop();gestures.dataset.active='false';gestures.textContent='Start hand gestures';}else{handPreview.start($('work-viewer'));gestures.dataset.active='true';gestures.textContent='Stop hand gestures';}};toolbar.append(close,zoom,reset,fullscreen,remove,gestures,handStatus);dialog.prepend(toolbar);close.onclick=()=>dialog.close();reset.onclick=()=>{if(workView){workView.resetPreview?.();workView.group.rotation.set(0,0,0);workView.reset();}};zoom.onclick=()=>{if(workView){workView.camera.position.lerp(workView.controls.target,.22);workView.controls.update();workView.render();}};fullscreen.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else dialog.querySelector('.collection-preview-shell').requestFullscreen().catch(e=>$('work-status').textContent=e.message);};const layout=el('div','',{className:'collection-preview-layout'}),visual=el('div','',{className:'collection-preview-visual'}),info=el('div','',{className:'collection-preview-info'});visual.append($('work-viewer'),el('p','Drag to rotate · wheel or pinch to zoom · right-drag to pan',{className:'collection-gesture-hint'}));for(const child of [...dialog.children])if(child!==toolbar&&child!==visual)info.append(child);layout.append(visual,info);const shell=el('div','',{className:'collection-preview-shell',id:'collection-preview-shell'});shell.append(toolbar,layout);dialog.append(shell);document.body.append(dialog);dialog.addEventListener('close',()=>{handPreview?.stop();const g=$('collection-gestures');g.dataset.active='false';g.textContent='Start hand gestures';if(document.fullscreenElement===dialog.querySelector('.collection-preview-shell'))document.exitFullscreen().catch(()=>{});dialog.hidden=true;previousFocus?.focus();});dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});}

function sourceEditor(p={}){
 const row=el('div','',{className:'source-editor'});row.dataset.key=p.key||'';
 for(const [key,label]of[['title','Fragment title'],['source','Museum or source URL'],['method','Fragment geometry method']]){
  const field=el('input','',{value:p[key]||'',maxLength:key==='source'?1500:300});field.dataset.field=key;
  const wrapper=el('label',label);wrapper.append(field);row.append(wrapper);
 }
 const remove=el('button','Remove source');remove.onclick=()=>row.remove();row.append(remove);return row;
}
export async function refreshWorks(){
 const rows=await api('works');$('work-count').textContent=rows.length+' saved '+(rows.length===1?'work':'works');
 const list=$('work-list');list.replaceChildren();
 if(!rows.length)list.append(el('p','Your collection is ready for its first work. Save a workshop composition, import a GLB, or add a 2D study.',{className:'empty-note'}));
 for(const row of rows){
  const button=el('button','',{className:'work-card'});button.dataset.id=row.id;
  button.setAttribute('aria-pressed',String(current?.id===row.id));
  button.append(row.png?el('img','',{src:'/api/studio/file/'+row.id+'/preview.png',alt:row.title,loading:'lazy'}):el('div','3D',{className:'model-tile'}),
   el('strong',row.title),el('small',[row.png?'2D':'',row.glb?'3D':'',row.review==='author-reviewed'?'Reviewed':'Needs your review',row.study?'Rehearsal study':''].filter(Boolean).join(' · ')));
  button.setAttribute('aria-label','Preview '+row.title);button.onclick=()=>openWork(row).catch(error=>$('work-status').textContent=error.message);list.append(button);
 }
 return rows;
}
export async function openWork(row){
 setupPreview();previousFocus=document.activeElement;const version=++selectionVersion;current=row;$('collection-gestures').disabled=!row.glb;$('work-detail').hidden=false;if(!$('work-detail').open)$('work-detail').showModal();const shell=$('collection-preview-shell');shell.classList.add('immersive-work');if(!document.fullscreenElement)shell.requestFullscreen().catch(()=>{});$('work-detail-title').textContent=row.title;
 $('work-detail-notes').textContent=row.notes||'Add a concept and source notes when reviewing this work.';
 $('work-detail-method').textContent='Geometry: '+row.method.replaceAll('-',' ')+' · '+new Date(row.created*1000).toLocaleDateString('en-GB');
 $('work-reviewed').checked=row.review==='author-reviewed';
 $('review-title').value=row.title;$('review-notes').value=row.notes;$('review-method').value=row.method;$('review-sources').replaceChildren(...row.provenance.map(sourceEditor));
 for(const b of $('work-list').children)b.setAttribute('aria-pressed',String(b.dataset.id===row.id));
 const links=$('work-links');links.replaceChildren();
 for(const [test,file,label] of [[row.glb,'sculpture.glb','Download GLB'],[row.png,'preview.png','Download 2D image'],[true,'record.json','Download source record']]){
  if(test)links.append(el('a',label,{className:'button',href:'/api/studio/file/'+row.id+'/'+file,download:row.title+'-'+file}));
 }
 if(row.glb){const open=el('button','Open in 3D exhibition');open.onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();$('work-detail').close();const live=await import('./live.js');live.preferExhibit(row.id);window.dispatchEvent(new CustomEvent('sculpture-navigate',{detail:'assembly'}));};links.append(open);}
 let related=$('work-ai-matches');if(!related){related=el('section','',{id:'work-ai-matches'});$('work-links').after(related);}related.replaceChildren();
 if(row.png){const analyse=el('button','DINOv3 · find related forms');links.append(analyse);analyse.onclick=async()=>{analyse.disabled=true;related.textContent='Comparing local image features…';try{const result=await api('ai-related',{id:row.id});related.replaceChildren(el('p','Appearance similarity from local DINOv3 features; not identity or historical evidence.',{className:'hint'}));for(const match of result.matches){const button=el('button',match.title+' · '+match.similarity+'%');button.onclick=async()=>{const works=await api('works');const found=works.find(w=>w.id===match.id);if(found)await openWork(found);};related.append(button);}}catch(e){related.textContent=e.message;}finally{analyse.disabled=false;}};}
 $('work-sources').replaceChildren(el('h3','Fragment sources'));
 if(!row.provenance.length)$('work-sources').append(el('p','No fragment source records supplied yet.',{className:'hint'}));
 for(const p of row.provenance){const item=el('p',p.title+' · '+(p.method||'method not recorded'));if(/^https?:\/\//.test(p.source))item.append(' ',el('a','Museum record ↗',{href:p.source,target:'_blank',rel:'noopener'}));$('work-sources').append(item);}
 if(row.glb){
  if(!workView){workView=viewer($('work-viewer'));previewControls(workView);}
  for(const child of [...workView.group.children]){workView.group.remove(child);dispose(child);}
  workView.selection=null;workView.history=[];workView.render();$('work-detail-title').textContent=row.title+' · Loading 3D…';let result;try{result=await loader.loadAsync('/api/studio/file/'+row.id+'/sculpture.glb');}catch(error){if(version===selectionVersion)$('work-detail-title').textContent=row.title+' · Unable to load: '+error.message;throw error;}
  $('work-detail-title').textContent=row.title;
  if(version!==selectionVersion){dispose(result.scene);return;}
  workView.group.add(result.scene);workView.reset();$('work-viewer').dataset.loadedWork=row.id;let triangles=0;result.scene.traverse(n=>{if(n.isMesh)triangles+=(n.geometry.index?n.geometry.index.count:n.geometry.attributes.position.count)/3;});$('work-detail-method').textContent+=' · '+Math.round(triangles).toLocaleString()+' triangles';
 }else{
  // Retain the renderer when switching between 2D and 3D records.
  if(workView){for(const child of [...workView.group.children]){workView.group.remove(child);dispose(child);}workView.render();workView.renderer.domElement.hidden=true;}
  $('work-viewer').querySelector('img')?.remove();$('work-viewer').append(el('img','',{src:'/api/studio/file/'+row.id+'/preview.png',alt:row.title}));
 }
 if(row.glb){$('work-viewer').querySelector('img')?.remove();workView.renderer.domElement.hidden=false;}
}
export async function saveCapturedWork({title,notes='',png=null,buffer=null,provenance=[],method='mixed',study=false}){
 const result=await api('works',{title,notes,png,glb:buffer?bytes64(buffer):null,provenance,method,study});
 window.dispatchEvent(new Event('sculpture-library-changed'));return result;
}
async function importBrowser(){
 const button=$('import-browser-works');button.disabled=true;$('work-status').textContent='Reading saved assemblies…';
 try{
  const records=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('sculpture-comparison',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('assemblies',{keyPath:'id'});
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('assemblies','readonly'),get=tx.objectStore('assemblies').getAll();get.onsuccess=()=>{resolve(get.result);db.close();};get.onerror=()=>{reject(get.error);db.close();};};
  });
  const done=JSON.parse(localStorage.getItem('sculpture-imported-assemblies')||'[]');let count=0;
  for(const row of records){if(done.includes(row.id))continue;await saveCapturedWork({title:row.title,buffer:row.buffer,notes:'Imported from the previous browser assembly library. Please add your concept, sources and precise reconstruction method.',method:'mixed'});done.push(row.id);localStorage.setItem('sculpture-imported-assemblies',JSON.stringify(done));count++;}
  $('work-status').textContent=count?count+' assemblies imported. Please review their titles and source records.':'No new assemblies in this browser. Use your original localhost address and browser profile, or import exported GLBs.';
  await refreshWorks();
 }finally{button.disabled=false;}
}
export async function showWorks(){
 if(!initialized){
  initialized=true;
  $('review-source-add').onclick=()=>$('review-sources').append(sourceEditor());
  $('work-form').onsubmit=async event=>{
   event.preventDefault();const button=event.submitter;button.disabled=true;$('work-status').textContent='Saving sculpture…';
   try{
    const png=$('work-png').files[0],glb=$('work-glb').files[0];
    if(png?.size>8_000_000||glb?.size>32_000_000)throw Error('Use a PNG under 8 MB and a GLB under 32 MB.');
    const [image,model]=await Promise.all([readFile(png),readFile(glb)]);
    await api('works',{title:$('work-title').value,notes:$('work-notes').value,png:image,glb:model,method:$('work-method').value});
    $('work-form').reset();$('work-status').textContent='Saved locally. Review the sources and geometry label before submission.';
    window.dispatchEvent(new Event('sculpture-library-changed'));await refreshWorks();
   }catch(error){$('work-status').textContent=error.message;}finally{button.disabled=false;}
  };
  $('import-browser-works').onclick=()=>importBrowser().catch(e=>$('work-status').textContent=e.message);
  $('refresh-works').onclick=()=>refreshWorks().catch(e=>$('work-status').textContent=e.message);
  $('save-work-review').onclick=async()=>{
   if(!current)return;
   try{const provenance=[...$('review-sources').children].map(row=>Object.fromEntries([['key',row.dataset.key],...[...row.querySelectorAll('input')].map(input=>[input.dataset.field,input.value])]));current=await api('work-info',{id:current.id,title:$('review-title').value,notes:$('review-notes').value,method:$('review-method').value,provenance,reviewed:$('work-reviewed').checked});await refreshWorks();await openWork(current);$('work-status').textContent='Review and source notes saved.';}catch(e){$('work-status').textContent=e.message;}
  };
 }
 return refreshWorks();
}

let deleting=false;
async function deleteSelected(){
 if(!current||deleting)return;
 const id=current.id;deleting=true;
 try{
  await api('work-delete',{id});++selectionVersion;current=null;
  if(document.fullscreenElement)await document.exitFullscreen();
  if($('work-detail').open)$('work-detail').close();
  if(workView){for(const child of [...workView.group.children]){workView.group.remove(child);dispose(child);}workView.render();}
  window.dispatchEvent(new CustomEvent('sculpture-work-deleted',{detail:id}));
  window.dispatchEvent(new Event('sculpture-library-changed'));
  await refreshWorks();$('work-status').textContent='Deleted from Collection and the 3D exhibition.';
 }catch(e){$('work-status').textContent=e.message;}finally{deleting=false;}
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Delete'||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
 if(!$('work-detail').open&&!$('works').hidden&&current){e.preventDefault();deleteSelected();}
});

function previewControls(view){
 const canvas=view.renderer.domElement,ray=new THREE.Raycaster(),mouse=new THREE.Vector2(),plane=new THREE.Plane(),point=new THREE.Vector3();let drag=null;view.history=[];view.selection=null;
 view.controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.ROTATE,RIGHT:THREE.MOUSE.PAN};
 const save=n=>{view.history.push({n,p:n.position.clone(),q:n.quaternion.clone(),s:n.scale.clone(),v:n.visible});};
 const undo=el('button','Undo preview edit');undo.onclick=()=>{const h=view.history.pop();if(h){h.n.position.copy(h.p);h.n.quaternion.copy(h.q);h.n.scale.copy(h.s);h.n.visible=h.v;view.render();}};$('collection-preview-reset').after(undo);view.resetPreview=()=>{while(view.history.length)undo.click();view.selection=null;};
 canvas.addEventListener('pointerdown',e=>{if(e.button===1&&e.shiftKey){view.controls.mouseButtons.MIDDLE=THREE.MOUSE.PAN;return;}view.controls.mouseButtons.MIDDLE=THREE.MOUSE.ROTATE;if(e.button!==0)return;const b=canvas.getBoundingClientRect();mouse.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(mouse,view.camera);const hit=ray.intersectObject(view.group,true).find(h=>h.object.isMesh&&h.object.visible);if(!hit){view.selection=null;return;}let n=hit.object;while(n.parent&&n.parent!==view.group&&n.parent.parent!==view.group&&!n.userData.assembly_id)n=n.parent;view.selection=n;canvas.dataset.selection=n.name||n.uuid;save(n);plane.setFromNormalAndCoplanarPoint(view.camera.getWorldDirection(new THREE.Vector3()),hit.point);ray.ray.intersectPlane(plane,point);drag={n,start:point.clone(),p:n.position.clone(),x:e.clientX,y:e.clientY,rotate:e.altKey,q:n.rotation.clone()};canvas.setPointerCapture(e.pointerId);e.stopImmediatePropagation();},true);
 canvas.addEventListener('pointermove',e=>{if(!drag)return;e.stopImmediatePropagation();if(drag.rotate){drag.n.rotation.y=drag.q.y+(e.clientX-drag.x)*.01;drag.n.rotation.x=drag.q.x+(e.clientY-drag.y)*.01;}else{const b=canvas.getBoundingClientRect();mouse.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(mouse,view.camera);if(ray.ray.intersectPlane(plane,point)){const delta=point.clone().sub(drag.start);const parent=drag.n.parent;if(parent){const origin=parent.worldToLocal(new THREE.Vector3());delta.copy(parent.worldToLocal(delta).sub(origin));}drag.n.position.copy(drag.p).add(delta);}}view.render();},true);
 canvas.addEventListener('pointerup',e=>{if(drag){drag=null;e.stopImmediatePropagation();}},true);canvas.addEventListener('pointercancel',()=>drag=null,true);
 canvas.addEventListener('wheel',e=>{if(!view.selection)return;e.preventDefault();e.stopImmediatePropagation();save(view.selection);view.selection.scale.multiplyScalar(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.002));view.render();},{capture:true,passive:false});
 document.addEventListener('keydown',e=>{if(!$('work-detail').open||e.target.closest('input,textarea,select,[contenteditable="true"]'))return;if(e.key==='Delete'&&view.selection){e.preventDefault();e.stopImmediatePropagation();save(view.selection);view.selection.visible=false;view.selection=null;canvas.dataset.selection='';canvas.dataset.previewDeleted=String(Number(canvas.dataset.previewDeleted||0)+1);view.render();}else if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();undo.click();}},true);
 const hint=$('work-detail').querySelector('.collection-gesture-hint');if(hint)hint.textContent='Left-drag moves selection · Alt-drag rotates · wheel scales selection · Delete hides · middle-drag orbits · Shift+middle pans · preview edits are temporary';
}
