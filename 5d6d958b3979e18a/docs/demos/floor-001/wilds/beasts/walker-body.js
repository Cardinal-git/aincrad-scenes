// 會走路的草：外形與動作。一個有斑紋的袋子、一片葉蓋、兩條藤，靠底下一圈根走路。沒有眼睛。
// 面向 +z，單位公尺，高約 1.5。牠想去哪裡是 legs/east-road/walkers.js 的事。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, easeFactor, hash, lerp, smoothstep } from '../lib/math.js';
import { attachRigid, createSkeleton, mergeSkinned, sculpt } from './sculpt.js';

const ROOTS = 7;
const VINE_JOINTS = 5;
const VINE_REACH = 0.2; // 一節多長
const SIDES = [
  ['L', 1],
  ['R', -1],
];

const JOINTS = (() => {
  const joints = {
    base: { parent: null, at: [0, 0.3, 0] },
    stem: { parent: 'base', at: [0, 0.42, 0] },
    sack: { parent: 'stem', at: [0, 0.62, 0.02] },
    lid: { parent: 'sack', at: [0, 1.3, -0.13] },
  };
  for (let i = 0; i < ROOTS; i++) {
    const angle = (i / ROOTS) * TAU;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    joints[`root${i}`] = { parent: 'base', at: [x * 0.1, 0.28, z * 0.1] };
    joints[`tip${i}`] = { parent: `root${i}`, at: [x * 0.3, 0.2, z * 0.3] };
  }
  for (const [side, sign] of SIDES) {
    for (let k = 0; k < VINE_JOINTS; k++) {
      joints[`vine${side}${k}`] = {
        parent: k ? `vine${side}${k - 1}` : 'stem',
        at: [sign * (0.1 + 0.02 * k), 0.58 + k * VINE_REACH, -0.02],
      };
    }
  }
  return joints;
})();

// 每一株的斑紋不一樣
const KINDS = [
  { skin: '#7d9a4a', spots: '#8a3f46', lip: '#b4525a', leaf: '#5f8040' },
  { skin: '#93a35a', spots: '#6d4a78', lip: '#8f5a92', leaf: '#6a8a48' },
  { skin: '#6f8f58', spots: '#9a6a34', lip: '#c08a45', leaf: '#56783c' },
];

const SACK = [
  { from: [0, 0.72, 0.03], to: [0, 0.96, 0.05], radius: [0.17, 0.235], bone: 'sack', blend: 0.09 },
  { from: [0, 1.02, 0.03], to: [0, 1.115, 0.01], radius: [0.205, 0.165], bone: 'sack', blend: 0.08 },
  { from: [0, 0.4, 0], to: [0, 0.62, 0.02], radius: [0.062, 0.085], bone: 'stem', blend: 0.06 },
  { from: [0, 0.27, 0], to: [0, 0.34, 0], radius: [0.13, 0.1], bone: 'base', blend: 0.07 },
];

