// 布和帶子怎麼做：繞著身體垂下的布（裙襬、圍裙、披風），和貼著身體繞一圈的帶子（腰帶、背帶、圍巾）。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { blendedDistance } from '../beasts/sculpt.js';
import { TAU, lerp } from '../lib/math.js';
import { STUFF, markStuff } from './stuff.js';

const TRIM_FROM = 0.95; // 最下面這一截換成滾邊的顏色

function gridIndex(rows, columns) {
  const across = columns + 1;
  const index = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * across + column;
      index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1);
    }
  }
  return index;
}

function skinned({ positions, colors, skinIndex, skinWeight, index }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// from、to：從正前方起算，繞到哪（弧度）；radius 由上到下；bones(橫, 前後, 由上到下) 回傳跟著哪幾根骨頭
export function drape(
  {
    top,
    bottom,
    radius,
    from = 0,
    to = TAU,
    columns,
    rows,
    flat = 1.18,
    depth = 1,
    trim,
    fill,
    bones,
    wave = 0,
    foldsAround = 8,
    profile,
    pleats, // (t, angle) → [往外推幾倍, 明暗]；沒給就用 wave 的小波紋
    stuff = STUFF.cloth,
  },
  boneIndex,
) {
  // 滾邊的上緣放兩排貼在一起的點，顏色才不會糊開
  const lines = Array.from({ length: rows }, (_, i) => (i / rows) * TRIM_FROM);
  lines.push(TRIM_FROM, TRIM_FROM + 0.004, 1);
  const base = new THREE.Color(fill);
  const edge = new THREE.Color(trim ?? fill);
  const shade = new THREE.Color();
  const made = { positions: [], colors: [], skinIndex: [], skinWeight: [], index: gridIndex(lines.length - 1, columns) };
  const spots = [];
  for (const t of lines) {
    for (let column = 0; column <= columns; column++) {
      const share = column / columns;
      const angle = lerp(from, to, share);
      const folds = angle * foldsAround + Math.sin(angle * 3) * 1.3;
      const [pleat, light] = pleats ? pleats(t, angle) : [1 + wave * t * Math.sin(folds), 1 + 0.2 * t * Math.sin(folds)];
      const [height, wide, deep] = profile
        ? profile(t, angle)
        : [lerp(top, bottom, t), flat, depth].map((value, i) => (i ? value * lerp(radius[0], radius[1], t ** 0.85) : value));
      const sx = Math.sin(angle);
      const cz = Math.cos(angle);
      made.positions.push(sx * wide * pleat, height, cz * deep * pleat);
      shade.copy(t > TRIM_FROM ? edge : base).multiplyScalar((0.84 + 0.2 * t) * light);
      made.colors.push(shade.r, shade.g, shade.b);
      const pulls = bones(sx, cz, t).filter(([, weight]) => weight > 0.001);
      const total = pulls.reduce((sum, [, weight]) => sum + weight, 0);
      for (let slot = 0; slot < 4; slot++) {
        const [bone, weight] = pulls[slot] ?? [pulls[0][0], 0];
        made.skinIndex.push(boneIndex[bone]);
        made.skinWeight.push(weight / total);
      }
      spots.push([share, Math.max(0.002, t)]);
    }
  }
  return markStuff(skinned(made), stuff, { at: i => spots[i] });
}

// 從外面往中心走，碰到身體的地方
function surfaceToward(shapes, centre, direction, lift) {
  for (let away = 0.42; away > 0.02; away -= 0.004) {
    const point = centre.clone().addScaledVector(direction, away);
    if (blendedDistance(shapes, point.x, point.y, point.z) < lift) return point;
  }
  return centre.clone().addScaledVector(direction, 0.1);
}

// 貼著身體繞一圈的帶子。centre 圓心，axis 帶子繞著哪個方向轉，width 多寬，lift 離身體多遠
export function wrapBand(
  {
    shapes,
    centre,
    axis = [0, 1, 0],
    width,
    lift = 0.006,
    steps = 28,
    from = 0,
    to = TAU,
    color,
    bone,
    stuff = STUFF.leather,
    thick = 0.006,
  },
  boneIndex,
) {
  const middle = new THREE.Vector3(...centre);
  const up = new THREE.Vector3(...axis).normalize();
  const side = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
  const front = new THREE.Vector3().crossVectors(side, up).normalize();
  const made = { positions: [], colors: [], skinIndex: [], skinWeight: [], index: gridIndex(3, steps) };
  const tint = new THREE.Color(color);
  const spots = [];
  const profile = [
    [-0.5, -0.4],
    [-0.5, 1],
    [0.5, 1],
    [0.5, -0.4],
  ]; // 剖面：上下兩緣往裡收，看得出厚度
  const direction = new THREE.Vector3();
  profile.forEach(([across, out], line) => {
    for (let i = 0; i <= steps; i++) {
      const angle = lerp(from, to, i / steps);
      direction.copy(front).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
      const at = middle.clone().addScaledVector(up, across * width);
      const point = surfaceToward(shapes, at, direction, lift + thick * out);
      made.positions.push(point.x, point.y, point.z);
      const shade = line === 0 || line === 3 ? 0.62 : 1;
      made.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      made.skinIndex.push(boneIndex[bone], 0, 0, 0);
      made.skinWeight.push(1, 0, 0, 0);
      spots.push([i / steps, 0]);
    }
  });
  return markStuff(skinned(made), stuff, { at: i => spots[i] });
}
