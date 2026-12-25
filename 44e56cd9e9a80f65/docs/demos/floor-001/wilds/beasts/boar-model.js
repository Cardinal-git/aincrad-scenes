// 青野豬的外形：骨架、身體形塊、毛色、獠牙與鬃。面向 +z，單位公尺。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp, smoothstep } from '../lib/math.js';
import { attachRigid, createSkeleton, mergeSkinned, sculpt } from './sculpt.js';

// 每條腿三段：hip → knee → hock → toe。bend 是膝蓋往前（1）還是往後（-1）彎
export const LEGS = {
  Front: {
    hip: [0.145, 0.56, 0.30], knee: [0.15, 0.335, 0.26], hock: [0.15, 0.15, 0.30], toe: [0.15, 0.025, 0.325],
    parent: 'chest', bend: -1,
  },
  Hind: {
    hip: [0.135, 0.60, -0.40], knee: [0.15, 0.37, -0.33], hock: [0.15, 0.20, -0.50], toe: [0.15, 0.025, -0.455],
    parent: 'hips', bend: 1,
  },
};
export const SIDES = [['L', 1], ['R', -1]];

function defineJoints() {
  const joints = {
    hips: { parent: null, at: [0, 0.62, -0.38] },
    chest: { parent: 'hips', at: [0, 0.68, 0.08] },
    neck: { parent: 'chest', at: [0, 0.72, 0.40] },
    head: { parent: 'neck', at: [0, 0.67, 0.66] },
    jaw: { parent: 'head', at: [0, 0.575, 0.72] },
    earL: { parent: 'head', at: [0.085, 0.80, 0.62] },
    earR: { parent: 'head', at: [-0.085, 0.80, 0.62] },
    tail: { parent: 'hips', at: [0, 0.70, -0.62] },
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
  // 軀幹：胸、肩峰、腰、臀
  { from: [0, 0.66, 0.26], to: [0, 0.60, -0.02], radius: [0.265, 0.265], flat: 0.80, bone: 'chest', blend: 0.12 },
  { from: [0, 0.84, 0.20], to: [0, 0.75, -0.10], radius: [0.125, 0.13], flat: 0.75, bone: 'chest', blend: 0.14 },
  { from: [0, 0.60, -0.10], to: [0, 0.62, -0.42], radius: [0.255, 0.215], flat: 0.82, bone: 'hips', blend: 0.12 },
  { from: [0, 0.66, -0.46], to: [0, 0.60, -0.52], radius: [0.16, 0.13], flat: 0.9, bone: 'hips', blend: 0.1 },
  // 頸
  { from: [0, 0.73, 0.36], to: [0, 0.69, 0.58], radius: [0.228, 0.160], flat: 0.82, bone: 'neck', blend: 0.12 },
  { from: [0, 0.60, 0.40], to: [0, 0.58, 0.60], radius: [0.15, 0.12], flat: 0.85, bone: 'neck', blend: 0.1 },
  // 頭：顱、吻、鼻盤、腮、眉骨、下顎
  { from: [0, 0.70, 0.63], to: [0, 0.625, 0.80], radius: [0.150, 0.118], flat: 0.88, bone: 'head', blend: 0.07 },
  { from: [0, 0.625, 0.80], to: [0, 0.575, 0.985], radius: [0.108, 0.078], flat: 0.86, bone: 'head', blend: 0.05 },
  { from: [0, 0.572, 0.985], to: [0, 0.568, 1.01], radius: [0.086, 0.084], bone: 'head', blend: 0.014 },
  { from: [0.095, 0.60, 0.65], to: [0.07, 0.57, 0.80], radius: [0.085, 0.055], bone: 'head', blend: 0.05 },
  { from: [-0.095, 0.60, 0.65], to: [-0.07, 0.57, 0.80], radius: [0.085, 0.055], bone: 'head', blend: 0.05 },
  { from: [0.055, 0.735, 0.715], to: [0.05, 0.69, 0.80], radius: [0.035, 0.02], bone: 'head', blend: 0.03 },
  { from: [-0.055, 0.735, 0.715], to: [-0.05, 0.69, 0.80], radius: [0.035, 0.02], bone: 'head', blend: 0.03 },
  { from: [0, 0.545, 0.70], to: [0, 0.487, 0.905], radius: [0.072, 0.046], bone: 'jaw', blend: 0.022 },
  // 前腿
  { mirrored: true, from: [0.115, 0.60, 0.28], to: [0.15, 0.345, 0.265], radius: [0.125, 0.066], bone: 'FrontUpper', blend: 0.09 },
  { mirrored: true, from: [0.15, 0.335, 0.26], to: [0.15, 0.15, 0.30], radius: [0.058, 0.038], bone: 'FrontLower', blend: 0.03 },
  { mirrored: true, from: [0.15, 0.15, 0.30], to: [0.15, 0.06, 0.32], radius: [0.038, 0.04], bone: 'FrontFoot', blend: 0.02 },
  // 後腿
  { mirrored: true, from: [0.10, 0.60, -0.42], to: [0.15, 0.39, -0.34], radius: [0.165, 0.088], bone: 'HindUpper', blend: 0.1 },
  { mirrored: true, from: [0.15, 0.37, -0.33], to: [0.15, 0.20, -0.50], radius: [0.072, 0.040], bone: 'HindLower', blend: 0.03 },
  { mirrored: true, from: [0.15, 0.20, -0.50], to: [0.15, 0.06, -0.46], radius: [0.040, 0.038], bone: 'HindFoot', blend: 0.02 },
];

const COAT = {
  back: new THREE.Color('#3a4958'),
  flank: new THREE.Color('#8c9ba8'),
  belly: new THREE.Color('#c9bfa8'),
  leg: new THREE.Color('#34373d'),
  nose: new THREE.Color('#c08f88'),
  cheek: new THREE.Color('#b4bfc6'),
  pigletBrown: new THREE.Color('#9a7448'),
  pigletStripe: new THREE.Color('#dcc08d'),
};

function paintAdult(color, { x, y, z }, [, up]) {
  color.copy(COAT.flank)
    .lerp(COAT.back, smoothstep(0.05, 0.85, up) * smoothstep(0.5, 0.75, y))
    .lerp(COAT.belly, smoothstep(-0.15, -0.8, up) * smoothstep(0.3, 0.45, y))
    .lerp(COAT.cheek, smoothstep(0.07, 0.12, Math.abs(x)) * smoothstep(0.6, 0.72, z) * 0.7);
}

function paintPiglet(color, { x, y, z }, [, up]) {
  const stripes = smoothstep(0.1, 0.5, Math.sin(Math.atan2(x, y - 0.55) * 9 + 0.4));
  color.copy(COAT.pigletBrown)
    .lerp(COAT.pigletStripe, stripes * smoothstep(-0.4, 0.3, up + 0.35) * smoothstep(0.68, 0.5, z))
    .lerp(COAT.pigletStripe, smoothstep(-0.2, -0.8, up) * 0.6);
}

function painterFor(young) {
  const paintCoat = young ? paintPiglet : paintAdult;
  return (color, at, normal) => {
    paintCoat(color, at, normal);
    color.lerp(COAT.leg, smoothstep(0.34, 0.16, at.y) * (young ? 0.5 : 0.9));
    color.lerp(COAT.nose, smoothstep(1.035, 1.055, at.z));
    const mottle = hash(Math.floor(at.x * 9), Math.floor(at.y * 9), Math.floor(at.z * 14));
    color.multiplyScalar(0.88 + 0.18 * mottle);
  };
}

const HOOF = '#17181b';
const HORN = '#f2e8d2';

function buildHooves(attach, detailed) {
  for (const [leg, { toe }] of Object.entries(LEGS)) {
    for (const [side, sign] of SIDES) {
      for (const half of detailed ? [-1, 1] : [0]) {
        const hoof = new THREE.CylinderGeometry(0.022, 0.034, 0.07, detailed ? 6 : 5)
          .scale(detailed ? 0.8 : 1.4, 1, 1.35)
          .translate(toe[0] * sign + half * 0.021, 0.035, toe[2] + 0.012);
        attach(hoof, `${leg}Foot${side}`, HOOF);
      }
    }
  }
}

// 獠牙：從下顎往外、往上彎，越尖越細
function buildTusk(sign, detailed) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.050 * sign, 0.525, 0.885),
    new THREE.Vector3(0.105 * sign, 0.535, 0.925),
    new THREE.Vector3(0.140 * sign, 0.605, 0.940),
    new THREE.Vector3(0.118 * sign, 0.705, 0.895),
  ]);
  const rings = detailed ? 5 : 2;
  const sides = detailed ? 5 : 3;
  const tube = new THREE.TubeGeometry(curve, rings, 0.029, sides);
  const position = tube.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / rings;
    const centre = curve.getPointAt(Math.min(1, t));
    const width = 1 - t * 0.82;
    position.setXYZ(
      i,
      lerp(centre.x, position.getX(i), width),
      lerp(centre.y, position.getY(i), width),
      lerp(centre.z, position.getZ(i), width),
    );
  }
  tube.computeVertexNormals();
  return tube;
}

