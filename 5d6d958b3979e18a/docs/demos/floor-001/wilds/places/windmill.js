// 白牆風車：往上收的塔、木頭的帽子、四片格子架上綁著布的葉片。sail 是 0 就只有塔身。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { groundHeight } from '../terrain/land.js';
import { PropBatch, box, cone, drum } from './prop-batch.js';

const WHITE = new THREE.Color(1.75, 1.68, 1.55); // 灰泥貼圖偏暗，刷白的塔要比白還亮一點
const DARK_WOOD = '#7d5f45';
const HUB_OUT = 0.9; // 葉片的軸伸出牆外多少

// 四片葉片，軸心在原點，朝 +z
function buildSails(length, low) {
  const batch = new PropBatch();
  for (let i = 0; i < 4; i++) {
    const add = (geometry, color, variation) => batch.add(geometry.rotateZ((i * Math.PI) / 2), 'plain', color, variation);
    add(box(0.2, length, 0.16), DARK_WOOD, 0.15);
    const width = length * 0.2;
    // 布不是平的：靠軸的那頭斜一點，尾端比較平
    const cloth = new THREE.PlaneGeometry(width, length * 0.76, 2, low ? 2 : 6);
    const { position } = cloth.attributes;
    for (let k = 0; k < position.count; k++) {
      const [x, y] = [position.getX(k), position.getY(k)];
      const inner = 0.5 - y / (length * 0.76);
      position.setZ(k, (x / width) * (0.25 + 0.5 * inner) + 0.12 * Math.sin((0.5 - Math.abs(x / width)) * 3));
    }
    const back = cloth.clone();
    back.index.array.reverse();
    for (const side of [cloth, back]) add(side.translate(width / 2 + 0.08, length * 0.6, 0), '#eadfc8', 0.1);
    for (let k = 0; k < (low ? 3 : 7); k++)
      add(box(width + 0.12, 0.05, 0.05).translate(width / 2 + 0.05, length * (0.24 + (0.72 * k) / (low ? 2 : 6)), -0.02), DARK_WOOD, 0.1);
    add(box(0.06, length * 0.76, 0.06).translate(width + 0.08, length * 0.22, 0), DARK_WOOD, 0.1);
  }
  batch.add(new THREE.SphereGeometry(0.42, 10, 7), 'plain', '#5f4a38', 0);
  return batch;
}

export function createWindmill(batch, glow, mill, materials, { low, id }) {
  const { x, y, height, base, sail, facing } = mill;
  const ground = groundHeight(x, y);
  const turn = facing + Math.PI / 2;
  const top = base * 0.66;
  const put = (geometry, material, color, variation) => batch.add(geometry.rotateY(turn).translate(x, ground, -y), material, color, variation);
  const sides = low ? 10 : 18;
  put(drum(base + 0.25, base + 0.4, 1.1, sides).translate(0, -0.4, 0), 'stone', '#b9b2a4');
  put(drum(top, base, height, sides).translate(0, 0.4, 0), 'plaster', WHITE, 0.05);
  put(drum(top + 0.32, top + 0.32, 0.35, sides).translate(0, height + 0.2, 0), 'wood', DARK_WOOD);
  const wallAt = up => base + ((top - base) * up) / height;
  put(box(1.5, 2.3, 0.3).translate(0, 0.4, wallAt(1.2) - 0.02), 'wood', '#8f6f52');
  put(box(1.9, 0.22, 0.5).translate(0, 2.7, wallAt(2.7) + 0.02), 'wood', DARK_WOOD);
  for (let i = 0; i < 3; i++) put(box(2.2 - i * 0.2, 0.18, 0.5).translate(0, 0.02 + i * 0.16, wallAt(0) + 0.75 - i * 0.3), 'stone', '#b9b2a4');
  for (const [up, side] of [
    [height * 0.38, 0.55],
    [height * 0.6, -0.4],
    [height * 0.78, 0.35],
  ]) {
    const pane = (w, h, out) => box(w, h, 0.12).translate(0, up, wallAt(up) + out).rotateY(side);
    put(pane(0.95, 1.25, 0.0), 'wood', DARK_WOOD);
    put(pane(0.7, 1.0, 0.06), 'plain', '#2b2f33', 0);
    glow.add(pane(0.66, 0.95, 0.09).rotateY(turn).translate(x, ground, -y), 'glow', '#ffc977');
  }
  if (!sail) {
    // 沒有蓋完的那一座：平的木頭平臺，圍一圈矮欄杆
    put(drum(top + 0.7, top + 0.5, 0.2, sides).translate(0, height + 0.5, 0), 'wood', '#a5876a');
    for (let i = 0; i < 9; i++) {
      const post = drum(0.05, 0.05, 0.95, 5).translate(0, height + 0.7, top + 0.55);
      put(post.rotateY((i / 9) * Math.PI * 2), 'wood', DARK_WOOD);
    }
    put(new THREE.TorusGeometry(top + 0.55, 0.05, 5, 24).rotateX(Math.PI / 2).translate(0, height + 1.6, 0), 'wood', DARK_WOOD);
    return { ...mill, ground, sails: null, solid: { x, y, radius: base + 0.4 } };
  }
  put(cone(top + 0.55, top * 1.25, sides).translate(0, height + 0.5, 0), 'roof', new THREE.Color(1.5, 0.66, 0.46));
  const hubUp = height + 0.55 + top * 0.32;
  put(new THREE.CylinderGeometry(0.2, 0.26, top + HUB_OUT + 0.4, 8).rotateX(Math.PI / 2).translate(0, hubUp, (top + HUB_OUT) / 2), 'wood', DARK_WOOD);
  const [mesh] = buildSails(sail, low).build(`sails-${id}`, materials);
  mesh.position.set(x + Math.sin(turn) * (top + HUB_OUT), ground + hubUp, -y + Math.cos(turn) * (top + HUB_OUT));
  mesh.rotation.set(0, turn, 0, 'YXZ');
  return { ...mill, ground, sails: mesh, solid: { x, y, radius: base + 0.4 } };
}
