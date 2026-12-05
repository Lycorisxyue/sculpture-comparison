import {mountFolders,mountWaves,mountGridScan} from './react-ui.js';
const $=id=>document.getElementById(id);
const names={collections:'Collections',museums:'Museum sources',materials:'Material groups',figures:'Figure groups',access:'2D / official 3D'};
const colors=['#f2dba8','#71a7b7','#748dc0','#b674b8','#8dc4b5','#cbc8e8','#9183cb','#88cbd0','#ce8876','#8b9c80','#c6c3bb'];
const el=(tag,text,props={})=>{const e=document.createElement(tag);e.textContent=text;for(const [k,v]of Object.entries(props)){if(k.startsWith('aria-')||k.startsWith('data-'))e.setAttribute(k,v);else e[k]=v;}return e;};
const svg=(tag,attrs)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
let data;
function selected(label,count,total){$('chart-selection').textContent=`${label} — ${count.toLocaleString()} records · ${(100*count/total).toFixed(1)}% of this classification.`;}
function legend(host,rows,total){host.replaceChildren();rows.forEach((r,i)=>{const button=el('button','',{className:'stat-legend-row'}),dot=el('i','');dot.style.background=colors[i%colors.length];button.append(dot,el('span',r.label),el('strong',r.count.toLocaleString()),el('small',(100*r.count/total).toFixed(1)+'%'));button.onclick=()=>selected(r.label,r.count,total);host.append(button);});}
function plot(kind,key){
 const original=data.dimensions[key],rows=original.length>9?[...original.slice(0,8),{label:'Other sources',count:original.slice(8).reduce((n,r)=>n+r.count,0)}]:original;
 const total=rows.reduce((n,r)=>n+r.count,0);$(kind+'-title').textContent=names[key];const host=$(kind==='bar'?'catalogue-bars':'catalogue-pie');host.replaceChildren();
 const drawing=svg('svg',{viewBox:'0 0 640 420',role:'img','aria-label':names[key]+' — '+total+' records'});drawing.append(svg('title',{}));drawing.firstChild.textContent=names[key];
 if(kind==='bar'){
  const max=Math.max(...rows.map(r=>r.count),1),step=550/rows.length;
  for(let i=0;i<=4;i++){const y=365-i*80;drawing.append(svg('line',{x1:55,y1:y,x2:625,y2:y,stroke:'#dededb','stroke-dasharray':'4 5'}));const text=svg('text',{x:45,y:y+4,'text-anchor':'end',fill:'#777','font-size':12});text.textContent=Math.round(max*i/4);drawing.append(text);}
  rows.forEach((r,i)=>{const h=r.count/max*320,rect=svg('rect',{x:65+i*step,y:365-h,width:step*.73,height:h,fill:colors[i%colors.length],tabindex:0,role:'button','aria-label':`${r.label}: ${r.count}`});const title=svg('title',{});title.textContent=r.label+' — '+r.count;rect.append(title);rect.onclick=()=>selected(r.label,r.count,total);rect.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();rect.onclick();}};drawing.append(rect);});
 }else{
  let angle=-Math.PI/2;rows.forEach((r,i)=>{const next=angle+2*Math.PI*r.count/total,cx=320,cy=210,rad=190;let shape;
   if(r.count===total)shape=svg('circle',{cx,cy,r:rad});else shape=svg('path',{d:`M${cx},${cy} L${cx+rad*Math.cos(angle)},${cy+rad*Math.sin(angle)} A${rad},${rad} 0 ${next-angle>Math.PI?1:0} 1 ${cx+rad*Math.cos(next)},${cy+rad*Math.sin(next)} Z`});
   for(const [k,v]of Object.entries({fill:colors[i%colors.length],stroke:'#fff','stroke-width':2,tabindex:0,role:'button','aria-label':`${r.label}: ${r.count}`}))shape.setAttribute(k,v);
   const title=svg('title',{});title.textContent=r.label+' — '+r.count;shape.append(title);shape.onclick=()=>selected(r.label,r.count,total);shape.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();shape.onclick();}};drawing.append(shape);angle=next;
  });
 }
 host.append(drawing);legend($(kind+'-legend'),rows,total);
}
function activate(key){
 const mapping={overview:['materials','figures'],collections:['collections','access'],museums:['museums','collections'],materials:['materials','access'],figures:['figures','materials']};
 const [a,b]=mapping[key];$('bar-dimension').value=a;$('pie-dimension').value=b;plot('bar',a);plot('pie',b);for(const button of $('statistics-tabs').children){const on=button.dataset.key===key;button.setAttribute('aria-selected',String(on));button.tabIndex=on?0:-1;}
}
function filter(form,name,label,values){
 const details=el('details','',{className:'archive-filter'});details.append(el('summary',label));const select=el('select','',{name,'aria-label':label});select.append(el('option','All '+label.toLowerCase(),{value:''}));for(const value of values)select.append(el('option',value,{value}));details.append(select);form.append(details);select.onchange=()=>form.requestSubmit();
}
async function initialize(){
 const response=await fetch('/api/catalogue-summary');data=await response.json();if(!response.ok)throw Error(data.error||'Could not load collection statistics.');
 $('statistics-note').textContent=data.total.toLocaleString()+' catalogue records. '+data.note;
 for(const [key,label]of Object.entries(names)){for(const id of ['bar-dimension','pie-dimension'])$(id).append(el('option',label,{value:key}));}
 for(const [key,label]of Object.entries({overview:'Overview',collections:'Collections',museums:'Museums',materials:'Materials',figures:'Figures'})){const button=el('button',label,{role:'tab'});button.dataset.key=key;button.onclick=()=>activate(key);$('statistics-tabs').append(button);}
 $('statistics-tabs').onkeydown=e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const buttons=[...$('statistics-tabs').children],i=buttons.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].focus();buttons[next].click();};
 $('bar-dimension').onchange=()=>plot('bar',$('bar-dimension').value);$('pie-dimension').onchange=()=>plot('pie',$('pie-dimension').value);activate('overview');
 for(const panel of $('catalogues').children){const form=panel.querySelector('form');filter(form,'museum','Museum sources',data.dimensions.museums.map(r=>r.label));filter(form,'material','Material groups',data.dimensions.materials.map(r=>r.label));filter(form,'figure','Figure groups',data.dimensions.figures.map(r=>r.label));
  const sort=el('label','Sort records');const select=el('select','',{name:'sort','aria-label':'Sort records'});select.append(el('option','Catalogue order',{value:''}),el('option','Title A–Z',{value:'title'}));sort.append(select);form.append(sort);select.onchange=()=>form.requestSubmit();
  const reset=el('button','Reset filters',{type:'button'});reset.onclick=()=>{form.reset();form.requestSubmit();};form.append(reset);
 }
}
// Each workspace keeps its own tools while sharing an archival category rail.
const rails={collage:[['Fragments & pairing','boards'],['Three-view volume','reconstruction'],['Live 3D preview','live-model'],['Collection','collection-link']],works:[['Save / import','work-form'],['Your collection','work-list']]};
for(const [page,items]of Object.entries(rails)){
 const section=$(page),rail=el('aside','',{className:'category-rail','aria-label':page+' categories'}),heading=section.querySelector(':scope > header,:scope > .studio-heading,:scope > h1');
 rail.append(el('span','IN THIS SECTION',{className:'eyebrow'}));
 for(const [label,target]of items){const details=el('details','');details.append(el('summary',label));const button=el('button','Open '+label.toLowerCase());button.onclick=()=>{
  if(page==='garden'&&target!=='database'){const id=target==='Field notes'?'garden-inventory-button':'garden-map-button';$(id).click();if(id==='garden-map-button')$('garden-world-map').scrollIntoView({block:'start',behavior:'smooth'});}
  else if(target==='collection-link')window.dispatchEvent(new CustomEvent('sculpture-navigate',{detail:'works'}));
  else $(target)?.scrollIntoView({block:'start',behavior:'smooth'});
 };details.append(button);rail.append(details);}
 if(heading)heading.after(rail);else section.prepend(rail);section.classList.add('folder-detail');
}
initialize().catch(error=>{$('statistics-note').textContent=error.message;});

