// 四隻巨甲蟲各推一顆泥球，沿著自己的溝來回。擋在前面，牠就停下來等，等久了爬到球上看你一眼。
// 有一隻的球卡在石頭上，推了一整天。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { DungBeetle, createDungBall } from '../../beasts/dung-beetle.js';
import { clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { groundHeight } from '../../terrain/land.js';
import { FURROWS, STUCK, alongFurrow } from './plan.js';

const PACE = 0.42;
const RADIUS = 0.46;
const BEHIND = 0.92; // 甲蟲離球心多遠
const WAITS_FOR = 2.6; // 路前面這麼近有人就停
const AWAKE = hour => hour > 6.4 && hour < 19.2;

export class Beetles {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const simple = quality.name !== 'desktop';
    const count = quality.name === 'phone' ? 3 : 5;
    this.all = Array.from({ length: count }, (_, index) => {
      const body = new DungBeetle({ simple, seed: hash(index, 1021), size: 0.92 + 0.18 * hash(index, 1022) });
      const ball = createDungBall(RADIUS, hash(index, 1023), simple);
      for (const mesh of [body.mesh, ball]) {
        mesh.visible = false;
        scene.add(mesh);
      }
      const isStuck = index === 0;
      return {
        index,
        body,
        ball,
        isStuck,
        furrow: FURROWS[index],
        t: isStuck ? 0.5 : hash(index, 1024),
        way: 1,
        speed: 0,
        lifts: 0,
        blockedFor: 0,
        rolled: 0,
        heading: 0,
      };
    });
    this.clock = 0;
    this.pushed = false; // 卡住的那隻，有人幫牠推過了
    this.axis = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.scrapeIn = 1;
  }

  get stuck() {
    return this.all[0];
  }

  free() {
    this.pushed = true;
  }

  update(dt, player, { hour, rain, snap }) {
    this.clock += dt;
    this.scrapeIn -= dt;
    const isAwake = AWAKE(hour) && !rain;
    for (const one of this.all) {
      const place = this.#placeOf(one);
      const away = distance(place, player);
      const isShown = away < Math.min(150, this.quality.beasts.simulateWithin);
      one.body.mesh.visible = one.ball.visible = isShown;
      if (!isShown) continue;
      this.#live(one, player, dt, { isAwake, snap });
      if (this.scrapeIn < 0 && one.speed > 0.15 && away < 26) {
        this.scrapeIn = 0.8 + 0.6 * Math.random();
        this.sound.at(Math.random() < 0.3 ? 'tick' : 'rolling', place);
      }
    }
  }

  #placeOf(one) {
    if (one.isStuck && !this.pushed) return { x: STUCK.x, y: STUCK.y, heading: Math.atan2(STUCK.ty, STUCK.tx) };
    if (one.isStuck) {
      const heading = Math.atan2(STUCK.ty, STUCK.tx) + 0.9;
      return { x: STUCK.x + Math.cos(heading) * one.rolled, y: STUCK.y + Math.sin(heading) * one.rolled, heading };
    }
    const at = alongFurrow(one.furrow, one.t);
    return { ...at, heading: at.heading + (one.way > 0 ? 0 : Math.PI) };
  }

  #live(one, player, dt, { isAwake, snap }) {
    const at = this.#placeOf(one);
    const ahead = { x: at.x + Math.cos(at.heading) * 1.2, y: at.y + Math.sin(at.heading) * 1.2 };
    const isJustFreed = one.isStuck && this.pushed && one.rolled < 5; // 剛推過的人就站在旁邊，不算擋路
    const isBlocked = !isJustFreed && distance(ahead, player) < WAITS_FOR && player.speed < 3;
    const isStruggling = one.isStuck && !this.pushed;
    one.blockedFor = isBlocked ? one.blockedFor + dt : 0;
    const wanted = !isAwake || isBlocked || isStruggling || (one.isStuck && one.rolled > 34) ? 0 : PACE;
    one.speed += (wanted - one.speed) * easeFactor(dt, 3);
    const step = one.speed * dt;
    if (one.isStuck) one.rolled += this.pushed ? step : 0;
    else {
      one.t += (one.way * step) / one.furrow.long;
      if (one.t > 0.97 || one.t < 0.03) one.way = one.t > 0.5 ? -1 : 1;
    }
    // 球往前滾
    const { ball, body } = one;
    const nudge = isStruggling && isAwake ? 0.035 * Math.max(0, Math.sin(this.clock * 2.6)) : 0;
    ball.position.set(
      at.x + Math.cos(at.heading) * nudge,
      groundHeight(at.x, at.y) + RADIUS * 0.95,
      -(at.y + Math.sin(at.heading) * nudge),
    );
    this.axis.set(Math.sin(at.heading), 0, Math.cos(at.heading));
    ball.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis, -step / RADIUS));
    // 甲蟲在球後面，頭朝後、屁股朝球：倒著推
    const lifts = one.blockedFor > 1.6 ? 1 : 0;
    one.lifts += (lifts - one.lifts) * easeFactor(dt, 3);
    const back = at.heading + Math.PI;
    const x = at.x + Math.cos(back) * BEHIND;
    const y = at.y + Math.sin(back) * BEHIND;
    const faces = one.lifts > 0.4 ? Math.atan2(player.y - y, player.x - x) : back;
    one.heading = snap ? faces : wrapAngle(one.heading + wrapAngle(faces - one.heading) * easeFactor(dt, 4));
    body.mesh.position.set(x, groundHeight(x, y), -y);
    body.mesh.rotation.y = one.heading + Math.PI / 2;
    const effort = isStruggling && isAwake ? 0.5 : one.speed;
    body.update(dt, effort, { tilt: isAwake ? clamp(1 - one.lifts, 0, 1) : 0, lifts: one.lifts });
    for (const mesh of [body.shell, ...body.legs]) mesh.castShadow = distance(at, player) < (this.quality.shadows?.radius ?? 0);
  }
}
