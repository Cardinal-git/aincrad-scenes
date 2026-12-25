// 巨蜂：白天在枯樹與菜田之間來回，太靠近蜂巢會追著螫。身體一次畫完，翅膀一次畫完。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance, easeFactor, hash, lerp, smoothstep, wrapAngle } from '../../lib/math.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';

const SIZE = 2.1;
const FLY_SPEED = 5.4;
const STING_SECONDS = 9;
const STING_DAMAGE = 4;
const GIVE_UP_BEYOND = 46;
const PROVOKED_WITHIN = { crowd: 12, still: 5 };
const PROVOKED_DEFAULT = 8.5;

const tree = SPOTS['bee-tree'];
const hive = { x: tree.x - 1.15, y: tree.y + 1.3, height: groundHeight(tree.x, tree.y) + 4.3 };

function paint(geometry, color) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const tint = new THREE.Color(color);
  const colors = new Float32Array(flat.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([tint.r, tint.g, tint.b], i);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

function merge(geometries) {
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const values = geometries.flatMap(geometry => [...geometry.attributes[name].array]);
    merged.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  }
  return merged;
}

function buildBody(low) {
  const ball = (radius, [x, y, z], scale, color) => paint(
    new THREE.SphereGeometry(radius, low ? 6 : 9, low ? 5 : 7).scale(...scale).translate(x, y, z),
    color,
  );
  const abdomenRadii = [0.046, 0.060, 0.066, 0.062, 0.050, 0.032];
  const parts = [
    ball(0.062, [0, 0, 0.035], [1, 1, 1.15], '#5a3f1c'),
    ball(0.044, [0, -0.012, 0.115], [1.15, 1, 0.8], '#c98d1c'),
    ball(0.030, [0, -0.012, -0.045], [1, 1, 1], '#1d130a'),
    ...abdomenRadii.map((radius, k) => (
      ball(radius, [0, -0.018 - 0.0135 * k, -0.080 - 0.036 * k], [1, 0.95, 0.62], k % 2 ? '#1f150b' : '#dba02a')
    )),
    paint(new THREE.ConeGeometry(0.014, 0.09, 5).rotateX(-2).translate(0, -0.108, -0.30), '#120c06'),
  ];
  for (const side of [-1, 1]) {
    parts.push(ball(0.022, [side * 0.036, 0.002, 0.135], [0.7, 1.25, 1], '#4a1208'));
    for (const z of [0.05, 0, -0.05]) {
      const leg = new THREE.CylinderGeometry(0.006, 0.004, 0.15, 3).rotateZ(side * 0.7).translate(side * 0.06, -0.10, z);
      parts.push(paint(leg, '#2a1c0e'));
    }
  }
  return merge(parts);
}

function buildWings() {
  const wings = [];
  for (const side of [-1, 1]) {
    for (const pair of [0, 1]) {
      const wing = new THREE.CircleGeometry(1, 9)
        .scale(0.13 - 0.035 * pair, 0.040 - 0.008 * pair, 1)
        .rotateX(-Math.PI / 2)
        .rotateY(side * (0.40 - 0.62 * pair))
        .translate(side * (0.135 - 0.03 * pair), 0, -0.01 - 0.055 * pair);
      const position = wing.attributes.position;
      for (let i = 0; i < position.count; i++) position.setY(i, 0.045 + Math.abs(position.getX(i)) * 0.34); // 往上翹才拍得動
      wings.push(paint(wing, '#f2f7f8'));
    }
  }
  return merge(wings);
}

