// 街上反覆會用到的小東西：桌子、長凳、木箱、桶子、曬衣繩、布棚、燈、井。都立在原點，底部貼地。
// put(形狀, 材質, 顏色)：由呼叫的人決定擺哪裡。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { box, drum, rock } from './prop-batch.js';
import { seatMark } from './seats.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const IRON = '#3b3733';

export function table(put, { width = 1.8, depth = 0.8, height = 0.78, color = WOOD } = {}) {
  put(box(width, 0.07, depth).translate(0, height - 0.07, 0), 'wood', color);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      put(box(0.08, height - 0.07, 0.08).translate(x * (width / 2 - 0.1), 0, z * (depth / 2 - 0.1)), 'wood', DARK_WOOD);
}

export function bench(put, { length = 1.5, back = false } = {}) {
  put(box(length, 0.07, 0.38).translate(0, 0.4, 0), 'wood', WOOD);
  for (const side of [-1, 1]) put(box(0.09, 0.42, 0.32).translate(side * (length / 2 - 0.14), 0, 0), 'wood', DARK_WOOD);
  put(seatMark(length - 0.1, 0.47, { isTwoSided: !back }), 'seat');
  if (!back) return;
  for (const height of [0.62, 0.84]) put(box(length, 0.13, 0.045).translate(0, height, -0.2), 'wood', WOOD);
  for (const side of [-1, 1]) put(box(0.07, 0.95, 0.06).translate(side * (length / 2 - 0.14), 0, -0.2), 'wood', DARK_WOOD);
}

export function crate(put, size = 0.62, color = WOOD) {
  put(box(size, size, size), 'wood', color);
  for (const side of [-1, 1]) {
    put(box(size + 0.03, 0.07, size + 0.03).translate(0, side > 0 ? size - 0.07 : 0.0, 0), 'wood', DARK_WOOD);
    put(box(0.07, size, size + 0.03).translate((side * size) / 2, 0, 0), 'wood', DARK_WOOD);
  }
}

export function barrel(put, { radius = 0.3, height = 0.8, color = '#b08d66' } = {}) {
  const half = height / 2;
  put(new THREE.CylinderGeometry(radius * 1.12, radius, half, 12).translate(0, half / 2, 0), 'wood', color);
  put(new THREE.CylinderGeometry(radius, radius * 1.12, half, 12).translate(0, half * 1.5, 0), 'wood', color);
  for (const at of [0.16, 0.84])
    put(new THREE.TorusGeometry(radius * 1.05, 0.014, 5, 16).rotateX(Math.PI / 2).translate(0, height * at, 0), 'plain', IRON);
}

// 兩根柱子一條繩，上面晾著布。colors 一塊一種顏色
export function clothesline(put, { length = 5, height = 2.1, colors }) {
  for (const side of [-1, 1]) put(drum(0.045, 0.06, height, 6).translate((side * length) / 2, 0, 0), 'wood', DARK_WOOD);
  put(new THREE.CylinderGeometry(0.011, 0.011, length, 4).rotateZ(Math.PI / 2).translate(0, height - 0.08, 0), 'plain', '#b59b6d');
  const each = length / (colors.length + 0.6);
  colors.forEach((color, i) => {
    const wide = each * 0.8;
    const tall = 0.85 + 0.5 * hash(i, 171);
    const cloth = new THREE.PlaneGeometry(wide, tall, 4, 3);
    const position = cloth.attributes.position;
    for (let v = 0; v < position.count; v++)
      position.setZ(v, 0.05 * Math.sin(position.getX(v) * 9 + i) * (0.5 - position.getY(v) / tall));
    cloth.computeVertexNormals();
    const at = (i + 0.8) * each - length / 2;
    const flip = cloth.clone().rotateY(Math.PI);
    for (const side of [cloth, flip]) put(side.translate(at, height - 0.08 - tall / 2, 0), 'linen', color, 0.05);
  });
}

