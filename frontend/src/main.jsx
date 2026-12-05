import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Waves from '../components/ui/Waves.jsx';
import {GridScan} from '../components/ui/GridScan.jsx';

const navigate=page=>window.dispatchEvent(new CustomEvent('sculpture-navigate',{detail:page}));

function ArchiveCarousel({host,scenes,onOpen,visited}){
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const [paused,setPaused]=useState(reduced),[index,setIndex]=useState(0),[grid,setGrid]=useState(false);
 const angle=useRef(0),drag=useRef(null),cards=useRef([]),ring=useRef(null),selected=useRef(0);
 const step=360/scenes.length;
 const jump=i=>{angle.current=-i*step;selected.current=i;setIndex(i);host.dataset.currentScene=scenes[i].id;};
 useEffect(()=>{
  let frame,last=0;
  const update=now=>{
   const visible=host.getBoundingClientRect().bottom>0&&host.getBoundingClientRect().top<innerHeight&&!document.hidden;
   if(visible&&!paused&&!grid&&!drag.current)angle.current+=(last?Math.min(.05,(now-last)/1000):0)*4;
   last=now;
   const radius=220/(2*Math.sin(Math.PI/scenes.length));
   cards.current.forEach((card,i)=>{if(!card)return;const deg=((angle.current+i*step+180)%360+360)%360-180,rad=deg*Math.PI/180;
    card.style.transform=`translate3d(${Math.sin(rad)*radius}px,0,${(Math.cos(rad)-1)*radius}px) rotateY(${deg}deg)`;
    card.style.visibility=Math.abs(deg)<80?'visible':'hidden';card.style.opacity=Math.abs(deg)>65?'.25':'1';card.tabIndex=Math.abs(deg)<25?0:-1;
   });
   const current=((Math.round(-angle.current/step)%scenes.length)+scenes.length)%scenes.length;
   if(current!==selected.current){selected.current=current;setIndex(current);host.dataset.currentScene=scenes[current].id;}
   host.dataset.ringAngle=angle.current.toFixed(3);frame=requestAnimationFrame(update);
  };frame=requestAnimationFrame(update);return ()=>cancelAnimationFrame(frame);
 },[paused,grid,scenes]);
 useEffect(()=>{const toggle=()=>setPaused(p=>!p);addEventListener('sculpture-toggle-motion',toggle);return()=>removeEventListener('sculpture-toggle-motion',toggle);},[]);
 return <div className="archive-carousel">
 {grid?<div className="carousel-index">{scenes.map(scene=><button key={scene.id} onClick={()=>onOpen(scene)}><img src={scene.image} alt={scene.title} loading="lazy"/><span>{scene.title}</span></button>)}</div>:
 <div ref={ring} className="full-ring" tabIndex={0} role="region" aria-roledescription="carousel" aria-label="Fifty museum artworks in one continuous rotation" onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();jump(e.key==='Home'?0:e.key==='End'?scenes.length-1:(index+(e.key==='ArrowRight'?1:-1)+scenes.length)%scenes.length);}}} onPointerDown={e=>{drag.current={x:e.clientX,start:angle.current,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(drag.current){const dx=e.clientX-drag.current.x;drag.current.moved=Math.abs(dx)>5;angle.current=drag.current.start+dx*.055;}}} onPointerUp={e=>{if(drag.current&&!drag.current.moved){const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-art-index]');if(hit)onOpen(scenes[+hit.dataset.artIndex]);}drag.current=null;}} onWheel={e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey){e.preventDefault();angle.current+=((e.deltaX||e.deltaY)*.035);}}} onPointerCancel={()=>drag.current=null}>
 <div className="full-ring-origin">{scenes.map((scene,i)=><button key={scene.id} data-art-index={i} ref={e=>cards.current[i]=e} className="ring-art" aria-label={scene.title+', '+(i+1)+' of '+scenes.length} onClick={e=>{if(e.detail===0)onOpen(scene);}}><img src={scene.image} alt={scene.title} loading={i<5?'eager':'lazy'} draggable="false"/></button>)}</div></div>}
 <div className="carousel-controls"><p><strong>{scenes[index]?.title}</strong><br/>{index+1} / {scenes.length} · A garden of encounters</p><button aria-label="Previous artwork" onClick={()=>jump((index-1+scenes.length)%scenes.length)}>←</button><button aria-label="Next artwork" onClick={()=>jump((index+1)%scenes.length)}>→</button><button aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?'Play':'Pause'}</button><button className="primary" onClick={()=>onOpen(scenes[index])}>Explore artwork</button><button onClick={()=>setGrid(!grid)}>{grid?'Return to carousel':'Show all 50'}</button></div>
 </div>;
}
export function mountCarousel(host,scenes,onOpen,visited){
 host.replaceChildren();host.className='react-carousel-host';
 const root=createRoot(host);root.render(<ArchiveCarousel {...{host,scenes,onOpen,visited}}/>);
 return ()=>root.unmount();
}

