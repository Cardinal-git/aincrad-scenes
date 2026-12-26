// 手上拿的東西。做哪一種事就拿哪一樣，見 HELD_IN。
// 五種拿法：hand 右手拿；left 攤在左手上；hang 右手提著、東西自己垂直；span 兩手握著同一根柄；between 兩手之間捧著，永遠擺正。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { STUFF, markStuff } from './stuff.js';
import { SWORDS } from './swords.js';
import { heldGeometry } from './weapons.js';

const { cloth, leather, metal } = STUFF;
const WOOD = '#9a7a56';

function assemble(build) {
  const parts = [];
  const put = (geometry, color, kind = leather) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const tint = new THREE.Color(color);
    const { count } = flat.attributes.position;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([tint.r, tint.g, tint.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(markStuff(flat, kind));
  };
  build(put);
  const merged = new THREE.BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['stuff', 4],
  ]) {
    const total = parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0);
    const values = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      values.set(part.attributes[name].array, offset);
      offset += part.attributes[name].array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  return merged;
}

const rod = (length, radius, sides = 7) => new THREE.CylinderGeometry(radius, radius, length, sides);
const bowl = () =>
  new THREE.LatheGeometry(
    [
      [0.015, 0],
      [0.05, 0.003],
      [0.078, 0.05],
      [0.07, 0.052],
      [0.01, 0.014],
    ].map(([r, h]) => new THREE.Vector2(r, h)),
    12,
  );

