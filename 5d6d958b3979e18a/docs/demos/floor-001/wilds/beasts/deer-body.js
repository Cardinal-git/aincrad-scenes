// 林鹿：外形與姿勢。腿怎麼走見 quadruped.js。面向 +z，單位公尺，肩高約 0.95。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp, smoothstep } from '../lib/math.js';
import { growCoat } from './coat.js';
import { Quadruped } from './quadruped.js';
import { attachRigid, createSkeleton, frontOf, mergeSkinned, sculpt } from './sculpt.js';

const LEGS = {
  Front: {
    hip: [0.095, 0.76, 0.27],
    knee: [0.1, 0.5, 0.225],
    hock: [0.1, 0.215, 0.255],
    toe: [0.1, 0.03, 0.275],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.095, 0.8, -0.37],
    knee: [0.11, 0.545, -0.27],
    hock: [0.105, 0.335, -0.46],
    toe: [0.105, 0.03, -0.41],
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
    hips: { parent: null, at: [0, 0.84, -0.35] },
    chest: { parent: 'hips', at: [0, 0.86, 0.08] },
    neck: { parent: 'chest', at: [0, 0.92, 0.35] },
    head: { parent: 'neck', at: [0, 1.28, 0.54] },
    jaw: { parent: 'head', at: [0, 1.215, 0.59] },
    earL: { parent: 'head', at: [0.05, 1.345, 0.505] },
    earR: { parent: 'head', at: [-0.05, 1.345, 0.505] },
    tail: { parent: 'hips', at: [0, 0.93, -0.56] },
  };
  for (const [leg, { hip, knee, hock, parent }] of Object.entries(LEGS)) {
    for (const [side, sign] of SIDES) {
      const mirror = ([x, y, z]) => [x * sign, y, z];
      joints[`${leg}Upper${side}`] = { parent, at: mirror(hip) };
      joints[`${leg}Lower${side}`] = { parent: `${leg}Upper${side}`, at: mirror(knee) };
      joints[`${leg}Foot${side}`] = { parent: `${leg}Lower${side}`, at: mirror(hock) };
    }
  }
  return joints;
})();

const BODY = [
  { from: [0, 0.8, 0.24], to: [0, 0.79, -0.04], radius: [0.178, 0.176], flat: 0.72, bone: 'chest', blend: 0.1 },
  { from: [0, 0.79, -0.04], to: [0, 0.82, -0.37], radius: [0.172, 0.162], flat: 0.76, bone: 'hips', blend: 0.1 },
  { from: [0, 0.89, 0.18], to: [0, 0.885, -0.36], radius: [0.085, 0.085], flat: 0.8, bone: 'chest', blend: 0.09 },
  { from: [0, 0.86, -0.42], to: [0, 0.82, -0.5], radius: [0.13, 0.1], flat: 0.9, bone: 'hips', blend: 0.08 },
  { from: [0, 0.89, 0.29], to: [0, 1.24, 0.51], radius: [0.122, 0.062], flat: 0.78, bone: 'neck', blend: 0.09 },
  { from: [0, 1.295, 0.525], to: [0, 1.262, 0.605], radius: [0.068, 0.053], flat: 0.92, bone: 'head', blend: 0.03 },
  { from: [0, 1.262, 0.61], to: [0, 1.205, 0.735], radius: [0.044, 0.029], flat: 0.9, bone: 'head', blend: 0.025 },
  { from: [0, 1.222, 0.59], to: [0, 1.182, 0.705], radius: [0.029, 0.018], bone: 'jaw', blend: 0.012 },
  { mirrored: true, from: [0.08, 0.79, 0.255], to: [0.1, 0.515, 0.228], radius: [0.085, 0.038], bone: 'FrontUpper', blend: 0.06 },
  { mirrored: true, from: [0.1, 0.5, 0.225], to: [0.1, 0.22, 0.255], radius: [0.03, 0.0185], bone: 'FrontLower', blend: 0.015 },
  { mirrored: true, from: [0.1, 0.215, 0.255], to: [0.1, 0.065, 0.271], radius: [0.0195, 0.0195], bone: 'FrontFoot', blend: 0.01 },
  {
    mirrored: true,
    from: [0.075, 0.81, -0.37],
    to: [0.108, 0.57, -0.28],
    radius: [0.128, 0.052],
    flat: 0.75,
    bone: 'HindUpper',
    blend: 0.07,
  },
  { mirrored: true, from: [0.11, 0.545, -0.27], to: [0.105, 0.34, -0.455], radius: [0.041, 0.0205], bone: 'HindLower', blend: 0.015 },
  { mirrored: true, from: [0.105, 0.335, -0.46], to: [0.105, 0.065, -0.415], radius: [0.0215, 0.0195], bone: 'HindFoot', blend: 0.01 },
];
const COAT = Object.fromEntries(
  Object.entries({ back: '#8a5a36', flank: '#a5713f', belly: '#dcc9a8', leg: '#75502f', spot: '#e6d6b8', nose: '#221915' }).map(
    ([name, value]) => [name, new THREE.Color(value)],
  ),
);

