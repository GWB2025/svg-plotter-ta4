const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let lattice, makeRoutes, outlines, ringFill, generate, svgDocument, defaults;
before(async () => {
  ({ lattice, makeRoutes, outlines, ringFill, generate, svgDocument, defaults } =
    await import('../site/glyph-field-studio/geometry.mjs'));
});

test('a radius-two axial hexagon has 19 sites and only nearest-neighbour edges', () => {
  const grid = lattice(105, 148, 5, 'hex');
  assert.equal(grid.points.length, 19);
  assert.equal(grid.edges.length, 42);
  for (const [a, b] of grid.edges) {
    assert.ok(Math.abs(Math.hypot(a.x-b.x, a.y-b.y) - grid.pitch) < 1e-8);
  }
});

test('full sheets respect the paper margin including the broadest outlines', () => {
  for (const [w,h] of [[105,148],[148,105],[210,297]]) {
    for (const count of [5,11,19]) {
      const {points, pitch} = lattice(w,h,count,'fill');
      const margin = Math.min(w,h)*0.055;
      assert.ok(points.every(({x,y}) => Math.min(x,w-x,y,h-y) >= margin + 0.5*pitch - 1e-8));
    }
  }
});

test('a seed reproduces the route choices and density increases them monotonically', () => {
  const grid = lattice(148,105,11,'fill');
  const low = makeRoutes(grid, '12', 15);
  const high = makeRoutes(grid, '12', 38);
  assert.deepEqual(low, makeRoutes(grid,'12',15));
  assert.deepEqual(low, high.slice(0,low.length));
  assert.notDeepEqual(low, makeRoutes(grid,'13',15));
});

const p = (x,y) => ({x,y});
const segment = [p(10,10),p(20,10)];
test('a single outlined segment is one closed capsule at the requested radius', () => {
  const loops = outlines([segment], 3, 10);
  assert.equal(loops.length, 1);
  const loop = loops[0];
  const area = Math.abs(loop.reduce((sum,a,i) => {
    const b = loop[(i+1)%loop.length];
    return sum + a.x*b.y - b.x*a.y;
  },0)/2);
  assert.ok(Math.abs(area - (60 + 9*Math.PI)) < 0.45);
  for (const a of loop) {
    const x = Math.max(10,Math.min(20,a.x));
    assert.ok(Math.abs(Math.hypot(a.x-x,a.y-10)-3) < 0.035);
  }
});

test('overlaps merge and interior holes survive the union', () => {
  const a=p(10,10), b=p(22,10), c=p(16,20.3923);
  assert.equal(outlines([[a,b],[b,c]], 2, 12).length,1);
  assert.equal(outlines([[a,b],[b,c],[c,a]], 2, 12).length,2);
  assert.equal(outlines([segment,[p(40,40),p(50,40)]], 2, 10).length,2);
});

test('ring arcs only occupy the interior of the outlined capsule', () => {
  const loops = outlines([segment],3,10);
  const centre = p(15,10);
  const arcs = ringFill(loops,centre,1);
  assert.ok(arcs.length >= 6);
  for (const arc of arcs) {
    for (const t of [0.02,0.5,0.98]) {
      const angle = arc.start+(arc.end-arc.start)*t;
      const x = centre.x+arc.r*Math.cos(angle), y = centre.y+arc.r*Math.sin(angle);
      assert.ok(Math.hypot(x-Math.min(20,Math.max(10,x)),y-10) <= 3.01);
    }
  }
});

test('export is reproducible physical-size SVG and only contains the selected pen layers', () => {
  const art = generate(defaults);
  const svg = svgDocument(art,defaults);
  assert.equal(svg,svgDocument(generate(defaults),defaults));
  assert.match(svg,/width="105mm" height="148mm"/);
  assert.match(svg,/id="outlines"/);
  assert.match(svg,/id="routes"/);
  assert.doesNotMatch(svg,/id="points"|<image|<rect/);
  const clean=svgDocument(art,{...defaults,view:'outline'});
  assert.doesNotMatch(clean,/id="routes"/);
  const debug=svgDocument(art,{...defaults,view:'construction'});
  assert.match(debug,/id="points"/);
});

