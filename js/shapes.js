// Coordinates in model space, with +z towards the viewer and +y down.
// Each particle carries a strand phase, brightness, diameter and colour offset.
const { PI, sin, cos, sqrt, hypot } = Math;
const TAU = PI * 2;
export const figures = [
  ['knot', 'Trefoil Knot'],
  ['butterfly', 'Butterfly'],
  ['cube', 'Hypercube'],
  ['strip', 'Möbius Strip'],
  ['bird', 'Vanishing Bird'],
];

export function randomSequence() {
  let s = 7683241;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const knot = (t) => [sin(t) + 2 * sin(2 * t), cos(t) - 2 * cos(2 * t), -1.24 * sin(3 * t)];

// Sweep a twisting bundle of filaments along the trefoil's local normal plane.
function trefoil(add, rand) {
  const n = 1100;
  const path = Array.from({ length: n }, (_, i) => {
    const t = (TAU * i) / n;
    const [x, y, z] = knot(t);
    const [dx, dy, dz] = knot(t + 0.001);
    const len = hypot(dx - x, dy - y, dz - z);
    const a = (dx - x) / len,
      b = (dy - y) / len,
      c = (dz - z) / len,
      h = hypot(a, b);
    return { t, x, y, z, nx: b / h, ny: -a / h, bx: (a * c) / h, by: (b * c) / h, bz: -h };
  });
  for (let j = 0; j < 100; j++) {
    const angle = (j * TAU) / 100;
    const r = j % 5 === 0 ? 0.68 * sqrt(rand()) : 0.68 + 0.04 * sin(angle * 6);
    const light = 0.18 + 0.7 * rand() ** 3;
    const size = 0.7 + rand() ** 2 * 1.3;
    const phase = rand() * 10;
    for (let i = 0; i < n; i++) {
      const { t, x, y, z, nx, ny, bx, by, bz } = path[i];
      const w = angle + t * 3 + 0.24 * sin(6 * t + angle * 3);
      const dust = rand() < 0.19;
      const radius = r + (dust ? (rand() - 0.32) * rand() ** 2 * 1.35 : rand() * 0.018);
      const u = cos(w) * radius,
        v = sin(w) * radius;
      add(
        (x + nx * u + bx * v) / 3.4,
        (y + ny * u + by * v) / 3.4,
        (z + bz * v) / 3.4,
        phase + t * 12,
        dust ? rand() ** 2 : light,
        dust ? 0.8 + rand() ** 3 * 2.3 : size,
        0.06 * sin(angle + 3 * t),
        dust ? -1 : 0
      );
    }
  }
}

function mobius(add, rand) {
  for (let j = 0; j <= 115; j++) {
    const width = j / 115 - 0.5;
    const size = 0.7 + rand() * 1.1,
      power = 0.25 + 0.65 * rand() ** 3;
    for (let i = 0; i < 720; i++) {
      const t = (TAU * i) / 720,
        twist = t / 2 + 0.55;
      const dust = rand() < 0.15;
      const d = width * 0.87 + (dust ? (rand() - 0.5) * rand() ** 2 * 0.74 : 0);
      const r = 0.77 + d * cos(twist);
      add(
        r * cos(t),
        r * sin(t),
        d * sin(twist) + 0.04 * cos(24 * d),
        8 * t + 16 * width,
        power,
        dust ? rand() * 2 : size,
        0.14 * width,
        dust ? -1 : 0
      );
    }
  }
}

// A radially pleated wing surface. Its span changes in projection as the
// wings fold out of the screen around a shared thorax.
function butterfly(add, rand) {
  for (const side of [-1, 1]) {
    for (let j = 0; j < 280; j++) {
      const a = j / 280;
      const upper = a < 0.5;
      const u = (a % 0.5) * 2;
      const angle = upper ? -1.18 + 1.33 * u : 0.06 + 1.26 * u;
      const length = upper
        ? 0.26 + 1.15 * sin(PI * u ** 0.72) ** 0.58 * (1 - u * 0.35)
        : 0.33 + 0.6 * sin(PI * u) ** 0.6 + 0.15 * u + 0.22 * Math.exp(-((u - 0.75) ** 2) * 600);
      const edge = length * (1 + 0.028 * sin(54 * u));
      const vein = 0.5 + 0.5 * cos(u * PI * 18);
      for (let i = 0; i < 178; i++) {
        const s = (i + rand()) / 178,
          dust = rand() < 0.085;
        const r = s * edge + (dust ? rand() ** 2 * 0.24 : 0);
        const x = 0.012 + cos(angle) * r,
          y = (upper ? -0.08 : 0.005) + sin(angle) * r;
        const z = 0.09 * vein * r + 0.12 * sin(r * 4);
        const band = cos(42 * s + 2 * vein);
        const power = 0.18 + 0.6 * vein ** 7 + 0.86 * s ** 4 * (0.6 + 0.4 * band);
        add(
          side * x,
          y,
          z,
          18 * s + 2 * vein,
          power * s ** 0.65,
          dust ? rand() * 3 : 1 + rand(),
          0.13 * band,
          dust ? -1 : 0
        );
      }
    }
    for (let i = 0; i < 500; i++) {
      const s = i / 500;
      add(side * (0.01 + 0.18 * s * s), -0.14 - 0.29 * s, 0.06, 0, 0.6, 1.2, 0);
      add(side * 0.034 * rand() * sin(PI * s), -0.21 + 0.64 * s, 0.06, 0, 0.9, 2, 0);
    }
  }
}

// Connect only vertices which differ in a single coordinate. Keep w until
// render time so the four-dimensional rotation precedes both projections.
function tesseract(add, rand) {
  for (let v = 0; v < 16; v++) {
    for (let axis = 0; axis < 4; axis++) {
      if (v & (1 << axis)) continue;
      const p = [0, 1, 2, 3].map((k) => (v & (1 << k) ? 1 : -1));
      for (let i = 0; i < 2300; i++) {
        const t = rand() * 2 - 1,
          dust = rand() < 0.14;
        const a = rand() * TAU + 5 * t;
        const r = dust ? rand() ** 3 * 0.23 : 0.051 * sqrt(rand());
        const q = [...p];
        q[axis] = t;
        q[(axis + 1) % 4] += r * cos(a);
        q[(axis + 2) % 4] += r * sin(a);
        q[(axis + 3) % 4] += r * sin(3 * a);
        add(
          q[0],
          q[1],
          q[2],
          9 * t + axis,
          0.21 + 0.47 * rand() ** 3,
          0.7 + 1.25 * rand(),
          0.08 * q[3],
          dust ? -1 : 0,
          q[3]
        );
      }
    }
  }
}

export const stride = 9;
export function buildShape(id, spacing = 1) {
  const points = [];
  let index = 0;
  const build = { knot: trefoil, strip: mobius, butterfly, cube: tesseract }[id];
  if (!build) return null;
  build((x, y, z, phase, light, size, tint, detail = 0, w = 0) => {
    // Sample along every strand, keeping the same seed, colours and geometry.
    if (index++ % spacing === 0) points.push(x, y, z, phase, light, size, tint, detail, w);
  }, randomSequence());
  return new Float32Array(points);
}
