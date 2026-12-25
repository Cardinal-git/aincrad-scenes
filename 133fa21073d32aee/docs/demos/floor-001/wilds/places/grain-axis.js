// 木紋順著長的那一邊走：柱子直的、橫樑橫的、桌面順著長邊。每個零件自己量哪一邊長。

// 圍著中心的散布，回傳三個互相垂直的方向，散得最開的在前面
function spreads(positions) {
  const count = positions.length / 3;
  const middle = [0, 0, 0];
  for (let i = 0; i < positions.length; i++) middle[i % 3] += positions[i] / count;
  const m = [0, 0, 0, 0, 0, 0]; // xx xy xz yy yz zz
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i] - middle[0], positions[i + 1] - middle[1], positions[i + 2] - middle[2]];
    m[0] += x * x;
    m[1] += x * y;
    m[2] += x * z;
    m[3] += y * y;
    m[4] += y * z;
    m[5] += z * z;
  }
  const times = ([x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[1] * x + m[3] * y + m[4] * z, m[2] * x + m[4] * y + m[5] * z];
  const strongest = avoid => {
    let v = avoid ? cross(avoid, Math.abs(avoid[1]) < 0.9 ? [0.01, 1, 0.02] : [1, 0.01, 0.02]) : [0.31, 0.87, 0.38];
    let size = 0;
    for (let i = 0; i < 24; i++) {
      let next = times(v);
      if (avoid) next = next.map((value, k) => value - dot(next, avoid) * avoid[k]);
      size = Math.hypot(...next);
      if (size < 1e-9) break;
      next = next.map(value => value / size);
      const moved = Math.abs(next[0] - v[0]) + Math.abs(next[1] - v[1]) + Math.abs(next[2] - v[2]);
      v = next;
      if (moved < 1e-5) break;
    }
    return { way: normalized(v), size: size / count };
  };
  const first = strongest(null);
  const second = strongest(first.way);
  const third = cross(first.way, second.way);
  return [first, second, { way: third, size: Math.max(0, dot(times(third), third)) / count }];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalized = v => {
  const length = Math.hypot(...v) || 1;
  return v.map(value => value / length);
};

// 木紋的方向。樹樁、木桶這種圓墩墩的，兩個橫的方向一樣寬，木紋就是剩下的那個方向
export function grainAxis(positions) {
  const [first, second, third] = spreads(positions);
  const isRound = second.size > first.size * 0.86 && third.size > first.size * 0.12;
  const isCube = isRound && third.size > first.size * 0.86;
  return isRound && !isCube ? third.way : first.way;
}

// 貼圖座標：[順著木紋幾公尺, 橫著幾公尺]。看到斷面的那兩頭，木紋隨便挑一個橫的方向
export function alongGrain(axis, x, y, z, normal) {
  const isEnd = Math.abs(dot(axis, normal)) > 0.8;
  const along = isEnd ? normalized(cross(normal, Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])) : axis;
  const across = normalized(cross(normal, along));
  const at = [x, y, z];
  return [dot(at, along), dot(at, across)];
}
