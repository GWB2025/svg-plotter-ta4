import { defaults, paperNames, inks, generate, svgDocument, svgLayers, plotStats, readSettings, ranges, penWidth } from './geometry.mjs?v=2';
import { makeTimeline, locate } from './animation.mjs?v=2';

const byId = id => document.getElementById(id);
const sliderKeys=['columns','links','radius','omit','ringSpacing'];
const selectKeys=['paper','order','pen'];

let state=readSettings(location.hash);
let art, geometryKey='', svg='', timer, noticeTimer, simulation=null;
const board=byId('board'), frame=byId('frame');

function fitPaper() {
  if (!art) return;
  const padding = board.clientWidth<460 ? 40 : 62;
  const width = Math.min(board.clientWidth-padding,(board.clientHeight-padding)*art.w/art.h);
  frame.style.width=Math.max(1,width)+'px';
  frame.style.aspectRatio=art.w+' / '+art.h;
}

function updateControls() {
  for (const input of document.querySelectorAll('input[type=radio]')) input.checked=state[input.name]===input.value;
  byId('seed').value=state.seed;
  for (const key of selectKeys) byId(key).value=state[key];
  byId('customWidth').value=state.customWidth;
  byId('custom-panel').hidden=state.pen!=='custom';
  byId('ring-panel').hidden=!state.rings;
  byId('pen-hint').textContent=state.pen==='legacy'?'Original: outlines 0.30, rings 0.22, routes 0.65 mm.': 'All layers use '+penWidth(state,'outlines')+' mm. Measure your dry ink line for greatest accuracy.';
  byId('rings-toggle').checked=state.rings;
  byId('ink-name').textContent=inks[state.ink].name;
  for (const key of sliderKeys) {
    const [min,max]=ranges[key];
    const input=byId(key);
    input.value=state[key];
    input.style.setProperty('--pct',(state[key]-min)*100/(max-min)+'%');
    byId(key+'-value').textContent=key==='ringSpacing'?(state[key]?state[key].toFixed(1)+' mm':'Auto'):state[key]+(key==='columns'?'':'%');
  }
}

function draw() {
  clearTimeout(timer);
  timer=null;
  resetSimulation();
  const {view,ink,omit,order,...geometry}=state;
  const key=JSON.stringify(geometry);
  if (key!==geometryKey) {
    art=generate(state);
    geometryKey=key;
  }
  const layers=svgLayers(art,state);
  const stats=plotStats(layers);
  svg=svgDocument(art,state,layers);
  byId('sheet').innerHTML=svg;
  byId('paper-caption').textContent=paperNames[state.paper]+'  /  '+art.w+' × '+art.h+' mm';
  byId('path-caption').textContent=stats.paths.toLocaleString('en-GB')+' strokes';
  byId('travel-caption').textContent=(stats.length/1000).toFixed(2)+' m pen-down';
  const tooMany=stats.points>250000 || new Blob([svg]).size>8*1024*1024;
  byId('budget-caption').textContent=stats.points.toLocaleString('en-GB')+' / 250,000 est. points'+(tooMany?' · reduce detail':'');
  byId('budget-caption').classList.toggle('warning',tooMany);
  byId('export').disabled=tooMany || !stats.paths;
  byId('play').disabled=!stats.paths;
  if (state.rings) {
    const gap=Math.max(0,art.ringSpacing-penWidth(state,'rings'));
    byId('spacing-hint').textContent='Effective spacing '+art.ringSpacing.toFixed(2)+' mm · ideal gap '+gap.toFixed(2)+' mm.';
  }
  fitPaper();
}

function change(patch, delay=0) {
  Object.assign(state,patch);
  updateControls();
  clearTimeout(timer);
  if (delay) timer=setTimeout(commitDrawing,delay);
  else commitDrawing();
}

function commitDrawing() {
  // Commit the URL after a slider settles to avoid flooding Safari's history.
  const hash='#'+new URLSearchParams(state);
  if (location.hash!==hash) history.replaceState(null,'',hash);
  draw();
}

function notify(message) {
  clearTimeout(noticeTimer);
  byId('status').textContent=message;
  noticeTimer=setTimeout(()=>{byId('status').textContent='';},2400);
}

