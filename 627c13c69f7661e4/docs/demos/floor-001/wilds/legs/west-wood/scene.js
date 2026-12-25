// 西林：霍倫卡西邊的老林子。越往裡面，會走路的草越大株。
import { distance } from '../../lib/math.js';
import { createHorunka } from '../../places/horunka.js';
import { CENTRE as HORUNKA, FENCE_RADIUS, WEST_ANGLE, awayFromCentre } from '../../places/horunka-plan.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { WestWoodDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createNursery, createOldGround, createTreehouse, createWestGate } from './places.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const POLLEN_AHEAD = [8, 46]; // 看得到前面幾公尺的花粉

export const SCENE = {
  title: '西林',
  howLong: '走到底約 7 分鐘。路會在中間不見，跟著飄過來的花粉走。',
  startHour: 9.2,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials }) {
    const horunka = createHorunka(quality, materials, { within: 260 });
    return {
      parts: [
        horunka,
        createWestGate(materials),
        createTreehouse(quality, materials),
        createNursery(quality, materials),
        createOldGround(quality, materials),
      ],
      chimneys: horunka.chimneys,
    };
  },

  createFauna,
  createDeeds: options => new WestWoodDeeds(options),

  exits: [{ spot: awayFromCentre(WEST_ANGLE, FENCE_RADIUS - 6), reach: 5.5, text: '回霍倫卡村裡', leg: 'meadow', at: 'end' }],
  whyBlocked: (x, y) => (distance({ x, y }, HORUNKA) < FENCE_RADIUS - 11 ? '柵欄裡是霍倫卡。站在村口，可以回村子裡。' : null),
  chimes: [['horunka', SPOTS.horunka]],

  blazeNear(player, { lamps }) {
    const spot = distance(player, SPOTS.horunka) < 160 ? SPOTS.horunka : SPOTS.nursery;
    return {
      x: spot.x,
      y: spot.y + 3,
      height: groundHeight(spot.x, spot.y) + 2.8,
      intensity: (spot === SPOTS.horunka ? 60 : 26) * lamps,
    };
  },

  // 花粉：從最老的那一株那裡沿著對的路飄過來。快到岔路的時候最濃
  emitSmoke({ player, puffs, places }) {
    if (distance(player, SPOTS.horunka) < 300) places.smokeFromChimney(puffs);
    const { along } = player;
    if (along < STOP_AT.bucket || along > STOP_AT.old) return;
    for (let i = 0; i < 4; i++) {
      const ahead = along + POLLEN_AHEAD[0] + (POLLEN_AHEAD[1] - POLLEN_AHEAD[0]) * Math.random();
      const { x, y, tx, ty } = pointOnRoad(ahead, (Math.random() - 0.5) * 3.2);
      puffs.emit(
        { x, y: groundHeight(x, y) + 0.7 + 1.5 * Math.random(), z: -y },
        { vx: -tx * 0.7, vz: ty * 0.7, vy: 0.05, radius: 0.045, grow: 0.004, opacity: 0.95, color: [1.5, 1.2, 0.4], life: 5 },
      );
    }
  },

  soundsNear: () => ({ toBrook: 9999, toFire: 9999, toHive: 9999, hive: SPOTS.old, hiveActivity: 0 }),
};
