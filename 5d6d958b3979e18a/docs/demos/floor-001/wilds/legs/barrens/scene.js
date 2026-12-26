// 荒野：乾掉的湖。沒有水的碼頭、住在船上等水的人、推泥球的甲蟲、一隻很遠的狼。
import { strakes } from './strakes.js';
import { bracedPier } from './pier.js';
import { distance } from '../../lib/math.js';
import { CENTRE as VALLEY } from '../../places/valley-plan.js';
import { createValleyVillage } from '../../places/valley-village.js';
import { SPOTS, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { BarrensDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createBoat, createFullBarrel, createFurrows, createJetty, createListen } from './places.js';
import { BOAT } from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

export const SCENE = {
  title: '荒野',
  howLong: '走路約 15 分鐘。沒有樹蔭，也沒有水。',
  startHour: 13.2,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const valley = createValleyVillage(quality, materials, uniforms, { within: 260 });
    return {
      parts: [
        bracedPier(createJetty(quality, materials),quality,materials),
        strakes(createBoat(quality, materials),quality,materials),
        createFurrows(quality, materials),
        createListen(materials),
        createFullBarrel(quality, materials),
        valley,
      ],
      chimneys: valley.chimneys,
    };
  },

  createFauna,
  createDeeds: options => new BarrensDeeds(options),

  exits: [
    { spot: pointOnRoad(1), reach: 7, text: '往回走，上森丘', leg: 'hill-trail', at: 'end' },
    { spot: { x: 90, y: 2376 }, reach: 8, text: '進谷口村', leg: 'marsh', at: 'valley-west', isOnward: () => true },
  ],
  whyBlocked(x, y) {
    if (distance({ x, y }, VALLEY) < 52) return '裡面是谷口村。站在村口，可以進去。';
    return null;
  },

  chimes: [['valley', SPOTS.valley]],

  // 夜裡最亮的是尼洛桅杆上那一盞
  blazeNear(player, { lamps }) {
    const mast = { x: BOAT.x, y: BOAT.y };
    if (distance(player, mast) < 260) return { ...mast, height: groundHeight(mast.x, mast.y) + 5.6, intensity: 90 * lamps };
    const { valley } = SPOTS;
    return { x: valley.x, y: valley.y + 3, height: groundHeight(valley.x, valley.y) + 3.6, intensity: 60 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, VALLEY) < 420) places.smokeFromChimney(puffs);
  },

  soundsNear: () => ({ toBrook: 9999, toFire: 9999, toHive: 9999, hive: SPOTS.valley, hiveActivity: 0 }),
};
