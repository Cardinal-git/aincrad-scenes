// 邊緣上的動物：牆上的燕子、停在風裡的隼、每天自己來看落日的那隻羊、排隊的毛蟲、草裡的野兔。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { Bird } from '../../beasts/bird.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { GoatBody } from '../../beasts/goat-body.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { mergePainted, painted } from '../../lib/merge-painted.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { HOVER, NESTS, NEST_WALL, SUNSET, beside } from './plan.js';

const wallSide = (along, out) => beside(NEST_WALL, along, out);

// 燕子：從自己的洞出來，繞一大圈，再回去餵。白天一直來回
class Swallows {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const count = { desktop: 11, laptop: 7, phone: 4 }[quality.name];
    this.all = Array.from({ length: count }, (_, i) => {
      const bird = new Bird('swallow', { size: 1.25, seed: hash(i, 1061) });
      bird.mesh.visible = false;
      scene.add(bird.mesh);
      return {
        bird,
        nest: NESTS[(i * 3) % NESTS.length],
        t: hash(i, 1062),
        round: 11 + 6 * hash(i, 1063),
        reach: 11 + 20 * hash(i, 1064),
        side: i % 2 ? 1 : -1,
        last: new THREE.Vector3(),
      };
    });
    this.base = groundHeight(NEST_WALL.x, NEST_WALL.y);
    this.chirpIn = 0;
    this.point = new THREE.Vector3();
  }

  update(dt, player, { hour, rain }) {
    const away = distance(NEST_WALL, player);
    const isOut = hour > 5.6 && hour < 18.9 && !rain;
    const isShown = away < 170;
    this.chirpIn -= dt;
    if (isShown && this.chirpIn < 0 && away < 60 && hour > 5 && hour < 20) {
      this.chirpIn = 0.35 + 1.1 * Math.random();
      this.sound.at('twitter', wallSide(8 * Math.random() - 4, 0.5));
    }
    for (const one of this.all) {
      const { bird, nest } = one;
      bird.mesh.visible = isShown;
      if (!isShown) continue;
      one.t = (one.t + dt / one.round) % 1;
      const inNest = !isOut || one.t < 0.24; // 停在洞口餵
      const u = clamp((one.t - 0.24) / 0.76, 0, 1);
      const out = inNest ? 0.16 : 0.16 + one.reach * Math.sin(u * Math.PI) ** 0.8;
      const along = nest.along + (inNest ? 0 : one.side * one.reach * 0.8 * Math.sin(u * Math.PI * 2));
      const up = nest.up + 0.08 + (inNest ? 0 : 2.6 * Math.sin(u * Math.PI * 3) * Math.sin(u * Math.PI) - 1.4 * Math.sin(u * Math.PI));
      const at = wallSide(along, out);
      this.point.set(at.x, this.base + Math.max(0.5, up), -at.y);
      const heading = inNest ? NEST_WALL.heading + Math.PI : Math.atan2(-(this.point.z - one.last.z), this.point.x - one.last.x);
      const climb = inNest
        ? 0.5
        : clamp(
            (this.point.y - one.last.y) / Math.max(0.01, Math.hypot(this.point.x - one.last.x, this.point.z - one.last.z)),
            -0.8,
            0.8,
          );
      bird.mesh.position.copy(this.point);
      bird.mesh.rotation.y = heading + Math.PI / 2;
      bird.update(
        dt,
        inNest
          ? { open: 0.05, pitch: 0.7, fan: 0.6 }
          : { beat: (u * 37) % 1 < 0.6 ? 8 : 0, reach: 0.75, pitch: climb * 0.7, roll: 0.5 * one.side * Math.sin(u * Math.PI * 2) },
      );
      one.last.copy(this.point);
    }
  }
}

