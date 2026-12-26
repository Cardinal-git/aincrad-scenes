// 一個人（或狗頭人）。別的資料夾只認得這個檔；換了模型和骨架，對外的樣子跟原本一模一樣：
//   mesh            放進場景、擺位置和方向的那個物件
//   update(dt, speed, poseName, { bank, wind, groundUnder, seat })   每格叫一次；poseName 見 poses.js
//                   seat：坐下時的座位 { up 座面比腳底高多少, footing 腳踩多高, isGround 坐在地上 }，都是相對身體站的平面
//   hold(name)      手上拿著什麼（held.js 的名字），null 是空手；要在 update 之前叫
//   glance          { yaw, tilt } 想看哪裡，弧度，相對身體
//   steps           踏了幾步，腳步聲用
//   handAt(into)    右手此刻在世界的哪裡
//   getReady(names) 先把等一下會拿的東西做好
//   wearSword(on)   腰上有沒有劍（玩家）
//   wield(code)     是哪一把劍，見 swords.js；腰上和手上一起換
// 三種身體：旅人 rigged-body.js（自己的模型）；居民 kit-body.js（衣櫥裡拼出來的）；狗頭人還是原本的 person-body.js。
import { Mesh } from '../../../../../vendor/three/build/three.module.js';
import { createBlanket } from './blanket.js';
import { Held } from './held.js';
import { SWORDS } from './swords.js';
import { heldGeometry } from './weapons.js';
import { KitBody, openMotion } from './kit-body.js';
import { LOOKS } from './looks.js';
import { PersonBody } from './person-body.js';
import { buildPerson, createPersonMaterial } from './person-model.js';
import { SEATED } from './sitting.js';
import { RiggedBody, loadFigure } from './rigged-body.js';
import { dress, isWoman, openWardrobe } from './wardrobe.js';

// 衣櫥、走路的動作、旅人的模型：一種裝置只下載一檔。要先叫過 openPeople 才能做出人來（狗頭人不用）
const levelOf = qualityName => (qualityName === 'desktop' ? 'high' : 'low');
let wardrobe = null;
let motion = null;
let traveller = null;
export async function openPeople(qualityName) {
  const level = levelOf(qualityName);
  [traveller] = await Promise.all([loadFigure(level), openKit(level)]);
}
export async function openKit(level) {
  [wardrobe, motion] = await Promise.all([openWardrobe(level), openMotion()]);
}

let handMaterial = null; // 手上的東西和狗頭人用原本的材質
const outfits = new Map(); // 同一個長相只拼一次
const beasts = new Map();

const STANCES = ['stand_easy', 'stand_behind', 'stand_easy', 'stand'];
function standingLike(name, look) {
  if ((look.size ?? 1) < 0.87 && !look.face?.age && !look.stoop) return 'stand_child';
  if (look.gear?.some(thing => thing === 'sword' || thing === 'scabbard')) return 'stand_easy'; // 手不要跟劍搶位置
  if (isWoman(name) && (look.apron || look.hem?.length > 0.5)) return 'stand_folded';
  if ((look.face?.age ?? 0) > 0.7) return 'stand_behind';
  if ((look.build ?? 1) >= 1.2) return 'stand_hip';
  return STANCES[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % STANCES.length];
}
function goingLike(look) {
  if ((look.stoop ?? 0) > 0.2) return { walk: 'walk_old', freeArms: true };
  if (look.hem?.length > 0.5) return { walk: 'walk_skirt', brisk: 'brisk_skirt' };
  return {};
}

