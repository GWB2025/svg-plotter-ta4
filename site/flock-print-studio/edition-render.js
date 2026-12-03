(function(root) {
  'use strict';
  const E=root.EditionEngine;
  const stages=[
    ['Tile geometry','Two opposite quarter-circles define the repeat.','0:48',48],
    ['Strip skeleton','The square is divided into narrow columns of unequal rectangular cells.','2:07',127],
    ['Fine colour field','Each of the 180 strips samples two colours per cell from spatial palette maps.','3:28',208],
    ['Coarse overprint','Selected cells from 40 wider columns cover the fine field.','5:28',328],
    ['Corner masks','A second set of coloured strips appears inside the two curved corners.','6:14',374],
    ['Flock paths','Diagnostic view of the simulated agents before their positions become marks.','8:28',508],
    ['Bearing stamps','Selected positions receive rectangles aligned to the agents’ headings.','9:17',557],
    ['Grit & accents','Tiny marks scatter around every seventh origin. Optional axis marks accent the flow.','10:54',654],
    ['Finished print','A final layer of digital grain brings the cell edges and surface together.','14:50',890]
  ];
  const images=new WeakMap();
  function cornerPath(ctx,diagonal,n){
    const r=n/2, rising=diagonal==='rising';
    ctx.beginPath();
    for(const [x,y,start] of (rising?[[n,0,Math.PI/2],[0,n,-Math.PI/2]]:[[0,0,0],[n,n,Math.PI]])){
      ctx.moveTo(x,y);ctx.arc(x,y,r,start,start+Math.PI/2);ctx.closePath();
    }
  }
  function cells(ctx,cols,n,wire,coarse){
    for(const col of cols)for(const cell of col.cells){
      if(coarse&&!cell.visible)continue;
      const x=col.x0*n,y=cell.y0*n,w=(col.x1-col.x0)*n,h=(cell.y1-cell.y0)*n;
      if(wire){ctx.strokeRect(x,y,w,h);continue;}
      if(cell.a===cell.b)ctx.fillStyle=E.hex(cell.a);
      else {
        const grad=ctx.createLinearGradient(x,y,x+(cell.vertical?0:w),y+(cell.vertical?h:0));
        grad.addColorStop(0,E.hex(cell.a));grad.addColorStop(1,E.hex(cell.b));ctx.fillStyle=grad;
      }
      // Extend the undercoat by half a pixel to avoid antialiasing cracks.
      ctx.fillRect(x,y,w+(coarse?0:.55),h+(coarse?0:.55));
    }
  }
  function drawMarks(ctx,tile,n,stage,role){
    for(const m of tile.marks){
      if(stage===6 && m.type!=='stamp')continue;
      ctx.fillStyle=E.hex(m.colours[role]);
      if(m.angle===0){ctx.fillRect((m.x-m.w/2)*n,(m.y-m.h/2)*n,m.w*n,m.h*n);continue;}
      ctx.setTransform(m.cos,m.sin,-m.sin,m.cos,m.x*n,m.y*n);
      ctx.fillRect(-m.w*n/2,-m.h*n/2,m.w*n,m.h*n);ctx.setTransform(1,0,0,1,0,0);
    }
  }
  function addNoise(ctx,n,seed,amount){
    if(!amount)return;
    const image=ctx.getImageData(0,0,n,n),d=image.data,rng=root.FlockEngine.random(seed,9871);
    for(let i=0;i<d.length;i+=4){
      const shift=(rng()-.5)*amount*.76;d[i]+=shift;d[i+1]+=shift;d[i+2]+=shift;
    }
    ctx.putImageData(image,0,0);
  }
  function paintTile(tile,n,stage,grain) {
    const cache=images.get(tile)||new Map(),key=[n,stage,grain].join('/');
    if(cache.has(key))return cache.get(key);
    const c=document.createElement('canvas');c.width=c.height=n;
    const ctx=c.getContext('2d',{willReadFrequently:stage===8});
    ctx.fillStyle='#fcf6e7';ctx.fillRect(0,0,n,n);
    if(stage===0){
      ctx.fillStyle=E.hex(E.families[tile.family[0]].tones[5]);ctx.fillRect(0,0,n,n);
      cornerPath(ctx,tile.diagonal,n);ctx.fillStyle=E.hex(E.families[tile.family[1]].tones[4]);ctx.fill();
    }else if(stage===1){
      ctx.strokeStyle='#494a56';ctx.lineWidth=Math.max(.28,n/1500);
      cells(ctx,tile.regions[0].fine,n,true,false);
    }else{
      const roles=stage>=4?2:1;
      for(let role=0;role<roles;role++){
        ctx.save();if(role){cornerPath(ctx,tile.diagonal,n);ctx.clip();}
        cells(ctx,tile.regions[role].fine,n,false,false);
        if(stage>=3)cells(ctx,tile.regions[role].coarse,n,false,true);
        if(stage>=6)drawMarks(ctx,tile,n,stage,role);
        ctx.restore();
      }
      if(stage===5){
        ctx.fillStyle='rgba(251,249,243,.77)';ctx.fillRect(0,0,n,n);
        for(const [i,track] of tile.tracks.entries()){
          ctx.beginPath();ctx.moveTo(track[0].x*n,track[0].y*n);
          for(const p of track)ctx.lineTo(p.x*n,p.y*n);
          ctx.strokeStyle=i%3===0?'#bc4532':'#292e62';ctx.lineWidth=Math.max(.6,n*.0012);ctx.stroke();
        }
      }
      if(stage===8)addNoise(ctx,n,tile.seed,grain);
    }
    if(cache.size>=3)cache.delete(cache.keys().next().value);
    cache.set(key,c);images.set(tile,cache);return c;
  }
  function regionalCanvas(canvas,model,stage,width,zoom,penPlan){
    canvas.width=width;canvas.height=Math.round(width*model.height/model.width);
    const ctx=canvas.getContext('2d'),scale=width/model.width;
    ctx.scale(scale,canvas.height/model.height);
    ctx.fillStyle='#fffcf4';ctx.fillRect(0,0,model.width,model.height);
    const z=zoom?.scale||1;
    if(z>1){
      ctx.scale(z,z);ctx.translate(-zoom.x*model.width*(1-1/z),-zoom.y*model.height*(1-1/z));
    }
    if(penPlan){
      ctx.lineCap='round';ctx.lineWidth=model.cfg.nib;
      penPlan.pens.forEach((p,i)=>{
        ctx.beginPath();ctx.strokeStyle=p.hex;
        for(const line of penPlan.lines)if(line.ink===i){ctx.moveTo(line.x0,line.y);ctx.lineTo(line.x1,line.y);}
        ctx.stroke();
      });
    }else{
      const n=Math.max(80,Math.min(4400,Math.ceil(model.side*scale*z)));
      model.tiles.forEach((tile,i)=>{
        const p=model.placements[i];
        ctx.drawImage(paintTile(tile,n,stage,model.cfg.grain),p.x,p.y,model.side,model.side);
      });
    }
  }
  root.EditionRender={stages,draw:regionalCanvas,paintTile};
})(globalThis);
