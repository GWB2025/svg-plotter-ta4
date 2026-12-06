import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDots, renderSvg } from './core.mjs';

test('black produces a large dot, grey a smaller dot, and white none', () => {
  const image = { width: 3, height: 1, data: [0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255] };
  const dots = makeDots(image, 3, 1, { spacing: 1, size: 90, contrast: 1, cutoff: 0 });
  assert.equal(dots.length, 2);
  assert.ok(dots[0].r > dots[1].r);
});

test('transparent pixels are composited over white', () => {
  const image = { width: 1, height: 1, data: [0, 0, 0, 0] };
  assert.deepEqual(makeDots(image, 1, 1, { spacing: 1, size: 90, contrast: 1, cutoff: 0 }), []);
});

test('all export modes retain physical dimensions and generate explicit vector paths', () => {
  for (const mode of ['filled', 'outline', 'spiral']) {
    const { svg, distance } = renderSvg([{ x: 3, y: 4, r: 1 }], 148, 105, mode, '#123456', 0.36);
    assert.match(svg, /width="148mm" height="105mm"/);
    assert.match(svg, /<path d="M /);
    assert.doesNotMatch(svg, /<image|<use|NaN/);
    assert.ok(distance > 0);
  }
});

test('small spiral dots use a short pen stroke', () => {
  const { distance } = renderSvg([{ x: 3, y: 4, r: 0.1 }], 10, 10, 'spiral', '#000000', 0.36);
  assert.ok(distance > 0 && distance < 0.36);
});
