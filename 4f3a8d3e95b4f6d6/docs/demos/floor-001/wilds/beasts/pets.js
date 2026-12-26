// 住家的貓與看路的狗。一戶各一隻，不進戰鬥、沒有互動按鈕。
import { clamp, distance, lerp, wrapAngle, smoothstep } from '../lib/math.js';
import { pointOnRoad } from '../terrain/land.js';
import { floorHeight, footingOf } from '../places/floors.js';
import { createFurMaterial } from './fur.js';
import { PetBody } from './pet-body.js';

export class Pets {
  constructor({ scene, quality }, { house, porch, along, side, town }) {
    const simple = quality.name !== 'desktop';
    const { material } = createFurMaterial();
    this.cat = new PetBody({ dog: false, coat: town ? '#927b69' : '#b18b69', material, simple, seed: 1 });
    this.dog = new PetBody({ dog: true, coat: town ? '#96765c' : '#7e6757', material, simple, seed: 2 });
    for (const body of [this.cat, this.dog]) {
      body.mesh.visible = false;
      body.mesh.castShadow = !simple;
      scene.add(body.mesh);
    }
    this.home = along;
    this.nap = pointOnRoad(along, 2.5);
    this.porch = porch;
    this.side = side;
    this.sill = footingOf(house).high + 0.12 + (house.raised ?? 0) + 1.15 + (house.sill ?? 0);
    this.at = along;
    this.heading = Math.atan2(this.nap.ty, this.nap.tx) + 1.75;
    this.follow = 0;
    this.cooldown = 0;
    this.sun = 0;
    this.turn = 1.36;
  }

  update(dt, player, { hour, rain, snap }) {
    const cat = this.cat;
    const window = this.porch(0.21, this.side);
    cat.mesh.visible = distance(player, window) < 22;
    if (cat.mesh.visible) {
      const wanted = rain ? 0 : hour >= 10 && hour < 17 ? 1 : 0;
      if (snap) {
        this.sun = wanted;
        this.turn = 1.36;
      }
      const facing = this.sun === wanted ? 1.36 : wanted ? 0 : lerp(1.36, Math.PI, smoothstep(0, 0.25, this.sun));
      this.turn += clamp(facing - this.turn, -dt * 8, dt * 8);
      const delta =
        (this.sun === 0 || this.sun === 1) && Math.abs(facing - this.turn) > 0.35
          ? 0
          : clamp(wanted - this.sun, -dt * 0.75, dt * 0.75);
      this.sun += delta;
      const t = this.sun;
      const p = this.porch(0.21 + t * 2.32, this.side);
      // 從窗臺躍到廊上，再走出簷下；雨來原路回去。
      const leap = Math.min(1, t / 0.48);
      const y = lerp(this.sill, floorHeight(p.x, p.y), leap) + 1.8 * leap * (1 - leap);
      cat.mesh.position.set(p.x, y, -p.y);
      cat.mesh.rotation.y = window.heading + Math.PI / 2 + this.turn;
      const flight = Math.sin(Math.PI * leap);
      cat.update(dt, delta ? 1.74 : 0, this.sun === wanted, Math.sign(delta) * 0.42 * flight, flight);
    }

    const dog = this.dog;
    const near = distance(player, this.nap);
    dog.mesh.visible = near < 48;
    if (snap || !dog.mesh.visible) {
      this.follow = this.cooldown = 0;
      this.at = this.home;
      this.heading = Math.atan2(this.nap.ty, this.nap.tx) + 1.75;
    }
    if (!dog.mesh.visible) return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const passed = (player.along - this.home) * Math.cos(player.heading - Math.atan2(this.nap.ty, this.nap.tx)) >= 0;
    if (passed && !this.cooldown && near < 4.1 && player.speed > 0.5 && !rain && hour > 6 && hour < 20) {
      this.follow = 5.8;
      this.cooldown = 24;
    }
    this.follow = Math.max(0, this.follow - dt);
    const goal = this.follow ? clamp(player.along, this.home - 8, this.home + 8) : this.home;
    const travel = clamp(goal - this.at, -dt * 1.95, dt * 1.95);
    let p = pointOnRoad(this.at, 2.5);
    let speed = 0;
    if (Math.abs(travel) > 0.001) {
      const heading = Math.atan2(p.ty, p.tx) + (travel < 0 ? Math.PI : 0);
      const turn = wrapAngle(heading - this.heading);
      this.heading += clamp(turn, -dt * 4.8, dt * 4.8);
      if (Math.abs(turn) < 0.35 && dog.rest < 0.35) {
        this.at += travel;
        speed = Math.abs(travel) / Math.max(0.001, dt);
        p = pointOnRoad(this.at, 2.5);
      } else speed = 0.37;
    }
    if (!this.follow && this.at === this.home) {
      this.heading += clamp(wrapAngle(Math.atan2(p.ty, p.tx) + 1.75 - this.heading), -dt * 3, dt * 3);
    }
    dog.mesh.position.set(p.x, floorHeight(p.x, p.y), -p.y);
    dog.mesh.rotation.y = this.heading + Math.PI / 2;
    dog.update(dt, speed, !this.follow && this.at === this.home);
  }
}
