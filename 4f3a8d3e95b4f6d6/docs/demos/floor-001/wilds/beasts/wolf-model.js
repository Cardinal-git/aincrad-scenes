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
    earL: { parent: 'head', at: [0.064, 1.04, 0.5] },
    earR: { parent: 'head', at: [-0.064, 1.04, 0.5] },
    browL: { parent: 'head', at: [0.043, 0.99, 0.6] }, // 眉：生氣時壓下來、往中間斜
    browR: { parent: 'head', at: [-0.043, 0.99, 0.6] },
    fangs: { parent: 'head', at: [0, 0.9, 0.7] }, // 上排的牙：平常藏在嘴唇裡，齜牙時露出來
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

// 頭另外雕，格子比身體細：寬額、眉骨、頰、吻、嘴唇、鼻頭。最後一塊伸進脖子裡，接縫蓋在頰毛底下
const both = ({ from: [x, y, z], to: [u, v, w], ...rest }) => [1, -1].map(sign => ({ from: [x * sign, y, z], to: [u * sign, v, w], ...rest })); // 左右各一塊，都跟著同一根骨頭
const HEAD = [
  { from: [0, 0.985, 0.5], to: [0, 0.972, 0.575], radius: [0.09, 0.076], flat: 1.2, bone: 'head', blend: 0.05 },
  ...both({ from: [0.026, 1.0, 0.592], to: [0.058, 0.992, 0.575], radius: [0.022, 0.02], bone: 'head', blend: 0.035 }),
  ...both({ from: [0.064, 0.945, 0.52], to: [0.044, 0.922, 0.625], radius: [0.056, 0.036], bone: 'head', blend: 0.045 }),
  { from: [0, 0.944, 0.62], to: [0, 0.93, 0.768], radius: [0.052, 0.038], flat: 1.04, bone: 'head', blend: 0.04 },
  ...both({ from: [0.026, 0.917, 0.64], to: [0.017, 0.914, 0.768], radius: [0.028, 0.022], bone: 'head', blend: 0.024 }),
  { from: [0, 0.945, 0.8], to: [0, 0.94, 0.812], radius: [0.022, 0.019], flat: 1.2, bone: 'head', blend: 0.008 },
  { from: [0, 0.915, 0.45], to: [0, 0.965, 0.5], radius: [0.1, 0.09], flat: 1.05, bone: 'head', blend: 0.05 },
];
const JAW = [{ from: [0, 0.888, 0.58], to: [0, 0.884, 0.768], radius: [0.036, 0.02], flat: 1.15, bone: 'jaw', blend: 0.01 }];
const EYE = { x: 0.044, y: 0.971 };

const COAT = Object.fromEntries(
  Object.entries({
    back: '#434851',
    flank: '#7c7a78',
    pale: '#cdc5b6',
    saddle: '#212329',
    leg: '#a3937c',
    nose: '#121113',
    brow: '#5d6068',
    lip: '#1c1617',
    mouth: '#6d2429',
  }).map(([name, value]) => [name, new THREE.Color(value)]),
);

function paintCoat(color, { x, y, z }, [, up]) {
  color
    .copy(COAT.flank)
    .lerp(COAT.back, smoothstep(-0.25, 0.55, up) * smoothstep(0.6, 0.76, y))
    .lerp(COAT.saddle, smoothstep(0.35, 0.9, up) * smoothstep(0.72, 0.82, y) * 0.85)
    .lerp(COAT.pale, smoothstep(-0.1, -0.75, up) * 0.85)
    .lerp(COAT.leg, smoothstep(0.52, 0.36, y) * 0.9)
    .lerp(COAT.pale, smoothstep(0.36, 0.12, y) * 0.35)
    .lerp(COAT.saddle, smoothstep(0.5, 0.42, y) * smoothstep(-0.62, -0.7, z) * 0.95);
  color.multiplyScalar(0.86 + 0.24 * hash(Math.floor(x * 22), Math.floor(y * 22), Math.floor(z * 18)));
}

