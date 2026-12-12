import { Glow } from './glow.js';
import { Field, grainPalette } from './noise.js';
import { MaskLayer, sources } from './masks.js';
import { figures } from './shapes.js';
import { Sculpture, gradient, palettes, stardust } from './particles.js';
import { Challenge } from './challenge.js';
import { Detector } from './detector.js';

const $ = (id) => document.getElementById(id);
const screen = $('screen'),
  view = $('view'),
  ctx = view.getContext('2d', { alpha: false });
const defaults = {
  src: 'knot',
  flow: 'depth',
  axis: 'h',
  gap: 80,
  speed: 100,
  cell: 2,
  grain: 'binary',
  pal: 'prism',
  text: 'HELLO',
  brush: 5,
  thr: 110,
  inv: false,
};
const choices = {
  src: [...figures.map(([id]) => id), 'text'],
  flow: ['depth', 'opposite', 'orbit', 'still', 'twinkle'],
  axis: ['v', 'h'],
  grain: ['binary', 'grey'],
  pal: palettes.map(([id]) => id),
};
const outputs = {
  gap: (v) => v + ' dots/s',
  speed: (v) => +(v / 100).toFixed(2) + '×',
  cell: (v) => v + ' px',
  brush: (v) => v + '%',
  thr: (v) => v,
};
const key = 'vanishing-v2';
function restore() {
  const data = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(key)) || {};
    for (const [k, list] of Object.entries(choices)) if (list.includes(saved[k])) data[k] = saved[k];
    for (const k of Object.keys(outputs)) {
      // Native sliders clamp to valid steps and bounds.
      if (Number.isFinite(saved[k])) {
        $(k).value = saved[k];
        data[k] = +$(k).value;
      }
    }
    if (typeof saved.text === 'string') data.text = saved.text.slice(0, 40);
    if (typeof saved.inv === 'boolean') data.inv = saved.inv;
  } catch {
    /* Storage may be disabled. */
  }
  return data;
}
const state = restore();
const detector = new Detector();
const glow = new Glow();
let stopped = false;
let matched = false;
const save = () => {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {}
};
const sculpture = new Sculpture($('art')),
  field = new Field(),
  layer = new MaskLayer();
// Keep a consistent level of detail across phone rotations.
const compact = matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let playing = !reduced.matches,
  motion = false,
  challenge = null,
  reveal = false,
  detect = false;
let time = 0,
  last = null,
  pending = false,
  dirty = true;
let image,
  pixels,
  rgb,
  lut,
  previousGap = state.gap || 80,
  tab = 'text';

function fit() {
  const w = screen.clientWidth,
    h = screen.clientHeight;
  if (!w || !h) return;
  if (w !== sculpture.width || h !== sculpture.height) {
    sculpture.resize(w, h, compact ? 1.6 : 2);
    glow.resize(w, h);
  }
  // Custom masks need only enough pixels to seed the light renderer.
  const cell = challenge ? 2 : motion ? state.cell : Math.max(1, Math.sqrt((w * h) / 420000));
  const stars = !motion && !reveal;
  const W = stars ? glow.W : Math.max(32, Math.round(w / cell)),
    H = stars ? glow.H : Math.max(24, Math.round(h / cell));
  if (W !== layer.W || H !== layer.H) layer.resize(W, H);
  if (motion && (W !== field.W || H !== field.H)) {
    view.width = W;
    view.height = H;
    image = ctx.createImageData(W, H);
    pixels = new Uint32Array(image.data.buffer);
    field.resize(W, H);
  }
  invalidate();
}

function frame(dt) {
  if (!sculpture.width) return;
  let mask;
  if (challenge) {
    if (dirty) challenge.mask(layer);
    mask = layer.buf;
  } else {
    time += (dt * state.speed) / 100;
    // With matching velocities both renderers sample only the background.
    // Keep time advancing so restoring the figure resumes at the right pose.
    const hidden = !reveal && (motion ? state.gap === 0 : matched);
    if (!hidden && sculpture.points) {
      if (dirty || dt * state.speed) {
        sculpture.project(time);
        if (motion || !reveal) sculpture.mask(layer);
      }
      if (!motion && reveal) return sculpture.paint(time, rgb);
    } else if (!hidden) {
      const source = sources[state.src];
      if (dirty || (source.live && dt * state.speed)) {
        source.draw(layer, time);
        source.read(layer);
      }
      if (!motion && reveal) return sculpture.paintMask(layer, time, rgb);
    }
    if (!motion) return glow.draw(sculpture, layer, time, rgb, matched);
    mask = layer.buf;
  }
  const gap = challenge ? challenge.gap : state.gap;
  field.step(dt, challenge ? 'opposite' : state.flow, challenge ? 'h' : state.axis, gap);
  field.paint(pixels, mask, lut, reveal && !challenge, gap === 0);
  if (detect && !challenge) detector.draw(pixels, field.W, field.x[0], field.y[0], dt);
  ctx.putImageData(image, 0, 0);
}

