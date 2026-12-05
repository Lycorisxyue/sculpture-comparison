import {scenePopup} from './scene-popup.js';
import {$,el} from './studio-common.js';
import {enterImage,closeImage} from './garden-immersive.js';
import {surf} from './garden-surf.js';
import {refineMask} from './garden-mask.js';
let stopSurf;
let data,art,initialized=false,encounterVersion=0;
let found={};try{found=JSON.parse(localStorage.getItem('sculpture-garden-field-notes')||'{}');}catch{}
function persist(){try{localStorage.setItem('sculpture-garden-field-notes',JSON.stringify(found));}catch{}}
function progress(){const total=data.scenes.reduce((sum,s)=>sum+s.hotspots.length,0);$('garden-collected').textContent=Object.keys(found).length+' / '+total;}
function map(){
 stopSurf?.();$('home-garden').append($('garden-world-map'));$('garden-scene').hidden=true;$('garden-world-map').hidden=false;$('garden').dataset.mode='map';
 stopSurf=surf($('garden-world-map'),data.scenes,openScene,scene=>scene.hotspots.some(h=>found[h.id]));progress();
}
function openScene(scene){
 for(const section of document.querySelectorAll('main > section'))section.hidden=section.id!=='garden';
 history.replaceState(null,'','#garden');window.dispatchEvent(new CustomEvent('sculpture-page-changed',{detail:'garden'}));
 stopSurf?.();stopSurf=null;art=scene;$('garden').dataset.mode='scene';$('garden-world-map').hidden=true;$('garden-scene').hidden=false;
 $('garden-scene-number').textContent='Image '+(data.scenes.indexOf(scene)+1)+' / '+data.scenes.length+' · '+scene.chapter;
 $('garden-scene-title').textContent=scene.title;$('garden-scene-credit').replaceChildren(document.createTextNode(scene.museum+' · '+scene.accession+' · '+scene.date+' · '+scene.license+' · '),el('a','Museum source ↗',{href:scene.source_url,target:'_blank',rel:'noopener'}));
 const image=$('garden-image');image.src=scene.image;image.alt=scene.title;$('garden-artwork').style.setProperty('--ratio',scene.width/scene.height);
 const points=$('garden-hotspots');points.replaceChildren();const list=$('garden-figure-list');list.replaceChildren();
 for(const [i,h]of scene.hotspots.entries()){
  const button=el('button',String(i+1),{className:'garden-point'});button.dataset.hotspot=h.id;button.dataset.found=String(Boolean(found[h.id]));button.style.left=h.x*100+'%';button.style.top=h.y*100+'%';button.setAttribute('aria-label','Discover figure '+(i+1));button.onclick=e=>{e.stopPropagation();encounter(h,scene,false);};points.append(button);
  const alternative=el('button',found[h.id]?h.label:'Discover figure '+(i+1));alternative.onclick=()=>encounter(h,scene,false);list.append(alternative);
 }
 $('garden-encounter').replaceChildren(el('h3','Follow a point of light'),el('p','Discover a figure, then follow its keywords to related 2D and 3D materials.'));
 $('garden-enter').onclick=image.onclick=()=>enterImage(scene,encounter).catch(e=>$('garden-status').textContent=e.message);
 image.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();image.click();}};
 renderStory(scene);
 requestAnimationFrame(()=>window.scrollTo({top:$("workspace-start").offsetTop,behavior:"instant"}));
 $('garden-next').onclick=()=>openScene(data.scenes[(data.scenes.indexOf(scene)+1)%data.scenes.length]);
}
function openRecord(row){closeImage();window.dispatchEvent(new CustomEvent('sculpture-open-record',{detail:row}));}
async function regionRelief(h,scene){
 const image=new Image();image.src=scene.image;await image.decode();
 const w=Math.min(image.naturalWidth,Math.max(80,image.naturalWidth*.28)),height=Math.min(image.naturalHeight,Math.max(80,image.naturalHeight*.38));
 const left=Math.max(0,Math.min(image.naturalWidth-w,h.x*image.naturalWidth-w/2)),top=Math.max(0,Math.min(image.naturalHeight-height,h.y*image.naturalHeight-height/2));
 const canvas=document.createElement('canvas');canvas.width=Math.round(w);canvas.height=Math.round(height);canvas.getContext('2d').drawImage(image,left,top,w,height,0,0,canvas.width,canvas.height);
 await closeImage();window.dispatchEvent(new CustomEvent('sculpture-relief-image',{detail:{png:canvas.toDataURL('image/png'),title:'Image region — '+h.label,source:scene.source_url,side:scene.side||'buddhist',key:scene.catalogue_key||((scene.side||'buddhist')+'/garden-'+scene.id),note:'Rectangular image-region crop, not a segmented or scanned figure. Identification: '+h.identification}}));
}
async function encounter(h,scene,immersive){
 const version=++encounterVersion;found[h.id]={id:h.id,scene:scene.id,label:h.label,role:h.role,identification:h.identification,source:scene.source_url};persist();progress();
 document.querySelector('[data-hotspot="'+h.id+'"]')?.setAttribute('data-found','true');
 const host=$(immersive?'garden-immersive-card':'garden-encounter');host.replaceChildren(el('span','Encounter '+h.id,{className:'garden-kicker'}),el('h3',h.label));
 if(immersive)scenePopup(host,h.label);
 const info=data.roles[h.role];host.append(el('p','Keywords: '+info.label),el('p',h.identification+'. '+h.note,{className:'identification'}),el('a','Check the museum record ↗',{href:scene.source_url,target:'_blank',rel:'noopener'}));
 const tools=el('div','',{className:'controls'}),search=el('button','Open related materials'),relief=el('button','Add image region to workshop');
 search.onclick=async()=>{await closeImage();window.dispatchEvent(new CustomEvent('sculpture-garden-search',{detail:{role:h.role,side:scene.side||'buddhist',keyword:info.aliases[0]}}));};
 relief.onclick=()=>regionRelief(h,scene).catch(e=>$('garden-status').textContent=e.message);tools.append(search,relief);host.append(tools);
 const results=el('div','Loading linked materials…');host.append(results);
 try{
  const response=await fetch('/api/garden/materials?'+new URLSearchParams({role:h.role,scene:scene.id,hotspot:h.id})),result=await response.json();if(!response.ok)throw Error(result.error);if(version!==encounterVersion)return;
  results.replaceChildren(el('p',result.total+' related records · '+result.official_3d+' museum-linked 3D viewers',{className:'hint'}));
  for(const row of result.rows.slice(0,6)){
   const card=el('div','',{className:'garden-material'}),text=el('div');card.append(el('img','',{src:'/photo?key='+encodeURIComponent(row.key),alt:'',loading:'lazy'}),text);
   text.append(el('strong',row.display_title||row.title),el('small',row.museum));
   const open=el('button','2D record & tools');open.onclick=()=>openRecord(row);text.append(open);
   if(row.viewer_url)text.append(el('a','Official 3D viewer ↗',{href:row.viewer_url,target:'_blank',rel:'noopener'}));
   if(!row.image_available)text.append(el('small','Image download unavailable; museum record retained.'));
   results.append(card);
  }
  if(!result.rows.length)results.append(el('p','The source image remains available. Use the workshop to create an explicitly interpreted 2.5D study.'));
 }catch(e){results.textContent=e.message;}
}
function inventory(){
 const host=$('garden-notes-list');host.replaceChildren();const records=Object.values(found);
 if(!records.length)host.append(el('p','No encounters yet. Enter an image and follow a glowing marker.'));
 for(const r of records){const card=el('article'),button=el('button','Revisit this image');card.append(el('strong',r.label),el('p',r.identification),el('a','Museum record ↗',{href:r.source,target:'_blank',rel:'noopener'}),button);button.onclick=()=>{$('garden-notes').close();openScene(data.scenes.find(s=>s.id===r.scene));};host.append(card);}
 $('garden-notes').showModal();
}
export async function showGarden(){
 if(!initialized){
  setupEditorial();
  const response=await fetch('/api/garden');data=await response.json();if(!response.ok)throw Error(data.error);initialized=true;
  const valid=new Set(data.scenes.flatMap(s=>s.hotspots.map(h=>h.id)));found=Object.fromEntries(Object.entries(found).filter(([k])=>valid.has(k)));
  $('garden-map-button').textContent='Surf · '+data.scenes.length+' works';
  $('garden').querySelector('.garden-heading p').textContent='Wander through '+data.scenes.length+' museum images. Find a figure, collect a question, and carry a fragment into your own sculpture.';
  $('garden-back').onclick=$('garden-map-button').onclick=()=>{map();window.scrollTo({top:0,behavior:'instant'});};$('garden-inventory-button').onclick=inventory;
  $('garden-notes-close').onclick=()=>$('garden-notes').close();$('garden-about-button').onclick=()=>$('garden-about').showModal();$('garden-about-close').onclick=()=>$('garden-about').close();
  let previous=matchMedia('(max-width:850px)').matches;addEventListener('resize',()=>{const next=matchMedia('(max-width:850px)').matches;if(next!==previous){previous=next;if(!$('garden-world-map').hidden)map();}});
  map();
 }
 if(!$('garden-world-map').hidden&&!stopSurf)map();
 progress();
}
export function hideGarden(){stopSurf?.();stopSurf=null;return closeImage();}