// 臉：額頭和鼻梁深，頰、嘴邊、眼睛上方兩點淺，眼角往耳朵拉一道深的。遠遠看得出是一張臉
function paintHead(color, { x, y, z }, [, up]) {
  const side = Math.abs(x);
  const onMuzzle = smoothstep(0.6, 0.66, z);
  const near = (cx, cy, wide, tall) => Math.exp(-(((side - cx) / wide) ** 2) - ((y - cy) / tall) ** 2);
  color
    .copy(COAT.brow)
    .lerp(COAT.pale, smoothstep(0.962, 0.93, y)) // 頰和下半張臉
    .lerp(COAT.pale, onMuzzle * smoothstep(0.014, 0.034, side))
    .lerp(COAT.back, onMuzzle * smoothstep(0.03, 0.01, side) * smoothstep(0.93, 0.955, y) * 0.9) // 鼻梁
    .lerp(COAT.pale, near(0.036, 1.012, 0.015, 0.012) * smoothstep(0.53, 0.57, z)) // 眉心上兩點
    .lerp(COAT.saddle, near(EYE.x, EYE.y, 0.022, 0.011) * smoothstep(0.53, 0.57, z))
    .lerp(COAT.saddle, near(0.078, 0.978, 0.022, 0.009) * smoothstep(0.62, 0.58, z) * 0.8) // 眼角
    .lerp(COAT.lip, onMuzzle * smoothstep(0.905, 0.895, y)) // 嘴唇邊緣一道黑
    .lerp(COAT.mouth, onMuzzle * smoothstep(-0.55, -0.85, up))
    .lerp(COAT.nose, smoothstep(0.792, 0.8, z) * smoothstep(0.918, 0.926, y))
    .multiplyScalar(0.93 + 0.12 * hash(Math.floor(x * 40), Math.floor(y * 40), Math.floor(z * 30)));
}
const paintJaw = (color, { y }, [, up]) => color.copy(COAT.pale).lerp(COAT.lip, smoothstep(0.886, 0.896, y)).lerp(COAT.mouth, smoothstep(0.55, 0.85, up));