function running() {
  return (challenge ? !challenge.done : playing) && !document.hidden && !$('help').open && !$('maker').open;
}
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame((now) => {
    pending = false;
    const on = running() && (motion || state.speed > 0);
    // A 120 Hz display can otherwise submit two full renders per 60 Hz
    // interval. Always handle input immediately, even between rendered frames.
    if (compact && on && !dirty && last !== null && now - last < 10) {
      schedule();
      return;
    }
    const dt = on && last !== null ? Math.min(0.08, (now - last) / 1000) : 0;
    last = on ? now : null;
    if (dirty || on) frame(dt);
    dirty = false;
    if (on) schedule();
  });
}
function invalidate(resetDetector = true) {
  if (resetDetector) detector.reset();
  dirty = true;
  schedule();
}
function syncPlayback() {
  const v = sources.media.el;
  if (v?.tagName === 'VIDEO') {
    if (running() && !challenge && state.src === 'media' && state.speed > 0) {
      v.playbackRate = Math.max(0.25, state.speed / 100);
      v.play().catch(() => {});
    } else v.pause();
  }
  last = null;
  if (running()) schedule();
}
function setPlaying(on) {
  if (on && stopped) {
    time = 0;
    field.x.fill(0);
    field.y.fill(0);
    field.clock = field.angle = 0;
    const video = sources.media.el;
    if (state.src === 'media' && video?.tagName === 'VIDEO') video.currentTime = 0;
    stopped = false;
    invalidate();
  }
  playing = on;
  const label = on ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', label);
  $('play').title = label + ' (Space)';
  $('play')
    .querySelector('use')
    .setAttribute('href', on ? '#pauseIcon' : '#playIcon');
  $('step').hidden = on;
  syncPlayback();
}
function step() {
  if (playing) return;
  stopped = false;
  updateControls();
  const v = sources.media.el;
  if (state.src === 'media' && v?.tagName === 'VIDEO') v.currentTime += 1 / 30;
  frame(1 / 30);
}

function setPalette(id) {
  state.pal = id;
  const colours = palettes.find((p) => p[0] === id)[2];
  rgb = gradient(colours);
  lut = grainPalette(rgb, state.grain);
  const swatch = $('colour').firstElementChild;
  swatch.dataset.pal = id;
  swatch.style.background = id === 'prism' ? '' : 'linear-gradient(135deg,' + colours.join(',') + ')';
  for (const b of $('pals').children) b.setAttribute('aria-pressed', b.dataset.pal === id);
  invalidate();
}
for (const [id, label, colours] of palettes) {
  const b = document.createElement('button'),
    dot = document.createElement('span');
  dot.style.background = 'linear-gradient(135deg,' + colours.join(',') + ')';
  b.append(dot, label);
  b.dataset.pal = id;
  b.onclick = () => {
    setPalette(id);
    save();
    $('colours').hidePopover();
  };
  $('pals').append(b);
}