// span 的東西沿 +y 擺：0 是右手，往上是左手那一頭再過去
const THINGS = {
  broom: {
    mode: 'span',
    build(put) {
      put(rod(1.35, 0.013).translate(0, 0.28, 0), WOOD);
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * TAU;
        put(
          new THREE.CylinderGeometry(0.006, 0.004, 0.36, 4).rotateX(0.14).translate(0, 1.08, 0.045).rotateY(angle),
          i % 2 ? '#c2a662' : '#a98d4e',
          cloth,
        );
      }
    },
  },
  hoe: {
    mode: 'span',
    build(put) {
      put(rod(1.74, 0.015).translate(0, 0.5, 0), WOOD);
      put(new THREE.BoxGeometry(0.15, 0.012, 0.12).rotateX(0.35).translate(0, 1.35, 0.055), '#8b8d8f', metal);
    },
  },
  rope: {
    mode: 'span',
    build(put) {
      put(rod(0.9, 0.008, 5).translate(0, 0.2, 0), '#b59b6d', cloth);
      for (let i = 0; i < 3; i++)
        put(new THREE.TorusGeometry(0.075 - 0.01 * i, 0.008, 4, 14).rotateX(0.3 * i).translate(0.01 * i, -0.09, 0), '#b59b6d', cloth);
    },
  },
  reins: {
    mode: 'between',
    build(put) {
      for (const side of [-1, 1])
        put(
          rod(1.9, 0.006, 4)
            .rotateX(Math.PI / 2 + 0.05)
            .translate(side * 0.1, 0, 0.95),
          '#3f2c20',
        );
      put(rod(0.24, 0.008, 5).rotateZ(Math.PI / 2), '#3f2c20');
    },
  },
  hammer: {
    mode: 'hand',
    build(put) {
      put(
        rod(0.32, 0.012)
          .rotateX(Math.PI / 2)
          .translate(0, 0, 0.1),
        WOOD,
      );
      put(new THREE.BoxGeometry(0.045, 0.12, 0.045).translate(0, 0, 0.25), '#7d7f80', metal);
    },
  },
  brush: {
    mode: 'hand',
    build(put) {
      put(new THREE.BoxGeometry(0.06, 0.03, 0.16).translate(0, -0.045, 0.02), WOOD);
      put(new THREE.BoxGeometry(0.052, 0.035, 0.15).translate(0, -0.075, 0.02), '#c9b680', cloth);
    },
  },
  ladle: {
    mode: 'hand',
    build(put) {
      put(rod(0.5, 0.008).translate(0, -0.23, 0), '#8f7253');
      put(new THREE.SphereGeometry(0.045, 9, 6, 0, TAU, Math.PI / 2, Math.PI / 2).translate(0, -0.47, 0), '#7a5a3c');
    },
  },
  quill: {
    mode: 'hand',
    build(put) {
      // 羽毛筆：尖端朝前下，羽毛往後上
      put(rod(0.2, 0.0035).rotateX(0.75).translate(0, 0.02, 0), '#d9cfb8');
      put(new THREE.BoxGeometry(0.003, 0.13, 0.034).rotateX(0.75).translate(0, 0.085, 0.055), '#efe9da', cloth);
    },
  },
  // 膝上攤開的小本子，筆擱在頁面上
  notebook: {
    mode: 'between',
    build(put) {
      for (const side of [-1, 1]) {
        put(new THREE.BoxGeometry(0.115, 0.012, 0.17).rotateZ(side * 0.1).translate(side * 0.06, 0.055, 0.05), '#6d4a33');
        put(new THREE.BoxGeometry(0.106, 0.01, 0.158).rotateZ(side * 0.1).translate(side * 0.058, 0.066, 0.05), '#f0e8d4', cloth);
        for (let i = 0; i < 5; i++)
          put(new THREE.BoxGeometry(0.07 - 0.02 * hash(i, side, 252), 0.0012, 0.003).rotateZ(side * 0.1).translate(side * 0.058, 0.0725, -0.004 + i * 0.024), '#8a8074');
      }
      put(rod(0.13, 0.0035, 5).rotateX(1.1).rotateY(0.5).translate(-0.075, 0.1, 0.03), '#5a4632');
    },
  },
  sewing: {
    mode: 'between',
    build(put) {
      const piece = new THREE.PlaneGeometry(0.42, 0.4, 6, 6).rotateX(-Math.PI / 2);
      const position = piece.attributes.position;
      for (let i = 0; i < position.count; i++)
        position.setY(i, -0.9 * position.getX(i) ** 2 - 0.55 * Math.max(0, position.getZ(i)) + 0.012 * hash(i, 251));
      piece.computeVertexNormals();
      put(piece.translate(0, 0.085, 0.06), '#7d5a68', cloth); // 抬高一點，才不會陷進長裙
      put(rod(0.05, 0.0015, 4).rotateZ(1).translate(-0.06, 0.115, 0.08), '#d8d8d8', metal);
    },
  },
  bowl: {
    mode: 'between',
    build(put) {
      put(bowl().translate(0, -0.03, 0.03), '#b9a27c');
      put(new THREE.CylinderGeometry(0.066, 0.066, 0.004, 12).translate(0, 0.012, 0.03), '#9a6f45');
    },
  },
  tray: {
    mode: 'between',
    build(put) {
      put(new THREE.BoxGeometry(0.44, 0.018, 0.3).translate(0, -0.02, 0.06), WOOD);
      for (let i = 0; i < 6; i++)
        put(
          new THREE.SphereGeometry(0.062, 9, 6).scale(1.2, 0.72, 0.85).translate(-0.13 + 0.13 * (i % 3), 0.028, i < 3 ? 0 : 0.12),
          i % 2 ? '#8a5a34' : '#9c6a3e',
          cloth,
        );
    },
  },
  basket: {
    mode: 'between',
    build(put) {
      put(
        new THREE.LatheGeometry(
          [
            [0.02, -0.1],
            [0.13, -0.1],
            [0.17, 0.05],
            [0.155, 0.05],
            [0.12, -0.06],
            [0.02, -0.06],
          ].map(([r, h]) => new THREE.Vector2(r, h)),
          14,
        ).translate(0, 0, 0.08),
        '#a98d5e',
        cloth,
      );
      for (let i = 0; i < 26; i++) {
        const angle = i * 2.4;
        const away = 0.125 * Math.sqrt(i / 26);
        put(
          new THREE.SphereGeometry(0.02, 6, 5)
            .scale(0.8, 0.8, 1.2)
            .rotateY(angle)
            .translate(Math.cos(angle) * away, 0.02 + 0.015 * hash(i, 261), 0.08 + Math.sin(angle) * away),
          i % 3 ? '#8a6235' : '#a5793f',
        );
      }
    },
  },
  herbs: {
    mode: 'between',
    build(put) {
      for (let i = 0; i < 15; i++) {
        const [a, b] = [hash(i, 262) * TAU, 0.1 + 0.42 * hash(i, 263)];
        const stem = new THREE.CylinderGeometry(0.0035, 0.0025, 0.3, 4).translate(0, 0.13, 0).rotateX(b).rotateY(a);
        put(stem, '#7b8350', cloth);
        const leaf = new THREE.SphereGeometry(0.022, 5, 4)
          .scale(0.6, 1.5, 0.25)
          .translate(0, 0.25 - 0.06 * hash(i, 264), 0)
          .rotateX(b)
          .rotateY(a);
        put(leaf, ['#8a9459', '#a08d55', '#6f7d48'][i % 3], cloth);
      }
      put(new THREE.TorusGeometry(0.02, 0.006, 4, 10).rotateX(Math.PI / 2).translate(0, 0.02, 0), '#b59b6d', cloth);
    },
  },
  knife: {
    mode: 'hand',
    build(put) {
      put(
        rod(0.11, 0.011)
          .rotateX(Math.PI / 2)
          .translate(0, 0, 0.0),
        WOOD,
      );
      put(new THREE.BoxGeometry(0.005, 0.028, 0.15).translate(0, -0.002, 0.125), '#a9adae', metal);
    },
  },
  net: {
    mode: 'between',
    build(put) {
      const cell = 0.075;
      const at = (i, k) => {
        const x = (i - 4) * cell;
        const z = (k - 1) * cell;
        const fall = Math.max(0, z - 0.1);
        return new THREE.Vector3(x, 0.02 - 0.5 * x * x - 1.5 * fall ** 1.3 + 0.01 * hash(i, k, 265), 0.05 + z - 0.5 * fall);
      };
      const string = (a, b) => {
        const axis = b.clone().sub(a);
        const piece = new THREE.CylinderGeometry(0.0022, 0.0022, axis.length(), 3, 1, true).translate(0, axis.length() / 2, 0);
        piece.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
        put(piece.translate(a.x, a.y, a.z), '#a89b74', cloth);
      };
      for (let i = 0; i <= 8; i++)
        for (let k = 0; k <= 7; k++) {
          if (i < 8) string(at(i, k), at(i + 1, k));
          if (k < 7) string(at(i, k), at(i, k + 1));
        }
      put(new THREE.BoxGeometry(0.018, 0.004, 0.13).rotateY(0.7).translate(-0.1, 0.05, 0.08), '#c9a981');
    },
  },
  club: {
    mode: 'hand',
    build(put) {
      put(new THREE.CylinderGeometry(0.045, 0.02, 0.62, 7).rotateX(Math.PI / 2).translate(0, 0, 0.24), '#6b5238');
      for (let i = 0; i < 5; i++)
        put(
          new THREE.SphereGeometry(0.018, 5, 4).translate(Math.cos(i * 2.2) * 0.04, Math.sin(i * 2.2) * 0.04, 0.4 + 0.03 * i),
          '#4d3a28',
        );
    },
  },
  // 練習用的木劍
  woodsword: {
    mode: 'hand',
    build(put) {
      const lay = piece => piece.rotateX(0.42);
      put(
        lay(
          rod(0.24, 0.014)
            .rotateX(Math.PI / 2)
            .translate(0, 0, 0.0),
        ),
        '#5b4030',
      );
      put(lay(new THREE.BoxGeometry(0.15, 0.022, 0.026).translate(0, 0, 0.13)), WOOD);
      put(lay(new THREE.BoxGeometry(0.034, 0.013, 0.66).translate(0, 0, 0.47)), '#b8976c');
      put(
        lay(
          new THREE.ConeGeometry(0.019, 0.07, 4)
            .rotateY(Math.PI / 4)
            .rotateX(Math.PI / 2)
            .scale(1, 0.45, 1)
            .translate(0, 0, 0.835),
        ),
        '#b8976c',
      );
    },
  },
  // 鐘繩：從手上斜斜拉到前上方的鐘，手下面垂一小段
  bellrope: {
    mode: 'between',
    build(put) {
      put(rod(3.45, 0.012, 5).translate(0, 1.725, 0).rotateX(0.74), '#b59b6d', cloth);
      put(rod(0.55, 0.012, 5).translate(0, -0.27, 0), '#b59b6d', cloth);
      put(new THREE.SphereGeometry(0.026, 7, 5).translate(0, -0.55, 0), '#a58b5e', cloth);
    },
  },
  // 顧火用的棍子，頭燒黑了
  poker: {
    mode: 'hand',
    build(put) {
      put(
        rod(0.62, 0.01)
          .rotateX(Math.PI / 2 + 0.35)
          .translate(0, -0.1, 0.26),
        WOOD,
      );
      put(
        rod(0.12, 0.012)
          .rotateX(Math.PI / 2 + 0.35)
          .translate(0, -0.21, 0.56),
        '#2c2622',
      );
    },
  },
  // 一疊摺好的布，高到下巴
  cloths: {
    mode: 'between',
    build(put) {
      ['#a79a80', '#7f6a58', '#b7ab90', '#6f7568', '#9c8a6c', '#8a7a86'].forEach((tint, i) =>
        put(
          new THREE.BoxGeometry(0.36 - 0.012 * hash(i, 271), 0.062, 0.26, 3, 1, 3)
            .rotateY(0.07 * (hash(i, 272) - 0.5))
            .translate(0.01 * (hash(i, 273) - 0.5), -0.04 + 0.064 * i, 0.1),
          tint,
          cloth,
        ),
      );
    },
  },
  bootbrush: {
    mode: 'between',
    build(put) {
      put(new THREE.CylinderGeometry(0.052, 0.046, 0.2, 10).rotateZ(0.35).translate(0.075, 0.05, 0.06), '#4a3526');
      put(new THREE.SphereGeometry(0.055, 10, 7).scale(0.85, 0.62, 1.9).translate(0.105, -0.062, 0.125), '#4a3526');
      put(new THREE.BoxGeometry(0.075, 0.012, 0.22).translate(0.105, -0.098, 0.115), '#2d211a');
      put(new THREE.BoxGeometry(0.045, 0.03, 0.13).rotateZ(0.5).translate(-0.02, 0.0, 0.1), WOOD);
      put(new THREE.BoxGeometry(0.03, 0.028, 0.12).rotateZ(0.5).translate(0.004, -0.012, 0.1), '#c9b680', cloth);
    },
  },
  spoon: {
    mode: 'between',
    build(put) {
      put(rod(0.13, 0.004, 6).rotateZ(1.2).translate(0.02, 0.03, 0.05), '#d9dcdd', metal);
      put(new THREE.SphereGeometry(0.026, 9, 6).scale(1.4, 0.45, 1).rotateZ(-0.35).translate(-0.055, 0.01, 0.05), '#e4e7e8', metal);
      put(new THREE.PlaneGeometry(0.12, 0.1, 3, 3).rotateX(-1.1).translate(0.02, -0.01, 0.06), '#8f8262', cloth);
    },
  },
  churn: {
    mode: 'between',
    build(put) {
      put(rod(0.5, 0.014).translate(0, 0.02, 0.02), WOOD);
    },
  },
  crook: {
    mode: 'between',
    build(put) {
      put(rod(1.5, 0.014).translate(0, -0.42, 0.02), WOOD);
      put(new THREE.TorusGeometry(0.075, 0.012, 6, 14, Math.PI * 1.25).rotateZ(-0.35).translate(0.07, 0.36, 0.02), WOOD);
    },
  },
  // 右手提著，永遠垂直；中間那一塊比白天的光還亮，夜裡看得到
  lantern: {
    mode: 'hang',
    build(put) {
      put(new THREE.TorusGeometry(0.055, 0.005, 4, 12, Math.PI).translate(0, -0.055, 0), '#3f3b38', metal);
      put(new THREE.ConeGeometry(0.085, 0.06, 6).translate(0, -0.085, 0), '#3f3b38', metal);
      put(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 6).translate(0, -0.19, 0), new THREE.Color('#ffcf7a').multiplyScalar(2.6));
      for (let i = 0; i < 6; i++)
        put(
          rod(0.16, 0.005, 4)
            .translate(0.064, -0.19, 0)
            .rotateY((i / 6) * TAU),
          '#3f3b38',
          metal,
        );
      put(new THREE.CylinderGeometry(0.075, 0.08, 0.025, 6).translate(0, -0.275, 0), '#3f3b38', metal);
    },
  },
  stone: {
    mode: 'between',
    build(put) {
      put(new THREE.BoxGeometry(0.34, 0.2, 0.22, 2, 2, 2).translate(0, 0, 0.05), '#d6d1c4', leather);
    },
  },
};