const folders=[
 {page:'garden',label:'Garden',image:'/environments/exhibition-cover.webp',files:[{name:'Image worlds',meta:'50 museum works',target:'garden'},{name:'Field notes',meta:'Your collected figures',target:'notes'}]},
 {page:'database',label:'Database',image:'/photo?key=western%2Fcma-1926.53',files:[{name:'Buddhist sculpture',target:'database'},{name:'Western deities',target:'western'},{name:'Collection statistics',target:'statistics'}]},
 {page:'collage',label:'Collage workshop',image:'/photo?key=buddhist%2Fcma-1973.85',files:[{name:'Composition boards',target:'collage'},{name:'My sculptures',target:'works'}]},
 {page:'works',label:'Collection',image:'/environments/exhibition-cover.webp',files:[]},
 {page:'assembly',label:'3D assembly',image:'/photo?key=western%2Fcma-1927.489',files:[{name:'Exhibition room',target:'assembly'},{name:'Camera observers',target:'observers'}]}
];
function FolderNavigation(){
 const [active,setActive]=useState(location.hash.slice(1)||'garden');
 useEffect(()=>{const change=e=>setActive(e.detail);addEventListener('sculpture-page-changed',change);return ()=>removeEventListener('sculpture-page-changed',change);},[]);
 return <div className="page-tabs" role="tablist" aria-label="Archive workspaces">{folders.filter(f=>f.page!=='garden').map((folder,i)=><button key={folder.page} role="tab" aria-selected={active===folder.page} aria-controls={folder.page} className="page-tab" onClick={()=>navigate(folder.page)}><img src={folder.image} alt=""/><span className="page-tab-label"><small>0{i+1}</small>{folder.page==='garden'?'A garden of encounters':folder.label}<i aria-hidden="true">↗</i></span></button>)}</div>;
}
export function mountFolders(host){const root=createRoot(host);root.render(<FolderNavigation/>);}

function Background(){const [paused,setPaused]=useState(false),[assembly,setAssembly]=useState(location.hash==='#assembly');useEffect(()=>{const change=e=>setAssembly(e.detail==='assembly');const toggle=()=>setPaused(p=>!p);addEventListener('sculpture-page-changed',change);addEventListener('sculpture-toggle-motion',toggle);return()=>{removeEventListener('sculpture-page-changed',change);removeEventListener('sculpture-toggle-motion',toggle);};},[]);return <Waves lineColor="#5b1820" accentColor="#ff344b" backgroundColor="transparent" spacing={28} amplitude={24} speed={.4} mouseInteraction clickRipple opacity={.5} paused={paused||assembly||matchMedia('(prefers-reduced-motion:reduce)').matches} dpr={1} />;}
export function mountWaves(host){const root=createRoot(host);root.render(<Background/>);}

function Scan(){const [active,setActive]=useState(location.hash==='#assembly');useEffect(()=>{const change=e=>setActive(e.detail==='assembly');addEventListener('sculpture-page-changed',change);return()=>removeEventListener('sculpture-page-changed',change);},[]);return active?<GridScan linesColor="#551b2d" scanColor="#ff3e62" cells={9} depth={4} parallax={.65} glow={.5} scanDelay={2} scanDuration={3.8} interactive clickEffect="ping" enableWebcam={false} autoScan={!matchMedia('(prefers-reduced-motion:reduce)').matches} dpr={1}/>:null;}
export function mountGridScan(host){const root=createRoot(host);root.render(<Scan/>);}