export class WaspSwarm {
  constructor({ scene, quality, sound, hurtPlayer }) {
    Object.assign(this, { sound, hurtPlayer });
    const low = quality.name === 'phone';
    const count = low ? 4 : 6;
    this.bodies = new THREE.InstancedMesh(buildBody(low), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), count);
    this.wings = new THREE.InstancedMesh(buildWings(), new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
    }), count);
    this.bodies.name = 'wasps';
    this.wings.name = 'wasp-wings';
    this.bodies.castShadow = quality.name === 'desktop';
    for (const mesh of [this.bodies, this.wings]) {
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    this.wasps = Array.from({ length: count }, (_, index) => ({ index, x: hive.x, y: hive.y, height: 0, heading: 0, restSeconds: 0 }));
    this.anger = 0;
  }

  get isAngry() {
    return this.anger > 0;
  }

  update(dt, group, player, clock) {
    const toTree = distance(tree, player);
    const toField = distance(SPOTS.field, player);
    this.#feel(dt, group, player, toTree);
    const isShown = toTree < 190 || (group.doing === 'forage' && toField < 140);
    this.bodies.visible = this.wings.visible = isShown;
    if (!isShown) return;
    for (const wasp of this.wasps) {
      const goal = this.#goalOf(wasp, group, player, clock, toField < toTree);
      if (goal) this.#fly(wasp, goal, player, dt);
      else Object.assign(wasp, { x: hive.x, y: hive.y, height: hive.height - 60 }); // 在巢裡，看不到
      this.#pose(wasp, clock);
    }
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }

  #feel(dt, group, player, toTree) {
    if (this.anger > 0) {
      this.anger -= dt;
      if (toTree > GIVE_UP_BEYOND) this.anger = 0;
      return;
    }
    const provokedWithin = (PROVOKED_WITHIN[group.doing] ?? PROVOKED_DEFAULT) * (player.speed > 5.5 ? 1.35 : 1);
    if (toTree < provokedWithin && !player.isSafe) {
      this.anger = STING_SECONDS;
      this.sound.at('angry', hive);
    }
  }

  // 沒有目標就是待在巢裡
  #goalOf({ index }, group, player, clock, playerNearField) {
    if (this.anger > 0) {
      return {
        x: player.x + Math.cos(clock * 2.1 + index * 1.7) * 1.1,
        y: player.y + Math.sin(clock * 2.6 + index * 1.7) * 1.1,
        height: groundHeight(player.x, player.y) + 1.4 + 0.3 * Math.sin(clock * 3 + index),
      };
    }
    const foraging = group.doing === 'forage';
    if (foraging && playerNearField) return this.#overField(index, clock);
    if (foraging || (group.doing === 'home' && index >= 3)) return this.#commuting(index, clock, foraging ? 74 : 30);
    return null;
  }

  #overField(index, clock) {
    const { field } = SPOTS;
    const turn = Math.floor(clock / 5);
    const along = (hash(index, turn) - 0.5) * 44;
    const across = (hash(index, turn, 2) - 0.5) * 28;
    const x = field.x + field.tx * along + field.ty * across;
    const y = field.y + field.ty * along - field.tx * across;
    return { x, y, height: groundHeight(x, y) + 0.8 + 0.25 * Math.sin(clock * 2 + index) };
  }

  #commuting(index, clock, reach) {
    const phase = ((clock * 0.055 + index / this.wasps.length) % 1) * 2;
    const away = reach * smoothstep(0, 1, phase < 1 ? phase : 2 - phase);
    // 先飛到路的上空，再沿著路往菜田去：走過來的人會迎面遇到
    const overRoad = pointOnRoad(STOP_AT.bees - away, 2.4 * Math.sin(index * 2.2));
    const joined = smoothstep(0, 16, away);
    const x = lerp(hive.x, overRoad.x, joined) + Math.cos(clock + index) * 0.5;
    const y = lerp(hive.y, overRoad.y, joined) + Math.sin(clock * 1.2 + index) * 0.5;
    const cruising = groundHeight(x, y) + 2.5;
    return { x, y, height: lerp(hive.height, cruising, smoothstep(4, 20, away)) + 0.2 * Math.sin(clock * 2.3 + index * 2) };
  }

  #fly(wasp, goal, player, dt) {
    const justLeftHive = wasp.height < hive.height - 30;
    if (justLeftHive || distance(wasp, goal) > 60) Object.assign(wasp, goal);
    const dx = goal.x - wasp.x;
    const dy = goal.y - wasp.y;
    const away = Math.hypot(dx, dy);
    const ease = easeFactor(dt, this.anger > 0 ? 2.4 : 3.2);
    const limit = Math.min(1, (FLY_SPEED * dt) / Math.max(0.001, away * ease));
    wasp.x += dx * ease * limit;
    wasp.y += dy * ease * limit;
    wasp.height += (goal.height - wasp.height) * ease;
    if (away > 0.15) wasp.heading += wrapAngle(Math.atan2(dy, dx) - wasp.heading) * Math.min(1, dt * 7);
    wasp.restSeconds -= dt;
    if (this.anger > 0 && distance(wasp, player) < 0.9 && wasp.restSeconds < 0) {
      wasp.restSeconds = 1.6;
      this.hurtPlayer(STING_DAMAGE, wasp, '巨蜂');
    }
  }

  #pose(wasp, clock) {
    const position = new THREE.Vector3(wasp.x, wasp.height, -wasp.y);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), wasp.heading + Math.PI / 2);
    const flap = 0.3 + 2.1 * Math.sin(clock * 95 + wasp.index * 2);
    const matrix = new THREE.Matrix4();
    this.bodies.setMatrixAt(wasp.index, matrix.compose(position, turn, new THREE.Vector3(SIZE, SIZE, SIZE)));
    this.wings.setMatrixAt(wasp.index, matrix.compose(position, turn, new THREE.Vector3(SIZE, SIZE * flap, SIZE)));
  }
}
