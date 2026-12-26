// 走遠的人和動物少畫一些三角形。頂點、貼圖、骨頭都共用原來的，只換一份比較短的三角形名單，所以動作完全一樣。
// 做法：同一小格、同一塊布裡的頂點當成同一點，縮成一條線的三角形就不要了。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const FEWEST = 900; // 本來就這麼少面的不必換
const CELLS_TALL = 38; // 人從頭到腳分成幾格
const CELLS_LONG = 21; // 動物從鼻子到尾巴；牠們的網格本來就粗，分太細會一點都合不起來
const PATCHES = 7; // 貼圖一邊分成幾塊
const PLAYER = 'traveller'; // 玩家自己永遠完整
const BEASTS = 0.5; // 動物的輪廓單純，近一點就能換
const LOOKS_EVERY = 6; // 每隔幾格畫面看一次遠近
const STAYS = 1.12; // 換過去以後，要近這麼多才換回來

export function coarserIndex(position, index, cells, sortOf = () => 0) {
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < position.count; i++) for (const value of [position.getX(i), position.getY(i), position.getZ(i)]) [low, high] = [Math.min(low, value), Math.max(high, value)];
  const cell = (high - low) / cells;
  const groups = new Map();
  const groupOf = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(value => Math.round(value / cell)).join() + ',' + sortOf(i);
    if (!groups.has(key)) groups.set(key, { x: 0, y: 0, z: 0, members: [], stands: i });
    const group = groups.get(key);
    group.x += position.getX(i);
    group.y += position.getY(i);
    group.z += position.getZ(i);
    group.members.push(i);
  }
  // 每一格留最靠近中間的那一點
  for (const group of groups.values()) {
    const n = group.members.length;
    const awayOf = i => Math.hypot(position.getX(i) - group.x / n, position.getY(i) - group.y / n, position.getZ(i) - group.z / n);
    let nearest = Infinity;
    for (const i of group.members) {
      const away = awayOf(i);
      if (away < nearest) [nearest, group.stands] = [away, i];
    }
    for (const i of group.members) groupOf[i] = group.stands;
  }
  const kept = [];
  const seen = new Set();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map(k => groupOf[index.getX(i + k)]);
    if (new Set(corners).size < 3) continue;
    const key = [...corners].sort((a, b) => a - b).join();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(...corners);
  }
  return kept;
}

export class FarFigures {
  // from：離鏡頭幾公尺以外換成簡單的
  constructor(scene, from) {
    Object.assign(this, { scene, from, turn: 0 });
    this.simple = new WeakMap(); // 原來的 → 簡單的
    this.whole = new WeakMap(); // 簡單的 → 原來的
    this.at = new THREE.Vector3();
  }

  #simpleOf(geometry) {
    if (this.simple.has(geometry)) return this.simple.get(geometry);
    const { attributes, index } = geometry;
    let made = null;
    if (index && index.count / 3 > FEWEST && !Object.keys(geometry.morphAttributes).length) {
      const { about, uv, color } = attributes;
      // 貼圖上離得遠的、染得不一樣的不合併，不然帽子會染到頭髮的顏色
      const sortOf = i =>
        [about?.getX(i), uv && Math.floor(uv.getX(i) * PATCHES), uv && Math.floor(uv.getY(i) * PATCHES), color && Math.round((color.getX(i) + 2 * color.getY(i) + 4 * color.getZ(i)) * 3)].join();
      const kept = coarserIndex(attributes.position, index, attributes.fabric ? CELLS_TALL : CELLS_LONG, sortOf);
      if (kept.length < index.count * 0.8) {
        made = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(attributes)) made.setAttribute(name, attribute);
        made.setIndex(kept);
        made.boundingSphere = geometry.boundingSphere;
        made.boundingBox = geometry.boundingBox;
        this.whole.set(made, geometry);
      }
    }
    this.simple.set(geometry, made);
    return made;
  }

  // 開場先做好，走路時才不會頓
  prepare() {
    this.scene.traverse(node => {
      if (node.isSkinnedMesh && node.name !== PLAYER) this.#simpleOf(this.whole.get(node.geometry) ?? node.geometry);
    });
  }

  update(camera, hasJumped) {
    if (!hasJumped && this.turn++ % LOOKS_EVERY) return;
    this.scene.traverseVisible(node => {
      if (!node.isSkinnedMesh || node.name === PLAYER || node.userData.keepsShape) return;
      const isSimple = this.whole.has(node.geometry);
      const whole = this.whole.get(node.geometry) ?? node.geometry;
      const away = node.getWorldPosition(this.at).distanceTo(camera.position);
      const from = whole.attributes.fabric ? this.from : this.from * BEASTS; // 有布料的是人
      const wantsSimple = away > from / (isSimple ? STAYS : 1);
      if (wantsSimple === isSimple) return;
      node.geometry = (wantsSimple && this.#simpleOf(whole)) || whole;
    });
  }
}
