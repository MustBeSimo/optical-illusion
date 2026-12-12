import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Glow } from '../js/glow.js';
import { gradient, palettes } from '../js/particles.js';

const rgb = gradient(palettes[0][2]);
const field = new Glow();
const scene = {
  width: 640,
  height: 400,
  render(data) {
    this.frame = data.slice();
  },
};
field.resize(scene.width, scene.height);
const layer = { buf: new Uint8Array(field.W * field.H) };
function frame(t, plane, matched = false) {
  layer.buf.fill(plane);
  field.draw(scene, layer, t, rgb, matched);
  return scene.frame;
}

test('matching Glow speeds removes all dependence on the mask, but stars keep moving', () => {
  const blank = frame(2, 0);
  for (let p = 1; p <= 4; p++) assert.deepEqual(frame(2, p, true), blank);
  assert.notDeepEqual(frame(2.1, 3, true), blank);
});

test('Glow has equal coverage and brightness in stills, opposite displacement in motion', () => {
  const reference = frame(0, 0);
  function measure(a) {
    let energy = 0;
    for (let i = 0; i < a.length; i += 6) energy += a[i + 2] + a[i + 3] + a[i + 4];
    return energy;
  }
  for (let p = 0; p <= 4; p++) {
    const a = frame(0, p);
    assert.deepEqual(a, frame(0, p));
    assert.ok(Math.abs(a.length / reference.length - 1) < 0.03);
    assert.ok(Math.abs(measure(a) / measure(reference) - 1) < 0.04);
    const b = frame(1 / 45, p);
    // A single horizontal cell step must carry real stars, including their
    // subpixel offsets and sizes. Counting shifted points catches twinkling.
    const keys = new Set();
    const key = (x, y) => Math.round(x * 32) + 65536 * Math.round(y * 32);
    for (let i = 0; i < b.length; i += 6) keys.add(key(b[i], b[i + 1]));
    let hits = 0;
    for (let i = 0; i < a.length; i += 6)
      if (keys.has(key(a[i] + (p ? -1 : 1) * field.cell, a[i + 1]))) hits++;
    assert.ok(hits / (a.length / 6) > 0.98, 'drift on plane ' + p);
  }
});
