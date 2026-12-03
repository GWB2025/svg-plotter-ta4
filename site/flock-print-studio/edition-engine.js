/* A tile lives in the unit square. Only sheet placement and the pen plan use mm. */
(function (root) {
  'use strict';
  const { random } = typeof module === 'object' ? require('./engine.js') : root.FlockEngine;
  const families = {
    yellow: { name:'Yellow', pen:'#c9a225', tones:[0x191425,0x3b2b20,0x796018,0xc3a12c,0xe6bb22,0xffda30,0xffe764,0xffed9e] },
    blue: { name:'Blue', pen:'#29468b', tones:[0x050913,0x091328,0x102344,0x193865,0x254d96,0x3968af,0x719eba,0xc1bccc] },
    red: { name:'Red', pen:'#c9363e', tones:[0x220f28,0x451627,0x751e36,0xa12737,0xd3393d,0xf25b4c,0xf18969,0xffc3a2] },
    green: { name:'Green', pen:'#24764d', tones:[0x0d2028,0x163d33,0x205341,0x27744c,0x4c9856,0x78b85d,0xaec86f,0xd7e2a3] },
    magenta: { name:'Magenta', pen:'#ae3b88', tones:[0x221429,0x481d45,0x662350,0x96376e,0xc0418d,0xda66a5,0xf799b9,0xf7c8d7] },
    cyan: { name:'Cyan', pen:'#168f9b', tones:[0x09202d,0x123f4e,0x105767,0x187c8b,0x20a6b0,0x4abfc0,0x88d6ca,0xc1e9da] }
  };
  const sizes={square:[140,140],a6:[148,105],a5:[210,148],a4:[297,210],card:[85,55]};
  const defaults=Object.freeze({seed:4128,field:'yellow',corner:'blue',diagonal:'rising',invert:false,layout:'single',page:'square',overlay:34,stride:10,stamp:'bearing',start:'scattered',centre:'mass',count:55,steps:152,grit:58,spread:52,axis:'seeded',grain:25,nib:0.35,detail:'standard'});
  const options={detail:['quick','standard','fine'],field:Object.keys(families),corner:Object.keys(families),diagonal:['rising','falling'],layout:['single','pair','wall','six'],page:Object.keys(sizes),stride:[1,5,10,40],stamp:['bearing','flat','narrow','wide'],start:['scattered','top','bottom'],centre:['mass','orbit','vertical','horizontal'],axis:['off','seeded','horizontal','vertical']};
  const limits={seed:[0,99999999],overlay:[0,100],count:[12,100],steps:[60,220],grit:[0,100],spread:[0,100],grain:[0,100],nib:[0.15,1.2]};
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  function settings(input={}) {
    const cfg={...defaults};
    for(const [k,v] of Object.entries(options)) {
      const value=k==='stride'?Number(input?.[k]):input?.[k];
      if(v.includes(value)) cfg[k]=value;
    }
    for(const [k,[a,b]] of Object.entries(limits)){
      const v=input?.[k]; if(v==null || v==='' || !Number.isFinite(+v))continue;
      cfg[k]=clamp(k==='nib'?Math.round(v*100)/100:Math.round(v),a,b);
    }
    if(typeof input?.invert==='boolean')cfg.invert=input.invert;
    if(cfg.field===cfg.corner)cfg.corner=cfg.field==='blue'?'yellow':'blue';
    return cfg;
  }
  function mix(a,b,t){
    const u=1-t;
    return (Math.round((a>>16)*u+(b>>16)*t)<<16)|(Math.round(((a>>8)&255)*u+((b>>8)&255)*t)<<8)|Math.round((a&255)*u+(b&255)*t);
  }
  const cache=new Map();
  // Four original spatial studies in each hue. Uploaded pictures can replace a set.
  function makeMaps(family) {
    if(cache.has(family))return cache.get(family);
    const tones=families[family]?.tones || [0x081021,0x34214b,0x6d295b,0x286478,0xcd4f61,0xee9c6e,0x8bc3ae,0xffd596];
    const id=Object.keys(families).indexOf(family)+2;
    const maps=Array.from({length:4},(_,variant)=>{
      const rng=random(1211+id*149,variant+4), phases=Array.from({length:5},()=>rng()*Math.PI*2);
      return Array.from({length:256},(_,i)=>{
        const x=(i%16)/15,y=Math.floor(i/16)/15;
        const a=Math.sin(x*5.3+y*2.8+phases[0]),b=Math.cos(y*6.2-x*2+phases[1]);
        const v=clamp(0.48+(variant-1.5)*0.09+a*.23+b*.19+.11*Math.sin(x*12+y*8+phases[2])+.13*(rng()-.5)+(family==='blue'?-.11:family==='yellow'?.065:0));
        const p=clamp(.5+(v-.5)*1.22)*(tones.length-1),j=Math.floor(p);
        return mix(tones[j],tones[Math.min(tones.length-1,j+1)],p-j);
      });
    });
    cache.set(family,maps);return maps;
  }
  function validMaps(maps){
    if(!Array.isArray(maps))return [];
    return maps.slice(0,4).filter(g=>Array.isArray(g)&&g.length===256&&g.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffff));
  }
  function bank(family,source,rng) {
    const own=validMaps(source),maps=own.length?own:makeMaps(family);
    const accents=makeMaps('accents');
    return Array.from({length:5},(_,i)=>({grid:i===4?accents[Math.floor(rng()*4)]:maps[i%maps.length],fx:rng()<.5,fy:rng()<.5,dx:Math.floor(rng()*16),dy:Math.floor(rng()*16)}));
  }
  function sampleMap(map,x,y){
    const i=clamp(Math.floor(x*16),0,15),j=clamp(Math.floor(y*16),0,15);
    return map.grid[(((map.fy?15-j:j)+map.dy)&15)*16+(((map.fx?15-i:i)+map.dx)&15)];
  }
  function paint(b,x,y,rng) {
    const a=sampleMap(b[Math.floor(rng()*5)],x,y),candidate=sampleMap(b[Math.floor(rng()*5)],x,y);
    return {a,b:rng()<.59?candidate:a,vertical:rng()<.5};
  }
  function columns(n,b,rng,chance) {
    const weights=Array.from({length:n},()=>.28+Math.pow(rng(),1.5)*2);
    const sum=weights.reduce((a,b)=>a+b,0);let x=0;
    return weights.map((w,i)=>{
      const x0=x; x=i===n-1?1:x+w/sum;
      const cells=[];let y=0;
      while(y<1){
        const y0=y;
        y=Math.min(1,y+(n===180?.003:.012)+Math.pow(rng(),2.5)*(n===180?.052:.102));
        const style=paint(b,(x+x0)/2,(y+y0)/2,rng);
        cells.push({y0,y1:y,...style,visible:rng()<chance});
      }
      return {x0,x1:x,cells};
    });
  }
  function inCorner(x,y,diagonal) {
    const a=diagonal==='rising'?1-x:x, b=1-a;
    return a*a+y*y<=.25 || b*b+(1-y)*(1-y)<=.25;
  }
  // Every update uses the previous frame's positions and a single centre of mass.
  function flock(cfg,seed){
    const rng=random(seed,100),phase=rng()*Math.PI*2;
    const agents=Array.from({length:cfg.count},()=>{
      const x=.025+.95*rng(),u=rng(),y=cfg.start==='top'?u*.14:cfg.start==='bottom'?.86+u*.14:u;
      return {x,y,heading:rng()*Math.PI*2,speed:.0035+.0045*rng(),turn:.019+.033*rng(),track:[]};
    });
    for(let step=0;step<cfg.steps;step++){
      let cx=0,cy=0;
      for(const a of agents){cx+=a.x;cy+=a.y;}
      cx/=agents.length;cy/=agents.length;
      const time=phase+step*.025;
      if(cfg.centre==='orbit'){cx=.5+.33*Math.cos(time);cy=.5+.33*Math.sin(time);}
      if(cfg.centre==='horizontal')cx=.5+.4*Math.sin(time);
      if(cfg.centre==='vertical')cy=.5+.4*Math.sin(time);
      const headings=agents.map(a=>{
        const len=Math.hypot(cx-a.x,cy-a.y)||1;
        let dx=(cx-a.x)/len,dy=(cy-a.y)/len;
        for(const b of agents){
          const x=a.x-b.x,y=a.y-b.y,d=x*x+y*y;
          if(d>0 && d<.002){dx+=.032*x/d;dy+=.032*y/d;}
        }
        const target=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(target-a.heading),Math.cos(target-a.heading));
        return a.heading+clamp(delta,-a.turn,a.turn);
      });
      agents.forEach((a,i)=>{
        a.track.push({x:a.x,y:a.y,angle:a.heading});a.heading=headings[i];
        a.x+=Math.cos(a.heading)*a.speed;a.y+=Math.sin(a.heading)*a.speed;
      });
    }
    return agents.map(a=>a.track);
  }
  function createMarks(cfg,seed,tracks,banks){
    const stamps=[],rules=[],grit=[],rng=random(seed,131);
    const axis=cfg.axis==='seeded'?(rng()<.23?(rng()<.5?'horizontal':'vertical'):'off'):cfg.axis;
    function mark(group,type,x,y,w,h,angle,step,r){
      if(x < -w-h || x > 1+w+h || y < -w-h || y > 1+w+h)return;
      group.push({type,x,y,w,h,angle,step,cos:Math.cos(angle),sin:Math.sin(angle),colours:banks.map(b=>sampleMap(b[Math.floor(r()*5)],x,y))});
    }
    tracks.forEach((track,i)=>{
      const blockRng=random(seed,230+i),gritRng=random(seed,700+i),lineRng=random(seed,510+i);
      for(let step=0;step<track.length;step++){
        const p=track[step];
        if(step%cfg.stride===0){
          const w=.003+Math.pow(blockRng(),2)*.029,h=.002+blockRng()*.013;
          const wide=cfg.stamp==='wide',narrow=cfg.stamp==='narrow';
          mark(stamps,'stamp',p.x,p.y,w*(wide?2.5:narrow?.38:1),h*(wide?.55:narrow?1.5:1),cfg.stamp==='flat'?0:p.angle,step,blockRng);
        }
        if(axis!=='off' && step%16===0 && lineRng()<.29)
          mark(rules,'rule',p.x,p.y,.018+.095*lineRng(),.0008+.002*lineRng(),axis==='vertical'?Math.PI/2:0,step,lineRng);
        if(cfg.grit && step%7===0){
          const dots=1+Math.floor(cfg.grit/18);
          for(let j=0;j<dots;j++){
            const r=gritRng()**1.7*cfg.spread*.00068,a=gritRng()*Math.PI*2;
            const d=.0008+.0024*gritRng();
            mark(grit,'grit',p.x+r*Math.cos(a),p.y+r*Math.sin(a),d,d*(.65+.8*gritRng()),0,step,gritRng);
          }
        }
      }
    });
    return [...stamps,...rules,...grit];
  }
  const bins=32;
  function indexMarks(marks) {
    const index=Array.from({length:bins*bins},()=>[]);
    for(const m of marks){
      const w=(Math.abs(m.cos*m.w)+Math.abs(m.sin*m.h))/2,h=(Math.abs(m.sin*m.w)+Math.abs(m.cos*m.h))/2;
      const loX=clamp(Math.floor((m.x-w)*bins),0,bins-1),loY=clamp(Math.floor((m.y-h)*bins),0,bins-1);
      const hiX=clamp(Math.floor((m.x+w)*bins),0,bins-1),hiY=clamp(Math.floor((m.y+h)*bins),0,bins-1);
      for(let j=loY;j<=hiY;j++)for(let i=loX;i<=hiX;i++)index[j*bins+i].push(m);
    }
    return index;
  }
  function makeTile(cfg,seed,diagonal,sources) {
    const family=cfg.invert?[cfg.corner,cfg.field]:[cfg.field,cfg.corner];
    const sourceRoles=cfg.invert?['corner','field']:['field','corner'];
    const banks=family.map((f,i)=>bank(f,sources?.[sourceRoles[i]],random(seed,45+i)));
    const regions=banks.map((b,i)=>({fine:columns(180,b,random(seed,11+i),1),coarse:columns(40,b,random(seed,17+i),cfg.overlay/100)}));
    const tracks=flock(cfg,seed),marks=createMarks(cfg,seed,tracks,banks);
    return {seed,diagonal,family,regions,tracks,marks,index:indexMarks(marks)};
  }
  function compose(input,sources={}) {
    const cfg=settings(input),[width,height]=sizes[cfg.page],nx=cfg.layout==='single'?1:cfg.layout==='six'?3:2,ny=['wall','six'].includes(cfg.layout)?2:1;
    const margin=cfg.page==='square'?0:Math.min(width,height)*.055;
    const side=Math.min((width-2*margin)/nx,(height-2*margin)/ny);
    const tiles=[],placements=[];
    for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
      const seed=(cfg.seed+(row*nx+col)*15485863)%100000000;
      const diag=(row+col)%2===0?cfg.diagonal:(cfg.diagonal==='rising'?'falling':'rising');
      tiles.push(makeTile(cfg,seed,diag,sources));
      placements.push({x:(width-nx*side)/2+col*side,y:(height-ny*side)/2+row*side});
    }
    return {cfg,width,height,side,tiles,placements};
  }
  function interval(list,v,key){
    let a=0,b=list.length-1;
    while(a<b){const mid=(a+b)>>1;if(v<list[mid][key])b=mid;else a=mid+1;}
    return list[a];
  }
  function pointColour(tile,x,y) {
    const region=+inCorner(x,y,tile.diagonal),cellIndex=clamp(Math.floor(x*bins),0,bins-1)+bins*clamp(Math.floor(y*bins),0,bins-1);
    const items=tile.index[cellIndex];
    for(let i=items.length-1;i>=0;i--){
      const m=items[i],dx=x-m.x,dy=y-m.y;
      if(Math.abs(dx*m.cos+dy*m.sin)<=m.w/2 && Math.abs(dy*m.cos-dx*m.sin)<=m.h/2)return m.colours[region];
    }
    const r=tile.regions[region];
    let col=interval(r.coarse,x,'x1'),cell=interval(col.cells,y,'y1');
    if(!cell.visible){col=interval(r.fine,x,'x1');cell=interval(col.cells,y,'y1');}
    const t=cell.vertical?(y-cell.y0)/(cell.y1-cell.y0):(x-col.x0)/(col.x1-col.x0);
    return cell.a===cell.b?cell.a:mix(cell.a,cell.b,clamp(t));
  }
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  function penFor(col,tile,threshold) {
    const r=(col>>16)/255,g=(col>>8&255)/255,b=(col&255)/255;
    const l=.24*r+.59*g+.17*b, chroma=Math.max(r,g,b)-Math.min(r,g,b);
    if(threshold>clamp((1-l)*.8+chroma*.6,0,.97))return -1;
    if(l<.23 && threshold<(0.25-l)*2.7 || chroma<.09 && l<.5)return 2;
    const dr=r-l,dg=g-l,db=b-l;
    const score=f=>{
      const c=parseInt(families[f].pen.slice(1),16),rr=(c>>16)/255,gg=(c>>8&255)/255,bb=(c&255)/255,y=.24*rr+.59*gg+.17*bb;
      return ((rr-y)*dr+(gg-y)*dg+(bb-y)*db)/(Math.hypot(rr-y,gg-y,bb-y)||1);
    };
    return score(tile.family[0])>=score(tile.family[1])?0:1;
  }
  function plot(model){
    const {cfg,side,tiles,placements}=model,inkFamilies=tiles[0].family;
    const pens=[...inkFamilies.map(f=>({name:families[f].name,hex:families[f].pen})),{name:'Carbon',hex:'#272630'}];
    const factor={quick:2.25,standard:1.35,fine:1}[cfg.detail];
    let pitch=Math.max(cfg.nib*1.38*factor,.44*factor,side*side*tiles.length/33000);
    // Regenerate at a coarser physical pitch if the actual stroke plan is too large.
    for(;;){
      const lines=[];let length=0,samples=0;
      for(const [k,tile] of tiles.entries()){
        const p=placements[k],n=Math.max(2,Math.floor((side-cfg.nib)/pitch)),dx=(side-cfg.nib)/n;
        for(let j=0;j<n;j++){
          let last=-1,start=0;
          const y=p.y+cfg.nib/2+(j+.5)*dx;
          for(let i=0;i<=n;i++){
            const ink=i===n?-1:penFor(pointColour(tile,(i+.5)/n,(j+.5)/n),tile,(bayer[(j%4)*4+i%4]+.5)/16);
            if(ink===last)continue;
            if(last!==-1){
              const x0=p.x+cfg.nib/2+(start+.13)*dx,x1=p.x+cfg.nib/2+(i-.13)*dx;
              lines.push({ink:last,x0,x1,y,reverse:j%2===1});
              length+=x1-x0;samples+=Math.ceil((x1-x0)/.2)+2;
            }
            last=ink;start=i;
          }
        }
      }
      if(samples<=238000 && lines.length<=22000)return {lines,length,samples,pens,pitch};
      pitch*=1.16;
    }
  }
  function svg(model,plan){
    const {width,height,cfg}=model, f=v=>Number(v.toFixed(3));
    const body=['<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+width+'mm" height="'+height+'mm" viewBox="0 0 '+width+' '+height+'">','<title>Flock Print Studio · colour-field edition '+cfg.seed+'</title>','<metadata>'+JSON.stringify(cfg)+'</metadata>'];
    plan.pens.forEach((p,i)=>{
      body.push('<g id="pen-'+(i+1)+'" inkscape:groupmode="layer" inkscape:label="'+(i+1)+' '+p.name+'" fill="none" stroke="'+p.hex+'" stroke-width="'+cfg.nib+'" stroke-linecap="round">');
      for(const l of plan.lines)if(l.ink===i)body.push('<polyline points="'+f(l.reverse?l.x1:l.x0)+','+f(l.y)+' '+f(l.reverse?l.x0:l.x1)+','+f(l.y)+'"/>');
      body.push('</g>');
    });
    return body.join('\n')+'\n</svg>';
  }
  const api={families,sizes,defaults,options,limits,settings,makeMaps,validMaps,inCorner,compose,pointColour,plot,svg,hex};
  if(typeof module==='object')module.exports=api;else root.EditionEngine=api;
})(globalThis);
