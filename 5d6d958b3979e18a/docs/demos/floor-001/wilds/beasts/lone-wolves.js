// 落單的狼。怎麼過日子、什麼時候過來見 loners.js；怎麼撲和狼群一樣，見 fighting-wolf.js。
import { hash } from '../lib/math.js';
import { FightingWolf } from './fighting-wolf.js';
import { groundUnder, standOnGround } from './footing.js';
import { createFurMaterial } from './fur.js';
import { Loners } from './loners.js';
import { WolfBody } from './wolf-body.js';

// 北大路的比較兇（F001_WILD_FOES.md 第 4 節）
const NORTH = { name: '北狼', life: 250, damage: 12 };

export class LoneWolves extends Loners {
  constructor(shared, count, leg) {
    const { quality } = shared;
    const { material } = createFurMaterial();
    super(shared, count, {
      comes: 19,
      warns: 1.3,
      warnPose: 'growl',
      warnSound: 'growl',
      runs: 5.6, // 人用跑的甩得掉
      idles: { graze: 'stand', root: 'sniff', look: 'look', lie: 'lie' },
      make(index) {
        const body = new WolfBody({ simple: quality.name !== 'desktop', material, size: 1.1 + 0.12 * hash(index, 652), seed: hash(index, 653) });
        const wolf = Object.assign(new FightingWolf(index), { body });
        if (leg === 'north-road') Object.assign(wolf, { reaction: 'north', name: NORTH.name, life: NORTH.life, fullLife: NORTH.life, ownLife: NORTH.life, damage: NORTH.damage });
        return wolf;
      },
      show(wolf, intent, dt, near) {
        const { mesh } = wolf.body;
        const pose = intent.pose ?? (wolf.speed > 3 ? 'run' : 'stand');
        mesh.castShadow = near < (quality.shadows?.radius ?? 0);
        standOnGround(mesh, wolf, { tilt: pose === 'lie' ? 0.9 : 0.6 });
        wolf.body.update(dt, Math.abs(wolf.speed), pose, near < 30 ? groundUnder(mesh) : null);
      },
    });
  }
}
