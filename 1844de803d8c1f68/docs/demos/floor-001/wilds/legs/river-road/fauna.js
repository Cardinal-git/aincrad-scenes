// 河港的貓。貓不屬於誰，每天自己決定今天要坐在哪裡。
import { CatBody, createCatMaterial } from '../../beasts/cat-body.js';
import { groundUnder } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { floorHeight } from '../../places/floors.js';
import { SPOTS } from '../../terrain/land.js';
import { DESK, EGG_STALL, PIER, atDoorOf, from } from './plan.js';

const headingTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
// [幾點開始, 在哪, 姿勢]
const CATS = [
  {
    kind: 0,
    size: 1,
    plan: [
      [5, from(PIER, -0.9, PIER.to - 1.0, 0.3), 'sit'],
      [9, from(DESK, 1.35, 0.9, 0.4), 'loaf'],
      [12, from(DESK, 1.3, 1.6, 2.6), 'sit'],
      [14, from(PIER, 0.9, PIER.from + 3.4, 0.9), 'loaf'],
      [18, from(PIER, -0.6, PIER.to - 0.8, 0), 'sit'],
      [21, from(DESK, 0.1, -1.4, 1), 'loaf'],
    ],
  },
  {
    kind: 1,
    size: 0.9,
    plan: [
      [6, from(EGG_STALL, 3.1, 1.9, 0.5), 'sit'],
      [11, { ...atDoorOf('old-man', 1.7, 2.9) }, 'loaf'],
      [17, from(SPOTS.scribe, 0.9, 1.4, 2), 'loaf'],
      [21, { ...atDoorOf('old-man', 1.2, 0.2) }, 'loaf'],
    ],
  },
];

class Cats {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const material = createCatMaterial();
    this.all = CATS.map((cat, i) => {
      const body = new CatBody({ simple: quality.name !== 'desktop', material, size: cat.size, kind: cat.kind, seed: hash(i, 1161) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { ...cat, body, x: 0, y: 0, heading: 0, speed: 0, awake: false, stays: 0 };
    });
  }

  update(dt, player, { hour, snap }) {
    for (const cat of this.all) {
      const [, spot, pose] = cat.plan.findLast(([since]) => hour >= since) ?? cat.plan.at(-1);
      const isNear = distance(spot, player) < 130;
      cat.body.mesh.visible = isNear;
      if (!isNear) {
        cat.awake = false;
        continue;
      }
      if (!cat.awake || snap) Object.assign(cat, { x: spot.x, y: spot.y, heading: spot.heading, speed: 0, awake: true });
      // 有人跑過來就讓開兩步，過一會兒再回原位；慢慢走的人可以靠得很近
      const isRushed = distance(player, cat) < 2.6 && player.speed > 3.4;
      if (isRushed) cat.stays = 3;
      cat.stays = Math.max(0, cat.stays - dt);
      const goal =
        cat.stays > 1.6
          ? offsetFrom({ ...spot, tx: Math.cos(headingTo(player, spot)), ty: Math.sin(headingTo(player, spot)) }, 0, 2.2)
          : spot;
      const left = distance(cat, goal);
      const isWalking = left > 0.15;
      const speed = isWalking ? (cat.stays > 1.6 ? 3 : Math.min(0.8, left * 2)) : 0;
      cat.speed += (speed - cat.speed) * easeFactor(dt, 6);
      const wanted = isWalking ? headingTo(cat, goal) : spot.heading;
      cat.heading = wrapAngle(cat.heading + clamp(wrapAngle(wanted - cat.heading), -4 * dt, 4 * dt));
      if (isWalking) {
        cat.x += Math.cos(cat.heading) * cat.speed * dt;
        cat.y += Math.sin(cat.heading) * cat.speed * dt;
      }
      const { mesh } = cat.body;
      mesh.position.set(cat.x, floorHeight(cat.x, cat.y), -cat.y);
      mesh.rotation.y = cat.heading + Math.PI / 2;
      mesh.castShadow = distance(player, cat) < 40;
      const watches = distance(player, cat) < 7;
      cat.body.update(dt, cat.speed, isWalking && cat.speed > 0.2 ? 'stand' : pose, {
        lookAt: watches ? clamp(wrapAngle(headingTo(cat, player) - cat.heading), -1.1, 1.1) : 0,
        groundUnder: groundUnder(mesh, floorHeight),
      });
    }
  }
}

export async function createFauna(options) {
  const cats = new Cats(options);
  return {
    cats,
    groups: {},
    isThreatening: false,
    update: (dt, player, now) => cats.update(dt, player, now),
  };
}
