// 一樓是做什麼的，和門口、牆邊、窗下放了什麼。不看招牌也猜得出誰住在裡面。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { climbingVine, hangingBunch, pottedPlant, vegetable } from './greens.js';
import { hash, lerp } from '../lib/math.js';
import { PORCH_REACH } from './floors.js';

const IRON = '#3b3733';
const WOOD = '#cbb08a';
const DARK = '#a5876a';
const CLOTHS = ['#4f6f94', '#a84f3c', '#c9a04a', '#6b8a5c', '#7d5a86', '#d9cfb8'];

// 牆邊的位置：side 從房子中間往右，out 從正面往外
const ball = (r, seed = 0, flat = 0.8) => new THREE.IcosahedronGeometry(r, 0).scale(1, flat, 1).rotateY(seed * 1.7);
const barrel = (s, at, r = 0.28, h = 0.75, level = 1) => {
  s.drum(r * 1.05, r * 0.92, h, 'timber', '#b08d66', at, { sides: 8, level });
  for (const up of [0.14, h - 0.18]) s.drum(r * 1.08, r * 1.08, 0.05, 'iron', IRON, [at[0], at[1] + up, at[2]], { sides: 8, level: 2 });
};

const GARLIC = [
  [0, -0.042],
  [0.056, -0.012],
  [0.032, 0.038],
  [0, 0.066],
].map(([r, h]) => new THREE.Vector2(r, h));