// 每個部位的毛多長、往哪倒。臉和腳下半截的毛貼著，不長毛束
function furAt(at, up) {
  const { x, y, z } = at;
  if (z > 0.5 || y < 0.4) return z < -0.6 && y > 0.36 ? tailFur : null;
  if (z < -0.56) return tailFur;
  const ruff = smoothstep(0.12, 0.32, z); // 頸毛
  const spine = smoothstep(0.6, 0.95, up.y) * (1 - 0.8 * smoothstep(0.3, 0.42, z)); // 後頸的毛要貼，低頭時才不會豎成一排
  const belly = smoothstep(-0.4, -0.85, up.y);
  const haunch = smoothstep(-0.3, -0.45, z) * smoothstep(0.6, 0.5, y);
  const nape = smoothstep(0.24, 0.36, z) * smoothstep(0.84, 0.92, y); // 耳朵後面：短而貼，不然會像刀片一樣翹在頭上
  return {
    length: (1 - 0.6 * nape) * 0.066 + (1 - 0.8 * nape) * 0.15 * ruff * (1 - 0.35 * smoothstep(0.2, 0.8, up.y)) + 0.03 * spine + 0.02 * belly + 0.03 * haunch,
    width: 0.0135 + 0.016 * ruff * (1 - 0.7 * nape),
    lift: 0.16 + 0.3 * ruff * (1 - 0.8 * smoothstep(0.2, 0.8, up.y)) + 0.26 * spine,
    flow: [x * 0.6, -0.42 - 0.35 * ruff, -1],
    tint: 1,
    loose: 0.75 * smoothstep(-0.02, 0.2, z) * (1 - nape),
  };
}
// 遠處和輕的裝置：毛束少一點、寬一點
const thinFurAt = (at, up) => {
  const lock = furAt(at, up);
  return lock && { ...lock, width: lock.width * 2.6, length: lock.length * 1.3 };
};
// 頰毛：從臉頰往後散開，頭才寬得起來。眼睛和吻部不長
function headFurAt(at) {
  const { x, y, z } = at;
  const side = Math.abs(x);
  if (z > 0.6 || (z > 0.555 && y > 0.955)) return null;
  const cheek = smoothstep(0.05, 0.085, side) * smoothstep(0.995, 0.96, y);
  return { length: 0.034 + 0.062 * cheek, width: 0.0095 + 0.007 * cheek, lift: 0.14 + 0.3 * cheek, flow: [x * 5, -0.25 - 0.4 * cheek, -1], tint: 1.03 };
}
const thinHeadFurAt = at => {
  const lock = headFurAt(at);
  return lock && { ...lock, width: lock.width * 3.2, length: lock.length * 1.25 };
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
  const ball = (radius, fine) => new THREE.SphereGeometry(radius, fine ? 11 : 5, fine ? 8 : 3);
  for (const [side, sign] of SIDES) {
    // 耳朵：外面深、裡面淺，微微朝外
    const place = geometry =>
      geometry
        .rotateX(-0.1)
        .rotateY(sign * 0.35)
        .rotateZ(-sign * 0.3)
        .translate(sign * 0.066, 1.03, 0.5);
    attach(place(new THREE.ConeGeometry(0.05, 0.142, detailed ? 9 : 5, 1).scale(1, 1, 0.42).translate(0, 0.055, 0)), `ear${side}`, '#3b3e45', true);
    attach(place(new THREE.ConeGeometry(0.034, 0.108, detailed ? 7 : 4, 1).scale(1, 1, 0.3).translate(0, 0.046, 0.0145)), `ear${side}`, '#b9a797', true);
    // 眼睛：黑眼眶、琥珀色、豎一點的瞳孔、一點反光
    const { x: across, y } = EYE;
    const x = sign * across;
    const z = frontOf(HEAD, x, y, 0.8);
    const eye = (geometry, ahead) => geometry.rotateY(sign * 0.45).rotateZ(sign * 0.28).translate(x, y, z + ahead);
    if (detailed) attach(eye(ball(0.0178, detailed).scale(1.2, 0.72, 0.6), -0.003), 'head', '#0d0b0b', true);
    attach(eye(ball(0.0142, detailed).scale(1.1, 0.76, 0.62), 0.001), 'head', '#e8a92c', true);
    attach(eye(ball(0.0062, false).scale(0.85, 1.15, 0.6), 0.0085), 'head', '#080606', true);
    if (detailed) attach(ball(0.0024, false).translate(x + 0.004, y + 0.0045, z + 0.0125), 'head', '#ffffff', true);
    // 眉：蓋在眼睛上緣的一道深色，跟著自己的骨頭壓下來
    attach(
      ball(0.02, detailed).scale(1.25, 0.34, 0.6).rotateY(sign * 0.55).rotateZ(sign * 0.12).translate(x + sign * 0.003, y + 0.0155, z - 0.01),
      `brow${side}`,
      '#43464e',
      true,
    );
    // 上排的犬齒和小牙，藏在嘴唇裡
    for (const [ahead, long, away] of [[0.764, 0.052, 0.0245], [0.728, 0.024, 0.031], [0.704, 0.026, 0.034], [0.678, 0.022, 0.0365]]) {
      if (!detailed && long < 0.03) continue;
      attach(new THREE.ConeGeometry(long > 0.03 ? 0.0085 : 0.0072, long, 5).rotateX(Math.PI).translate(sign * away, 0.914, ahead), 'fangs', '#efe8d6');
    }
    for (const [ahead, long, away] of [[0.752, 0.042, 0.0165], [0.71, 0.019, 0.024], [0.685, 0.019, 0.028]]) {
      if (!detailed && long < 0.03) continue;
      attach(new THREE.ConeGeometry(long > 0.03 ? 0.0075 : 0.0062, long, 5).translate(sign * away, 0.902, ahead), 'jaw', '#efe8d6');
    }
  }
  if (!detailed) attach(ball(0.024, false).scale(1.15, 0.9, 1).translate(0, 0.944, 0.8), 'head', '#121113', true); // 格子粗的時候，鼻頭會被雕掉
  // 嘴裡：上顎和舌頭。閉著的時候包在吻裡面
  if (detailed) attach(ball(0.03, false).scale(0.85, 0.3, 2.9).translate(0, 0.904, 0.678), 'head', '#4a171b', true);
  attach(ball(0.024, false).scale(0.85, 0.32, 3.1).translate(0, 0.897, 0.682), 'jaw', '#b04a50', true);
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
      spacing: simple ? 0.128 : 0.034,
      looseBone: boneIndex.mane,
      describe: isLeader ? withMane(simple ? thinFurAt : furAt) : simple ? thinFurAt : furAt,
    });
    const head = sculpt(HEAD, { cell: simple ? 0.037 : 0.016, swell: simple ? 0.003 : 0, boneIndex, paint: paintHead });
    const jaw = sculpt(JAW, { cell: simple ? 0.034 : 0.015, boneIndex, paint: paintJaw });
    const cheeks = growCoat(head, { spacing: simple ? 0.09 : 0.028, describe: simple ? thinHeadFurAt : headFurAt });
    const pieces = [body, coat, head, jaw, cheeks];
    addPaws((...part) => pieces.push(rigid(boneIndex, ...part)), !simple);
    addFace((...part) => pieces.push(rigid(boneIndex, ...part)), !simple);
    return mergeSkinned(pieces);
  })());
}
