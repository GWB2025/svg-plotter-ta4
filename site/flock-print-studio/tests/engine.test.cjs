const { test } = require('node:test');
const assert = require('node:assert/strict');
const { defaults, normalise, generate, clipSegment, toSVG, pageSizes } = require('../engine.js');

test('clipping retains crossing strokes and excludes outside strokes', () => {
  assert.deepEqual(clipSegment([-5, 2], [12, 2], 10, 8), [[0, 2], [10, 2]]);
  assert.equal(clipSegment([2, -5], [7, -1], 10, 8), null);
  assert.deepEqual(clipSegment([1, 1], [3, 4], 10, 8), [[1, 1], [3, 4]]);
});

test('same seed and settings reconstruct the same artwork', () => {
  const initial = toSVG(generate(defaults));
  assert.equal(toSVG(generate(defaults)), initial);
  assert.notEqual(toSVG(generate({ ...defaults, seed: 19 })), initial);
});

test('palette, paper grain and nib width preserve flock geometry', () => {
  const trails = cfg => generate(cfg).paths.filter(p => p.kind === 'trail').map(p => p.points);
  assert.deepEqual(trails(defaults), trails({ ...defaults, palette: 'lagoon', grain: 0, nib: 0.7 }));
});

test('steering rules independently change trajectories', () => {
  const original = generate(defaults).paths.filter(p => p.kind === 'trail');
  for (const key of ['cohesion', 'alignment', 'separation']) {
    const other = generate({ ...defaults, [key]: 0 }).paths.filter(p => p.kind === 'trail');
    assert.notDeepEqual(original, other, key);
  }
});

test('tonal hatching and grit can be removed independently', () => {
  const both = generate({ ...defaults, grit: 60, hatching: true }).paths;
  assert.ok(both.some(p => p.kind === 'hatch'));
  assert.ok(both.some(p => p.kind === 'grit'));
  const clean = generate({ ...defaults, grit: 0, hatching: false }).paths;
  assert.ok(clean.every(p => p.kind === 'trail'));
  assert.deepEqual(both.filter(p => p.kind === 'trail'), clean);
});

test('all paper sizes, layouts and maximum rotations stay inside the sheet', () => {
  for (const page of Object.keys(pageSizes)) {
    for (const layout of ['pair', 'single', 'triptych']) {
      const model = generate({ ...defaults, page, layout, rotation: -25, count: 18 });
      assert.equal(model.panels.length, { pair: 2, single: 1, triptych: 3 }[layout]);
      assert.ok(model.paths.length > 3);
      for (const path of model.paths) for (const [x, y] of path.points) {
        assert.ok(x > 0 && x < model.width && y > 0 && y < model.height);
      }
    }
  }
});

test('exports named pen layers and physical units with plain strokes', () => {
  const svg = toSVG(generate(defaults));
  assert.match(svg, /width="148mm" height="105mm" viewBox="0 0 148 105"/);
  assert.equal((svg.match(/inkscape:groupmode="layer"/g) || []).length, 3);
  assert.match(svg, /<polyline /);
  assert.doesNotMatch(svg, /<(image|clipPath|filter|rect|use)\b|transform=|NaN|Infinity/);
});

test('limits and invalid persisted values recover predictably', () => {
  const s = normalise({ count: 900, rotation: -300, palette: '<svg>', page: '', seed: 'bad', grain: null });
  assert.ok(s.count < 900);
  assert.equal(s.rotation, -25);
  for (const k of ['palette', 'page', 'seed','grain']) assert.equal(s[k], defaults[k]);
});

test('highest density still fits the plotter import limits', () => {
  for (const layout of ['single','pair','triptych']) {
    const model = generate({ ...defaults, page: 'a4', layout, count: 82, steps: 180, grit: 100 });
    assert.ok(model.stats.samples < 245000, JSON.stringify(model.stats));
    assert.ok(Buffer.byteLength(toSVG(model)) < 8000000);
  }
});

test('seeded palette draw favours the planned palette families', () => {
  const counts = {};
  for (let seed = 0; seed < 40; seed++) {
    const m = generate({ seed, palette: 'weighted', count: 10, steps: 45 });
    counts[m.palette.name] = (counts[m.palette.name] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 5);
  assert.ok(counts['Ochre & ember'] > counts['After dusk']);
});

test('every plotted point and layer in the preview is serialised in the SVG', () => {
  const model = generate({ ...defaults, page: 'a4', count: 82, steps: 180, grit: 100, layout: 'triptych' });
  assert.ok(model.stats.thinned > 0);
  const grouped = [0,1,2].flatMap(ink => model.penPaths.filter(p => p.ink === ink));
  const marks = [...toSVG(model).matchAll(/<polyline points="([^"]+)"/g)];
  assert.equal(marks.length, grouped.length);
  grouped.forEach((p, i) => assert.equal(marks[i][1], p.points.map(([x,y]) => (+x.toFixed(3)) + ',' + (+y.toFixed(3))).join(' ')));
});
