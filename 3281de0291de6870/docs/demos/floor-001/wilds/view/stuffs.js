// 雜物的材料：漆木、鐵、麻布、皮、陶、麻繩、稻草、葉子、石頭、土……每種一張自己畫的小圖，疊成一組。
// 圖只管花紋（中間灰是不變），顏色由每個零件自己決定；第四個通道是高低，拿來做凹凸。
// 每個頂點帶著自己是哪一種（stuff），所以整批東西還是只畫一次。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, hash } from '../lib/math.js';

// 名字 → [第幾層, 粗糙度, 一公尺重複幾次, 凹凸多深]
export const STUFFS = {
  mixed: [0, 0.92, 0.9, 0.5],
  paint: [1, 0.72, 1.1, 0.6],
  iron: [2, 0.46, 2.2, 0.8],
  linen: [3, 1, 7, 0.35],
  leather: [4, 0.62, 2.4, 0.8],
  clay: [5, 0.42, 1.6, 0.4],
  straw: [6, 0.98, 1.5, 1],
  rope: [7, 0.98, 7, 1],
  leaf: [8, 0.8, 2.4, 0.5],
  rock: [9, 0.88, 0.8, 1],
  soil: [10, 1, 0.7, 1],
  bread: [11, 0.85, 3, 0.7],
  fruit: [0, 0.38, 0.5, 0.1],
  glass: [0, 0.16, 0.4, 0],
};

// 只給顏色的零件，照顏色猜是什麼。猜錯的地方在呼叫時寫名字就好
export function guessStuff(color) {
  const { h, s, l } = color.getHSL({});
  if (s > 0.16 && h > 0.19 && h < 0.45 && l < 0.5) return 'leaf';
  if (l < 0.045 || (s < 0.22 && l < 0.1)) return 'iron';
  if (s < 0.17 && l < 0.5) return 'rock';
  if (h > 0.02 && h < 0.075 && s > 0.35 && l < 0.25) return 'clay';
  if (h > 0.1 && h < 0.125 && s > 0.34 && l > 0.2 && l < 0.42) return 'rope';
  if (h > 0.06 && h < 0.14 && s > 0.24 && l < 0.56) return 'paint'; // 沒上漆的木頭
  return 'mixed';
}