function setupEditorial(){
 const scene=$('garden-scene'),layout=scene.querySelector('.garden-scene-layout'),image=layout.querySelector('.garden-image-surround'),story=el('article','',{id:'garden-story'});
 story.append(el('span','',{id:'garden-story-chapter',className:'eyebrow'}),$('garden-scene-title'),$('garden-scene-credit'),el('p','',{id:'garden-description'}),el('dl','',{id:'garden-facts'}),$('garden-enter'));
 const actions=el('div','',{className:'controls'});actions.append(el('a','Download 360° image',{id:'garden-panorama-download',download:''}),el('a','Export HTML5 tour',{id:'garden-export-tour',className:'button'}));story.append(actions,el('p','AI-generated environment + original-image figure layers. An artistic interpretation, not a documented reconstruction.',{className:'hint'}),$('garden-encounter'),$('garden-figure-list'));
 layout.className='garden-editorial';layout.replaceChildren(image,story);
 const figures=el('section','',{id:'garden-characters'});figures.append(el('span','ORIGINAL FIGURES / EXTRACTED FROM THE PAINTING',{className:'eyebrow'}),el('h2','Figures you can take with you'),el('p','Select a figure to open its keywords and linked materials. These transparent masks preserve the source pixels; complex halos and tiny figures may include surrounding motifs.',{className:'hint'}),el('div','',{id:'garden-cutout-list'}));scene.append(figures);
}
function renderStory(scene){
 $('garden-story-chapter').textContent=scene.chapter;$('garden-description').textContent=scene.description||'Explore the figures and their relationships through the museum record.';
 const facts=$('garden-facts');facts.replaceChildren();for(const [label,value]of [['Date',scene.date],['Origin',scene.origin],['Medium',scene.medium],['Collection',scene.museum]])if(value)facts.append(el('dt',label),el('dd',value));
 $('garden-enter').textContent='Enter the painting / 360° VR';$('garden-panorama-download').href=scene.panorama||scene.image;$('garden-panorama-download').download=scene.id+'-AI-panorama.png';$('garden-panorama-download').hidden=!scene.panorama;$('garden-export-tour').href='/api/garden/export?scene='+encodeURIComponent(scene.id);$('garden-export-tour').download=scene.id+'-HTML5-tour.zip';$('garden-export-tour').hidden=!scene.panorama;
 const host=$('garden-cutout-list');host.replaceChildren();for(const cut of scene.cutouts||[]){
  const h=scene.hotspots.find(h=>h.id===cut.id);if(!h)continue;
  const card=el('article','',{className:'cutout-card'}),button=el('button','',{className:'cutout-figure'});card.style.setProperty('--figure-size',Math.min(100,Math.max(25,Math.sqrt(cut.bounds[3]-cut.bounds[1])*150))+'%');button.setAttribute('aria-label','Explore '+h.label);button.append(el('img','',{src:cut.image,alt:h.label,loading:'lazy'}));button.onclick=()=>{encounter(h,scene,false);$('garden-encounter').scrollIntoView({block:'start',behavior:'smooth'});};
  const title=el('h3',h.label),caption=el('p',h.identification+' · automated mask',{className:'hint'}),tools=el('div','',{className:'controls'}),png=el('a','PNG ↓',{href:cut.image,download:cut.id+'.png'}),relief=el('button','Add to workshop');relief.onclick=async()=>{const image=new Image();image.src=cut.image;await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;c.getContext('2d').drawImage(image,0,0);window.dispatchEvent(new CustomEvent('sculpture-relief-image',{detail:{png:c.toDataURL('image/png'),title:h.label+' — original-image cutout',source:scene.source_url,side:scene.side||'buddhist',key:scene.catalogue_key||((scene.side||'buddhist')+'/garden-'+scene.id),note:'SAM 2.1 silhouette from original museum pixels. Inspect the mask; depth will be an artistic interpretation.'}}));};const refine=el('button','Refine edges');refine.onclick=()=>refineMask(cut,h,scene);tools.append(png,refine,relief);card.append(button,title,caption,tools);host.append(card);
 }
}