const TRADES = {
  home() {},
  // 打鐵：整面敞開，裡面一爐火，屋頂另外一支大煙囪
  smith(s, { x0, x1, z }) {
    const w = Math.min(3.2, (x1 - x0) * 0.55);
    const x = x1 - w / 2 - 0.35;
    s.opening('dark', { x, y: 0.2, z: z + 0.03, w, h: 2.2, frame: DARK });
    s.box(1.15, 0.8, 0.7, 'stone', '#8f897e', [x + 0.4, 0.05, z + 0.42], { level: 0 });
    // 爐裡的炭：燒紅的在下面，黑的蓋在上面，紅光從縫裡透出來
    s.box(0.95, 0.05, 0.52, 'plain', '#1d1714', [x + 0.4, 0.83, z + 0.42], { level: 0 });
    for (let i = 0; i < 36; i++) {
      const isHot = i % 3 === 0;
      const [across, out] = [((i * 0.618) % 1) - 0.5, ((i * 0.755) % 1) - 0.5];
      const heap = 0.1 * (1 - 1.8 * (across ** 2 + out ** 2));
      s.solid(ball((isHot ? 0.062 : 0.056) + 0.012 * (i % 4), i, 0.75), isHot ? 'ember' : 'plain', isHot ? ['#8a2206', '#c9480d', '#5f1604', '#e2761f'][(i / 3) % 4] : ['#211c1a', '#2f2825'][i % 2], [x + 0.4 + across * 0.8, 0.865 + heap + (isHot ? 0 : 0.018), z + 0.42 + out * 0.42], { level: i < 24 ? 0 : 1 });
    }
    s.box(1.3, 0.55, 0.85, 'stone', '#7d776c', [x + 0.4, 1.95, z + 0.42], { level: 1 });
    s.drum(0.17, 0.21, 0.55, 'timber', DARK, [x - 0.75, 0, z + 1.15], { sides: 7 });
    s.box(0.5, 0.15, 0.18, 'iron', '#4b4845', [x - 0.75, 0.55, z + 1.15]);
    s.solid(new THREE.ConeGeometry(0.09, 0.28, 5).rotateZ(Math.PI / 2), 'iron', '#4b4845', [x - 1.12, 0.63, z + 1.15], { level: 2 });
    for (let i = 0; i < 5; i++)
      s.box(0.04, 0.55 + 0.12 * (i % 3), 0.04, 'iron', '#5a5650', [x0 + 0.5 + i * 0.16, 1.05, z + 0.1], { level: 2 });
    // 煤堆在木槽裡。槽身往下伸，地面斜也不會懸空
    s.box(0.95, 0.95, 0.7, 'timber', DARK, [x1 + 0.05, -0.65, z + 1.25], { level: 1 });
    for (let i = 0; i < 6; i++)
      s.solid(
        ball(0.17 + 0.05 * (i % 2), i),
        'plain',
        '#23211f',
        [x1 - 0.22 + (i % 3) * 0.27, 0.33 + (i === 4 ? 0.1 : 0), z + 1.12 + 0.26 * Math.floor(i / 3)],
        { level: 2, kind: 'rock' },
      );
  },
  // 麵包坊：牆邊凸出一座圓窯，窯有自己的小煙囪；前面一個櫃檯
  baker(s, { x0, x1, z, z0, stone }) {
    const side = x1 + 0.35;
    const at = lerp(z0, z, 0.45);
    s.solid(
      new THREE.SphereGeometry(1.25, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.1, 1),
      'plaster',
      '#cdb896',
      [side, 0.5, at],
      { level: 0 },
    );
    s.drum(1.3, 1.38, 0.95, 'stone', stone, [side, -0.4, at], { sides: 10, level: 0 });
    s.drum(0.2, 0.26, 1.5, 'stone', stone, [side + 0.1, 1.5, at - 0.4], { sides: 7, level: 0 });
    s.box(0.12, 0.55, 0.62, 'ember', '#ff9a40', [side + 1.14, 0.55, at], { level: 1 });
    s.opening('shop', { x: lerp(x0, x1, 0.3), y: 1.0, z, w: 1.9, h: 1.15, frame: DARK, isLit: true });
  },
  // 染坊：屋簷外挑著竿子，一條條濕布垂下來
  dyer(s, { x0, x1, z, y1, seed }) {
    const top = Math.min(y1 - 0.25, 4.6);
    const n = 5;
    for (const side of [0, 1])
      s.pole(
        [lerp(x0, x1, side ? 0.96 : 0.04), top, z],
        [lerp(x0, x1, side ? 0.96 : 0.04), top + 0.25, z + 1.15],
        0.05,
        'timber',
        DARK,
        { level: 0 },
      );
    s.pole([x0 + 0.1, top + 0.2, z + 0.95], [x1 - 0.1, top + 0.2, z + 0.95], 0.045, 'timber', WOOD, { level: 0 });
    for (let i = 0; i < n; i++) {
      const x = lerp(x0 + 0.5, x1 - 0.5, i / (n - 1));
      const drop = 1.25 + 0.75 * hash(i, seed, 91);
      const w = 0.36;
      for (const out of [1, -1])
        s.face(
          [
            [x - w, top + 0.2, z + 0.95],
            [x + w, top + 0.2, z + 0.95],
            [x + w * 0.92, top + 0.2 - drop, z + 1.02],
            [x - w * 0.92, top + 0.2 - drop, z + 0.9],
          ],
          'linen',
          CLOTHS[(i + seed) % CLOTHS.length],
          { out: [0, 0, out] },
        );
    }
    for (let i = 0; i < 2; i++) {
      s.drum(0.46, 0.4, 0.62, 'timber', '#a08058', [x0 + 0.6 + i * 1.05, 0, z + 0.75], { sides: 9 });
      s.drum(0.4, 0.4, 0.02, 'linen', CLOTHS[(i + seed) % 3], [x0 + 0.6 + i * 1.05, 0.58, z + 0.75], { sides: 9 });
    }
  },
  // 馬廄：兩扇大門、一個吊乾草的口
  stable(s, { x0, x1, z, y1, trim }) {
    const x = lerp(x0, x1, 0.62);
    s.opening('barn', { x, y: 0.2, z: z + 0.04, w: Math.min(2.6, (x1 - x0) * 0.44), h: 2.35, color: '#8a6f52', frame: trim });
    for (let i = 0; i < 4; i++)
      s.solid(ball(0.34, i, 0.6), 'thatch', '#c9b168', [x + (i - 1.5) * 0.42, 0.16, z + 0.65 + 0.2 * (i % 2)], {
        level: i % 2 ? 2 : 1,
      });
    s.box(1.5, 0.42, 0.42, 'timber', DARK, [x0 + 0.9, 0, z + 0.5]);
    s.box(1.36, 0.04, 0.3, 'plain', '#6f94a0', [x0 + 0.9, 0.36, z + 0.5], { level: 2 });
    s.box(0.95, 0.75, 0.55, 'thatch', '#c9b168', [lerp(x0, x1, 0.62), Math.min(y1 - 0.2, 3.2), z + 0.02]);
  },
  // 酒館：往外伸的大招牌、酒桶、寬窗
  tavern(s, { x0, x1, z, y1, trim }) {
    const up = Math.min(y1 - 0.7, 3.3);
    s.pole([x1 - 0.4, up, z], [x1 - 0.4, up + 0.1, z + 1.35], 0.05, 'timber', trim, { level: 0 });
    for (const out of [1, -1])
      s.face(
        [
          [x1 - 0.4, up - 0.85, z + 0.45],
          [x1 - 0.4, up - 0.85, z + 1.2],
          [x1 - 0.4, up - 0.1, z + 1.2],
          [x1 - 0.4, up - 0.1, z + 0.45],
        ],
        'board',
        '#c98f4a',
        { out: [out, 0, 0] },
      );
    for (let i = 0; i < 3; i++)
      s.solid(new THREE.CylinderGeometry(0.3, 0.3, 0.72, 9).rotateX(Math.PI / 2), 'timber', '#b08d66', [
        x0 + 0.5 + (i === 2 ? 0.32 : i * 0.64),
        i === 2 ? 0.84 : 0.3,
        z + 0.55,
      ]);
    s.opening('shop', { x: lerp(x0, x1, 0.32), y: 1.0, z, w: 1.7, h: 1.15, frame: trim, isLit: true });
  },
  // 旅店：五個地方用同一種記號。伸出來的牌子上畫著一張床，下面掛一盞燈；窗下一排剛曬的被子
  inn(s, { x0, x1, z, y1, trim, seed }) {
    const x = x1 - 0.55;
    const up = Math.min(y1 - 0.35, 3.05);
    const out = z + PORCH_REACH + 0.2; // 掛在門廊外面，走在路上就看得到
    s.pole([x, up, z], [x, up, out + 1.15], 0.055, 'timber', trim, { level: 0 });
    s.pole([x, up - 0.75, z + 0.3], [x, up, z + 1.1], 0.04, 'timber', trim, { level: 1 });
    // 牌子掛在橫桿最外面，正對著路：深色的板子，白枕頭、藍被子、床頭
    const mid = out + 0.1;
    const middle = x - 0.42;
    s.pole([middle - 0.72, up - 0.02, mid], [x + 0.32, up - 0.02, mid], 0.045, 'timber', trim, { level: 0 });
    for (const side of [-0.6, 0.6])
      s.pole([middle + side, up - 0.16, mid], [middle + side, up, mid], 0.018, 'iron', IRON, { level: 1 });
    s.box(1.5, 0.98, 0.07, 'timber', '#4f3a2a', [middle, up - 1.14, mid], { level: 0 });
    const paint = (w, h, color, side, low) => {
      for (const face of [0.05, -0.05]) s.box(w, h, 0.03, 'linen', color, [middle + side, up - 1.14 + low, mid + face], { level: 0 });
    };
    paint(1.1, 0.13, '#e0bd78', 0, 0.3); // 床板
    paint(0.66, 0.25, '#5b8fc4', 0.2, 0.43); // 被子
    paint(0.32, 0.18, '#fbf5e6', -0.31, 0.43); // 枕頭
    paint(0.08, 0.56, '#e0bd78', -0.52, 0.18); // 床頭
    paint(0.08, 0.3, '#e0bd78', 0.52, 0.18);
    // 燈：白天看得出是燈，天黑就亮
    const lamp = x + 0.26;
    s.box(0.24, 0.05, 0.24, 'iron', IRON, [lamp, up - 0.42, mid], { level: 0 });
    s.box(0.2, 0.26, 0.2, 'linen', '#f0c873', [lamp, up - 0.68, mid], { level: 0 });
    s.box(0.24, 0.04, 0.24, 'iron', IRON, [lamp, up - 0.72, mid], { level: 0 });
    for (const [dx, dz] of [
      [0.115, 0],
      [-0.115, 0],
      [0, 0.115],
      [0, -0.115],
    ]) {
      const wide = 0.09;
      const corner = (a, h) => [lamp + dx + (dx ? 0 : a), up - 0.68 + h, mid + dz + (dz ? 0 : a)];
      s.lights.push([corner(-wide, 0.02), corner(wide, 0.02), corner(wide, 0.25), corner(-wide, 0.25)]);
    }
    // 曬在欄杆上的被子
    for (let i = 0; i < 3; i++) {
      const at = lerp(x0 + 0.6, x0 + 2.5, i / 2);
      const tint = ['#4f7aa6', '#e6dcc4', '#b0593f'][(i + seed) % 3];
      s.box(0.52, 0.045, 0.3, 'linen', tint, [at, 0.98, z + 0.5], { level: i % 2 ? 1 : 0 });
      s.box(0.52, 0.62, 0.035, 'linen', tint, [at, 0.38, z + 0.65], { level: i % 2 ? 1 : 0 });
      s.box(0.52, 0.07, 0.04, 'linen', '#f4eddc', [at, 0.52, z + 0.655], { level: 2 });
    }
    s.pole([x0 + 0.25, 0.97, z + 0.5], [x0 + 2.85, 0.97, z + 0.5], 0.03, 'timber', trim, { level: 0 });
    for (const post of [x0 + 0.3, x0 + 2.8]) s.pole([post, 0, z + 0.5], [post, 1.0, z + 0.5], 0.035, 'timber', trim, { level: 0 });
  },
  // 雜貨店：門口排開來的貨。一箱箱蔬果斜斜擺著，竿子上掛鍋子、燈、繩圈和籃子，桶裡插著掃把和鋤頭
  goods(s, { x0, x1, z, y1, trim, seed }) {
    const out = z + PORCH_REACH;
    const door = s.doorX ?? (x0 + x1) / 2;
    const isLeft = door - x0 >= x1 - door; // 貨擺在門旁邊比較寬的那一側
    const from = isLeft ? x0 + 0.15 : Math.max(door + 0.95, 1.05); // 中間留給台階
    const to = isLeft ? Math.min(door - 0.95, -1.05) : x1 - 0.15;
    const wide = Math.min(2.7, to - from);
    const start = isLeft ? from : to - wide;
    const middle = start + wide / 2;
    // 斜著擺的貨架：後高前低，三格
    const bins = 3;
    for (const [up, at] of [
      [0.62, out + 0.12],
      [0.3, out + 0.62],
    ]) {
      for (let i = 0; i < bins; i++) {
        const w = wide / bins - 0.06;
        const x = start + (wide * (i + 0.5)) / bins;
        s.box(w, 0.2, 0.46, 'timber', i % 2 ? '#a98258' : '#b99268', [x, up, at], { level: 0 });
        s.box(w, up + 0.3, 0.4, 'timber', DARK, [x, -0.3, at], { level: 0 });
        const kind = ['tomato', 'cabbage', 'onion', 'tomato', 'onion', 'cabbage'][(i + (up > 0.5 ? 0 : 3) + seed) % 6];
        if (s.finest < 2) {
          s.box(w * 0.86, 0.08, 0.36, 'plain', { tomato: '#b8402c', cabbage: '#7f9a4c', onion: '#cfa468' }[kind], [x, up + 0.18, at], {
            level: 0,
          });
          continue;
        }
        const size = kind === 'cabbage' ? 0.12 : 0.082;
        const across = kind === 'cabbage' ? 3 : 4;
        for (let k = 0; k < across * 2; k++) {
          const dx = ((k % across) - (across - 1) / 2) * (w / (across + 0.3));
          vegetable(s, kind, [x + dx, up + 0.2, at - 0.1 + 0.2 * Math.floor(k / across)], size, seed + k + i * 7);
        }
      }
    }
    // 上面一塊紅白布棚，遠遠就看得到
    const strips = 8;
    for (let i = 0; i < strips; i++) {
      const [a, b] = [start - 0.2 + ((wide + 0.4) * i) / strips, start - 0.2 + ((wide + 0.4) * (i + 1)) / strips];
      const tint = i % 2 ? '#efe4ca' : '#a8483a';
      for (const face of [1, -1])
        s.face(
          [
            [a, 2.72, out - 0.12],
            [b, 2.72, out - 0.12],
            [b, 2.28, out + 1.08],
            [a, 2.28, out + 1.08],
          ],
          'linen',
          tint,
          { out: [0, face, face], level: 0 },
        );
      s.face(
        [
          [a, 2.28, out + 1.08],
          [b, 2.28, out + 1.08],
          [b, 2.08, out + 1.09],
          [a, 2.08, out + 1.09],
        ],
        'linen',
        tint,
        { out: [0, 0, 1], level: 0 },
      );
    }
    for (const x of [start - 0.18, start + wide + 0.18])
      s.pole([x, -0.3, out + 1.04], [x, 2.3, out + 1.04], 0.04, 'timber', trim, { level: 0 });
    // 竿子上掛的：兩口鍋、一盞燈、一圈繩子、一個籃子
    s.pole([start - 0.18, 2.12, out + 0.86], [start + wide + 0.18, 2.12, out + 0.86], 0.025, 'timber', trim, { level: 0 });
    const hang = (i, n = 5) => start + (wide * (i + 0.5)) / n;
    for (const i of [0, 2]) {
      s.solid(
        new THREE.SphereGeometry(0.17, 9, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        'iron',
        '#5c5650',
        [hang(i), 1.86, out + 0.86],
        { level: 0 },
      );
      s.box(0.02, 0.26, 0.02, 'iron', IRON, [hang(i), 1.86, out + 0.86], { level: 1 });
    }
    s.box(0.16, 0.22, 0.16, 'linen', '#f0c873', [hang(1), 1.78, out + 0.86], { level: 0 });
    s.box(0.2, 0.04, 0.2, 'iron', IRON, [hang(1), 2.0, out + 0.86], { level: 1 });
    s.solid(new THREE.TorusGeometry(0.13, 0.045, 5, 12), 'rope', '#c9a66a', [hang(3), 1.92, out + 0.86], { level: 0 });
    s.drum(0.17, 0.12, 0.2, 'thatch', '#b8955a', [hang(4), 1.74, out + 0.86], { sides: 9, level: 0 });
    s.solid(new THREE.TorusGeometry(0.14, 0.014, 4, 10, Math.PI), 'timber', DARK, [hang(4), 1.94, out + 0.86], { level: 1 });
    // 桶裡插著長柄的東西
    const tub = isLeft ? start + wide + 0.1 : start - 0.1;
    const stand = out - 0.55; // 放在門廊上：有的房子架得高，放在外面會浮著
    s.drum(0.24, 0.2, 0.55, 'timber', '#a08058', [tub, 0, stand], { sides: 9, level: 0 });
    for (let i = 0; i < 4; i++) {
      const lean = [(i - 1.5) * 0.1, 0.06 * (i % 2 ? 1 : -1)];
      const top = [tub + lean[0] * 2.4, 1.5 + 0.1 * (i % 3), stand + lean[1] * 2];
      s.pole([tub + lean[0] * 0.5, 0.2, stand], top, 0.018, 'timber', WOOD, { level: 0 });
      if (i % 2) s.solid(new THREE.ConeGeometry(0.1, 0.34, 6).rotateX(Math.PI), 'thatch', '#c9b168', top, { level: 0 });
      else s.box(0.2, 0.09, 0.02, 'iron', '#8d8f90', top, { level: 0 });
    }
    // 牆邊兩袋：麵粉和豆子，袋口紮起來
    const outline = [
      [0.02, 0],
      [0.2, 0.01],
      [0.25, 0.12],
      [0.24, 0.3],
      [0.17, 0.46],
      [0.06, 0.52],
      [0.1, 0.6],
      [0.02, 0.61],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    for (const [i, color] of [
      [0, '#d8caa8'],
      [1, '#c2a878'],
    ])
      s.solid(new THREE.LatheGeometry(outline, 9).rotateY(i), 'linen', color, [middle - 0.35 + i * 0.6, 0, z + 0.42], { level: 0 });
  },
  // 地窖：門前兩片斜斜的木門
  cellar(s, { x0, z, trim, stone }) {
    const x = x0 + 1.15;
    for (const side of [-1, 1]) {
      s.face(
        [
          [x + side * 0.85, 0.02, z + 1.45],
          [x + side * 0.02, 0.02, z + 1.45],
          [x + side * 0.02, 0.85, z + 0.05],
          [x + side * 0.85, 0.85, z + 0.05],
        ],
        'board',
        '#9b7a55',
        { out: [0, 1, 0.6] },
      );
      s.face(
        [
          [x + side * 0.88, -0.2, z + 1.45],
          [x + side * 0.88, -0.2, z],
          [x + side * 0.88, 0.86, z],
          [x + side * 0.88, 0.03, z + 1.45],
        ],
        'stone',
        stone,
        { out: [side, 0, 0] },
      );
      s.box(0.05, 0.05, 0.6, 'iron', IRON, [x + side * 0.18, 0.5, z + 0.7], { level: 2 });
    }
    s.box(1.9, 0.14, 0.12, 'timber', trim, [x, 0.84, z + 0.04]);
    barrel(s, [x + 1.35, 0, z + 0.42]);
  },
  // 店面：放得下來的櫃檯，上面撐一塊布
  shop(s, { x0, x1, z, seed }) {
    const w = Math.min(2.3, (x1 - x0) * 0.42);
    const x = lerp(x0, x1, 0.3);
    s.opening('shop', { x, y: 0.95, z: z + 0.02, w, h: 1.25, frame: DARK, isLit: true });
    const tint = CLOTHS[(seed * 2 + 1) % CLOTHS.length];
    const strips = s.finest > 1 ? 7 : 1;
    for (let i = 0; i < strips; i++) {
      const [a, b] = [x - w / 2 - 0.25 + ((w + 0.5) * i) / strips, x - w / 2 - 0.25 + ((w + 0.5) * (i + 1)) / strips];
      for (const up of [1, -1])
        s.face(
          [
            [a, 2.75, z],
            [b, 2.75, z],
            [b, 2.2, z + 1.15],
            [a, 2.2, z + 1.15],
          ],
          'linen',
          i % 2 ? '#e4d8bd' : tint,
          { out: [0, up, up] },
        );
    }
    if (s.finest > 1)
      for (let i = 0; i < 6; i++) {
        const kind = ['tomato', 'onion', 'cabbage'][i % 3];
        vegetable(s, kind, [x - w * 0.36 + i * w * 0.145, 0.95, z + 0.4 + 0.08 * (i % 2)], kind === 'cabbage' ? 0.115 : 0.08, seed + i);
      }
  },
  // 木匠、樵夫：屋邊一整牆的木頭
  woodcutter(s, { x0, z, z0 }) {
    const rows = 4;
    if (s.finest < 2) s.box(0.7, 1.3, (z - z0) * 0.55, 'log', '#b89468', [x0 - 0.36, 0, lerp(z0, z, 0.5)], { level: 0 });
    else
      for (let row = 0; row < rows; row++)
        for (let i = 0; i < 9 - row; i++)
          s.solid(
            new THREE.CylinderGeometry(0.14, 0.15, 0.8, 6).rotateZ(Math.PI / 2),
            'timber',
            i % 2 ? '#b89468' : '#cbb592',
            [x0 - 0.5, 0.15 + row * 0.26, lerp(z0, z, 0.25) + i * 0.3 + row * 0.15],
            { level: 2 },
          );
    s.drum(0.3, 0.34, 0.5, 'timber', '#a08a6a', [x0 + 0.9, 0, z + 1.1], { sides: 8 });
    s.pole([x0 + 0.85, 0.5, z + 1.1], [x0 + 1.25, 1.05, z + 1.05], 0.025, 'timber', WOOD, { level: 2 });
    s.box(0.2, 0.13, 0.03, 'iron', '#8d8f90', [x0 + 0.86, 0.48, z + 1.1], { level: 2 });
  },
  // 採藥的：屋簷下倒吊著一束一束的草
  herbs(s, { x0, x1, z, y1 }) {
    const up = Math.min(y1 - 0.15, 2.9);
    s.pole([x0 + 0.2, up, z + 0.35], [x1 - 0.2, up, z + 0.35], 0.03, 'timber', DARK, { level: 1 });
    if (s.finest > 1) {
      for (let i = 0; i < 11; i++)
        hangingBunch(s, [lerp(x0 + 0.4, x1 - 0.4, i / 10), up - 0.3, z + 0.35], ['#7a8f4a', '#8f7f9a', '#a8a05a', '#5f7f4a'][i % 4], i);
      return;
    }
    for (let i = 0; i < 9; i++)
      s.solid(
        new THREE.ConeGeometry(0.13, 0.55, 5),
        'leaf',
        ['#7a8f4a', '#8f7f9a', '#a8a05a', '#5f7f4a'][i % 4],
        [lerp(x0 + 0.4, x1 - 0.4, i / 8), up - 0.32, z + 0.35],
        { level: i % 3 ? 2 : 1 },
      );
  },
  // 打魚的：掛著網、浮標和一支槳
  fisher(s, { x0, x1, z, z0 }) {
    const at = x1 + 0.45;
    for (const side of [0.15, 0.85]) s.drum(0.05, 0.06, 2.0, 'timber', DARK, [at, -0.5, lerp(z0, z, side)], { sides: 5 });
    for (const out of [1, -1])
      s.face(
        [
          [at, 1.45, lerp(z0, z, 0.15)],
          [at, 1.45, lerp(z0, z, 0.85)],
          [at, 0.35, lerp(z0, z, 0.8)],
          [at, 0.15, lerp(z0, z, 0.4)],
        ],
        'rope',
        '#8a8468',
        { out: [out, 0, 0], level: 1 },
      );
    for (let i = 0; i < 5; i++)
      s.solid(ball(0.09, i, 1), 'plain', i % 2 ? '#c9764a' : '#d9cfb8', [at, 1.42, lerp(z0, z, 0.2 + i * 0.15)], { level: 2 });
    s.pole([x0 + 0.3, 0.2, z + 0.35], [x0 + 0.05, 2.4, z + 0.08], 0.03, 'timber', WOOD);
    s.box(0.16, 0.55, 0.03, 'timber', WOOD, [x0 + 0.05, 2.2, z + 0.1], { level: 2 });
  },
  // 養牛的：一串鈴、奶桶、乾草架
  herder(s, { x0, x1, z }) {
    for (let i = 0; i < 3; i++) {
      s.drum(0.13, 0.17, 0.5, 'plain', '#b9b4a6', [x1 - 0.5 - i * 0.42, 0, z + 0.45], { sides: 8, level: i ? 2 : 1 });
      s.drum(0.1, 0.13, 0.1, 'plain', '#a09b8d', [x1 - 0.5 - i * 0.42, 0.5, z + 0.45], { sides: 8, level: 2 });
    }
    for (let i = 0; i < 4; i++)
      s.drum(0.05, 0.09, 0.16, 'plain', '#a8823e', [x0 + 0.5 + i * 0.3, 1.9 - 0.06 * (i % 2), z + 0.12], { sides: 7, level: 2 });
  },
};

// 門口和牆邊的小東西：每間挑兩三樣
const LIFE = [
  // 木柴
  (s, { x0, z0, z }) => {
    if (s.finest < 2) return s.box(0.5, 0.8, 1.5, 'log', '#b89468', [x0 - 0.3, 0, lerp(z0, z, 0.55)], { level: 1 });
    for (let i = 0; i < 12; i++)
      s.solid(
        new THREE.CylinderGeometry(0.1, 0.1, 0.55, 5).rotateZ(Math.PI / 2),
        'timber',
        i % 2 ? '#b89468' : '#cbb592',
        [x0 - 0.34, 0.1 + Math.floor(i / 5) * 0.19, lerp(z0, z, 0.4) + (i % 5) * 0.23 + Math.floor(i / 5) * 0.1],
        { level: 2 },
      );
  },
  // 梯子靠在牆上
  (s, { x0, x1: right, z, y1 }) => {
    const top = Math.min(y1, 3.4);
    // 靠在沒有窗、沒有門的地方；找不到就算了
    const free = [0.9, 0.12, 0.5, 0.7, 0.3]
      .map(t => lerp(x0, right, t))
      .find(x => [s.doorX ?? 99, ...s.windows].every(at => Math.abs(at - x) > 1.05));
    if (free === undefined) return;
    const x1 = free + 0.79;
    for (const side of [0, 0.42])
      s.pole([x1 - 1.0 + side, 0, z + 0.85], [x1 - 1.0 + side, top, z + 0.1], 0.035, 'timber', WOOD, { level: 1 });
    for (let i = 1; i < 9; i++)
      s.pole(
        [x1 - 1.0, (top * i) / 9, z + 0.85 - (0.75 * i) / 9],
        [x1 - 0.58, (top * i) / 9, z + 0.85 - (0.75 * i) / 9],
        0.02,
        'timber',
        WOOD,
        { level: 2 },
      );
  },
  // 水桶和雨水缸
  (s, { x0, z }) => {
    barrel(s, [x0 + 0.35, -0.1, z + 0.36], 0.32, 0.95);
    s.drum(0.15, 0.12, 0.24, 'timber', '#a08058', [x0 + 0.95, 0, z + 0.5], { sides: 8, level: 2 });
  },
  // 門邊兩雙靴子、一把掃帚
  (s, { x1, z }) => {
    for (let i = 0; i < 4; i++)
      s.box(0.1, 0.2, 0.24, 'plain', i < 2 ? '#4a372a' : '#6b5038', [x1 - 0.7 + i * 0.15 + (i > 1 ? 0.12 : 0), 0.05, z + 0.32], {
        level: 2,
      });
    s.pole([x1 - 1.15, 0.1, z + 0.4], [x1 - 1.25, 1.4, z + 0.1], 0.02, 'timber', WOOD, { level: 2 });
    s.solid(new THREE.ConeGeometry(0.14, 0.36, 6), 'thatch', '#c9b168', [x1 - 1.14, 0.22, z + 0.38], { level: 2 });
  },
  // 鳥籠
  (s, { x0, z, y1 }) => {
    const up = Math.min(y1 - 0.75, 1.95);
    s.drum(0.15, 0.15, 0.3, 'thatch', '#a8935e', [x0 + 0.45, up, z + 0.35], { sides: 8, level: 2 });
    s.solid(new THREE.ConeGeometry(0.17, 0.14, 8), 'thatch', '#8f7a48', [x0 + 0.45, up + 0.37, z + 0.35], { level: 2 });
    s.pole([x0 + 0.45, up + 0.5, z], [x0 + 0.45, up + 0.5, z + 0.42], 0.02, 'timber', DARK, { level: 2 });
  },
  // 窗下曬的菜：一串蒜、一串紅椒
  (s, { x0, x1, z, y1 }) => {
    const up = Math.min(y1 - 0.3, 2.5);
    for (let k = 0; k < 3; k++) {
      const x = lerp(x0, x1, 0.55) + k * 0.24;
      s.pole([x, up + 0.16, z + 0.06], [x, up - 0.66, z + 0.08], 0.012, 'rope', '#b59b6d', { level: 2 });
      for (let i = 0; i < (k === 1 ? 8 : 6); i++) {
        const side = (i % 2 ? 1 : -1) * 0.038;
        const at = [x + side, up - i * (k === 1 ? 0.075 : 0.105), z + 0.115];
        const isPepper = k === 1;
        const shape = isPepper
          ? new THREE.ConeGeometry(0.02, 0.13, 4, 1, true).rotateX(Math.PI).rotateZ(side * 9)
          : new THREE.LatheGeometry(GARLIC, 6).rotateZ(-side * 6);
        s.solid(shape, isPepper ? 'fruit' : 'linen', isPepper ? ['#a83a2a', '#8f2a20'][i % 2] : '#e9e1cd', at, {
          level: 2,
          isSmooth: true,
        });
      }
    }
  },
  // 爬滿半面牆的藤：一片一片貼著牆的葉子
  (s, { x0, x1, z, y1, seed }) => {
    const side = (s.doorX ?? 0) > (x0 + x1) / 2 ? x0 : x1; // 離門遠的那一邊
    const inward = side === x0 ? 1 : -1;
    if (s.finest > 1) {
      climbingVine(s, { side, inward, z, top: y1, seed });
      return;
    }
    const many = 14;
    const size = 0.42;
    for (let i = 0; i < many; i++) {
      const t = i / many;
      const spread = 0.25 + 1.35 * t ** 0.7;
      const x = side + inward * (0.05 + spread * hash(i, seed, 93));
      const y = 0.1 + (y1 - 0.2) * Math.min(1, t * 0.85 + 0.25 * hash(i, seed, 94) * (1 - hash(i, seed, 93)));
      const turn = hash(i, seed, 96) * 6.28;
      const out = 0.06 + 0.12 * hash(i, seed, 97);
      const at = k => [x + Math.cos(turn + k) * size, y + Math.sin(turn + k) * size, z + out + 0.05 * Math.sin(k + i)];
      s.face([at(0), at(1.2), at(3.1), at(4.6)], 'leaf', ['#5f7f3a', '#4a6832', '#74914a', '#8a9a4c'][i % 4], {
        out: [0, 0, 1],
        level: 1,
      });
    }
  },
  // 花箱
  (s, { z }) => {
    const x = s.windows.at(-1);
    if (x === undefined) return;
    s.box(1.1, 0.2, 0.24, 'timber', '#8f7354', [x, 0.86, z + 0.16], { level: 2 });
    for (let i = 0; i < 4; i++)
      pottedPlant(
        s,
        [x - 0.4 + i * 0.27, 1.02, z + 0.17],
        0.14,
        i,
        [
          ['#c9503f', '#d8705a'],
          ['#e0c04a', '#ecd070'],
          ['#d9d2e0', '#f0eaf2'],
        ][i % 3],
      );
  },
  // 靠牆的車輪和木箱
  (s, { x1, z }) => {
    s.solid(new THREE.TorusGeometry(0.45, 0.045, 5, 14).rotateX(-0.18), 'timber', '#b08d66', [x1 - 0.6, 0.5, z + 0.2], { level: 2 });
    for (let i = 0; i < 3; i++)
      s.solid(
        new THREE.CylinderGeometry(0.02, 0.02, 0.88, 4).rotateZ((i / 3) * Math.PI).rotateX(-0.18),
        'timber',
        WOOD,
        [x1 - 0.6, 0.5, z + 0.2],
        { level: 2 },
      );
    s.box(0.55, 0.5, 0.5, 'board', '#b89468', [x1 + 0.35, -0.05, z - 0.5]);
  },
  // 門邊伸出來的小招牌：靴子、麵包、鑰匙、剪刀、杯子
  (s, { z, seed }) => {
    if (s.doorX === null) return;
    const x = s.doorX + (s.doorX > 0 ? -0.95 : 0.95);
    const kind = seed % 5;
    s.pole([x, 2.62, z], [x, 2.62, z + 0.85], 0.02, 'iron', '#2f2b27');
    s.box(0.05, 0.44, 0.58, 'board', '#c9a981', [x, 2.03, z + 0.41]);
    const ink = (w, h, d, color, up, along) => s.box(w, h, d, 'plain', color, [x, up, z + along], { level: 2 });
    if (kind === 0) {
      ink(0.07, 0.24, 0.12, '#4a3424', 2.14, 0.36);
      ink(0.07, 0.09, 0.26, '#4a3424', 2.12, 0.44);
    } else if (kind === 1)
      s.solid(new THREE.SphereGeometry(0.1, 8, 5).scale(0.4, 0.8, 1.9), 'plain', '#a9743f', [x, 2.25, z + 0.41], { level: 2 });
    else if (kind === 2) {
      s.solid(new THREE.TorusGeometry(0.06, 0.02, 5, 10).rotateY(Math.PI / 2), 'iron', '#3b3a38', [x, 2.25, z + 0.29], { level: 2 });
      ink(0.07, 0.03, 0.26, '#3b3a38', 2.23, 0.47);
    } else if (kind === 3)
      for (const lean of [-0.12, 0.12])
        s.pole([x, 2.1, z + 0.41 - lean], [x, 2.42, z + 0.41 + lean], 0.035, 'iron', '#6f7478', { level: 2 });
    else s.drum(0.08, 0.06, 0.2, 'plain', '#8a6a45', [x, 2.15, z + 0.41], { sides: 8, level: 2 });
  },
  // 門口一盆花
  (s, { z, seed }) => {
    if (s.doorX === null) return;
    const x = s.doorX + (s.doorX > 0 ? 0.95 : -0.95);
    s.drum(0.16, 0.12, 0.26, 'plain', seed % 2 ? '#a5673f' : '#8f5a3a', [x, 0, z + 0.4], { sides: 8 });
    if (s.finest < 2) {
      s.solid(ball(0.22, seed, 0.9), 'leaf', '#5f7f3c', [x, 0.42, z + 0.4]);
      return;
    }
    const bloom = ['#c8553d', '#e0b64a', '#d98aa0', '#efe7d6'][seed % 4];
    pottedPlant(s, [x, 0.24, z + 0.4], 0.27, seed, [bloom, bloom, bloom, bloom, bloom]);
  },
  // 牆邊晾的衣服
  (s, { x1, z0, z, seed }) => {
    const x = x1 + 0.55;
    const [a, b] = [lerp(z0, z, 0.1), lerp(z0, z, 0.85)];
    for (const at of [a, b]) s.drum(0.045, 0.06, 2.2, 'timber', DARK, [x, -0.2, at], { sides: 5 });
    s.pole([x, 1.92, a], [x, 1.92, b], 0.012, 'plain', '#b59b6d', { sides: 4, level: 2 });
    for (let i = 0; i < 4; i++) {
      const [from, to] = [lerp(a, b, 0.06 + i * 0.235), lerp(a, b, 0.06 + i * 0.235 + 0.19)];
      const drop = 0.75 + 0.5 * hash(i, seed, 98);
      const tint = ['#8fa0a8', '#d9cfb8', '#a8654f', '#c9b48e', '#5f7068', '#e6dcc4'][(i + seed) % 6];
      for (const out of [1, -1])
        s.face(
          [
            [x, 1.92, from],
            [x, 1.92, to],
            [x + 0.06, 1.92 - drop, to],
            [x - 0.05, 1.92 - drop, from],
          ],
          'linen',
          tint,
          { out: [out, 0, 0], level: 1 },
        );
    }
  },
  // 長凳和一隻碗
  (s, { x0, x1, z }) => {
    const x = lerp(x0, x1, 0.62);
    s.box(1.3, 0.07, 0.34, 'timber', WOOD, [x, 0.42, z + 0.36], { level: 1 });
    for (const side of [-0.5, 0.5]) s.box(0.09, 0.42, 0.28, 'timber', DARK, [x + side, 0, z + 0.36], { level: 1 });
    s.drum(0.1, 0.06, 0.07, 'plain', '#c9b48e', [x + 0.3, 0.49, z + 0.36], { sides: 8, level: 2 });
    if (s.finest) s.seat([x, 0.49, z + 0.36]);
  },
];

export function addTrade(s, house, shape) {
  const { style, seed, trade = 'home' } = house;
  const front = { x0: shape.x0, x1: shape.x1, ...(shape.main ?? {}), ...(shape.rest ?? {}) };
  const spot = { ...front, z0: shape.z0, z: shape.front ?? shape.z1, y1: shape.y1, seed, trim: style.trim, stone: style.plinth };
  TRADES[trade](s, spot);
  if (house.form === 'round' || house.form === 'aframe' || house.raised || house.isPlain) return;
  const wanted = house.name ? 1 : 2 + (seed % 2);
  for (let i = 0; i < wanted; i++) LIFE[Math.floor(hash(seed, i, 95) * LIFE.length)](s, spot);
}
