// 可以坐的地方。家具自己報：坐在哪一點、多高、面向哪裡。居民和玩家要坐下時來這裡找，不自己填座標。
// 家具做好的時候用 put(seatMark(...), 'seat') 報名；它跟著家具一起轉、一起搬，所以永遠對得上。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { distance, wrapAngle } from '../lib/math.js';
import { perLeg } from '../legs/current.js';

const seatsHere = perLeg(() => []); // { x, y, height 座面在世界裡多高, heading, isTwoSided 兩邊都能坐 }

// 記號：每個座位三個點（座面中央、前面、右邊），不會畫出來。width 有多寬就分幾個位子
export function seatMark(width, height, { isTwoSided = false, z = 0, each = 0.62 } = {}) {
  const count = Math.max(1, Math.floor(width / each));
  const points = [];
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * width;
    points.push(x, height, z, x, height, z + 1, x + 1, height, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(points.length).fill(0), 3));
  geometry.userData.isTwoSided = isTwoSided;
  return geometry;
}

// PropBatch 收到記號時叫這個。positions 已經是世界座標（three.js 的）
export function registerSeats({ positions, isTwoSided }) {
  for (let i = 0; i < positions.length; i += 9) {
    const [x, height, z, fx, , fz] = positions.slice(i, i + 9);
    const seat = { x, y: -z, height, heading: Math.atan2(-(fz - z), fx - x), isTwoSided };
    if (!seatsHere().some(one => distance(one, seat) < 0.1 && Math.abs(one.height - height) < 0.1)) seatsHere().push(seat);
  }
}

// 離 spot 最近、還沒有人的座位；面向跟 heading 差太多的不算。沒有就回傳 null
export function seatNear(spot, { within = 1.3, isTaken = () => false } = {}) {
  let best = null;
  for (const seat of seatsHere()) {
    const away = distance(seat, spot);
    if (away > within || isTaken(seat)) continue;
    const turn = spot.heading === undefined ? 0 : Math.abs(wrapAngle(spot.heading - seat.heading));
    const flips = seat.isTwoSided && turn > Math.PI / 2;
    const cost = away + 0.35 * (flips ? Math.PI - turn : turn);
    if (!best || cost < best.cost) best = { cost, seat, flips };
  }
  if (!best) return null;
  const { seat, flips } = best;
  return { ...seat, id: seat, heading: wrapAngle(seat.heading + (flips ? Math.PI : 0)) };
}
