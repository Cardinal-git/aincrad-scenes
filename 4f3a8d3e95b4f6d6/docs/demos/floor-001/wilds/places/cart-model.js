// 兩輪的貨車：車斗、座位、車轅、輪子。約斯特和海因用的是同一款。面向 +z。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { sack, wheel } from './fittings.js';
import { PropBatch, box, drum } from './prop-batch.js';

export const CART = { seat: 1.02, bed: 0.72, wheel: 0.52 }; // 座位多高、車斗多高、輪子半徑
const SEAT_HEIGHT = CART.seat;
const BED_HEIGHT = CART.bed;
const WHEEL_RADIUS = CART.wheel;

// 車上可以坐的三個地方，車斜了也跟著斜。回傳 { x, y, sits }，x、y 是地圖座標
const PLACES = { driver: [-0.3, SEAT_HEIGHT + 0.07, 0.86], bench: [0, SEAT_HEIGHT + 0.07, -0.33], tail: [0, BED_HEIGHT + 0.34, -1.2] };
export function seatOnCart(group, name) {
  group.updateMatrixWorld();
  const [x, up, z] = PLACES[name];
  const at = group.localToWorld(new THREE.Vector3(x, up, z));
  const footing = name === 'tail' ? at.y - 2 : group.localToWorld(new THREE.Vector3(x, BED_HEIGHT, z + 0.45)).y; // 腳踩在車板上
  return { x: at.x, y: -at.z, sits: { height: at.y, footing } };
}

export function buildCart(materials, { isLoaded = true } = {}) {
  const batch = new PropBatch();
  const put = (geometry, material, color) => batch.add(geometry, material, color);
  // 面向 +z。車斗、兩側的板、座位、兩根車轅
  put(box(1.35, 0.09, 2.5).translate(0, BED_HEIGHT - 0.09, 0), 'wood', '#cbb08a');
  put(box(1.2, 0.07, 0.34).translate(0, BED_HEIGHT - 0.07, 1.41), 'wood', '#b89a74'); // 踏腳板：趕車的人兩隻腳都踩得到
  for (const side of [-0.66, 0.66]) {
    put(box(0.06, 0.34, 2.5).translate(side, BED_HEIGHT, 0), 'wood', '#b89a74');
    put(box(0.07, 0.08, 2.9).translate(side * 0.72, BED_HEIGHT - 0.12, 2.4), 'wood', '#a5876a');
  }
  put(box(1.35, 0.34, 0.06).translate(0, BED_HEIGHT, -1.22), 'wood', '#b89a74');
  put(box(1.3, 0.07, 0.42).translate(0, SEAT_HEIGHT, 0.86), 'wood', '#cbb08a');
  put(box(1.2, 0.07, 0.4).translate(0, SEAT_HEIGHT, -0.35), 'wood', '#cbb08a');
  put(
    drum(0.05, 0.05, 1.5, 8)
      .rotateZ(Math.PI / 2)
      .translate(0.75, WHEEL_RADIUS, -0.1),
    'wood',
    '#8d7257',
  );
  const sacks = [
    [-0.35, -0.84],
    [0.3, -0.8],
  ];
  for (const [x, z] of isLoaded ? sacks : [])
    sack(geometry => put(geometry.translate(x, BED_HEIGHT, z), 'wood', '#4a443d'), '#4a443d', 3); // 兩簍木炭
  const wheels = new PropBatch();
  wheel(
    (geometry, material, color) => wheels.add(geometry.translate(0, -WHEEL_RADIUS + 0.04, 0).rotateY(Math.PI / 2), material, color),
    WHEEL_RADIUS - 0.04,
  );
  return { body: batch.build('cart', materials), wheel: wheels.build('cart-wheel', materials) };
}
