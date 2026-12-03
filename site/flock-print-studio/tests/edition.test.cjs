const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../edition-engine.js');

test('two opposite quarter discs meet the edge midpoints for either diagonal', () => {
  for (const orientation of ['rising','falling']) {
    const rising = orientation === 'rising';
    assert.equal(E.inCorner(0.04, 0.04, orientation), !rising);
    assert.equal(E.inCorner(0.96, 0.04, orientation), rising);
    assert.equal(E.inCorner(0.05, 0.94, orientation), rising);
    assert.equal(E.inCorner(0.5, 0.5, orientation), false);
    assert.equal(E.inCorner(0.5, 0, orientation), true);
  }
});

test('base and corner fields each have 180 complete columns and 40 overlay columns', () => {
  const [tile] = E.compose(E.defaults).tiles;
  for (const region of tile.regions) {
    for (const [columns, count] of [[region.fine,180],[region.coarse,40]]) {
      assert.equal(columns.length,count);
      assert.equal(columns[0].x0,0); assert.equal(columns.at(-1).x1,1);
      columns.forEach((col,i) => {
        assert.ok(col.x1 > col.x0);
        if (i) assert.equal(col.x0,columns[i-1].x1);
        assert.equal(col.cells[0].y0,0); assert.equal(col.cells.at(-1).y1,1);
      });
    }
    assert.ok(region.coarse.some(c=>c.cells.some(r=>r.visible)) && region.coarse.some(c=>c.cells.some(r=>!r.visible)));
  }
});

test('spatial colour maps have 256 samples and actual uploaded colours can supply them', () => {
  const grids = E.makeMaps('yellow');
  assert.equal(grids.length,4); assert.ok(grids.every(m=>m.length===256));
  const rgb=Array.from({length:256},(_,i)=>i*0x010101);
  assert.deepEqual(E.validMaps([rgb]),[rgb]);
  assert.deepEqual(E.validMaps([[1,2]]),[]);
  const standard=E.compose(E.defaults).tiles[0];
  const custom=E.compose(E.defaults,{field:[rgb]}).tiles[0];
  assert.notDeepEqual(standard.regions[0].fine[0].cells,custom.regions[0].fine[0].cells);
});

test('six families form 30 ordered colour pairs, and swap preserves the seeded layout', () => {
  assert.equal(Object.keys(E.families).length,6);
  const a=E.compose(E.defaults).tiles[0];
  const b=E.compose({...E.defaults,invert:true}).tiles[0];
  assert.equal(a.family[0],b.family[1]);
  assert.deepEqual(a.tracks,b.tracks);
  assert.notEqual(E.settings({field:'red',corner:'red'}).field,E.settings({field:'red',corner:'red'}).corner);
});

test('matched plates touch, use unique seeds and have compatible edge colours', () => {
  const model=E.compose({...E.defaults,layout:'wall'});
  assert.equal(new Set(model.tiles.map(t=>t.seed)).size,4);
  const [a,b,c]=model.tiles;
  for(const t of [.1,.3,.7,.9]) {
    assert.equal(E.inCorner(1,t,a.diagonal),E.inCorner(0,t,b.diagonal));
    assert.equal(E.inCorner(t,1,a.diagonal),E.inCorner(t,0,c.diagonal));
  }
  assert.equal(model.placements[0].x+model.side,model.placements[1].x);
});

test('sampling stride changes stamps without moving the flock or background', () => {
  const a=E.compose({...E.defaults,stride:40}).tiles[0], b=E.compose({...E.defaults,stride:5}).tiles[0];
  assert.deepEqual(a.tracks,b.tracks); assert.deepEqual(a.regions[0].fine,b.regions[0].fine);
  assert.ok(b.marks.filter(m=>m.type==='stamp').length>a.marks.filter(m=>m.type==='stamp').length*4);
  assert.ok(a.marks.some(m=>m.type==='grit'));
  assert.ok(a.marks.filter(m=>m.type==='grit').every(m=>m.step%7===0));
  assert.ok(a.marks.filter(m=>m.type==='stamp').every(m=>m.step%40===0));
});

