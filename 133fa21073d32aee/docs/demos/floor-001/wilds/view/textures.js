// 程式畫的貼圖：可無縫拼接的雜訊、草葉、樹葉。以及石、木、灰泥、屋瓦（Poly Haven，CC0）。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, smoothstep, lerp, TAU } from '../lib/math.js';

const NOISE_SIZE = 256;

// 週期為 cells 的雜訊，左右上下接得起來
function tileableNoise(x, y, cells, salt) {
  const u = (x / NOISE_SIZE) * cells;
  const v = (y / NOISE_SIZE) * cells;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (a, b) => hash(a % cells, b % cells, salt);
  const fx = smoothstep(0, 1, u - i);
  const fy = smoothstep(0, 1, v - j);
  return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy);
}

function layered(x, y, cells, salt, octaves) {
  let sum = 0;
  let total = 0;
  for (let octave = 0; octave < octaves; octave++) {
    const weight = 0.5 ** octave;
    sum += weight * tileableNoise(x, y, cells * 2 ** octave, salt + octave);
    total += weight;
  }
  return sum / total;
}

// 四個通道各是一種粗細，著色器不必每個像素重算雜訊
export function createNoiseTexture() {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const k = (y * NOISE_SIZE + x) * 4;
      data[k] = 255 * layered(x, y, 4, 1, 4);
      data[k + 1] = 255 * layered(x, y, 8, 21, 4);
      data[k + 2] = 255 * layered(x, y, 32, 41, 3);
      data[k + 3] = 255 * tileableNoise(x, y, 128, 61);
    }
  }
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// 畫在畫布上，再把透明處填上 fill 色；縮小之後葉緣才不會有黑邊
function paintCutout(width, height, fill, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  draw(context);
  const source = context.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = ((height - 1 - y) * width + x) * 4;
      const opaque = source[from + 3] > 8;
      for (let channel = 0; channel < 3; channel++) data[to + channel] = opaque ? source[from + channel] : fill[channel];
      data[to + 3] = source[from + 3];
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawBlade(context, baseX, baseY, length, lean, halfWidth, shade) {
  const tipX = baseX + lean;
  const tipY = baseY - length;
  context.fillStyle = `rgb(${shade},0,0)`;
  context.beginPath();
  context.moveTo(baseX - halfWidth, baseY);
  context.quadraticCurveTo(baseX + lean * 0.15 - halfWidth, baseY - length * 0.6, tipX, tipY);
  context.quadraticCurveTo(baseX + lean * 0.15 + halfWidth, baseY - length * 0.55, baseX + halfWidth, baseY);
  context.fill();
}

function drawBlossom(context, x, y, radius) {
  context.fillStyle = 'rgb(235,255,0)';
  for (let petal = 0; petal < 6; petal++) {
    const angle = (petal / 6) * TAU;
    context.beginPath();
    context.ellipse(x + Math.cos(angle) * radius * 0.6, y + Math.sin(angle) * radius * 0.6, radius * 0.55, radius * 0.34, angle, 0, TAU);
    context.fill();
  }
}

// 一片蕨葉，直直畫滿一格：中間一條梗，兩邊的小葉往尖端愈來愈短，葉與葉之間看得穿
function drawFrond(context, x, bottom, length, halfWidth) {
  context.fillStyle = 'rgb(120,0,0)';
  context.beginPath();
  context.moveTo(x - 4, bottom);
  context.lineTo(x, bottom - length);
  context.lineTo(x + 4, bottom);
  context.fill();
  const pairs = 17;
  for (let i = 0; i < pairs; i++) {
    const t = 0.13 + (0.86 * i) / pairs;
    const reach = halfWidth * Math.sin(Math.PI * Math.min(1, 0.3 + 0.71 * t)) ** 0.9;
    for (const side of [-1, 1]) {
      const shade = Math.floor((side < 0 ? 215 : 165) + 40 * hash(i, side, 16));
      context.fillStyle = `rgb(${shade},0,0)`;
      const y = bottom - length * t;
      const tipX = x + side * reach;
      const tipY = y - reach * 0.42;
      context.beginPath();
      context.moveTo(x, y + length * 0.017);
      context.quadraticCurveTo(x + side * reach * 0.5, y + length * 0.012 - reach * 0.1, tipX, tipY);
      context.quadraticCurveTo(x + side * reach * 0.45, y - length * 0.028 - reach * 0.2, x, y - length * 0.013);
      context.fill();
    }
  }
}

// 五格並排：細草叢、寬草叢、抽穗的高草、帶花的草、蕨。R 是明暗，G 是花瓣
export const GRASS_CELLS = 5;
export function createGrassTexture() {
  const cell = 256;
  const height = 256;
  return paintCutout(cell * GRASS_CELLS, height, [120, 0, 0], context => {
    const blades = (index, count, minLength, maxLength, lean, halfWidth) => {
      for (let i = 0; i < count; i++) {
        const x = cell * index + 24 + hash(i, index, 1) * (cell - 48);
        const length = height * lerp(minLength, maxLength, hash(i, index, 2));
        const shade = Math.floor(110 + 145 * hash(i, index, 3));
        drawBlade(context, x, height, length, (hash(i, index, 4) - 0.5) * lean, halfWidth * (0.7 + 0.6 * hash(i, index, 5)), shade);
      }
    };
    blades(0, 26, 0.45, 0.97, 95, 4.6);
    blades(1, 62, 0.35, 0.9, 70, 3.4);
    blades(2, 34, 0.35, 0.75, 60, 1.9);
    for (let i = 0; i < 9; i++) {
      const x = cell * 2 + 34 + hash(i, 7) * (cell - 68);
      const lean = (hash(i, 8) - 0.5) * 46;
      const length = height * (0.8 + 0.16 * hash(i, 9));
      drawBlade(context, x, height, length, lean, 1.3, 190);
      context.fillStyle = 'rgb(255,60,0)';
      context.beginPath();
      context.ellipse(x + lean * 0.9, height - length + 14, 3.2, 17, lean * 0.006, 0, TAU);
      context.fill();
    }
    blades(3, 20, 0.3, 0.62, 80, 4);
    for (let i = 0; i < 6; i++) {
      const x = cell * 3 + 36 + hash(i, 11) * (cell - 72);
      const lean = (hash(i, 12) - 0.5) * 40;
      const length = height * (0.55 + 0.36 * hash(i, 13));
      drawBlade(context, x, height, length, lean, 1.8, 150);
      drawBlossom(context, x + lean, height - length + 6, 15 + 6 * hash(i, 14));
    }
    drawFrond(context, cell * 4.5, height, height * 0.98, cell * 0.44);
  });
}

function drawLeafSpray(context, originX, size) {
  const centre = size / 2;
  context.strokeStyle = '#4a3a29';
  context.lineCap = 'round';
  for (let branch = 0; branch < 7; branch++) {
    const angle = (branch / 7) * TAU + hash(branch, 21);
    const reach = size * (0.26 + 0.16 * hash(branch, 22));
    context.lineWidth = size * 0.012;
    context.beginPath();
    context.moveTo(originX + centre, centre);
    context.quadraticCurveTo(
      originX + centre + Math.cos(angle + 0.4) * reach * 0.5, centre + Math.sin(angle + 0.4) * reach * 0.5,
      originX + centre + Math.cos(angle) * reach, centre + Math.sin(angle) * reach,
    );
    context.stroke();
  }
  // 裡面的葉子先畫、比較暗；外圈後畫、比較亮
  const leaves = 460;
  for (let i = 0; i < leaves; i++) {
    const outward = Math.sqrt((i + hash(i, 23)) / leaves);
    const angle = hash(i, 24) * TAU;
    const radius = outward * size * 0.44 * (0.82 + 0.18 * Math.sin(angle * 5 + 1.3));
    const x = originX + centre + Math.cos(angle) * radius;
    const y = centre + Math.sin(angle) * radius;
    const length = size * (0.026 + 0.018 * hash(i, 25));
    const light = 0.5 + 0.42 * outward + 0.22 * (hash(i, 26) - 0.5);
    const warm = hash(i, 27) * 0.22;
    context.save();
    context.translate(x, y);
    context.rotate(angle + (hash(i, 28) - 0.5) * 1.6);
    context.fillStyle = `rgb(${Math.floor(255 * light * (0.72 + warm))},${Math.floor(255 * light)},${Math.floor(255 * light * 0.55)})`;
    context.beginPath();
    context.moveTo(-length, 0);
    context.quadraticCurveTo(0, -length * 0.75, length, 0);
    context.quadraticCurveTo(0, length * 0.75, -length, 0);
    context.fill();
    context.strokeStyle = 'rgba(255,255,210,.22)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-length * 0.8, 0);
    context.lineTo(length * 0.8, 0);
    context.stroke();
    context.restore();
  }
}

// 垂下來的枝條裙：上緣密不透光，下緣一根根枝尖，長短不一。左右接得起來
function drawNeedleSkirt(context, originX, size) {
  const boughs = 5;
  const pen = (x, y, dx, dy, light, width) => {
    context.strokeStyle = `rgb(${Math.floor(200 * light)},${Math.floor(255 * light)},${Math.floor(170 * light)})`;
    context.lineWidth = width;
    for (const wrap of [-size, 0, size]) {
      context.beginPath();
      context.moveTo(originX + x + wrap, y);
      context.lineTo(originX + x + wrap + dx, y + dy);
      context.stroke();
    }
  };
  context.save();
  context.beginPath();
  context.rect(originX, 0, size, size);
  context.clip();
  context.fillStyle = 'rgb(62,82,54)';
  context.fillRect(originX, 0, size, size * 0.42);
  for (let layer = 0; layer < 2; layer++) {
    for (let k = 0; k < boughs; k++) {
      const middle = ((k + 0.5 * layer + 0.25 * (hash(k, layer, 31) - 0.5)) / boughs) * size;
      const long = size * (layer ? 0.8 + 0.17 * hash(k, 32) : 0.66 + 0.14 * hash(k, 33));
      const wide = (size / boughs) * 0.92;
      for (let i = 0; i < 620; i++) {
        const t = hash(i, k + layer * 9, 34) ** 0.85;
        const side = hash(i, k, 35) < 0.5 ? -1 : 1;
        const open = Math.min(1, 0.35 + t * 2.2) * (1 - Math.max(0, (t - 0.45) / 0.55) ** 1.5);
        const x = middle + side * hash(i, k, 36) * wide * 0.6 * open;
        const light = 0.34 + 0.44 * t + 0.16 * layer + 0.2 * (hash(i, k, 37) - 0.5);
        pen(x, t * long, side * size * 0.03 * open, size * (0.022 + 0.03 * hash(i, k, 38)), light, size * 0.0042);
      }
    }
  }
  context.restore();
}

function drawBark(context, originX, size) {
  context.fillStyle = '#6b6055';
  context.fillRect(originX, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const x = originX + hash(i, 41) * size;
    const y = hash(i, 42) * size;
    context.strokeStyle = hash(i, 43) > 0.45 ? 'rgba(34,24,16,.5)' : 'rgba(190,170,140,.28)';
    context.lineWidth = 1 + 4 * hash(i, 44);
    context.beginPath();
    context.moveTo(x, y);
    context.bezierCurveTo(x + 5, y + 18, x - 5, y + 34, x + 6 * (hash(i, 45) - 0.5), y + 40 + 60 * hash(i, 46));
    context.stroke();
  }
}

// 三格並排：闊葉、針葉、樹皮
export const FOLIAGE_CELLS = { leaf: 0, skirt: 1, bark: 2 };
export function createFoliageTexture() {
  const size = 512;
  const texture = paintCutout(size * 3, size, [96, 120, 62], context => {
    drawLeafSpray(context, 0, size);
    drawNeedleSkirt(context, size, size);
    drawBark(context, size * 2, size);
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 葉子的形狀：葉尖朝上，中間一條脈，左右各幾條
function drawLeafShape(context, { x, y, length, width, angle, light, tone, lobes = 0, vein = 'rgba(255,255,220,.30)' }) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  const steps = 26;
  const outline = side =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const body = Math.sin(Math.PI * t ** 0.72) * (1 + lobes * Math.sin(t * Math.PI * 3.2 + 0.6) * (1 - t));
      return [side * width * body, -t * length];
    });
  const shade = context.createLinearGradient(-width, 0, width, 0);
  const paint = k => `rgb(${tone.map(value => Math.min(255, Math.floor(value * light * k))).join(',')})`;
  shade.addColorStop(0, paint(0.82));
  shade.addColorStop(0.5, paint(0.96));
  shade.addColorStop(0.52, paint(1.08));
  shade.addColorStop(1, paint(1.0));
  context.fillStyle = shade;
  context.beginPath();
  context.moveTo(0, 0);
  for (const [px, py] of outline(-1)) context.lineTo(px, py);
  for (const [px, py] of outline(1).reverse()) context.lineTo(px, py);
  context.fill();
  context.strokeStyle = vein;
  context.lineWidth = Math.max(1, width * 0.07);
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(0, -length * 0.94);
  for (let i = 1; i < 6; i++) {
    const up = -length * (0.1 + 0.14 * i);
    for (const side of [-1, 1]) {
      context.moveTo(0, up);
      context.quadraticCurveTo(side * width * 0.4, up - length * 0.05, side * width * 0.78 * Math.sin(Math.PI * (0.16 + 0.14 * i)), up - length * 0.13);
    }
  }
  context.stroke();
  context.restore();
}

// 村子裡近看的植物，四格並排：一簇小葉、藤、一片菜葉、一朵花。底色偏亮，顏色由用的人染
export const CROP_CELLS = { spray: 0, vine: 1, greens: 2, bloom: 3 };
export const CROP_COUNT = 4;
let crops = null;
export const createCropTexture = () => (crops ??= paintCrops());
function paintCrops() {
  const size = 256;
  const texture = paintCutout(size * CROP_COUNT, size, [150, 178, 110], context => {
    const LEAF = [226, 255, 176];
    // 一簇小葉：外圈亮、裡面暗，看得出一片一片
    for (let i = 0; i < 62; i++) {
      const outward = Math.sqrt((i + 0.5) / 62);
      const angle = i * 2.4 + 0.5 * hash(i, 61);
      const away = outward * size * 0.33;
      const length = size * (0.12 + 0.05 * hash(i, 62));
      drawLeafShape(context, {
        x: size / 2 + Math.cos(angle) * away,
        y: size / 2 + Math.sin(angle) * away,
        length,
        width: length * 0.27,
        angle: angle + Math.PI / 2 + (hash(i, 63) - 0.5) * 0.9,
        light: 0.44 + 0.46 * outward + 0.16 * hash(i, 64),
        tone: LEAF,
      });
    }
    // 藤：一條莖往上，左右交錯掛著有角的葉子
    context.strokeStyle = 'rgb(120,96,66)';
    context.lineWidth = size * 0.014;
    context.beginPath();
    context.moveTo(size * 1.5, size);
    context.bezierCurveTo(size * 1.38, size * 0.7, size * 1.62, size * 0.4, size * 1.5, size * 0.08);
    context.stroke();
    for (let i = 0; i < 19; i++) {
      const up = 0.95 - 0.045 * i;
      const side = i % 2 ? 1 : -1;
      const length = size * (0.21 + 0.06 * hash(i, 65)) * (1 - 0.25 * (i / 19));
      drawLeafShape(context, {
        x: size * (1.5 + 0.045 * Math.sin(up * 7) + side * 0.02),
        y: size * up,
        length,
        width: length * 0.4,
        angle: side * (0.9 + 0.7 * hash(i, 66)),
        light: 0.6 + 0.4 * hash(i, 67),
        tone: LEAF,
        lobes: 0.32,
      });
    }
    // 一片菜葉：寬，邊緣皺，白色的粗脈
    drawLeafShape(context, {
      x: size * 2.5, y: size * 0.99, length: size * 0.97, width: size * 0.44, angle: 0, light: 0.86, tone: [236, 255, 200], lobes: 0.1, vein: 'rgba(255,255,240,.62)',
    });
    for (let i = 0; i < 90; i++) {
      // 邊緣一圈比較深，看得出皺
      const t = hash(i, 68);
      const side = i % 2 ? 1 : -1;
      context.globalCompositeOperation = 'source-atop';
      context.fillStyle = i % 3 ? 'rgba(60,90,30,.16)' : 'rgba(255,255,230,.16)';
      context.beginPath();
      context.ellipse(size * (2.5 + side * 0.42 * Math.sin(Math.PI * t ** 0.72) * (0.55 + 0.45 * hash(i, 69))), size * (0.99 - 0.97 * t), 9, 4, side * 0.8, 0, TAU);
      context.fill();
      context.globalCompositeOperation = 'source-over';
    }
    // 一朵花：六瓣，黃的心
    for (let i = 0; i < 6; i++)
      drawLeafShape(context, {
        x: size * 3.5, y: size / 2, length: size * 0.47, width: size * 0.17, angle: (i / 6) * TAU, light: 0.86 + 0.14 * (i % 2), tone: [255, 255, 255], vein: 'rgba(120,60,60,.18)',
      });
    context.fillStyle = 'rgb(240,196,84)';
    context.beginPath();
    context.arc(size * 3.5, size / 2, size * 0.1, 0, TAU);
    context.fill();
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 主城的貼圖（Poly Haven，CC0）。只讀，不改
const SURFACES = new URL('../../textures/pbr/', import.meta.url);
// 整張圖的平均色。圖真的拿不到時用一格這個顏色代替：牆是素的，但走得進去
const PLAIN = { castle_stone: [135, 120, 94], oak_wood: [94, 42, 24], roof: [90, 51, 29], plaster: [159, 139, 121] };
const TRIES_AGAIN_AFTER = 400; // 毫秒

// 照順序試，第一張拿得到的就用；都沒有就回傳 null，不丟錯
async function firstThatLoads(urls) {
  const loader = new THREE.TextureLoader();
  for (const [turn, url] of urls.entries()) {
    if (turn > 0) await new Promise(resolve => setTimeout(resolve, TRIES_AGAIN_AFTER));
    try {
      return await loader.loadAsync(url);
    } catch { // three 丟出來的是事件，看不出是哪一張
      console.warn(`貼圖沒載到：${url}`);
    }
  }
  return null;
}
// 同一個網址再要一次，瀏覽器可能直接拿記住的「沒有」回答，所以加個尾巴
const twice = url => [url, `${url}?again`];

function plainTexture([r, g, b]) {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

// isFlat：這種材質的法線圖幾乎是平的，不必載。small：手機用的小圖在哪，只有顏色。
// 少了哪一張都不擋開場：小圖換原尺寸，再不行用平均色；凹凸和粗糙的圖沒有就算了
export async function loadSurface(name, { withDetail = true, isFlat = false, small = null, color = '#ffffff', roughness = 0.9 } = {}) {
  const fullSize = suffix => new URL(`${name}_${suffix}.webp`, SURFACES).href;
  const load = async (suffix, isColor) => {
    const urls = isColor && small ? [...twice(small.href), fullSize(suffix)] : twice(fullSize(suffix));
    const texture = (await firstThatLoads(urls)) ?? (isColor ? plainTexture(PLAIN[name]) : null);
    if (!texture) return null;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const [map, normalMap, roughnessMap] = await Promise.all([
    load('diff', true),
    withDetail && !isFlat ? load('nor', false) : null,
    withDetail ? load('rough', false) : null,
  ]);
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, color, roughness });
}
