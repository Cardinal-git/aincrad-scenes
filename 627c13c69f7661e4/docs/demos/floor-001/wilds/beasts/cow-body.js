// 谷口村的牛：外形和牠會擺的姿勢。腿怎麼走見 quadruped.js。面向 +z，單位公尺，肩高約 1.25。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { fbm, lerp, smoothstep } from '../lib/math.js';
import { growCoat } from './coat.js';
import { Quadruped } from './quadruped.js';
import { attachRigid, createSkeleton, frontOf, mergeSkinned, sculpt } from './sculpt.js';

const LEGS = {
  Front: {
    hip: [0.18, 0.92, 0.46],
    knee: [0.185, 0.58, 0.42],
    hock: [0.185, 0.25, 0.445],
    toe: [0.185, 0.04, 0.475],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.18, 0.98, -0.56],
    knee: [0.215, 0.64, -0.45],
    hock: [0.2, 0.4, -0.68],
    toe: [0.2, 0.04, -0.63],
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
    hips: { parent: null, at: [0, 1.02, -0.5] },
    chest: { parent: 'hips', at: [0, 1.04, 0.14] },
    neck: { parent: 'chest', at: [0, 1.1, 0.56] },
    head: { parent: 'neck', at: [0, 1.24, 0.92] },
    jaw: { parent: 'head', at: [0, 1.1, 0.98] },
    earL: { parent: 'head', at: [0.12, 1.29, 0.93] },
    earR: { parent: 'head', at: [-0.12, 1.29, 0.93] },
    bell: { parent: 'neck', at: [0, 0.98, 0.8] },
    tail: { parent: 'hips', at: [0, 1.17, -0.86] },
    tuft: { parent: 'tail', at: [0, 0.82, -0.9] },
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
  { from: [0, 0.94, 0.4], to: [0, 0.9, -0.02], radius: [0.315, 0.355], flat: 0.86, bone: 'chest', blend: 0.16 },
  { from: [0, 0.89, -0.05], to: [0, 0.96, -0.55], radius: [0.365, 0.31], flat: 0.88, bone: 'hips', blend: 0.16 },
  { from: [0, 1.17, 0.42], to: [0, 1.2, -0.62], radius: [0.13, 0.12], flat: 1.1, bone: 'chest', blend: 0.12 },
  { from: [0, 1.06, -0.62], to: [0, 1.04, -0.78], radius: [0.25, 0.17], flat: 1.0, bone: 'hips', blend: 0.1 },
  { from: [0, 1.06, 0.5], to: [0, 1.22, 0.84], radius: [0.225, 0.13], flat: 0.74, bone: 'neck', blend: 0.12 },
  { from: [0, 0.8, 0.5], to: [0, 1.0, 0.82], radius: [0.1, 0.065], flat: 0.5, bone: 'neck', blend: 0.1 }, // 垂肉
  { from: [0, 1.255, 0.9], to: [0, 1.17, 1.06], radius: [0.12, 0.098], flat: 0.96, bone: 'head', blend: 0.05 },
  { from: [0, 1.165, 1.07], to: [0, 1.04, 1.24], radius: [0.088, 0.078], flat: 1.05, bone: 'head', blend: 0.04 },
  { from: [0, 1.08, 0.99], to: [0, 1.0, 1.17], radius: [0.058, 0.045], bone: 'jaw', blend: 0.02 },
  { mirrored: true, from: [0.13, 0.95, 0.44], to: [0.185, 0.6, 0.425], radius: [0.145, 0.072], bone: 'FrontUpper', blend: 0.09 },
  { mirrored: true, from: [0.185, 0.58, 0.42], to: [0.185, 0.27, 0.443], radius: [0.062, 0.044], bone: 'FrontLower', blend: 0.025 },
  { mirrored: true, from: [0.185, 0.25, 0.445], to: [0.185, 0.1, 0.468], radius: [0.046, 0.045], bone: 'FrontFoot', blend: 0.015 },
  {
    mirrored: true,
    from: [0.13, 1.0, -0.58],
    to: [0.212, 0.66, -0.47],
    radius: [0.205, 0.088],
    flat: 0.76,
    bone: 'HindUpper',
    blend: 0.1,
  },
  { mirrored: true, from: [0.215, 0.64, -0.45], to: [0.2, 0.42, -0.665], radius: [0.076, 0.05], bone: 'HindLower', blend: 0.025 },
  { mirrored: true, from: [0.2, 0.4, -0.68], to: [0.2, 0.1, -0.637], radius: [0.05, 0.045], bone: 'HindFoot', blend: 0.015 },
];
const UDDER = [{ from: [0, 0.6, -0.42], to: [0, 0.62, -0.56], radius: [0.125, 0.115], bone: 'hips', blend: 0.04 }];

