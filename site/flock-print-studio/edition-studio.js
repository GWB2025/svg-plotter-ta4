(() => {
  'use strict';
  const E=EditionEngine,R=EditionRender,$=id=>document.getElementById(id);
  const key='flock-print-studio.colour-fields.v2',lastStage=R.stages.length-1;
  const presets=[
    {name:'Brass current',cfg:{...E.defaults}},
    {name:'Orchid signal',cfg:{...E.defaults,seed:60123,field:'magenta',corner:'cyan',diagonal:'falling',centre:'orbit',stride:5,axis:'off'}},
    {name:'Vermilion relay',cfg:{...E.defaults,seed:9057,field:'red',corner:'green',start:'bottom',centre:'horizontal',axis:'horizontal',overlay:45}}
  ];
  const notes={
    seed:['Variation seed','The same seed, controls and palette maps reproduce the same print. New seed changes the textures and flock while keeping the colour pair you chose.'],
    colours:['Colour families','Choose two different families from red, green, blue, yellow, magenta and cyan. Four spatial maps per family and an occasional contrasting map provide the individual cell colours. Invert exchanges the two families across the curved boundary.'],
    layout:['Matching editions','Each tile has its own seed. Adjacent tiles use the same field and corner colours with opposite diagonals, so the curved shapes meet across the join. A square sheet fits one tile or a wall. A landscape sheet gives a pair more room.']
  };
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{/* Start fresh if storage is unavailable. */}
  let cfg=E.settings(saved.cfg),uploads={field:E.validMaps(saved.sources?.field),corner:E.validMaps(saved.sources?.corner)};
  let mode=saved.mode==='pen'?'pen':'colour',stage=Number.isInteger(saved.stage)&&saved.stage>=0&&saved.stage<=lastStage?saved.stage:lastStage;
  let model,plan,raf=0,timer,dirty=true,zoom=null,storageWarning=false;
  const sourceVersion={field:0,corner:0};
  function notify(s){clearTimeout(timer);$('status').textContent=s;timer=setTimeout(()=>$('status').textContent='',3400);}
  function save(){
    try{localStorage.setItem(key,JSON.stringify({cfg,mode,stage,sources:uploads}));}
    catch{if(!storageWarning)notify('Browser storage is unavailable. This edition can still be exported.');storageWarning=true;}
  }
  function option(select,value,text){const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o);}
  for(const role of ['field','corner'])for(const [id,f] of Object.entries(E.families))option($(role),id,f.name);
  R.stages.forEach((s,i)=>option($('stage'),i,s[0]));
  function slider(parent,id,label,unit=''){
    const row=document.createElement('div');row.className='range-label';
    const l=document.createElement('label');l.htmlFor=id;l.textContent=label;
    const o=document.createElement('output');o.setAttribute('for',id);o.dataset.unit=unit;row.append(l,o);
    const r=document.createElement('input');r.type='range';r.id=id;[r.min,r.max]=E.limits[id];r.step=id==='nib'?.05:1;
    $(parent).append(row,r);
  }
  slider('base-controls','overlay','Visible coarse cells','%');slider('flock-controls','count','Number of agents');slider('flock-controls','steps','Simulation steps');
  slider('texture-controls','grit','Grit density','%');slider('texture-controls','spread','Grit spread','%');slider('texture-controls','grain','Digital grain','%');slider('pen-controls','nib','Nib width',' mm');

  function sync(){
    for(const [id,v] of Object.entries(cfg)){
      if(id==='invert')$(id).checked=v;else $(id).value=v;
      const o=document.querySelector('output[for="'+id+'"]');if(o)o.value=(id==='nib'?v.toFixed(2):v)+o.dataset.unit;
    }
    for(const role of ['field','corner'])$(role+'-chip').style.background=E.families[cfg[role]].pen;
    $('stage').value=stage;
    drawSourceMaps();
  }
  function schedule(rebuild=true){
    dirty=dirty||rebuild;if(!raf)raf=requestAnimationFrame(refresh);
  }
  function update(id,v){
    const next={...cfg,[id]:v};
    if(id==='field'&&v===cfg.corner)next.corner=cfg.field;
    if(id==='corner'&&v===cfg.field)next.field=cfg.corner;
    cfg=E.settings(next);sync();save();schedule();
  }
  for(const id of Object.keys(cfg))if(id!=='seed'){
    const node=$(id);node.addEventListener(node.type==='range'?'input':'change',()=>update(id,node.type==='checkbox'?node.checked:node.value));
  }
  $('seed').addEventListener('change',()=>{
    const t=$('seed').value.trim();
    if(!/^\d{1,8}$/.test(t)){sync();notify('Enter a seed of one to eight digits.');return;}
    update('seed',Number(t));
  });
  $('seed').addEventListener('keydown',e=>{if(e.key==='Enter')$('seed').blur();});
  $('shuffle').addEventListener('click',()=>{
    const n=crypto.getRandomValues(new Uint32Array(1))[0]%100000000;update('seed',n===cfg.seed?(n+1)%100000000:n);notify('Generated edition '+cfg.seed+'.');
  });

  async function sampleImage(file){
    const url=URL.createObjectURL(file),image=new Image();
    try{
      image.src=url;await image.decode();
      const c=document.createElement('canvas');c.width=c.height=16;const ctx=c.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,16,16);ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,16,16);
      const data=ctx.getImageData(0,0,16,16).data;
      return Array.from({length:256},(_,i)=>(data[i*4]<<16)|(data[i*4+1]<<8)|data[i*4+2]);
    }finally{URL.revokeObjectURL(url);}
  }
  function addSource(role){
    const box=document.createElement('div');box.className='source-set';
    const l=document.createElement('label');l.htmlFor=role+'-file';l.textContent=role==='field'?'Field source pictures':'Corner source pictures';
    const maps=document.createElement('div');maps.id=role+'-maps';maps.className='source-maps';
    const file=document.createElement('input');file.id=l.htmlFor;file.type='file';file.accept='image/*';file.multiple=true;
    const info=document.createElement('small');info.id=role+'-count';
    const reset=document.createElement('button');reset.type='button';reset.id=role+'-reset';reset.textContent='Restore built-in maps';
    file.addEventListener('change',async()=>{
      const files=Array.from(file.files);file.value='';if(!files.length)return;
      if(files.length>4){notify('Choose up to four pictures for this family.');return;}
      const version=++sourceVersion[role];
      try{
        const grids=await Promise.all(files.map(sampleImage));if(sourceVersion[role]!==version)return;
        uploads[role]=grids;sync();save();schedule();notify('Sampled '+grids.length+' picture'+(grids.length===1?'':'s')+' at 16 × 16.');
      }catch{if(sourceVersion[role]===version)notify('This picture could not be decoded. Try PNG or JPEG.');}
    });
    reset.addEventListener('click',()=>{sourceVersion[role]++;uploads[role]=[];sync();save();schedule();notify('Restored the built-in maps.');});
    box.append(l,maps,file,info,reset);$('source-controls').append(box);
  }
  for(const role of ['field','corner'])addSource(role);
  function drawSourceMaps(){
    for(const role of ['field','corner']){
      const source=uploads[role],maps=source.length?source:E.makeMaps(cfg[role]),holder=$(role+'-maps');
      if(holder._maps===maps)continue;holder._maps=maps;holder.replaceChildren();
      for(let i=0;i<4;i++){
        const m=maps[i%maps.length],c=document.createElement('canvas');c.width=c.height=16;
        c.setAttribute('aria-label','Colour map '+(i+1));const ctx=c.getContext('2d');
        m.forEach((rgb,j)=>{ctx.fillStyle=E.hex(rgb);ctx.fillRect(j%16,Math.floor(j/16),1,1);});holder.append(c);
      }
      $(role+'-reset').hidden=!source.length;
      $(role+'-count').textContent=source.length?source.length+' local picture'+(source.length===1?'':'s')+' sampled · repeated across four slots as needed':'Four built-in '+E.families[cfg[role]].name.toLowerCase()+' studies';
    }
  }
  function prepare(){
    if(!dirty&&model)return;
    model=E.compose(cfg,uploads);plan=null;dirty=false;
  }
  function penPlan(){prepare();return plan||(plan=E.plot(model));}
  function draw(){
    const mat=$('art').parentElement,css=getComputedStyle(mat);
    const w=mat.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),h=mat.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
    const width=Math.max(1,Math.min(w,h*model.width/model.height)),c=$('art');
    c.style.width=width+'px';c.style.height=width*model.height/model.width+'px';
    R.draw(c,model,stage,Math.min(1500,Math.max(400,Math.round(width*(window.devicePixelRatio||1)))),zoom,mode==='pen'?penPlan():null);
    c.dataset.zoom=!!zoom;c.setAttribute('aria-label',(mode==='pen'?'Pen proof':R.stages[stage][0])+' for seed '+cfg.seed);
  }
  function refresh(){
    if(raf)cancelAnimationFrame(raf);raf=0;prepare();
    const t=model.tiles[0],p=mode==='pen',stageData=R.stages[stage];
    $('plate-id').textContent=(cfg.layout==='six'?'Six-tile wall':cfg.layout==='wall'?'Four-tile wall':cfg.layout==='pair'?'Matched pair':'Single tile')+' / '+String(cfg.seed).padStart(6,'0');
    $('plate-title').textContent=t.family.map(f=>E.families[f].name).join(' / ');
    $('colour').setAttribute('aria-pressed',!p);$('pen').setAttribute('aria-pressed',p);
    $('workflow').hidden=p;$('pen-info').hidden=!p;
    $('stage').value=stage;$('stage-counter').textContent=(stage+1)+' of '+R.stages.length;
    $('previous').disabled=stage===0;$('next').disabled=stage===lastStage;$('stage-info').textContent=stageData[1];
    $('chapter').textContent='Film '+stageData[2]+' ↗';$('chapter').href='https://youtu.be/p7O4gGNuWVI?t='+stageData[3];
    $('format-info').textContent=model.width+' × '+model.height+' mm · '+(model.tiles.length===1?'1 tile':model.tiles.length+' matching tiles');
    $('zoom').setAttribute('aria-pressed',!!zoom);$('zoom').textContent=zoom?'Fit to sheet':'Zoom ×2';
    draw();
    if(p){
      const plan=penPlan();$('pen-legend').replaceChildren();
      plan.pens.forEach((pen,i)=>{const s=document.createElement('span'),d=document.createElement('i');d.className='pen-dot';d.style.background=pen.hex;s.append(d,(i+1)+'. '+pen.name);$('pen-legend').append(s);});
      $('pen-stats').textContent=plan.lines.length.toLocaleString('en-GB')+' strokes · '+(plan.length/1000).toFixed(1)+' m pen-down · '+cfg.nib.toFixed(2)+' mm nib';
    }
  }
  function setStage(i){stage=Math.max(0,Math.min(lastStage,i));save();schedule(false);}
  $('stage').addEventListener('change',()=>setStage(Number($('stage').value)));
  $('previous').addEventListener('click',()=>setStage(stage-1));$('next').addEventListener('click',()=>setStage(stage+1));
  for(const m of ['colour','pen'])$(m).addEventListener('click',()=>{mode=m;save();schedule(false);});
  function toggleZoom(x=.5,y=.5){zoom=zoom?null:{scale:2,x,y};schedule(false);}
  $('zoom').addEventListener('click',()=>toggleZoom());
  $('art').addEventListener('click',e=>{const r=$('art').getBoundingClientRect();toggleZoom((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);});
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||$('dialog').open||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    if(e.key.toLowerCase()==='z'){e.preventDefault();toggleZoom();}
    if(e.key==='Enter'&&e.target===$('art'))toggleZoom();
  });
  function give(blob,name){
    if(!blob){notify('The export could not be created.');return;}
    const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);notify('Download ready · '+name);
  }
  const fileName=ext=>'flock-edition-'+cfg.seed+'-'+cfg.layout+'-'+cfg.page+'.'+ext;
  $('svg').addEventListener('click',()=>{prepare();give(new Blob([E.svg(model,penPlan())],{type:'image/svg+xml'}),fileName('svg'));});
  $('png').addEventListener('click',()=>{
    prepare();const c=document.createElement('canvas'),name=fileName('png');
    R.draw(c,model,lastStage,Math.round(model.width*300/25.4),null,null);
    c.toBlob(async b=>{
      if(!b){give(null,name);return;}
      try{give(await EditionExport.printDensity(b),name);}catch{notify('The print PNG could not be encoded. Please try again.');}
    },'image/png');
  });
  $('png').title='Download the full finished colour print at 300 pixels per inch at the selected sheet size';
  $('svg').title='Download the finished three-pen proof as physical SVG paths';
  const dialog=$('dialog');
  function info(title,paragraphs){
    $('dialog-title').textContent=title;$('dialog-body').replaceChildren();
    for(const text of paragraphs){const p=document.createElement('p');p.textContent=text;$('dialog-body').append(p);}
    dialog.showModal();
  }
  document.querySelectorAll('[data-note]').forEach(b=>b.addEventListener('click',()=>{const [t,d]=notes[b.dataset.note];info(t,[d]);}));
  $('guide').addEventListener('click',()=>info('Colour-field workflow',[
    'Use the Build stage selector or the arrows under the artwork to replay the construction. Each stage links to the corresponding passage in Dan Catt’s 7VV1N5 film.',
    'Start with a tile and two colour families. The field uses 180 fine columns and a sparse overprint of 40 coarse columns. Each cell samples two colours at its midpoint, using flipped or offset 16 × 16 maps. Opposite quarter-circles reveal a separately generated field.',
    'The agents turn towards a centre of mass and avoid nearby agents. Their sampled positions and headings place rectangles. Adjust the stamp interval to compare every 40th, 10th, 5th or every position. Grit is scattered around every seventh origin. The diagnostic stage exposes the paths.',
    'A matching pair or wall joins independent seeds edge to edge. Click the artwork or press Z to inspect a detail. Zoom and the construction stages are for inspection. Both exports use the complete finished sheet.',
    'Save PNG keeps digital grain. Pen proof translates the finished colours to three inks and bare paper. Export pen SVG, then import at actual size in SVG Plotter. Rotate landscape A4 through 90° for a portrait T-A4 bed.',
    'The studio uses original palette studies and a newly written simulation. Uploaded pictures are reduced to 16 × 16 colours in this browser. The original ribbon studio is available at the foot of the page.'
  ]));
  $('close').addEventListener('click',()=>dialog.close());
  for(const preset of presets){
    const btn=document.createElement('button');btn.className='study';const c=document.createElement('canvas'),desc=document.createElement('span'),b=document.createElement('b'),s=document.createElement('small');
    b.textContent=preset.name;s.textContent='#'+preset.cfg.seed;desc.append(b,s);btn.append(c,desc);$('studies').append(btn);
    const study=E.compose(preset.cfg);R.draw(c,study,lastStage,110,null,null);
    btn.addEventListener('click',()=>{
      cfg=E.settings(preset.cfg);
      mode='colour';stage=lastStage;zoom=null;sync();save();schedule();notify('Loaded '+preset.name+(uploads.field.length||uploads.corner.length?' with your sampled maps.':'.'));
    });
  }
  sync();refresh();
  new ResizeObserver(()=>{if(model)schedule(false);}).observe($('art').parentElement);
})();
