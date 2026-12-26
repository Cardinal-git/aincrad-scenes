// 貓：走路、坐著、把手腳收起來趴成一團。腿怎麼走見 quadruped.js。面向 +z，單位公尺，肩高約 0.25。
// 坐和趴，四條腿的骨架擺不出來，另外各做一個；停下來的時候換過去。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { easeFactor, hash, smoothstep } from '../lib/math.js';
import { createFurMaterial } from './fur.js';
import { Quadruped } from './quadruped.js';
import { attachRigid, createSkeleton, mergeSkinned, sculpt } from './sculpt.js';

const LEGS = {
  Front: {
    hip: [0.035, 0.2, 0.1],
    knee: [0.036, 0.13, 0.085],
    hock: [0.036, 0.05, 0.1],
    toe: [0.036, 0.012, 0.112],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.036, 0.21, -0.12],
    knee: [0.042, 0.14, -0.085],
    hock: [0.04, 0.075, -0.15],
    toe: [0.04, 0.012, -0.13],
    parent: 'hips',
    bend: 1,
  },
};
const SIDES = [
  ['L', 1],
  ['R', -1],
];
const JOINTS = (() => {
  const joints = {
    hips: { parent: null, at: [0, 0.225, -0.11] },
    chest: { parent: 'hips', at: [0, 0.23, 0.03] },
    neck: { parent: 'chest', at: [0, 0.24, 0.12] },
    head: { parent: 'neck', at: [0, 0.285, 0.16] },
    tail: { parent: 'hips', at: [0, 0.235, -0.165] },
    tip: { parent: 'tail', at: [0, 0.225, -0.29] },
  };
  for (const [leg, { hip, knee, hock, parent }] of Object.entries(LEGS))
    for (const [side, sign] of SIDES) {
      const mirror = ([x, y, z]) => [x * sign, y, z];
      joints[`${leg}Upper${side}`] = { parent, at: mirror(hip) };
      joints[`${leg}Lower${side}`] = { parent: `${leg}Upper${side}`, at: mirror(knee) };
      joints[`${leg}Foot${side}`] = { parent: `${leg}Lower${side}`, at: mirror(hock) };
    }
  return joints;
})();
const HEAD = [
  { from: [0, 0.298, 0.165], to: [0, 0.294, 0.185], radius: [0.05, 0.047], bone: 'head', blend: 0.02 },
  { from: [0, 0.279, 0.205], to: [0, 0.276, 0.219], radius: [0.025, 0.02], bone: 'head', blend: 0.015 },
];
const BODY = [
  { from: [0, 0.215, 0.09], to: [0, 0.205, -0.02], radius: [0.056, 0.06], flat: 0.85, bone: 'chest', blend: 0.03 },
  { from: [0, 0.203, -0.02], to: [0, 0.212, -0.12], radius: [0.06, 0.056], flat: 0.88, bone: 'hips', blend: 0.03 },
  { from: [0, 0.235, 0.1], to: [0, 0.28, 0.155], radius: [0.042, 0.036], bone: 'neck', blend: 0.03 },
  ...HEAD,
  { mirrored: true, from: [0.03, 0.19, 0.095], to: [0.036, 0.13, 0.086], radius: [0.029, 0.018], bone: 'FrontUpper', blend: 0.02 },
  { mirrored: true, from: [0.036, 0.13, 0.085], to: [0.036, 0.05, 0.1], radius: [0.016, 0.012], bone: 'FrontLower', blend: 0.01 },
  { mirrored: true, from: [0.036, 0.045, 0.1], to: [0.036, 0.017, 0.117], radius: [0.013, 0.016], bone: 'FrontFoot', blend: 0.008 },
  { mirrored: true, from: [0.03, 0.2, -0.115], to: [0.042, 0.145, -0.09], radius: [0.042, 0.026], bone: 'HindUpper', blend: 0.03 },
  { mirrored: true, from: [0.042, 0.138, -0.088], to: [0.04, 0.078, -0.147], radius: [0.02, 0.012], bone: 'HindLower', blend: 0.012 },
  { mirrored: true, from: [0.04, 0.07, -0.148], to: [0.04, 0.017, -0.125], radius: [0.013, 0.016], bone: 'HindFoot', blend: 0.008 },
  { from: [0, 0.232, -0.16], to: [0, 0.222, -0.29], radius: [0.017, 0.014], bone: 'tail', blend: 0.015 },
  { from: [0, 0.222, -0.29], to: [0, 0.255, -0.39], radius: [0.014, 0.012], bone: 'tip', blend: 0.015 },
];