// 花色：褐白塊、黑白塊、整隻焦糖色、灰褐
const COATS = [
  { base: '#e9e0cf', patch: '#8a5230', share: 0.5 },
  { base: '#e8e2d6', patch: '#2f2a28', share: 0.47 },
  { base: '#b07a48', patch: '#8a5a32', share: 0.4 },
  { base: '#8b7b68', patch: '#6b5c4c', share: 0.45 },
].map(({ base, patch, share }) => ({ base: new THREE.Color(base), patch: new THREE.Color(patch), share }));
const MUZZLE = new THREE.Color('#c9a08c');
const HOOF = '#3a322b';

function buildCow(simple, kind) {
  const { boneIndex } = createSkeleton(JOINTS);
  const coat = COATS[kind];
  const paint = (color, { x, y, z }, [, up]) => {
    const blotch = fbm(z * 1.7 + kind * 9 + 20, y * 1.9 + (x > 0 ? 3 : 0) + 20, 77, 2);
    color.copy(coat.base).lerp(coat.patch, smoothstep(coat.share - 0.015, coat.share + 0.015, blotch) * (y > 0.34 ? 1 : 0));
    if (Math.abs(x) < 0.045 && z > 0.93) color.lerp(coat.base, 0.9); // 額頭一道白
    color.lerp(MUZZLE, smoothstep(1.2, 1.25, z));
    color.multiplyScalar(0.86 + 0.16 * smoothstep(-0.8, 0.5, up));
  };
  const body = sculpt(BODY, { cell: simple ? 0.1 : 0.043, swell: simple ? 0.012 : 0, boneIndex, paint });
  const udder = sculpt(UDDER, { cell: simple ? 0.12 : 0.05, boneIndex, paint: color => color.set('#d9a897') });
  const curls = growCoat(body, {
    spacing: simple ? 0.09 : 0.028,
    describe: ({ x, y, z }) =>
      y > 1.27 && z > 0.84 && z < 1.02 && Math.abs(x) < 0.09
        ? { length: 0.075, width: simple ? 0.024 : 0.011, lift: 0.55, flow: [x, -0.4, 1], tint: 0.95 }
        : null,
  });
  const pieces = [body, udder, curls];
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  const face = BODY.filter(shape => shape.bone === 'head');
  for (const [side, sign] of SIDES) {
    // 角：往外再往上
    const points = [
      [0.085, 1.345, 0.9],
      [0.18, 1.375, 0.905],
      [0.25, 1.43, 0.93],
      [0.275, 1.51, 0.955],
    ].map(([x, y, z]) => new THREE.Vector3(x * sign, y, z));
    for (let i = 0; i < 3; i++) {
      const axis = points[i + 1].clone().sub(points[i]);
      const horn = new THREE.CylinderGeometry(
        lerp(0.031, 0.006, (i + 1) / 3),
        lerp(0.031, 0.006, i / 3),
        axis.length() * 1.06,
        simple ? 5 : 8,
      ).translate(0, axis.length() / 2, 0);
      horn.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
      attach(horn.translate(points[i].x, points[i].y, points[i].z), 'head', i === 2 ? '#4b4038' : '#d8cbb0');
    }
    const ear = new THREE.SphereGeometry(0.06, simple ? 6 : 10, simple ? 4 : 7).scale(1.75, 0.8, 0.5).rotateZ(-sign * 0.3);
    attach(ear.translate(sign * 0.2, 1.265, 0.92), `ear${side}`, coat.patch);
    const x = sign * 0.092;
    const y = 1.225;
    const z = frontOf(face, x, y, 1.2);
    attach(new THREE.SphereGeometry(0.021, 10, 7).scale(0.7, 0.85, 1).translate(x, y, z - 0.006), 'head', '#120d0a');
    attach(new THREE.SphereGeometry(0.0052, 5, 4).translate(x + sign * 0.007, y + 0.008, z + 0.008), 'head', '#e8e4da');
    attach(new THREE.SphereGeometry(0.014, 6, 5).scale(1.1, 0.8, 0.6).translate(sign * 0.035, 1.065, 1.312), 'head', '#5b3f36');
    for (const [leg, hx, hz] of [
      ['Front', 0.185, 0.478],
      ['Hind', 0.2, -0.627],
    ]) {
      for (const toe of [-0.026, 0.026])
        attach(
          new THREE.CylinderGeometry(0.03, 0.036, 0.075, simple ? 5 : 8).scale(1, 1, 1.5).translate(sign * hx + toe, 0.0375, hz),
          `${leg}Foot${side}`,
          HOOF,
        );
    }
    for (const at of [-0.45, -0.54])
      attach(new THREE.CylinderGeometry(0.012, 0.015, 0.07, 6).translate(sign * 0.05, 0.47, at), 'hips', '#c98f7e');
  }
  attach(new THREE.CylinderGeometry(0.018, 0.028, 0.42, 6).rotateX(0.09).translate(0, 0.99, -0.885), 'tail', coat.patch);
  attach(
    new THREE.SphereGeometry(0.05, 7, 6).scale(0.8, 2.1, 0.8).translate(0, 0.71, -0.905),
    'tuft',
    coat.patch.clone().multiplyScalar(0.7),
  );
  // 頸帶和鈴
  attach(
    new THREE.TorusGeometry(0.175, 0.016, 5, simple ? 10 : 20).scale(0.68, 1.02, 1).rotateX(-0.44).translate(0, 1.13, 0.7),
    'neck',
    '#5a3d28',
  );
  const profile = [
    [0.012, 0.105],
    [0.045, 0.1],
    [0.055, 0.02],
    [0.066, 0],
    [0.05, 0],
  ];
  attach(
    new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)),
      simple ? 6 : 10,
    ).translate(0, 0.86, 0.83),
    'bell',
    '#a98a48',
  );
  return mergeSkinned(pieces);
}
const geometries = {};
const cowGeometry = (simple, kind) => (geometries[`${simple}${kind}`] ??= buildCow(simple, kind));

