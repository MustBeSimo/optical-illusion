// A frame comparison, independent of the silhouette and its depth values.
// Compensate for ground translation before comparing the rendered pixels.
// A short memory of mismatches makes intermittent motion easier to see.
export class Detector {
  reset() {
    this.previous = null;
  }

  draw(pixels, width, groundX, groundY, dt) {
    const x = Math.floor(groundX),
      y = Math.floor(groundY);
    if (!this.previous || this.previous.length !== pixels.length || this.width !== width) {
      this.previous = pixels.slice();
      this.trace = new Float32Array(pixels.length);
      this.x = x;
      this.y = y;
      this.width = width;
    }
    const dx = x - this.x,
      dy = y - this.y,
      shift = dy * width + dx;
    const fade = Math.exp(-dt * 13);
    for (let i = 0; i < pixels.length; i++) {
      const col = (i % width) - dx,
        from = i - shift;
      const overlap = col >= 0 && col < width && from >= 0 && from < pixels.length;
      const changed = overlap && pixels[i] !== this.previous[from];
      this.trace[i] = Math.min(1, this.trace[i] * fade + (changed ? 0.56 : 0));
    }
    this.previous.set(pixels);
    this.x = x;
    this.y = y;
    for (let i = 0; i < pixels.length; i++) {
      const v = this.trace[i],
        dot = (pixels[i] & 0xff) / 6;
      const red = dot + v * v * 125,
        green = dot + v * 212,
        blue = dot + v * 211;
      pixels[i] = 0xff000000 | (blue << 16) | (green << 8) | red;
    }
    return this.trace;
  }
}
