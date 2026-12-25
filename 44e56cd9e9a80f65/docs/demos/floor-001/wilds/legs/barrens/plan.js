// 荒野上東西的位置。只有數字，不引用 three.js。
import { lerp } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { registerDeck } from '../../places/floors.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';

const headingOf = ({ tx, ty }) => Math.atan2(ty, tx);

// 碼頭：從岸邊伸進乾掉的湖，三十步長，水平的；底下的地越來越低
export const JETTY = { ...SPOTS.jetty, long: 26, half: 1.05 };
export const JETTY_TOP = groundHeight(JETTY.x, JETTY.y) + 0.55;
export const onJetty = (forward, right = 0, facing = 0) => ({
  ...offsetFrom(JETTY, right, forward),
  heading: headingOf(JETTY) + facing,
});
registerDeck((x, y) => {
  const [dx, dy] = [x - JETTY.x, y - JETTY.y];
  const forward = dx * JETTY.tx + dy * JETTY.ty;
  const right = dx * JETTY.ty - dy * JETTY.tx;
  if (Math.abs(right) > JETTY.half || forward > JETTY.long || forward < -2.4) return null;
  return forward < 0 ? lerp(groundHeight(x, y), JETTY_TOP, (forward + 2.4) / 2.4) : JETTY_TOP;
}, 'wood', [[[-1, -2.4], [-1, JETTY.long + 0.12], [1, JETTY.long + 0.12], [1, -2.4]].map(([side, forward]) => offsetFrom(JETTY, side * (JETTY.half + 0.12), forward))]);

// 船停在碼頭尾端右邊，坐在乾掉的湖底，有一點歪
const beside = offsetFrom(JETTY, 4.6, JETTY.long - 5);
export const BOAT = { ...beside, tx: JETTY.tx, ty: JETTY.ty, long: 9.4, half: 1.55, side: 1.35 };
// 每年放長一截的那條繩子，和量水位的木尺
export const GAUGE = offsetFrom(JETTY, -1.5, JETTY.long - 1.2);

// 舊的溝：甲蟲推著球走過去，都是直的。angle 是方向，at 是中間點
export const FURROWS = [
  [-32, 26, 0.35, 74],
  [-8, -30, 2.7, 88],
  [22, 34, 1.15, 70],
  [46, -24, 0.05, 92],
  [70, 40, 2.1, 66],
].map(([forward, right, angle, long]) => ({ ...offsetFrom(SPOTS.furrows, right, forward), angle, long }));
export const alongFurrow = ({ x, y, angle, long }, t) => ({
  x: x + Math.cos(angle) * long * (t - 0.5),
  y: y + Math.sin(angle) * long * (t - 0.5),
  heading: angle,
});

// 卡在石頭上的那一顆球
export const STUCK = SPOTS.stuck;
export const LISTEN = SPOTS.listen;
export const FAR_END = pointOnRoad(STOP_AT.sticks);
