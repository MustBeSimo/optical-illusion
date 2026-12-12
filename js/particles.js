// A small additive point renderer. Projection stays on the CPU so the noise
// compositor and the graphics backends can all use the same view.
import { buildShape, randomSequence, stride } from './shapes.js';

const { sin, cos, max, min, round } = Math;

export const palettes = [
  [
    'prism',
    'Prism',
    ['#55ffbf', '#00e7ff', '#168eff', '#814eff', '#ff4afd', '#ff527e', '#ff9d41', '#ffe991'],
  ],
  ['ice', 'Glacier', ['#6454ff', '#2080ff', '#1beaff', '#9dffe4']],
  ['ember', 'Ember', ['#a230ff', '#ff1b68', '#ff6232', '#ffd366']],
  ['aurora', 'Aurora', ['#2237ff', '#04d497', '#86fa46', '#fff669']],
  ['paper', 'Pearl', ['#af8976', '#eac7a4', '#fff3d2', '#fffdf7']],
  ['mono', 'Silver', ['#aaaab5', '#ffffff']],
];

export function gradient(colours) {
  const rgb = colours.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const table = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const k = ((rgb.length - 1) * i) / 255,
      a = Math.min(k | 0, rgb.length - 2);
    for (let c = 0; c < 3; c++)
      table[i * 3 + c] = (((1 - (k - a)) * rgb[a][c] + (k - a) * rgb[a + 1][c]) / 255) ** 1.65;
  }
  return table;
}

// Position in CSS pixels, RGB intensity, diameter.
const vertex = `
  attribute vec2 position;
  attribute vec3 colour;
  attribute float diameter;
  uniform vec2 viewport;
  uniform float ratio;
  uniform float halo;
  varying vec3 energy;
  varying float stars;
  void main(){
    gl_Position = vec4(position * vec2(2.,-2.) / viewport, 0., 1.);
    gl_PointSize = max(2., diameter * ratio * (halo > 0. ? 10. : halo < 0. ? 5. : 2.6));
    stars = halo < 0. ? 1. : 0.;
    energy = colour * (halo > 0. ? .31 * halo : 1.);
  }`;
const fragment = `
  precision mediump float;
  varying vec3 energy;
  varying float stars;
  void main(){
    vec2 offset = gl_PointCoord - .5;
    float d = dot(offset, offset);
    if(d > .25) discard;
    gl_FragColor = vec4(energy * (stars > 0. ? exp(-70. * d) + .10*exp(-16.*d) : exp(-23.*d)), 1.);
  }`;

function gpu(canvas, preserveDrawingBuffer) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const attributes = ['position', 'colour', 'diameter'].map((name) => gl.getAttribLocation(program, name));
  attributes.forEach((a) => gl.enableVertexAttribArray(a));
  function draw(n, skip) {
    const bytes = 24 * skip;
    gl.vertexAttribPointer(attributes[0], 2, gl.FLOAT, false, bytes, 0);
    gl.vertexAttribPointer(attributes[1], 3, gl.FLOAT, false, bytes, 8);
    gl.vertexAttribPointer(attributes[2], 1, gl.FLOAT, false, bytes, 20);
    gl.drawArrays(gl.POINTS, 0, Math.floor(n / skip));
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const viewport = gl.getUniformLocation(program, 'viewport');
  const ratio = gl.getUniformLocation(program, 'ratio');
  const halo = gl.getUniformLocation(program, 'halo');
  return (data, w, h, stars, haloStep = 5) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.uniform2f(viewport, w, h);
    gl.uniform1f(ratio, canvas.width / w);
    gl.uniform1f(halo, stars ? -1 : 0);
    draw(data.length / 6, 1);
    if (stars) return;
    // Keep the halo energy consistent while thinning out the diffuse pass.
    gl.uniform1f(halo, haloStep / 5);
    draw(data.length / 6, haloStep);
  };
}

// Software fallback for browsers with WebGL disabled. Distribute intensity
// over adjacent pixels so fine strands don't flicker between frames.
function software(canvas) {
  const g = canvas.getContext('2d', { alpha: false });
  let image;
  return (data, w, h) => {
    const W = canvas.width,
      H = canvas.height;
    if (image?.width !== W || image.height !== H) image = g.createImageData(W, H);
    const p = image.data;
    p.fill(0);
    for (let i = 0; i < data.length; i += 6) {
      const x = W * (0.5 + data[i] / w),
        y = H * (0.5 + data[i + 1] / h);
      if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) continue;
      const j = ((y | 0) * W + (x | 0)) * 4,
        dx = x % 1,
        dy = y % 1;
      const light = 440 * ((data[i + 5] * W) / w) ** 1.6;
      for (let c = 0; c < 3; c++) {
        const a = data[i + 2 + c] * light;
        p[j + c] += a * (1 - dx) * (1 - dy);
        p[j + c + 4] += a * dx * (1 - dy);
        p[j + c + 4 * W] += a * (1 - dx) * dy;
        p[j + c + 4 * W + 4] += a * dx * dy;
      }
    }
    g.putImageData(image, 0, 0);
  };
}

