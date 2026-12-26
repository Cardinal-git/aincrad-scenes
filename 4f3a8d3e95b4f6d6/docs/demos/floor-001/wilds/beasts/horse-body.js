// 拉車的馬，和驢子：外形與姿勢。腿怎麼走見 quadruped.js。面向 +z，單位公尺，馬的肩高約 1.42。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp, smoothstep } from '../lib/math.js';
import { growCoat } from './coat.js';
import { Quadruped } from './quadruped.js';
import { attachRigid, createSkeleton, frontOf, mergeSkinned, sculpt } from './sculpt.js';

const LEGS = {
  Front: {
    hip: [0.17, 1.06, 0.5],
    knee: [0.175, 0.7, 0.44],
    hock: [0.175, 0.3, 0.49],
    toe: [0.175, 0.04, 0.53],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.16, 1.12, -0.56],
    knee: [0.19, 0.76, -0.42],
    hock: [0.18, 0.46, -0.72],
    toe: [0.18, 0.04, -0.66],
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
    hips: { parent: null, at: [0, 1.18, -0.52] },
    chest: { parent: 'hips', at: [0, 1.2, 0.14] },
    neck: { parent: 'chest', at: [0, 1.28, 0.6] },
    head: { parent: 'neck', at: [0, 1.74, 0.94] },
    jaw: { parent: 'head', at: [0, 1.62, 1.0] },
    earL: { parent: 'head', at: [0.06, 1.85, 0.9] },
    earR: { parent: 'head', at: [-0.06, 1.85, 0.9] },
    tail: { parent: 'hips', at: [0, 1.3, -0.86] },
    brush: { parent: 'tail', at: [0, 1.06, -0.98] },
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
  { from: [0, 1.12, 0.42], to: [0, 1.08, 0.0], radius: [0.31, 0.325], flat: 0.82, bone: 'chest', blend: 0.14 },
  { from: [0, 1.08, 0.0], to: [0, 1.13, -0.56], radius: [0.325, 0.265], flat: 0.84, bone: 'hips', blend: 0.14 },
  { from: [0, 1.3, 0.42], to: [0, 1.25, -0.1], radius: [0.13, 0.13], flat: 0.8, bone: 'chest', blend: 0.14 },
  { from: [0, 1.2, -0.55], to: [0, 1.14, -0.72], radius: [0.245, 0.17], flat: 0.95, bone: 'hips', blend: 0.12 },
  { from: [0, 1.2, 0.5], to: [0, 1.66, 0.86], radius: [0.225, 0.122], flat: 0.68, bone: 'neck', blend: 0.13 },
  { from: [0, 1.77, 0.9], to: [0, 1.66, 1.04], radius: [0.108, 0.098], flat: 0.88, bone: 'head', blend: 0.06 },
  { from: [0, 1.66, 1.04], to: [0, 1.42, 1.24], radius: [0.09, 0.062], flat: 0.84, bone: 'head', blend: 0.05 },
  { from: [0, 1.41, 1.245], to: [0, 1.375, 1.262], radius: [0.066, 0.06], flat: 0.95, bone: 'head', blend: 0.03 },
  { from: [0, 1.62, 0.98], to: [0, 1.38, 1.18], radius: [0.066, 0.04], flat: 0.8, bone: 'jaw', blend: 0.03 },
  { mirrored: true, from: [0.13, 1.1, 0.46], to: [0.172, 0.73, 0.44], radius: [0.15, 0.074], bone: 'FrontUpper', blend: 0.1 },
  { mirrored: true, from: [0.175, 0.7, 0.44], to: [0.175, 0.32, 0.488], radius: [0.062, 0.04], bone: 'FrontLower', blend: 0.03 },
  { mirrored: true, from: [0.175, 0.3, 0.49], to: [0.175, 0.13, 0.515], radius: [0.046, 0.043], bone: 'FrontFoot', blend: 0.02 },
  {
    mirrored: true,
    from: [0.12, 1.14, -0.56],
    to: [0.182, 0.8, -0.44],
    radius: [0.185, 0.1],
    flat: 0.8,
    bone: 'HindUpper',
    blend: 0.12,
  },
  { mirrored: true, from: [0.19, 0.76, -0.42], to: [0.182, 0.47, -0.71], radius: [0.085, 0.046], bone: 'HindLower', blend: 0.03 },
  { mirrored: true, from: [0.18, 0.46, -0.72], to: [0.18, 0.13, -0.675], radius: [0.048, 0.044], bone: 'HindFoot', blend: 0.02 },
  { from: [0, 1.3, -0.84], to: [0, 1.08, -0.97], radius: [0.05, 0.04], bone: 'tail', blend: 0.04 },
];

