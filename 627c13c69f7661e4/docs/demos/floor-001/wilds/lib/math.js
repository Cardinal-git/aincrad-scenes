// 全頁共用的小數學。沒有狀態，不碰畫面。

export const TAU = Math.PI * 2;

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const lerp = (from, to, t) => from + (to - from) * t;

export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// 每秒趨近的比例，換成這一格要走多少；不受幀率影響
export const easeFactor = (dt, speed) => 1 - Math.exp(-dt * speed);

export const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// 整數座標 → 0～1 的固定亂數。同樣的輸入永遠得到同樣的值
export function hash(i, j = 0, salt = 0) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, salt) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = smoothstep(0, 1, x - i);
  const v = smoothstep(0, 1, y - j);
  const bottom = lerp(hash(i, j, salt), hash(i + 1, j, salt), u);
  const top = lerp(hash(i, j + 1, salt), hash(i + 1, j + 1, salt), u);
  return lerp(bottom, top, v);
}

// 疊幾層粗細不同的雜訊，結果在 0～1
export function fbm(x, y, salt, octaves = 3) {
  let amplitude = 0.5;
  let sum = 0;
  let total = 0;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * valueNoise(x, y, salt + octave);
    total += amplitude;
    amplitude /= 2;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / total;
}

// 點到線段：距離、落在線段上的比例、在左側（正）還是右側（負）
export function distanceToSegment(x, y, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  const distance = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  const side = dx * (y - a[1]) - dy * (x - a[0]);
  return { distance, t, side };
}

// 離橢圓中心多近：中心 1，邊緣 0
export function ellipseMask(x, y, cx, cy, rx, ry = rx) {
  return 1 - smoothstep(0.55, 1, Math.hypot((x - cx) / rx, (y - cy) / ry));
}