function buildFace(attach, detailed, young) {
  for (const [side, sign] of SIDES) {
    const ear = new THREE.ConeGeometry(0.078, 0.215, detailed ? 7 : 4, 1)
      .scale(1, 1, 0.36).translate(0, 0.095, 0).rotateX(-0.12).rotateZ(-sign * 0.5)
      .translate(sign * 0.095, 0.775, 0.60);
    attach(ear, `ear${side}`, young ? '#8a6540' : '#566a7e');
    if (detailed) {
      attach(new THREE.SphereGeometry(0.018, 8, 6).translate(sign * 0.094, 0.695, 0.775), 'head', '#0b0a0a');
      const nostril = new THREE.SphereGeometry(0.013, 5, 4).scale(0.6, 1.2, 0.5).translate(sign * 0.034, 0.568, 1.092);
      attach(nostril, 'head', '#2a1b1b');
    }
    if (!young) attach(buildTusk(sign, detailed), 'jaw', HORN);
  }
}

function buildTail(attach) {
  attach(new THREE.CylinderGeometry(0.008, 0.014, 0.2, 4).translate(0, -0.1, 0).rotateX(0.35).translate(0, 0.70, -0.63), 'tail', '#2d343d');
  attach(new THREE.ConeGeometry(0.024, 0.07, 4).rotateX(Math.PI + 0.35).translate(0, 0.49, -0.70), 'tail', '#1d2025');
}

