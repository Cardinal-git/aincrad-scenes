// 一條很長的崗，用來擋住還不該看見的東西（塔、湖）。gaps：在哪幾個方向開一道口。
import { distanceToSegment, smoothstep } from '../lib/math.js';

// line：[[x, y], …]；gaps：[{ from: {x,y}, toward: {x,y}, width }]，從 from 望向 toward 的那條線上是低的
export function createLongHill({ line, height, width = 118, reach = 420, gaps = [] }) {
  const sightlines = gaps.map(({ from, toward, width: opening = 84 }) => {
    const away = Math.hypot(toward.x - from.x, toward.y - from.y);
    return { from, opening, ux: (toward.x - from.x) / away, uy: (toward.y - from.y) / away };
  });
  const box = {
    left: Math.min(...line.map(p => p[0])) - reach, right: Math.max(...line.map(p => p[0])) + reach,
    bottom: Math.min(...line.map(p => p[1])) - reach, top: Math.max(...line.map(p => p[1])) + reach,
  };
  const aside = ({ from, ux, uy }, x, y) => ({ ahead: (x - from.x) * ux + (y - from.y) * uy, side: (x - from.x) * uy - (y - from.y) * ux });
  return {
    heightAt(x, y) {
      if (x < box.left || x > box.right || y < box.bottom || y > box.top) return 0;
      let distance = Infinity;
      for (let i = 0; i < line.length - 1; i++) distance = Math.min(distance, distanceToSegment(x, y, line[i], line[i + 1]).distance);
      if (distance > reach) return 0;
      let open = 0;
      for (const sightline of sightlines) {
        const { ahead, side } = aside(sightline, x, y);
        if (ahead > 0) open = Math.max(open, Math.exp(-((side / sightline.opening) ** 2)));
      }
      return height * Math.exp(-((distance / width) ** 2)) * (1 - 0.97 * open) * (1 - smoothstep(reach * 0.8, reach, distance));
    },
    // 望出去的那條線上不長樹
    isInSight: (x, y, length = 2600) => sightlines.some(sightline => {
      const { ahead, side } = aside(sightline, x, y);
      return ahead > 0 && ahead < length && Math.abs(side) < 20 + ahead * 0.02;
    }),
  };
}
