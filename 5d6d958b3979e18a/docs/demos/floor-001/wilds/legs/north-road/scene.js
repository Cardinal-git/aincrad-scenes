// 北門到美黛：趕路的人用跑的，賣魚乾的人用走的。
import { windbreak } from './windbreak.js';
import { signFrames } from '../../places/waystones.js';
import { SIGNS } from './plan.js';
import { distance } from '../../lib/math.js';
import { createCity } from '../../places/city.js';
import { createMedai } from '../../places/medai.js';
import { CENTRE as MEDAI } from '../../places/medai-plan.js';
import { createStream } from '../../places/water.js';
import { SPOTS, cityEdge, distanceToStream, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { NorthRoadDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createCairn, createFlower, createLowSigns, createPartyBoard } from './places.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

export const SCENE = {
  title: '北門到美黛',
  howLong: '走路約 11 分鐘。',
  startHour: 8.2,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const medai = createMedai(quality, materials, { within: 260 });
    const cairn = createCairn(quality, materials, uniforms.clock);
    return {
      parts: [
        createCity(quality, materials, { hasGap: false, hasBowls: false }),
        createPartyBoard(materials),
        signFrames(createLowSigns(materials), materials, SIGNS),
        cairn,
        createFlower(materials),
        windbreak(quality, materials),
        medai,
        { solids: [], meshes: [{ mesh: createStream(uniforms), within: 700 }] },
      ],
      chimneys: medai.chimneys,
      turnGreatWheel: cairn.update,
    };
  },

  onFrame: ({ places }) => places.turnGreatWheel(),
  createFauna,
  createDeeds: options => new NorthRoadDeeds(options),

  exits: [
    {
      spot: { x: 98, y: -122 },
      reach: 7,
      isAt: player => distance(player, MEDAI) < 46.5,
      text: '進美黛',
      leg: 'east-road',
      at: 'medai-south',
      isOnward: () => true,
    },
    { spot: SPOTS.gate, reach: 6, text: '進北門', leg: 'river-road', at: 4, isGate: true },
    { spot: pointOnRoad(8, -13), reach: 7, text: '沿著城牆往西，走到西北門', leg: 'meadow', at: 3 },
  ],
  whyBlocked(x, y) {
    if (cityEdge(x, y) < 0.988) return '城牆。北門開著，從門進去。';
    if (distance({ x, y }, MEDAI) < 44) return '裡面是美黛。站在村口，可以進村子。';
    return null;
  },

  chimes: [
    ['town', SPOTS.gate],
    ['medai', SPOTS.medai],
  ],

  blazeNear(player, { lamps }) {
    if (distance(player, MEDAI) < 200)
      return { x: MEDAI.x, y: MEDAI.y + 3, height: groundHeight(MEDAI.x, MEDAI.y) + 3.6, intensity: 60 * lamps };
    const { gate } = SPOTS;
    return { x: gate.x + 3, y: gate.y + 4, height: groundHeight(gate.x, gate.y) + 5, intensity: 50 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, MEDAI) < 420) places.smokeFromChimney(puffs);
  },

  soundsNear: player => ({ toBrook: distanceToStream(player.x, player.y), toFire: 9999, toHive: 9999, hive: MEDAI, hiveActivity: 0 }),
};