// 亂數先算好一格一格存起來，畫一張圖要查幾十萬次
const lattices = new Map();
function cell(x, y, n, salt) {
  const key = salt * 1000 + n;
  let lattice = lattices.get(key);
  if (!lattice) {
    lattice = Float32Array.from({ length: n * n }, (_, i) => hash(i % n, Math.floor(i / n), salt));
    lattices.set(key, lattice);
  }
  return lattice[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
}
// 左右上下接得起來的雜訊，n 格
function noise(u, v, n, salt) {
  const x = u * n;
  const y = v * n;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = (x - i) ** 2 * (3 - 2 * (x - i));
  const fy = (y - j) ** 2 * (3 - 2 * (y - j));
  const top = cell(i, j, n, salt) * (1 - fx) + cell(i + 1, j, n, salt) * fx;
  const low = cell(i, j + 1, n, salt) * (1 - fx) + cell(i + 1, j + 1, n, salt) * fx;
  return top * (1 - fy) + low * fy;
}
const cloudy = (u, v, n, salt) =>
  0.55 * noise(u, v, n, salt) + 0.3 * noise(u, v, n * 2, salt + 1) + 0.15 * noise(u, v, n * 4, salt + 2);

// 每一種：u、v 是 0～1，回傳 [亮度（0.5 不變）, 高低, 偏暖多少]
const PAINT = [
  // 0 什麼都不是的東西：淡淡的不均勻
  (u, v) => [0.38 + 0.24 * cloudy(u, v, 6, 1), cloudy(u, v, 12, 4), 0],
  // 1 上漆的木頭：順著木紋的細縫，幾塊漆掉了露出底下
  (u, v) => {
    const grain = noise(u + 0.02 * noise(u, v, 4, 11), v, 40, 12) * 0.5 + noise(u, v, 80, 13) * 0.2;
    const long = 0.5 * noise(u, v * 0.25, 32, 14) + 0.5 * grain;
    const chipped = cloudy(u, v, 7, 15) > 0.67;
    return chipped ? [0.62 + 0.2 * long, 0.2, 0.25] : [0.42 + 0.14 * long, 0.6 + 0.3 * long, 0];
  },
  // 2 鐵：一鎚一鎚的凹面，幾點鏽
  (u, v) => {
    let near = 1;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const [a, b] = [Math.floor(u * 7) + i, Math.floor(v * 7) + j];
        near = Math.min(near, Math.hypot(u * 7 - a - cell(a, b, 7, 21), v * 7 - b - cell(a, b, 7, 22)));
      }
    const rust = clamp((cloudy(u, v, 9, 23) - 0.6) * 6, 0, 1);
    return [0.36 + 0.3 * near + 0.12 * rust, near, rust * 0.9];
  },
  // 3 麻布：一上一下的織紋，線有粗有細
  (u, v) => {
    const n = 32;
    const [a, b] = [Math.floor(u * n), Math.floor(v * n)];
    const over = (a + b) % 2 === 0;
    const across = Math.sin((over ? u * n - a : v * n - b) * Math.PI);
    const along = Math.sin((over ? v * n - b : u * n - a) * Math.PI);
    const thread = 0.8 + 0.4 * (over ? cell(a, 0, n, 31) : cell(0, b, n, 32));
    const height = across ** 0.5 * (0.6 + 0.4 * along) * thread;
    return [0.26 + 0.26 * height + 0.1 * cloudy(u, v, 5, 33), height, 0];
  },
  // 4 皮：細碎的皺
  (u, v) => {
    const ridge = 1 - Math.abs(2 * cloudy(u, v, 14, 41) - 1);
    const fold = 1 - Math.abs(2 * noise(u, v, 4, 45) - 1);
    return [0.62 - 0.2 * ridge ** 6 - 0.12 * fold ** 8, 1 - ridge ** 4, 0.05];
  },
  // 5 陶：拉胚留下的橫紋，釉的斑點
  (u, v) => {
    const ring = 0.5 + 0.5 * Math.sin(v * TAU * 14 + 1.5 * noise(u, v, 4, 51));
    const speck = noise(u, v, 60, 52) > 0.86 ? -0.14 : 0;
    return [0.45 + 0.07 * ring + 0.1 * cloudy(u, v, 6, 53) + speck, ring, 0.05];
  },
  // 6 稻草：一根一根，長短不齊
  (u, v) => {
    const lane = Math.floor((u + 0.012 * Math.sin(v * TAU * 2)) * 46);
    const shift = cell(lane, 0, 46, 61);
    const end = (((v * 3 + shift * 7) % 1) + 1) % 1;
    const edge = Math.sin(((((u * 46) % 1) + 1) % 1) * Math.PI);
    return [0.24 + 0.34 * cell(lane, Math.floor(v * 3 + shift * 7), 46, 62) + 0.14 * edge - (end < 0.05 ? 0.16 : 0), edge, 0.06];
  },
  // 7 麻繩：斜斜的三股
  (u, v) => {
    const twist = 0.5 + 0.5 * Math.sin((u + v) * TAU * 4);
    return [0.28 + 0.34 * twist + 0.08 * noise(u, v, 40, 71), twist, 0.05];
  },
  // 8 葉子：葉脈和深淺
  (u, v) => {
    const vein = Math.abs(Math.sin((u * 5 + Math.abs(((v * 5) % 1) - 0.5)) * Math.PI));
    return [0.34 + 0.2 * cloudy(u, v, 8, 81) + 0.12 * vein, vein, 0];
  },
  // 9 石頭：粗的斑、細的裂、長地衣的淺塊
  (u, v) => {
    const crack = 1 - Math.abs(2 * cloudy(u, v, 6, 91) - 1);
    const lichen = clamp((cloudy(u, v, 8, 95) - 0.62) * 7, 0, 1);
    return [
      0.34 + 0.26 * cloudy(u, v, 16, 93) - 0.16 * crack ** 14 + 0.14 * lichen,
      0.4 + 0.5 * cloudy(u, v, 16, 93) - 0.6 * crack ** 14,
      -0.12 * lichen,
    ];
  },
  // 10 土：小石子和碎塊
  (u, v) => {
    const clod = cloudy(u, v, 14, 101);
    const pebble = noise(u, v, 36, 104) > 0.8;
    return [0.3 + 0.34 * clod + (pebble ? 0.16 : 0), pebble ? 1 : clod, pebble ? -0.1 : 0.05];
  },
  // 11 麵包皮：焦的地方和裂開的地方
  (u, v) => {
    const burnt = cloudy(u, v, 5, 111);
    const split = 1 - Math.abs(2 * noise(u, v, 6, 114) - 1);
    return [0.62 - 0.34 * burnt + 0.24 * split ** 10, burnt - 0.5 * split ** 10, 0.12];
  },
];

