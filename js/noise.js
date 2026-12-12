// The noise field: two independent tiles of random grain, one for the
// figure and one for the ground. A still frame of either is indistinguishable
// from the other. Only the way they move tells them apart.

const S = 512, M = S - 1;

let seed = 0x9e3779b9;
const rand = () => {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};

function tile(grain) {
  const a = new Uint8Array(S * S);
  for (let i = 0; i < a.length; i++) {
    a[i] = grain === 'binary' ? (rand() < 0.5 ? 0 : 255) : (rand() * 256) | 0;
  }
  return a;
}

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// Uint32 lookup from grey value to an ABGR pixel between two colours.
export function ramp(dark, light) {
  const a = hex(dark), b = hex(light), lut = new Uint32Array(256);
  for (let v = 0; v < 256; v++) {
    const t = v / 255, c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
    lut[v] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  }
  return lut;
}

export class Field {
  constructor(grain = 'binary') {
    this.grain = grain;
    this.fig = tile(grain);
    this.gnd = tile(grain);
    this.f = { x: 0, y: 0 };   // figure texture offset (cells)
    this.g = { x: 0, y: 0 };   // ground texture offset (cells)
    this.clock = 0;
  }

  setGrain(grain) {
    if (grain === this.grain) return;
    this.grain = grain;
    this.fig = tile(grain);
    this.gnd = tile(grain);
  }

  // motion: 'opposite' | 'still' | 'twinkle'; axis: 'v' | 'h'; speed in cells/s
  step(dt, motion, axis, speed) {
    const d = speed * dt, k = axis === 'v' ? 'y' : 'x';
    if (motion === 'opposite') { this.f[k] -= d; this.g[k] += d; }
    else if (motion === 'still') { this.f[k] -= d; }
    else {
      // Twinkle: jump the figure to a fresh patch of noise; the ground holds.
      this.clock += dt * speed / 4;
      if (this.clock >= 1) {
        this.clock %= 1;
        this.f.x = rand() * S; this.f.y = rand() * S;
      }
    }
  }

  // Write one frame into a Uint32 pixel view. carry shifts the figure's
  // texture with a moving mask, so the grain rides along with the shape.
  paint(px, mask, W, H, carry, lut, figLut) {
    const fig = this.fig, gnd = this.gnd;
    const fx = Math.floor(this.f.x) + carry.x, fy = Math.floor(this.f.y) + carry.y;
    const gx = Math.floor(this.g.x), gy = Math.floor(this.g.y);
    for (let y = 0, k = 0; y < H; y++) {
      const rf = ((y - fy) & M) * S, rg = ((y - gy) & M) * S;
      for (let x = 0; x < W; x++, k++) {
        px[k] = mask[k]
          ? figLut[fig[rf + ((x - fx) & M)]]
          : lut[gnd[rg + ((x - gx) & M)]];
      }
    }
  }
}
