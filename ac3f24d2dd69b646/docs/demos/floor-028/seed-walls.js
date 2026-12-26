// 第 028 層在 The Seed 的外殼裡時，牆的幾何：談話鏡頭、走動時的鏡頭和指引都用這幾個函式。
// 牆是 main.js 的 world.boxes（沒有高度）。有 off 鍵的是家具與門，擋人但不擋視線。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

/** 點在方塊裡；m：往外多算幾公尺。 */
export const holds = (b, x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;

/** 從 (ax,az) 往 (bx,bz) 走，碰到方塊的比例 0～1；碰不到是 1。 */
export function meets(b, ax, az, bx, bz) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[ax, bx - ax, b.x0, b.x1], [az, bz - az, b.z0, b.z1]]) {
    if (Math.abs(d) < 1e-6) { if (a <= lo || a >= hi) return 1; continue; }
    const [p, q] = d > 0 ? [(lo - a) / d, (hi - a) / d] : [(hi - a) / d, (lo - a) / d];
    t0 = Math.max(t0, p); t1 = Math.min(t1, q);
    if (t0 >= t1) return 1;
  }
  return t0;
}

/** 鏡頭想去的地方 `to`（會被改）：從玩家頭部 (x, y, z) 看過去，牆在前面就停在牆前。 */
export function clipToWalls(boxes, x, y, z, to) {
  const far = Math.hypot(to.x - x, to.z - z);
  if (far < 0.3) return;
  let k = 1;
  for (const b of boxes) if (!('off' in b) && !holds(b, x, z)) k = Math.min(k, meets(b, x, z, to.x, to.z));
  if (k >= 1) return;
  k = Math.max(0.16, k - 0.2 / far);
  to.set(x + (to.x - x) * k, y + (to.y - y) * k, z + (to.z - z) * k);
}