// 藥水：拇指大的玻璃瓶，裡面是紅的
THINGS.potion = {
  mode: 'hand',
  build(put) {
    put(new THREE.SphereGeometry(0.036, 9, 7).scale(1, 1.1, 1).translate(0, -0.01, 0.02), '#c8453c', metal);
    put(rod(0.045, 0.013).translate(0, 0.045, 0.02), '#d9d2c0', metal);
    put(rod(0.012, 0.018).translate(0, 0.067, 0.02), '#e8e2d2', metal);
  },
};

// 一張野豬皮，攤在左手上：一面是毛，一面是皮，皮上有一道刀口。翻面由外面轉（Held.spin）
THINGS.hide = {
  mode: 'left',
  build(put) {
    const sheet = lift => {
      const flat = new THREE.PlaneGeometry(0.46, 0.34, 10, 8).rotateX(-Math.PI / 2);
      const { position } = flat.attributes;
      for (let i = 0; i < position.count; i++) {
        const [x, z] = [position.getX(i) / 0.23, position.getZ(i) / 0.17];
        const ragged = 1 - 0.27 * x * x * z * z - 0.045 * Math.max(Math.abs(x), Math.abs(z)) ** 6 * (1 + Math.sin(x * 9 + z * 7)); // 四角是圓的，邊上不齊
        position.setXYZ(i, x * 0.23 * ragged, lift - 0.055 * x * x - 0.035 * z * z + 0.006 * Math.sin(x * 6 + z * 4), z * 0.17 * ragged);
      }
      flat.computeVertexNormals();
      return flat;
    };
    put(sheet(0.004), '#4b382a', cloth);
    put(sheet(-0.004).scale(0.97, 1, 0.97), '#c9a27a');
    put(new THREE.BoxGeometry(0.15, 0.003, 0.008).rotateY(0.35).translate(0.02, -0.009, 0.01), '#6d3f2c');
  },
};

