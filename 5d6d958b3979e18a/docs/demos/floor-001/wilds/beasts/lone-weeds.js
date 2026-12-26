// 四處走動的、會走路的草。白天才有；提著煙籠的人牠們往後縮，身上有牠們味道的人牠們不理。頭上開花的那一種不在這裡，牠不追人也打不倒。
// 怎麼過日子見 loners.js，怎麼打見 brawler.js。固定住在林子裡的那幾株是 walkers.js。
import { hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { Brawler } from './brawler.js';
import { WEED } from './brawlers.js';
import { standOnGround } from './footing.js';
import { Loners } from './loners.js';
import { WalkerBody, createWalkerMaterial } from './walker-body.js';

export const isWeedNight = hour => hour > 20 || hour < 5.4;
const SMOKE_WITHIN = 8.5;

// 酸水：一把綠色的水珠往正前面噴
export function spitAcid(puffs, { x, y, heading }) {
  for (let i = 0; i < 12; i++) {
    const way = heading + (Math.random() - 0.5) * 0.7;
    const pace = 5 + Math.random() * 5;
    puffs.emit(
      { x: x + Math.cos(heading) * 0.5, y: groundHeight(x, y) + 1.15, z: -y - Math.sin(heading) * 0.5 },
      { vx: Math.cos(way) * pace, vy: 1 + Math.random() * 1.4, vz: -Math.sin(way) * pace, gravity: 7, radius: 0.08 + Math.random() * 0.08, grow: 0.12, opacity: 0.75, color: [0.62, 0.74, 0.26], life: 0.65 },
    );
  }
}

export class LoneWeeds extends Loners {
  constructor(shared, count) {
    const { quality, puffs } = shared;
    const material = createWalkerMaterial();
    super(shared, count, {
      comes: 14,
      warns: 1.6,
      warnPose: 'alert',
      warnSound: 'hiss',
      runs: 4.4, // 比走的快、比跑的慢
      strolls: 0.6,
      idles: { graze: 'calm', root: 'calm', look: 'calm', lie: 'rest' },
      make(index) {
        const body = new WalkerBody({ simple: quality.name !== 'desktop', material, seed: hash(index, 671), kind: index % 3, blooms: false, size: 1 + 0.3 * hash(index, 672) });
        return Object.assign(new Brawler(index, WEED), { body });
      },
      hits: (weed, { id }) => id === 'spit' && spitAcid(puffs, weed),
      show(weed, intent, dt, near) {
        const { mesh } = weed.body;
        standOnGround(mesh, weed, { tilt: 0.5 });
        weed.body.update(dt, Math.abs(weed.speed), intent.pose ?? (weed.isAngry ? 'chase' : 'calm'));
        mesh.castShadow = near < (quality.shadows?.radius ?? 0);
      },
    });
  }

  // hasSmoke：玩家提著煙籠；smellsLikeThem：身上有牠們的味道
  live(dt, player, clock, { hour, hasSmoke, smellsLikeThem }) {
    const isNight = isWeedNight(hour);
    this.update(dt, player, clock, (weed, near) => {
      if (isNight) return { pose: 'rest', isResting: true };
      if (hasSmoke && near < SMOKE_WITHIN) return { pose: 'recoil', speed: -1.3, heading: Math.atan2(player.y - weed.y, player.x - weed.x) };
      return null;
    });
    if (hasSmoke || smellsLikeThem) for (const weed of this.wolves) if (weed.isAngry && !weed.isStruck) weed.anger = 0;
  }
}
