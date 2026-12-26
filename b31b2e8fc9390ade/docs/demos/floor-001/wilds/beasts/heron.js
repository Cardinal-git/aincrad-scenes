// 霧鷺：站在淺水裡，很久不動，忽然往水裡一啄。人靠近就飛走，在遠一點的地方落下。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, distance, easeFactor, hash, lerp, smoothstep, wrapAngle } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { attachRigid, createSkeleton, mergeSkinned, sculpt } from './sculpt.js';

const SIDES = [
  ['L', 1],
  ['R', -1],
];
const JOINTS = (() => {
  const joints = {
    body: { parent: null, at: [0, 0.62, 0] },
    neck: { parent: 'body', at: [0, 0.69, 0.16] },
    throat: { parent: 'neck', at: [0, 0.88, 0.2] },
    head: { parent: 'throat', at: [0, 1.08, 0.19] },
  };
  for (const [side, sign] of SIDES) {
    joints[`thigh${side}`] = { parent: 'body', at: [sign * 0.05, 0.54, -0.02] };
    joints[`shin${side}`] = { parent: `thigh${side}`, at: [sign * 0.052, 0.3, -0.05] };
    joints[`wing${side}`] = { parent: 'body', at: [sign * 0.07, 0.71, 0.06] };
    joints[`tip${side}`] = { parent: `wing${side}`, at: [sign * 0.45, 0.71, 0.02] };
  }
  return joints;
})();

const BODY = [
  { from: [0, 0.655, 0.12], to: [0, 0.6, -0.14], radius: [0.085, 0.075], flat: 0.85, bone: 'body', blend: 0.05 },
  { from: [0, 0.6, -0.15], to: [0, 0.56, -0.32], radius: [0.05, 0.016], flat: 1.2, bone: 'body', blend: 0.04 },
  { from: [0, 0.68, 0.15], to: [0, 0.88, 0.2], radius: [0.042, 0.026], bone: 'neck', blend: 0.04 },
  { from: [0, 0.88, 0.2], to: [0, 1.08, 0.19], radius: [0.025, 0.022], bone: 'throat', blend: 0.03 },
  { from: [0, 1.095, 0.185], to: [0, 1.09, 0.25], radius: [0.034, 0.024], flat: 0.8, bone: 'head', blend: 0.02 },
];

function buildHeron(simple) {
  const { boneIndex } = createSkeleton(JOINTS);
  const grey = new THREE.Color('#8f9aa3');
  const white = new THREE.Color('#dfe0dc');
  const dark = new THREE.Color('#3b434c');
  const paint = (color, { x, y, z }, [, up]) => {
    color.copy(grey).lerp(white, smoothstep(0.1, -0.5, up));
    if (y > 0.72) color.copy(white).lerp(dark, smoothstep(0.006, 0.0, Math.abs(x)) * (z > 0.19 ? 0.7 : 0));
    if (y > 1.105 && z < 0.24) color.copy(dark);
  };
  const pieces = [sculpt(BODY, { cell: simple ? 0.036 : 0.02, boneIndex, paint })];
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  attach(new THREE.ConeGeometry(0.013, 0.17, 6).rotateX(Math.PI / 2).translate(0, 1.082, 0.35), 'head', '#c9a24a');
  attach(new THREE.CylinderGeometry(0.002, 0.007, 0.17, 4).rotateX(-1.9).translate(0, 1.1, 0.1), 'head', dark); // 頭後那根長羽
  for (const [side, sign] of SIDES) {
    attach(new THREE.SphereGeometry(0.0065, 7, 5).translate(sign * 0.027, 1.1, 0.225), 'head', '#e8c84a');
    attach(new THREE.CylinderGeometry(0.014, 0.009, 0.26, 5).translate(sign * 0.051, 0.42, -0.035), `thigh${side}`, '#6f6a4c');
    attach(new THREE.CylinderGeometry(0.008, 0.007, 0.3, 5).translate(sign * 0.052, 0.15, -0.05), `shin${side}`, '#7d774f');
    for (const lean of [-0.5, 0, 0.5])
      attach(
        new THREE.CylinderGeometry(0.004, 0.006, 0.1, 4)
          .rotateX(1.5)
          .rotateY(lean)
          .translate(sign * 0.052 + Math.sin(lean) * 0.05, 0.008, -0.01),
        `shin${side}`,
        '#7d774f',
      );
    // 翅膀：收著時貼在背上（動畫把它折起來）
    const feathers = (from, to, chord, bone, color, back) => {
      const shape = new THREE.PlaneGeometry(to - from, chord, 3, 2).rotateX(-Math.PI / 2);
      const { position } = shape.attributes;
      for (let i = 0; i < position.count; i++) {
        const t = position.getX(i) / (to - from) + 0.5;
        const trail = position.getZ(i) < 0 ? 1 : 0;
        position.setY(i, 0.03 * Math.sin(t * Math.PI));
        position.setZ(i, position.getZ(i) - trail * back * t);
      }
      shape.computeVertexNormals();
      for (const flip of [0, 1]) {
        const face = shape.clone();
        if (flip) {
          const { index } = face;
          for (let i = 0; i < index.count; i += 3) {
            const keep = index.getX(i + 1);
            index.setX(i + 1, index.getX(i + 2));
            index.setX(i + 2, keep);
          }
          face.computeVertexNormals();
        }
        face.translate((from + to) / 2, 0.71, -0.06);
        if (sign < 0) {
          face.scale(-1, 1, 1);
          const { index } = face;
          for (let i = 0; i < index.count; i += 3) {
            const keep = index.getX(i + 1);
            index.setX(i + 1, index.getX(i + 2));
            index.setX(i + 2, keep);
          }
          face.computeVertexNormals();
        }
        attach(face, bone, color);
      }
    };
    feathers(0.05, 0.46, 0.3, `wing${side}`, grey, 0.02);
    feathers(0.44, 0.88, 0.25, `tip${side}`, dark, 0.06);
  }
  return mergeSkinned(pieces);
}
const geometries = {};

