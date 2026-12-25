// 架高的平板，兩頭各一段斜下去、接到地面的引道。只有數字，不引用 three.js。
// 走路的高度和看得到的石頭、木板都從 surface 來，人才不會走進板子裡。
import { lerp } from '../lib/math.js';
import { offsetFrom } from '../lib/offset.js';
import { groundHeight } from '../terrain/land.js';

// at：正中央 { x, y, tx, ty }；half：平的部分從中央往兩頭多長；halfWidth、rampHalf：平板和引道的半寬；
// top：板面多高；slope：引道每公尺降多少
export function rampedDeck({ at, half, halfWidth, rampHalf = halfWidth, top, slope }) {
  const lengthOf = side => {
    for (let out = 0; out < 12; out += 0.1) {
      const p = offsetFrom(at, 0, side * (half + out));
      if (groundHeight(p.x, p.y) >= top - slope * out) return out;
    }
    throw new Error('引道接不到地面');
  };
  const ramps = [-1, 1].map(side => ({ side, length: lengthOf(side) }));
  return {
    half,
    halfWidth,
    rampHalf,
    top,
    slope,
    ramps,
    // 兩側的邊線：引道比平板寬，中間斜斜收進來
    edges: [-1, 1].map(hand =>
      [
        [rampHalf, -half - ramps[0].length],
        [halfWidth, -half],
        [halfWidth, half],
        [rampHalf, half + ramps[1].length],
      ].map(([right, along]) => offsetFrom(at, hand * (right + 0.1), along)),
    ),
    // 這一點的板面有多高；不在上面就是 null
    surface(x, y) {
      const [dx, dy] = [x - at.x, y - at.y];
      const along = dx * at.tx + dy * at.ty;
      const right = Math.abs(dx * at.ty - dy * at.tx);
      const out = Math.abs(along) - half;
      if (out <= 0) return right <= halfWidth ? top : null;
      const { length } = ramps[along < 0 ? 0 : 1];
      return out <= length && right <= lerp(halfWidth, rampHalf, out / length) ? top - slope * out : null;
    },
  };
}
