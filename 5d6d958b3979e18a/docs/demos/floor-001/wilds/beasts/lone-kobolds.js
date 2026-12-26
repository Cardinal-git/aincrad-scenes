// 四處走動的狗頭人：森丘和塔前。石頭上比手勢的那兩隻不是（legs/hill-trail/scouts.js），牠們不打。
// 怎麼過日子見 loners.js，怎麼打見 brawler.js。
import { hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { Person } from '../people/person.js';
import { Brawler } from './brawler.js';
import { koboldOf } from './brawlers.js';
import { groundUnder } from './footing.js';
import { Loners } from './loners.js';

// 拿著木棒站到地上。巡邏隊（legs/tower-road/patrol.js）也用
export function showKobold(one, pose, dt, near, quality, holds = 'club') {
  const { mesh } = one.body;
  mesh.position.set(one.x, groundHeight(one.x, one.y), -one.y);
  mesh.rotation.y = one.heading + Math.PI / 2;
  one.body.hold(holds);
  one.body.update(dt, Math.abs(one.speed), pose ?? 'stand', { groundUnder: near < 40 ? groundUnder(mesh) : null });
  mesh.castShadow = near < quality.people.shadowWithin;
}

export class LoneKobolds extends Loners {
  constructor(shared, count, leg) {
    const { quality } = shared;
    super(shared, count, {
      comes: 17,
      warns: 1.2,
      warnPose: 'club',
      warnSound: 'growl',
      runs: 5.2,
      strolls: 1.4,
      idles: { graze: 'stand', root: 'crouch', look: 'stand', lie: 'squat' },
      make(index) {
        const body = new Person('kobold-guard', { detail: quality.people.detail, name: 'kobold', size: 1 + 0.08 * hash(index, 661), seed: 0.17 + index * 0.29 });
        body.getReady(['club']);
        return Object.assign(new Brawler(index, koboldOf(leg)), { body });
      },
      show: (one, intent, dt, near) => showKobold(one, intent.pose, dt, near, quality),
    });
  }
}