test('a dense A4 construction drawing with rings stays inside SVG Plotter’s import limit', () => {
  const settings={...defaults,paper:'A4',columns:19,links:40,radius:50,rings:true,view:'construction'};
  const art=generate(settings);
  const lengths=art.loops.map(loop=>loop.reduce((sum,a,i)=>{
    const b=loop[(i+1)%loop.length];
    return sum+Math.hypot(a.x-b.x,a.y-b.y);
  },0));
  lengths.push(...art.routes.map(([a,b])=>Math.hypot(a.x-b.x,a.y-b.y)),
    ...art.arcs.map(arc=>arc.r*(arc.end-arc.start)),
    ...art.grid.points.map(()=>2*Math.PI*Math.min(0.42,art.grid.pitch*0.044)));
  assert.ok(art.arcs.length>0);
  const steps=lengths.reduce((sum,length)=>sum+Math.ceil(length*Math.SQRT2/0.2)+1,0);
  assert.ok(steps<250000,'Estimated import points: '+steps);
});

test('new stock sizes are exact and preserve orientation', async () => {
  const {papers}=await import('../site/glyph-field-studio/geometry.mjs');
  for (const [paper,dimensions] of [['business',[55,85]],['bookmark',[50,180]]]) {
    assert.deepEqual(papers[paper],dimensions);
    for (const orientation of ['portrait','landscape']) {
      const s={...defaults,paper,orientation,columns:5};
      const art=generate(s);
      assert.deepEqual([art.w,art.h],orientation==='portrait'?dimensions:[...dimensions].reverse());
      assert.match(svgDocument(art,s),new RegExp('width="'+art.w+'mm" height="'+art.h+'mm"'));
    }
  }
});