class Heron {
  constructor(scene, material, simple, index) {
    const skeleton = createSkeleton(JOINTS);
    this.bones = skeleton.bones;
    this.mesh = new THREE.SkinnedMesh((geometries[simple] ??= buildHeron(simple)), material);
    this.mesh.name = 'heron';
    this.mesh.add(skeleton.root);
    skeleton.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(skeleton.list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.3);
    this.mesh.scale.setScalar(1.15 + 0.2 * hash(index, 731));
    scene.add(this.mesh);
    Object.assign(this, { index, time: hash(index, 732) * 20, open: 0, x: 0, y: 0, up: 0, heading: 0, spot: 0, flight: null });
  }

  pose(dt) {
    this.time += dt;
    const { bones, time, open } = this;
    const flap = Math.sin(time * 6.2) * open;
    for (const [side, sign] of SIDES) {
      // 收著：翅膀往後折、貼住身體
      bones[`wing${side}`].rotation.set(0, sign * lerp(1.42, 0, open), sign * lerp(-0.25, 0.55 * flap + 0.1, open));
      bones[`tip${side}`].rotation.set(0, sign * lerp(0.35, 0, open), sign * lerp(0, 0.5 * Math.sin(time * 6.2 - 0.8) * open, open));
      bones[`thigh${side}`].rotation.x = 1.35 * open;
      bones[`shin${side}`].rotation.x = 0.15 * open;
    }
    const cycle = (time * 0.11 + this.index * 0.37) % 1;
    const strike = open > 0.1 ? 0 : smoothstep(0.86, 0.875, cycle) - smoothstep(0.9, 0.95, cycle);
    const slow = Math.sin(time * 0.35 + this.index);
    bones.body.rotation.x = 0.55 * strike + 0.3 * open;
    bones.neck.rotation.x = 1.0 * strike + lerp(0.1 * slow, -0.5, open);
    bones.throat.rotation.x = 0.5 * strike + lerp(-0.12, 1.1, open);
    bones.head.rotation.set(0.35 * strike + lerp(0.1, -0.55, open), 0.5 * slow * (1 - open) * (1 - strike), 0);
  }
}

export class Herons {
  // spots：牠們會站的幾個地方
  constructor({ scene, quality, sound }, spots) {
    Object.assign(this, { quality, sound, spots });
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const count = Math.min(spots.length - 1, { desktop: 4, laptop: 3, phone: 2 }[quality.name]);
    this.birds = Array.from({ length: count }, (_, i) => {
      const bird = new Heron(scene, material, quality.name !== 'desktop', i);
      this.#stand(bird, i);
      return bird;
    });
  }

  #stand(bird, spot) {
    const { x, y } = this.spots[spot];
    Object.assign(bird, { spot, x, y, up: groundHeight(x, y), heading: hash(spot, bird.index, 733) * TAU, flight: null });
  }

  update(dt, player) {
    const within = Math.min(230, this.quality.beasts.simulateWithin);
    for (const bird of this.birds) {
      const near = distance(bird, player);
      bird.mesh.visible = near < within;
      if (!bird.mesh.visible && !bird.flight) continue;
      if (!bird.flight && near < (player.speed > 5 ? 26 : 14)) this.#takeOff(bird, player);
      if (bird.flight) this.#fly(bird, dt);
      bird.open += ((bird.flight ? 1 : 0) - bird.open) * easeFactor(dt, 5);
      bird.mesh.position.set(bird.x, bird.up, -bird.y);
      bird.mesh.rotation.y = bird.heading + Math.PI / 2;
      bird.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
      bird.pose(dt);
    }
  }

  // 飛到離玩家最遠、沒有別隻的地方
  #takeOff(bird, player) {
    const taken = new Set(this.birds.map(other => other.spot));
    const options = this.spots.map((spot, i) => ({ i, away: distance(spot, player) })).filter(({ i }) => !taken.has(i));
    const target = options.sort((a, b) => b.away - a.away)[0];
    if (!target) return;
    const to = this.spots[target.i];
    bird.spot = target.i;
    bird.flight = {
      from: { x: bird.x, y: bird.y, up: bird.up },
      to: { ...to, up: groundHeight(to.x, to.y) },
      done: 0,
      length: distance(bird, to),
    };
    this.sound.at('heron', bird);
  }

  #fly(bird, dt) {
    const { flight } = bird;
    flight.done = Math.min(1, flight.done + (dt * 6.5) / Math.max(12, flight.length));
    const t = flight.done;
    const curve = Math.sin(t * Math.PI) * 14;
    const dx = flight.to.x - flight.from.x;
    const dy = flight.to.y - flight.from.y;
    const length = Math.hypot(dx, dy) || 1;
    const before = { x: bird.x, y: bird.y };
    bird.x = lerp(flight.from.x, flight.to.x, t) - (dy / length) * curve;
    bird.y = lerp(flight.from.y, flight.to.y, t) + (dx / length) * curve;
    bird.up = lerp(flight.from.up, flight.to.up, t) + 7.5 * Math.sin(clamp(t, 0, 1) * Math.PI) ** 0.7;
    const wanted = Math.atan2(bird.y - before.y, bird.x - before.x);
    bird.heading = wrapAngle(bird.heading + wrapAngle(wanted - bird.heading) * easeFactor(dt, 6));
    if (t >= 1) bird.flight = null;
  }
}
