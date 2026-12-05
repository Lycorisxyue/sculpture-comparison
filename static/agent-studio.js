import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {$,api,el,viewer,glb,download} from './studio-common.js';
import {saveCapturedWork} from './work-library.js';
let room,fragments=[],status,session,events=[],states=[],undo=[],initialized=false,busy=false,dirty=false;
const meshes=new Map(),loader=new GLTFLoader();
const layoutKey='sculpture-agent-room-v1',draftKey='sculpture-agent-research-v1';
const researchFields=['agent-topic','profile-a','profile-b'];
function sceneState(){return structuredClone(states);}
function persist(){try{localStorage.setItem(layoutKey,JSON.stringify({states,events,session}));}catch{$('agent-status').textContent='Browser storage is full. Export the process record.';}}
function label(id){return fragments.find(f=>f.id===id)?.title||id;}
async function template(fragment){
 if(meshes.has(fragment.id))return meshes.get(fragment.id);
 const promise=loader.loadAsync(fragment.url).then(({scene})=>{
  let source=fragment.node?scene.getObjectByName(fragment.node):scene;
  if(!source)throw Error('The source mesh is missing: '+fragment.title);
  const group=new THREE.Group();source=source.clone(true);source.position.set(0,0,0);source.rotation.set(0,0,0);source.scale.set(1,1,1);group.add(source);
  const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());
  const amount=1.6/Math.max(.01,size.x,size.y,size.z);
  const contents=new THREE.Group();group.remove(source);contents.add(source);contents.scale.setScalar(amount);
  const centre=box.getCenter(new THREE.Vector3());contents.position.set(-centre.x*amount,-box.min.y*amount,-centre.z*amount);group.add(contents);
  group.name=fragment.title;group.userData={fragmentId:fragment.id,source:fragment.source,method:fragment.method};return group;
 }).catch(error=>{meshes.delete(fragment.id);throw error;});
 meshes.set(fragment.id,promise);return promise;
}
async function prepare(next){
 const objects=await Promise.all(next.map(async state=>{
  const fragment=fragments.find(f=>f.id===state.fragment);if(!fragment)throw Error('A saved fragment is no longer available: '+state.fragment);
  const object=(await template(fragment)).clone(true);object.position.set(state.x,state.y??0,state.z);object.rotation.y=(state.rotation??0)*Math.PI/180;object.scale.setScalar(state.scale);object.userData={...object.userData,instanceId:state.id,target:state.target};return object;
 }));return objects;
}
function install(objects,next){
 room.group.clear();room.group.add(...objects);states=structuredClone(next);room.render();renderPlaced();persist();
}
function renderPlaced(){
 const select=$('placed-fragment'),previous=select.value;select.replaceChildren();
 for(const state of states)select.append(el('option',state.target+' · '+label(state.fragment),{value:state.id}));
 if(states.some(s=>s.id===previous))select.value=previous;
 updatePlacedFields();$('agent-undo').disabled=!undo.length;
 $('agent-export').disabled=$('agent-save-work').disabled=!states.length||busy;
}
function updatePlacedFields(){const state=states.find(s=>s.id===$('placed-fragment').value);for(const [id,k]of[['placed-x','x'],['placed-y','y'],['placed-z','z'],['placed-rotation','rotation'],['placed-scale','scale']]){$(id).disabled=!state;$(id).value=state?(state[k]??0):'';}$('placed-update').disabled=$('placed-remove').disabled=!state||busy;}
function renderChanges(){
 $('agent-changes').replaceChildren();
 for(const event of events.slice(-30).reverse())$('agent-changes').append(el('p',new Date(event.at).toLocaleTimeString('en-GB')+' · '+event.description));
}
async function recordEvent(description,before){
 events.push({at:new Date().toISOString(),session:session?.id||null,description,before,after:sceneState()});persist();renderChanges();
 if(session)try{await api('session',{id:session.id,events:events.filter(e=>e.session===session.id)});}catch{$('agent-status').textContent='The room changed, but the server process log could not be saved. Export the process record.';}
}
function setBusy(value){busy=value;runEnabled();renderPlaced();for(const button of $('agent-dialogue').querySelectorAll('button'))button.disabled=value;}
function runEnabled(){const local=$('agent-mode').value==='local';$('agent-run').disabled=busy||(local&&!status?.available);$('qwen-model').disabled=!local||busy;}
export async function checkQwen(){
 status=await api('status');$('qwen-pill').textContent=status.available?'Local Qwen ready':'Local Qwen needs setup';$('qwen-pill').dataset.ready=String(status.available);
 $('qwen-status').textContent=$('agent-mode').value==='rehearsal'?'Scripted rehearsal tests the interaction flow. It does not interpret your topic or use an AI model.':status.message;
 const select=$('qwen-model'),previous=select.value;select.replaceChildren();
 for(const name of status.models)select.append(el('option',name,{value:name}));if(status.models.includes(previous))select.value=previous;
 runEnabled();return status;
}
async function refreshFragments(){
 const chosen=new Set([...$('agent-fragments').querySelectorAll('input:checked')].map(input=>input.value));
 fragments=await api('fragments');const host=$('agent-fragments');host.replaceChildren();
 for(const [index,f]of fragments.entries()){
  const item=el('label','',{className:'fragment-choice'}),input=el('input','',{type:'checkbox',value:f.id,checked:chosen.size?chosen.has(f.id):index<5});
  if(f.image)item.append(el('img','',{src:f.image,alt:'',loading:'lazy'}));
  item.append(input,el('span',f.title),el('small',f.method==='photo-relief'?'Photo relief / 2.5D':f.method.replaceAll('-',' ')));host.append(item);
 }
 $('fragment-count').textContent='('+fragments.length+')';dirty=false;
}
function proposalText(turn){return turn.action+' → sculpture '+turn.target+' · '+label(turn.fragment)+' · position ('+turn.x+', '+(turn.y??0)+', '+turn.z+') m · scale '+turn.scale;}
function renderDialogue(){
 const host=$('agent-dialogue');host.replaceChildren();if(!session)return;
 $('session-engine').textContent=session.mode==='local'?'Local Qwen · '+session.model:'Scripted rehearsal · no AI';
 for(const turn of session.turns){
  const card=el('article','',{className:'dialogue-card'});card.dataset.agent=turn.agent;
  card.append(el('h3','Agent '+turn.agent+' / '+turn.decision),el('p',turn.statement),el('p',proposalText(turn),{className:'proposal'}));
  for(const id of turn.evidence){const f=fragments.find(f=>f.id===id);if(!f)continue;if(/^https?:\/\//.test(f.source))card.append(el('a','Evidence: '+f.title+' ↗',{href:f.source,target:'_blank',rel:'noopener'}));else card.append(el('small','Evidence: '+f.title+' · your work notes'));}
  if(turn.decision!=='reject'){
   const button=el('button',turn.decision==='counter'?'Apply counterproposal':turn.decision==='accept'?'Apply agreed proposal':'Choose this proposal');
   button.onclick=()=>apply(turn,button);card.append(button);
  }else card.append(el('p','Rejected. No change is made to the room.',{className:'hint'}));
  host.append(card);
 }
}
async function apply(turn,button){
 if(busy)return;setBusy(true);const before=sceneState(),next=sceneState();
 try{
  const selected=[...next].reverse().find(s=>s.target===turn.target);
  if(turn.action==='borrow'||turn.action==='replace'){
   if(turn.action==='replace'){
    if(!selected)throw Error('Sculpture '+turn.target+' is empty. First choose a borrowing proposal.');
    next.splice(next.findIndex(s=>s.id===selected.id),1);
   }
   next.push({id:crypto.randomUUID(),fragment:turn.fragment,target:turn.target,x:turn.x,y:turn.y??0,z:turn.z,rotation:turn.rotation??0,scale:turn.scale});
  }else{
   if(!selected)throw Error('Sculpture '+turn.target+' is empty. Add a fragment before moving or scaling it.');
   if(selected.fragment!==turn.fragment)throw Error('The proposal names a different fragment from the latest one in this sculpture. Ask for a revised proposal.');
   if(turn.action==='move'){selected.x=turn.x;selected.y=turn.y??0;selected.z=turn.z;selected.rotation=turn.rotation??0;}else selected.scale=turn.scale;
  }
  if(next.length>40)throw Error('This study room holds up to 40 fragments. Export a study before starting a new room.');
  const objects=await prepare(next);undo.push(before);install(objects,next);
  await recordEvent('You applied Agent '+turn.agent+'\'s '+turn.action+' to sculpture '+turn.target+': '+label(turn.fragment)+'.',before);
  $('agent-status').textContent='Proposal applied. Orbit the room to inspect the result, or undo the change.';
 }catch(error){$('agent-status').textContent=error.message;}finally{setBusy(false);}
}
async function negotiate(){
 if(busy)return;setBusy(true);$('agent-status').textContent=$('agent-mode').value==='local'?'Local Qwen is considering both research lenses. This may take a few minutes…':'Running the clearly labelled interaction rehearsal…';
 try{
  const chosen=[...$('agent-fragments').querySelectorAll('input:checked')].map(input=>input.value);
  session=await api('negotiate',{topic:$('agent-topic').value,mode:$('agent-mode').value,model:$('qwen-model').value,
   profiles:{A:$('profile-a').value,B:$('profile-b').value},fragments:chosen,state:sceneState(),previous_dialogue:session?.turns||[]});
  renderDialogue();persist();$('agent-status').textContent='Review both positions. Choose a proposal to change the sculpture; nothing has been applied automatically.';
 }catch(error){$('agent-status').textContent=error.message;}finally{setBusy(false);}
}
async function adjust(){
 if(busy)return;const before=sceneState(),next=sceneState(),state=next.find(s=>s.id===$('placed-fragment').value);if(!state)return;
 for(const [id,key,min,max]of[['placed-x','x',-5,5],['placed-y','y',0,5],['placed-z','z',-4,3],['placed-rotation','rotation',-180,180],['placed-scale','scale',.3,4]]){const value=Number($(id).value);if(!Number.isFinite(value)||value<min||value>max){$('agent-status').textContent='Keep X between −5 and 5, Y between 0 and 5, Z between −4 and 3, rotation within ±180°, and scale between 0.3 and 4.';return;}state[key]=value;}
 setBusy(true);try{const objects=await prepare(next);undo.push(before);install(objects,next);await recordEvent('You adjusted '+label(state.fragment)+' to scale '+state.scale+' at ('+state.x+', '+state.z+').',before);}catch(e){$('agent-status').textContent=e.message;}finally{setBusy(false);}
}
async function saveComposition(){
 if(!states.length)return;const title=$('agent-work-title').value.trim();if(!title){$('agent-status').textContent='Give the composition an English title.';return;}
 setBusy(true);try{
  room.render();const png=room.renderer.domElement.toDataURL('image/png');
  const provenance=states.map(s=>{const f=fragments.find(f=>f.id===s.fragment);return {title:f.title,key:f.id,source:f.source,method:f.method};});
  await saveCapturedWork({title,png,buffer:await glb(room.group),provenance,method:'agent-composition',study:session?.mode==='rehearsal',notes:(session?'Topic: '+session.topic+'\nMode: '+session.mode+'\n':'')+'Composition of existing source meshes. Review the concept and cultural references before submission.'});
  $('agent-status').textContent='Composition saved. Open My sculptures to review its images, GLB and source records.';
 }catch(e){$('agent-status').textContent=e.message;}finally{setBusy(false);}
}
export async function updateProgress(){
 const p=await api('progress');const host=$('project-progress');host.replaceChildren();const grid=el('div','',{className:'progress-grid'});
 for(const [title,detail]of[
  ['Build your authored dataset',(p.authored_works??p.works)+' authored works saved; '+(p.rehearsal_works??0)+' rehearsal studies. Make and curate your own series; archive and rehearsal studies do not replace your authored collection.'],
  ['Review catalogue English',p.translation_pending+' catalogue titles still need English translation. Browsing labels are English; original titles and descriptions remain available for accurate translation.'],
  ['Develop both research lenses','Choose a topic, add object-specific readings and explain the different positions. The initial profiles are editable starting points.'],
  ['Connect and evaluate Qwen','Configure a local Qwen model, run real negotiations and evaluate the explanations. A scripted rehearsal is not a completed AI experiment.'],
  ['Test object-to-space changes','Borrow, replace, move and scale existing fragments. Decide how spatial changes relate to circulation, encounter and the discussion topic.'],
  ['Prepare the review presentation','Select 2D and 3D works, verify provenance and geometry labels, and capture an annotated sequence of dialogue, transformation and your interpretation.']]){const card=el('article');card.append(el('strong',title),el('p',detail));grid.append(card);}host.append(grid);
}
export async function showAgents(){
 if(!initialized){
  initialized=true;room=viewer($('agent-room'),true);
  $('agent-reset-camera').onclick=room.reset;$('agent-run').onclick=negotiate;
  $('check-qwen').onclick=()=>checkQwen().catch(e=>$('agent-status').textContent=e.message);
  $('agent-mode').onchange=()=>checkQwen().catch(e=>$('agent-status').textContent=e.message);
  $('placed-fragment').onchange=updatePlacedFields;$('placed-update').onclick=adjust;
  $('placed-remove').onclick=async()=>{if(busy)return;const id=$('placed-fragment').value;if(!id)return;setBusy(true);try{const before=sceneState(),next=states.filter(s=>s.id!==id),objects=await prepare(next);undo.push(before);install(objects,next);await recordEvent('You removed a fragment from the room. Undo restores it.',before);}catch(e){$('agent-status').textContent=e.message;}finally{setBusy(false);}};
  $('agent-save-work').onclick=saveComposition;
  $('agent-export').onclick=async()=>{try{download(await glb(room.scene),'negotiation-white-room.glb','model/gltf-binary');}catch(e){$('agent-status').textContent=e.message;}};
  $('agent-export-log').onclick=()=>download(JSON.stringify({session,events,scene:sceneState(),sources:fragments.filter(f=>states.some(s=>s.fragment===f.id))},null,2),'negotiation-process.json','application/json');
  $('agent-undo').onclick=async()=>{if(busy||!undo.length)return;setBusy(true);try{const before=sceneState(),next=undo.at(-1),objects=await prepare(next);undo.pop();install(objects,next);await recordEvent('You undid the previous room change.',before);}catch(e){$('agent-status').textContent=e.message;}finally{setBusy(false);}};
  try{const draft=JSON.parse(localStorage.getItem(draftKey)||'{}');for(const id of researchFields)if(typeof draft[id]==='string')$(id).value=draft[id];}catch{}
  for(const id of researchFields)$(id).addEventListener('change',()=>{try{localStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(researchFields.map(k=>[k,$(k).value]))));}catch{}});
  await refreshFragments();
  try{const saved=JSON.parse(localStorage.getItem(layoutKey)||'null');if(saved&&Array.isArray(saved.states)&&saved.states.length<=40){events=Array.isArray(saved.events)?saved.events:[];session=saved.session||null;const objects=await prepare(saved.states);install(objects,saved.states);renderChanges();renderDialogue();}}catch{$('agent-status').textContent='The previous room could not be restored. Your exported GLBs and work library remain available.';}
  window.addEventListener('sculpture-library-changed',()=>{dirty=true;});
 }else if(dirty)await refreshFragments();
 await checkQwen();await updateProgress();renderPlaced();room.render();
}
