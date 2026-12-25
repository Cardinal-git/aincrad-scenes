// 山羊：外形和牠會擺的姿勢。腿怎麼走見 quadruped.js。面向 +z，單位公尺，肩高約 0.62。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp, smoothstep } from '../lib/math.js';
import { growCoat } from './coat.js';
import { Quadruped } from './quadruped.js';
import { attachRigid, createSkeleton, frontOf, mergeSkinned, sculpt } from './sculpt.js';

const LEGS = {
  Front: {
    hip: [0.085, 0.5, 0.2],
    knee: [0.088, 0.325, 0.165],
    hock: [0.088, 0.135, 0.195],
    toe: [0.088, 0.02, 0.21],
    parent: 'chest',
    bend: -1,
  },
  Hind: {
    hip: [0.082, 0.53, -0.27],
    knee: [0.095, 0.35, -0.205],
    hock: [0.092, 0.2, -0.335],
    toe: [0.092, 0.02, -0.305],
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
    hips: { parent: null, at: [0, 0.56, -0.25] },
    chest: { parent: 'hips', at: [0, 0.58, 0.06] },
    neck: { parent: 'chest', at: [0, 0.62, 0.27] },
    head: { parent: 'neck', at: [0, 0.8, 0.4] },
    jaw: { parent: 'head', at: [0, 0.745, 0.46] },
    earL: { parent: 'head', at: [0.05, 0.835, 0.385] },
    earR: { parent: 'head', at: [-0.05, 0.835, 0.385] },
    tail: { parent: 'hips', at: [0, 0.63, -0.41] },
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
  { from: [0, 0.535, 0.17], to: [0, 0.515, -0.05], radius: [0.15, 0.165], flat: 0.78, bone: 'chest', blend: 0.08 },
  { from: [0, 0.51, -0.05], to: [0, 0.545, -0.28], radius: [0.17, 0.138], flat: 0.8, bone: 'hips', blend: 0.08 },
  { from: [0, 0.6, 0.15], to: [0, 0.605, -0.33], radius: [0.07, 0.07], flat: 0.7, bone: 'chest', blend: 0.08 },
  { from: [0, 0.6, 0.22], to: [0, 0.78, 0.375], radius: [0.104, 0.064], flat: 0.8, bone: 'neck', blend: 0.07 },
  { from: [0, 0.815, 0.385], to: [0, 0.775, 0.475], radius: [0.064, 0.05], flat: 0.95, bone: 'head', blend: 0.03 },
  { from: [0, 0.772, 0.48], to: [0, 0.725, 0.575], radius: [0.043, 0.032], flat: 0.9, bone: 'head', blend: 0.025 },
  { from: [0, 0.735, 0.46], to: [0, 0.7, 0.555], radius: [0.03, 0.021], bone: 'jaw', blend: 0.012 },
  { mirrored: true, from: [0.07, 0.52, 0.19], to: [0.088, 0.335, 0.167], radius: [0.07, 0.035], bone: 'FrontUpper', blend: 0.05 },
  { mirrored: true, from: [0.088, 0.325, 0.165], to: [0.088, 0.14, 0.195], radius: [0.029, 0.02], bone: 'FrontLower', blend: 0.015 },
  { mirrored: true, from: [0.088, 0.135, 0.195], to: [0.088, 0.05, 0.207], radius: [0.021, 0.02], bone: 'FrontFoot', blend: 0.01 },
  {
    mirrored: true,
    from: [0.065, 0.54, -0.28],
    to: [0.092, 0.37, -0.215],
    radius: [0.092, 0.045],
    flat: 0.75,
    bone: 'HindUpper',
    blend: 0.06,
  },
  { mirrored: true, from: [0.095, 0.35, -0.205], to: [0.092, 0.205, -0.33], radius: [0.036, 0.021], bone: 'HindLower', blend: 0.015 },
  { mirrored: true, from: [0.092, 0.2, -0.335], to: [0.092, 0.05, -0.31], radius: [0.022, 0.02], bone: 'HindFoot', blend: 0.01 },
];

// 花色：全白、褐背白肚、黑白塊；最後一種是綿羊，沒有角和鬍子，毛厚
const COATS = [
  { back: '#e4dccb', belly: '#efe9dc', patch: '#d8ccb6', share: 0 },
  { back: '#8a5f3e', belly: '#d9c7a8', patch: '#5b3f2a', share: 0.35 },
  { back: '#e6e0d2', belly: '#ece6d9', patch: '#3b3532', share: 0.5 },
  { back: '#ded6c4', belly: '#d6ccb8', patch: '#35302c', share: 0, isSheep: true },
].map(({ share, isSheep = false, ...colors }) => ({
  share,
  isSheep,
  ...Object.fromEntries(Object.entries(colors).map(([name, value]) => [name, new THREE.Color(value)])),
}));

// 綿羊：身體的形塊加上一層厚毛
const fleece = shape => (['chest', 'hips'].includes(shape.bone)
  ? { ...shape, radius: shape.radius.map(radius => radius + 0.045) }
  : shape);

function buildGoat(simple, kind) {
  const { boneIndex } = createSkeleton(JOINTS);
  const coat = COATS[kind];
  const paint = (color, { x, y, z }, [, up]) => {
    const blotch = hash(Math.round(x * 6 + 9), Math.round(y * 5), Math.round(z * 5 + 40) + kind);
    color.copy(coat.back).lerp(coat.belly, smoothstep(0.1, -0.7, up));
    if (blotch < coat.share && z < 0.35) color.copy(coat.patch);
    if (coat.isSheep) color.lerp(coat.patch, Math.max(smoothstep(0.37, 0.43, z) * smoothstep(0.70, 0.76, y), smoothstep(0.36, 0.30, y)));
    if (kind === 1)
      color.lerp(coat.patch, smoothstep(0.62, 0.68, y) * (z < 0.3 ? 0.8 : 0)).lerp(coat.patch, smoothstep(0.3, 0.1, y) * 0.7);
    color.multiplyScalar(0.9 + 0.16 * hash(Math.floor(x * 30), Math.floor(y * 30), Math.floor(z * 30)));
  };
  const shapes = coat.isSheep ? BODY.map(fleece) : BODY;
  const body = sculpt(shapes, { cell: simple ? 0.045 : 0.02, swell: simple ? 0.005 : 0, boneIndex, paint });
  const wool = growCoat(body, {
    spacing: simple ? 0.09 : 0.036,
    describe: ({ x, y, z }, up) =>
      z > 0.4 || y < 0.36
        ? null
        : {
            length: coat.isSheep ? 0.05 : 0.055 + 0.03 * smoothstep(0.2, -0.6, up.y),
            width: simple ? 0.022 : 0.011,
            lift: coat.isSheep ? 0.75 : 0.12,
            flow: [x * 0.5, -1, -0.55],
            tint: 1,
          },
  });
  const pieces = [body, wool];
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  const face = BODY.filter(shape => shape.bone === 'head');
  for (const [side, sign] of SIDES) {
    // 角：往後彎的一節節
    let at = new THREE.Vector3(sign * 0.028, 0.862, 0.372);
    const rings = coat.isSheep ? 0 : simple ? 3 : 6;
    for (let i = 0; i < rings; i++) {
      const lean = lerp(0.35, 1.9, i / rings);
      const long = 0.17 / rings;
      const thick = lerp(0.0165, 0.005, i / rings);
      const step = new THREE.Vector3(sign * 0.22, Math.cos(lean), -Math.sin(lean)).normalize();
      const horn = new THREE.CylinderGeometry(thick * 0.86, thick, long * 1.15, simple ? 4 : 7);
      horn.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), step));
      const middle = at.clone().addScaledVector(step, long / 2);
      attach(horn.translate(middle.x, middle.y, middle.z), 'head', i % 2 ? '#8b7d66' : '#786a55');
      at = at.addScaledVector(step, long);
    }
    const ear = new THREE.SphereGeometry(0.03, simple ? 5 : 8, simple ? 4 : 6).scale(1.75, 0.5, 0.75).rotateZ(-sign * 0.35);
    attach(ear.translate(sign * 0.088, 0.828, 0.375), `ear${side}`, coat.isSheep ? coat.patch : coat.back);
    const x = sign * 0.045;
    const y = 0.812;
    const z = frontOf(face, x, y, 0.6);
    attach(new THREE.SphereGeometry(0.0105, 8, 6).scale(0.8, 0.9, 0.8).translate(x, y, z - 0.002), 'head', '#c9a24a');
    attach(
      new THREE.BoxGeometry(0.011, 0.004, 0.004).rotateY(sign * 0.7).translate(x + sign * 0.002, y, z + 0.0065),
      'head',
      '#17120f',
      false,
    ); // 橫的瞳孔
    for (const [leg, hx, hz] of [
      ['Front', 0.088, 0.213],
      ['Hind', 0.092, -0.301],
    ]) {
      attach(
        new THREE.CylinderGeometry(0.021, 0.026, 0.05, simple ? 5 : 8).translate(sign * hx, 0.025, hz),
        `${leg}Foot${side}`,
        '#2c2622',
      );
    }
  }
  if (!coat.isSheep)
    attach(new THREE.ConeGeometry(0.02, 0.1, 5).rotateX(Math.PI).translate(0, 0.645, 0.545), 'jaw', coat.belly); // 鬍子
  attach(new THREE.ConeGeometry(0.03, 0.12, 5).rotateX(-0.9).translate(0, 0.665, -0.435), 'tail', coat.belly);
  attach(new THREE.SphereGeometry(0.014, 6, 5).scale(1.4, 0.8, 1).translate(0, 0.738, 0.603), 'head', '#6b4a44');
  return mergeSkinned(pieces);
}
const geometries = {};
const goatGeometry = (simple, kind) => (geometries[`${simple}${kind}`] ??= buildGoat(simple, kind));

