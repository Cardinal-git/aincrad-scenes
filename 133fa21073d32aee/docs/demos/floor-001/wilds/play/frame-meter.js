// 每一格花多久。平均流暢不代表沒卡過，所以超長的格另外數。
// 長格的數法出自討論 #602 的效能指南（@jeffery0103）：只看前景，切走分頁再回來要重新起算。
const REMEMBERED = 1200;
const LONG = [50, 100, 250];

export class FrameMeter {
  constructor() {
    this.reset();
    document.addEventListener('visibilitychange', () => { this.previous = null; });
  }

  reset() {
    this.times = [];
    this.previous = null;
    this.frames = 0;
    this.longFrames = Object.fromEntries(LONG.map(limit => [limit, 0]));
    this.worst = 0;
    this.worstAt = '';
  }

  // where：這一格在做什麼，卡住時才知道是哪裡
  add(now, where) {
    if (document.hidden) return;
    const { previous } = this;
    this.previous = now;
    if (previous === null || now <= previous) return;
    const milliseconds = now - previous;
    this.frames++;
    this.times.push(milliseconds);
    if (this.times.length > REMEMBERED) this.times.shift();
    for (const limit of LONG) if (milliseconds > limit) this.longFrames[limit]++;
    if (milliseconds > this.worst) {
      this.worst = milliseconds;
      this.worstAt = where;
    }
  }

  percentile(share) {
    const sorted = [...this.times].sort((a, b) => a - b);
    return Number((sorted[Math.floor((sorted.length - 1) * share)] ?? 0).toFixed(1));
  }

  report() {
    const average = this.times.reduce((sum, time) => sum + time, 0) / (this.times.length || 1);
    return {
      average: Number(average.toFixed(1)),
      ms50: this.percentile(0.5),
      ms95: this.percentile(0.95),
      frames: this.frames,
      over50: this.longFrames[50],
      over100: this.longFrames[100],
      over250: this.longFrames[250],
      worst: Number(this.worst.toFixed(1)),
      worstAt: this.worstAt,
    };
  }
}
