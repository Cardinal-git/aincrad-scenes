// 折線的重新取樣、磨圓與左右擺動。路、溪、小徑都用它。
import { lerp, smoothstep, clamp, TAU } from './math.js';

export function cumulativeLength(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  return lengths;
}

export function resample(points, step) {
  const lengths = cumulativeLength(points);
  const total = lengths.at(-1);
  const count = Math.round(total / step);
  const result = [];
  let segment = 0;
  for (let k = 0; k <= count; k++) {
    const target = (total * k) / count;
    while (segment < lengths.length - 2 && lengths[segment + 1] < target) segment++;
    const t = (target - lengths[segment]) / (lengths[segment + 1] - lengths[segment]);
    const a = points[segment];
    const b = points[segment + 1];
    result.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  return result;
}

// 用前後各 reach 個點的平均磨圓；兩端不動
export function smooth(points, reach) {
  return points.map((point, i) => {
    const width = Math.min(reach, i, points.length - 1 - i);
    if (width === 0) return point;
    let x = 0;
    let y = 0;
    for (let k = -width; k <= width; k++) {
      x += points[i + k][0];
      y += points[i + k][1];
    }
    return [x / (2 * width + 1), y / (2 * width + 1)];
  });
}

// 讓線左右擺，路才不會太直；頭尾各 90 公尺收回來
export function sway(points, amplitude, wavelength) {
  const lengths = cumulativeLength(points);
  const total = lengths.at(-1);
  return points.map((point, i) => {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(points.length - 1, i + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy);
    const ends = smoothstep(0, 90, lengths[i]) * smoothstep(0, 90, total - lengths[i]);
    const offset = amplitude * Math.sin((lengths[i] / wavelength) * TAU) * ends;
    return [point[0] - (dy / length) * offset, point[1] + (dx / length) * offset];
  });
}

export function valueAt(values, position) {
  const i = clamp(Math.floor(position), 0, values.length - 2);
  return lerp(values[i], values[i + 1], position - i);
}
