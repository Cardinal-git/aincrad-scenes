// 起點之鎮的城門、門後的街，和遠遠看見的黑鐵宮、迷宮塔。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { SPOTS, pointOnRoad } from '../terrain/land.js';
import { PropBatch, box, cone, drum, offsetFrom, placeAt } from './prop-batch.js';

const STONE = '#c9c3b6';
const STONE_DARK = '#a49e92';
const TIMBER = '#8d7257';
const SLATE = '#8fa0ad';
const DARK = '#15130f';
const GATE_BACK = -7; // 門樓中心在城門點後面幾公尺

const GATE = { halfPassage: 2.7, passageHeight: 6.2, halfWidth: 9.4, height: 11.5, depth: 8 };
const TOWER_HEIGHT = 15.5;

// 中間那一塊：一面牆，挖出拱門
function archedBlock() {
  const { halfPassage, passageHeight, halfWidth, height, depth } = GATE;
  const wall = new THREE.Shape();
  wall.moveTo(-halfWidth, 0);
  wall.lineTo(-halfPassage, 0);
  wall.lineTo(-halfPassage, passageHeight - halfPassage);
  wall.absarc(0, passageHeight - halfPassage, halfPassage, Math.PI, 0, true);
  wall.lineTo(halfPassage, 0);
  wall.lineTo(halfWidth, 0);
  wall.lineTo(halfWidth, height);
  wall.lineTo(-halfWidth, height);
  return new THREE.ExtrudeGeometry(wall, { depth, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -depth / 2);
}

// 兩坡的屋頂，屋脊沿 x
function gableRoof(width, rise, depth) {
  const end = new THREE.Shape();
  end.moveTo(-depth / 2, 0);
  end.lineTo(depth / 2, 0);
  end.lineTo(0, rise);
  return new THREE.ExtrudeGeometry(end, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(Math.PI / 2);
}

function addGateTower(add, side) {
  const right = side * 11.4;
  add(drum(4.0, 4.5, TOWER_HEIGHT, 16), 'stone', STONE, { right });
  add(drum(4.75, 4.0, 1.1, 16), 'stone', STONE_DARK, { right, height: TOWER_HEIGHT - 0.6 });
  add(drum(4.7, 4.75, 0.9, 16), 'stone', STONE, { right, height: TOWER_HEIGHT + 0.5 });
  add(cone(5.3, 6.6, 16), 'roof', SLATE, { right, height: TOWER_HEIGHT + 1.4 });
  for (const height of [4.2, 8.6, 12.4]) add(box(0.36, 1.5, 0.3), 'plain', DARK, { right, forward: 4.3, height });
}

export function buildGatehouse(materials) {
  const batch = new PropBatch();
  const { halfWidth, height, depth } = GATE;
  const add = (geometry, material, color, { right = 0, forward = 0, height: up = 0 } = {}) => {
    batch.add(placeAt(SPOTS.gate, geometry, { right, forward: GATE_BACK + forward, height: up - 0.25 }), material, color);
  };
  add(archedBlock(), 'stone', STONE);
  add(box(halfWidth * 2 + 0.6, 0.5, depth + 0.7), 'stone', STONE_DARK, { height });
  for (let i = -4; i <= 4; i++) {
    for (const forward of [-depth / 2, depth / 2]) {
      add(box(1.15, 1.2, 0.6), 'stone', STONE, { right: i * 2.05, forward, height: height + 0.5 });
    }
  }
  // 門上的木造守望間
  add(box(9.6, 3.6, 5.2), 'plaster', '#d8ccb4', { height: height + 0.5 });
  for (const right of [-4.75, -1.6, 1.6, 4.75]) {
    for (const forward of [-2.62, 2.62]) add(box(0.28, 3.6, 0.16), 'wood', TIMBER, { right, forward, height: height + 0.5 });
  }
  add(box(9.9, 0.28, 5.5), 'wood', TIMBER, { height: height + 2.2 });
  add(gableRoof(10.8, 3.4, 6.6), 'roof', SLATE, { height: height + 4.1 });
  for (const right of [-3.1, 0, 3.1]) add(box(1.1, 1.1, 0.12), 'plain', DARK, { right, forward: 2.66, height: height + 2.7 });
  // 拉起來的柵門
  for (let i = -4; i <= 4; i++) add(box(0.14, 1.3, 0.14), 'wood', TIMBER, { right: i * 0.55, forward: 1.2, height: 4.9 });
  addGateTower(add, -1);
  addGateTower(add, 1);
  return batch.build('gatehouse', materials);
}

export function buildStreet(materials, rows) {
  const batch = new PropBatch();
  const gate = pointOnRoad(0);
  const inward = { x: gate.x, y: gate.y, tx: -gate.tx, ty: -gate.ty };
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const wide = 10.4;
      const tall = side < 0 ? 8.2 : 9.4;
      const spot = { ...inward, ...offsetFrom(inward, side * 10.5, 26 + i * 12.5) };
      const add = (geometry, material, color, { right = 0, forward = 0, height = 0 } = {}) => {
        batch.add(placeAt(spot, geometry, { right, forward, height }), material, color);
      };
      const face = -side * 3.9; // 朝路的那一面
      add(box(7.8, 3.2, wide), 'stone', STONE);
      add(box(8.4, tall - 3.2, wide), 'plaster', side < 0 ? '#dccdb0' : '#cfd2cb', { height: 3.2 });
      for (const forward of [-5, -1.7, 1.7, 5]) {
        add(box(0.2, tall - 3.2, 0.26), 'wood', TIMBER, { right: face * 1.09, forward, height: 3.2 });
      }
      for (const height of [3.1, 5.9, tall - 0.2]) add(box(0.22, 0.26, wide), 'wood', TIMBER, { right: face * 1.09, height });
      for (const forward of [-3.3, 0, 3.3]) add(box(0.14, 1.3, 1.0), 'plain', '#2c3035', { right: face * 1.08, forward, height: 4 });
      add(gableRoof(wide + 0.8, 4.4, 9.6).rotateY(Math.PI / 2), 'roof', side < 0 ? '#ffffff' : SLATE, { height: tall });
    }
  }
  return batch.build('street', materials);
}

// 剪影的顏色由 horizon.js 依天色決定，這裡只給明暗
const asSilhouette = (batch, height) => {
  const [mesh] = batch.build('silhouette', {});
  mesh.geometry.computeBoundingBox();
  const scale = height / mesh.geometry.boundingBox.max.y;
  mesh.geometry.scale(scale, scale, scale);
  mesh.geometry.computeBoundingSphere();
  return mesh.geometry;
};

// 黑鐵宮：六角的主體、四座角樓、中間一個圓頂
export function buildPalace(height) {
  const batch = new PropBatch();
  const add = (geometry, shade) => batch.add(geometry, 'plain', new THREE.Color().setScalar(shade * 0.24), 0.05);
  add(drum(46, 50, 34, 6), 0.34);
  add(drum(48, 47, 4, 6).translate(0, 34, 0), 0.24);
  add(drum(30, 33, 26, 12).translate(0, 38, 0), 0.3);
  add(new THREE.SphereGeometry(29, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1).translate(0, 64, 0), 0.22);
  add(cone(4, 30, 8).translate(0, 88, 0), 0.2);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const place = geometry => geometry.translate(Math.cos(angle) * 47, 0, Math.sin(angle) * 47);
    add(place(drum(7, 8, 52, 8)), 0.36);
    add(place(cone(9, 22, 8).translate(0, 52, 0)), 0.2);
  }
  return asSilhouette(batch, height);
}