const KINDS = {
  horse: { coat: '#7a4f30', belly: '#8d6442', leg: '#2e221a', mane: '#241a15', muzzle: '#3a2c26', ears: 1, blaze: true },
  white: { coat: '#d6d1c6', belly: '#e4dfd3', leg: '#b3aa9b', mane: '#a9a092', muzzle: '#8f8178', ears: 1, blaze: false }, // 煤球：拉炭車的白馬
  donkey: { coat: '#8b8377', belly: '#d8cfbf', leg: '#a89f90', mane: '#3b342e', muzzle: '#e2dac9', ears: 2.1, blaze: false },
};

function buildHorse(simple, kind) {
  const { boneIndex } = createSkeleton(JOINTS);
  const colors = Object.fromEntries(
    Object.entries(KINDS[kind])
      .filter(([, value]) => typeof value === 'string')
      .map(([name, value]) => [name, new THREE.Color(value)]),
  );
  const { ears, blaze } = KINDS[kind];
  const paint = (color, { x, y, z }, [, up]) => {
    color
      .copy(colors.coat)
      .lerp(colors.belly, smoothstep(0, -0.8, up))
      .lerp(colors.leg, smoothstep(0.62, 0.36, y))
      .lerp(colors.muzzle, smoothstep(1.17, 1.24, z) * smoothstep(1.52, 1.44, y));
    if (blaze) color.lerp(WHITE, smoothstep(0.028, 0.016, Math.abs(x)) * smoothstep(1.0, 1.05, z) * smoothstep(1.46, 1.52, y) * 0.9);
    if (kind === 'donkey')
      color.lerp(colors.mane, smoothstep(0.05, 0.02, Math.abs(x)) * smoothstep(0.7, 0.95, up) * (z < 0.5 ? 0.9 : 0)); // 背上一條黑線
    color.multiplyScalar(0.92 + 0.12 * hash(Math.floor(x * 18), Math.floor(y * 18), Math.floor(z * 18)));
  };
  const body = sculpt(BODY, { cell: simple ? 0.115 : 0.042, swell: simple ? 0.014 : 0, boneIndex, paint });
  // 蹄上的長毛，拉車的馬才有
  const feathers = growCoat(body, {
    spacing: simple ? 0.2 : 0.05,
    describe: ({ x, y }, up) =>
      y < 0.3 && y > 0.12 && up.y < 0.6 && kind === 'horse'
        ? { length: Math.min(0.14, y - 0.045), width: 0.02, lift: 0.15, flow: [x * 0.2, -1, -0.3], tint: 1.7 } // 不垂到地底下
        : null,
  });
  const pieces = [body, feathers];
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  // 鬃：沿著頸背一片片往一邊倒。尾巴：一把長的
  const strands = simple ? 9 : 22;
  for (let i = 0; i < strands; i++) {
    const t = i / (strands - 1);
    const root = [0.012, lerp(1.4, 1.88, t), lerp(0.4, 0.83, t)];
    const long = kind === 'donkey' ? 0.1 : 0.26 + 0.1 * hash(i, 311);
    const strand = new THREE.ConeGeometry(simple ? 0.05 : 0.03, long, 4).scale(0.42, 1, 1.4).translate(0, long / 2, 0);
    const falls = kind === 'donkey' ? 0.25 : 2.35 + 0.3 * hash(i, 312);
    attach(
      strand
        .rotateZ(-falls)
        .rotateX(-0.25)
        .translate(...root),
      t > 0.9 ? 'head' : 'neck',
      colors.mane,
      false,
    );
  }
  if (kind === 'horse')
    for (let i = 0; i < 4; i++)
      attach(
        new THREE.ConeGeometry(0.022, 0.2, 4).rotateX(Math.PI - 0.7).translate((i - 1.5) * 0.022, 1.8, 1.02),
        'head',
        colors.mane,
        false,
      ); // 瀏海
  for (let i = 0; i < (simple ? 6 : 14); i++) {
    const angle = i * 2.4;
    const long = kind === 'donkey' ? 0.26 : 0.62 + 0.14 * hash(i, 313);
    attach(
      new THREE.ConeGeometry(0.035, long, 4)
        .rotateX(Math.PI)
        .translate(Math.cos(angle) * 0.028, 1.08 - long / 2, -0.99 + Math.sin(angle) * 0.028),
      'brush',
      colors.mane,
      false,
    );
  }
  const face = BODY.filter(shape => shape.bone === 'head');
  for (const [side, sign] of SIDES) {
    const ear = new THREE.ConeGeometry(0.034, 0.13 * ears, simple ? 4 : 8)
      .scale(1, 1, 0.5)
      .translate(0, 0.055 * ears, 0)
      .rotateX(0.05)
      .rotateZ(-sign * 0.16 * ears);
    attach(ear.translate(sign * 0.062, 1.845, 0.895), `ear${side}`, colors.coat);
    const x = sign * 0.082;
    const y = 1.7;
    const z = frontOf(face, x, y, 1.3);
    attach(new THREE.SphereGeometry(0.021, 10, 7).scale(0.7, 0.85, 1).translate(x, y, z - 0.006), 'head', '#120d0a');
    attach(new THREE.SphereGeometry(0.0055, 5, 4).translate(x + sign * 0.008, y + 0.008, z + 0.008), 'head', '#e8e4da');
    attach(new THREE.SphereGeometry(0.014, 6, 5).scale(0.7, 1.2, 0.6).translate(sign * 0.034, 1.43, 1.296), 'head', '#1a1310');
    for (const [leg, hx, hz] of [
      ['Front', 0.175, 0.535],
      ['Hind', 0.18, -0.655],
    ]) {
      attach(
        new THREE.CylinderGeometry(0.056, 0.076, 0.12, simple ? 6 : 10).translate(sign * hx, 0.06, hz),
        `${leg}Foot${side}`,
        '#38302a',
      );
    }
  }
  return mergeSkinned(pieces);
}
const WHITE = new THREE.Color('#e9e2d4');
const geometries = {};
const horseGeometry = (simple, kind) => (geometries[`${simple}${kind}`] ??= buildHorse(simple, kind));

