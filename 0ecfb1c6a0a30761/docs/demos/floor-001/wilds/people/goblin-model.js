// 地精的頭和身上的東西：圓腦袋、往兩邊橫出去的長耳朵、大鼻子。個子只到人的胸口。
// 用法跟 kobold-model.js 一樣：looks.js 裡寫 beast: 'goblin'。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';
import { frontOf } from '../beasts/sculpt.js';
import { SIDES } from './skeleton.js';
import { STUFF } from './stuff.js';

const { skin, leather, cloth, metal } = STUFF;

export const GOBLIN = {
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
    const cheeks = SIDES.map(([, sign]) => shape([sign * 0.045, 1.592, 0.055], [sign * 0.055, 1.6, 0.075], [0.04, 0.034], 0.03, 1));
    const brows = SIDES.map(([, sign]) => shape([sign * 0.028, 1.688, 0.092], [sign * 0.072, 1.7, 0.066], [0.02, 0.017], 0.02, 1));
    return [
      shape([0, 1.672, -0.03], [0, 1.655, 0.02], [0.122, 0.112], 0.05, 1.0), // 圓腦袋
      shape([0, 1.578, 0.05], [0, 1.565, 0.085], [0.052, 0.038], 0.04, 0.9, look.belly), // 小下巴
      shape([0, 1.652, 0.11], [0, 1.612, 0.178], [0.022, 0.034], 0.02, 1.0, look.nose ?? look.skin), // 往下垂的鼻子
      ...cheeks,
      ...brows,
    ];
  },

  furAt: () => null,

  adorn(look, attach, fine) {
    const sides = fine ? 8 : 5;
    const face = GOBLIN.head(look);
    const [x, y] = [0.05, 1.652];
    const z = frontOf(face, x, y, 0.3);
    for (const [, sign] of SIDES) {
      const ear = (radius, long, color, ahead) =>
        attach(
          new THREE.ConeGeometry(radius, long, sides)
            .scale(1, 1, 0.3)
            .translate(0, long / 2, 0)
            .rotateZ(-sign * 1.32)
            .rotateY(sign * 0.35)
            .translate(sign * 0.1, 1.665, -0.02 + ahead),
          'head',
          color,
          true,
          skin,
        );
      ear(0.058, 0.25, look.skin, 0);
      ear(0.034, 0.18, look.belly, 0.012);
      attach(new THREE.SphereGeometry(0.025, 10, 8).translate(sign * x, y, z - 0.008), 'head', look.eyes ?? '#e8d25a', true, metal);
      attach(new THREE.SphereGeometry(0.011, 8, 6).translate(sign * (x + 0.001), y, z + 0.0115), 'head', '#120e08', true, metal);
    }
    // 破布披肩，邊緣不齊
    const rags = fine ? 20 : 10;
    for (let i = 0; i < rags; i++) {
      const angle = (i / rags) * Math.PI * 2;
      const long = 0.16 + 0.14 * hash(i, 731);
      attach(
        new THREE.BoxGeometry(fine ? 0.055 : 0.09, long, 0.007)
          .translate(0, -long / 2, 0)
          .rotateX(-0.5)
          .rotateY(angle)
          .translate(Math.sin(angle) * 0.115, 1.48, -0.02 + Math.cos(angle) * 0.095),
        'chest',
        [look.rag, '#6f6348', '#57503c'][i % 3] ?? look.rag,
        false,
        cloth,
      );
    }
    // 背後一個比身體還大的袋子
    attach(new THREE.SphereGeometry(0.19, 10, 8).scale(1, 1.2, 0.85).translate(0, 1.2, -0.25), 'chest', '#8a7650', false, cloth);
    attach(new THREE.TorusGeometry(0.06, 0.014, 5, 12).rotateX(1.2).translate(0, 1.43, -0.19), 'chest', '#4b3a2a', true, leather);
  },
};
