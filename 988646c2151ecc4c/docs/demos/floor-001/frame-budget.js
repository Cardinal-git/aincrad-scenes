// 只調整 WebGL 畫布。文字和操作區保持原生解析度。
export function createBudget(renderer, resized) {
  const compact = matchMedia('(pointer:coarse)').matches;
  let mode = 'auto', scale = 1, slow = 0, fast = 0;
  let start = 0, frames = 0;
  function resize() {
    const w = renderer.domElement.clientWidth || innerWidth;
    const h = renderer.domElement.clientHeight || innerHeight;
    const budget = compact ? 950000 : 2600000;
    const limit = Math.min(devicePixelRatio || 1, compact ? 1.5 : 2, Math.sqrt(budget / (w*h)));
    const ratio = Math.round(limit * scale * 100) / 100;
    renderer.setDrawingBufferSize(w, h, ratio);
    resized(w,h,ratio);
  }
  function reset() {
    frames = slow = fast = start = 0;
  }
  function choose(value) {
    if (!['auto','detail','smooth'].includes(value) || mode === value) return;
    mode = value;
    scale = mode === 'smooth' ? .74 : 1;
    reset();
    resize();
  }
  function sample(now) {
    if (mode !== 'auto' || document.hidden) return;
    if (!start) {
      start = now;
      return;
    }
    frames++;
    const elapsed = now - start;
    if (elapsed < 1500) return;
    // 連續兩個慢視窗才降檔，恢復需更長的穩定期，避免來回跳動。
    const average = elapsed / frames;
    slow = average > 23 ? slow + 1 : 0;
    fast = average < 17.6 ? fast + 1 : 0;
    start = now;
    frames = 0;
    if (slow >= 2 && scale > .76) {
      scale = Math.max(.76, scale - .12);
    } else if (fast >= 5 && scale < 1) {
      scale = Math.min(1, scale + .12);
    } else return;
    reset();
    resize();
  }
  addEventListener('resize', () => { reset(); resize(); });
  document.addEventListener('visibilitychange', reset);
  resize();
  return { choose, sample, reset };
}