export class Sculpture {
  constructor(canvas, preserve = false) {
    this.preserve = preserve;
    this.canvas = canvas;
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      this.init();
      if (this.lastFrame) this.render(...this.lastFrame);
    });
  }

  init() {
    const draw = gpu(this.canvas, this.preserve);
    this.isSoftware = !draw;
    const paint = draw || software(this.canvas);
    this.render = (...args) => {
      this.lastFrame = args;
      paint(...args);
    };
  }

  select(id, compact = false) {
    this.id = id;
    // Keep the thinner edges of the cube and strip more densely sampled.
    this.spacing = compact ? (id === 'knot' || id === 'butterfly' ? 3 : 2) : 1;
    this.points = buildShape(id, this.spacing);
    this.yaw = this.pitch = 0;
    if (!this.points) {
      this.xyz = this.depth = this.data = null;
      return;
    }
    const n = this.points.length / stride;
    this.xyz = new Float32Array(n * 3);
    this.depth = new Float32Array(160 * 160);
    this.data = new Float32Array(n * 6);
  }

  resize(w, h, maxRatio = 2) {
    this.width = w;
    this.height = h;
    const ratio = min(this.isSoftware ? 1 : maxRatio, devicePixelRatio || 1, Math.sqrt(4200000 / (w * h)));
    this.canvas.width = round(w * ratio);
    this.canvas.height = round(h * ratio);
  }

  project(t) {
    const { points: p, xyz, id } = this;
    const cube = id === 'cube',
      wings = id === 'butterfly',
      strip = id === 'strip';
    const yaw = this.yaw + (strip ? t * 0.31 : 0.3 * sin(t * 0.5 + 0.4));
    const pitch = this.pitch + (strip ? 0.93 : cube ? 0.4 : 0.14) + 0.21 * sin(0.68 * t);
    const roll = id === 'knot' ? -0.33 + t * 0.13 : cube ? 0.28 : 0.08 * sin(t);
    const cy = cos(yaw),
      sy = sin(yaw),
      cx = cos(pitch),
      sx = sin(pitch),
      cr = cos(roll),
      sr = sin(roll);
    const cw = cos(t * 0.47 + 0.07),
      sw = sin(t * 0.47 + 0.07),
      cv = cos(t * 0.27 + 0.11),
      sv = sin(t * 0.27 + 0.11);
    const flap = 0.45 - 0.58 * cos(t * 3.9),
      cf = cos(flap),
      sf = sin(flap);
    let left = 2,
      right = -2,
      top = 2,
      bottom = -2;
    for (let i = 0, j = 0; i < p.length; i += stride, j += 3) {
      let x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      if (cube) {
        const w = p[i + 8];
        const w1 = w * cw - x * sw;
        const k = 1.15 / (3.25 - w1 * cv + y * sv);
        x = (x * cw + w * sw) * k;
        y = (y * cv + w1 * sv) * k;
        z *= k;
      } else if (wings) {
        z += Math.abs(x) * sf;
        x *= cf;
      }
      const a = x * cy + z * sy,
        b = z * cy - x * sy;
      const c = y * cx - b * sx,
        depth = b * cx + y * sx;
      const zoom = 4.8 / (4.8 - depth);
      const u = (a * cr - c * sr) * zoom,
        v = (c * cr + a * sr) * zoom;
      xyz[j] = u;
      xyz[j + 1] = v;
      xyz[j + 2] = depth;
      if (p[i + 7] !== -1) {
        left = min(left, u);
        right = max(right, u);
        top = min(top, v);
        bottom = max(bottom, v);
      }
    }
    this.midX = (left + right) / 2;
    this.midY = (top + bottom) / 2;
    this.scale = min(
      (this.width * 0.84) / max(wings ? 2.5 : 1.5, right - left),
      (this.height * 0.84) / max(wings ? 1.98 : 1.45, bottom - top)
    );
  }

  paint(t, rgb) {
    const { points: p, xyz, data, scale, midX, midY } = this;
    // Split the missing samples' intensity between point area and brightness.
    const gain = Math.sqrt(this.spacing);
    const size = max(0.44, min(1.8, scale / 228)) * Math.sqrt(gain);
    const brightness = { knot: 1, strip: 0.56, cube: 0.6, butterfly: 0.67 }[this.id];
    // Coarse depth buffer. Let light through a bundle, but darken a strand
    // passing behind a different one at a crossing.
    const { depth } = this;
    depth.fill(-2);
    for (let i = 0, j = 0; i < p.length; i += stride, j += 3) {
      if (p[i + 7] === -1) continue;
      const cell = ((80 + xyz[j] * 52) | 0) + ((80 + xyz[j + 1] * 52) | 0) * 160;
      depth[cell] = max(depth[cell], xyz[j + 2]);
    }
    for (let i = 0, j = 0, k = 0; i < p.length; i += stride, j += 3, k += 6) {
      const x = xyz[j] - midX,
        y = xyz[j + 1] - midY,
        z = xyz[j + 2];
      const hue = 0.44 + x * 0.4 + y * 0.14 + z * 0.09 + p[i + 6] + 0.065 * sin(t * 0.55 + y * 3);
      const index = min(255, max(0, (hue * 255) | 0)) * 3;
      const wave = 0.5 + 0.5 * cos(p[i + 3] - t * 4.2);
      const cell = ((80 + xyz[j] * 52) | 0) + ((80 + xyz[j + 1] * 52) | 0) * 160;
      const dz = max(0, (depth[cell] ?? -2) - z);
      const visibility = 0.08 + 0.92 / (1 + 14 * dz * dz);
      const energy =
        p[i + 4] * (1.23 + 1.07 * wave * wave * wave) * max(0.38, 1 + z * 0.6) * visibility * brightness * gain;
      data[k] = x * scale;
      data[k + 1] = y * scale;
      for (let c = 0; c < 3; c++) data[k + 2 + c] = rgb[index + c] * energy;
      data[k + 5] = size * p[i + 5] * (1 + 0.21 * z);
    }
    // A step of seven avoids stripes on the reduced 360-point Möbius rings.
    this.render(data, this.width, this.height, false, this.spacing > 1 ? 7 : 5);
  }

  // Silhouettes from the drawing pad, bird, type or local media use the
  // same light renderer. Budget the sampling rate for large dense masks.
  paintMask(layer, t, rgb) {
    const { W, H, buf } = layer;
    const { width: w, height: h } = this;
    const limit = 115000;
    if (!this.samples) this.samples = new Float32Array(limit * 6);
    const data = this.samples;
    let area = 0,
      k = 0;
    for (const m of buf) if (m) area++;
    const step = max(1, area / limit),
      size = max(1, w / W) * Math.sqrt(step);
    let next = 0;
    for (let i = 0; i < buf.length; i++) {
      if (!buf[i]) continue;
      if (next > 0) {
        next--;
        continue;
      }
      next += step - 1;
      const x = i % W,
        y = (i / W) | 0,
        u = x / W,
        v = y / H;
      const jitter = Math.imul(i + 1, 2654435761) >>> 0;
      const edge = !buf[i + 1] || !buf[i - 1] || !buf[i + W] || !buf[i - W];
      const hue = 0.48 + (u - 0.5) * 1.35 + (v - 0.5) * 0.58 + sin(3 * t + 7 * v) * 0.075;
      const c = min(255, max(0, (hue * 255) | 0)) * 3;
      const power = edge ? 1.7 : 0.45 + 0.35 * sin(u * 28 + v * 15 - t * 3) + (0.3 * (jitter % 17)) / 17;
      data[k++] = (u - 0.5) * w + ((jitter % 101) / 101) * size;
      data[k++] = (v - 0.5) * h + (((jitter >>> 12) % 103) / 103) * size;
      data[k++] = rgb[c] * power;
      data[k++] = rgb[c + 1] * power;
      data[k++] = rgb[c + 2] * power;
      data[k++] = size * (0.6 + (jitter % 113) / 120);
    }
    this.data = data.subarray(0, k);
    this.render(this.data, w, h);
  }

  // Rasterise the very same projected samples, omitting loose sparks.
  mask(layer) {
    const { points: p, xyz, scale, midX, midY } = this;
    const { W, H, buf } = layer;
    const s = (scale * W) / this.width;
    buf.fill(0);
    // Points landing on the same cell have identical footprints. Only repaint
    // a footprint when a closer plane wins at its centre.
    if (this.centres?.length !== buf.length) this.centres = new Uint8Array(buf.length);
    const centres = this.centres;
    centres.fill(0);
    const radius = Math.max(1, round(s / 90));
    for (let i = 0, j = 0; i < p.length; i += stride, j += 3) {
      if (p[i + 7] === -1) continue;
      const x = round(W / 2 + (xyz[j] - midX) * s),
        y = round(H / 2 + (xyz[j + 1] - midY) * s);
      if (x < radius || x >= W - radius || y < radius || y >= H - radius) continue;
      const plane = min(4, max(1, Math.floor(3 + xyz[j + 2] * 3.2)));
      const centre = y * W + x;
      if (centres[centre] >= plane) continue;
      centres[centre] = plane;
      for (let dy = -radius; dy <= radius; dy++) {
        const k = (y + dy) * W + x;
        for (let a = k - radius; a <= k + radius; a++) buf[a] = max(buf[a], plane);
      }
    }
    return buf;
  }
}

// Static pinpricks extend the particle field beyond the central sculpture.
export function stardust(canvas, w, h) {
  const rng = randomSequence(),
    ctx = canvas.getContext('2d');
  const d = min(2, devicePixelRatio || 1);
  canvas.width = w * d;
  canvas.height = h * d;
  ctx.scale(d, d);
  for (let i = 0; i < (w * h) / 680; i++) {
    const x = rng() * w,
      y = rng() * h;
    ctx.fillStyle = x < w / 2 ? '#a7c7ff' : '#f1c4f9';
    ctx.globalAlpha = 0.08 + rng() ** 3 * 0.58;
    ctx.beginPath();
    ctx.arc(x, y, 0.29 + rng() ** 4 * 0.86, 0, 2 * Math.PI);
    ctx.fill();
  }
}