const POSES = {
  stand: { neck: 0.1, head: 0.05 },
  look: { neck: -0.1, head: 0.08, ear: -0.25 },
  graze: { neck: 1.46, head: -0.1, dip: 0.17 },
};
const DESIGN = { joints: JOINTS, legs: LEGS, poses: POSES, moves: 'horse', supple: 0.8 };

export class HorseBody extends Quadruped {
  constructor({ simple, material, size = 1, seed = 0, kind = 'horse' }) {
    super({ geometry: horseGeometry(simple, kind), material, design: DESIGN, size, seed, name: kind });
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0.1), 2.2);
  }

  smallMotions() {
    return { breath: Math.sin(this.time * 1.2) * 0.008 };
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const { nod } = gait;
    const look = Math.sin(time * 0.3 + seed * 9) * (poseName === 'graze' || gait.moving > 0.5 ? 0.06 : 0.25);
    bones.neck.rotation.set(pose.neck + nod, look * 0.6, 0);
    bones.head.rotation.set(pose.head - nod * 0.7, look * 0.4, 0);
    bones.jaw.rotation.x = poseName === 'graze' ? 0.05 + 0.05 * Math.sin(time * 7) : 0;
    const twitch = offset => Math.max(0, Math.sin(time * 0.6 + seed * offset) - 0.9) * 4 * Math.sin(time * 18);
    bones.earL.rotation.set(-0.2 * gait.moving, 0, twitch(11));
    bones.earR.rotation.set(-0.2 * gait.moving, 0, -twitch(4));
    const swish = Math.sin(time * 1.4 + seed * 3) * 0.16 + Math.max(0, Math.sin(time * 0.35)) * 0.3 * Math.sin(time * 4.5);
    bones.tail.rotation.set(0.12 * gait.moving, 0, swish * 0.5);
    bones.brush.rotation.set(0.25 * gait.trot, 0, swish);
  }
}