const tabs=document.getElementById('workspace-start'),cover=document.getElementById('project-cover');const pin=()=>tabs.classList.toggle('is-pinned',scrollY>=cover.offsetHeight+parseFloat(getComputedStyle(cover).marginBottom)-tabs.offsetHeight-1);addEventListener('scroll',pin,{passive:true});addEventListener('resize',pin);pin();


mountFolders(document.getElementById('glass-folder-nav'));
mountWaves(document.getElementById('waves-background'));
document.getElementById('cinema-motion').onclick=()=>window.dispatchEvent(new Event('sculpture-toggle-motion'));


const home=document.createElement('button');home.className='return-home';home.textContent='SC · Home ↖';home.onclick=()=>window.dispatchEvent(new CustomEvent('sculpture-navigate',{detail:'garden'}));document.body.append(home);

// Keep the scene usable on small displays without removing any agent controls.
const assemblyPanels=new MutationObserver(()=>{
 for(const selector of ['.assembly-agents','.camera-observers']){
  const panel=document.querySelector('#assembly '+selector);if(!panel||panel.dataset.foldable)continue;panel.dataset.foldable='true';
  const title=panel.querySelector(selector==='.assembly-agents'?'h2':'header');
  const toggle=document.createElement('button');toggle.className='panel-collapse';toggle.type='button';
  const set=collapsed=>{panel.classList.toggle('is-collapsed',collapsed);toggle.textContent=collapsed?'Open':'Hide';toggle.setAttribute('aria-expanded',String(!collapsed));toggle.setAttribute('aria-label',(collapsed?'Open ':'Hide ')+(selector==='.assembly-agents'?'negotiation panel':'observer panel'));};
  toggle.onclick=()=>set(!panel.classList.contains('is-collapsed'));title.append(toggle);set(innerWidth<751);
 }
 if(document.querySelectorAll('#assembly [data-foldable]').length===2)assemblyPanels.disconnect();
});assemblyPanels.observe(document.getElementById('assembly'),{childList:true,subtree:true});

// The scan is now a world-space box in museum.js, rendered with the scene camera.