// 坐著：背挺直，前腳並攏，尾巴繞過來蓋住腳
const SITTING_JOINTS = {
  body: { parent: null, at: [0, 0.08, 0] },
  head: { parent: 'body', at: [0, 0.31, 0.055] },
};
const RISE = [0, 0.05, -0.105]; // 頭從走路的位置搬到坐著的位置
const moved = (shape, [x, y, z]) => ({
  ...shape,
  from: [shape.from[0] + x, shape.from[1] + y, shape.from[2] + z],
  to: [shape.to[0] + x, shape.to[1] + y, shape.to[2] + z],
});
const SITTING = [
  { from: [0, 0.075, -0.055], to: [0, 0.17, -0.01], radius: [0.082, 0.064], flat: 0.95, bone: 'body', blend: 0.04 },
  { from: [0, 0.17, -0.005], to: [0, 0.255, 0.03], radius: [0.062, 0.046], bone: 'body', blend: 0.04 },
  { from: [0, 0.255, 0.032], to: [0, 0.315, 0.055], radius: [0.042, 0.036], bone: 'body', blend: 0.03 },
  ...HEAD.map(shape => moved(shape, RISE)),
  { mirrored: true, from: [0.026, 0.19, 0.045], to: [0.024, 0.03, 0.06], radius: [0.026, 0.014], bone: 'body', blend: 0.015 },
  { mirrored: true, from: [0.024, 0.017, 0.062], to: [0.024, 0.015, 0.082], radius: [0.016, 0.015], bone: 'body', blend: 0.008 },
  { mirrored: true, from: [0.058, 0.065, -0.05], to: [0.066, 0.035, 0.012], radius: [0.05, 0.036], bone: 'body', blend: 0.025 },
  { mirrored: true, from: [0.066, 0.015, 0.0], to: [0.062, 0.014, 0.05], radius: [0.017, 0.016], bone: 'body', blend: 0.01 },
  { from: [0.05, 0.022, -0.125], to: [0.115, 0.02, -0.06], radius: [0.02, 0.018], bone: 'body', blend: 0.015 },
  { from: [0.115, 0.02, -0.06], to: [0.108, 0.018, 0.04], radius: [0.018, 0.016], bone: 'body', blend: 0.015 },
  { from: [0.108, 0.018, 0.04], to: [0.03, 0.017, 0.102], radius: [0.016, 0.012], bone: 'body', blend: 0.015 },
];

// 趴著：手腳都收在身體底下，像一條麵包
const LOAF_JOINTS = {
  body: { parent: null, at: [0, 0.08, 0] },
  head: { parent: 'body', at: [0, 0.185, 0.115] },
};
const LOAF_RISE = [0, -0.085, -0.035];
const LOAF = [
  { from: [0, 0.083, 0.07], to: [0, 0.088, -0.1], radius: [0.078, 0.088], flat: 0.98, bone: 'body', blend: 0.04 },
  { from: [0, 0.11, 0.075], to: [0, 0.185, 0.115], radius: [0.056, 0.038], bone: 'body', blend: 0.035 },
  ...HEAD.map(shape => moved(shape, LOAF_RISE)),
  { mirrored: true, from: [0.04, 0.04, 0.1], to: [0.022, 0.024, 0.14], radius: [0.03, 0.02], bone: 'body', blend: 0.025 },
  { mirrored: true, from: [0.062, 0.062, -0.085], to: [0.07, 0.036, -0.02], radius: [0.054, 0.034], bone: 'body', blend: 0.03 },
  { from: [0.04, 0.03, -0.18], to: [0.115, 0.022, -0.1], radius: [0.022, 0.019], bone: 'body', blend: 0.02 },
  { from: [0.115, 0.022, -0.1], to: [0.112, 0.02, 0.04], radius: [0.019, 0.014], bone: 'body', blend: 0.02 },
];
const RESTING = {
  sit: { joints: SITTING_JOINTS, shapes: SITTING, rise: RISE, chestZ: 0.04, throat: 0.33 },
  loaf: { joints: LOAF_JOINTS, shapes: LOAF, rise: LOAF_RISE, chestZ: 0.12, throat: 0.18 },
};

// 花色：橘色虎斑；灰的、胸口和腳是白的
const COATS = [
  { back: '#c98544', dark: '#96572a', pale: '#ecd9ba', eyes: '#b9a83e', nose: '#c08074' },
  { back: '#6f7178', dark: '#50525a', pale: '#eeeae2', eyes: '#9ab05a', nose: '#8a6a68' },
].map(coat => Object.fromEntries(Object.entries(coat).map(([name, value]) => [name, new THREE.Color(value)])));

