// A stationary image mustn't identify the figure. Hash an integer position
// into a star, including its sub-cell jitter, size and energy. The silhouette
// selects only a moving coordinate system, never a different style of star.
function star(x, y, plane) {
  let n = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ Math.imul(plane, 0x598cd327);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export class Glow {
  // Keep the density and rate of motion proportional to the displayed shape.
  resize(w, h) {
    this.cell = Math.max(1.45, Math.min(w, h) / 255, Math.sqrt((w * h) / 260000));
    this.W = Math.ceil(w / this.cell);
    this.H = Math.ceil(h / this.cell);
    this.samples = new Float32Array(this.W * this.H * 6);
    this.x = new Int32Array(5);
    this.y = new Int32Array(5);
  }

  draw(scene, layer, t, rgb, matched = false) {
    const { W, H, x, y, cell, samples } = this;
    const { width, height } = scene;
    // Opposing motion is clear even for a stationary mask. The slight change
    // of direction in depth helps separate the layers at a crossing.
    for (let p = 0; p <= 4; p++) {
      x[p] = Math.round(t * (p ? -28 - 6 * p : 31));
      y[p] = Math.round(t * (p ? (p - 2) * 5 : -4));
    }
    let k = 0;
    for (let j = 0; j < H; j++) {
      const v = ((j + 0.5) * cell) / height - 0.5;
      const fy = Math.min(1, Math.max(0, (0.5 - Math.abs(v)) * 10));
      const shift = 0.46 + 0.34 * v + 0.075 * Math.sin(v * 8);
      for (let i = 0; i < W; i++) {
        const p = matched ? 0 : layer.buf[j * W + i];
        const bits = star(i - x[p], j - y[p], p);
        if ((bits & 255) > 92) continue;
        const u = ((i + 0.5) * cell) / width - 0.5;
        const border = Math.max(0, (0.5 - Math.abs(u)) * 9);
        const edge = fy * Math.min(1, border) * Math.max(0, Math.min(1, 2.55 - 6.5 * (u * u + v * v)));
        const light = (bits >>> 24) / 255;
        const hue = shift + u * 1.17 + (((bits >>> 8) & 255) / 255 - 0.5) * 0.25;
        const c = Math.max(0, Math.min(255, (hue * 255) | 0)) * 3;
        const energy = edge * (0.34 + 1.45 * light * light);
        samples[k++] = (i + ((bits >>> 8) & 255) / 256) * cell - width / 2;
        samples[k++] = (j + ((bits >>> 16) & 255) / 256) * cell - height / 2;
        samples[k++] = (0.06 + rgb[c]) * energy;
        samples[k++] = (0.06 + rgb[c + 1]) * energy;
        samples[k++] = (0.06 + rgb[c + 2]) * energy;
        samples[k++] = cell * (0.43 + 0.43 * light);
      }
    }
    scene.render(samples.subarray(0, k), width, height, true);
  }
}
