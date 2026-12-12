import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sculpture, gradient, palettes } from '../js/particles.js';
import { stride } from '../js/shapes.js';

function model(id, compact) {
  const scene = Object.create(Sculpture.prototype);
  scene.width = 390;
  scene.height = 500;
  scene.select(id, compact);
  return scene;
}

test('phone sampling cuts the point count by at least half while preserving the moving silhouettes', () => {
  const W = 255,
    H = 327;
  const layer = () => ({ W, H, buf: new Uint8Array(W * H) });
  const full = layer(),
    phone = layer();
  for (const id of ['knot', 'butterfly', 'strip', 'cube']) {
    const detailed = model(id, false),
      compact = model(id, true);
    assert.ok(compact.points.length <= detailed.points.length / 2, id);
    for (let pose = 0; pose < 8; pose++) {
      for (const scene of [detailed, compact]) {
        scene.yaw = pose * 0.4;
        scene.pitch = pose * 0.12;
        scene.project(pose * 0.3);
        scene.mask(scene === detailed ? full : phone);
      }
      let intersection = 0,
        union = 0;
      for (let i = 0; i < W * H; i++) {
        if (full.buf[i] && phone.buf[i]) intersection++;
        if (full.buf[i] || phone.buf[i]) union++;
      }
      assert.ok(intersection / union > 0.9, id + ' silhouette at pose ' + pose);
    }
    compact.render = (data) => {
      assert.equal(data.length, (compact.points.length / stride) * 6);
      assert.ok(data.every(Number.isFinite), id);
    };
    compact.paint(2.1, gradient(palettes[0][2]));
  }
});

test('a shared mask cell takes the nearest plane and clears between frames', () => {
  const scene = Object.assign(Object.create(Sculpture.prototype), {
    width: 9,
    scale: 1,
    midX: 0,
    midY: 0,
    points: new Float32Array(3 * stride),
    xyz: new Float32Array([0, 0, -0.5, 0, 0, 0.5, 0, 0, 0]),
  });
  const layer = { W: 9, H: 9, buf: new Uint8Array(81) };
  assert.equal(scene.mask(layer).filter((v) => v === 4).length, 9);
  scene.xyz.fill(0);
  assert.equal(scene.mask(layer).filter((v) => v === 3).length, 9);
  scene.xyz.fill(-0.5);
  assert.equal(scene.mask(layer).filter((v) => v === 1).length, 9);
});
