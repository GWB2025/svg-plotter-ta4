import { defaults, papers, inks, generate, svgDocument } from './geometry.mjs';

const byId = id => document.getElementById(id);
const ranges = {columns:[5,19,2], links:[7,40,1], radius:[16,50,1]};
const choices = {
  layout:['fill','hex'], view:['outline','routes','construction'],
  paper:Object.keys(papers), orientation:['portrait','landscape'], ink:Object.keys(inks),
};

function readSettings(hash) {
  const params = new URLSearchParams(hash.replace(/^#/,''));
  const settings = {...defaults};
  for (const [key,allowed] of Object.entries(choices)) {
    if (allowed.includes(params.get(key))) settings[key]=params.get(key);
  }
  for (const [key,[min,max,step]] of Object.entries(ranges)) {
    if (!params.has(key)) continue;
    const n=Number(params.get(key));
    if (Number.isInteger(n) && n>=min && n<=max && (n-min)%step===0) settings[key]=n;
  }
  const seed=params.get('seed')?.trim().slice(0,32);
  if (seed) settings.seed=seed;
  settings.rings=params.get('rings')==='true';
  return settings;
}

let state=readSettings(location.hash);
let art, geometryKey='', svg='', timer, noticeTimer;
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
  byId('paper').value=state.paper;
  byId('rings').checked=state.rings;
  byId('ink-name').textContent=inks[state.ink].name;
  for (const [key,[min,max]] of Object.entries(ranges)) {
    const input=byId(key);
    input.value=state[key];
    input.style.setProperty('--pct',(state[key]-min)*100/(max-min)+'%');
    byId(key+'-value').textContent=state[key]+(key==='columns'?'':'%');
  }
}

function draw() {
  clearTimeout(timer);
  const {view,ink,...geometry}=state;
  const key=JSON.stringify(geometry);
  if (key!==geometryKey) {
    art=generate(state);
    geometryKey=key;
  }
  svg=svgDocument(art,state);
  byId('sheet').innerHTML=svg;
  byId('paper-caption').textContent=state.paper+'  /  '+art.w+' × '+art.h+' mm';
  byId('path-caption').textContent=art.routes.length+' links · '+art.loops.length+' outlines';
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

document.querySelectorAll('input[type=radio]').forEach(input=>
  input.addEventListener('change',()=>change({[input.name]:input.value})));
for (const key of Object.keys(ranges)) {
  const input=byId(key);
  input.addEventListener('input',()=>change({[key]:Number(input.value)},85));
  input.addEventListener('change',commitDrawing);
}
byId('paper').addEventListener('change',e=>change({paper:e.target.value}));
byId('rings').addEventListener('change',e=>change({rings:e.target.checked}));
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
  const data=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
  const url=URL.createObjectURL(data);
  const link=document.createElement('a');
  link.href=url;
  link.download=['glyph-field',state.layout,state.seed.replace(/[^A-Za-z0-9_-]/g,'_'),state.paper,state.view].join('-')+'.svg';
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
