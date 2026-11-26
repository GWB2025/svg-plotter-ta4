const {test} = require('node:test');
const assert = require('node:assert/strict');
const {dimensions, fits, selection} = require('../assets/page-sizes.js');

test('business cards, portrait cards and named sizes resolve to physical dimensions', () => {
  assert.deepEqual(dimensions({value:'85,54',dataset:{}}), {width:85,height:54});
  assert.deepEqual(dimensions({value:'54,85',dataset:{}}), {width:54,height:85});
  assert.deepEqual(dimensions({value:'page-abc',dataset:{width:'86.5',height:'55.2'}}), {width:86.5,height:55.2});
  assert.equal(dimensions({value:'custom',dataset:{}}), null);
});

test('profile bed restrictions apply to saved and supplied sizes', () => {
  const small={width:80,height:60};
  assert.equal(fits({width:85,height:54},small),false);
  assert.equal(fits({width:54,height:85},small),false);
  assert.equal(fits({width:70,height:50},small),true);
  assert.equal(fits({width:NaN,height:50},small),false);
  assert.equal(fits({width:0,height:50},small),false);
});

test('programmatic page selection resolves saved sizes and falls back to Custom', () => {
  const options=[{value:'85,54',dataset:{}},
    {value:'page-id',dataset:{width:'123.4',height:'98.7'}}];
  assert.equal(selection(options,85,54),'85,54');
  assert.equal(selection(options,123.4,98.7),'page-id');
  assert.equal(selection(options,90,40),'custom');
});