// 磨到一半的劍鞘（羅夫）
THINGS.scabbard = {
  mode: 'between',
  build(put) {
    put(new THREE.CylinderGeometry(0.03, 0.021, 0.72, 8).scale(0.6, 1, 1).rotateZ(Math.PI / 2 - 0.12).translate(0.02, 0, 0.03), '#4a3a2e');
    put(new THREE.CylinderGeometry(0.033, 0.033, 0.035, 8).scale(0.66, 1, 1).rotateZ(Math.PI / 2 - 0.12).translate(-0.33, -0.042, 0.03), '#7b7f83', metal);
    put(new THREE.BoxGeometry(0.075, 0.026, 0.045).translate(0.09, 0.035, 0.03), '#8f8b81', cloth);
  },
};

// 拔出來的劍（people/sword-arm.js）：哪一把什麼樣子見 weapons.js，代號見 swords.js
const swordKey = code => `sword-${code}`;
for (const [code, weapon] of Object.entries(SWORDS)) THINGS[swordKey(code)] = { mode: 'hand', geometry: () => heldGeometry(weapon) };

// 哪一種姿勢手上會有什麼
export const HELD_IN = {
  sweep: 'broom',
  hoe: 'hoe',
  tie: 'rope',
  hammer: 'hammer',
  scrub: 'brush',
  scrape: 'brush',
  stir: 'ladle',
  sew: 'sewing',
  whet: 'scabbard',
  holdhide: 'hide',
  sitholdhide: 'hide',
  feelhide: 'hide',
  sitfeelhide: 'hide',
  write: 'quill',
  jot: 'notebook',
  eat: 'bowl',
  carry: 'tray',
  lay: 'stone',
  basket: 'basket',
  drive: 'reins',
  churn: 'churn',
  sniff: 'herbs',
  scale: 'knife',
  mend: 'net',
  crook: 'crook',
  tend: 'poker',
  hug: 'cloths',
  practice: 'woodsword',
  ring: 'bellrope',
  lamp: 'lantern',
  uncork: 'potion',
  drink: 'potion',
  situncork: 'potion',
  sitdrink: 'potion',
};

