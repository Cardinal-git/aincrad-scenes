// 畫布解析度只由這裡決定：先守像素上限，跑不動時再縮，順了再放大。文字不受影響。
// 做法來自主城的 frame-budget.js；另外多了一件事：縮到底還是慢，就通知外面換輕一點的畫質。
const WINDOW_MS = 1500; // 每次看這麼長的平均
const SLOW_MS = 23;
const FAST_MS = 17.6;
const FAR_TOO_SLOW_MS = 42; // 縮到底還低於每秒 24 格
const PAUSE_MS = 1000; // 偶爾一格隔這麼久是暫停或載入；連續好幾格都這樣才是跑不動
const PAUSES_IN_A_ROW = 3;
const SLOW_WINDOWS = 2;
const FAST_WINDOWS = 5; // 放大要更久的穩定，免得來回跳
const SMALLEST = 0.76;
const STEP = 0.12;
const HELPS_AT_LEAST = 0.94; // 縮了一級，每格時間至少要降到這個比例才算有用

export class PixelBudget {
  // onResize(寬, 高)：畫布換了大小；onTooSlow()：縮到底還是跑不動，只通知一次
  constructor(renderer, { pixelRatio, maxPixels }, { onResize, onTooSlow }) {
    Object.assign(this, { renderer, pixelRatio, maxPixels, onResize, onTooSlow });
    this.scale = 1;
    this.width = 0;
    this.height = 0;
    this.hasComplained = false;
    this.averageBefore = null; // 上次縮之前有多慢
    this.isLocked = false; // 縮了也沒用：多半是裝置把更新率鎖在 30
    this.rest();
  }

  // 不受自動縮放影響的像素比；用來決定東西多小就不畫
  get fullRatio() {
    return Math.min(devicePixelRatio || 1, this.pixelRatio, Math.sqrt(this.maxPixels / (this.width * this.height)));
  }

  resize(width, height) {
    Object.assign(this, { width, height });
    this.rest();
    this.#apply();
  }

  // 重新開始計時：換大小、切回分頁、剛開場
  rest() {
    Object.assign(this, { startedAt: null, lastFrame: null, pauses: 0, frames: 0, slow: 0, fast: 0 });
  }

  sample(now) {
    if (document.hidden) return;
    const isFirst = this.lastFrame === null;
    this.pauses = !isFirst && now - this.lastFrame > PAUSE_MS ? this.pauses + 1 : 0;
    this.lastFrame = now;
    if (isFirst || (this.pauses > 0 && this.pauses < PAUSES_IN_A_ROW)) {
      this.startedAt = now;
      this.frames = 0;
      return;
    }
    this.frames++;
    const elapsed = now - this.startedAt;
    if (elapsed < WINDOW_MS) return;
    this.#judge(elapsed / this.frames);
    this.startedAt = now;
    this.frames = 0;
  }

  #judge(average) {
    if (this.averageBefore !== null) {
      const isUseless = average > this.averageBefore * HELPS_AT_LEAST && average < FAR_TOO_SLOW_MS;
      this.averageBefore = null;
      if (isUseless) {
        this.isLocked = true;
        this.#rescale(1);
        return;
      }
    }
    if (this.isLocked && average < FAR_TOO_SLOW_MS) return;
    this.slow = average > SLOW_MS ? this.slow + 1 : 0;
    this.fast = average < FAST_MS ? this.fast + 1 : 0;
    if (this.slow >= SLOW_WINDOWS) {
      if (this.scale > SMALLEST) {
        this.averageBefore = average;
        this.#rescale(this.scale - STEP);
      }
      else if (average > FAR_TOO_SLOW_MS && !this.hasComplained) {
        this.hasComplained = true;
        this.onTooSlow();
      }
    } else if (this.fast >= FAST_WINDOWS && this.scale < 1) {
      this.#rescale(this.scale + STEP);
    }
  }

  #rescale(scale) {
    this.scale = Math.min(1, Math.max(SMALLEST, scale));
    this.slow = 0;
    this.fast = 0;
    this.#apply();
  }

  #apply() {
    this.renderer.setDrawingBufferSize(this.width, this.height, this.fullRatio * this.scale);
    this.onResize(this.width, this.height);
  }
}
