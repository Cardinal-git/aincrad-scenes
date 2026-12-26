// 西北門到霍倫卡：這段路上有什麼、住著誰、發生什麼。各部分在同一個資料夾的其他檔案。
import { distance, clamp } from '../../lib/math.js';
import { createCity } from '../../places/city.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, cityEdge, distanceToStream, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { CrestScene } from './crest-scene.js';
import { MeadowDeeds, signLine } from './deeds.js';
import { createFauna } from './fauna.js';
import { createField } from './field.js';
import { FirstJourney } from './first-journey.js';
import { createHorunka } from '../../places/horunka.js';
import { EAST_ANGLE, FENCE_RADIUS, NORTH_ANGLE, WEST_ANGLE, awayFromCentre } from '../../places/horunka-plan.js';
import { createLivedIn } from './lived-in.js';
import { LESSON, LESSONS } from './loop-table.js';
import { RESIDENTS } from './residents.js';
import { createRoadside } from './roadside.js';
import { BELL_STAGE } from '../../play/season.js';
import { createStillBell } from './deep-one.js';
import { PLACE_LINES_ON, STAGES, TREE_LAMPS, residentsOn } from './still-bell.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const START_HOUR = 15.83; // 用走的，剛好傍晚到狼丘、五點到霍倫卡
// 〈鐘不能敲〉的那幾天：回家鐘停了；狼縮在城牆下，丘頂沒有狼嚎
const isHushed = BELL_STAGE === STAGES.aid || BELL_STAGE === STAGES.answer;
const wolvesAreAway = BELL_STAGE >= STAGES.signs && BELL_STAGE <= STAGES.answer;
const kilnMouth = () => pointOnRoad(STOP_AT.kiln, -20);

