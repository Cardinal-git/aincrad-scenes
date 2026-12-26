// 看得到的武器和盾：拿在手上一種樣子，掛在身上一種樣子。名字就是物品的代號（世界包的 items.yaml）。
// 手上的：右手握著，劍身朝 +z、刀口朝 y，和 held.js 的木劍同一種擺法。掛著的：鞘口在原點、往 -y 垂下去。
// 每把遠遠看都要不一樣：長短、寬窄、顏色，先看輪廓再看細節。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU } from '../lib/math.js';
import { STUFF, markStuff } from './stuff.js';

const { cloth, leather, metal, blade: shine } = STUFF; // shine：劍身和要發亮的金屬件
const STEEL = '#c3cad0';
const IRON = '#7b7f83';
const BRASS = '#9c8a55';
const BRONZE = '#e8a23f';
const DARK_BRONZE = '#b06f2b';
const WOOD = '#8a6a48';
const GRIP = 0.42; // 劍在手裡往下偏多少，和 held.js、sword-arm.js 一致

const rod = (length, radius, sides = 8, end = radius) => new THREE.CylinderGeometry(end, radius, length, sides);
const along = geometry => geometry.rotateX(Math.PI / 2); // 直的轉成朝 +z
const ball = radius => new THREE.SphereGeometry(radius, 8, 6);

