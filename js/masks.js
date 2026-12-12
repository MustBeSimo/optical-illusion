// Mask sources. Each one paints a white silhouette into a small canvas at
// cell resolution; the layer turns it into a 0/1 buffer. Sources return a
// "carry" offset so the figure's grain can travel with a moving shape.

const ZERO = { x: 0, y: 0 };

export class MaskLayer {
  constructor() {
    this.c = document.createElement('canvas');
    this.g = this.c.getContext('2d', { willReadFrequently: true });
    this.buf = new Uint8Array(1);
    this.W = this.H = 1;
  }
  resize(W, H) {
    this.W = this.c.width = W;
    this.H = this.c.height = H;
    this.buf = new Uint8Array(W * H);
  }
  clear() {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.W, this.H);
  }
  // mode 'alpha' reads coverage; 'luma' thresholds brightness.
  read(mode = 'alpha', threshold = 128, invert = false) {
    const d = this.g.getImageData(0, 0, this.W, this.H).data, b = this.buf;
    for (let i = 0, j = 0; i < b.length; i++, j += 4) {
      const on = mode === 'alpha'
        ? d[j + 3] > 127
        : d[j + 3] > 0 && (d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114) > threshold;
      b[i] = on !== invert ? 1 : 0;
    }
    return b;
  }
}

/* ---------- Bird: flies across, wings flapping ---------- */

function wing(g, s, lift, reach) {
  const ty = -s * 1.05 * lift;
  g.beginPath();
  g.moveTo(-s * 0.22, -s * 0.06);
  g.quadraticCurveTo(-s * 0.3, ty * 0.55, -s * (0.35 + reach), ty);
  g.quadraticCurveTo(s * 0.05, ty * 0.45, s * 0.26, -s * 0.06);
  g.closePath();
  g.fill();
}

export const bird = {
  live: true,
  draw(layer, t) {
    const { g, W, H } = layer, s = H * 0.2;
    const span = W + s * 3, x = ((t * W * 0.09 + W * 0.3 + s * 1.5) % span) - s * 1.5;
    const y = H * 0.5 + Math.sin(t * 0.8) * H * 0.14;
    const flap = Math.sin(t * 6.5);
    layer.clear();
    g.fillStyle = '#fff';
    g.translate(x, y);
    g.rotate(Math.cos(t * 0.8) * 0.12);
    // far wing, body, head, beak, tail, near wing
    wing(g, s * 0.85, flap * 0.8, 0.1);
    g.beginPath(); g.ellipse(0, 0, s * 0.56, s * 0.2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(s * 0.56, -s * 0.09, s * 0.17, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(s * 0.68, -s * 0.15); g.lineTo(s * 0.95, -s * 0.05); g.lineTo(s * 0.68, s * 0.01);
    g.fill();
    g.beginPath();
    g.moveTo(-s * 0.4, -s * 0.06); g.lineTo(-s * 0.98, -s * 0.24);
    g.lineTo(-s * 0.82, s * 0.02); g.lineTo(-s * 0.98, s * 0.26); g.lineTo(-s * 0.4, s * 0.08);
    g.fill();
    wing(g, s, flap, 0.25);
    return { x: Math.round(x), y: Math.round(y) };
  },
  read: l => l.read('alpha'),
};

/* ---------- Text ---------- */

function lines(str) {
  const s = str.trim() || ' ';
  if (s.includes('\n')) return s.split('\n').slice(0, 3);
  const words = s.split(/\s+/);
  if (s.length <= 9 || words.length < 2) return [s];
  let best = [s], diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const d = Math.abs(a.length - b.length);
    if (d < diff) { diff = d; best = [a, b]; }
  }
  return best;
}

export const text = {
  live: false,
  value: 'HELLO',
  font: '"Archivo", system-ui, sans-serif',
  draw(layer) {
    const { g, W, H } = layer, ls = lines(this.value);
    layer.clear();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 100px ${this.font}`;
    const widest = Math.max(...ls.map(l => g.measureText(l).width));
    const size = Math.min((W * 0.86 / widest) * 100, (H * 0.8) / ls.length / 1.05);
    g.font = `900 ${size}px ${this.font}`;
    const lh = size * 1.02, top = H / 2 - (lh * (ls.length - 1)) / 2;
    ls.forEach((l, i) => g.fillText(l, W / 2, top + i * lh + size * 0.04));
    return ZERO;
  },
  read: l => l.read('alpha'),
};

/* ---------- Draw: a persistent sketch at fixed resolution ---------- */

const paper = document.createElement('canvas');
paper.width = 1280; paper.height = 800;
const pg = paper.getContext('2d');

export const sketch = {
  live: false,
  brush: 0.05,
  last: null,
  stroke(u, v, start) {
    const x = u * paper.width, y = v * paper.height;
    pg.strokeStyle = pg.fillStyle = '#fff';
    pg.lineCap = pg.lineJoin = 'round';
    pg.lineWidth = this.brush * paper.height;
    pg.beginPath();
    if (start || !this.last) {
      pg.arc(x, y, pg.lineWidth / 2, 0, Math.PI * 2); pg.fill();
    } else {
      pg.moveTo(this.last.x, this.last.y); pg.lineTo(x, y); pg.stroke();
    }
    this.last = { x, y };
  },
  end() { this.last = null; },
  wipe() { pg.clearRect(0, 0, paper.width, paper.height); },
  empty() {
    const d = pg.getImageData(0, 0, paper.width, paper.height).data;
    for (let i = 3; i < d.length; i += 64) if (d[i]) return false;
    return true;
  },
  draw(layer) {
    layer.clear();
    layer.g.drawImage(paper, 0, 0, layer.W, layer.H);
    return ZERO;
  },
  read: l => l.read('alpha'),
};

/* ---------- Media: an uploaded image or video, thresholded ---------- */

export const media = {
  live: false,
  el: null,
  threshold: 110,
  invert: false,
  load(file, done) {
    if (this.el?.src) URL.revokeObjectURL(this.el.src);
    const url = URL.createObjectURL(file), isVideo = file.type.startsWith('video');
    const el = document.createElement(isVideo ? 'video' : 'img');
    el.src = url;
    if (isVideo) {
      Object.assign(el, { muted: true, loop: true, playsInline: true });
      el.addEventListener('loadeddata', () => { el.play().catch(() => {}); done(el); }, { once: true });
    } else {
      el.addEventListener('load', () => done(el), { once: true });
    }
    el.addEventListener('error', () => done(null), { once: true });
    this.el = el;
    this.live = isVideo;
  },
  draw(layer) {
    const { g, W, H } = layer, el = this.el;
    layer.clear();
    if (!el) return ZERO;
    const iw = el.videoWidth || el.naturalWidth, ih = el.videoHeight || el.naturalHeight;
    if (!iw || !ih) return ZERO;
    const k = Math.max(W / iw, H / ih), w = iw * k, h = ih * k;
    g.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
    return ZERO;
  },
  read(l) { return l.read('luma', this.threshold, this.invert); },
};

export const sources = { bird, text, sketch, media };