function resetSimulation() {
  if (simulation) {
    cancelAnimationFrame(simulation.raf);
    for (const p of simulation.paths) {
      p.style.removeProperty('visibility');
      p.style.removeProperty('stroke-dasharray');
      p.style.removeProperty('stroke-dashoffset');
    }
    simulation.marker.remove();
    simulation=null;
  }
  byId('play').textContent='▶ Play';
  byId('play').setAttribute('aria-label','Play plot simulation');
  byId('stop').disabled=true;
  byId('sim-progress').value=0;
  byId('sim-status').textContent='Ready';
}

function prepareSimulation() {
  const sheet=byId('sheet').querySelector('svg');
  const paths=Array.from(sheet.querySelectorAll('g > path'));
  const plan=makeTimeline(paths.map(p=>{
    const length=p.getTotalLength();
    return {length,start:p.getPointAtLength(0),end:p.getPointAtLength(length)};
  }));
  if (!plan.segments.length) return;
  for (const p of paths) p.style.visibility='hidden';
  const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
  marker.setAttribute('r',Math.max(0.9,Math.min(art.w,art.h)*0.012));
  marker.setAttribute('stroke','#a5442d');
  marker.setAttribute('stroke-width','0.55');
  marker.setAttribute('pointer-events','none');
  marker.setAttribute('aria-hidden','true');
  sheet.append(marker);
  simulation={paths,plan,marker,distance:0,index:0,running:false,last:null,raf:0};
  byId('stop').disabled=false;
  paintSimulation();
}

function paintSimulation() {
  const s=simulation;
  const current=locate(s.plan,s.distance);
  if (!current) return;
  const {index,down,fraction}=current;
  // Finalise only strokes passed since the previous frame.
  for (let i=s.index;i<index;i++) {
    const path=s.paths[i];
    path.style.visibility='visible';
    path.style.removeProperty('stroke-dasharray');
    path.style.removeProperty('stroke-dashoffset');
  }
  s.index=index;
  const segment=s.plan.segments[index], path=s.paths[index];
  let point;
  if (down) {
    path.style.visibility=fraction>0?'visible':'hidden';
    if (fraction>=1) {
      path.style.removeProperty('stroke-dasharray');
      path.style.removeProperty('stroke-dashoffset');
    } else {
      path.style.strokeDasharray=segment.length+' '+(segment.length+1);
      path.style.strokeDashoffset=segment.length*(1-fraction);
    }
    point=path.getPointAtLength(segment.length*fraction);
  } else {
    point={x:segment.from.x+(segment.start.x-segment.from.x)*fraction,
      y:segment.from.y+(segment.start.y-segment.from.y)*fraction};
  }
  s.marker.setAttribute('cx',point.x);
  s.marker.setAttribute('cy',point.y);
  s.marker.setAttribute('fill',down?'#a5442d':'#fffdf5');
  byId('sim-progress').value=s.distance/s.plan.total;
  const pct=Math.round(s.distance/s.plan.total*100);
  const label=(down?'Pen down':'Pen up')+' · '+pct+'%';
  if (byId('sim-status').textContent!==label) byId('sim-status').textContent=label;
}

function tick(now) {
  const s=simulation;
  if (!s?.running) return;
  const seconds=s.last===null?0:Math.min(0.1,(now-s.last)/1000);
  s.last=now;
  s.distance=Math.min(s.plan.total,s.distance+seconds*20*Number(byId('speed').value));
  paintSimulation();
  if (s.distance>=s.plan.total) {
    s.running=false;
    s.marker.setAttribute('visibility','hidden');
    byId('sim-status').textContent='Complete';
    byId('play').textContent='↻ Replay';
    byId('play').setAttribute('aria-label','Replay plot simulation');
  } else s.raf=requestAnimationFrame(tick);
}

byId('play').addEventListener('click',()=>{
  if (timer) { clearTimeout(timer); commitDrawing(); }
  if (simulation?.distance>=simulation?.plan.total) resetSimulation();
  if (!simulation) prepareSimulation();
  if (!simulation) return;
  const s=simulation;
  if (s.running) {
    cancelAnimationFrame(s.raf);
    s.running=false;
    byId('play').textContent='▶ Resume';
    byId('play').setAttribute('aria-label','Resume plot simulation');
    byId('sim-status').textContent='Paused';
  } else {
    s.running=true;
    s.last=null;
    byId('play').textContent='Ⅱ Pause';
    byId('play').setAttribute('aria-label','Pause plot simulation');
    s.raf=requestAnimationFrame(tick);
  }
});
byId('stop').addEventListener('click',resetSimulation);

