// 迷宮塔。遠看先讀到外輪廓：下粗上細的牆，一路升到頂板裡，在幾個大層向外撐開。
// 近看的窗框、背光的券頂、砌縫與水漬畫在同一張圖，避免幾百個小窗各畫一次。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { TOWER } from '../terrain/land.js';

export function galleryMap() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const c = sheet.getContext('2d');
  c.fillStyle = '#9b978d';
  c.fillRect(0, 0, 1024, 1024);
  for (let j = 0; j < 64; j++) {
    for (let i = -1; i < 32; i++) {
      const x = i * 32 + 16 * (j % 2);
      c.fillStyle = `hsl(39 6% ${73 + 19 * hash(i, j, 33)}%)`;
      c.fillRect(x, j * 16, 31, 15);
    }
  }
  const arch = (x, bottom, w, h, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - w, bottom);
    c.lineTo(x - w, bottom - h + w * 1.6);
    c.quadraticCurveTo(x - w, bottom - h + w * 0.68, x, bottom - h);
    c.quadraticCurveTo(x + w, bottom - h + w * 0.68, x + w, bottom - h + w * 1.6);
    c.lineTo(x + w, bottom);
    c.fill();
  };
  for (let row = 0; row < 4; row++) {
    const top = row * 256;
    const shade = c.createLinearGradient(0, top, 0, top + 255);
    shade.addColorStop(0, '#191827bf');
    shade.addColorStop(0.29, '#3b455214');
    shade.addColorStop(1, '#50506144');
    c.fillStyle = shade;
    c.fillRect(0, top, 1024, 256);
    for (let i = 0; i < 8; i++) {
      const x = 64 + 128 * i;
      const sill = top + 198;
      arch(x, sill, 44, 155, '#82848b');
      arch(x, sill, 39, 148, '#ede1c6');
      arch(x, sill, 32, 138, '#686872');
      for (const dx of [-14, 14]) {
        arch(x + dx, sill, 12, 104, '#161928');
        arch(x + dx + 2, sill, 9, 97, '#373e4a');
      }
      arch(x, sill - 101, 7, 23, '#24293a');
      c.fillStyle = '#555861';
      c.fillRect(x - 47, sill, 94, 10);
      c.fillStyle = '#f8edcf';
      c.fillRect(x - 47, sill, 94, 4);
    }
    for (let i = 0; i < 220; i++) {
      c.fillStyle = i % 5 ? '#55452818' : '#d4d5b425';
      c.fillRect(1024 * hash(i, row, 71), top, 1 + 6 * hash(i, row, 72), 190 * hash(i, row, 73));
    }
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

export function buildTower(lamps, distant = false) {
  const { height, radius } = TOWER;
  const positions = [],
    uvs = [],
    colors = [];
  const strip = (a, b, c, d, u, v, width, rise, shade) => {
    positions.push(...a, ...b, ...d, ...b, ...c, ...d);
    uvs.push(u, v, u + width, v, u, v + rise, u + width, v, u + width, v + rise, u, v + rise);
    for (let k = 0; k < 6; k++) colors.push(shade * 1.05, shade * 0.97, shade * 0.88);
  };
  const rim = (r, h, angle) => [r * Math.sin(angle), h, r * Math.cos(angle)];
  const levels = [0, 72, 123, 174, 234, 279, 324, 372, height + 9];
  // 塔路上保留原券廊；隔著好幾公里，細線會縮成一個像素，改用大退臺。
  const reach = distant ? [radius, 144, 134, 100, 96, 66, 62, 39, 31] : [radius, 143, 133, 128, 111, 106, 99, 94, 113];
  for (let j = 0; j < levels.length - 1; j++) {
    const lower = levels[j],
      upper = levels[j + 1];
    const r = reach[j],
      next = reach[j + 1];
    const overhang = distant ? [24, 9, 44, 9, 41, 8, 30, 0][j] : 0;
    const ledge = distant && overhang > 10 ? 23 : 9;
    const lip = next + (distant ? overhang : j === 0 || j === 3 || j === 6 ? 14 : 6);
    const profile = [
      [r, lower],
      [next, upper - ledge],
      [lip, upper - (ledge * 4) / 9],
      [lip, upper],
      [next, upper],
    ];
    for (let i = 0; i < 24; i++) {
      const angle = (TAU * i) / 24,
        end = (TAU * (i + 1)) / 24;
      const light = 0.65 + 0.24 * Math.sin(angle + 0.56);
      for (let k = 0; k < 3; k++) {
        const a = profile[k],
          b = profile[k + 1];
        strip(
          rim(...a, angle),
          rim(...a, end),
          rim(...b, end),
          rim(...b, angle),
          i / 4,
          k ? 0.013 : j / 4,
          0.25,
          k ? 0.027 : 0.25,
          light * [1, 0.38, 1.42, 1.12][k],
        );
      }
      // 扶壁側面比正面暗，連到樓上的簷底。
      // 每面兩扇雙聯窗，從同一段斜牆內插燈片，不把燈埋進牆裡。
      if (j && (i % 5 === j % 5 || (i === 23 && j % 2 === 1))) {
        const axis = angle + TAU / 48;
        const t = i % 3 === 0 ? 0.75 : i % 3 === 2 ? 0.25 : hash(i, j, 89) < 0.5 ? 0.25 : 0.75;
        const pane = (u, v) => {
          const h = lower + v * (upper - lower - ledge);
          const radius = r + (next - r) * v;
          const a = new THREE.Vector3(...rim(radius, h, angle));
          const b = new THREE.Vector3(...rim(radius, h, end));
          return a.lerp(b, u).add(new THREE.Vector3(Math.sin(axis), 0, Math.cos(axis)).multiplyScalar(0.23));
        };
        for (const side of [-1, 1]) {
          const x = t + (side * 14) / 256;
          const points = [
            [-9, 60],
            [9, 60],
            [9, 133],
            [0, 154],
            [-9, 133],
          ].map(([u, v]) => pane(x + u / 256, v / 256));
          const glass = new THREE.BufferGeometry().setFromPoints(points);
          glass.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]);
          lamps.add(glass.translate(TOWER.x, 0, -TOWER.y), 'glow', side > 0 ? '#ffce7e' : '#ffe5a3', 0);
        }
      }
      if (distant && j === 7) {
        // 底板只投影天空；在 420 m 高處以倒階承盤和八支肋梁交代接點。
        const crown = [
          [35, 388],
          [39, 403],
          [49, 412],
          [75, 418],
          [102, 421],
        ];
        for (let k = 1; k < crown.length; k++) {
          const a = crown[k - 1],
            b = crown[k];
          strip(
            rim(...a, angle),
            rim(...a, end),
            rim(...b, end),
            rim(...b, angle),
            0,
            0.01,
            0.012,
            0.02,
            light * (k === 3 ? 0.39 : 1),
          );
        }
      }
      // 四組翼塔沿大退臺交替收頂，突出主塔輪廓。
      if (distant && i % 6 === 0 && (j === 2 || j === 4 || j === 6)) {
        const wall = r - 1;
        const w = j === 6 ? 11 : 18;
        const h = upper - 6;
        const corner = (k, y, size, offset) =>
          rim(wall + offset + size * Math.cos((k * TAU) / 4), y, angle + (size * Math.sin((k * TAU) / 4)) / wall);
        for (let k = 0; k < 4; k++) {
          const a = corner(k, lower - 11, w + 3, 3),
            b = corner(k + 1, lower - 11, w + 3, 3);
          const c = corner(k + 1, h, w, 0),
            d = corner(k, h, w, 0);
          strip(a, b, c, d, 0, 0, 0.012, 0.25, light * 0.74);
          const tip = corner(k, h + 26, 1, -6);
          strip(d, c, corner(k + 1, h + 26, 1, -6), tip, 0, 0, 0.012, 0.02, light * 0.44);
        }
      }
      if (i % 3 || (!j && !distant)) continue;
      const ribs = (y, radius, out) =>
        [-1, 1].flatMap((side) => [rim(radius - 2, y, angle + side * 0.065), rim(radius + out, y, angle + side * 0.039)]);
      const a = ribs(lower, r, distant ? (j === 7 ? 12 : 18) : 10),
        b = ribs(upper, next, distant ? (j === 7 ? 24 : 6) : 6);
      for (const [l, h, shade] of [
        [0, 1, 0.56],
        [1, 3, 1.38],
        [3, 2, 0.77],
      ]) {
        strip(a[l], a[h], b[h], b[l], 0, 0, 0.012, 1, light * shade);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
