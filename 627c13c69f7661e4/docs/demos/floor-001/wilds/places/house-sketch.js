// 房子的草圖：一間房子由哪些面和零件組成。蓋法在 house-forms.js，這裡只管記下來、擺到世界裡。
// 屋裡的座標：x 往右、y 往上、z 往門口，原點在房子中央的地板。
// 每一件有三種重要程度：0 決定輪廓，每種裝置都有；1 近看才需要；2 只有桌機畫。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { CROP_COUNT } from '../view/textures.js';
import { registerSeats } from './seats.js';

const v3 = ([x, y, z]) => new THREE.Vector3(x, y, z);

export class Sketch {
  constructor(finest) {
    this.finest = finest; // 收到第幾級為止
    this.parts = [];
    this.lights = []; // 夜裡亮的窗
    this.smoke = null; // 第一根煙囪的口
    this.doorX = null; // 正面的門在哪、一樓的窗在哪：藤蔓讓開門，花箱掛在窗下
    this.windows = [];
    this.seats = [];
  }

  // 一個平面：corners 依序繞一圈；out 是大概朝哪裡，用來決定正反
  face(corners, skin, color, { out = [0, 1, 0], level = 0, shade = 0.1 } = {}) {
    if (level > this.finest) return;
    let points = corners.map(v3);
    const normal = new THREE.Vector3();
    for (let i = 1; i < points.length - 1 && normal.lengthSq() < 1e-6; i++)
      normal.crossVectors(points[i].clone().sub(points[0]), points[i + 1].clone().sub(points[0]));
    if (normal.lengthSq() < 1e-8) return;
    normal.normalize();
    if (normal.dot(v3(out)) < 0) {
      points = points.reverse();
      normal.negate();
    }
    // 貼圖的方向：u 沿著水平，v 沿著牆往上或沿著屋頂往上
    const across = new THREE.Vector3(normal.z, 0, -normal.x);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
    across.normalize();
    const up = new THREE.Vector3().crossVectors(normal, across);
    const uv = points.map(p => [p.dot(across), p.dot(up)]);
    const positions = [];
    const uvs = [];
    for (let i = 1; i < points.length - 1; i++) {
      for (const k of [0, i, i + 1]) {
        positions.push(points[k].x, points[k].y, points[k].z);
        uvs.push(...uv[k]);
      }
    }
    this.parts.push({ positions, uvs, normal: normal.toArray(), skin, color, shade, isFace: true });
  }

  // 任何形狀的零件；at 是位置，turn 繞直軸轉
  solid(geometry, skin, color, [x, y, z] = [0, 0, 0], { level = 1, turn = 0, shade = 0.12, isSmooth = false } = {}) {
    if (level > this.finest) return;
    const flat = (geometry.index ? geometry.toNonIndexed() : geometry).rotateY(turn).translate(x, y, z);
    if (!isSmooth) flat.computeVertexNormals();
    this.parts.push({ positions: flat.attributes.position.array, normals: flat.attributes.normal.array, skin, color, shade });
  }

  // 一片透空的葉子，只有桌機畫。cell 是 view/textures.js 那張葉子圖的第幾格
  card([a, b, c, d], cell, color, { normal, shade = 0.2 }) {
    if (this.finest < 2) return;
    const [left, right] = [(cell + 0.01) / CROP_COUNT, (cell + 0.99) / CROP_COUNT];
    this.parts.push({
      positions: [...a, ...b, ...c, ...a, ...c, ...d],
      normals: Array.from({ length: 6 }, () => normal).flat(),
      uvs: [left, 0.01, right, 0.01, right, 0.99, left, 0.01, right, 0.99, left, 0.99],
      skin: 'leaves',
      color,
      shade,
    });
  }