test('pen widths are physical and legacy widths remain available', async () => {
  const {penWidth}=await import('../site/glyph-field-studio/geometry.mjs');
  const art=generate(defaults);
  assert.equal(penWidth(defaults,'routes'),0.65);
  for (const [pen,width] of [['EF',0.36],['F',0.46],['M',0.56],['B',0.675],['custom',0.45]]) {
    const s={...defaults,pen,customWidth:0.45,view:'construction'};
    assert.equal(penWidth(s,'outlines'),width);
    assert.equal(penWidth(s,'routes'),width);
    assert.ok([...svgDocument(art,s).matchAll(/stroke-width="([^"]+)"/g)].every(m=>+m[1]===width));
  }
});

test('seeded omission is monotonic and independent of draw order; outlines stay intact', async () => {
  const {svgLayers}=await import('../site/glyph-field-studio/geometry.mjs');
  const s={...defaults,rings:true};
  const art=generate(s);
  const get=(omit,order)=>svgLayers(art,{...s,omit,order});
  const full=get(0,'sequential'), partial=get(45,'sequential'), none=get(100,'sequential');
  assert.deepEqual(full[0],partial[0]);
  assert.deepEqual(full[0],none[0]);
  const paths=layers=>layers.filter(l=>['routes','rings'].includes(l.id)).flatMap(l=>l.paths.map(p=>p.d));
  assert.ok(paths(partial).length>0 && paths(partial).length<paths(full).length);
  assert.deepEqual(paths(none),[]);
  assert.deepEqual(paths(partial).sort(),paths(get(45,'random')).sort());
  assert.deepEqual(paths(partial).sort(),paths(get(45,'interleaved')).sort());
});

test('plot orders are reproducible permutations within each pen layer', async () => {
  const {orderPaths}=await import('../site/glyph-field-studio/geometry.mjs');
  const paths=Array.from({length:12},(_,i)=>i);
  const random=orderPaths(paths,'random','123');
  assert.deepEqual(random,orderPaths(paths,'random','123'));
  assert.notDeepEqual(random,orderPaths(paths,'random','124'));
  assert.notDeepEqual(random,paths);
  assert.deepEqual([...random].sort((a,b)=>a-b),paths);
  assert.deepEqual(orderPaths(paths,'interleaved','123'),[0,2,4,6,8,10,1,3,5,7,9,11]);
  assert.deepEqual(orderPaths(paths,'sequential','123'),paths);
});

test('ring spacing responds to the chosen spacing and physical pen width', () => {
  const s={...defaults,rings:true,pen:'custom',customWidth:1.2,ringSpacing:0.5};
  const a=generate(s);
  assert.ok(a.ringSpacing>=1.35-1e-9);
  const b=generate({...s,ringSpacing:4});
  assert.ok(b.ringSpacing>=4);
  assert.ok(b.arcs.length<a.arcs.length);
});

test('old links retain defaults and new settings round-trip safely', async () => {
  const {readSettings}=await import('../site/glyph-field-studio/geometry.mjs');
  assert.deepEqual(readSettings('#seed=081226'),defaults);
  const s={...defaults,pen:'custom',customWidth:0.43,ringSpacing:1.7,omit:75,order:'random',paper:'bookmark'};
  assert.deepEqual(readSettings('#'+new URLSearchParams(s)),s);
  assert.equal(readSettings('#customWidth=Infinity&omit=-1&order=bad').customWidth,defaults.customWidth);
  assert.equal(readSettings('#customWidth=Infinity&omit=-1&order=bad').omit,defaults.omit);
});

test('plot simulation distinguishes pen-up movement and pen-down drawing', async () => {
  const {makeTimeline,locate}=await import('../site/glyph-field-studio/animation.mjs');
  const plan=makeTimeline([{length:10,start:{x:3,y:4},end:{x:13,y:4}},{length:5,start:{x:13,y:7},end:{x:18,y:7}}]);
  assert.equal(plan.total,23);
  assert.equal(plan.travel,8);
  assert.deepEqual(locate(plan,2.5),{index:0,down:false,fraction:0.5});
  assert.deepEqual(locate(plan,10),{index:0,down:true,fraction:0.5});
  assert.deepEqual(locate(plan,16.5),{index:1,down:false,fraction:0.5});
  assert.deepEqual(locate(plan,23),{index:1,down:true,fraction:1});
  assert.equal(locate(makeTimeline([]),0),null);
});

test('SVG layers and metrics describe only the strokes actually exported', async () => {
  const {svgLayers,plotStats}=await import('../site/glyph-field-studio/geometry.mjs');
  const s={...defaults,omit:100,view:'routes',rings:true,pen:'EF'};
  const art=generate(s);
  const layers=svgLayers(art,s);
  const stats=plotStats(layers);
  const svg=svgDocument(art,s,layers);
  assert.equal(stats.paths,art.loops.length);
  assert.equal((svg.match(/<path /g)||[]).length,stats.paths);
  assert.ok(stats.length>0 && stats.points<250000);
  assert.doesNotMatch(svg,/id="routes"|id="rings"/);
  assert.match(svg,/&quot;omit&quot;:100/);
});

test('dense bookmark and business card drawings remain within the import budget', async () => {
  const {svgLayers,plotStats}=await import('../site/glyph-field-studio/geometry.mjs');
  for (const paper of ['bookmark','business']) for (const orientation of ['portrait','landscape']) {
    const s={...defaults,paper,orientation,columns:19,links:40,radius:50,rings:true,ringSpacing:0.1,pen:'B',view:'construction'};
    const art=generate(s);
    assert.ok(art.loops.length>0);
    const stats=plotStats(svgLayers(art,s));
    assert.ok(stats.points<=250000,paper+' '+orientation+': '+stats.points);
    assert.ok(Buffer.byteLength(svgDocument(art,s))<8*1024*1024);
  }
});

test('studio controls match the script and do not collide with SVG layer IDs', () => {
  const fs=require('node:fs'), path=require('node:path');
  const root=path.join(__dirname,'../site/glyph-field-studio');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const js=fs.readFileSync(path.join(root,'app.mjs'),'utf8');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for (const [,id] of js.matchAll(/byId\('([^']+)'\)/g)) assert.ok(ids.includes(id),'Missing control '+id);
  for (const id of ['outlines','rings','routes','points']) assert.ok(!ids.includes(id),'Layer ID collision: '+id);
  for (const id of ['columns','links','radius','omit','ringSpacing']) {
    assert.ok(ids.includes(id) && ids.includes(id+'-value'),'Slider binding: '+id);
  }
});