// 背脊有多高；鬃毛從這裡長出來
function backHeight(z) {
  if (z > 0.36) return lerp(0.905, 0.845, (z - 0.36) / 0.24);
  if (z > 0.1) return lerp(0.955, 0.925, (0.36 - z) / 0.26);
  return lerp(0.955, 0.822, (0.1 - z) / 0.46);
}

function buildMane(attach, detailed) {
  const tufts = detailed ? 52 : 12;
  const width = detailed ? 0.046 : 0.10;
  for (let i = 0; i < tufts; i++) {
    const t = i / (tufts - 1);
    const z = lerp(0.60, -0.36, t);
    const top = backHeight(z);
    const height = (0.082 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.16)) + 0.03) * (0.75 + 0.5 * hash(i, 2, 3));
    const bone = z > 0.38 ? 'neck' : z > -0.1 ? 'chest' : 'hips';
    const color = i % 4 ? '#1f2b39' : '#4d6277';
    for (const row of detailed ? [-1, 0, 1] : [0]) {
      const x = row * 0.030;
      const tip = [x * 1.7 + (hash(i, row, 7) - 0.5) * 0.03, top + height * (row ? 0.7 : 1), z - 0.12 - 0.06 * hash(i, row, 1)];
      const front = [x, top - 0.045, z + width];
      const back = [x, top - 0.045, z - width];
      for (const corners of [[front, back, tip], [back, front, tip]]) {
        const tuft = new THREE.BufferGeometry();
        tuft.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
        tuft.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => [x * 12, 0.88, -0.1]), 3));
        attach(tuft, bone, color);
      }
    }
  }
}

function buildGeometry({ cell, swell, detailed, young }) {
  const { boneIndex } = createSkeleton(JOINTS);
  const pieces = [sculpt(BODY, { cell, swell, boneIndex, paint: painterFor(young) })];
  const attach = (geometry, bone, color) => pieces.push(attachRigid(geometry, boneIndex[bone], color));
  buildHooves(attach, detailed);
  buildFace(attach, detailed, young);
  buildTail(attach);
  if (!young) buildMane(attach, detailed);
  return mergeSkinned(pieces);
}

let geometries = null;
// 成豬與小豬各一種，共用同一副骨架。粗細只看裝置，不看距離，所以走近不會換模型
export function boarGeometries(simple) {
  geometries ??= {
    adult: buildGeometry({ cell: simple ? 0.055 : 0.042, swell: simple ? 0.006 : 0, detailed: !simple, young: false }),
    young: buildGeometry({ cell: simple ? 0.07 : 0.05, swell: 0.008, detailed: !simple, young: true }),
  };
  return geometries;
}