// 斜斜的布棚，搭在店門前
export function awning(put, { width = 3.4, reach = 1.7, height = 2.35, color = '#a8563f', stripe = '#e4d8bd' }) {
  const strips = 7;
  for (let i = 0; i < strips; i++) {
    const piece = new THREE.BoxGeometry(width / strips, 0.03, reach)
      .rotateX(0.24)
      .translate((i + 0.5 - strips / 2) * (width / strips), height, 0);
    put(piece, 'linen', i % 2 ? stripe : color, 0.04);
  }
  for (const side of [-1, 1])
    put(drum(0.04, 0.05, height - 0.18, 6).translate(side * (width / 2 - 0.05), 0, reach / 2 - 0.08), 'wood', DARK_WOOD);
}

// 掛燈的柱子；回傳燈的高度，發亮的部分由呼叫的人放進 glow
export function lampPost(put, height = 2.9) {
  put(drum(0.055, 0.08, height, 7), 'wood', DARK_WOOD);
  put(box(0.5, 0.06, 0.06).translate(0.22, height - 0.16, 0), 'wood', DARK_WOOD);
  return { x: 0.42, y: height - 0.55 };
}

export function well(put) {
  const stones = 13;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < stones; i++) {
      const angle = ((i + (row % 2) / 2) / stones) * TAU;
      const stone = box(0.46, 0.27, 0.3)
        .translate(0, row * 0.275, 0.92)
        .rotateY(angle);
      put(stone, 'stone', i % 3 ? '#c6bfb1' : '#aca596');
    }
  }
  put(new THREE.CylinderGeometry(0.8, 0.8, 0.02, 20).translate(0, 0.42, 0), 'plain', '#26343a', 0);
  for (const side of [-1, 1]) put(box(0.13, 2.3, 0.13).translate(side * 1.0, 0, 0), 'wood', DARK_WOOD);
  put(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8).rotateZ(Math.PI / 2).translate(0, 1.72, 0), 'wood', WOOD);
  for (const side of [-1, 1])
    put(new THREE.BoxGeometry(2.6, 0.06, 0.95).rotateX(side * 0.62).translate(0, 2.36, side * 0.38), 'roof', '#c9b7a4');
  put(new THREE.CylinderGeometry(0.009, 0.009, 0.75, 4).translate(0.2, 1.35, 0), 'plain', '#b59b6d');
  put(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 9).translate(0.2, 0.9, 0), 'wood', WOOD);
}

export function wheel(put, radius = 0.5) {
  put(new THREE.TorusGeometry(radius, 0.045, 6, 20).translate(0, radius, 0), 'wood', '#b08d66');
  put(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 9).rotateX(Math.PI / 2).translate(0, radius, 0), 'wood', DARK_WOOD);
  for (let i = 0; i < 4; i++)
    put(new THREE.CylinderGeometry(0.02, 0.02, radius * 2, 5).rotateZ((i / 4) * Math.PI).translate(0, radius, 0), 'wood', WOOD);
}

export function pileOfStones(put, count, spread, color = '#c3bdae', seed = 0) {
  for (let i = 0; i < count; i++) {
    const away = spread * Math.sqrt(hash(i, 181 + seed));
    const angle = hash(i, 182 + seed) * TAU;
    const lift = Math.max(0, (1 - away / spread) * 0.55 * hash(i, 183 + seed));
    const block = box(0.36 + 0.2 * hash(i, 184), 0.26, 0.26)
      .rotateY(angle * 3)
      .translate(Math.cos(angle) * away, lift, Math.sin(angle) * away);
    put(block, 'plain', i % 3 ? color : '#a9a293', 0.2);
  }
}

export function sack(put, color = '#b8a27c', seed = 0) {
  put(rock(0.3, seed, { flatness: 0.85 }).translate(0, 0.2, 0), 'linen', color);
  put(new THREE.CylinderGeometry(0.05, 0.09, 0.12, 7).translate(0, 0.47, 0), 'linen', color);
}
