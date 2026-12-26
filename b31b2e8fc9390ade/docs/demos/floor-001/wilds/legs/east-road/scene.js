// 霍倫卡到美黛：林子、林盡的湖、牧人的火、自己拉繩子的渡船、水邊的村子。
import { weatherStone } from '../../places/waystones.js';
import { createPeat } from './peat.js';
import { distance } from '../../lib/math.js';
import { createHorunka } from '../../places/horunka.js';
import { CENTRE as HORUNKA, EAST_ANGLE, FENCE_RADIUS, awayFromCentre } from '../../places/horunka-plan.js';
import { createMedai } from '../../places/medai.js';
import { CENTRE as MEDAI, atDoorOf } from '../../places/medai-plan.js';
import { createLake, createStream } from '../../places/water.js';
import { LAKES, SPOTS, distanceToStream, groundHeight } from '../../terrain/land.js';
import { WindlessHollow } from './calm.js';
import { EastRoadDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createFerry } from './ferry.js';
import { BRAZIER, EAST_DOCK, WEST_DOCK, isAcross } from './ferry-plan.js';
import {
  SMOKE_POT,
  createBlankStone,
  createHollowLog,
  createRack,
  createSaltLick,
  createStoneRing,
  createView,
} from './places.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const calm = new WindlessHollow();
const drift = amount => ({ vx: 0.35 + amount * (Math.random() - 0.4), vz: amount * (Math.random() - 0.5) });
const smokeAt = (puffs, { x, y }, height, options) => puffs.emit({ x, y: groundHeight(x, y) + height, z: -y }, options);

// 美黛的晚上：吃飯的時候，屋裡有人說話、有人笑；狗叫一聲，遠遠的另一隻回牠
const INDOORS = ['inn', 'nets', 'shop'];
let talkIn = 2;
function playEvening({ dt, player, game, sound }) {
  talkIn -= dt;
  if (talkIn > 0 || game.hour < 17.8 || game.hour > 22.4 || distance(player, MEDAI) > 90) return;
  talkIn = 1.2 + 3.4 * Math.random();
  const dice = Math.random();
  const house = atDoorOf(INDOORS[Math.floor(Math.random() * INDOORS.length)], -1.5);
  if (dice < 0.8) sound.at('murmur', house, { high: Math.random() < 0.45 });
  else if (dice < 0.94) sound.at('laugh', house);
  else {
    sound.at('bark', atDoorOf('smokehouse', 2));
    talkIn += 1.5;
  }
}

