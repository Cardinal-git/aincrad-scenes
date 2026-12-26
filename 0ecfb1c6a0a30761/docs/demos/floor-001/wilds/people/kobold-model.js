// 沼地狗頭人的頭和身上的東西。身體用人的骨架，所以走路、坐著、拿東西都照人的姿勢。
// 用法：looks.js 裡寫 beast: 'kobold'，其他欄位照人一樣填。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, smoothstep } from '../lib/math.js';
import { frontOf } from '../beasts/sculpt.js';
import { SIDES } from './skeleton.js';
import { STUFF } from './stuff.js';

const { skin, leather, cloth, metal } = STUFF;

export const KOBOLD = {
  // 長長的口鼻、扁的頭頂、厚下巴
  head(look) {
    const shape = (from, to, radius, blend, flat, color = look.skin) => ({
      from,
      to,
      radius,
      blend,
      flat,
      bone: 'head',
      color,
      stuff: skin,
    });
    return [
      shape([0, 1.655, -0.03], [0, 1.64, 0.03], [0.1, 0.094], 0.05, 0.98),
      shape([0, 1.61, 0.07], [0, 1.578, 0.2], [0.066, 0.043], 0.05, 1.0),
      shape([0, 1.62, 0.12], [0, 1.602, 0.205], [0.034, 0.026], 0.03, 1.1),
      shape([0, 1.552, 0.05], [0, 1.54, 0.172], [0.042, 0.027], 0.02, 1.05, look.belly),
      { mirrored: true, ...shape([0.055, 1.69, 0.045], [0.07, 1.672, 0.075], [0.024, 0.02], 0.025) }, // 眉骨
    ].flatMap(one =>
      one.mirrored
        ? [
            { ...one, mirrored: false },
            { ...one, mirrored: false, from: [-one.from[0], one.from[1], one.from[2]], to: [-one.to[0], one.to[1], one.to[2]] },
          ]
        : [one],
    );
  },

  // 頸子和臉頰的亂毛
  furAt({ y, z }, up) {
    const cheek = smoothstep(0.1, 0.0, z);
    if (cheek <= 0 || up.y > 0.85) return null;
    return { length: 0.03 + 0.05 * cheek * smoothstep(1.7, 1.6, y), width: 0.0085, lift: 0.3, flow: [0, -0.7, -1], tint: 0.92 };
  },

  // 耳朵、眼睛、鼻頭、牙、尾巴、蘆葦披肩、頸上掛的東西
  adorn(look, attach, fine) {
    const sides = fine ? 8 : 5;
    const face = KOBOLD.head(look);
    const x = 0.056;
    const y = 1.657;
    const z = frontOf(face, x, y, 0.3); // 眼睛貼在表面上
    for (const [, sign] of SIDES) {
      const ear = new THREE.ConeGeometry(0.052, 0.2, sides).scale(1, 1, 0.42).translate(0, 0.09, 0);
      attach(
        ear
          .rotateX(-0.35)
          .rotateZ(-sign * 0.62)
          .translate(sign * 0.078, 1.705, -0.035),
        'head',
        look.skin,
        true,
        skin,
      );
      const inner = new THREE.ConeGeometry(0.03, 0.14, sides).scale(1, 1, 0.3).translate(0, 0.075, 0.014);
      attach(
        inner
          .rotateX(-0.35)
          .rotateZ(-sign * 0.62)
          .translate(sign * 0.078, 1.705, -0.028),
        'head',
        '#8f6a58',
        true,
        skin,
      );
      attach(new THREE.SphereGeometry(0.0185, 10, 8).translate(sign * x, y, z - 0.007), 'head', look.eyes ?? '#e0a63a', true, metal);
      attach(
        new THREE.SphereGeometry(0.0085, 8, 6).scale(0.55, 1.35, 0.6).translate(sign * (x + 0.002), y, z + 0.0085),
        'head',
        '#0d0a08',
        true,
        metal,
      );
      for (const [x, z] of [
        [0.03, 0.2],
        [0.036, 0.165],
      ]) {
        attach(
          new THREE.ConeGeometry(0.0062, 0.026, 5).rotateX(Math.PI).translate(sign * x, 1.556, z),
          'head',
          '#ddd2b4',
          true,
          leather,
        );
      }
    }
    attach(new THREE.SphereGeometry(0.02, 9, 7).scale(1.25, 0.8, 0.9).translate(0, 1.6, 0.238), 'head', '#241a16', true, leather);
    // 尾巴：一節節往後垂
    let at = new THREE.Vector3(0, 0.94, -0.11);
    for (let i = 0; i < 5; i++) {
      const next = at.clone().add(new THREE.Vector3(0, -0.075 + 0.022 * i, -0.085));
      const axis = next.clone().sub(at);
      const part = new THREE.CylinderGeometry(0.046 - 0.0085 * (i + 1), 0.046 - 0.0085 * i, axis.length() * 1.15, sides).translate(
        0,
        axis.length() / 2,
        0,
      );
      part.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
      attach(part.translate(at.x, at.y, at.z), 'hemBack', i % 2 ? look.skin : look.belly, true, skin);
      at = next;
    }
    // 蘆葦編的披肩：一圈往下垂的草稈
    const blades = fine ? 46 : 16;
    for (let i = 0; i < blades; i++) {
      const angle = (i / blades) * TAU;
      const long = 0.2 + 0.13 * hash(i, 721);
      const blade = new THREE.BoxGeometry(fine ? 0.017 : 0.045, long, 0.005).translate(0, -long / 2, 0);
      blade
        .rotateX(-0.42 - 0.2 * hash(i, 722))
        .rotateY(angle)
        .translate(Math.sin(angle) * 0.125, 1.47, -0.02 + Math.cos(angle) * 0.1);
      attach(blade, 'chest', ['#8f8a4c', '#a39a58', '#75743f'][i % 3], false, cloth);
    }
    for (const thing of look.wears ?? []) WEARS[thing](attach);
  },
};

const WEARS = {
  // 肩上一捲繩子，尾端一個磨亮的鉤
  hook(attach) {
    for (let i = 0; i < 5; i++) {
      const loop = new THREE.TorusGeometry(0.15 - 0.006 * i, 0.011, 5, 22).scale(0.8, 1.45, 1).rotateY(1.25).rotateZ(0.5);
      attach(loop.translate(0.02, 1.2 + 0.008 * i, 0.012 * i - 0.02), 'chest', '#a5905f', true, cloth);
    }
    attach(new THREE.TorusGeometry(0.035, 0.008, 6, 14, 4.2).translate(-0.15, 0.98, 0.09), 'chest', '#c3c6c8', true, metal);
  },
  // 頸上一串撿來的東西：扣子、小鑰匙、一個戒指
  trinkets(attach) {
    attach(
      new THREE.TorusGeometry(0.1, 0.004, 4, 24).scale(1, 1.25, 1).rotateX(-0.42).translate(0, 1.37, 0.115),
      'chest',
      '#4b3a2a',
      true,
      leather,
    );
    for (const [x, y, color] of [
      [-0.05, 1.275, '#d9c26a'],
      [0, 1.255, '#e4e6e6'],
      [0.05, 1.275, '#b8734a'],
    ]) {
      attach(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 10).rotateX(1.35).translate(x, y, 0.168), 'chest', color, true, metal);
    }
  },
};