const WALKING = { joints: JOINTS, shapes: BODY, rise: [0, 0, 0], chestZ: 0.1, throat: 0.3 };
function build(kind, simple, pose) {
  const { joints, shapes, rise, chestZ, throat } = RESTING[pose] ?? WALKING;
  const { boneIndex } = createSkeleton(joints);
  const coat = COATS[kind];
  const paint = (color, { x, y, z }, [, up]) => {
    const along = pose === 'sit' ? y * 1.3 : z;
    const stripe = smoothstep(0.35, 0.8, Math.sin(along * 95 + Math.abs(x) * 22)) * smoothstep(-0.35, 0.2, up);
    color.copy(coat.back).lerp(coat.dark, kind === 0 ? 0.75 * stripe : 0.25 * stripe);
    const isPale = Math.max(
      smoothstep(-0.25, -0.75, up),
      smoothstep(0.045, 0.02, y),
      smoothstep(chestZ, chestZ + 0.03, z) * smoothstep(throat, throat - 0.1, y),
    );
    color.lerp(coat.pale, isPale * (kind === 1 ? 1 : 0.7));
    color.multiplyScalar(0.92 + 0.14 * hash(Math.floor(x * 90), Math.floor(y * 90), Math.floor(z * 90)));
  };
  const pieces = [sculpt(shapes, { cell: simple ? 0.018 : 0.0095, swell: simple ? 0.002 : 0, boneIndex, paint })];
  const [dx, dy, dz] = rise;
  const attach = (geometry, color) => {
    const part = attachRigid(geometry.translate(dx, dy, dz), boneIndex.head, color);
    part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  for (const [, sign] of SIDES) {
    attach(
      new THREE.ConeGeometry(0.02, 0.043, simple ? 4 : 8)
        .scale(1, 1, 0.45)
        .rotateZ(-sign * 0.28)
        .translate(sign * 0.03, 0.352, 0.163),
      coat.back,
    );
    attach(
      new THREE.ConeGeometry(0.012, 0.03, simple ? 4 : 8)
        .scale(1, 1, 0.3)
        .rotateZ(-sign * 0.28)
        .translate(sign * 0.0295, 0.349, 0.171),
      '#c79a8c',
    );
    attach(new THREE.SphereGeometry(0.0105, 9, 7).scale(1, 1, 0.55).translate(sign * 0.021, 0.306, 0.226), coat.eyes);
    attach(new THREE.SphereGeometry(0.006, 6, 5).scale(0.5, 1.25, 0.5).translate(sign * 0.0215, 0.306, 0.2315), '#14110e');
  }
  attach(new THREE.SphereGeometry(0.006, 6, 5).scale(1.2, 0.8, 0.8).translate(0, 0.287, 0.2385), coat.nose);
  return mergeSkinned(pieces);
}
const geometries = {};
const catGeometry = (...key) => (geometries[key.join()] ??= build(...key));

const DESIGN = {
  joints: JOINTS,
  legs: LEGS,
  poses: { stand: { neck: 0 } },
  moves: 'wolf',
  supple: 1,
};

export const createCatMaterial = () => createFurMaterial().material;

class WalkingCat extends Quadruped {
  smallMotions() {
    return { breath: 0.0016 * Math.sin(this.time * 2.1) };
  }
  placeHead(gait, motion) {
    const { bones, pose, time, seed } = this;
    bones.neck.rotation.set(pose.neck + gait.nod * 0.5, (this.lookAt ?? 0) * 0.45, 0);
    bones.head.rotation.set(pose.head - gait.nod * 0.4 + motion.breath, (this.lookAt ?? 0) * 0.5, 0);
    bones.tail.rotation.set(0.5, 0.14 * Math.sin(time * 1.3 + seed * 5), 0);
    bones.tip.rotation.set(0.5, 0.3 * Math.sin(time * 1.3 + seed * 5 - 0.8), 0);
  }
}

export class CatBody {
  constructor({ simple, material, size = 1, kind = 0, seed = 0 }) {
    this.mesh = new THREE.Group();
    this.mesh.name = 'cat';
    this.walker = new WalkingCat({
      geometry: catGeometry(kind, simple, 'walk'),
      material,
      design: DESIGN,
      size,
      seed,
      name: 'cat-walking',
    });
    this.mesh.add(this.walker.mesh);
    this.resting = {};
    for (const [pose, { joints }] of Object.entries(RESTING)) {
      const skeleton = createSkeleton(joints);
      const mesh = new THREE.SkinnedMesh(catGeometry(kind, simple, pose), material);
      mesh.name = `cat-${pose}`;
      mesh.add(skeleton.root);
      skeleton.root.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(skeleton.list));
      mesh.scale.setScalar(size);
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.4);
      this.resting[pose] = { mesh, head: skeleton.bones.head, body: skeleton.bones.body };
      this.mesh.add(mesh);
    }
    this.time = seed * 20;
    this.turn = 0;
  }

  // lookAt：頭往旁邊轉幾弧度，看著走近的人
  update(dt, speed, pose, { lookAt = 0, groundUnder = null } = {}) {
    this.time += dt;
    this.turn += (lookAt - this.turn) * easeFactor(dt, 3.5);
    const rests = speed < 0.12 ? this.resting[pose] : null;
    this.walker.mesh.visible = !rests;
    this.walker.mesh.castShadow = this.mesh.castShadow;
    for (const one of Object.values(this.resting)) {
      one.mesh.visible = one === rests;
      one.mesh.castShadow = this.mesh.castShadow;
    }
    if (!rests) {
      this.walker.lookAt = this.turn;
      this.walker.update(dt, speed, 'stand', groundUnder);
      return;
    }
    const idle = 0.35 * Math.sin(this.time * 0.37) * (1 - Math.min(1, Math.abs(this.turn) * 3));
    const breath = 1 + 0.012 * Math.sin(this.time * 2.1);
    rests.head.rotation.set(0.05 * Math.sin(this.time * 0.6), this.turn + idle, 0);
    rests.body.scale.set(breath, 1, breath);
  }
}
