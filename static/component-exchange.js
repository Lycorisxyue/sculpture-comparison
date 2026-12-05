import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
const $=id=>document.getElementById(id),key='sculpture-component-exchanges-v1';
export function componentExchange(view,getExhibits,onChange){
 let history=[],undo=[],restored=false;try{history=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
 const exports=()=>getExhibits();
 function parts(id){const entry=exports().get(id),rows=[];if(!entry)return rows;
  function visit(node,path){let hasMesh=false;node.traverse(n=>{if(n.isMesh)hasMesh=true;});if(!hasMesh)return;
   if(node.userData.exchangeSlot||node.userData.partId||node.userData.fragmentId||/^Part_\d+/.test(node.name)||node.isMesh){node.userData.exchangeSlot??=path;rows.push({node,slot:node.userData.exchangeSlot,label:node.userData.componentLabel||[node.name,node.userData.title].filter(Boolean).join(' · ')||'Imported mesh',source:node.userData.source||''});return;}
   node.children.forEach((child,i)=>visit(child,path+'/'+i));
  }visit(entry.object,'root');return rows;
 }
 function options(select,items,previous){select.replaceChildren();for(const item of items){const option=document.createElement('option');option.value=item.value;option.textContent=item.label;select.append(option);}if(items.some(i=>i.value===previous))select.value=previous;}
 function fillParts(side){const select=$('exchange-part-'+side),rows=parts($('exchange-sculpture-'+side).value);options(select,rows.map(p=>({value:p.slot,label:p.label})),select.value);}
 function persist(){try{localStorage.setItem(key,JSON.stringify(history));}catch{$('exchange-status').textContent='Browser storage is full; export the exchange record.';}}
 function renderLog(){for(const [id,entry] of exports())entry.object.userData.componentExchanges=history.filter(r=>r.aExhibit===id||r.bExhibit===id);const host=$('exchange-log');host.replaceChildren();for(const item of history.slice(-12).reverse()){const p=document.createElement('p');p.textContent=item.mode.toUpperCase()+': '+item.aLabel+' ↔ '+item.bLabel+(item.topic?' · '+item.topic:'');host.append(p);}$('exchange-undo').disabled=!undo.length;view.renderer.domElement.dataset.exchangeCount=String(history.length);}
 function slotClone(source,target,slot,fit,operation){
  source.node.updateWorldMatrix(true,true);target.node.updateWorldMatrix(true,true);
  const destination=new THREE.Box3().setFromObject(target.node),sourceWorld=new THREE.Box3().setFromObject(source.node),copy=source.node.clone(true),wrapper=new THREE.Group();wrapper.add(copy);wrapper.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(copy),centre=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),targetSize=(fit?destination:sourceWorld).getSize(new THREE.Vector3());copy.position.sub(centre);wrapper.scale.setScalar(Math.max(.001,...targetSize.toArray())/Math.max(.001,...size.toArray()));wrapper.position.copy(destination.getCenter(new THREE.Vector3()));wrapper.updateMatrixWorld(true);
  wrapper.name=source.label;wrapper.userData={exchangeSlot:slot,componentLabel:source.label,source:source.source,exchangeOperation:operation.id,origin:source.node.userData.origin||{sculpture:operation.aExhibit,slot:source.slot,label:source.label,source:source.source}};return wrapper;
 }
 function run(operation,record=true){const a=parts(operation.aExhibit).find(p=>p.slot===operation.aSlot),b=parts(operation.bExhibit).find(p=>p.slot===operation.bSlot);if(!a||!b)throw Error('The source or recipient component is unavailable. Restore the sculpture or choose another component.');if(a.node===b.node)throw Error('Choose two different components.');
  const parentA=a.node.parent,parentB=b.node.parent,borrow=operation.mode==='borrow',newB=slotClone(a,b,borrow?b.slot+'/borrow/'+operation.id:b.slot,operation.fit,operation),newA=operation.mode==='swap'?slotClone(b,a,a.slot,operation.fit,{...operation,aExhibit:operation.bExhibit}):null;
  parentB.attach(newB);if(!borrow)parentB.remove(b.node);if(newA){parentA.attach(newA);parentA.remove(a.node);}
  undo.push({operation,parentA,parentB,a:a.node,b:b.node,newA,newB,borrow});if(record){history.push({...operation,aLabel:a.label,bLabel:b.label,aSource:a.source,bSource:b.source});persist();}
  for(const id of new Set([operation.aExhibit,operation.bExhibit])){const entry=exports().get(id);entry.object.userData.componentExchanges=history.filter(r=>r.aExhibit===id||r.bExhibit===id);}
  view.render();onChange();renderLog();return {a,b};
 }
 function refresh(){const items=[...exports()].map(([value,e])=>({value,label:e.model.title}));for(const side of ['a','b']){const field=$('exchange-sculpture-'+side);options(field,items,field.value);}
  if(!restored){restored=true;if(items.length>1)$('exchange-sculpture-b').value=items[1].value;for(const op of history){try{run(op,false);}catch(e){$('exchange-status').textContent='Some saved exchanges could not be restored: '+e.message;}}}
  fillParts('a');fillParts('b');if($('exchange-sculpture-a').value===$('exchange-sculpture-b').value&&$('exchange-part-b').options.length>1&&$('exchange-part-a').value===$('exchange-part-b').value)$('exchange-part-b').selectedIndex=1;renderLog();
 }
 for(const side of ['a','b'])$('exchange-sculpture-'+side).onchange=()=>fillParts(side);
 $('exchange-apply').onclick=()=>{try{const operation={id:crypto.randomUUID(),date:new Date().toISOString(),mode:$('exchange-mode').value,aExhibit:$('exchange-sculpture-a').value,aSlot:$('exchange-part-a').value,bExhibit:$('exchange-sculpture-b').value,bSlot:$('exchange-part-b').value,fit:$('exchange-fit').checked,topic:$('exchange-topic').value.trim(),reason:$('exchange-reason').value.trim()};run(operation);refresh();$('exchange-status').textContent='Components updated. Original files are unchanged. Undo, export the room, or save an edited sculpture copy.';}catch(e){$('exchange-status').textContent=e.message;}};
 $('exchange-undo').onclick=()=>{const last=undo.pop();if(!last)return;last.parentB.remove(last.newB);if(!last.borrow)last.parentB.add(last.b);if(last.newA){last.parentA.remove(last.newA);last.parentA.add(last.a);}history.pop();persist();refresh();view.render();onChange();$('exchange-status').textContent='Previous component operation restored.';};
 function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 $('exchange-export-log').onclick=()=>download(JSON.stringify({version:1,history},null,2),'component-exchanges.json','application/json');
 $('exchange-export-room').onclick=async()=>{try{download(await new GLTFExporter().parseAsync(view.group.clone(true),{binary:true}),'exchanged-sculpture-room.glb','model/gltf-binary');}catch(e){$('exchange-status').textContent=e.message;}};
 return {refresh,parts,apply(operation){run({id:crypto.randomUUID(),date:new Date().toISOString(),fit:true,topic:$('exchange-topic').value,reason:$('exchange-reason').value,...operation});refresh();},undo:()=>$('exchange-undo').click(),get history(){return history;}};
}