export const SCENE = {
  title: '霍倫卡到美黛',
  howLong: '走路約 23 分鐘，跑步約 10 分鐘。最後要拉繩子過河。',
  startHour: 6.4, // 清晨出門，走到舔鹽石時鹿還在
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const medai = createMedai(quality, materials);
    const horunka = createHorunka(quality, materials, { within: 260 });
    const ferry = createFerry(materials);
    const water = {
      solids: [],
      meshes: [
        { mesh: createStream(uniforms, { lamps: ferry.lamps, obstacles: ferry.piers }), within: 900 },
        ...LAKES.map(lake => ({ mesh: createLake(lake, uniforms), within: 4000 })),
      ],
    };
    return {
      parts: [
        horunka,
        createRack(quality, materials),
        createSaltLick(quality, materials),
        createHollowLog(quality, materials),
        createView(materials),
        createStoneRing(quality, materials),
        weatherStone(createBlankStone(materials),materials,SPOTS.blank,1),
        createPeat(quality, materials, uniforms),
        ferry,
        medai,
        water,
      ],
      chimneys: [...horunka.chimneys, ...medai.chimneys],
      brazierFire: ferry.brazierFire,
    };
  },

  createFauna,
  createDeeds(options) {
    const deeds = new EastRoadDeeds(options);
    calm.stillness = () => deeds.stillness;
    return deeds;
  },
  createMoments: () => calm,

  exits: [
    { spot: awayFromCentre(EAST_ANGLE, FENCE_RADIUS - 6), reach: 5.5, text: '回霍倫卡村裡', leg: 'meadow', at: 'end' },
    {
      spot: { x: 109, y: -29 },
      reach: 6.5,
      text: '往北，上沼堤',
      leg: 'marsh',
      at: 3,
      isOnward: (done, player) => done.has('ferry') || isAcross(player),
    },
    { spot: { x: 92, y: -112 }, reach: 6.5, text: '往南，走北大路回城', leg: 'north-road', at: 'end' },
  ],
  arrivals: { 'medai-north': { x: 105, y: -38, heading: -2.2, heads: 'start' }, 'medai-south': { x: 90, y: -104, heading: 1.9, heads: 'end-there' } },
  whyBlocked: (x, y) => (distance({ x, y }, HORUNKA) < FENCE_RADIUS - 11 ? '柵欄裡是霍倫卡。站在村口，可以回村子裡。' : null),
  isSilent: stop => stop.id === 'hollow',

  chimes: [
    ['horunka', SPOTS.horunka],
    ['medai', SPOTS.medai],
  ],

  // 附近最值得點起來的火：晾架的煙盆、牧人的火、渡口的火盆、美黛的燈
  blazeNear(player, { lamps, night }) {
    const { ring } = SPOTS;
    if (distance(player, ring) < 90)
      return { x: ring.x, y: ring.y, height: groundHeight(ring.x, ring.y) + 0.7, intensity: 12 + 44 * night };
    if (distance(player, SMOKE_POT) < 60)
      return { ...SMOKE_POT, height: groundHeight(SMOKE_POT.x, SMOKE_POT.y) + 0.6, intensity: 5 + 16 * night };
    if (distance(player, SPOTS.horunka) < 150)
      return {
        x: SPOTS.horunka.x,
        y: SPOTS.horunka.y + 3,
        height: groundHeight(SPOTS.horunka.x, SPOTS.horunka.y) + 3.4,
        intensity: 60 * lamps,
      };
    if (distance(player, BRAZIER) < 34)
      return { ...BRAZIER, height: groundHeight(BRAZIER.x, BRAZIER.y) + 1.1, intensity: calm.hasFire?.() ? 8 + 30 * night : 0 };
    return { x: MEDAI.x, y: MEDAI.y + 3, height: groundHeight(MEDAI.x, MEDAI.y) + 3.6, intensity: 60 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, SMOKE_POT) < 260)
      smokeAt(puffs, SMOKE_POT, 0.5, {
        ...drift(0.5),
        vy: 0.7,
        radius: 0.1,
        grow: 0.34,
        opacity: 0.17,
        color: [0.68, 0.7, 0.66],
        life: 5,
      });
    if (distance(player, SPOTS.ring) < 420)
      smokeAt(puffs, SPOTS.ring, 0.6, {
        ...drift(0.6),
        vy: 0.9,
        radius: 0.12,
        grow: 0.36,
        opacity: 0.15,
        color: [0.64, 0.64, 0.65],
        life: 6,
      });
    if (places.brazierFire.visible && distance(player, BRAZIER) < 160)
      smokeAt(puffs, BRAZIER, 0.95, { vx: 0.3, vy: 0.7, radius: 0.08, grow: 0.3, opacity: 0.2, color: [0.62, 0.62, 0.63], life: 3 });
    if (distance(player, MEDAI) < 460) {
      places.smokeFromChimney(puffs);
      const house = atDoorOf('smokehouse', -3.2); // 燻魚屋的煙從屋頂的縫裡冒出來
      smokeAt(puffs, house, 5.6, { vx: 0.4, vy: 0.6, radius: 0.4, grow: 0.5, opacity: 0.24, color: [0.7, 0.69, 0.66], life: 6 });
    }
  },

  soundsNear: player => ({
    dock: distance(player, WEST_DOCK) < distance(player, EAST_DOCK) ? WEST_DOCK : EAST_DOCK,
    toBrook: Math.max(0, distanceToStream(player.x, player.y) - 8),
    toFire: Math.min(distance(player, SPOTS.ring), distance(player, SMOKE_POT)),
    toHive: 9999,
    hive: MEDAI,
    hiveActivity: 0,
  }),

  onFrame({ places, dt, player, game, sound }) {
    calm.hasFire = () => places.brazierFire.visible;
    playEvening({ dt, player, game, sound });
  },
};