export class Person {
  // look：looks.js 的名字；detail：'high'、'medium'、'low'（只有狗頭人還用得到）；size：再放大幾倍
  constructor(look, { detail, seed = 0, name = 'person', size = 1 }) {
    Object.assign(this, { look, detail });
    const about = LOOKS[look];
    const tall = (about.size ?? 1) * size;
    handMaterial ??= createPersonMaterial();
    if (look === 'traveller') this.body = new RiggedBody({ gltf: traveller, material: handMaterial, seed, name, size: tall });
    else if (about.beast) {
      if (!beasts.has(look)) beasts.set(look, buildPerson(about, detail));
      this.body = new PersonBody({
        geometry: beasts.get(look),
        material: handMaterial,
        seed,
        name,
        size: tall,
        stoop: about.stoop ?? 0,
      });
    } else {
      if (!outfits.has(look)) outfits.set(look, dress(wardrobe, look, about));
      this.body = new KitBody({
        outfit: outfits.get(look),
        motion,
        material: wardrobe.material,
        seed,
        name,
        size: tall,
        stoop: about.stoop ?? 0,
        stance: standingLike(look, about),
        gait: goingLike(about),
      });
    }
    this.held = new Held(this.body, handMaterial);
    if (about.gear?.includes('sword')) this.wearSword(true);
  }

  get mesh() {
    return this.body.mesh;
  }

  get steps() {
    return this.body.steps;
  }

  // 挨打的那一下（beasts/foe.js）。只有狗頭人用
  set impact(value) {
    this.body.impact = value;
  }

  set glance(value) {
    this.body.glance = value;
  }

  update(dt, speed, wantedPose, options) {
    // 沒有座位就不坐：寧可站著，也不會在空中半蹲
    const poseName = SEATED.has(wantedPose) && !options?.seat && !LOOKS[this.look].beast ? 'stand' : wantedPose;
    // 長裙遮住腳，單腳抬起來刷鞋底看不懂：改成把靴子拿在手上刷
    const brushesInHand = poseName === 'scrape' && this.body.outfit?.hasSkirt;
    this.held.show(brushesInHand && this.holding ? 'bootbrush' : (this.holding ?? null));
    this.#sleep(poseName === 'sleep');
    this.body.update(dt, speed, brushesInHand ? 'brushboot' : poseName, options);
    this.held.update();
  }

  hold(name) {
    // 旅人把瓦遞上屋頂時借用 ring 的姿勢，手上不該有鐘繩
    const thing = name === 'bellrope' && this.look === 'traveller' ? null : name;
    this.body.holds = Boolean(thing);
    this.holding = thing;
  }

  // 睡著：閉上眼，身上蓋一條毯子
  #sleep(isAsleep) {
    if (isAsleep === this.isAsleep || !this.body.outfit) return;
    this.isAsleep = isAsleep;
    if (isAsleep)
      this.asleep ??= {
        geometry: dress(wardrobe, this.look, LOOKS[this.look], true).geometry,
        blanket: createBlanket(handMaterial, this.look),
      };
    this.awake ??= this.mesh.geometry;
    this.mesh.geometry = isAsleep ? this.asleep.geometry : this.awake;
    // 手腳都收在毯子裡
    for (const limb of ['L_UpperArm', 'R_UpperArm', 'L_UpperLeg', 'R_UpperLeg'])
      this.body.boneNamed(`J_Bip_${limb}`).scale.setScalar(isAsleep ? 0.01 : 1);
    if (isAsleep) this.mesh.add(this.asleep.blanket);
    else this.asleep?.blanket.removeFromParent();
  }

  // 先把會用到的東西做好，走近時才不會頓一下
  getReady(names) {
    for (const name of names) this.held.show(name);
    this.held.show(null);
  }

  handAt(into) {
    return this.body.bones.HandR.getWorldPosition(into);
  }

  // 手上那張皮翻到哪了，弧度
  set spin(angle) {
    this.held.spin = angle;
  }

  // 拔出來了沒有：拔出來時腰上只剩劍鞘
  drawSword(isOut) {
    this.body.drawSword?.(isOut);
  }

  wearSword(on) {
    this.body.wearSword?.(on);
  }

  wield(code) {
    if (code === this.held.sword) return;
    this.held.wield(code);
    this.body.wieldSword?.(code);
  }
}

// 別人替你蓋的毯子
export const blanketFor = look => createBlanket((handMaterial ??= createPersonMaterial()), look);
// 一把沒有人拿的劍
export const looseSword = code => new Mesh(heldGeometry(SWORDS[code]), (handMaterial ??= createPersonMaterial()));
export { HELD_IN } from './held.js';
