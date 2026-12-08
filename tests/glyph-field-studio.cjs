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
