# Vanishing

By **Simone Leonelli** ([@MustBeSimo](https://github.com/MustBeSimo))

**Can you make a shape disappear while every dot keeps moving?**

Vanishing turns the original flying bird illusion into a set of interactive
experiments with relative motion. It runs in the browser with no build step
or runtime dependencies.

## Try it

[Open Vanishing on GitHub Pages](https://mustbesimo.github.io/optical-illusion/).

For a local copy, run `python3 -m http.server 8000 --bind 127.0.0.1` and
open [localhost:8000](http://127.0.0.1:8000). The source uses ES modules,
so it needs a static server.

1. In **Glow**, look for a knot in the moving stars. Try **Stop** to freeze
   the field. Press play to restart, or **Reveal** to light up the hidden shape.
   Browse the butterfly, hypercube, Möbius strip and hummingbird with the arrows.
2. Select **Motion**. The shape is now made of the same random dots as the
   background. Pause to see how little information a single frame contains.
3. Press play and choose **Match speeds**. Watch the dots keep moving after
   the figure disappears. Choose **Restore gap** to bring it back.
4. Turn on **Detect**. Cyan shows changes between frames after accounting
   for the background drift. Reduce the speed gap slowly and watch the signal fade.
5. Choose **Test yourself** for eight rounds of finding a moving circle.
   The gap shrinks after a hit and grows after a miss. The score describes
   that run only. Display refresh, dot size and guessing all affect the result.

**Create** lets you hide words, draw on the stage or threshold a local image
or video. The silhouette preview shows which pixels will form the figure.
Use the colour wheel for palettes and **Adjust** for figure speed. In Motion
you can also change dot motion, direction, texture and size or switch on X-ray.

| Key | Action |
| --- | --- |
| Space | Pause or resume from this frame |
| S | Stop and prepare to restart on the next play |
| ← / → | Browse figures while playing or answer a challenge |
| → while paused | Advance the simulation by 1/30 second |
| D | Toggle the motion detector |
| R | Toggle Reveal in Glow or X-ray in Motion |
| F | Toggle full screen or hide the header on unsupported browsers |

## How the illusion works

The four-dimensional coordinates of the hypercube rotate before projection
into 3D. The other sculptures use 3D surfaces. Both modes project
them into a depth mask. Glow uses this mask to choose the drift of a field of
stars. Every layer uses the same distribution of sizes and intensities.
Colour follows screen position. Only Reveal lights up the sculpture itself.
Glow uses WebGL with a Canvas 2D fallback. The bird and custom silhouettes occupy a single plane.

In Motion, each plane samples independent random grain with the same colour distribution.
At the default speed gap of 80 dots per second, the background advances by 40
and the nearest plane retreats by 40. Depth parallax gives the four planes
55%, 70%, 85% and 100% of the selected gap. Set figure speed to zero to study
dot motion alone.

At zero gap the renderer samples **one continuous texture** across the entire
screen. This prevents a turning shape from disclosing its edge by replacing
one patch of noise with another. Uniform drift, counter-orbit, still background
and twinkle give different ways to compare motion.

The detector reads the rendered pixels and the known background displacement.
It aligns consecutive frames, ignores newly exposed margins and highlights
recent mismatches. It never reads the shape mask. X-ray uses the mask directly
and therefore works even on a frozen frame.

## Performance on phones

On touch screens up to 1024 CSS pixels wide, Vanishing samples one in three
points for the knot and butterfly, and one in two for the thinner cube and
strip. The light renderer uses up to 1.6 device pixels per CSS pixel. The dot
field, speed gap and challenge rules stay the same. High-refresh phones can
skip redundant display updates while rotation follows elapsed time.

With matched motion and the reveal off, the app skips projecting the hidden
figure. The animation also rests while the Create or help dialog is open.

## Development

Run `node --test` with Node.js 22 or newer. No package installation is needed.
The tests cover zero-gap equivalence, plane velocities, detector output, frame
stepping, shape projection and the adaptive challenge.

| File | Responsibility |
| --- | --- |
| `js/shapes.js`, `js/particles.js` | Geometry, projection, light rendering and depth masks |
| `js/masks.js` | Bird, text, drawing and local media |
| `js/glow.js`, `js/noise.js`, `js/detector.js` | Dot motion and frame comparison |
| `js/challenge.js` | Circle placement, difficulty and scoring |
| `js/main.js` | Playback, interaction and validated settings |

## Privacy and licence

Media stays on the device. Settings and typed words are saved locally when
browser storage is available. Drawings and selected files are session-only.
The page loads no third-party resources. See [Security](SECURITY.md) and the
[MIT licence](LICENSE).
