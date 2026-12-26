// 美黛到谷口村：水閘、沼堤、沼裡的近路、沉下去的村子、狗頭人的窩、兩座山中間的養牛村。
import { weatherStone } from '../../places/waystones.js';
import { distance, smoothstep } from '../../lib/math.js';
import { createMedai } from '../../places/medai.js';
import { CENTRE as MEDAI } from '../../places/medai-plan.js';
import { CENTRE as VALLEY, SPRING } from '../../places/valley-plan.js';
import { createValleyVillage } from '../../places/valley-village.js';
import { createLake, createStream } from '../../places/water.js';
import { FALSE_TRAILS, LAKES, SPOTS, distanceToStream, groundHeight, marshShare, waterDepth } from '../../terrain/land.js';
import { MAP } from '../current.js';
import { MarshDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import {
  createBoardwalk,
  createDrowned,
  createForkSword,
  createHalfway,
  createNest,
  createPatch,
  createSluice,
  createSteppingStones,
  createWell,
} from './places.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';
import { createThings } from './things.js';

const { marsh } = MAP;
const clocks = { churn: 0, broom: 0, frog: 2 };

// 沼地的聲音：蛙叫、掃屋頂、攪奶油
function playSounds({ dt, player, game, sound, townsfolk }) {
  for (const key of Object.keys(clocks)) clocks[key] -= dt;
  const working = (id, pose, within) => {
    const one = townsfolk.people.find(({ info }) => info.id === id);
    return !one.isHome && one.pose === pose && distance(player, one) < within ? one : null;
  };
  const churner = working('britta', 'churn', 40) ?? working('kurata', 'churn', 40);
  if (churner && clocks.churn < 0) {
    clocks.churn = 2.03;
    sound.at('churn', churner);
  }
  const sweeper = working('gudrun', 'sweep', 45);
  if (sweeper && clocks.broom < 0) {
    clocks.broom = 3.1;
    sound.at('rustle', sweeper);
  }
  const isWet = marshShare(player.x, player.y) > 0.2;
  const isLoud = game.hour > 18 || game.hour < 7 || game.isRaining;
  if (isWet && clocks.frog < 0) {
    clocks.frog = isLoud ? 0.8 + 1.6 * Math.random() : 6 + 8 * Math.random();
    sound.at('frog', { x: player.x + (Math.random() - 0.5) * 50, y: player.y + (Math.random() - 0.5) * 50 });
  }
}

export const SCENE = {
  title: '美黛到谷口村',
  howLong: '沿堤走約 18 分鐘，跑步約 7 分鐘。沼裡有近路，會弄濕。',
  startHour: 8.8,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const medai = createMedai(quality, materials, { within: 230 });
    const valley = createValleyVillage(quality, materials, uniforms);
    const sluice = createSluice(materials);
    const fork = createForkSword(materials);
    const water = {
      solids: [],
      meshes: [
        { mesh: createStream(uniforms), within: 700 },
        { mesh: createLake(marsh, uniforms, { tint: '#46503a', haze: 1, shine: 0.62, name: 'marsh' }), within: 4000 },
        ...LAKES.map(lake => ({ mesh: createLake(lake, uniforms), within: 4000 })),
      ],
    };
    return {
      parts: [
        medai,
        sluice,
        fork,
        createWell(materials),
        createPatch(quality, materials),
        weatherStone(createHalfway(materials),materials,SPOTS.half,2),
        createDrowned(quality, materials),
        createBoardwalk(quality, materials, FALSE_TRAILS.at(-1).points),
        createNest(quality, materials),
        valley,
        water,
      ],
      bridge: sluice.bridge,
      chimneys: [...medai.chimneys, ...valley.chimneys],
      spareSword: fork.spareSword,
      stones: createSteppingStones(),
      ...createThings(),
    };
  },

  createFauna,
  createDeeds: options => {
    const { scene, places, camera } = options;
    scene.add(places.button, places.tile, places.hoardButton);
    places.lookYaw = () => camera.yaw;
    return new MarshDeeds(options);
  },

  exits: [
    {
      spot: { x: 113, y: -34 },
      reach: 6,
      isAt: player => distance(player, MEDAI) < 44.5,
      text: '回美黛',
      leg: 'east-road',
      at: 'medai-north',
    },
    {
      spot: { x: 150, y: 2456 },
      reach: 8,
      isAt: ({ x, y }) => y > VALLEY.y + 71 && Math.abs(x - 150) < 40,
      text: '往北，進谷道',
      leg: 'valley-road',
      at: 3,
      isOnward: () => true,
    },
    { spot: { x: 104, y: 2374 }, reach: 6, text: '往西，進荒野', leg: 'barrens', at: 'end' },
  ],
  arrivals: { 'valley-north': { x: 150, y: 2438, heading: -1.57, heads: 'start' }, 'valley-west': { x: 113, y: 2375, heading: 0.2, heads: 'end-there' } },
  whyBlocked(x, y) {
    if (distance({ x, y }, MEDAI) < 42) return '裡面是美黛。站在村口，可以回村子裡。';
    if (y > VALLEY.y + 74) return '再過去就是谷道。站在村子北口，可以往前走。';
    return null;
  },

  chimes: [
    ['medai', SPOTS.medai],
    ['valley', SPOTS.valley],
  ],

  // 霧：清晨最濃，傍晚和夜裡薄一點。堤上淡，近路裡濃
  mist(player, { hour, isRaining }) {
    const dawn = smoothstep(3.5, 5.6, hour) * (1 - smoothstep(7.6, 9.6, hour));
    const dusk = smoothstep(17.6, 19.4, hour) * 0.6;
    const night = hour < 4 || hour > 20 ? 0.55 : 0;
    const strength = Math.max(dawn, dusk, night, isRaining ? 0.45 : 0, 0.07);
    const { x, y } = player;
    const wet = marshShare(x, y);
    const offBank = smoothstep(6, 60, player.offRoad);
    return strength * wet * (0.34 + 0.66 * offBank);
  },

  blazeNear(player, { lamps, night }) {
    if (distance(player, VALLEY) < 130)
      return { x: SPRING.x, y: SPRING.y - 9, height: groundHeight(SPRING.x, SPRING.y) + 3.2, intensity: 60 * lamps };
    if (distance(player, MEDAI) < 160)
      return { x: MEDAI.x, y: MEDAI.y + 3, height: groundHeight(MEDAI.x, MEDAI.y) + 3.6, intensity: 60 * lamps };
    return { x: player.x, y: player.y, height: groundHeight(player.x, player.y) + 2, intensity: 0 * night };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, VALLEY) < 520 || distance(player, MEDAI) < 300) places.smokeFromChimney(puffs);
    const wet = marshShare(player.x, player.y);
    if (wet < 0.2) return;
    // 水面上一片一片慢慢移的霧
    const angle = Math.random() * 6.283;
    const away = 9 + 26 * Math.random();
    const at = { x: player.x + Math.cos(angle) * away, y: player.y + Math.sin(angle) * away };
    if (waterDepth(at.x, at.y) <= 0) return;
    puffs.emit(
      { x: at.x, y: marsh.level + 0.5, z: -at.y },
      { vx: 0.35, vy: 0.015, radius: 1.5, grow: 0.28, opacity: 0.055, color: [0.86, 0.88, 0.88], life: 9 },
    );
  },

  soundsNear: (player, fauna) => ({
    herd: fauna.cows.beasts,
    toBrook: Math.min(distanceToStream(player.x, player.y), distance(player, SPOTS.sluice) * 0.6),
    toFire: 9999,
    toHive: 9999,
    hive: VALLEY,
    hiveActivity: 0,
  }),

  onFrame: playSounds,
};