const POSES = {
  stand: { neck: 0.02, head: 0.05 },
  look: { neck: -0.22, head: 0.1, ear: -0.2 },
  graze: { neck: 1.78, head: 0.5, dip: 0.05 },
  lie: { neck: 0.05, head: 0.08, drop: 0.34, fold: 1 },
};
const DESIGN = {
  joints: JOINTS,
  legs: LEGS,
  poses: POSES,
  moves: 'horse', supple: 0.9,
  tuck: { Front: { ahead: 0.05, up: -0.24, toe: -1.6 }, Hind: { ahead: 0.1, up: -0.2, toe: -1.2 } },
};

export class GoatBody extends Quadruped {
  constructor({ simple, material, size = 1, seed = 0, kind = 0 }) {
    super({ geometry: goatGeometry(simple, kind), material, design: DESIGN, size, seed, name: 'goat' });
  }

  smallMotions(poseName) {
    return {
      breath: Math.sin(this.time * 1.8) * 0.005,
      chew: poseName === 'graze' || poseName === 'lie' || Math.sin(this.time * 0.2 + this.seed * 7) > 0.2 ? Math.sin(this.time * 7) : 0,
    };
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const around = poseName === 'graze' ? 0.12 : 0.34;
    const look = Math.sin(time * 0.41 + seed * 9) * around;
    const { nod } = gait;
    bones.neck.rotation.set(pose.neck + nod, look * 0.6, 0);
    bones.head.rotation.set(pose.head - nod * 0.5, look * 0.5, 0);
    bones.jaw.rotation.set(0.05 + 0.05 * motion.chew, 0.1 * motion.chew, 0);
    const twitch = offset => Math.max(0, Math.sin(time * 0.8 + seed * offset) - 0.93) * 5 * Math.sin(time * 26);
    bones.earL.rotation.set(0, 0, twitch(11));
    bones.earR.rotation.set(0, 0, -twitch(4));
    bones.tail.rotation.set(0, 0, Math.sin(time * 5 + seed) * 0.35 * Math.max(0, Math.sin(time * 0.6 + seed)));
  }
}