function buildWalker(simple, kind, blooms) {
  const { boneIndex } = createSkeleton(JOINTS);
  const look = Object.fromEntries(Object.entries(KINDS[kind]).map(([name, value]) => [name, new THREE.Color(value)]));
  const paint = (color, { x, y, z }, [, up]) => {
    const angle = Math.atan2(x, z);
    const spot = smoothstep(
      0.62,
      0.72,
      hash(Math.round(angle * 3.2), Math.round(y * 15), kind + 3) * 0.6 + 0.4 * Math.abs(Math.sin(angle * 4 + y * 19 + kind)),
    );
    color.copy(look.skin).multiplyScalar(0.72 + 0.4 * smoothstep(0.3, 1.2, y));
    if (y > 0.66) color.lerp(look.spots, spot * 0.85);
    color.multiplyScalar(1 - 0.2 * smoothstep(0.1, -0.8, up));
  };
  const pieces = [sculpt(SACK, { cell: simple ? 0.075 : 0.032, swell: simple ? 0.008 : 0, boneIndex, paint })];
  const attach = (geometry, bone, color, isSmooth = true) => {
    const part = attachRigid(geometry, boneIndex[bone], color);
    if (isSmooth) part.setAttribute('normal', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.normal);
    pieces.push(part);
  };
  const round = simple ? 8 : 18;
  // 袋口：一圈翻出來的唇，裡面是黑的
  attach(
    new THREE.TorusGeometry(0.158, 0.03, simple ? 4 : 8, round).rotateX(Math.PI / 2 + 0.22).translate(0, 1.292, 0.01),
    'sack',
    look.lip,
  );
  attach(new THREE.CircleGeometry(0.15, round).rotateX(-Math.PI / 2 + 0.22).translate(0, 1.275, 0.012), 'sack', '#1d1512');
  if (!simple)
    for (let i = 0; i < 11; i++) {
      // 唇邊往裡彎的刺
      const angle = (i / 11) * TAU;
      attach(
        new THREE.ConeGeometry(0.01, 0.07, 4)
          .rotateX(0.9)
          .translate(0, 0.0, -0.145)
          .rotateY(angle)
          .rotateX(0.22)
          .translate(0, 1.3, 0.01),
        'sack',
        '#d9cfa8',
        false,
      );
    }
  // 葉蓋
  const lid = new THREE.CircleGeometry(0.24, simple ? 7 : 16);
  const { position } = lid.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    position.setXYZ(i, x * 0.82, y * 1.15 + 0.23, -1.4 * x * x + 0.35 * y);
  }
  lid.computeVertexNormals();
  for (const flip of [0, 1]) {
    const face = lid.clone();
    if (flip) {
      const index = face.index.array;
      for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
      face.computeVertexNormals();
    }
    attach(face.rotateX(0.95).translate(0, 1.3, -0.13), 'lid', flip ? look.spots : look.leaf);
  }
  // 根：一節粗、一節尖
  for (let i = 0; i < ROOTS; i++) {
    const angle = (i / ROOTS) * TAU;
    const limb = (length, r0, r1, tilt) =>
      new THREE.CylinderGeometry(r1, r0, length, simple ? 4 : 6)
        .translate(0, length / 2, 0)
        .rotateX(tilt)
        .rotateY(angle);
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    attach(limb(0.24, 0.045, 0.034, 1.95).translate(x * 0.1, 0.28, z * 0.1), `root${i}`, '#6f5a3c');
    attach(limb(0.26, 0.034, 0.008, 2.55).translate(x * 0.3, 0.2, z * 0.3), `tip${i}`, '#5b4830');
  }
  // 藤：五節，最後一節是薄薄的刃
  for (const [side, sign] of SIDES) {
    for (let k = 0; k < VINE_JOINTS; k++) {
      const [x, y, z] = [sign * (0.1 + 0.02 * k), 0.58 + k * VINE_REACH, -0.02];
      const isBlade = k === VINE_JOINTS - 1;
      const piece = isBlade
        ? new THREE.ConeGeometry(0.045, 0.34, 4).scale(1, 1, 0.22).translate(0, 0.17, 0)
        : new THREE.CylinderGeometry(
            lerp(0.026, 0.016, (k + 1) / 5),
            lerp(0.03, 0.018, k / 5),
            VINE_REACH * 1.04,
            simple ? 4 : 7,
          ).translate(0, VINE_REACH / 2, 0);
      attach(piece.translate(x, y, z), `vine${side}${k}`, isBlade ? '#b7b487' : look.leaf, !isBlade);
      if (!isBlade && !simple)
        attach(
          new THREE.CircleGeometry(0.055, 6)
            .scale(0.7, 1.5, 1)
            .rotateY(sign * 1.2)
            .rotateX(0.5)
            .translate(x + sign * 0.05, y + 0.12, z),
          `vine${side}${k}`,
          look.leaf,
        );
    }
  }
  if (blooms) {
    // 不到百分之一的那一種：葉蓋旁邊開一朵花
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 6; i++) {
        const petal = new THREE.CircleGeometry(0.085, simple ? 5 : 9)
          .scale(0.62, 1.25, 1)
          .translate(0, 0.095, 0)
          .rotateX(-0.35 - 0.5 * ring)
          .rotateZ((i / 6) * TAU + ring * 0.5);
        for (const face of [petal, petal.clone().rotateY(0)])
          attach(
            face
              .translate(0, 0, 0.012 * ring)
              .rotateX(-0.5)
              .translate(0, 1.6, -0.02),
            'lid',
            ring ? '#f3c9d0' : '#e88fa2',
          );
      }
    }
    attach(new THREE.SphereGeometry(0.036, 8, 6).translate(0, 1.61, 0.01), 'lid', '#ffe39a');
  }
  return mergeSkinned(pieces);
}
const geometries = {};
const walkerGeometry = (simple, kind, blooms) => (geometries[`${simple}${kind}${blooms}`] ??= buildWalker(simple, kind, blooms));

export function createWalkerMaterial() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
}

