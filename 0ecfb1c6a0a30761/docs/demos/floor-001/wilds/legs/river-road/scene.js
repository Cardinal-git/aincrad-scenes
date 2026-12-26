// 外城的河：北門到南端的望臺。市集、河港、河掉進天空的地方。
import { clamp, distance, smoothstep } from '../../lib/math.js';
import { createBrink } from '../../places/brink.js';
import { createStreetCorners } from '../../places/street-corners.js';
import { createHouses, emptyStreet } from '../../places/street-houses.js';
import { STOP_AT, SPOTS, cityEdge, distanceToStream, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { RiverDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import {
  createBarges,
  createBridge,
  createCatchRope,
  createCityAround,
  createDriftingCrate,
  createEggHouse,
  createFalls,
  createLamps,
  createLandings,
  createLots,
  createPort,
  createPriceBoard,
  createQuietPlace,
  createRopewalk,
  createSwing,
  createTerrace,
  emptyMarket,
  finishMarket,
} from './places.js';
import {
  BRIDGE,
  CRANE,
  HOUSES,
  LINES_ACROSS,
  MOUTH,
  OVERPASSES,
  PLAZA,
  RIM,
  STREET_LAMPS,
  STREET_THINGS,
  TERRACE,
  WALL_RADIUS,
  bridgeHeight,
  onTerrace,
} from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

const BRINK = 7; // 離邊緣這麼近就不再往前
const CROWD_EVERY = 2.6;
const clocks = { crowd: 0, creak: 0, giggle: 6 };

// 市集有人聲；碼頭的繩子會咿呀；聽不見鐘的地方，林子那邊有小孩在笑
function playRiverSounds({ dt, player, game, sound }) {
  const isDay = game.hour > 6.5 && game.hour < 18.6 && !game.isRaining;
  for (const key of Object.keys(clocks)) clocks[key] -= dt;
  const market = pointOnRoad(STOP_AT.bridge + 14 * Math.sin(performance.now() / 4000), 3);
  if (isDay && clocks.crowd < 0 && distance(player, market) < 85) {
    clocks.crowd = CROWD_EVERY * (0.5 + Math.random());
    sound.at('murmur', market, { high: Math.random() > 0.5 });
  }
  if (clocks.creak < 0 && distance(player, CRANE) < 60) {
    clocks.creak = 4 + 5 * Math.random();
    sound.at('creak', CRANE);
  }
  if (isDay && clocks.giggle < 0 && distance(player, SPOTS.quiet) < 90) {
    clocks.giggle = 9 + 12 * Math.random();
    sound.at('laugh', { x: SPOTS.quiet.x + 60, y: SPOTS.quiet.y - 20 });
  }
}

export const SCENE = {
  title: '外城：北門到南端的望臺',
  howLong: '沿河走約 28 分鐘。前半是街和市集，後半只剩下水，最後水也沒有了。',
  startHour: 8.8,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const market = emptyMarket();
    const street = emptyStreet({ sparseFrom: 1200 }); // 過了空地，就只剩零星幾戶
    const corners = createStreetCorners(quality, materials, street, {
      houses: HOUSES,
      overpasses: OVERPASSES,
      linesAcross: LINES_ACROSS,
      // 手機上，橋的左邊不擺攤，只擺右邊有人的那一排
      things: STREET_THINGS.filter(([, right, kind]) => quality.name !== 'phone' || right > 0 || !kind.endsWith('stall')),
    });
    const houses = createHouses(HOUSES, quality, materials, street);
    const barges = createBarges(quality, materials);
    const crate = createDriftingCrate(materials);
    const swing = createSwing(materials);
    return {
      parts: [
        createCityAround(quality, materials),
        houses,
        corners,
        createLamps(market),
        createBridge(quality, market, uniforms),
        createPriceBoard(market),
        createEggHouse(market),
        finishMarket(market, materials),
        createLots(quality, materials),
        createPort(quality, materials),
        barges,
        crate,
        createRopewalk(quality, materials),
        createQuietPlace(quality, materials),
        swing,
        createLandings(quality, materials),
        createCatchRope(quality, materials),
        createFalls(quality, materials, uniforms),
        createTerrace(quality, materials),
        createBrink(quality, materials, { middle: Math.atan2(-4985, 210), reach: 0.075 }),
      ],
      chimneys: houses.chimneys,
      barges: barges.barges,
      drifting: crate.drifting,
      swing: swing.swing,
    };
  },

  createFauna,
  createDeeds: options => new RiverDeeds(options),

  exits: [{ spot: pointOnRoad(1), reach: 8, text: '走出北門', leg: 'north-road', at: 3 }],
  whyBlocked(x, y) {
    if (Math.hypot(x - PLAZA.x, y - PLAZA.y) < WALL_RADIUS + 8) return '牆裡面是內城。這一邊沒有門。';
    if (cityEdge(x, y) > 0.9935) return '城牆。要出城，走北門。';
    if (onTerrace(x, y)) return onTerrace(x, y, 1.1) || Math.hypot(x, y) < Math.hypot(TERRACE.x, TERRACE.y) ? null : '欄杆是涼的。';
    return RIM - Math.hypot(x, y) < BRINK ? '再過去是天空。' : null;
  },

  chimes: [['town', PLAZA]],

  // 最近的一盞街燈
  blazeNear(player, { lamps }) {
    if (distance(player, BRIDGE) < 24) return { x: BRIDGE.x, y: BRIDGE.y, height: bridgeHeight(0) + 3.2, intensity: 42 * lamps };
    const spots = STREET_LAMPS.map(([stop, forward, right]) => pointOnRoad(STOP_AT[stop] + forward, right * 0.92));
    const near = spots.reduce((best, one) => (distance(one, player) < distance(best, player) ? one : best));
    return {
      x: near.x,
      y: near.y,
      height: groundHeight(near.x, near.y) + 2.2,
      intensity: distance(near, player) < 60 ? 30 * lamps : 0,
    };
  },

  emitSmoke({ player, puffs, places }) {
    if (player.along < STOP_AT.ropewalk) places.smokeFromChimney(puffs);
    // 河口的水氣
    if (distance(player, MOUTH) < 260 && Math.random() < 0.35)
      puffs.emit(
        {
          x: MOUTH.x + 16 * (Math.random() - 0.5),
          y: MOUTH.water - 1 - 5 * Math.random(),
          z: -MOUTH.y + 2 + 5 * Math.random(),
        },
        { vx: 0.2, vy: 0.9, radius: 0.9, grow: 0.9, opacity: 0.16, color: [0.86, 0.9, 0.92], life: 4.5 },
      );
  },

  soundsNear(player) {
    const toEdge = RIM - Math.hypot(player.x, player.y);
    const near = 1 - smoothstep(20, 380, toEdge);
    return {
      falls: MOUTH,
      toBrook: Math.min(distanceToStream(player.x, player.y), distance(player, MOUTH) * 0.25),
      toFire: 9999,
      toHive: 9999,
      hive: PLAZA,
      hiveActivity: 0,
      gust: clamp(1.2 * near * (0.8 + 0.2 * Math.sin(performance.now() / 3100)), 0, 1.6),
    };
  },

  onFrame: playRiverSounds,
};