export function createStuffTexture(size) {
  const data = new Uint8Array(size * size * 4 * PAINT.length);
  PAINT.forEach((paint, layer) => {
    let at = layer * size * size * 4;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const [light, height, warm] = paint(x / size, y / size);
        data[at++] = 255 * clamp(light * (1 + 0.35 * warm), 0, 1);
        data[at++] = 255 * clamp(light, 0, 1);
        data[at++] = 255 * clamp(light * (1 - 0.6 * warm), 0, 1);
        data[at++] = 255 * clamp(height, 0, 1);
      }
  });
  const texture = new THREE.DataArrayTexture(data, size, size, PAINT.length);
  Object.assign(texture, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  Object.assign(texture, { generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return texture;
}

// 把凹凸變成法線
export const BUMP_GLSL = /* glsl */ `
vec3 bumped(vec3 n, float height, float depth) {
  vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
  vec3 r1 = cross(up, n), r2 = cross(n, across);
  float area = dot(across, r1);
  vec3 slope = sign(area) * (dFdx(height) * r1 + dFdy(height) * r2) * depth;
  return normalize(abs(area) * n - slope);
}`;

// 地上的東西和人的衣服用同一組
let shared = null;
export const sharedStuffs = isLight => (shared ??= createStuffTexture(isLight ? 128 : 192));

// 衣服：布有織紋、皮有皺，身體兩側一道縫線。restAt、restNormal 是站著不動時的位置和朝向，動起來花紋才不會滑
export const CLOTHING_GLSL = /* glsl */ `
uniform mediump sampler2DArray stuffs;
varying vec3 restAt, restNormal;
vec4 clothing(float layer, float scale) {
  vec3 a = abs(restNormal);
  vec2 at = a.z > max(a.x, a.y) ? restAt.xy : a.x > a.y ? restAt.zy : restAt.xz;
  return texture(stuffs, vec3(at * scale, layer));
}
// 縫線：前後片接起來的地方，一針一針
float seam() {
  float isSide = 1. - smoothstep(.0025, .005, abs(restAt.z));
  float along = abs(restNormal.y) > .6 ? restAt.x : restAt.y;
  return isSide * step(.35, fract(along * 90.));
}`;
// 放在顏色算完之後。fabric：哪個變數記著布（3）或皮（4）
export const dressColour = fabric => /* glsl */ `
if (${fabric} > 2.5) {
  bool isLeather = ${fabric} > 3.5;
  vec4 made = clothing(floor(${fabric} + .5), isLeather ? 5. : 8.);
  diffuseColor.rgb *= mix(vec3(1.), made.rgb * 2.1, .85) * (1. - .4 * seam());
}`;
