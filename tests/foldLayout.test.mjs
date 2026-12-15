// Checks how screens split around the iPhone Duo fold.
// Needs Node 22.18+ (runs the TypeScript file directly).
import assert from 'node:assert/strict';
import test from 'node:test';

import { foldLayout } from '../src/lib/foldLayout.ts';

// iPhone Duo inner display in landscape is 951 x 669 pt.
const inner = { width: 951, height: 669 };
const across = { kind: 'division', frame: { x: 0, y: 324, width: 951, height: 20 }, occludesContent: false };
const down = { kind: 'division', frame: { x: 465, y: 0, width: 20, height: 669 }, occludesContent: false };

test('no regions, or only camera cutouts, lays out flat', () => {
  assert.deepEqual(foldLayout([], inner), { pose: 'flat' });
  const camera = { kind: 'occlusion', frame: { x: 440, y: 0, width: 70, height: 30 } };
  assert.deepEqual(foldLayout([camera], inner), { pose: 'flat' });
});

test('a fold running across is tabletop: lesson above, controls below', () => {
  const layout = foldLayout([across], inner);
  assert.equal(layout.pose, 'tabletop');
  assert.deepEqual(layout.primary, { x: 0, y: 0, width: 951, height: 324 });
  assert.deepEqual(layout.secondary, { x: 0, y: 344, width: 951, height: 325 });
});

test('a fold running down the middle is book: lesson left, controls right', () => {
  const layout = foldLayout([down], inner);
  assert.equal(layout.pose, 'book');
  assert.deepEqual(layout.primary, { x: 0, y: 0, width: 465, height: 669 });
  assert.deepEqual(layout.secondary, { x: 485, y: 0, width: 466, height: 669 });
});

test('the two halves and the fold always add up to the whole view', () => {
  for (const region of [across, down]) {
    const l = foldLayout([region], inner);
    if (l.pose === 'tabletop') assert.equal(l.primary.height + l.fold.height + l.secondary.height, inner.height);
    if (l.pose === 'book') assert.equal(l.primary.width + l.fold.width + l.secondary.width, inner.width);
  }
});

test('a fold at or past the edge of the view (Split View, sheets) is ignored', () => {
  const atEdge = { kind: 'division', frame: { x: 0, y: 0, width: 469, height: 20 } };
  const outside = { kind: 'division', frame: { x: 0, y: 700, width: 951, height: 20 } };
  assert.deepEqual(foldLayout([atEdge], { width: 469, height: 669 }), { pose: 'flat' });
  assert.deepEqual(foldLayout([outside], inner), { pose: 'flat' });
});

test('an empty fold frame is ignored instead of drawing a zero-size half', () => {
  const empty = { kind: 'division', frame: { x: 0, y: 324, width: 0, height: 0 } };
  assert.deepEqual(foldLayout([empty], inner), { pose: 'flat' });
});
