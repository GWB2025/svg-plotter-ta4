const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyseImage, cellMean, makePlot, exportSvg, paperSize, penWidth } = require('./plot.js');

function source(rows, alpha = 255) {
  const rgba = Uint8ClampedArray.from(rows.flatMap(row => row.flatMap(v => [v, v, v, alpha])));
  return analyseImage(rows[0].length, rows.length, rgba);
}
const base = { width: 20, height: 12, margin: 2, spacing: 2, contrast: 1,
  highlight: 0.06, glyph: 'e', pen: 0.25, autoLevels: false };

test('samples area averages, including fractional source pixels', () => {
  const im = source([[0, 100], [200, 255]]);
  assert.equal(cellMean(im, 0, 0, 2, 2), 138.75);
  assert.equal(cellMean(im, 0.5, 0, 1.5, 1), 50);
});
test('transparent and white areas leave blank paper', () => {
  for (const im of [source([[0]], 0), source([[255]])]) {
    assert.equal(makePlot(im, base).marks.length, 0);
  }
});
test('darker cells produce larger glyphs and highlights disappear', () => {
  const p = makePlot(source([[0, 140, 252]]), { ...base, width: 10, height: 6 });
  assert.equal(p.marks.length, 2);
  assert.ok(p.marks[0].size > p.marks[1].size);
});
test('preserves image proportions, centres it and keeps ink inside margins', () => {
  const p = makePlot(source([[0, 0, 0, 0], [0, 0, 0, 0]]), {...base, height: 20});
  assert.equal(p.frame.width / p.frame.height, 2);
  assert.equal(p.frame.y, 6);
  for (const mark of p.marks) {
    assert.ok(mark.x - mark.size / 2 - base.pen / 2 >= base.margin);
    assert.ok(mark.y + mark.size / 2 + base.pen / 2 <= 20 - base.margin);
  }
});
test('reverses alternate rows to shorten pen-up travel', () => {
  const p = makePlot(source([[0, 0], [0, 0]]), {...base, width: 8, height: 8});
  assert.deepEqual(p.marks.map(m => [m.x, m.y]), [[3,3],[5,3],[5,5],[3,5]]);
});
test('exports physical dimensions and separate open pen strokes', () => {
  const p = makePlot(source([[0]]), base);
  const svg = exportSvg(p);
  assert.match(svg, /width="20mm" height="12mm" viewBox="0 0 20 12"/);
  assert.match(svg, /fill="none"/);
  assert.ok(!/<(?:text|image|use|rect)\b/.test(svg));
  assert.equal((svg.match(/M[\d.-]/g) || []).length, p.marks.length);
  assert.ok(p.lengthMm > 0);
});
test('handles very narrow images and every available mark', () => {
  const im = source([Array(120).fill(0)]);
  for (const glyph of ['e','s','o']) {
    const p = makePlot(im, {...base, glyph});
    assert.ok(p.marks.every(m => Number.isFinite(m.size)));
    assert.doesNotMatch(exportSvg(p), /NaN|Infinity/);
  }
});
test('paper presets use millimetres in either orientation', () => {
  assert.deepEqual(paperSize('a6', 'landscape'), [148,105]);
  assert.deepEqual(paperSize('a4', 'portrait'), [210,297]);
  assert.deepEqual(paperSize('card', 'portrait'), [55,85]);
});
test('dense exports report the imported sampling budget and file size', () => {
  const p = makePlot(source([[0]]), { ...base, width: 297, height: 210, spacing: 0.9 });
  assert.ok(p.importPoints > 250000);
  assert.match(p.limitReason, /spacing/i);
});