const geometries = {};
const PALM = [0.022, -0.058, 0.012]; // 掌心，從手腕的骨頭算起

export class Held {
  // body：PersonBody；material：人物共用的材質
  constructor(body, material) {
    Object.assign(this, { body, material });
    this.meshes = {};
    this.current = null;
    this.sword = 'starter'; // 說拿 'sword' 的時候是哪一把
    this.right = new THREE.Vector3();
    this.left = new THREE.Vector3();
    this.axis = new THREE.Vector3();
  }

  show(name) {
    if (this.current?.name === name) return;
    if (this.current) this.current.mesh.visible = false;
    if (!name) {
      this.current = null;
      return;
    }
    const key = name === 'sword' ? swordKey(this.sword) : name;
    const thing = THINGS[key];
    this.meshes[key] ??= this.#make(key, thing);
    this.current = { name, mode: thing.mode, mesh: this.meshes[key] };
    this.current.mesh.visible = true;
  }

  // 換一把劍。正拿在手上的馬上換
  wield(code) {
    this.sword = code;
    if (this.current?.name !== 'sword') return;
    this.show(null);
    this.show('sword');
  }

  #make(name, { build, geometry, mode }) {
    const mesh = new THREE.Mesh(geometry?.() ?? (geometries[name] ??= assemble(build)), this.material);
    mesh.name = `held-${name}`;
    const parent = mode === 'hand' ? this.body.bones.HandR : this.body.mesh;
    if (mode === 'hand') mesh.position.set(-PALM[0], PALM[1], PALM[2]);
    parent.add(mesh);
    return mesh;
  }

  // 身體擺好姿勢之後叫一次
  update() {
    if (!this.current || this.current.mode === 'hand') return;
    const { mesh, mode } = this.current;
    const { bones, mesh: root } = this.body;
    root.updateMatrixWorld(true);
    const palm = (bone, out, side) => root.worldToLocal(bone.localToWorld(out.set(PALM[0] * side, PALM[1], PALM[2])));
    palm(bones.HandR, this.right, -1);
    palm(bones.HandL, this.left, 1);
    if (mode === 'between') {
      mesh.position.addVectors(this.right, this.left).multiplyScalar(0.5);
      return;
    }
    if (mode === 'left') {
      mesh.position.copy(this.left).add(HIDE_AT);
      mesh.rotation.set(0.42 + (this.spin ?? 0), 0, 0);
      return;
    }
    mesh.position.copy(this.right);
    if (mode === 'hang') return;
    mesh.quaternion.setFromUnitVectors(UP, this.axis.subVectors(this.left, this.right).normalize());
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const HIDE_AT = new THREE.Vector3(-0.18, 0.02, 0.03); // 從左手掌心算起