// 隼：對著風停住，只有尾巴和翅膀尖在動。人站著不動，牠會慢慢飄過來一點
class Hoverer {
  constructor({ scene, sound }) {
    this.sound = sound;
    this.bird = new Bird('kestrel', { size: 1.5, seed: 0.4, hasTips: true });
    this.bird.mesh.visible = false;
    scene.add(this.bird.mesh);
    this.clock = 0;
    this.near = 0; // 0 在外面，1 飄到最近
    this.watched = 0;
  }

  update(dt, player, { hour, rain }) {
    this.clock += dt;
    const away = distance(HOVER, player);
    const isShown = away < 260 && hour > 6 && hour < 18.6 && !rain;
    this.bird.mesh.visible = isShown;
    if (!isShown) return;
    const isStill = player.speed < 0.4 && away < 26;
    this.near += ((isStill ? 1 : 0) - this.near) * easeFactor(dt, isStill ? 0.16 : 0.8);
    if (isStill) this.watched += dt;
    const gust = Math.sin(this.clock * 0.9) * Math.sin(this.clock * 0.37 + 1);
    const out = 13 - 8.5 * this.near;
    const x = HOVER.x + HOVER.tx * out + -HOVER.ty * 1.4 * Math.sin(this.clock * 0.31);
    const y = HOVER.y + HOVER.ty * out + HOVER.tx * 1.4 * Math.sin(this.clock * 0.31);
    const { mesh } = this.bird;
    mesh.position.set(x, groundHeight(HOVER.x, HOVER.y) + 1.9 + 0.5 * gust, -y);
    mesh.rotation.y = HOVER.heading + Math.PI / 2 + 0.12 * Math.sin(this.clock * 0.5); // 臉朝外，風從那邊來
    this.bird.update(dt, {
      beat: gust > 0.35 ? 7 : 0,
      reach: 0.18,
      hold: 0.2 + 0.08 * gust,
      pitch: 0.18,
      roll: 0.14 * Math.sin(this.clock * 0.7),
      fan: 0.7 + 0.3 * gust,
    });
  }
}

// 羊：下午四點半自己走過來，坐到太陽下去，再自己走回去。沒有人帶牠
class SunsetGoat {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const { material } = createFurMaterial();
    this.body = new GoatBody({ simple: quality.name !== 'desktop', material, seed: 0.77, size: 1.3, kind: 1 });
    this.body.mesh.visible = false;
    scene.add(this.body.mesh);
    this.seat = beside(SUNSET, -1.0, 1.0);
    this.home = pointOnRoad(STOP_AT.sunset + 90, 6);
    Object.assign(this, { x: this.home.x, y: this.home.y, heading: 0, speed: 0 });
    this.bleatIn = 4;
  }

  isSitting(hour) {
    return hour > 16.6 && hour < 18.5;
  }

  update(dt, player, { hour, snap }) {
    const goal = this.isSitting(hour) ? this.seat : this.home;
    const isAbout = hour > 16.2 && hour < 19;
    const isShown = isAbout && distance(this, player) < 190;
    this.body.mesh.visible = isShown;
    if (snap || !isShown) Object.assign(this, { x: goal.x, y: goal.y, speed: 0, heading: SUNSET.heading });
    if (!isShown) return;
    const left = distance(this, goal);
    const isWalking = left > 0.4;
    const wanted = isWalking ? Math.atan2(goal.y - this.y, goal.x - this.x) : SUNSET.heading;
    this.heading = wrapAngle(this.heading + wrapAngle(wanted - this.heading) * easeFactor(dt, 3));
    this.speed += ((isWalking ? 0.9 : 0) - this.speed) * easeFactor(dt, 3);
    this.x += Math.cos(this.heading) * Math.min(left, this.speed * dt);
    this.y += Math.sin(this.heading) * Math.min(left, this.speed * dt);
    this.bleatIn -= dt;
    if (this.bleatIn < 0) {
      this.bleatIn = 18 + 20 * Math.random();
      if (distance(this, player) < 40) this.sound.at('bleat', this);
    }
    const pose = !isWalking && this.isSitting(hour) ? 'lie' : 'stand';
    standOnGround(this.body.mesh, this, { tilt: 0.7 });
    this.body.update(dt, this.speed, pose, groundUnder(this.body.mesh));
    this.body.mesh.castShadow = distance(this, player) < (this.quality.shadows?.radius ?? 0);
  }
}