export class WalkerBody {
  constructor({ simple, material, seed = 0, kind = 0, blooms = false, size = 1 }) {
    const skeleton = createSkeleton(JOINTS);
    this.bones = skeleton.bones;
    this.seed = seed;
    this.size = size;
    this.time = seed * 21;
    this.stride = 0;
    this.pose = { swell: 0, reach: 0, tuck: 0, grip: 0 };
    this.mesh = new THREE.SkinnedMesh(walkerGeometry(simple, kind, blooms), material);
    this.mesh.name = 'walker';
    this.mesh.add(skeleton.root);
    skeleton.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(skeleton.list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    this.mesh.scale.setScalar(size);
    this.mesh.userData.castsWhenNear = true;
  }

  // speed 公尺／秒；mood：calm 慢慢晃、alert 袋子鼓起來、chase 往前撲、recoil 往後縮、rest 收起來、grip 撐住：根抓緊、袋子鼓到最大、蓋子不抖
  update(dt, speed, mood = 'calm') {
    this.time += dt;
    const { bones, pose, time, seed } = this;
    const moods = {
      calm: { swell: 0, reach: 0, tuck: 0 },
      alert: { swell: 1, reach: 0.35, tuck: 0 },
      chase: { swell: 0.6, reach: 1, tuck: 0 },
      recoil: { swell: -0.4, reach: -0.6, tuck: 0.3 },
      rest: { swell: -0.2, reach: 0, tuck: 1 },
      grip: { swell: 2.3, reach: 0.15, tuck: 0, grip: 1 },
    };
    const wanted = moods[mood] ?? moods.calm; // 末刀的停頓叫的是 stand（fight/effects.js）
    for (const key of Object.keys(pose)) pose[key] += ((wanted[key] ?? 0) - pose[key]) * easeFactor(dt, wanted.grip ? 18 : 5);
    this.stride += dt * (0.5 + speed * 1.9);
    const moving = smoothstep(0.02, 0.4, speed);
    const running = smoothstep(2, 5, speed);

    // 根：一圈輪流往前搬
    const step = this.stride * TAU;
    for (let i = 0; i < ROOTS; i++) {
      const angle = (i / ROOTS) * TAU;
      const phase = step + i * ((TAU * 3) / ROOTS);
      const lift = Math.max(0, Math.sin(phase)) * (0.25 + 0.25 * running) * moving - 0.3 * pose.grip; // 抓緊：往下壓
      const push = Math.cos(phase) * (0.18 + 0.22 * running) * moving;
      bones[`root${i}`].rotation.set(push - Math.cos(angle) * lift + 0.04 * Math.sin(time * 0.9 + i), 0, Math.sin(angle) * lift);
      bones[`tip${i}`].rotation.set(-Math.cos(angle) * lift * 0.8, 0, Math.sin(angle) * lift * 0.8);
    }
    const bob = Math.abs(Math.sin(step)) * 0.03 * moving;
    bones.base.position.y = 0.3 + bob - 0.05 * pose.tuck - 0.07 * pose.grip;
    const breathe = Math.sin(time * 1.3 + seed * 5) * (1 - pose.grip);
    bones.stem.rotation.set(
      0.05 * breathe + 0.34 * Math.max(0, pose.reach) * (0.4 + 0.6 * running) - 0.22 * Math.max(0, -pose.reach),
      0,
      0.07 * Math.sin(time * 0.8 + seed) + 0.12 * Math.sin(step) * moving,
    );
    const fat = 1 + 0.05 * breathe + 0.2 * pose.swell;
    bones.sack.scale.set(fat, 1 + 0.04 * pose.swell, fat);
    bones.lid.rotation.x = -0.1 + 0.12 * breathe - 0.75 * Math.max(0, pose.swell) + 0.85 * pose.tuck;
    this.#wave(pose);
    if (this.impact) this.#flinch(this.impact);
  }

  // 挨打：根還抓著地，莖順著刀甩過去，蓋子往後掀（fight/FEEL.md）
  #flinch({ side, force, biting, twist, toss, sink }) {
    if (biting) return;
    this.bones.stem.rotation.z -= side * force * twist;
    this.bones.stem.rotation.x -= force * toss;
    this.bones.lid.rotation.x -= force * toss;
    this.bones.base.position.y -= force * sink;
  }

  // 藤：平常慢慢擺，追人時往前揮
  #wave(pose) {
    const { bones, time, seed } = this;
    for (const [side, sign] of SIDES) {
      const slash = Math.max(0, pose.reach) * Math.sin(time * 7 + (sign > 0 ? 0 : Math.PI));
      for (let k = 0; k < VINE_JOINTS; k++) {
        const sway = Math.sin(time * 1.1 + seed * 7 - k * 0.7 + sign);
        const bone = bones[`vine${side}${k}`];
        bone.rotation.x =
          0.1 + 0.07 * sway + Math.max(0, pose.reach) * 0.26 + 0.24 * slash - 0.12 * Math.max(0, -pose.reach) + 0.28 * pose.tuck;
        bone.rotation.z = -sign * (k === 0 ? 0.75 - 0.3 * pose.tuck : 0.05 + 0.1 * sway - 0.12 * clamp(pose.reach, 0, 1));
      }
    }
  }
}
