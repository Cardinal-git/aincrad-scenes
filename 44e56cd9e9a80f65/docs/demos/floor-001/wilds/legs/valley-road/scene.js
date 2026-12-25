// 谷口村到托爾巴納：最窄的谷口、回音壁、第一座風車、整個風車鎮，和鎮東的農家。
import { dressPass } from './pass-rock.js';
import { createCrags } from '../../places/crags.js';
import { distance } from '../../lib/math.js';
import { CENTRE as TOWN, FOUNTAIN, GREAT_MILL, THEATRE } from '../../places/tolbana-plan.js';
import { createTolbana, turnMills } from '../../places/tolbana.js';
import { CENTRE as VALLEY } from '../../places/valley-plan.js';
import { createValleyVillage } from '../../places/valley-village.js';
import { createStream } from '../../places/water.js';
import { SPOTS, distanceToStream, groundHeight } from '../../terrain/land.js';
import { ValleyDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createEchoWall, createFirstMill, createPass } from './places.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const clocks = { crowd: 2 };
// 葉片的吱呀聲；廣場上的人聲
function playSounds({ dt, player, game, sound, mills }) {
  clocks.crowd -= dt;
  // 最近一座，每一片帆經過下端才發聲，轉速跟著風走。
  let nearest = null;
  let away = 75;
  for (const mill of mills) {
    const d = distance(player, mill);
    if (mill.sails && d < away) {
      nearest = mill;
      away = d;
    }
  }
  if (nearest) {
    const blade = Math.floor(nearest.sails.rotation.z / (Math.PI / 2));
    if (clocks.mill === nearest && clocks.blade !== blade) sound.at('sail', nearest);
    clocks.blade = blade;
  }
  clocks.mill = nearest;
  const isUp = game.hour > 7 && game.hour < 22;
  if (clocks.crowd < 0 && isUp && distance(player, FOUNTAIN) < 45) {
    clocks.crowd = 2.5 + 5 * Math.random();
    sound.at(
      Math.random() < 0.85 ? 'murmur' : 'laugh',
      { x: FOUNTAIN.x + 16 * (Math.random() - 0.5), y: FOUNTAIN.y + 16 * (Math.random() - 0.5) },
      { high: Math.random() < 0.4 },
    );
  }
}

export const SCENE = {
  title: '谷口村到托爾巴納',
  howLong: '穿過谷道約 6 分鐘。鎮很小，走一圈大概也是 6 分鐘，前提是沒有人叫住你。',
  startHour: 10.4,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const valley = createValleyVillage(quality, materials, uniforms, { within: 200 });
    const tolbana = createTolbana(quality, materials, uniforms, { within: 150 });
    const firstMill = createFirstMill(quality, materials);
    const cliff = createCrags(quality, false, SPOTS.echo);
    return {
      parts: [
        valley,
        cliff,
        dressPass(createPass(quality, materials), cliff),
        createEchoWall(quality, materials),
        firstMill,
        tolbana,
        { solids: [], meshes: [{ mesh: createStream(uniforms), within: 500 }] },
      ],
      chimneys: [...valley.chimneys, ...tolbana.chimneys],
      mills: [...tolbana.mills, firstMill.mill],
    };
  },

  createFauna,
  createDeeds: options => new ValleyDeeds(options),

  exits: [
    { spot: { x: 151, y: 2456 }, reach: 6, text: '回谷口村', leg: 'marsh', at: 'valley-north' },
    { spot: { x: 576.5, y: 3139 }, reach: 6, text: '往北，去迷宮塔', leg: 'tower-road', at: 3, isOnward: () => true },
  ],
  arrivals: { north: { x: 571.5, y: 3110, heading: -1.6, heads: 'start' } },
  whyBlocked(x, y) {
    if (distance({ x, y }, VALLEY) < 52) return '裡面是谷口村。站在村口，可以回村子裡。';
    return null;
  },

  chimes: [
    ['valley', SPOTS.village],
    ['tolbana', GREAT_MILL],
  ],

  blazeNear(player, { lamps }) {
    if (distance(player, VALLEY) < 150)
      return { x: VALLEY.x, y: VALLEY.y, height: groundHeight(VALLEY.x, VALLEY.y) + 3.4, intensity: 60 * lamps };
    if (distance(player, SPOTS.farm) < 50) return { x: 704, y: 3004, height: groundHeight(704, 3004) + 2.8, intensity: 34 * lamps };
    if (distance(player, SPOTS.north) < 40) return { x: 571.5, y: 3122, height: groundHeight(571, 3122) + 2.6, intensity: 46 * lamps };
    if (distance(player, THEATRE) < 17)
      return { x: THEATRE.x + 1.2, y: THEATRE.y, height: groundHeight(THEATRE.x, THEATRE.y) + 2.2, intensity: 70 * lamps };
    return { x: FOUNTAIN.x, y: FOUNTAIN.y - 6, height: groundHeight(FOUNTAIN.x, FOUNTAIN.y) + 4, intensity: 95 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, TOWN) < 420 || distance(player, VALLEY) < 260) places.smokeFromChimney(puffs);
    if (distance(player, FOUNTAIN) > 70) return;
    // 噴水：從中間的柱子往四邊落下
    const ground = groundHeight(FOUNTAIN.x, FOUNTAIN.y);
    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * 6.3;
      puffs.emit(
        { x: FOUNTAIN.x + 0.2 * Math.cos(angle), y: ground + 2.5, z: -FOUNTAIN.y + 0.2 * Math.sin(angle) },
        {
          vx: 1.1 * Math.cos(angle),
          vy: 0.35,
          vz: 1.1 * Math.sin(angle),
          radius: 0.09,
          grow: 0.2,
          opacity: 0.26,
          color: [0.86, 0.93, 0.95],
          life: 1.1,
        },
      );
    }
  },

  soundsNear: player => ({
    bounce: 0.28 * Math.max(0, 1 - distance(player, SPOTS.echo) / 75),
    toBrook: Math.min(distanceToStream(player.x, player.y), Math.max(0, distance(player, FOUNTAIN) - FOUNTAIN.radius) + 2),
    toFire: 9999,
    toHive: 9999,
    hive: TOWN,
    hiveActivity: 0,
  }),

  onFrame({ places, dt, player, game, sound }) {
    // 谷裡的風一陣一陣
    const time = performance.now() / 1000;
    turnMills(places.mills, dt, 0.75 + 0.3 * Math.sin(time * 0.21) + 0.2 * Math.sin(time * 0.53));
    playSounds({ dt, player, game, sound, mills: places.mills });
  },
};