// 毛蟲：一隻接一隻過馬路。第一隻停，後面全部停
const SEGMENTS = 5;
class Parade {
  constructor({ scene, quality }) {
    this.count = { desktop: 17, laptop: 13, phone: 9 }[quality.name];
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      this.count * SEGMENTS,
    );
    this.mesh.name = 'caterpillars';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const skins = ['#8fae4a', '#a8c05c', '#7a9a3e'].map(color => new THREE.Color(color));
    const dark = new THREE.Color('#4a3428');
    for (let i = 0; i < this.count; i++)
      for (let k = 0; k < SEGMENTS; k++) this.mesh.setColorAt(i * SEGMENTS + k, k ? skins[(i + k) % 3] : dark);
    scene.add(this.mesh);
    this.along = 0;
    this.clock = 0;
    this.matrix = new THREE.Matrix4();
  }

  update(dt, player, { hour, rain }) {
    const isShown = distance(SPOTS.parade, player) < 60 && hour > 6.5 && hour < 18.5 && !rain;
    this.mesh.visible = isShown;
    if (!isShown) return;
    const isBlocked = distance(this.#at(this.along), player) < 1.1 && player.speed < 1;
    if (!isBlocked) {
      this.clock += dt;
      this.along = (this.along + dt * 0.11) % 24;
    }
    for (let i = 0; i < this.count; i++) {
      const size = 0.95 + 0.4 * hash(i, 1071);
      const hump = 0.5 + 0.5 * Math.sin(this.clock * 5 - i * 0.7);
      for (let k = 0; k < SEGMENTS; k++) {
        const back = 0.14 - k * (0.075 - 0.018 * hump);
        const at = this.#at(this.along - i * 0.4 + back * size);
        const arch = Math.sin((k / (SEGMENTS - 1)) * Math.PI) * hump;
        const round = size * (k ? 1 - 0.06 * Math.abs(k - 2) : 0.82);
        this.matrix.makeScale(round, round, round).setPosition(at.x, groundHeight(at.x, at.y) + (0.05 + 0.07 * arch) * size, -at.y);
        this.mesh.setMatrixAt(i * SEGMENTS + k, this.matrix);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // 斜斜地橫過路，稍微彎
  #at(metres) {
    return pointOnRoad(STOP_AT.parade + 1.4 * Math.sin(metres * 0.4), -8 + metres);
  }
}

// 野兔：只看得到草動，再走近，耳朵豎起來，然後一溜煙不見
class Hares {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const [FUR, PALE] = ['#9a7f5c', '#d9cdb4'];
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const ball = (radius, scale, at, color) => painted(new THREE.SphereGeometry(radius, 11, 8).scale(...scale).translate(...at), color);
    const both = make => [-1, 1].map(make);
    const bodyShape = mergePainted([
      ball(0.14, [0.85, 0.9, 1.45], [0, 0.17, -0.03], FUR),
      ball(0.1, [0.9, 1, 1.1], [0, 0.14, -0.17], FUR),
      ball(0.045, [1, 1, 1], [0, 0.2, -0.27], PALE),
      ...both(side => ball(0.03, [0.8, 0.7, 1.7], [side * 0.06, 0.025, 0.05], PALE)),
      ...both(side => painted(new THREE.CylinderGeometry(0.02, 0.018, 0.13, 6).translate(side * 0.055, 0.085, 0.09), FUR)),
    ]);
    const headShape = mergePainted([
      ball(0.075, [0.86, 0.95, 1.15], [0, 0, 0], FUR),
      ball(0.03, [1, 1, 1], [0, -0.015, 0.075], PALE),
      ...both(side => ball(0.011, [1, 1, 1], [side * 0.052, 0.018, 0.045], '#1a130d')),
    ]);
    const earShape = mergePainted([ball(0.03, [0.75, 3.1, 0.4], [0, 0.085, 0], FUR)]);
    const count = quality.name === 'phone' ? 3 : 5;
    this.all = Array.from({ length: count }, (_, i) => {
      const group = new THREE.Mesh(bodyShape, material);
      group.name = 'hare';
      const head = new THREE.Mesh(headShape, material);
      head.position.set(0, 0.27, 0.17);
      group.add(head);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earShape, material);
        ear.position.set(side * 0.03, 0.045, -0.025);
        head.add(ear);
        head.userData[side] = ear;
      }
      group.scale.setScalar(1.15);
      group.visible = false;
      scene.add(group);
      const home = { x: SPOTS.hares.x + 16 * (hash(i, 1081) - 0.5), y: SPOTS.hares.y + 16 * (hash(i, 1082) - 0.5) };
      return {
        group,
        head,
        home,
        x: home.x,
        y: home.y,
        heading: 6 * hash(i, 1083),
        speed: 0,
        hop: 0,
        alert: 0,
        seed: hash(i, 1084),
      };
    });
    this.clock = 0;
  }
  update(dt, player, { hour, snap }) {
    this.clock += dt;
    const isOut = hour > 5 && hour < 20;
    for (const one of this.all) {
      const away = distance(one, player);
      one.group.visible = isOut && distance(one.home, player) < 90;
      if (!one.group.visible || snap) {
        Object.assign(one, { x: one.home.x, y: one.home.y, speed: 0 });
        if (!one.group.visible) continue;
      }
      const flees = away < (player.speed > 3 ? 15 : 7.5);
      const isHome = distance(one, one.home) < 1.2;
      one.alert += ((away < 19 ? 1 : 0) - one.alert) * easeFactor(dt, 4);
      const wanted = flees
        ? Math.atan2(one.y - player.y, one.x - player.x) + 0.5 * Math.sin(this.clock * 3 + one.seed * 9)
        : isHome
          ? null
          : Math.atan2(one.home.y - one.y, one.home.x - one.x);
      if (wanted !== null) one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, flees ? 9 : 3));
      const nibbles = Math.sin(this.clock * 0.35 + one.seed * 20) > 0.7 ? 0.5 : 0;
      const pace = flees ? 7.5 : wanted === null ? nibbles * 0.5 : away > 24 ? 1.6 : 0;
      one.speed += (pace - one.speed) * easeFactor(dt, flees ? 7 : 3);
      one.x += Math.cos(one.heading) * one.speed * dt;
      one.y += Math.sin(one.heading) * one.speed * dt;
      one.hop += dt * (one.speed > 3 ? 3.4 : 2.2) * Math.min(1, one.speed);
      const leap = Math.abs(Math.sin(one.hop * Math.PI)) * Math.min(1, one.speed / 4);
      one.group.position.set(one.x, groundHeight(one.x, one.y) + 0.26 * leap, -one.y);
      one.group.rotation.set(-0.5 * leap * Math.cos(one.hop * Math.PI), one.heading + Math.PI / 2, 0, 'YXZ');
      const ears = one.speed > 3 ? -1.2 : -0.5 + 0.62 * one.alert;
      for (const side of [-1, 1]) one.head.userData[side].rotation.set(ears, 0, -side * (0.25 - 0.12 * one.alert));
      one.head.position.y = 0.27 + 0.05 * one.alert - (one.alert < 0.3 && nibbles ? 0.12 : 0);
    }
  }
}

export async function createFauna(shared) {
  const swallows = new Swallows(shared);
  const hoverer = new Hoverer(shared);
  const goat = new SunsetGoat(shared);
  const all = [swallows, hoverer, goat, new Parade(shared), new Hares(shared)];
  return {
    swallows,
    hoverer,
    goat,
    all,
    groups: {},
    isThreatening: false,
    update(dt, player, now) {
      for (const one of all) one.update(dt, player, now);
    },
  };
}