function updateControls() {
  for (const [k, format] of Object.entries(outputs)) {
    $(k).value = state[k];
    $(k + 'Out').textContent = format(state[k]);
  }
  for (const k of ['flow', 'axis', 'grain']) $(k).value = state[k];
  $('axis').disabled = ['twinkle', 'orbit'].includes(state.flow);
  $('stop').disabled = stopped && !reveal && !detect;
  $('stop').setAttribute('aria-label', stopped && $('stop').disabled ? 'Stopped' : 'Stop');
  $('sync').setAttribute('aria-pressed', matched);
  $('sync').textContent = matched ? 'Restore gap' : 'Match speeds';
  $('show').setAttribute('aria-pressed', reveal);
  $('show').querySelector('span').textContent = reveal ? 'Hide' : 'Reveal';
  $('detect').setAttribute('aria-pressed', detect);
  $('noiseOptions').hidden = !motion;
  $('adjustHint').hidden = motion;
  $('reveal').checked = reveal;
  $('hint').hidden = motion;
  $('experiment').hidden = !motion;
  $('match').textContent = state.gap ? 'Match speeds' : 'Restore gap';
  const twinkle = state.flow === 'twinkle';
  $('gap').disabled = twinkle;
  $('speeds').hidden = twinkle;
  $('title').textContent =
    figures.find(([id]) => id === state.src)?.[1] ||
    { text: 'Your Text', sketch: 'Your Drawing', media: 'Your Media' }[state.src];
  if (motion) {
    if (reveal) $('title').textContent = 'X-ray';
    else if (detect && state.gap) $('title').textContent = playing ? 'Motion in cyan' : 'Detector paused';
    else if (!state.gap) $('title').textContent = 'Speeds matched';
    else $('title').textContent = playing ? 'Pause to hide it' : 'Still see it?';
  }
  if (!motion && matched && !reveal) $('title').textContent = 'Speeds matched';
  if (stopped && !reveal && !detect) $('title').textContent = 'Stopped';
}

function setMode(on) {
  motion = on;
  detect = reveal = false;
  document.body.classList.toggle('noise', on);
  $('glow').setAttribute('aria-pressed', !on);
  $('motion').setAttribute('aria-pressed', on);
  $('art').hidden = on;
  view.hidden = !on;
  updateControls();
  fit();
}

function select(id) {
  state.src = id;
  stopped = false;
  if (id === 'media' && state.speed > 0) state.speed = Math.max(25, state.speed);
  time = 0;
  sculpture.select(id, compact);
  const model = !!sculpture.points;
  screen.classList.toggle('orbit', model);
  screen.classList.toggle('drawing', id === 'sketch');
  screen.classList.toggle('flat', !model);
  $('hint').querySelector('svg').toggleAttribute('hidden', !model);
  $('hint').querySelector('span').textContent = model
    ? 'Drag to rotate'
    : id === 'sketch'
      ? 'Draw on the stage'
      : 'Watch the stars';
  for (const b of $('pagination').children) b.setAttribute('aria-current', b.dataset.id === id);
  syncPlayback();
  updateControls();
  fit();
}
function changeFigure(direction) {
  const current = figures.findIndex(([id]) => id === state.src);
  const next =
    current === -1
      ? direction > 0
        ? 0
        : figures.length - 1
      : (current + direction + figures.length) % figures.length;
  select(figures[next][0]);
  save();
}
for (const [id, name] of figures) {
  const b = document.createElement('button');
  b.dataset.id = id;
  b.title = name;
  b.setAttribute('aria-label', name);
  b.onclick = () => {
    select(id);
    save();
  };
  $('pagination').append(b);
}
$('prev').onclick = () => changeFigure(-1);
$('next').onclick = () => changeFigure(1);
$('glow').onclick = () => setMode(false);
$('motion').onclick = () => setMode(true);
$('play').onclick = () => {
  setPlaying(!playing);
  updateControls();
};
$('step').onclick = step;
$('stop').onclick = () => {
  // Keep the last image intact. Rewind on Play so Stop itself never
  // substitutes a different star pattern for the frame the viewer saw.
  stopped = true;
  setPlaying(false);
  const overlay = reveal || detect;
  reveal = detect = false;
  updateControls();
  if (overlay) fit();
};
$('sync').onclick = () => {
  matched = !matched;
  reveal = false;
  updateControls();
  fit();
};
$('show').onclick = () => {
  reveal = !reveal;
  updateControls();
  fit();
};
$('match').onclick = () => {
  if (state.gap) {
    previousGap = state.gap;
    state.gap = 0;
  } else state.gap = previousGap;
  reveal = false;
  updateControls();
  invalidate();
  save();
};
$('detect').onclick = () => {
  reveal = false;
  detect = !detect;
  updateControls();
  invalidate();
};
$('reveal').onchange = () => {
  detect = false;
  reveal = $('reveal').checked;
  updateControls();
  invalidate();
};
for (const k of [...Object.keys(outputs), 'flow', 'axis', 'grain']) {
  $(k).oninput = () => {
    state[k] = outputs[k] ? +$(k).value : $(k).value;
    if (k === 'cell') fit();
    if (k === 'speed' && state.src === 'media') {
      if (state.speed > 0) state.speed = Math.max(25, state.speed);
      syncPlayback();
    }
    if (k === 'gap') {
      reveal = false;
      if (state.gap) previousGap = state.gap;
    }
    if (k === 'flow' && !state.gap) state.gap = previousGap;
    if (k === 'grain') lut = grainPalette(rgb, state.grain);
    sources.sketch.brush = state.brush / 100;
    sources.media.threshold = state.thr;
    if (k === 'thr') previewMedia();
    updateControls();
    invalidate();
    save();
  };
}
$('reset').onclick = () => {
  for (const k of ['speed', 'flow', 'gap', 'grain', 'axis', 'cell']) state[k] = defaults[k];
  sculpture.pitch = sculpture.yaw = time = 0;
  matched = reveal = detect = false;
  setPalette(defaults.pal);
  syncPlayback();
  updateControls();
  fit();
  save();
};

