// 灰狼的外形：骨架、身體形塊、毛色、頸毛和尾巴。面向 +z，單位公尺，肩高約 0.8。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, smoothstep } from '../lib/math.js';
import { growCoat } from './coat.js';
import { attachRigid, createSkeleton, frontOf, mergeSkinned, sculpt } from './sculpt.js';

export const LEGS = {
  Front: {
    hip: [0.098, 0.64, 0.25],
    knee: [0.102, 0.445, 0.19],
    hock: [0.102, 0.185, 0.235],
    toe: [0.102, 0.03, 0.275],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.092, 0.685, -0.42],
    knee: [0.108, 0.47, -0.325],
    hock: [0.108, 0.245, -0.53],
    toe: [0.108, 0.03, -0.47],
    parent: 'hips',
    bend: 1,
  },
};
const SIDES = [
  ['L', 1],
  ['R', -1],
];

function defineJoints() {
  const joints = {
    hips: { parent: null, at: [0, 0.72, -0.4] },
    chest: { parent: 'hips', at: [0, 0.74, 0.06] },
    neck: { parent: 'chest', at: [0, 0.81, 0.32] },
    head: { parent: 'neck', at: [0, 0.955, 0.52] },
    jaw: { parent: 'head', at: [0, 0.905, 0.6] },
    earL: { parent: 'head', at: [0.052, 1.035, 0.5] },
    earR: { parent: 'head', at: [-0.052, 1.035, 0.5] },
    tail: { parent: 'hips', at: [0, 0.755, -0.56] },
    brush: { parent: 'tail', at: [0, 0.615, -0.7] },
    mane: { parent: 'chest', at: [0, 0.74, 0.2] }, // 頸毛和胸毛的毛尖跟著它，跑起來往後貼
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
}
export const JOINTS = defineJoints();

const BODY = [
  // 軀幹：深而窄的胸、收起的腰、臀
  { from: [0, 0.655, 0.22], to: [0, 0.665, -0.04], radius: [0.198, 0.172], flat: 0.74, bone: 'chest', blend: 0.09 },
  { from: [0, 0.775, 0.17], to: [0, 0.752, -0.12], radius: [0.108, 0.1], flat: 0.9, bone: 'chest', blend: 0.09 },
  { from: [0, 0.712, -0.1], to: [0, 0.722, -0.38], radius: [0.142, 0.132], flat: 0.8, bone: 'hips', blend: 0.09 },
  { from: [0, 0.725, -0.42], to: [0, 0.705, -0.53], radius: [0.112, 0.08], flat: 0.88, bone: 'hips', blend: 0.07 },
  // 頸
  { from: [0, 0.77, 0.24], to: [0, 0.9, 0.455], radius: [0.172, 0.128], flat: 0.88, bone: 'neck', blend: 0.09 },
  { from: [0, 0.7, 0.31], to: [0, 0.83, 0.455], radius: [0.142, 0.106], flat: 0.94, bone: 'neck', blend: 0.07 },
  // 頭：寬額、頰、長吻、鼻、下顎
  { from: [0, 0.972, 0.505], to: [0, 0.965, 0.585], radius: [0.082, 0.066], flat: 1.12, bone: 'head', blend: 0.04 },
  { from: [0.046, 0.93, 0.53], to: [0.034, 0.918, 0.625], radius: [0.05, 0.032], bone: 'head', blend: 0.035 },
  { from: [-0.046, 0.93, 0.53], to: [-0.034, 0.918, 0.625], radius: [0.05, 0.032], bone: 'head', blend: 0.035 },
  { from: [0, 0.942, 0.62], to: [0, 0.921, 0.785], radius: [0.046, 0.0325], flat: 1.0, bone: 'head', blend: 0.03 },
  { from: [0, 0.928, 0.812], to: [0, 0.925, 0.82], radius: [0.0195, 0.018], bone: 'head', blend: 0.006 },
  { from: [0, 0.887, 0.585], to: [0, 0.882, 0.775], radius: [0.03, 0.0165], bone: 'jaw', blend: 0.01 },
  // 前腿：肩寬、肘收、管骨細
  {
    mirrored: true,
    from: [0.082, 0.675, 0.225],
    to: [0.1, 0.46, 0.195],
    radius: [0.082, 0.043],
    flat: 0.86,
    bone: 'FrontUpper',
    blend: 0.06,
  },
  { mirrored: true, from: [0.102, 0.445, 0.19], to: [0.102, 0.19, 0.235], radius: [0.037, 0.024], bone: 'FrontLower', blend: 0.02 },
  { mirrored: true, from: [0.102, 0.185, 0.235], to: [0.102, 0.06, 0.258], radius: [0.0265, 0.024], bone: 'FrontFoot', blend: 0.014 },
  { mirrored: true, from: [0.102, 0.036, 0.262], to: [0.102, 0.032, 0.29], radius: [0.033, 0.03], bone: 'FrontFoot', blend: 0.014 },
  // 後腿：大腿厚，跗關節有角度
  {
    mirrored: true,
    from: [0.074, 0.69, -0.42],
    to: [0.104, 0.49, -0.335],
    radius: [0.112, 0.055],
    flat: 0.72,
    bone: 'HindUpper',
    blend: 0.07,
  },
  { mirrored: true, from: [0.108, 0.47, -0.325], to: [0.108, 0.25, -0.525], radius: [0.047, 0.0235], bone: 'HindLower', blend: 0.02 },
  { mirrored: true, from: [0.108, 0.245, -0.53], to: [0.108, 0.06, -0.485], radius: [0.0255, 0.0225], bone: 'HindFoot', blend: 0.014 },
  { mirrored: true, from: [0.108, 0.036, -0.48], to: [0.108, 0.032, -0.452], radius: [0.032, 0.029], bone: 'HindFoot', blend: 0.014 },
  // 尾
  { from: [0, 0.75, -0.55], to: [0, 0.625, -0.695], radius: [0.036, 0.05], bone: 'tail', blend: 0.04 },
  { from: [0, 0.615, -0.7], to: [0, 0.39, -0.76], radius: [0.056, 0.018], bone: 'brush', blend: 0.03 },
];

const COAT = Object.fromEntries(
  Object.entries({
    back: '#434851',
    flank: '#7c7a78',
    pale: '#cdc5b6',
    saddle: '#212329',
    leg: '#a3937c',
    nose: '#121113',
  }).map(([name, value]) => [name, new THREE.Color(value)]),
);

function paintCoat(color, { x, y, z }, [, up]) {
  const onHead = smoothstep(0.5, 0.58, z);
  const onMuzzle = smoothstep(0.62, 0.66, z);
  color
    .copy(COAT.flank)
    .lerp(COAT.back, smoothstep(-0.25, 0.55, up) * smoothstep(0.6, 0.76, y))
    .lerp(COAT.saddle, smoothstep(0.35, 0.9, up) * smoothstep(0.72, 0.82, y) * 0.85 * (1 - onHead))
    .lerp(COAT.pale, smoothstep(-0.1, -0.75, up) * 0.85)
    .lerp(COAT.leg, smoothstep(0.52, 0.36, y) * 0.9)
    .lerp(COAT.pale, smoothstep(0.36, 0.12, y) * 0.35)
    .lerp(COAT.pale, onHead * smoothstep(0.955, 0.925, y) * smoothstep(0.014, 0.03, Math.abs(x)) * 0.95)
    .lerp(COAT.saddle, onMuzzle * smoothstep(0.02, 0.008, Math.abs(x)) * smoothstep(0.925, 0.945, y) * 0.8)
    .lerp(
      COAT.saddle,
      onHead * (1 - onMuzzle) * smoothstep(0.022, 0.045, Math.abs(x)) * smoothstep(0.952, 0.966, y) * smoothstep(1.0, 0.985, y) * 0.85,
    ) // 眼睛四周
    .lerp(COAT.saddle, smoothstep(0.5, 0.42, y) * smoothstep(-0.62, -0.7, z) * 0.95);
  color.lerp(COAT.nose, smoothstep(0.806, 0.814, z));
  color.multiplyScalar(0.86 + 0.24 * hash(Math.floor(x * 22), Math.floor(y * 22), Math.floor(z * 18)));
}

// 每個部位的毛多長、往哪倒。臉和腳下半截的毛貼著，不長毛束
function furAt(at, up) {
  const { x, y, z } = at;
  if (z > 0.52 || y < 0.4) return z < -0.6 && y > 0.36 ? tailFur : null;
  if (z < -0.56) return tailFur;
  const ruff = smoothstep(0.12, 0.32, z); // 頸毛
  const spine = smoothstep(0.6, 0.95, up.y) * (1 - 0.8 * smoothstep(0.3, 0.42, z)); // 後頸的毛要貼，低頭時才不會豎成一排
  const belly = smoothstep(-0.4, -0.85, up.y);
  const haunch = smoothstep(-0.3, -0.45, z) * smoothstep(0.6, 0.5, y);
  return {
    length: 0.066 + 0.15 * ruff * (1 - 0.35 * smoothstep(0.2, 0.8, up.y)) + 0.03 * spine + 0.02 * belly + 0.03 * haunch,
    width: 0.0135 + 0.016 * ruff,
    lift: 0.16 + 0.3 * ruff * (1 - 0.8 * smoothstep(0.2, 0.8, up.y)) + 0.26 * spine,
    flow: [x * 0.6, -0.42 - 0.35 * ruff, -1],
    tint: 1,
    loose: 0.75 * smoothstep(-0.02, 0.2, z),
  };
}
// 遠處和輕的裝置：毛束少一點、寬一點
const thinFurAt = (at, up) => {
  const lock = furAt(at, up);
  return lock && { ...lock, width: lock.width * 2.6, length: lock.length * 1.3 };
};
const tailFur = { length: 0.12, width: 0.016, lift: 0.3, flow: [0, -1, -0.35], tint: 1.02 };

function rigid(boneIndex, geometry, bone, color, isSmooth) {
  const part = attachRigid(geometry, boneIndex[bone], color);
  if (isSmooth) part.setAttribute('normal', geometry.toNonIndexed().attributes.normal);
  return part;
}

// 四根腳趾和爪子
function addPaws(attach, detailed) {
  for (const [leg, x, z] of [
    ['Front', 0.102, 0.292],
    ['Hind', 0.108, -0.454],
  ]) {
    for (const [side, sign] of SIDES) {
      for (let i = 0; i < 4; i++) {
        const across = (i - 1.5) * 0.0165;
        const ahead = i === 1 || i === 2 ? 0.016 : 0;
        const toe = new THREE.SphereGeometry(0.0145, detailed ? 8 : 5, detailed ? 6 : 4).scale(0.86, 0.9, 1.35);
        attach(toe.translate(sign * x + across, 0.0135, z + ahead), `${leg}Foot${side}`, '#94866f', true);
        const claw = new THREE.ConeGeometry(0.0046, 0.024, 4).rotateX(1.95);
        if (detailed) attach(claw.translate(sign * x + across, 0.0095, z + ahead + 0.026), `${leg}Foot${side}`, '#1d1a1a');
      }
    }
  }
}

function addFace(attach, detailed) {
  const head = BODY.filter(shape => shape.bone === 'head');
  for (const [side, sign] of SIDES) {
    const place = geometry =>
      geometry
        .rotateX(-0.12)
        .rotateY(sign * 0.42)
        .rotateZ(-sign * 0.24)
        .translate(sign * 0.053, 1.026, 0.497);
    attach(
      place(new THREE.ConeGeometry(0.039, 0.118, detailed ? 8 : 4, 1).scale(1, 1, 0.44).translate(0, 0.05, 0)),
      `ear${side}`,
      '#3d3f45',
      true,
    );
    if (detailed)
      attach(place(new THREE.ConeGeometry(0.0255, 0.086, 5, 1).scale(1, 1, 0.3).translate(0, 0.04, 0.0125)), `ear${side}`, '#9d8c7d');
    if (detailed)
      for (let i = 0; i < 4; i++) {
        // 耳根的毛
        const x = sign * 0.053 + (i - 1.5) * 0.014;
        attach(
          new THREE.ConeGeometry(0.009, 0.05, 3)
            .rotateX(-0.5)
            .rotateZ(-sign * 0.2)
            .translate(x, 1.036, 0.516),
          `ear${side}`,
          '#b9ae9d',
        );
      }
    const x = sign * 0.0385;
    const y = 0.9695;
    const z = frontOf(head, x, y, 0.8);
    attach(
      new THREE.SphereGeometry(0.0118, 10, 7)
        .scale(1.25, 0.66, 0.7)
        .rotateZ(sign * 0.35)
        .translate(x, y, z - 0.0035),
      'head',
      '#0f0c0b',
      true,
    );
    attach(
      new THREE.SphereGeometry(0.0092, 9, 7)
        .scale(1.12, 0.74, 0.6)
        .rotateZ(sign * 0.35)
        .translate(x, y - 0.0005, z + 0.0015),
      'head',
      '#d59a2a',
      true,
    );
    attach(new THREE.SphereGeometry(0.0042, 6, 5).translate(x + sign * 0.001, y, z + 0.0056), 'head', '#0a0807', true);
    if (!detailed) continue;
    attach(
      new THREE.BoxGeometry(0.03, 0.0055, 0.012).rotateZ(sign * 0.36).translate(x - sign * 0.001, y + 0.0098, z + 0.001),
      'head',
      '#26282d',
    ); // 眉骨
    for (const [ahead, long] of [
      [0.765, 0.026],
      [0.7, 0.013],
      [0.67, 0.012],
    ]) {
      // 犬齒
      attach(
        new THREE.ConeGeometry(0.0042, long, 4).rotateX(Math.PI).translate(sign * (ahead > 0.75 ? 0.0155 : 0.021), 0.893, ahead),
        'head',
        '#e4dcc8',
      );
      attach(
        new THREE.ConeGeometry(0.0038, long * 0.8, 4).translate(sign * (ahead > 0.75 ? 0.0115 : 0.017), 0.899, ahead - 0.012),
        'jaw',
        '#e4dcc8',
      );
    }
    for (let i = 0; i < 6; i++) {
      // 頰毛
      const y0 = 0.955 - i * 0.015;
      attach(
        new THREE.ConeGeometry(0.011, 0.085, 3)
          .scale(0.5, 1, 1)
          .rotateX(-2.0 - 0.1 * i)
          .rotateY(-sign * 0.35)
          .translate(sign * (0.083 - i * 0.004), y0 - 0.02, 0.485),
        'head',
        i % 2 ? '#b8ae9e' : '#77757a',
      );
    }
  }
}

const geometries = {};
// 帶頭的那隻：頸毛、肩毛長一截，遠遠的輪廓就不一樣
const withMane = describe => (at, up) => {
  const lock = describe(at, up);
  if (!lock || at.z < -0.3) return lock;
  const mane = smoothstep(-0.05, 0.25, at.z) * smoothstep(0.5, 0.68, at.y); // 胸口下緣不加，前腳才看得見
  return {
    ...lock,
    length: lock.length * (1 + 0.62 * mane),
    lift: lock.lift + 0.12 * mane * smoothstep(0.6, 0.2, up.y),
    width: lock.width * (1 + 0.2 * mane),
  };
};

export function wolfGeometry(simple, isLeader = false) {
  return (geometries[`${simple}${isLeader}`] ??= (() => {
    const { boneIndex } = createSkeleton(JOINTS);
    const body = sculpt(BODY, { cell: simple ? 0.054 : 0.024, swell: simple ? 0.006 : 0, boneIndex, paint: paintCoat });
    const coat = growCoat(body, {
      spacing: simple ? 0.118 : 0.034,
      looseBone: boneIndex.mane,
      describe: isLeader ? withMane(simple ? thinFurAt : furAt) : simple ? thinFurAt : furAt,
    });
    const pieces = [body, coat];
    addPaws((...part) => pieces.push(rigid(boneIndex, ...part)), !simple);
    addFace((...part) => pieces.push(rigid(boneIndex, ...part)), !simple);
    return mergeSkinned(pieces);
  })());
}