const POSES = {
  stand: { neck: 0.12, head: 0.04 },
  look: { neck: -0.08, head: 0.06, ear: -0.2 },
  graze: { neck: 1.22, head: 0.22, dip: 0.07 },
  lie: { neck: 0.05, head: 0.05, drop: 0.58, fold: 1 },
};
const DESIGN = {
  joints: JOINTS,
  legs: LEGS,
  poses: POSES,
  moves: 'cow', supple: 0.6,
  tuck: { Front: { ahead: 0.1, up: -0.42, toe: -1.6 }, Hind: { ahead: 0.16, up: -0.38, toe: -1.2 } },
};

export class CowBody extends Quadruped {
  constructor({ simple, material, size = 1, seed = 0, kind = 0 }) {
    super({ geometry: cowGeometry(simple, kind), material, design: DESIGN, size, seed, name: 'cow' });
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0.1), 1.8);
  }

  smallMotions(poseName) {
    return { breath: Math.sin(this.time * 1.2) * 0.007, chew: poseName === 'look' ? 0 : Math.sin(this.time * 4.4) };
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const look = Math.sin(time * 0.27 + seed * 9) * (poseName === 'graze' ? 0.18 : 0.3);
    const { nod } = gait;
    bones.neck.rotation.set(pose.neck + nod, look * 0.6, 0);
    bones.head.rotation.set(pose.head - nod * 0.5, look * 0.4, 0);
    bones.jaw.rotation.set(0.04 + 0.05 * motion.chew, 0.12 * motion.chew, 0);
    bones.bell.rotation.set(
      -pose.neck * 0.9 + 0.22 * gait.moving * Math.sin(gait.angle * 2 + 1),
      0,
      0.12 * gait.moving * Math.sin(gait.angle),
    );
    const flick = offset => 0.3 * Math.max(0, Math.sin(time * 0.7 + seed * offset) - 0.8) * 5 * Math.sin(time * 15);
    bones.earL.rotation.set(0, 0, flick(11));
    bones.earR.rotation.set(0, 0, -flick(4));
    const swat = Math.max(0, Math.sin(time * 0.55 + seed * 5)) ** 3;
    bones.tail.rotation.set(0.1 * swat, 0, Math.sin(time * 3.4 + seed) * 0.7 * swat);
    bones.tuft.rotation.set(0, 0, Math.sin(time * 3.4 + seed - 0.7) * 0.8 * swat);
  }
}
