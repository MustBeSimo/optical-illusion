# Vanishing bird

**An optical illusion you can only see while it moves.**

A bird flaps across a screen of pure static. Press pause and it's gone. Every
single frame is just random noise; the bird exists only in the *motion*.

## Try it

Open `index.html` through any static server, or use the GitHub Pages link in
the repo's About section once Pages is on.

```bash
python3 -m http.server 8000
```

Then visit <http://localhost:8000>. Open it through a server rather than
double-clicking the file, because ES modules don't load from `file://`.

## How it works

1. **Same texture everywhere.** The figure and the ground are filled with
   identical random noise, so a still frame has no edge and no difference in
   brightness.
2. **Different motion.** Each frame the figure's noise shifts one way and the
   ground's shifts the other. Your visual system groups dots that move
   together.
3. **The edge exists only in time.** Freeze time and the boundary carries no
   information, so the figure disappears.

Psychologists call this *motion-defined form* or *kinetic contrast*. It's
why a camouflaged animal vanishes the moment it stops moving.

## What you can play with

- **Hidden figure:** a flying bird, your own text, a drawing, or an image or
  video you choose (thresholded into a silhouette).
- **Motion:** opposite drift, still ground, or twinkle, vertical or
  horizontal, at any speed.
- **Grain:** size, salt-and-pepper or grey static, four colour schemes.
- **X-ray** (`R`) tints the figure; **Step frame** (`→`) advances one frame
  while paused; `Space` plays and pauses.

Tip: draw while paused. Your strokes stay invisible until you press play.

## Code

No build step and no dependencies: plain HTML, CSS and ES modules.

| File | What it does |
| --- | --- |
| `js/noise.js` | Two noise tiles and the per-pixel compositor |
| `js/masks.js` | Figure sources: bird, text, drawing, media |
| `js/main.js` | Controls, render loop, saved settings |
| `index.html`, `style.css` | Page and styling |

## Privacy and security

Nothing you choose ever leaves your browser, and a strict Content Security
Policy blocks the page from making network requests. See
[SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