// 劍身：菱形的截面，從 rings 一圈一圈接到尖端。rings：[離護手多遠, 多寬, 多厚]，最後收成一點
function blade(rings, tip) {
  const corners = rings.map(([z, wide, thick]) => [[0, wide / 2, z], [thick / 2, 0, z], [0, -wide / 2, z], [-thick / 2, 0, z]]);
  const faces = [];
  for (let i = 0; i + 1 < corners.length; i++)
    for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [corners[i][k], corners[i][(k + 1) % 4], corners[i + 1][(k + 1) % 4], corners[i + 1][k]];
      faces.push(a, b, c, a, c, d);
    }
  const last = corners.at(-1);
  for (let k = 0; k < 4; k++) faces.push(last[k], last[(k + 1) % 4], [0, 0, tip]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// 握把、護手、柄頭：手握在原點，劍身從 START 開始
const START = 0.12;
function hilt(put, { grip, guard, pommel = BRASS, wide = 0.19, wraps = 0, wrap, curve = 0, kind = metal }) {
  put(along(rod(0.2, 0.0135)), grip);
  for (let i = 0; i < wraps; i++) put(along(new THREE.TorusGeometry(0.0145, 0.0036, 4, 8).rotateX(Math.PI / 2)).translate(0, 0, -0.075 + (i * 0.15) / (wraps - 1)), wrap, cloth);
  put(ball(0.022).scale(1, 1, 0.8).translate(0, 0, -0.112), pommel, kind);
  put(new THREE.BoxGeometry(0.026, wide * 0.5, 0.026).translate(0, 0, START - 0.012), guard, kind);
  for (const side of [-1, 1])
    put(new THREE.BoxGeometry(0.022, wide * 0.32, 0.02).rotateX(-side * curve).translate(0, side * wide * 0.36, START - 0.012 + curve * wide * 0.12), guard, kind);
}

const shift = (rings, by = START) => rings.map(([z, wide, thick]) => [z + by, wide, thick]);

// 掛著的：鞘和露在外面的柄。long、wide：劍身多長多寬；柄用同一個 hilt，轉成往上
function scabbard(put, { long, wide, thick = 0.024, colour, mouth = BRASS, tip = mouth, rich = false }) {
  put(new THREE.CylinderGeometry(0.5, 0.36, long, 8).scale(thick, 1, wide).translate(0, -long / 2, 0), colour);
  put(new THREE.CylinderGeometry(0.5, 0.5, 0.035, 8).scale(thick * 1.25, 1, wide * 1.12).translate(0, -0.018, 0), mouth, metal);
  put(new THREE.CylinderGeometry(0.4, 0.26, 0.06, 8).scale(thick * 1.2, 1, wide * 1.05).translate(0, -long + 0.02, 0), tip, metal);
  if (!rich) return;
  // 講究的鞘：下面三分之一包金屬，中間兩道箍。披風蓋住上半截，露出來的就是這一段
  put(new THREE.CylinderGeometry(0.44, 0.37, long * 0.3, 8).scale(thick * 1.16, 1, wide * 1.05).translate(0, -long * 0.84, 0), mouth, shine);
  for (const at of [0.3, 0.52]) put(new THREE.CylinderGeometry(0.5, 0.5, 0.022, 8).scale(thick * 1.2, 1, wide * 1.04).translate(0, -long * at, 0), mouth, shine);
}
// +z 轉成 -y：劍插在鞘裡，柄朝上
const upright = put => (geometry, ...rest) => put(geometry.rotateX(Math.PI / 2).translate(0, START, 0), ...rest);

const HILTS = {
  f001_dagger: put => hilt(put, { grip: '#6b4a30', guard: IRON, wide: 0.1, pommel: IRON }),
  starter_sword: put => hilt(put, { grip: '#4d3a2c', guard: BRASS }),
  f001_plain_sword: put => hilt(put, { grip: '#5a4a3a', guard: IRON, pommel: IRON, wraps: 6, wrap: '#c9bfa6', curve: 0.5, wide: 0.2 }),
  f001_bronze_sword: put => hilt(put, { grip: '#7a2f22', guard: BRONZE, pommel: BRONZE, wraps: 4, wrap: DARK_BRONZE, curve: -0.7, wide: 0.19, kind: shine }),
  f001_iron_rapier: put => {
    hilt(put, { grip: '#26282d', guard: STEEL, pommel: STEEL, wide: 0.22, wraps: 5, wrap: '#6d747a' });
    // 護手是一個淺碗加一圈鐵條，手指包在裡面
    put(new THREE.SphereGeometry(0.056, 12, 5, 0, TAU, 0, Math.PI * 0.42).rotateX(-Math.PI / 2).translate(0, 0, 0.128), STEEL, metal);
    put(new THREE.TorusGeometry(0.075, 0.0045, 5, 12, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).translate(0, 0.004, 0.015), STEEL, metal);
  },
};

const HIP = { bone: 'J_Bip_C_Hips', at: [0.178, 1.045, 0.03], turn: [0.62, 0, 0.07] }; // 左腰，貼著披風裡面
const BACK = { bone: 'J_Bip_C_UpperChest', at: [0, 1.2, -0.235], turn: [0.06, 0, -0.5] }; // 斜背，在披風外面

export const WEAPONS = {
  f001_dagger: {
    name: '短劍',
    held(put) {
      HILTS.f001_dagger(put);
      put(blade(shift([[0, 0.036, 0.009], [0.17, 0.034, 0.008]]), 0.27 + START), STEEL, shine);
    },
    sheath: { long: 0.27, wide: 0.046, colour: '#7a5638', mouth: IRON },
    on: { bone: 'J_Bip_C_Hips', at: [0.1, 1.04, -0.15], turn: [0.1, 0, 1.2] }, // 橫在後腰
  },
  starter_sword: {
    name: '起始的單手劍',
    held(put) {
      HILTS.starter_sword(put);
      put(blade(shift([[0, 0.042, 0.011], [0.64, 0.036, 0.009]]), 0.74 + START), STEEL, shine);
    },
    sheath: { long: 0.72, wide: 0.046, colour: '#4d3426' },
    on: HIP,
  },
  f001_plain_sword: {
    name: '單手直劍',
    held(put) {
      HILTS.f001_plain_sword(put);
      put(blade(shift([[0, 0.052, 0.012], [0.3, 0.049, 0.011], [0.66, 0.044, 0.009]]), 0.75 + START), '#aab1b6', shine);
      put(new THREE.BoxGeometry(0.0135, 0.011, 0.46).translate(0, 0, START + 0.25), '#81888d', metal); // 血槽
    },
    sheath: { long: 0.73, wide: 0.058, colour: '#3f4a42', mouth: IRON },
    on: HIP,
  },
  f001_iron_rapier: {
    name: '鐵細劍',
    held(put) {
      HILTS.f001_iron_rapier(put);
      put(blade(shift([[0, 0.02, 0.014], [0.7, 0.014, 0.01]]), 0.93 + START), '#d9e0e5', shine);
    },
    sheath: { long: 0.9, wide: 0.026, thick: 0.02, colour: '#23262c', mouth: STEEL },
    on: { ...HIP, turn: [0.74, 0, 0.07] }, // 比較長，斜一點才不會拖地
  },
  f001_bronze_sword: {
    name: '青銅劍',
    held(put) {
      HILTS.f001_bronze_sword(put);
      // 葉子形：中間收、前面寬。整把是金紅色，遠遠就認得出來
      put(blade(shift([[0, 0.05, 0.014], [0.2, 0.04, 0.013], [0.42, 0.064, 0.012], [0.54, 0.058, 0.011]]), 0.7 + START), BRONZE, shine);
      put(new THREE.BoxGeometry(0.0165, 0.008, 0.5).translate(0, 0, START + 0.26), DARK_BRONZE, shine);
    },
    sheath: { long: 0.68, wide: 0.07, thick: 0.03, colour: '#7a3324', mouth: BRONZE, rich: true },
    on: HIP,
  },
  f001_long_spear: {
    name: '長槍',
    held(put) {
      spear(put, 0);
    },
    worn: put => spear((geometry, ...rest) => put(geometry.rotateX(-Math.PI / 2), ...rest), -0.28), // 槍頭朝上
    on: BACK,
  },
};

function spear(put, from) {
  const middle = 0.26 + from;
  put(along(rod(1.86, 0.0155, 8, 0.0145)).translate(0, 0, middle), WOOD);
  for (let i = 0; i < 5; i++) put(along(new THREE.TorusGeometry(0.0165, 0.0045, 4, 8).rotateX(Math.PI / 2)).translate(0, 0, middle - 0.34 + i * 0.045), '#5b4030');
  put(along(rod(0.12, 0.02, 8, 0.013)).translate(0, 0, middle + 0.95), IRON, metal);
  put(blade([[middle + 0.99, 0.022, 0.014], [middle + 1.07, 0.062, 0.013]], middle + 1.27), STEEL, shine);
  for (let i = 0; i < 4; i++) put(new THREE.ConeGeometry(0.009, 0.11, 4).rotateX(Math.PI / 2 + 0.25).rotateZ((i * TAU) / 4 + 0.4).translate(Math.cos(i * 1.57) * 0.014, Math.sin(i * 1.57) * 0.014, middle + 0.86), '#a5483c', cloth); // 槍頭下面綁的紅布
  put(along(rod(0.05, 0.014, 8, 0.019)).translate(0, 0, middle - 0.94), IRON, metal);
}

// 盾：面朝 +z。拿著的時候扣在左前臂上，不用的時候背在背上
function shield(put, { radius, boards, rim, bands = false }) {
  // 五塊木板拼成圓的，每一塊兩頭都照著圓邊鋸
  const count = 5;
  for (let i = 0; i < count; i++) {
    const [left, right] = [i, i + 1].map(k => radius * (-1 + (2 * k) / count));
    const edge = [0, 0.33, 0.67, 1].map(t => {
      const x = left + (right - left) * t;
      return [x, Math.sqrt(Math.max(0, radius ** 2 - x ** 2))];
    });
    const board = new THREE.Shape([...edge, ...edge.map(([x, y]) => [x, -y]).reverse()].map(([x, y]) => new THREE.Vector2(x * 0.996, y)));
    put(new THREE.ExtrudeGeometry(board, { depth: 0.018, bevelEnabled: false }).translate(0, 0, -0.012 - 0.003 * (i % 2)), boards[i % boards.length]);
  }
  put(new THREE.TorusGeometry(radius, 0.0125, 6, 26), rim, metal);
  put(new THREE.SphereGeometry(radius * 0.26, 12, 5, 0, TAU, 0, Math.PI * 0.42).rotateX(Math.PI / 2).translate(0, 0, -0.012), rim, metal);
  if (bands) for (const y of [-0.42, 0.42]) put(new THREE.BoxGeometry(radius * 1.78, 0.028, 0.012).translate(0, y * radius, 0.012), rim, metal);
}
export const SHIELDS = {
  f001_round_shield: { name: '小圓盾', build: put => shield(put, { radius: 0.215, boards: ['#8a6a48', '#7d5f40', '#92724e'], rim: IRON }) },
  f001_thick_shield: { name: '厚圓盾', build: put => shield(put, { radius: 0.285, boards: ['#5f4a35', '#6a533b', '#574330'], rim: '#5d6165', bands: true }) },
};
export const SHIELD_ON = {
  arm: { bone: 'J_Bip_L_LowerArm', off: [0.12, 0.088, 0], turn: [-Math.PI / 2, 0, 0] }, // 骨架平舉手的時候，手背朝上：盾面跟著朝上
  back: { bone: 'J_Bip_C_UpperChest', at: [0, 1.22, -0.245], turn: [-0.06, Math.PI, 0] },
};

const made = new Map();
function assemble(key, build, lay) {
  if (made.has(key)) return made.get(key);
  const parts = [];
  build((geometry, colour, kind = leather) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const { r, g, b } = new THREE.Color(colour);
    const { count } = flat.attributes.position;
    flat.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]), 3));
    parts.push(markStuff(lay ? flat.rotateX(GRIP) : flat, kind));
  });
  const whole = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['stuff', 4]]) {
    const values = new Float32Array(parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0));
    let at = 0;
    for (const part of parts) {
      values.set(part.attributes[name].array, at);
      at += part.attributes[name].array.length;
    }
    whole.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  made.set(key, whole);
  return whole;
}

