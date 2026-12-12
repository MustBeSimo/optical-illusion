// Two-alternative speed discrimination with a fixed disk. No rotation,
// changing shape or other cues from the gallery participate in this trial.
export class Challenge {
  constructor() {
    this.round = 1;
    this.gap = 48;
    this.score = 0;
    this.best = Infinity;
    this.side = Math.random() < 0.5 ? 0 : 1;
    this.result = '';
  }

  get done() {
    return this.round > 8;
  }

  answer(side) {
    if (this.done) return;
    if (side === this.side) {
      this.score++;
      this.best = Math.min(this.best, this.gap);
      this.gap = Math.max(1, Math.round(this.gap * 0.55));
      this.result = 'Correct';
    } else {
      this.gap = Math.min(80, Math.round(this.gap * 1.5));
      this.result = this.side ? 'It was on the right' : 'It was on the left';
    }
    this.round++;
    this.side = Math.random() < 0.5 ? 0 : 1;
  }

  mask({ W, H, buf }) {
    buf.fill(0);
    if (this.done) return buf;
    const x = Math.round(W * (this.side ? 0.75 : 0.25)),
      y = Math.round(H * 0.5);
    const r = Math.floor(Math.min(W * 0.155, H * 0.32));
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy)),
        k = (y + dy) * W + x;
      buf.fill(4, k - half, k + half + 1);
    }
    return buf;
  }
}