// The challenge uses its own speed, round state and mask. On return, the
// viewer's playback, figure, orientation, speed gap and grain are untouched.
function showRound() {
  const { done, round, score, best, gap, result } = challenge;
  $('round').textContent = done
    ? score
      ? 'Smallest gap spotted · ' + best + ' dots/s'
      : 'Eight rounds complete'
    : [result, 'Round ' + round + ' / 8', gap + ' dots/s'].filter(Boolean).join('  ·  ');
  $('question').textContent = done ? score + ' out of 8 correct' : 'Which side hides the circle?';
  $('chooseLeft').hidden = $('chooseRight').hidden = done;
  $('retry').hidden = !done;
  if (done) $('retry').focus();
  fit();
  if (challenge.round > 1) field.resize(layer.W, layer.H);
  syncPlayback();
}
function begin() {
  challenge = new Challenge();
  document.body.classList.add('testing');
  $('trial').hidden = false;
  showRound();
  $('chooseLeft').focus();
}
function finish() {
  challenge = null;
  document.body.classList.remove('testing');
  $('trial').hidden = true;
  fit();
  syncPlayback();
  $('challenge').focus();
}
$('challenge').onclick = $('retry').onclick = begin;
$('chooseLeft').onclick = () => {
  challenge.answer(0);
  showRound();
};
$('chooseRight').onclick = () => {
  challenge.answer(1);
  showRound();
};
$('finish').onclick = finish;

const preview = new MaskLayer();
preview.resize($('preview').width, $('preview').height);
function previewMedia() {
  $('preview').hidden = !sources.media.el;
  if (!sources.media.el) return;
  sources.media.draw(preview);
  const mask = sources.media.read(preview);
  const g = $('preview').getContext('2d'),
    frame = g.createImageData(preview.W, preview.H);
  const px = new Uint32Array(frame.data.buffer);
  for (let i = 0; i < px.length; i++) px[i] = mask[i] ? 0xfff6efcc : 0xff0b0706;
  g.putImageData(frame, 0, 0);
}
function chooseTab(name) {
  if (name === 'media') previewMedia();
  tab = name;
  document
    .querySelectorAll('[data-source]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.source === name));
  document.querySelectorAll('[data-for]').forEach((el) => (el.hidden = el.dataset.for !== name));
  $('useFigure').disabled = name === 'media' && !sources.media.el;
  $('useFigure').textContent = name === 'sketch' ? 'Draw on stage' : 'Show figure';
}
document.querySelectorAll('[data-source]').forEach((b) => (b.onclick = () => chooseTab(b.dataset.source)));
$('create').onclick = () => {
  chooseTab(['sketch', 'media', 'text'].includes(state.src) ? state.src : tab);
  $('maker').showModal();
  syncPlayback();
  if (tab === 'text') $('txt').select();
};
$('maker').addEventListener('close', syncPlayback);
$('useFigure').onclick = () => {
  $('maker').close();
  select(tab);
  matched = false;
  setMode(false);
  if (tab === 'sketch' || !playing) $('show').click();
  save();
};
$('txt').value = sources.text.value = state.text;
$('txt').oninput = () => {
  state.text = sources.text.value = $('txt').value;
  invalidate();
  save();
};
$('txt').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing) $('useFigure').click();
};
sources.sketch.brush = state.brush / 100;
$('wipe').onclick = () => {
  sources.sketch.wipe();
  invalidate();
};
$('inv').checked = sources.media.invert = state.inv;
sources.media.threshold = state.thr;
$('inv').onchange = () => {
  state.inv = sources.media.invert = $('inv').checked;
  previewMedia();
  invalidate();
  save();
};
$('file').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const note = $('fileNote');
  if (!$('file').accept.split(',').includes(file.type) || file.size > 500 * 1024 * 1024) {
    note.textContent = 'Choose a supported image or video up to 500 MB.';
    e.target.value = '';
    return;
  }
  note.textContent = 'Loading…';
  $('useFigure').disabled = true;
  $('sound').checked = false;
  $('sound').disabled = true;
  sources.media.load(file, (el) => {
    previewMedia();
    note.textContent = el ? file.name : 'Could not open this file. Try a JPEG, PNG, MP4 or WebM.';
    $('useFigure').disabled = tab === 'media' && !el;
    if (el?.tagName === 'VIDEO') {
      $('sound').disabled = false;
      el.addEventListener('seeked', invalidate);
    }
    syncPlayback();
    invalidate();
  });
};
$('sound').onchange = () => {
  if (sources.media.el) sources.media.el.muted = !$('sound').checked;
  syncPlayback();
};

