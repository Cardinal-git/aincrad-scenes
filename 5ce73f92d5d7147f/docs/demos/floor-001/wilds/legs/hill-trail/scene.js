// 森丘險徑：從霍倫卡上山，走到最後一棵樹。沒有村子，只有兩個人，和一條大家只往一頭走的路。
import { wornCourses } from './listening.js';
import { arcade } from './arcade.js';
import { distance } from '../../lib/math.js';
import { createHorunka } from '../../places/horunka.js';
import { CENTRE as HORUNKA, FENCE_RADIUS, NORTH_ANGLE, awayFromCentre } from '../../places/horunka-plan.js';
import { ROAD_LENGTH, SPOTS, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { HillDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import {
  createHall,
  createHut,
  createLookouts,
  createSaddle,
  createSteps,
  createSticks,
  createTable,
  createWhisperingWall,
} from './places.js';
import { HUT, atHut } from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

export const SCENE = {
  title: '森丘險徑',
  howLong: '走路約 17 分鐘，前半都在往上。中間沒有村子，有一間不鎖門的小屋。',
  startHour: 7,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials }) {
    const horunka = createHorunka(quality, materials, { within: 220 });
    const table = createTable(quality, materials);
    const hut = createHut(quality, materials);
    return {
      parts: [
        horunka,
        createSticks(materials),
        wornCourses(createWhisperingWall(quality, materials),quality,materials),
        createSteps(quality, materials),
        arcade(createHall(quality, materials), quality, materials),
        table,
        createLookouts(quality, materials),
        createSaddle(materials),
        hut,
      ],
      chimneys: hut.chimneys,
      things: table.things,
    };
  },

  createFauna,
  createDeeds: options => new HillDeeds(options),

  exits: [
    { spot: awayFromCentre(NORTH_ANGLE, FENCE_RADIUS - 6), reach: 5.5, text: '回霍倫卡村裡', leg: 'meadow', at: 'end' },
    { spot: pointOnRoad(ROAD_LENGTH - 1), reach: 7, text: '往前走，進荒野', leg: 'barrens', at: 3, isOnward: () => true },
  ],
  whyBlocked: () => null,

  chimes: [['horunka', HORUNKA]],

  blazeNear(player, { lamps }) {
    if (distance(player, HORUNKA) < 200)
      return { x: HORUNKA.x, y: HORUNKA.y + 3, height: groundHeight(HORUNKA.x, HORUNKA.y) + 3.4, intensity: 60 * lamps };
    const door = atHut(1.2);
    return { x: door.x, y: door.y, height: groundHeight(door.x, door.y) + 2, intensity: 34 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, HUT) < 380) places.smokeFromChimney(puffs);
  },

  soundsNear: player => ({
    slap: .66 * Math.max(0, 1 - Math.min(distance(player, SPOTS.wall), distance(player, SPOTS.hall)) / 65),
    toBrook: 9999, toFire: 9999, toHive: 9999, hive: HORUNKA, hiveActivity: 0,
  }),
};