  // 底面貼在 y 的方塊
  box(w, h, d, skin, color, at, options) {
    const shape = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    if (this.finest < 2)
      shape.setIndex(
        [...shape.index.array].filter((_, i) => Math.floor(i / 6) !== 3 && !(options?.isCovered && Math.floor(i / 6) === 2)),
      ); // 底面看不到
    if (options?.isFlush) shape.setIndex([...shape.index.array].slice(0, -6)); // 貼著牆：背面看不到
    if (options?.isPost && this.finest > 1) shape.setIndex([...shape.index.array].filter((_, i) => i < 12 || i >= 24)); // 上下兩端頂著橫木
    this.solid(shape, skin, color, at, options);
  }

  // 直立的圓柱：top、bottom 半徑
  drum(top, bottom, h, skin, color, at, { sides = 8, ...options } = {}) {
    this.solid(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), skin, color, at, options);
  }

  // 兩點之間的木頭
  pole(from, to, r, skin, color, { sides = 5, isOpen = r < 0.05, ...options } = {}) {
    const [a, b] = [v3(from), v3(to)];
    const axis = b.clone().sub(a);
    const stick = new THREE.CylinderGeometry(r, r, axis.length(), sides, 1, isOpen).applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()),
    );
    this.solid(stick, skin, color, a.add(b).multiplyScalar(0.5).toArray(), options);
  }

  // 這裡可以坐：at 是座面中央，turn 是面向（0 是朝門口）
  seat([x, y, z], turn = 0, isTwoSided = false) {
    this.seats.push({
      points: [
        [x, y, z],
        [x + Math.sin(turn), y, z + Math.cos(turn)],
        [x + Math.cos(turn), y, z - Math.sin(turn)],
      ],
      isTwoSided,
    });
  }

  // 門、窗、店面這類開口。畫法兩種：桌機做成立體的，輕的裝置貼一張畫
  opening(kind, { x, y, z, facing = 0, w, h, color = '#8c8a72', isLit = false, frame = '#a5876a', someone = false }) {
    const { sin, cos } = Math;
    // 牆面上的位置：side 沿著牆，up 往上，out 離牆
    const at = (side, up, out) => [x + cos(facing) * side + sin(facing) * out, y + up, z - sin(facing) * side + cos(facing) * out];
    const outward = [sin(facing), 0, cos(facing)];
    const plate = (side, up, width, height, out, skin, tint, level = 0) =>
      this.face(
        [
          at(side - width / 2, up, out),
          at(side + width / 2, up, out),
          at(side + width / 2, up + height, out),
          at(side - width / 2, up + height, out),
        ],
        skin,
        tint,
        { out: outward, level, shade: 0 },
      );
    const bar = (side, up, width, height, thick, tint, out = 0.03, skin = 'timber') =>
      this.box(width, height, thick, skin, tint, at(side, up, out), { turn: facing, level: 2, isFlush: true });
    if (isLit)
      this.lights.push([
        at(-w * 0.48, h * 0.03, 0.06),
        at(w * 0.48, h * 0.03, 0.06),
        at(w * 0.48, h * 0.97, 0.06),
        at(-w * 0.48, h * 0.97, 0.06),
      ]);
    if (someone && isLit && this.finest > 1) {
      // 窗裡的人影：跟玻璃同一種，白天分不出來，點了燈才有人在
      const round = (r, up, from, to) =>
        Array.from({ length: 9 }, (_, i) =>
          at(Math.cos(from + ((to - from) * i) / 8) * r, up + Math.sin(from + ((to - from) * i) / 8) * r, 0.075),
        );
      this.face(round(w * 0.16, h * 0.62, 0, Math.PI * 1.78), 'glass', '#2b2f33', { out: outward, level: 2, shade: 0 });
      this.face(round(w * 0.32, h * 0.16, 0, Math.PI), 'glass', '#2b2f33', { out: outward, level: 2, shade: 0 });
    }
    if (this.finest < 2) {
      const extra = kind === 'window' ? w * 0.5 : kind === 'shop' ? 0.1 : 0.12;
      plate(0, kind === 'window' ? -0.08 : 0, w + extra * 2, h + 0.16, 0.05, `decal-${kind}`, color);
      return;
    }
    if (kind === 'window' || kind === 'slit' || kind === 'round') {
      plate(0, 0, w, h, 0.02, 'glass', '#2b2f33');
      bar(0, -0.09, w + 0.2, 0.1, 0.17, frame);
      bar(0, h, w + 0.2, 0.1, 0.13, frame);
      for (const side of [-1, 1]) bar(side * (w / 2 + 0.04), 0, 0.08, h, 0.12, frame);
      if (kind === 'window') {
        bar(0, 0, 0.05, h, 0.09, frame);
        bar(0, h * 0.55, w, 0.05, 0.09, frame);
        for (const side of [-1, 1]) bar(side * (w * 0.78 + 0.05), 0, w * 0.5, h, 0.05, color, 0.05);
      }
    } else if (kind === 'door' || kind === 'arch' || kind === 'barn') {
      plate(0, 0, w, h, 0.03, 'timber', color);
      const planks = Math.round(w / 0.24);
      for (let i = 1; i < planks; i++) plate(-w / 2 + (i * w) / planks, 0.02, 0.02, h - 0.04, 0.05, 'timber', '#4a3828');
      const stone = kind === 'arch';
      for (const side of [-1, 1])
        bar(side * (w / 2 + 0.07), 0, stone ? 0.24 : 0.14, h + (stone ? 0 : 0.1), 0.2, frame, 0.03, stone ? 'lime' : 'timber');
      if (stone) {
        for (let i = 0; i < 5; i++) {
          const angle = ((i + 0.5) / 5) * Math.PI;
          this.box(0.3, 0.3, 0.2, 'lime', frame, at(Math.cos(angle) * (w / 2 + 0.02), h - 0.12 + Math.sin(angle) * 0.34, 0.03), {
            turn: facing,
            level: 2,
          });
        }
      } else bar(0, h, w + 0.44, 0.17, 0.22, frame);
      for (const up of kind === 'barn' ? [0.4, h * 0.55, h - 0.4] : [0.4, h - 0.45])
        bar(0, up, w * 0.94, 0.08, 0.05, '#3a3836', 0.05, 'iron');
      if (kind === 'barn') bar(0, 0, 0.05, h, 0.06, '#3a3026', 0.05);
      else this.solid(new THREE.SphereGeometry(0.045, 7, 5), 'iron', '#a08a55', at(w * 0.36, 1.0, 0.1), { level: 2 });
    } else if (kind === 'shop' || kind === 'dark') {
      plate(0, 0, w, h, 0.02, 'mixed', kind === 'dark' ? '#15120f' : '#241d17');
      for (const side of [-1, 1]) bar(side * (w / 2 + 0.06), -0.1, 0.13, h + 0.2, 0.2, frame);
      bar(0, h, w + 0.25, 0.15, 0.22, frame);
      if (kind === 'shop') {
        bar(0, -0.12, w + 0.2, 0.1, 0.55, '#cbb08a', 0.2); // 往外放下來的櫃檯
        bar(0, h * 0.42, w, 0.05, 0.12, '#8f7354', 0.0);
      }
    }
  }

  // ---- 擺到世界裡

  // 座位跟著房子一起擺到世界裡
  reportSeats(place) {
    for (const { points, isTwoSided } of this.seats) registerSeats({ positions: points.flatMap(point => place(...point)), isTwoSided });
  }

  // place(點) 把屋裡的點換成世界座標
  static placer({ x, y, turn, tilt = [0, 0] }, floor) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return (px, py, pz) => {
      const lean = Math.max(0, py); // 老房子整間歪一點，地面以下不動
      const sx = px + tilt[0] * lean;
      const sz = pz + tilt[1] * lean;
      return [x + sx * cos + sz * sin, floor + py, -y - sx * sin + sz * cos];
    };
  }
}