function buildDeer(simple, isStag) {
  const { boneIndex } = createSkeleton(JOINTS);
  const paint = (color, { x, y, z }, [, up]) => {
    color
      .copy(COAT.flank)
      .lerp(COAT.back, smoothstep(0.1, 0.8, up) * smoothstep(0.7, 0.85, y))
      .lerp(COAT.belly, smoothstep(-0.2, -0.75, up))
      .lerp(COAT.leg, smoothstep(0.55, 0.4, y))
      .lerp(COAT.belly, smoothstep(1.235, 1.19, y) * smoothstep(0.58, 0.64, z) * 0.8)
      .lerp(COAT.belly, smoothstep(-0.49, -0.55, z) * 0.95); // 尾巴下面白的一塊
    // 母鹿背上一點一點的白斑：每一格放一點，位置各自偏一些
    const row = Math.round(y * 15);
    const column = Math.round(z * 12 + 0.5 * (row % 2));
    const wander = 0.25 * (hash(column, row, 7) - 0.5);
    const toSpot = Math.hypot(z * 12 + 0.5 * (row % 2) - column + wander, y * 15 - row);
    if (!isStag && y > 0.76 && y < 0.97 && z < 0.26)
      color.lerp(COAT.spot, 0.8 * smoothstep(0.42, 0.2, toSpot) * step(hash(column, row, 9)));
    color.lerp(COAT.nose, smoothstep(0.748, 0.758, z));
    color.multiplyScalar(0.92 + 0.12 * hash(Math.floor(x * 30), Math.floor(y * 30), Math.floor(z * 30)));
  };
  const body = sculpt(BODY, { cell: simple ? 0.062 : 0.027, swell: simple ? 0.006 : 0, boneIndex, paint });
  const pieces = [body];
  if (isStag) {
    // 公鹿頸子下面一圈長毛
    pieces.push(
      growCoat(body, {
        spacing: simple ? 0.09 : 0.034,
        describe: ({ x, y, z }, up) =>
          z > 0.26 && z < 0.5 && y > 0.8 && y < 1.2 && up.y < 0.35
            ? { length: 0.1, width: simple ? 0.026 : 0.012, lift: 0.15, flow: [x * 0.4, -1, -0.2], tint: 0.8 }
            : null,
      }),
    );
  }
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  const branch = (from, to, r0, r1, sides) => {
    const axis = to.clone().sub(from);
    const piece = new THREE.CylinderGeometry(r1, r0, axis.length(), sides).translate(0, axis.length() / 2, 0);
    piece.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    attach(piece.translate(from.x, from.y, from.z), 'head', '#c2a980');
  };
  const face = BODY.filter(shape => shape.bone === 'head');
  for (const [side, sign] of SIDES) {
    const ear = new THREE.SphereGeometry(0.036, simple ? 5 : 9, simple ? 4 : 7)
      .scale(1.9, 0.75, 0.42)
      .rotateZ(sign * 0.42)
      .translate(sign * 0.098, 1.372, 0.5);
    attach(ear, `ear${side}`, COAT.flank);
    const x = sign * 0.047;
    const y = 1.287;
    const z = frontOf(face, x, y, 0.8);
    attach(new THREE.SphereGeometry(0.0145, 9, 7).scale(0.75, 0.95, 1).translate(x, y, z - 0.004), 'head', '#0f0b09');
    attach(new THREE.SphereGeometry(0.0038, 5, 4).translate(x + sign * 0.005, y + 0.006, z + 0.006), 'head', '#eee8dc');
    for (const [leg, hx, hz] of [
      ['Front', 0.1, 0.278],
      ['Hind', 0.105, -0.405],
    ]) {
      for (const toe of [-0.009, 0.009])
        attach(
          new THREE.ConeGeometry(0.0155, 0.062, 5).scale(0.85, 1, 1.5).translate(sign * hx + toe, 0.031, hz),
          `${leg}Foot${side}`,
          '#241c17',
        );
    }
    if (!isStag) continue;
    // 角：主幹往後往外彎，四根分叉
    const at = t =>
      new THREE.Vector3(sign * (0.03 + 0.24 * Math.sin(t * 1.9)), 1.35 + 0.52 * t, 0.5 - 0.17 * Math.sin(t * Math.PI) + 0.05 * t);
    const rings = simple ? 3 : 6;
    for (let i = 0; i < rings; i++)
      branch(at(i / rings), at((i + 1) / rings), lerp(0.017, 0.007, i / rings), lerp(0.017, 0.007, (i + 1) / rings), simple ? 4 : 6);
    for (const [t, long, ahead] of [
      [0.12, 0.17, 0.95],
      [0.42, 0.15, 0.7],
      [0.68, 0.13, 0.35],
      [0.88, 0.1, -0.1],
    ]) {
      const root = at(t);
      branch(root, root.clone().add(new THREE.Vector3(sign * 0.02, long * 0.75, long * ahead)), 0.0095, 0.003, 4);
    }
  }
  attach(new THREE.SphereGeometry(0.045, 7, 6).scale(0.7, 1.5, 0.6).rotateX(0.4).translate(0, 0.9, -0.585), 'tail', '#efe6d2');
  attach(new THREE.SphereGeometry(0.017, 7, 5).scale(1.2, 0.85, 0.8).translate(0, 1.212, 0.762), 'head', COAT.nose);
  return mergeSkinned(pieces);
}
const step = chance => (chance > 0.35 ? 1 : 0);
const geometries = {};
const deerGeometry = (simple, isStag) => (geometries[`${simple}${isStag}`] ??= buildDeer(simple, isStag));

