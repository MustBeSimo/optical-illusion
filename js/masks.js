// Flat sources paint a silhouette into a canvas at dot resolution.
// 0 denotes the background and 4 uses the full speed gap.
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
    const d = this.g.getImageData(0, 0, this.W, this.H).data,
      b = this.buf;
    for (let i = 0, j = 0; i < b.length; i++, j += 4) {
      const on =
        mode === 'alpha'
          ? d[j + 3] > 127
          : d[j + 3] > 0 && d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114 > threshold;
      b[i] = d[j + 3] > 0 && on !== invert ? 4 : 0;
    }
    return b;
  }
}

/* ---------- Hummingbird ---------- */

function wing(g, reach, sweep) {
  g.save();
  g.rotate(sweep);
  g.scale(1, reach);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-40, -15, -76, -62, -113, -122);
  g.bezierCurveTo(-45, -107, -16, -57, 10, 0);
  g.fill();
  for (let i = 0; i < 9; i++) {
    const x = -128 + i * 8,
      y = -116 + i * 13;
    g.beginPath();
    g.moveTo(0, -6);
    g.quadraticCurveTo(x * 0.74, y * 0.64, x, y);
    g.quadraticCurveTo(x * 0.86, y * 0.44, 0, 11);
    g.fill();
  }
  g.restore();
}

export const bird = {
  live: true,
  draw(layer, t) {
    const { g, W, H } = layer;
    const s = Math.min(W / 355, H / 310);
    const x = W * 0.52 + Math.sin(t * 0.78) * s * 18;
    const y = H * 0.52 + Math.sin(t * 1.8) * s * 7;
    const flap = Math.sin(t * 7);
    layer.clear();
    g.translate(x, y);
    g.scale(s, s);
    g.rotate(Math.cos(t * 1.8) * 0.045);
    g.fillStyle = '#fff';
    wing(g, 0.49 + 0.36 * flap, 0.45);
    g.beginPath();
    g.moveTo(-45, 40);
    g.bezierCurveTo(-33, -3, 0, -6, 17, -24);
    g.bezierCurveTo(33, -50, 54, -40, 63, -30);
    g.lineTo(139, -43);
    g.lineTo(64, -24);
    g.bezierCurveTo(44, -20, 52, 4, 23, 22);
    g.quadraticCurveTo(2, 38, -32, 46);
    g.lineTo(-101, 115);
    g.lineTo(-82, 75);
    g.lineTo(-128, 98);
    g.closePath();
    g.fill();
    wing(g, 0.42 + 0.6 * flap, -0.08);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(45, -28, 3, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  },
  read: (l) => l.read('alpha'),
};

/* ---------- Text ---------- */

function lines(str) {
  const s = str.trim() || ' ';
  if (s.includes('\n')) return s.split('\n').slice(0, 3);
  const words = s.split(/\s+/);
  if (s.length <= 9 || words.length < 2) return [s];
  let best = [s],
    diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '),
      b = words.slice(i).join(' ');
    const d = Math.abs(a.length - b.length);
    if (d < diff) {
      diff = d;
      best = [a, b];
    }
  }
  return best;
}

export const text = {
  live: false,
  value: 'HELLO',
  font: 'system-ui, sans-serif',
  draw(layer) {
    const { g, W, H } = layer,
      ls = lines(this.value);
    layer.clear();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 100px ${this.font}`;
    const widest = Math.max(...ls.map((l) => g.measureText(l).width));
    const size = Math.min(((W * 0.86) / widest) * 100, (H * 0.8) / ls.length / 1.05);
    g.font = `900 ${size}px ${this.font}`;
    const lh = size * 1.02,
      top = H / 2 - (lh * (ls.length - 1)) / 2;
    ls.forEach((l, i) => g.fillText(l, W / 2, top + i * lh + size * 0.04));
  },
  read: (l) => l.read('alpha'),
};

/* ---------- Draw: a persistent sketch at fixed resolution ---------- */

const paper = document.createElement('canvas');
paper.width = 1280;
paper.height = 800;
const pg = paper.getContext('2d');

export const sketch = {
  live: false,
  brush: 0.05,
  last: null,
  stroke(u, v, start, aspect) {
    // Draw in stage proportions to keep the brush round in portrait as well.
    const width = paper.height * aspect;
    const x = u * width,
      y = v * paper.height;
    pg.save();
    pg.scale(paper.width / width, 1);
    pg.strokeStyle = pg.fillStyle = '#fff';
    pg.lineCap = pg.lineJoin = 'round';
    pg.lineWidth = this.brush * Math.min(width, paper.height);
    pg.beginPath();
    if (start || !this.last) {
      pg.arc(x, y, pg.lineWidth / 2, 0, Math.PI * 2);
      pg.fill();
    } else {
      pg.moveTo(this.last.x, this.last.y);
      pg.lineTo(x, y);
      pg.stroke();
    }
    pg.restore();
    this.last = { x, y };
  },
  end() {
    this.last = null;
  },
  wipe() {
    pg.clearRect(0, 0, paper.width, paper.height);
  },
  draw(layer) {
    layer.clear();
    layer.g.drawImage(paper, 0, 0, layer.W, layer.H);
  },
  read: (l) => l.read('alpha'),
};

/* ---------- Media: an uploaded image or video, thresholded ---------- */

export const media = {
  live: false,
  el: null,
  threshold: 110,
  invert: false,
  load(file, done) {
    if (this.el?.src) {
      this.el.pause?.();
      URL.revokeObjectURL(this.el.src);
    }
    const url = URL.createObjectURL(file),
      isVideo = file.type.startsWith('video');
    const el = document.createElement(isVideo ? 'video' : 'img');
    const ready = (value) => {
      if (el !== this.el) return;
      if (!value) {
        URL.revokeObjectURL(url);
        this.el = null;
      }
      done(value);
    };
    if (isVideo) {
      Object.assign(el, { muted: true, loop: true, playsInline: true });
      el.addEventListener('loadeddata', () => ready(el), { once: true });
    } else {
      el.addEventListener('load', () => ready(el), { once: true });
    }
    el.addEventListener('error', () => ready(null), { once: true });
    this.el = el;
    this.live = isVideo;
    el.src = url;
  },
  draw(layer) {
    const { g, W, H } = layer,
      el = this.el;
    layer.clear();
    if (!el) return;
    const iw = el.videoWidth || el.naturalWidth,
      ih = el.videoHeight || el.naturalHeight;
    if (!iw || !ih) return;
    const k = 0.9 * Math.min(W / iw, H / ih),
      w = iw * k,
      h = ih * k;
    g.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
  },
  read(l) {
    return l.read('luma', this.threshold, this.invert);
  },
};

export const sources = { bird, text, sketch, media };