test('reproducible final composition, independent noise, optional grit and axis marks', () => {
  const a=E.compose({...E.defaults,axis:'off',grit:0}).tiles[0];
  const b=E.compose({...E.defaults,axis:'off',grit:0,grain:0}).tiles[0];
  assert.deepEqual(a.marks,b.marks); assert.ok(a.marks.every(m=>m.type==='stamp'));
  const c=E.compose({...E.defaults,axis:'vertical'}).tiles[0];
  assert.ok(c.marks.some(m=>m.type==='rule'));
});

test('plot export fits each stock, preserves layers and respects the importer budget', () => {
  for(const page of Object.keys(E.sizes)){
    const model=E.compose({...E.defaults,page}), plan=E.plot(model), svg=E.svg(model,plan);
    assert.ok(plan.lines.length>20 && plan.samples<=240000);
    assert.match(svg,new RegExp('width="'+model.width+'mm" height="'+model.height+'mm"'));
    assert.doesNotMatch(svg,/<(image|clipPath|filter|rect|use)\b|NaN|Infinity/);
    assert.equal((svg.match(/<polyline /g)||[]).length,plan.lines.length);
    for(const l of plan.lines) assert.ok(l.x0>=0 && l.x1<=model.width && l.y>=0 && l.y<=model.height);
  }
});

test('zero and full coarse coverage keep the fine skeleton and flock identical', () => {
  const a=E.compose({...E.defaults,overlay:0}).tiles[0],b=E.compose({...E.defaults,overlay:100}).tiles[0];
  assert.deepEqual(a.tracks,b.tracks);
  assert.deepEqual(a.regions[1].fine,b.regions[1].fine);
  assert.ok(a.regions.every(r=>r.coarse.every(c=>c.cells.every(cell=>!cell.visible))));
  assert.ok(b.regions.every(r=>r.coarse.every(c=>c.cells.every(cell=>cell.visible))));
});
test('the pen sampler sees the topmost visible angled stamp in each masked region', () => {
  const tile=E.compose({...E.defaults,axis:'off',grit:0}).tiles[0];
  const m=tile.marks.findLast(m=>m.x>0&&m.x<1&&m.y>0&&m.y<1);
  assert.equal(E.pointColour(tile,m.x,m.y),m.colours[+E.inCorner(m.x,m.y,tile.diagonal)]);
});
test('six independent editions join into a three by two wall on A6', () => {
  const m=E.compose({...E.defaults,page:'a6',layout:'six'});
  assert.equal(m.tiles.length,6);
  assert.ok(Math.abs(m.placements[3].y-m.placements[0].y-m.side)<1e-9);
  assert.equal(new Set(m.tiles.map(t=>t.seed)).size,6);
});

test('exported PNG density is 300 ppi, including replacement of an existing density chunk', async()=>{
  const {printDensity}=require('../edition-export.js');
  const src=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X+LkAAAAASUVORK5CYII=','base64')],{type:'image/png'});
  const result=await printDensity(await printDensity(src,96),300),b=Buffer.from(await result.arrayBuffer());
  const at=b.indexOf('pHYs');assert.ok(at>0);assert.equal(b.indexOf('pHYs',at+1),-1);
  assert.equal(b.readUInt32BE(at+4),11811);assert.equal(b.readUInt32BE(at+8),11811);assert.equal(b[at+12],1);
});
test('quick postcard proof reduces lifts while preserving the source edition', () => {
  const a=E.compose({...E.defaults,page:'a6',detail:'quick'}), b=E.compose({...E.defaults,page:'a6',detail:'fine'});
  assert.deepEqual(a.tiles[0].tracks,b.tiles[0].tracks);
  assert.ok(E.plot(a).lines.length < E.plot(b).lines.length*.7);
});
