// 身上穿的、帶的：衣襬、圍裙、披風、帽子、腰帶、背帶、護腕，和腰邊的東西。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, lerp, smoothstep } from '../lib/math.js';
import { drape, wrapBand } from './cloth.js';
import { SIDES } from './skeleton.js';
import { STUFF } from './stuff.js';

const { leather, metal, cloth } = STUFF;

const hemBones = (sx, cz, t) => [
  ['hips', 1 - 0.8 * t],
  ['hemFront', t * Math.max(0, cz) ** 1.5],
  ['hemBack', t * Math.max(0, -cz) ** 1.5],
  [sx > 0 ? 'hemL' : 'hemR', t * Math.abs(sx) ** 1.5],
];

// 垂著的布：衣襬、圍裙、披風
export function hangingClothes(look, boneIndex, fine) {
  const pieces = [];
  const add = options => pieces.push(drape(options, boneIndex));
  const rows = fine ? 6 : 2;
  const { apron, cape } = look;
  const hem = look.hem ?? { color: look.vest ?? look.top, length: 0.13, flare: 0.022 }; // 沒有長衣襬的人，上衣下緣也要蓋住褲頭
  const gap = hem.open ? 0.2 : 0;
  add({
    top: 1.05,
    bottom: 1.05 - hem.length,
    radius: [0.142 * look.build, 0.142 * look.build + (hem.flare ?? 0.07)],
    from: gap,
    to: TAU - gap,
    columns: fine ? 34 : 12,
    rows,
    depth: 1.02,
    wave: 0.05,
    trim: hem.trim,
    fill: hem.color,
    bones: hemBones,
    stuff: hem.leather ? leather : cloth,
  });
  if (apron) {
    // 圍裙要蓋在裙子外面：下緣跟著裙子張開
    const length = apron.length ?? 0.5;
    const covered = Math.min(1, length / hem.length) ** 0.85;
    const reach = 0.142 * look.build + Math.max(0.05, (hem.flare ?? 0.07) * covered) + 0.03;
    const stuff = apron.leather ? leather : cloth;
    add({
      top: 1.065,
      bottom: 1.065 - length,
      radius: [0.158 * look.build, reach],
      from: -0.95,
      to: 0.95,
      columns: fine ? 14 : 6,
      rows,
      depth: 1.07,
      wave: 0.02,
      trim: apron.trim,
      fill: apron.color,
      bones: hemBones,
      stuff,
    });
    add({
      top: 1.37,
      bottom: 1.05,
      radius: [0.152 * look.build, 0.16 * look.build],
      from: -0.62,
      to: 0.62,
      columns: 6,
      rows: 3,
      depth: 1.14,
      fill: apron.color,
      bones: () => [['chest', 1]],
      stuff,
    });
  }
  if (cape) {
    // 從領口順著肩膀斜下去，到腰收進來，下襬再散開。後面最長，兩邊的角往上收圓。
    // 幾道直的褶從肩膀一路下來，凹的地方暗。open：前面從多遠開始
    const shoulder = 0.24;
    const open = cape.open ?? 0.62;
    const stout = Math.max(0, look.build - 1) * 1.15; // 壯的人披肩也要大一圈
    const falls = t => Math.max(0, (t - shoulder) / (1 - shoulder));
    add({
      from: open,
      to: TAU - open,
      columns: fine ? 64 : 15,
      rows: rows + (fine ? 7 : 3),
      trim: cape.trim,
      fill: cape.color,
      profile: (t, angle) => {
        const over = smoothstep(0, shoulder, t);
        const down = falls(t);
        const side = Math.abs(Math.sin(angle));
        const back = Math.max(0, -Math.cos(angle));
        const corner = smoothstep(open + 0.9, open, Math.min(angle, TAU - angle)); // 前面的角
        const drop = down * cape.length;
        const waist = smoothstep(0, 0.36, drop) * 0.052 * (1 - 0.35 * side);
        const flare = 0.115 * smoothstep(0.26, 0.6, drop) + 0.07 * Math.max(0, drop - 0.6); // 要包得住裡面的衣襬
        return [
          lerp(1.496, 1.44 - 0.062 * side ** 2.4, over ** 1.5) - down * (cape.length - 0.1 + 0.1 * back ** 2 - 0.26 * corner),
          lerp(0.066, 0.232, over ** 0.8) * (1 + stout * over) - waist + flare,
          lerp(0.074, 0.182, over ** 0.85) * (1 + stout * 1.3 * over) - waist * 0.35 + flare,
        ];
      },
      pleats: (t, angle) => {
        const down = falls(t) ** 0.7;
        const ridge = (0.5 + 0.5 * Math.sin(angle * 9 + 0.9 * Math.sin(angle * 2.3 + 1))) ** 1.5; // 尖的在外、寬的在裡
        return [1 + 0.21 * down * (ridge - 0.42), 1 + down * (0.62 * ridge - 0.36)];
      },
      bones: (sx, cz, t) => {
        const drop = falls(t) * cape.length;
        const top = smoothstep(0.02, 0.34, drop);
        const low = smoothstep(0.3, 0.62, drop);
        return [
          ['chest', 1 - top],
          ['capeTop', top * (1 - low)],
          ['capeLow', low],
        ];
      },
    });
  }
  return pieces;
}