const POSES = {
  stand: { neck: 0.05, head: 0.06 },
  look: { neck: -0.12, head: 0.12, ear: -0.3 },
  graze: { neck: 1.55, head: 0.35, dip: 0.09 },
  lick: { neck: 0.95, head: 0.15, dip: 0.02 },
  lie: { neck: 0.0, head: 0.08, drop: 0.55, fold: 1 },
};
const DESIGN = {
  joints: JOINTS,
  legs: LEGS,
  poses: POSES,
  moves: 'horse', supple: 1,
  tuck: { Front: { ahead: 0.06, up: -0.42, toe: -1.6 }, Hind: { ahead: 0.12, up: -0.36, toe: -1.2 } },
};

export class DeerBody extends Quadruped {
  constructor({ simple, material, size = 1, seed = 0, isStag = false }) {
    super({ geometry: deerGeometry(simple, isStag), material, design: DESIGN, size, seed, name: 'deer' });
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0.1), 1.6);
  }

  smallMotions(poseName) {
    return {
      breath: Math.sin(this.time * 1.7) * 0.005,
      chew: poseName === 'graze' || poseName === 'lick' || poseName === 'lie' ? Math.sin(this.time * 8) : 0,
    };
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const { nod } = gait;
    const look = poseName === 'look' ? 0 : Math.sin(time * 0.35 + seed * 9) * (poseName === 'graze' ? 0.12 : 0.4);
    bones.neck.rotation.set(pose.neck + nod - 0.2 * gait.gallop, look * 0.55, 0);
    bones.head.rotation.set(pose.head - nod * 0.6, look * 0.45, 0);
    bones.jaw.rotation.set(0.03 + 0.04 * motion.chew, 0.06 * motion.chew, 0);
    const swivel = offset => 0.35 * Math.sin(time * 0.9 + seed * offset) * Math.max(0, Math.sin(time * 0.37 + offset));
    bones.earL.rotation.set(pose.ear, swivel(11), 0);
    bones.earR.rotation.set(pose.ear, swivel(4), 0);
    bones.tail.rotation.set(
      1.3 * gait.gallop + 0.2 * gait.moving,
      0,
      Math.sin(time * 6 + seed) * 0.3 * Math.max(0, Math.sin(time * 0.5 + seed)),
    );
  }
}
