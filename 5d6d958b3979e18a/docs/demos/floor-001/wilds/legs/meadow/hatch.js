// 羅夫店裡的護窗板。中午和夜裡他不坐在門口：窗上了板，敲幾下，開一條縫，看得到一隻眼睛和眉毛，照樣做生意。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance, easeFactor } from '../../lib/math.js';
import { SHOPS, atDoorOf } from '../../places/horunka-plan.js';
import { floorHeight } from '../../places/floors.js';
import { PropBatch, box } from '../../places/prop-batch.js';
import { HATCH } from './loop-table.js';

const WIDE = 1.1; // 蓋住整扇窗
const DEEP = 0.46; // 凸出牆面多少：他的臉要在裡面
const [LOW, HIGH] = [0.68, 1.82];
const SLIT = 0.95; // 開的時候轉幾弧度
const WOOD = '#8a6f50';
const at = (out, side = HATCH.side) => atDoorOf(SHOPS.weapons, out, side);
export const KNOCKS_AT = at(1.7);
// 人站在屋裡，從腳跟往前傾：腰在牆後面，肩膀以上整個在窗口裡。肩膀要離牆 0.1 公尺以上，手臂才不會被牆切掉一截
const LOOKS_OUT = { ...at(-0.43, HATCH.side + 0.12), slant: -0.46 };

export class Hatch {
  constructor({ scene, materials }) {
    const batch = new PropBatch();
    const tall = HIGH - LOW;
    const put = (geometry, material = 'wood', color = WOOD) => batch.add(geometry, material, color);
    for (const side of [-1, 1]) put(box(0.05, tall, DEEP).translate((side * WIDE) / 2, LOW, DEEP / 2));
    put(box(WIDE + 0.16, 0.05, DEEP + 0.1).translate(0, HIGH, DEEP / 2));
    put(box(WIDE + 0.1, 0.06, DEEP + 0.06).translate(0, LOW - 0.06, DEEP / 2));
    put(box(WIDE, tall, 0.02).translate(0, LOW, 0.03), 'plain', '#1d1712');
    put(box(WIDE / 2 - 0.01, tall, 0.03).translate(-WIDE / 4, LOW, DEEP), 'wood', '#7d6447'); // 左邊那片釘死的
    const leaf = new PropBatch();
    leaf.add(box(WIDE / 2 - 0.01, tall, 0.03).translate(-WIDE / 4, LOW, 0), 'wood', '#7d6447');
    for (const y of [0.2, 0.84]) leaf.add(box(WIDE / 2 - 0.06, 0.06, 0.02).translate(-WIDE / 4, LOW + y, 0.025), 'wood', '#6b5238');
    this.group = new THREE.Group();
    this.leaf = new THREE.Group();
    this.leaf.position.set(WIDE / 2, 0, DEEP);
    this.leaf.add(...leaf.build('rolf-hatch-leaf', materials));
    this.group.add(...batch.build('rolf-hatch', materials), this.leaf);
    const { x, y, heading } = at(0);
    this.group.position.set(x, floorHeight(at(1).x, at(1).y), -y);
    this.group.rotation.y = heading + Math.PI / 2;
    this.group.visible = false;
    scene.add(this.group);
    this.isOpen = false;
  }

  // 上了板、還沒開，人站在前面
  canKnock(player) {
    return this.group.visible && !this.isOpen && distance(player, KNOCKS_AT) < HATCH.reach;
  }

  open(rolf) {
    this.isOpen = true;
    rolf.isDue = true; // 他在窗邊，不是從門口走過來
  }

  // isAway：照作息他現在不在門口
  update(dt, player, rolf, isAway) {
    this.group.visible = isAway || this.isOpen;
    rolf.peeks = this.isOpen;
    if (this.isOpen && distance(player, KNOCKS_AT) > HATCH.leaves && rolf.errand === this.errand) {
      this.isOpen = false;
      rolf.errand = { at: null };
      rolf.isDue = true;
    } else if (!this.isOpen && rolf.errand?.at === null) rolf.errand = null;
    if (this.isOpen && !rolf.errand) rolf.errand = this.errand = { at: { ...LOOKS_OUT }, pose: 'peek' }; // 說話的時候由 seed/company.js 接手
    this.leaf.rotation.y += ((this.isOpen ? SLIT : 0) - this.leaf.rotation.y) * easeFactor(dt, 5);
  }
}