// Direct manipulation works while paused as well.
let drag = null;
function move(e) {
  if (drag?.id !== e.pointerId) return;
  const r = screen.getBoundingClientRect();
  if (state.src === 'sketch') {
    sources.sketch.stroke(
      (e.clientX - r.left) / r.width,
      (e.clientY - r.top) / r.height,
      e.type === 'pointerdown',
      r.width / r.height
    );
  } else {
    const factor = 4 / Math.min(r.width, r.height);
    sculpture.yaw += (e.clientX - drag.x) * factor;
    sculpture.pitch -= (e.clientY - drag.y) * factor;
  }
  drag.x = e.clientX;
  drag.y = e.clientY;
  invalidate(false);
}
screen.onpointerdown = (e) => {
  if (challenge || !e.isPrimary || (!sculpture.points && state.src !== 'sketch')) return;
  screen.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  move(e);
};
screen.onpointermove = move;
screen.onlostpointercapture = () => {
  drag = null;
  sources.sketch.end();
};

$('about').onclick = () => {
  $('help').showModal();
  syncPlayback();
};
$('help').onclose = syncPlayback;
$('tryMotion').onclick = () => {
  $('help').close();
  setMode(true);
};
document.querySelectorAll('dialog .close').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
function focusMode(on) {
  document.body.classList.toggle('focus', on);
  $('full')
    .querySelector('use')
    .setAttribute('href', on ? '#shrink' : '#expand');
  $('full').title = on ? 'Exit full screen (F)' : 'Full screen (F)';
  $('full').setAttribute('aria-label', $('full').title);
}
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (document.body.classList.contains('focus')) focusMode(false);
  else if (document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      focusMode(true);
    }
  } else focusMode(true);
};
document.onfullscreenchange = () => focusMode(!!document.fullscreenElement);
// Space remains a transport shortcut after a pointer click. When navigating
// with Tab, leave Space to the focused button as expected by keyboard users.
let tabbing = false;
addEventListener('pointerdown', () => {
  tabbing = false;
});
addEventListener('keydown', (e) => {
  if (e.key === 'Tab') tabbing = true;
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open],:popover-open'))
    return;
  if (challenge) {
    if (e.key === 'Escape') finish();
    if (!challenge.done && e.key === 'ArrowLeft') $('chooseLeft').click();
    if (!challenge.done && e.key === 'ArrowRight') $('chooseRight').click();
    return;
  }
  if (e.target.matches('input,select') && !(e.target === $('gap') && e.code === 'Space')) return;
  if (e.code === 'Space' && !(tabbing && e.target.matches('button'))) {
    e.preventDefault();
    $('play').click();
  }
  if (e.key === 'ArrowRight') playing ? changeFigure(1) : step();
  if (e.key === 'ArrowLeft') changeFigure(-1);
  if (e.key.toLowerCase() === 'd') {
    if (!motion) setMode(true);
    $('detect').click();
  }
  if (e.key.toLowerCase() === 'r') $(motion ? 'reveal' : 'show').click();
  if (e.key.toLowerCase() === 's') $('stop').click();
  if (e.key.toLowerCase() === 'f') $('full').click();
  if (e.key === 'Escape' && !document.fullscreenElement) focusMode(false);
});
document.addEventListener('visibilitychange', syncPlayback);
reduced.addEventListener('change', (e) => {
  if (e.matches) {
    setPlaying(false);
    updateControls();
  }
});
new ResizeObserver(fit).observe(screen);
new ResizeObserver(() => stardust($('dust'), innerWidth, innerHeight)).observe(document.body);
setPalette(state.pal);
select(state.src);
setPlaying(playing);