document.querySelectorAll('input[type=radio]').forEach(input=>
  input.addEventListener('change',()=>change({[input.name]:input.value})));
for (const key of sliderKeys) {
  const input=byId(key);
  input.addEventListener('input',()=>change({[key]:Number(input.value)},85));
  input.addEventListener('change',commitDrawing);
}
for (const key of selectKeys) byId(key).addEventListener('change',e=>change({[key]:e.target.value}));
byId('customWidth').addEventListener('change',e=>{
  const value=Number(e.target.value);
  if (Number.isFinite(value) && value>=0.1 && value<=1.5) change({customWidth:Math.round(value*100)/100});
  else { e.target.value=state.customWidth; notify('Enter a line width between 0.10 and 1.50 mm.'); }
});
byId('rings-toggle').addEventListener('change',e=>change({rings:e.target.checked}));
const seedInput=byId('seed');
seedInput.addEventListener('change',()=>change({seed:seedInput.value.trim() || state.seed}));
seedInput.addEventListener('keydown',e=>{if(e.key==='Enter') seedInput.blur();});
byId('shuffle-button').addEventListener('click',()=>{
  let seed;
  do {
    seed=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
  } while (seed===state.seed);
  change({seed});
});
byId('export').addEventListener('click',()=>{
  draw();
  if (byId('export').disabled) return;
  const data=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
  const url=URL.createObjectURL(data);
  const link=document.createElement('a');
  link.href=url;
  link.download=['glyph-field',state.layout,state.seed.replace(/[^A-Za-z0-9_-]/g,'_'),state.paper,state.orientation,state.view].join('-')+'.svg';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  notify('SVG exported at '+art.w+' × '+art.h+' mm');
});

byId('copy').addEventListener('click',async()=>{
  const url=new URL(location.href);
  url.hash=new URLSearchParams(state).toString();
  try {
    await navigator.clipboard.writeText(url.href);
    notify('Drawing link copied');
  } catch {
    byId('share-url').value=url.href;
    byId('share-dialog').showModal();
    byId('share-url').select();
  }
});
byId('about-button').addEventListener('click',()=>byId('about').showModal());
byId('close-about').addEventListener('click',()=>byId('about').close());
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click',e=>{
    const b=dialog.getBoundingClientRect();
    if (e.target===dialog && (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom)) dialog.close();
  });
}
function setExpanded(on) {
  document.body.classList.toggle('expanded',on);
  const button=byId('expand-button');
  button.setAttribute('aria-label',on?'Close expanded preview':'Expand preview');
  button.title=button.getAttribute('aria-label');
  button.firstElementChild.firstElementChild.setAttribute('href',on?'#close':'#expand');
  document.querySelector('.masthead').inert=on;
  document.querySelector('.panel').inert=on;
  document.querySelector('footer').inert=on;
  fitPaper();
}
byId('expand-button').addEventListener('click',()=>setExpanded(!document.body.classList.contains('expanded')));
window.addEventListener('keydown',e=>{
  if (e.key==='Escape' && !document.querySelector('dialog[open]') && document.body.classList.contains('expanded')) {
    setExpanded(false);
    byId('expand-button').focus();
  }
});
window.addEventListener('hashchange',()=>{
  state=readSettings(location.hash);
  updateControls();
  draw();
});
for (const icon of document.querySelectorAll('.lattice-icon')) {
  const hex=icon.dataset.layout==='hex';
  const counts=hex?[3,4,5,4,3]:[6,5,6,5,6];
  icon.innerHTML=counts.flatMap((n,row)=>Array.from({length:n},(_,i)=>
    '<circle cx="'+(20+(i-(n-1)/2)*5.9)+'" cy="'+(4+row*5.1)+'" r="1.45"/>')).join('');
}
new ResizeObserver(fitPaper).observe(board);
updateControls();
draw();
