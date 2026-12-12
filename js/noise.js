// Plane zero is the ground. Planes 1–4 run from far to near. Use independent
// samples with the same distribution so a paused frame contains no depth cue.
const PLANES = 5;

export const pixel = (r, g, b) => 0xff000000 | (b << 16) | (g << 8) | r;
export function grainPalette(rgb, grain) {
  const lut = new Uint32Array(256);
  for (let v = 0; v < 256; v++) {
    const c = ((v * 73) % 256) * 3;
    const power = grain === 'binary' ? (v < 135 ? 0 : 1) : v / 255;
    const channel = (k) => 7 + power * (50 + 195 * rgb[c + k]);
    lut[v] = pixel(channel(0), channel(1), channel(2));
  }
  return lut;
}

export class Field {
  constructor() {
    this.x = new Float64Array(PLANES);
    this.y = new Float64Array(PLANES);
    this.start = new Uint32Array(PLANES);
    this.offset = new Int32Array(PLANES);
    this.clock = 0;
    this.angle = 0;
  }

  resize(w, h) {
    // Keep the period at least as large as the viewport to avoid visible repeats.
    this.W = w;
    this.H = h;
    this.size = 2 ** Math.ceil(Math.log2(w));
    this.height = 2 ** Math.ceil(Math.log2(h));
    this.tile = new Uint8Array(this.size * this.height * PLANES);
    for (let i = 0; i < this.tile.length; i++) this.tile[i] = Math.random() * 256;
  }

  step(dt, flow, axis, gap) {
    if (flow === 'twinkle') {
      this.clock += (dt * gap) / 8;
      if (this.clock >= 1) {
        this.clock %= 1;
        this.x.fill(Math.random() * this.size, 1);
        this.y.fill(Math.random() * this.height, 1);
      }
      return;
    }
    // Orbit continuously turns both velocity vectors. Their difference
    // keeps the requested magnitude while the direction sweeps a circle.
    if (flow === 'orbit') this.angle += dt * 1.5;
    const dx = flow === 'orbit' ? Math.cos(this.angle) : Number(axis === 'h');
    const dy = flow === 'orbit' ? Math.sin(this.angle) : Number(axis === 'v');
    const ground = flow === 'still' ? 0 : 40;
    for (let i = 0; i < PLANES; i++) {
      const fraction = !i ? 0 : flow === 'depth' ? 0.4 + i * 0.15 : 1;
      const distance = dt * (ground - gap * fraction);
      this.x[i] += dx * distance;
      this.y[i] += dy * distance;
    }
  }

  paint(px, mask, lut, xray, matched) {
    const { W, H, size, height, tile, start, offset } = this;
    const M = size - 1;
    for (let i = 0; i < PLANES; i++) offset[i] = Math.floor(this.x[i]);
    for (let y = 0, k = 0; y < H; y++) {
      for (let i = 0; i < PLANES; i++) {
        start[i] = (i * height + ((y - Math.floor(this.y[i])) & (height - 1))) * size;
      }
      for (let x = 0; x < W; x++, k++) {
        // When speeds match, use the ground sample everywhere. Even a moving
        // silhouette cannot give itself away by swapping one texture for another.
        const plane = matched ? 0 : mask[k];
        const v = tile[start[plane] + ((x - offset[plane]) & M)];
        if (xray) {
          const light = (lut[v] & 255) / 8;
          px[k] = mask[k] ? pixel(160 + v / 3, 110 + v / 2, 242) : pixel(light, light, light + 18);
        } else px[k] = lut[v];
      }
    }
  }
}