// 外面用的三個：同一把只做一次
export const heldGeometry = id => assemble(`held ${id}`, WEAPONS[id].held, true);
// 掛在身上的：整把、只有鞘、只有柄。拔劍時藏柄留鞘，就用後面兩個疊在一起
const sheathOf = id => put => scabbard(put, WEAPONS[id].sheath);
const hiltOf = id => put => HILTS[id](upright(put));
export const wornGeometry = id =>
  assemble(`worn ${id}`, WEAPONS[id].worn ?? (put => {
    sheathOf(id)(put);
    hiltOf(id)(put);
  }));
export const sheathGeometry = id => WEAPONS[id].sheath && assemble(`sheath ${id}`, sheathOf(id)); // 長槍沒有鞘
export const hiltGeometry = id => WEAPONS[id].sheath && assemble(`hilt ${id}`, hiltOf(id));
export const shieldGeometry = id => assemble(`shield ${id}`, SHIELDS[id].build);

// 把 on（bone、at、turn：站著時身體的公尺和弧度；off 是從那根骨頭算起）換成那根骨頭自己的位置。rest：limbs.rest 那根骨頭站著時的 { at, turn }
export function hangOn(mesh, { at, off, turn }, rest) {
  const back = rest.turn.clone().invert();
  mesh.quaternion.copy(back.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn))));
  mesh.position.copy((off ? new THREE.Vector3(...off) : new THREE.Vector3(...at).sub(rest.at)).applyQuaternion(back));
  return mesh;
}