test('millimetre offsets translate the source frame, glyphs and exported vertices together', () => {
  const image = source([[0,80],[125,200]]);
  const centred = makePlot(image, base);
  const moved = makePlot(image, {...base, offsetX: -1.25, offsetY: 0.75});
  assert.equal(moved.frame.x, centred.frame.x - 1.25);
  assert.equal(moved.frame.y, centred.frame.y + 0.75);
  assert.deepEqual(moved.marks, centred.marks.map(m => ({...m, x: m.x - 1.25, y: m.y + 0.75})));
  assert.equal(moved.lengthMm, centred.lengthMm);
  const coordinates = p => [...exportSvg(p).matchAll(/(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/g)]
    .map(m => [Number(m[1]), Number(m[2])]);
  const original = coordinates(centred);
  const actual = coordinates(moved);
  assert.ok(original.length > 0);
  assert.equal(actual.length, original.length);
  actual.forEach(([x,y], i) => {
    assert.ok(Math.abs(x-original[i][0]+1.25) < 0.011);
    assert.ok(Math.abs(y-original[i][1]-0.75) < 0.011);
  });
});

test('large nudges stop the complete source frame at each edge of the paper', () => {
  const image = source([[0, 0]]);
  for (const direction of [-1, 1]) {
    const p = makePlot(image, {...base, offsetX: direction*100, offsetY: direction*100});
    assert.equal(p.frame.x, direction < 0 ? 0 : p.width - p.frame.width);
    assert.equal(p.frame.y, direction < 0 ? 0 : p.height - p.frame.height);
    assert.equal(p.offsetX, p.frame.x - (p.width-p.frame.width)/2);
    assert.equal(p.offsetY, p.frame.y - (p.height-p.frame.height)/2);
  }
});

test('centring one axis preserves the other and centring both restores the original export', () => {
  const image = source([[0,20],[40,80]]);
  const original = makePlot(image, base);
  const moved = makePlot(image, {...base, offsetX: 1.5, offsetY: -1.25});
  const h = makePlot(image, {...base, offsetX: 0, offsetY: moved.offsetY});
  const v = makePlot(image, {...base, offsetX: moved.offsetX, offsetY: 0});
  assert.equal(h.frame.x, original.frame.x);
  assert.equal(h.frame.y, moved.frame.y);
  assert.equal(v.frame.x, moved.frame.x);
  assert.equal(v.frame.y, original.frame.y);
  assert.equal(exportSvg(makePlot(image, {...base, offsetX:0, offsetY:0})), exportSvg(original));
});

test('fountain-pen grades resolve to their nominal widths for preview and SVG', () => {
  const grades = { EF: 0.36, F: 0.46, M: 0.56, B: 0.675 };
  for (const [grade, nominal] of Object.entries(grades)) {
    const pen = penWidth(grade);
    assert.equal(pen, nominal);
    const plot = makePlot(source([[0]]), {...base, pen});
    assert.equal(plot.pen, nominal);
    assert.ok(exportSvg(plot).includes('stroke-width="' + nominal + '"'));
  }
});

test('a measured line overrides its nib grade and clearing it restores the estimate', () => {
  assert.equal(penWidth('EF', '0.31'), 0.31);
  assert.equal(penWidth('EF', ''), 0.36);
  assert.equal(penWidth('EF', '0'), null);
  assert.equal(penWidth('EF', '-1'), null);
  assert.equal(penWidth('EF', 'invalid'), null);
  assert.equal(penWidth('EF', 'Infinity'), null);
  assert.equal(penWidth('EF', '0.001'), null);
});

test('existing millimetre presets ignore fountain-pen calibration', () => {
  for (const size of ['0.2','0.25','0.3','0.45','0.5','0.7']) {
    assert.equal(penWidth(size, '0.31'), Number(size));
  }
  assert.equal(penWidth('unknown'), null);
});

const postcard = { ...base, width: 148, height: 105, margin: 6 };
test('an empty or hidden caption preserves the image-only export and its position', () => {
  const image = source([[0,80],[100,255]]);
  const settings = {...postcard, offsetY: 3};
  const original = exportSvg(makePlot(image, settings));
  for (const caption of ['', ' \n ']) {
    const plot = makePlot(image, {...settings, caption});
    assert.equal(plot.caption.paths.length, 0);
    assert.equal(exportSvg(plot), original);
  }
});

test('a caption adds open strokes below the picture, including to a white image', () => {
  const image = source([[255]]);
  const plot = makePlot(image, {...postcard, caption: 'Tom & Gordon — 2026'});
  assert.equal(plot.marks.length, 0);
  assert.ok(plot.caption.paths.length > 10);
  assert.ok(plot.lengthMm > 0 && plot.importPoints > 0);
  assert.equal(plot.limitReason, '');
  const pts = plot.caption.paths.flat();
  assert.ok(Math.min(...pts.map(p=>p[1])) - plot.pen/2 > plot.frame.y + plot.frame.height);
  const xs = pts.map(p=>p[0]);
  assert.ok(Math.abs((Math.min(...xs)+Math.max(...xs))/2 - plot.width/2) < 0.02);
  const svg = exportSvg(plot);
  assert.match(svg, /id="caption"/);
  assert.doesNotMatch(svg, /<text\b/);
  assert.equal((svg.match(/M[\d.-]/g)||[]).length, plot.caption.paths.length);
});

test('wrapping and explicit line breaks fit a narrow sheet, including at extreme nudges', () => {
  const settings = {...base, width:55, height:85, margin:6, pen:0.36};
  const image = source([[0],[80],[0]]);
  const cap = 'Gordon’s postcard\nOn the river at Oxford';
  const centre = makePlot(image, {...settings, caption: cap});
  assert.equal(centre.caption.error, '');
  assert.ok(centre.caption.lines.length >= 3);
  for (const direction of [-1,1]) {
    const p = makePlot(image,{...settings,caption:cap,offsetX:direction*999,offsetY:direction*999});
    p.caption.paths.forEach((stroke, i) => stroke.forEach(([x,y], j) => {
      assert.ok(x >= p.pen/2-1e-6 && x <= p.width-p.pen/2+1e-6);
      assert.ok(y >= p.pen/2-1e-6 && y <= p.height-p.pen/2+1e-6);
      assert.ok(Math.abs(x-centre.caption.paths[i][j][0]-p.offsetX) < 1e-6);
      assert.ok(Math.abs(y-centre.caption.paths[i][j][1]-p.offsetY) < 1e-6);
    }));
  }
});

test('caption errors are explicit and prevent incomplete exports', () => {
  for (const caption of ['Hello 🐈', 'extra lines\n'.repeat(30)]) {
    const p = makePlot(source([[0]]), {...postcard, caption});
    assert.ok(p.caption.error);
    assert.equal(p.limitReason, p.caption.error);
    assert.throws(() => exportSvg(p));
  }
});
