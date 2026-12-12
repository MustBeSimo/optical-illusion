import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Field, grainPalette } from '../js/noise.js';
import { Sculpture, palettes, gradient } from '../js/particles.js';
import { Detector } from '../js/detector.js';
import { Challenge } from '../js/challenge.js';

const w = 117,
  h = 87,
  n = w * h;
const lut = grainPalette(gradient(palettes[0][2]), 'binary');
function setup() {
  const field = new Field();
  field.resize(w, h);
  const pixels = new Uint32Array(n),
    mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = i % w > 25 && i % w < 90 ? 4 : 0;
  return { field, pixels, mask };
}

test('no pixel depends on the silhouette when speeds match, including after running with a gap', () => {
  const { field, pixels, mask } = setup(),
    blank = new Uint8Array(n),
    reference = new Uint32Array(n);
  const detector = new Detector();
  const dt = 1 / 59;
  field.step(3, 'depth', 'v', 80);
  for (const flow of ['depth', 'opposite', 'orbit', 'still']) {
    for (let j = 0; j < 12; j++) {
      field.step(dt, flow, 'h', 0);
      mask.fill(j % 5, j * 25, j * 50);
      field.paint(pixels, mask, lut, false, true);
      field.paint(reference, blank, lut, false, false);
      assert.deepEqual(pixels, reference);
      const trace = detector.draw(pixels, w, field.x[0], field.y[0], dt);
      assert.ok(!trace.some(Boolean));
    }
  }
});

test('depth drift ranges from a 55% gap to the full requested gap', () => {
  const { field } = setup();
  field.step(1, 'depth', 'v', 80);
  assert.deepEqual(Array.from(field.y).map(Math.round), [40, -4, -16, -28, -40]);
  field.step(1, 'opposite', 'h', 20);
  assert.deepEqual(Array.from(field.x), [40, 20, 20, 20, 20]);
  field.step(1, 'still', 'h', 45);
  assert.deepEqual(Array.from(field.x), [40, -25, -25, -25, -25]);
});

test('the detector finds the moving interior from frame differences, leaving the moving background dark', () => {
  for (const flow of ['depth', 'opposite', 'orbit', 'still', 'twinkle']) {
    const { field, pixels, mask } = setup(),
      detector = new Detector();
    const dt = 1 / 60;
    for (let j = 0; j < 20; j++) {
      field.step(dt, flow, 'v', 80);
      field.paint(pixels, mask, lut, false, false);
      detector.draw(pixels, w, field.x[0], field.y[0], dt);
    }
    let found = 0;
    detector.trace.forEach((v, i) => {
      if (i % w < 20 || i % w > 96) assert.equal(v, 0);
      if (v > 0.05) found++;
    });
    assert.ok(found > n * 0.25, flow);
  }
});

test('a frozen frame repeats exactly, stepping advances and X-ray highlights only the figure', () => {
  const { field, pixels, mask } = setup(),
    snapshot = new Uint32Array(n);
  field.paint(snapshot, mask, lut, false, false);
  field.paint(pixels, mask, lut, false, false);
  assert.deepEqual(pixels, snapshot);
  field.paint(pixels, mask, lut, true, false);
  // X-ray dims the ground and gives only the foreground a bright violet tint.
  pixels.forEach((c, i) => assert.equal(((c >>> 16) & 255) > 200, !!mask[i]));
  field.paint(pixels, mask, lut, false, false);
  assert.deepEqual(pixels, snapshot);
  field.step(1 / 30, 'depth', 'h', 80);
  field.paint(pixels, mask, lut, false, false);
  assert.notDeepEqual(pixels, snapshot);
});

test('every projected sculpture fits the frame and has distinct depths after rotation', () => {
  const scene = Object.create(Sculpture.prototype);
  scene.width = 800;
  scene.height = 540;
  const layer = { W: 400, H: 270, buf: new Uint8Array(400 * 270) };
  for (const name of ['knot', 'butterfly', 'strip', 'cube']) {
    scene.select(name);
    for (const t of [0, 1.3, 5.1]) {
      scene.yaw = t * 0.5;
      scene.pitch = t * 0.3;
      scene.project(t);
      assert.ok(scene.xyz.every(Number.isFinite));
      const buffer = scene.mask(layer);
      assert.ok(new Set(buffer).size >= 3, name);
      assert.ok(!buffer.slice(0, 400).some(Boolean));
      assert.ok(!buffer.slice(-400).some(Boolean));
    }
  }
});

test('the challenge has eight rounds and adapts on both correct and incorrect answers', () => {
  const c = new Challenge(),
    buf = new Uint8Array(n);
  const gap = c.gap;
  c.mask({ W: w, H: h, buf });
  assert.equal(buf[Math.floor(h / 2) * w + Math.floor(w * 0.25)], c.side ? 0 : 4);
  c.answer(c.side);
  assert.ok(c.gap < gap);
  const smaller = c.gap;
  c.answer(1 - c.side);
  assert.ok(c.gap > smaller);
  for (let i = 0; i < 6; i++) c.answer(c.side);
  assert.ok(c.done);
  assert.equal(c.score, 7);
  c.answer(c.side);
  assert.equal(c.score, 7);
  assert.equal(c.mask({ W: w, H: h, buf }).some(Boolean), false);
});