export const SCENE = {
  title: '西北門到霍倫卡',
  howLong: '走路約 22 分鐘，跑步約 9 分鐘。',
  startHour: START_HOUR,
  startAt: 3,
  story: { lines: { ...PLACE_LINES, ...PLACE_LINES_ON[BELL_STAGE] }, whoIsThere: WHO_IS_THERE },
  residents: residentsOn(BELL_STAGE, RESIDENTS),

  buildPlaces({ quality, materials, uniforms }) {
    const roadside = createRoadside(quality, materials, uniforms);
    const horunka = createHorunka(quality, materials);
    const livedIn = createLivedIn(quality, materials, uniforms);
    const field = createField(quality, materials);
    return {
      parts: [createCity(quality, materials), field, roadside, horunka, livedIn, createStillBell(BELL_STAGE, quality, materials)],
      bridge: roadside.bridge,
      chimneys: horunka.chimneys,
      writeSign: livedIn.writeSign,
      raiseRail: field.raiseRail,
      blossom: livedIn.blossom,
      materials,
    };
  },

  createFauna,
  lessons: { table: LESSONS, range: LESSON },
  createDeeds: options => new MeadowDeeds(options),
  createMoments: ({ fauna, sound, camera }) => (wolvesAreAway ? null : new CrestScene({ pack: fauna.pack, sound, camera })),
  createJourney: () => new FirstJourney(START_HOUR),

  exits: [
    { spot: SPOTS.gate, reach: 7, text: '進城', leg: 'outer-town', at: 'end', isGate: true },
    { spot: pointOnRoad(8, 15), reach: 7, text: '沿著城牆往東，走到北門', leg: 'north-road', at: 3 },
    { spot: pointOnRoad(10, -15), reach: 6, text: '沿著城牆往西，走外緣環路', leg: 'rim-road', at: 3 },
    { spot: pointOnRoad(STOP_AT.milestone + 4, -9), reach: 5, text: '往西走小路，去看邊緣', leg: 'rim-road', at: 'end' },
    { spot: awayFromCentre(EAST_ANGLE, FENCE_RADIUS + 1), reach: 5.5, text: '往東，去美黛', leg: 'east-road', at: 3, isOnward: () => true },
    { spot: awayFromCentre(WEST_ANGLE, FENCE_RADIUS + 1), reach: 5.5, text: '往西，進西林', leg: 'west-wood', at: 3 },
    { spot: awayFromCentre(NORTH_ANGLE, FENCE_RADIUS + 1), reach: 5.5, text: '往北，上森丘', leg: 'hill-trail', at: 3 },
  ],
  whyBlocked: (x, y) => (cityEdge(x, y) < 0.988 ? '城門裡是外城的街。站到門口，可以進城。' : null),

  // 這兩處不出現地名：靜草坡永遠不說話；狼丘在嚎叫之前先不揭曉
  isSilent: (stop, { fauna, moments }) => (
    stop.id === 'quiet' || (stop.id === 'herd' && fauna.herds.isStirred) || (stop.id === 'wolf' && fauna.groups.wolves.doing === 'howl' && !moments.isDone)
  ),

  // 整點的報時曲，城和霍倫卡同時敲；天黑時葛蕾特再用手敲三下
  chimes: [['town', SPOTS.gate], ['horunka', SPOTS.horunka]],
  handBell: isHushed ? null : { at: 18.45, spot: SPOTS.horunka, strokes: 3, within: 900 },

  // 附近最值得點起來的火：村裡的燈、炭窯、城門的燈
  blazeNear(player, { lamps, night }) {
    if (isHushed) {
      const lamp = TREE_LAMPS.reduce((best, one) => (distance(one, player) < distance(best, player) ? one : best));
      if (distance(lamp, player) < 32) return { x: lamp.x, y: lamp.y, height: groundHeight(lamp.x, lamp.y) + 1.9, intensity: 22 * lamps };
    }
    if (distance(player, SPOTS.horunka) < 150) {
      const { x, y } = SPOTS.horunka;
      return { x, y: y + 3, height: groundHeight(x, y) + 3.4, intensity: 60 * lamps };
    }
    if (distance(player, SPOTS.kiln) < 170) {
      const mouth = kilnMouth();
      return { x: mouth.x, y: mouth.y, height: groundHeight(mouth.x, mouth.y) + 0.8, intensity: 14 + 34 * night };
    }
    const { x, y } = SPOTS.gate;
    return { x: x + 3, y: y + 4, height: groundHeight(x, y) + 5, intensity: 50 * lamps };
  },

  emitSmoke({ player, puffs, places, fauna }) {
    if (distance(player, SPOTS.kiln) < 420) {
      const { x, y } = SPOTS.kiln;
      const at = { x, y: groundHeight(x, y) + 2.7, z: -y };
      puffs.emit(at, { vx: 0.5, vy: 1.25, radius: 0.5, grow: 0.62, opacity: 0.30, color: [0.62, 0.62, 0.64], life: 7 });
    }
    if (distance(player, SPOTS.horunka) < 500) places.smokeFromChimney(puffs);
    if (fauna.groups.boars.doing === 'huddle' && distance(player, SPOTS.wallow) < 60) { // 雨裡背上冒的白氣
      const boar = fauna.herds.boars[Math.floor(Math.random() * 4)];
      const at = { x: boar.x, y: groundHeight(boar.x, boar.y) + 1, z: -boar.y };
      puffs.emit(at, { vy: 0.45, radius: 0.16, grow: 0.3, opacity: 0.22, color: [0.75, 0.77, 0.79], life: 1.8 });
    }
  },

  // 一直在響的東西離玩家多遠
  soundsNear: (player, fauna) => ({
    toBrook: distanceToStream(player.x, player.y),
    toFire: distance(player, SPOTS.kiln),
    toHive: distance(player, SPOTS['bee-tree']),
    hive: SPOTS['bee-tree'],
    hiveActivity: fauna.groups.wasps.doing === 'still' ? 0.6 : 1,
  }),

  // 每一格：牌子上的字跟著天氣和時刻換
  onFrame({ game, places }) {
    const line = signLine(game);
    if (line === this.writtenSign) return;
    this.writtenSign = line;
    places.writeSign(line);
  },

  // 第一趟的時鐘要知道遇過狼沒有
  hasMetTheMoment: (player, moments) => moments.isDone || player.along > STOP_AT.kiln,
  isArrived: player => clamp(player.along, 0, ROAD_LENGTH) > ROAD_LENGTH - 60,
};
