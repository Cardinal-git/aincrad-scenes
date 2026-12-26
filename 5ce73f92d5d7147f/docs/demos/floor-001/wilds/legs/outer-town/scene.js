// 外城西半：內城便門到西北門。這段路上有什麼、住著誰、發生什麼。
import { distance } from '../../lib/math.js';
import { createStreetCorners } from '../../places/street-corners.js';
import { offsetFrom } from '../../places/prop-batch.js';
import { createHouses, emptyStreet } from '../../places/street-houses.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, cityEdge, distanceToStream, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { OuterTownDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { BAND, GROUND, PLAZA, WHY_CLOSED, isInside } from './inner-city.js';
import { isBeyondLine } from './line.js';
import {
  createAlley,
  createCanal,
  createFarmhouse,
  createGate,
  createGreen,
  createInnerWall,
  createPlotScene,
  createUnfinishedWall,
  createWorkshops,
} from './places.js';
import { HOUSES, LINES_ACROSS, OVERPASSES, STREET_LAMPS, STREET_THINGS, atDoorOf } from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const stove = atDoorOf('soup', 1.3, -2.3);
const glow = atDoorOf('soup', 2.6, -2.5); // 火光從灶口往街上照。光點放在灶裡，站在旁邊的人會整個變白
let lastStroke = null;
const BAND_EVERY = 11;
const HUM_EVERY = 13;
const DAY = [8, 20];
// 開場的遠景：從街口回頭看，內城的牆擋住半個天，黑鐵宮在牆後面
const OPENING = { ...offsetFrom(SPOTS.postern, 2.4, 45), height: GROUND + 11, target: { ...SPOTS.postern, height: GROUND + 12.5 } };
const clocks = { band: 2, hum: 6 };

// 牆那邊的樂隊、皮普跟著哼、皮匠的槌子
function playTownSounds({ dt, player, game, sound, townsfolk }) {
  const isDay = game.hour > DAY[0] && game.hour < DAY[1];
  for (const key of ['band', 'hum']) clocks[key] -= dt;
  if (isDay && clocks.band < 0 && distance(player, SPOTS.postern) < 150) {
    clocks.band = BAND_EVERY;
    sound.tune(BAND, { muffled: true, volume: 0.34, loudWithin: 26 });
    sound.tune(BAND, {
      muffled: true,
      pitch: 131,
      volume: 0.22,
      loudWithin: 26,
      notes: [
        [0, 0, 1],
        [7, 2, 1],
        [5, 3, 1],
        [0, 5, 1],
        [5, 6, 1],
        [-5, 8, 1],
        [0, 9, 2],
      ],
    });
  }
  const pip = townsfolk.people.find(({ info }) => info.id === 'pip');
  if (!pip.isHome && pip.pose === 'scrub' && clocks.hum < 0 && distance(player, pip) < 26 && townsfolk.silence <= 0) {
    clocks.hum = HUM_EVERY;
    sound.tune(pip, {
      pitch: 392,
      beat: 0.6,
      wave: 'sine',
      volume: 0.1,
      loudWithin: 7,
      offKey: townsfolk.deeds.has('tune') ? 0.35 : 0.75,
    });
  }
  const kaspar = townsfolk.people.find(({ info }) => info.id === 'kaspar');
  // 隔著半條街就不響：聽到的時候，要看得到是誰在敲。
  // 只在手腕由抬起變成落定的那一格出聲，不另跑計時器。
  const body = kaspar.body?.body;
  if (!kaspar.isHome && kaspar.pose === 'hammer' && body?.mesh.visible && body.posed > 0.8 && body.poseName === 'hammer') {
    const stroke = body.hammerUp > 0;
    if (!stroke && lastStroke && distance(player, kaspar) < 34) sound.at('tap', kaspar);
    lastStroke = stroke;
  } else lastStroke = null;
}

export const SCENE = {
  title: '外城：便門到西北門',
  howLong: '走路約 17 分鐘，跑步約 7 分鐘。',
  startHour: 9.6,
  startAt: 9, // 已經走出門洞，看得到整條街
  looksAhead: 61,
  opening: OPENING,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const street = emptyStreet();
    const corners = createStreetCorners(quality, materials, street, {
      houses: HOUSES,
      overpasses: OVERPASSES,
      linesAcross: LINES_ACROSS,
      things: STREET_THINGS,
    });
    const houses = createHouses(HOUSES, quality, materials, street);
    const canal = createCanal(quality, materials, uniforms);
    return {
      parts: [
        createInnerWall(quality, materials),
        houses,
        createAlley(quality, materials),
        createWorkshops(quality, materials),
        canal,
        createGreen(quality, materials),
        corners,
        createFarmhouse(quality, materials),
        createPlotScene(quality, materials),
        createUnfinishedWall(quality, materials),
        createGate(quality, materials),
      ],
      bridge: canal.bridge,
      chimneys: houses.chimneys,
    };
  },

  createFauna,
  createDeeds: options => new OuterTownDeeds(options),

  exits: [{ spot: pointOnRoad(ROAD_LENGTH - 1), reach: 9, text: '走出城門', leg: 'meadow', at: 3 }],
  isDangerous: isBeyondLine,
  whyBlocked(x, y) {
    if (isInside(x, y, 1.2)) return WHY_CLOSED;
    if (cityEdge(x, y) > 1.012) return '牆外面是西野。這裡沒有路，從西北門出去吧。';
    return null;
  },

  chimes: [['town', PLAZA]],

  // 最近的一盞：湯店的灶、街燈、城門的燈
  blazeNear(player, { lamps, night }) {
    if (distance(player, stove) < 60)
      return { x: glow.x, y: glow.y, height: groundHeight(glow.x, glow.y) + 0.7, intensity: 3 + 15 * night };
    if (distance(player, SPOTS.farmhouse) < 60) {
      const { x, y } = atDoorOf('farmhouse', 2.2);
      return { x, y, height: groundHeight(x, y) + 2.2, intensity: 34 * lamps };
    }
    const [stop, forward, right] = STREET_LAMPS.reduce((best, one) =>
      Math.abs(STOP_AT[one[0]] + one[1] - player.along) < Math.abs(STOP_AT[best[0]] + best[1] - player.along) ? one : best,
    );
    const { x, y } = pointOnRoad(STOP_AT[stop] + forward, right * 0.92);
    if (distance(player, { x, y }) < 60) return { x, y, height: groundHeight(x, y) + 2.2, intensity: 30 * lamps };
    const { gate } = SPOTS;
    return { x: gate.x + 3, y: gate.y + 4, height: groundHeight(gate.x, gate.y) + 5, intensity: 50 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (player.along < STOP_AT.green) places.smokeFromChimney(puffs);
    if (distance(player, stove) < 45) {
      puffs.emit(
        { x: stove.x, y: groundHeight(stove.x, stove.y) + 1.4, z: -stove.y },
        { vx: 0.12, vy: 0.5, radius: 0.12, grow: 0.22, opacity: 0.22, color: [0.8, 0.79, 0.77], life: 2.4 },
      );
    }
  },

  soundsNear: player => ({
    toBrook: distanceToStream(player.x, player.y),
    toFire: distance(player, stove),
    toHive: 9999,
    hive: PLAZA,
    hiveActivity: 0,
  }),

  onFrame: playTownSounds,
};