// 貼著身體的帶子。shapes 是身體的形塊
export function straps(look, shapes, boneIndex, fine) {
  const pieces = [];
  const band = options => pieces.push(wrapBand({ shapes, steps: fine ? 30 : 12, ...options }, boneIndex));
  if (look.belt) band({ centre: [0, 1.035, -0.002], width: 0.042, lift: 0.022, color: look.belt, bone: 'hips' });
  if (look.baldric)
    band({ centre: [0.0, 1.235, -0.005], axis: [0.52, 0.85, 0], width: 0.034, lift: 0.006, color: look.baldric, bone: 'chest' });
  if (look.scarf) {
    for (const [height, tilt, lift] of fine
      ? [
          [1.468, 0.16, 0.021],
          [1.449, 0.02, 0.03],
        ]
      : [[1.46, 0.1, 0.022]]) {
      band({
        centre: [0, height, -0.012],
        axis: [0, 1, tilt],
        width: 0.036,
        lift,
        thick: 0.018,
        color: look.scarf,
        bone: 'neck',
        stuff: cloth,
        steps: fine ? 18 : 9,
      });
    }
  }
  return pieces;
}

export function addHeadwear(look, attach, fine) {
  if (!look.hat) return;
  const { kind, color: tint, band = '#3c2c22' } = look.hat;
  const round = fine ? 22 : 12;
  if (kind === 'straw' || kind === 'brim') {
    const wide = kind === 'straw' ? 0.225 : 0.185;
    const rim = new THREE.LatheGeometry(
      [
        [0.09, 0.012],
        [wide * 0.72, 0.004],
        [wide, -0.016],
        [wide - 0.004, -0.024],
        [0.09, 0.0],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      round,
    );
    attach(rim.rotateX(-0.08).translate(0, 1.734, -0.01), 'head', tint, true, cloth);
    const crown = new THREE.LatheGeometry(
      [
        [0.112, 0],
        [0.108, 0.05],
        [0.094, 0.092],
        [0.06, 0.106],
        [0, 0.1],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      round,
    );
    attach(crown.rotateX(-0.08).translate(0, 1.735, -0.012), 'head', tint, true, cloth);
    attach(
      new THREE.CylinderGeometry(0.1125, 0.1145, 0.024, round, 1, true).rotateX(-0.08).translate(0, 1.75, -0.012),
      'head',
      band,
      true,
      leather,
    );
  } else if (kind === 'cap') {
    attach(
      new THREE.SphereGeometry(0.117, round, 8, 0, TAU, 0, Math.PI * 0.46)
        .scale(1, 0.95, 1.05)
        .rotateX(-0.12)
        .translate(0, 1.69, -0.012),
      'head',
      tint,
      true,
      cloth,
    );
    attach(
      new THREE.TorusGeometry(0.1135, 0.011, 5, round)
        .rotateX(Math.PI / 2 - 0.12)
        .scale(1, 1, 1.05)
        .translate(0, 1.7, -0.012),
      'head',
      band,
      true,
      cloth,
    );
  } else if (kind === 'kerchief') {
    attach(
      new THREE.SphereGeometry(0.1165, round, 9, 0, TAU, 0, Math.PI * 0.56)
        .scale(0.98, 1, 1.04)
        .rotateX(-0.62)
        .translate(0, 1.668, -0.014),
      'head',
      tint,
      true,
      cloth,
    );
    for (const sign of [-1, 1])
      attach(
        new THREE.ConeGeometry(0.026, 0.13, 6)
          .scale(1, 1, 0.4)
          .rotateZ(sign * 0.42)
          .rotateX(0.35)
          .translate(sign * 0.028, 1.535, -0.122),
        'head',
        tint,
        true,
        cloth,
      );
  } else if (kind === 'helmet') {
    attach(
      new THREE.SphereGeometry(0.119, round, 9, 0, TAU, 0, Math.PI * 0.55)
        .scale(0.98, 1.08, 1.05)
        .rotateX(-0.1)
        .translate(0, 1.678, -0.012),
      'head',
      tint,
      true,
      metal,
    );
    attach(new THREE.BoxGeometry(0.016, 0.07, 0.01).translate(0, 1.662, 0.113), 'head', tint, false, metal);
    attach(
      new THREE.TorusGeometry(0.118, 0.008, 6, round).rotateX(Math.PI / 2 - 0.1).translate(0, 1.678, -0.012),
      'head',
      band,
      true,
      metal,
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      attach(
        new THREE.SphereGeometry(0.0055, 5, 4).translate(Math.sin(a) * 0.125, 1.679 + Math.cos(a) * 0.012, Math.cos(a) * 0.125 - 0.012),
        'head',
        '#c0b8a4',
        true,
        metal,
      );
    }
  }
}

const rounded = (w, h, d) => new THREE.SphereGeometry(0.5, 10, 8).scale(w * 1.12, h * 1.12, d * 1.12);

const inSheath = geometry => geometry.rotateX(0.62).rotateZ(0.1).translate(0.185, 0.93, -0.06);
const GEAR = {
  // 空的劍鞘：斜插在腰左後方
  scabbard(attach) {
    const sheath = inSheath;
    attach(
      sheath(new THREE.CylinderGeometry(0.027, 0.018, 0.72, 8).scale(0.62, 1, 1).translate(0, -0.36, 0)),
      'hips',
      '#4c382a',
      true,
      leather,
    );
    for (const at of [-0.03, -0.25])
      attach(
        sheath(new THREE.CylinderGeometry(0.03, 0.029, 0.03, 8).scale(0.66, 1, 1).translate(0, at, 0)),
        'hips',
        '#8f8a7c',
        true,
        metal,
      );
    attach(
      sheath(new THREE.CylinderGeometry(0.022, 0.01, 0.07, 8).scale(0.66, 1, 1).translate(0, -0.71, 0)),
      'hips',
      '#8b8d8f',
      true,
      metal,
    );
  },
  // 初學者的劍：鞘，加上露在外面的護手和握把
  sword(attach) {
    GEAR.scabbard(attach);
    const sheath = inSheath;
    attach(
      sheath(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 7).rotateX(Math.PI / 2).translate(0, 0.018, 0)),
      'hips',
      '#9a9c9d',
      true,
      metal,
    );
    for (const side of [-1, 1])
      attach(sheath(new THREE.SphereGeometry(0.015, 7, 6).translate(0, 0.018, side * 0.085)), 'hips', '#9a9c9d', true, metal);
    attach(sheath(new THREE.CylinderGeometry(0.013, 0.0145, 0.125, 8).translate(0, 0.092, 0)), 'hips', '#2f241d', true, leather);
    attach(sheath(new THREE.SphereGeometry(0.021, 9, 7).translate(0, 0.17, 0)), 'hips', '#9a9c9d', true, metal);
  },
  pouch(attach) {
    const at = geometry => geometry.rotateY(-0.35).translate(-0.128, 0.955, 0.125);
    attach(at(rounded(0.095, 0.105, 0.055)), 'hips', '#6b4c33', true, leather);
    attach(at(rounded(0.1, 0.055, 0.062).translate(0, 0.03, 0.002)), 'hips', '#54391f', true, leather);
    attach(at(new THREE.SphereGeometry(0.008, 6, 5).translate(0, 0.006, 0.034)), 'hips', '#a98f5a', true, metal);
  },
  satchel(attach) {
    const at = geometry => geometry.translate(-0.222, 0.92, -0.02);
    attach(at(rounded(0.085, 0.21, 0.24)), 'hips', '#7a5a3c', true, leather);
    attach(at(rounded(0.092, 0.13, 0.25).translate(0, 0.055, 0)), 'hips', '#694b31', true, leather);
    for (const z of [-0.055, 0.055])
      attach(at(new THREE.BoxGeometry(0.012, 0.13, 0.018).translate(-0.05, 0.01, z)), 'hips', '#4e3826', false, leather);
  },
  // 長槍：立在右手裡。兩臂垂下時會內收，所以先往外斜一點
  spear(attach) {
    const held = geometry => geometry.rotateZ(-0.5).rotateX(0.1).translate(-0.468, 0.93, 0.045);
    attach(held(new THREE.CylinderGeometry(0.014, 0.016, 2.15, 8).translate(0, 0.16, 0)), 'HandR', '#8a6b48', true, leather);
    attach(held(new THREE.CylinderGeometry(0.02, 0.017, 0.09, 8).translate(0, 1.22, 0)), 'HandR', '#7d7f80', true, metal);
    attach(held(new THREE.ConeGeometry(0.032, 0.25, 4).scale(1, 1, 0.4).translate(0, 1.38, 0)), 'HandR', '#b9bbbb', false, metal);
  },
  keys(attach) {
    attach(new THREE.TorusGeometry(0.035, 0.0045, 6, 16).translate(0.15, 0.92, 0.12), 'hips', '#b39a5c', true, metal);
    for (const lean of [-0.3, 0, 0.35]) {
      attach(
        new THREE.CylinderGeometry(0.004, 0.004, 0.07, 5).rotateZ(lean).translate(0.15 + lean * 0.05, 0.86, 0.125),
        'hips',
        '#a58f58',
        true,
        metal,
      );
      attach(
        new THREE.BoxGeometry(0.018, 0.012, 0.004).rotateZ(lean).translate(0.157 + lean * 0.1, 0.832, 0.125),
        'hips',
        '#a58f58',
        false,
        metal,
      );
    }
  },
  // 皮肩甲：兩片疊在左肩
  pauldron(attach) {
    for (const [size, x, y, turn] of [
      [0.092, 0.212, 1.372, -0.95],
      [0.098, 0.186, 1.405, -0.62],
    ]) {
      attach(
        new THREE.SphereGeometry(size, 14, 6, 0, TAU, 0, Math.PI * 0.4)
          .scale(0.86, 0.95, 1.02)
          .rotateZ(turn)
          .translate(x - 0.03, y - 0.045, -0.016),
        'ArmUpperL',
        '#5a4030',
        true,
        leather,
      );
    }
    for (const z of [-0.05, 0.02])
      attach(new THREE.SphereGeometry(0.0075, 6, 5).translate(0.232, 1.432, z), 'ArmUpperL', '#a98f5a', true, metal);
  },
  // 背心前面的繫帶
  lacing(attach) {
    for (let i = 0; i < 4; i++) {
      for (const lean of [-1, 1]) {
        attach(
          new THREE.CylinderGeometry(0.0032, 0.0032, 0.066, 5).rotateZ(lean * 1.02).translate(0, 1.165 + i * 0.043, 0.139 + 0.0006 * i),
          'chest',
          '#cbb992',
          true,
          cloth,
        );
      }
    }
  },
};

export function addAccessories(look, attach, fine) {
  const w = look.build;
  if (look.belt) {
    attach(
      new THREE.TorusGeometry(0.023, 0.0055, 4, 4)
        .rotateZ(Math.PI / 4)
        .scale(1.15, 1, 1)
        .translate(0, 1.035, 0.1565 * w),
      'hips',
      '#b59a5e',
      false,
      metal,
    );
    attach(new THREE.BoxGeometry(0.004, 0.036, 0.006).translate(0.002, 1.035, 0.159 * w), 'hips', '#b59a5e', false, metal);
  }
  if (look.scarf) {
    const tail = (x, length, turn) =>
      new THREE.CylinderGeometry(0.03, 0.036, length, 8, 3)
        .scale(1, 1, 0.32)
        .translate(0, -length / 2, 0)
        .rotateX(-0.1)
        .rotateZ(turn)
        .translate(x, 1.452, 0.1 * w + 0.026);
    attach(tail(0.036, 0.21, 0.1), 'chest', look.scarf, true, cloth);
    if (fine) attach(tail(0.018, 0.14, -0.16), 'chest', look.scarf, true, cloth);
  }
  if (look.cape?.hood) {
    // 放下來的兜帽：頸後一團軟布，中間凹下去
    const hood = new THREE.SphereGeometry(1, fine ? 18 : 9, fine ? 12 : 6);
    const { position } = hood.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const dip = 1 - 0.55 * Math.max(0, y) * smoothstep(0.75, 0.1, Math.hypot(x, z + 0.1));
      const droop = 1 + 0.35 * Math.max(0, -y) * Math.max(0, -z);
      position.setXYZ(i, x * 0.132 * (1 - 0.12 * Math.max(0, -y)), y * 0.078 * dip * droop, z * 0.098);
    }
    hood.computeVertexNormals();
    attach(hood.rotateX(0.42).translate(0, 1.448, -0.108), 'chest', look.cape.color, true, cloth);
  }
  // 靴口翻邊、靴帶、鞋底
  for (const [side, sign] of SIDES) {
    const cuff = new THREE.CylinderGeometry(0.08, 0.075, 0.05, fine ? 14 : 7, 1, true);
    attach(
      cuff.translate(sign * 0.103, look.bootHeight + 0.025, -0.014),
      `LegLower${side}`,
      new THREE.Color(look.boots).multiplyScalar(0.78),
      true,
      leather,
    );
    if (!fine) continue;
    attach(
      new THREE.CylinderGeometry(0.058, 0.058, 0.018, 14, 1, true).scale(1, 1, 1.05).translate(sign * 0.104, 0.135, -0.015),
      `LegLower${side}`,
      new THREE.Color(look.boots).multiplyScalar(0.6),
      true,
      leather,
    );
    const sole = new THREE.CylinderGeometry(0.5, 0.5, 0.016, 16).scale(0.106, 1, 0.212);
    attach(sole.rotateY(sign * 0.05).translate(sign * 0.108, 0.0085, 0.032), `Foot${side}`, '#1f1814', false, leather);
  }
  for (const item of look.gear) GEAR[item](attach);
}

// 四根手指，微微彎著，像隨時要握東西
export function addFingers(look, attach) {
  for (const [side, sign] of SIDES) {
    for (let i = 0; i < 4; i++) {
      const z = 0.045 - i * 0.0165;
      const long = [0.04, 0.045, 0.042, 0.033][i];
      const thick = [0.0092, 0.0098, 0.0094, 0.0082][i];
      const joint = (length, r0, r1) => new THREE.CylinderGeometry(r0, r1, length, 6).translate(0, -length / 2, 0);
      const place = geometry => geometry.rotateZ(sign * 0.4).translate(sign * 0.463, 0.926, z - 0.002);
      attach(place(joint(long, thick, thick * 0.92)), `Hand${side}`, look.skin, true, STUFF.skin);
      const bent = joint(long * 0.86, thick * 0.92, thick * 0.62)
        .rotateZ(-sign * 0.85)
        .translate(0, -long * 0.96, 0);
      attach(place(bent), `Hand${side}`, look.skin, true, STUFF.skin);
    }
  }
}
