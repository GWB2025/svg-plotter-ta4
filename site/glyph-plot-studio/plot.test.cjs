const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyseImage, cellMean, makePlot, exportSvg, paperSize } = require('./plot.js');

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
