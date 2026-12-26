// 托爾巴納北門到塔門：樹蓋住的路、會響的木片、巡邏的、塔影線、營地，和一扇永遠開著的門。
import { forestFloor } from './litter.js';
import { createCrags } from '../../places/crags.js';
import { distance, easeFactor, smoothstep } from '../../lib/math.js';
import { CENTRE as TOWN, GREAT_MILL } from '../../places/tolbana-plan.js';
import { createTolbana, turnMills } from '../../places/tolbana.js';
import { SPOTS, STOP_AT, TOWER, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { TowerDeeds } from './deeds.js';
import { createFauna } from './fauna.js';
import { createCamp, createCave, createClappers, createMendedRoad, createMossTree, createTowerBase } from './places.js';
import { BASE_RADIUS, DOOR, FIRE } from './plan.js';
import { RESIDENTS } from './residents.js';
import { PLACE_LINES, WHO_IS_THERE } from './story.js';

// 過了塔影線，鳥和風都退開；到了營地的火邊才又有聲音
class TowerHush {
  hush = 0;
  isDone = true;

  update(dt, { player }) {
    const past = smoothstep(STOP_AT.shade - 40, STOP_AT.shade + 50, player.along);
    const byFire = 1 - smoothstep(14, 46, distance(player, FIRE));
    const wanted = past * (0.82 - 0.55 * byFire);
    this.hush += (wanted - this.hush) * easeFactor(dt, 0.8);
  }

  reset() {
    this.hush = 0;
  }
}

export const SCENE = {
  title: '托爾巴納到塔門',
  howLong: '走路約 14 分鐘。路上聽到木片響，就先站著。',
  startHour: 13.8,
  startAt: 3,
  story: { lines: PLACE_LINES, whoIsThere: WHO_IS_THERE },
  residents: RESIDENTS,

  buildPlaces({ quality, materials, uniforms }) {
    const cave = createCave(quality, materials);
    const tolbana = createTolbana(quality, materials, uniforms, { within: 130, hasFarm: false });
    return {
      parts: [
        tolbana,
        createCrags(quality, true),
        forestFloor(quality, materials, cave),
        createClappers(quality, materials),
        cave,
        createMendedRoad(quality, materials),
        createCamp(quality, materials, uniforms),
        createMossTree(quality, materials),
        createTowerBase(quality, materials),
      ],
      chimneys: tolbana.chimneys,
      mills: tolbana.mills,
    };
  },

  createFauna,
  createDeeds: options => new TowerDeeds(options),
  createMoments: () => new TowerHush(),

  exits: [{ spot: { x: 574, y: 3131 }, reach: 6.5, text: '回托爾巴納', leg: 'valley-road', at: 'north' }],
  whyBlocked(x, y) {
    if (y > DOOR.y - 1.2 && Math.abs(x) < DOOR.width) return '裡面的路還沒有好。門會一直開著。';
    if (Math.hypot(x, y - TOWER.y) < BASE_RADIUS + 1.5) return '塔的牆，摸起來是冷的。';
    if (distance({ x, y }, TOWN) < 96) return '裡面是托爾巴納。站在北門口，可以進去。';
    return null;
  },

  chimes: [['tolbana', GREAT_MILL]],

  blazeNear(player, { lamps, night }) {
    if (distance(player, FIRE) < 60) return { ...FIRE, height: groundHeight(FIRE.x, FIRE.y) + 0.9, intensity: 3.5 + 4.5 * night };
    if (distance(player, SPOTS.gate) < 70)
      return { x: 5.6, y: DOOR.y - 6, height: groundHeight(0, DOOR.y - 8) + 1.6, intensity: 34 * lamps };
    const gate = pointOnRoad(4, -4);
    return { x: gate.x, y: gate.y - 12, height: groundHeight(gate.x, gate.y) + 2.6, intensity: 46 * lamps };
  },

  emitSmoke({ player, puffs, places }) {
    if (distance(player, TOWN) < 380) places.smokeFromChimney(puffs);
    if (distance(player, FIRE) < 200)
      puffs.emit(
        { x: FIRE.x, y: groundHeight(FIRE.x, FIRE.y) + 0.7, z: -FIRE.y },
        { vx: 0.25, vy: 0.9, radius: 0.12, grow: 0.36, opacity: 0.16, color: [0.62, 0.62, 0.63], life: 6 },
      );
  },

  soundsNear: player => ({
    bounce: .76 * Math.max(0, 1 - distance(player, SPOTS.gate) / 460),
    slap: .32 * Math.max(0, 1 - distance(player, SPOTS.gate) / 185),
    toBrook: 9999, toFire: distance(player, FIRE), toHive: 9999, hive: FIRE, hiveActivity: 0,
  }),

  onFrame({ places, dt }) {
    turnMills(places.mills, dt, 0.8 + 0.3 * Math.sin(performance.now() / 4700));
  },
};
