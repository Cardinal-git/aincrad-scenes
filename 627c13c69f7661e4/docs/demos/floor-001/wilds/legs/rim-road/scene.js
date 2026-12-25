// 外緣環路：城牆、湖、世界的邊緣、撐著上一層的柱子，再繞回里程石。
import { edgePlates } from './lip.js';
import { clamp, distance, smoothstep } from '../../lib/math.js';
import { createBrink } from '../../places/brink.js';
import { createCity } from '../../places/city.js';
import { createLake } from '../../places/water.js';
import { LAKES, SPOTS, cityEdge, groundHeight } from '../../terrain/land.js';
import { RimDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import {
  createBolt,
  createHatPlace,
  createPillarFoot,
  createSunsetLog,
  createSwallowWall,
  createTrusses,
  createVane,
} from './places.js';
import { BRINK, HAT_FENCE, RIM } from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';
import { createWindline } from './windline.js';

const toEdge = ({ x, y }) => RIM - Math.hypot(x, y);

export const SCENE = {
  title: '外緣環路',
  howLong: '走路約 35 分鐘，繞一大圈回到里程石。走到一半，地會沒有。',
  startHour: 14.2,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const hats = createHatPlace(quality, materials);
    const vane = createVane(materials);
    return {
      parts: [
        createCity(quality, materials, { hasBowls: false }),
        createSwallowWall(quality, materials),
        edgePlates(createBrink(quality, materials, { middle: Math.atan2(SPOTS.bolt.y, SPOTS.bolt.x), reach: 0.24 }), quality, materials),
        createTrusses(quality, materials),
        hats,
        vane,
        createBolt(quality, materials),
        createPillarFoot(quality, materials),
        createSunsetLog(materials),
        createWindline(quality, materials, uniforms),
        {
          solids: [],
          meshes: [
            {
              mesh: createLake(
                LAKES.find(({ id }) => id === 'west-lake'),
                uniforms,
              ),
              within: 4000,
            },
          ],
        },
      ],
      chimneys: [],
      donkeyHat: hats.donkeyHat,
      arrow: vane.arrow,
    };
  },

  createFauna,
  createDeeds: options => new RimDeeds(options),

  exits: [
    { spot: SPOTS.gate, reach: 7, text: '進城', leg: 'outer-town', at: 'end' },
    { spot: SPOTS.milestone, reach: 6, text: '走回翡翠大道', leg: 'meadow', at: 1262, isOnward: () => true },
  ],
  whyBlocked(x, y) {
    if (toEdge({ x, y }) < BRINK) return '再過去是天空。';
    return cityEdge(x, y) < 0.988 ? '城牆裡面是外城。從西北門進去。' : null;
  },

  chimes: [['town', SPOTS.gate]],

  blazeNear(player, { lamps }) {
    const { gate } = SPOTS;
    if (distance(player, HAT_FENCE) < 220)
      return { x: HAT_FENCE.x, y: HAT_FENCE.y, height: groundHeight(HAT_FENCE.x, HAT_FENCE.y) + 1.6, intensity: 26 * lamps };
    return { x: gate.x + 3, y: gate.y + 4, height: groundHeight(gate.x, gate.y) + 5, intensity: 50 * lamps };
  },

  // 越靠近邊緣，風越大
  soundsNear(player) {
    const near = 1 - smoothstep(12, 420, toEdge(player));
    const sway = 0.5 + 0.5 * Math.sin(performance.now() / 3100) * Math.sin(performance.now() / 5300 + 1);
    return {
      cliff: SPOTS.vane,
      toBrook: 9999,
      toFire: 9999,
      toHive: 9999,
      hive: SPOTS.gate,
      hiveActivity: 0,
      gust: clamp(sway * (0.7 + 0.6 * near) + 1.3 * near, 0, 2.2),
    };
  },
};
