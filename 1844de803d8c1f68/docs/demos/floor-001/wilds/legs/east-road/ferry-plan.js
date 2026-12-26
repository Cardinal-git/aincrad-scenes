// 渡口的位置：河從哪裡到哪裡、碼頭多高、船怎麼走。只有數字，不引用 three.js。
import { clamp, easeFactor, smoothstep } from '../../lib/math.js';
import { floorHeight, registerDeck } from '../../places/floors.js';
import { STREAM, SPOTS, distanceToStream, land } from '../../terrain/land.js';

const { landing } = SPOTS;
export const { tx, ty } = landing;
export const onLine = away => ({ x: landing.x + tx * away, y: landing.y + ty * away, tx, ty });

// 沿著路往河裡走，水從哪裡開始、到哪裡結束
function findBanks() {
  let near = null;
  for (let away = 0; away < 70; away += 0.25) {
    const { x, y } = onLine(away);
    const isWater = distanceToStream(x, y) < 3.4;
    if (isWater && near === null) near = away;
    if (!isWater && near !== null) return { near, far: away };
  }
  throw new Error('渡口前面沒有河');
}
export const BANKS = findBanks();
// 人在河的東岸，也就是美黛那一邊
export const isAcross = ({ x, y }) => (x - landing.x) * tx + (y - landing.y) * ty > (BANKS.near + BANKS.far) / 2;
export const RAFT = { length: 4.6, width: 3.0 };
const SPEED = 2.1;
export const WEST_DOCK = onLine(BANKS.near - 1.2);
export const EAST_DOCK = onLine(BANKS.far + 1.2);
export const aside = (away, right) => {
  const { x, y } = onLine(away);
  return { x: x + ty * right, y: y - tx * right, tx, ty };
};
// 渡口的火盆；對岸朝著水的長凳：約爾格和相馬坐左邊，右邊空著
export const BRAZIER = aside(BANKS.near - 4.4, -2.6);
export const BENCH = { away: BANKS.far + 5.0, right: 3.4 };
const back = Math.atan2(-ty, -tx);
export const DOCK_BENCH = { ...aside(BENCH.away - 0.1, BENCH.right + 0.5), heading: back };
export const DOCK_SEAT = { ...aside(BENCH.away - 0.1, BENCH.right - 0.5), heading: back };
export const DOCK_REACH = 3.4; // 碼頭伸進水裡多遠
const START = BANKS.near + DOCK_REACH + RAFT.length / 2 - 0.4;
const END = BANKS.far - DOCK_REACH - RAFT.length / 2 + 0.4;

const waterAt = () => {
  const { waterLevel } = land();
  const at = onLine((BANKS.near + BANKS.far) / 2);
  let best = 0;
  STREAM.forEach(([x, y], i) => {
    if (Math.hypot(x - at.x, y - at.y) < Math.hypot(STREAM[best][0] - at.x, STREAM[best][1] - at.y)) best = i;
  });
  return waterLevel[best];
};
export const WATER = waterAt();
export const DECK = WATER + 0.72; // 碼頭的木板有多高
export const DOCK_STEP = { reach: 1.6, slope: 0.25 };

// 這一點在碼頭上的話，木板有多高；不在就是 null
function dockHeight(x, y) {
  const dx = x - landing.x;
  const dy = y - landing.y;
  const away = dx * tx + dy * ty;
  const aside = Math.abs(dx * ty - dy * tx);
  if (aside > 1.45) return null;
  // 板子從岸上 3.6 公尺開始；再往外是一塊斜的踏板
  const inland = Math.max(BANKS.near - away, away - BANKS.far) - 3.6;
  if (inland > DOCK_STEP.reach || (away > BANKS.near + DOCK_REACH && away < BANKS.far - DOCK_REACH)) return null;
  return DECK - DOCK_STEP.slope * Math.max(0, inland);
}

const DOCKS = [
  [BANKS.near - 3.6 - DOCK_STEP.reach, BANKS.near + DOCK_REACH],
  [BANKS.far + 3.6 + DOCK_STEP.reach, BANKS.far - DOCK_REACH],
];
registerDeck(dockHeight, 'wood', DOCKS.flatMap(ends => [-1.52, 1.52].map(right => ends.map(away => aside(away, right)))));

// 渡船怎麼走。畫面上的船在 ferry.js
export class RaftMotion {
  constructor() {
    this.away = START;
    this.target = START;
    this.speed = 0;
    this.time = 0;
  }

  get place() {
    return onLine(this.away);
  }

  get isMoving() {
    return Math.abs(this.target - this.away) > 0.12;
  }

  get isWest() {
    return this.away < (START + END) / 2;
  }

  // 站在船上的人：面向要去的那一岸，手拉著左邊（或右邊）的纜繩
  get seat() {
    const isBack = this.target < this.away - 0.1;
    const heading = Math.atan2(ty, tx) + (isBack ? Math.PI - 0.55 : 0.55); // 身體朝著繩子轉一點
    const { x, y } = this.place;
    return {
      x: x - ty * 0.75,
      y: y + tx * 0.75,
      heading,
      lift: WATER + 0.26 + this.bob - floorHeight(x - ty * 0.75, y + tx * 0.75),
      moves: true,
    };
  }

  get bob() {
    return 0.03 * Math.sin(this.time * 1.3) + 0.02 * Math.sin(this.time * 2.1);
  }

  pull() {
    this.target = this.isWest ? END : START;
  }

  update(dt) {
    this.time += dt;
    const left = this.target - this.away;
    const wanted =
      Math.sign(left) * SPEED * smoothstep(0, 2.2, Math.abs(left)) * (0.75 + 0.35 * Math.max(0, Math.sin(this.time * 2.4)));
    this.speed += (clamp(wanted, -SPEED, SPEED) - this.speed) * easeFactor(dt, 1.8);
    if (Math.abs(left) > 0.1) this.away += this.speed * dt;
  }

  // 船靠在這一岸時，站在碼頭哪裡可以上船；另一岸的同一個地方
  boardingSpot() {
    return onLine(this.isWest ? START - RAFT.length / 2 - 0.9 : END + RAFT.length / 2 + 0.9);
  }

  otherSpot() {
    return onLine(this.isWest ? END + RAFT.length / 2 + 0.9 : START - RAFT.length / 2 - 0.9);
  }
}
