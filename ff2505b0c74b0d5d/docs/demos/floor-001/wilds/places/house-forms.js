// 房子的輪廓。每一種形狀都分得出黑影：尖的、緩的、橫的、斜切的、四坡的、挑出來的、帶塔的、圓的……
// house 的欄位：form 哪一種形狀、trade 一樓做什麼、style 用什麼材料、width、depth、wall 屋簷高、rise 屋頂高、storeys、tilt 歪多少、seed。
// 某個村子用哪些形狀和材料，寫在 house-styles.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, hash, lerp } from '../lib/math.js';
import { PORCH_REACH } from './floors.js';
import { Sketch } from './house-sketch.js';
import { addTrade } from './house-trades.js';

const GROUND = 0.2; // 牆從地板上這麼高的地方開始，底下是石腳
const STOREY = 2.75;

// ---- 牆

// 一塊長方形的房體。skin 是材料；frame 是木格的樣子（只有灰泥牆有）
export function block(s, { x0, x1, z0, z1, y0 = GROUND, y1, skin, color, frame = null, timber = '#a5876a', open = [] }) {
  const sides = [
    ['front', [x0, z1], [x1, z1], [0, 0, 1]],
    ['back', [x1, z0], [x0, z0], [0, 0, -1]],
    ['right', [x1, z1], [x1, z0], [1, 0, 0]],
    ['left', [x0, z0], [x0, z1], [-1, 0, 0]],
  ];
  const rows = Math.max(1, Math.round((y1 - y0) / STOREY));
  for (const [name, a, b, out] of sides) {
    if (open.includes(name)) continue;
    if (skin === 'log' && s.finest > 1) continue; // 原木牆由一根根木頭組成
    const pieces = s.finest < 2 ? rows : 1; // 畫上去的木格一層樓一張
    for (let row = 0; row < pieces; row++) {
      const [low, high] = [lerp(y0, y1, row / pieces), lerp(y0, y1, (row + 1) / pieces)];
      s.face(
        [
          [a[0], low, a[1]],
          [b[0], low, b[1]],
          [b[0], high, b[1]],
          [a[0], high, a[1]],
        ],
        frame && s.finest < 2 ? `frame-${frame}` : skin,
        color,
        { out },
      );
    }
    if (frame && s.finest > 1) framing(s, a, b, out, y0, y1, rows, frame, timber);
  }
  if (skin === 'log' && s.finest > 1) logs(s, { x0, x1, z0, z1, y0, y1, color });
}

// 木格：柱、橫樑，和三種斜撐
function framing(s, a, b, out, y0, y1, rows, frame, color) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const facing = Math.atan2(out[0], out[2]);
  const at = (along, y) => [lerp(a[0], b[0], along) + out[0] * 0.02, y, lerp(a[1], b[1], along) + out[2] * 0.02];
  const bays = Math.max(2, Math.round(length / (frame === 'close' ? 0.62 : 1.7)));
  const put = (w, h, along, y, isPost = false) =>
    s.box(w, h, 0.13, 'timber', color, at(along, y), { turn: facing, level: 2, shade: 0.2, isFlush: true, isPost });
  const [near, far] = [0.09 / length, 1 - 0.09 / length];
  for (let i = 0; i <= bays; i++) put(i % bays ? 0.13 : 0.19, y1 - y0, clamp(i / bays, near, far), y0, true);
  const high = (y1 - y0) / rows;
  for (let row = 0; row < rows; row++) {
    const low = y0 + row * high;
    if (row) put(length, 0.2, 0.5, low - 0.06);
    if (frame !== 'close') put(length, 0.12, 0.5, low + high * 0.31);
    const brace = (from, to, up, down) =>
      s.pole([...at(from, low + up * high)], [...at(to, low + down * high)], 0.065, 'timber', color, {
        sides: 4,
        level: 2,
        isOpen: true,
      });
    if (frame === 'knee') {
      brace(near, 1 / bays, 0.98, 0.35);
      brace(far, 1 - 1 / bays, 0.98, 0.35);
    } else if (frame === 'cross') {
      for (let i = row % 2; i < bays; i += 2) {
        brace(i / bays, (i + 1) / bays, 0.0, 0.31);
        brace((i + 1) / bays, i / bays, 0.0, 0.31);
      }
    } else if (frame === 'arrow') {
      brace(near, 0.42, 0.0, 0.98);
      brace(far, 0.58, 0.0, 0.98);
    }
  }
  put(length + 0.1, 0.18, 0.5, y1 - 0.16);
}

function logs(s, { x0, x1, z0, z1, y0, y1, color }) {
  const courses = Math.round((y1 - y0) / 0.36);
  const each = (y1 - y0) / courses;
  for (const x of [x0 + 0.16, x1 - 0.16])
    for (const z of [z0 + 0.16, z1 - 0.16]) s.box(0.3, y1 - y0, 0.3, 'timber', '#8f7a60', [x, y0, z], { level: 2 });
  for (let i = 0; i < courses; i++) {
    const over = i % 2 ? 0.42 : 0.12; // 角上一根壓一根
    const y = y0 + each * (i + 0.5);
    for (const z of [z0 + 0.1, z1 - 0.1])
      s.pole([x0 - over / 2, y, z], [x1 + over / 2, y, z], each * 0.56, 'timber', color, { sides: 6, level: 2, shade: 0.2 });
    for (const x of [x0 + 0.1, x1 - 0.1])
      s.pole([x, y, z0 - 0.27 + over / 2], [x, y, z1 + 0.27 - over / 2], each * 0.56, 'timber', color, {
        sides: 6,
        level: 2,
        shade: 0.2,
      });
  }
}

// ---- 屋頂

// 兩坡、斜切、四坡都從這裡來。axis：屋脊沿著 z（山牆朝街）還是 x（長邊朝街）。
// hip：[後, 前] 兩端斜切多少，0 是直的山牆，1 是四坡。sag：屋脊中間塌下去多少，負的是翹起來
export function roof(s, r) {
  const {
    x = 0,
    z = 0,
    w,
    d,
    axis = 'z',
    y,
    rise,
    eave = 0.5,
    end = 0.55,
    hip = [0, 0],
    sag = 0,
    skin,
    color,
    gable,
    thick = 0.14,
    ridge = true,
  } = r;
  const half = (axis === 'z' ? w : d) / 2;
  const long = (axis === 'z' ? d : w) / 2;
  const P = (u, up, v) => (axis === 'z' ? [x + u, up, z + v] : [x + v, up, z + u]);
  const slope = rise / half;
  const top = y + rise;
  const reach = half + eave;
  const lift = thick * Math.hypot(1, slope);
  const at = u => top - slope * Math.abs(u); // 屋面在離屋脊 u 的地方多高（底面）
  const ends = [-1, 1].map((sign, i) => {
    const k = hip[i];
    const cut = reach * k;
    return { sign, k, cut, v: sign * (long + (k === 1 ? eave : end)), inset: cut * 0.85 };
  });
  const [back, front] = ends;
  const ridgeBack = back.v + back.inset;
  const ridgeFront = front.v - front.inset;
  const middle = (ridgeBack + ridgeFront) / 2;
  for (const side of [-1, 1]) {
    const edge = [];
    edge.push([side * reach, at(reach), back.v], [side * reach, at(reach), front.v]);
    if (front.k > 0 && front.k < 1) edge.push([side * front.cut, at(front.cut), front.v]);
    edge.push([0, top, ridgeFront]);
    if (sag && s.finest) edge.push([0, top - sag, middle]);
    edge.push([0, top, ridgeBack]);
    if (back.k > 0 && back.k < 1) edge.push([side * back.cut, at(back.cut), back.v]);
    const upper = edge.map(([u, h, v]) => P(u, h + lift, v));
    const lower = edge.map(([u, h, v]) => P(u, h, v));
    const out = axis === 'z' ? [side, 1, 0] : [0, 1, side];
    if (sag && s.finest) {
      // 屋脊不是直的：分成兩半，免得一個面折起來
      const n = edge.findIndex(([, h, v]) => h === top - sag && v === middle);
      const foot = [side * reach, at(reach), middle];
      const halves = [
        [foot, ...edge.slice(1, n + 1)],
        [edge[0], foot, ...edge.slice(n)],
      ];
      for (const one of halves)
        s.face(
          one.map(([u, h, v]) => P(u, h + lift, v)),
          skin,
          color,
          { out, shade: 0.12 },
        );
    } else s.face(upper, skin, color, { out, shade: 0.12 });
    s.face(lower, 'under', '#6b5644', { out: out.map(value => -value) });
    // 屋簷和兩端露出來的厚度
    const rim = (i, j, facing) =>
      s.face([lower[i], lower[j], upper[j], upper[i]], 'rim', r.rim ?? color, { out: facing, level: thick > 0.2 ? 0 : 1 }); // 薄屋頂的邊，輕的裝置不畫
    rim(0, 1, axis === 'z' ? [side, 0, 0] : [0, 0, side]);
    const ending = sign => (axis === 'z' ? [0, 0, sign] : [sign, 0, 0]);
    if (front.k < 1) rim(1, 2, ending(1));
    if (back.k < 1) rim(edge.length - 1, 0, ending(-1));
  }
  for (const { sign, k, cut, v, inset } of ends) {
    if (!k) continue;
    const out = axis === 'z' ? [0, 0.8, sign] : [sign, 0.8, 0];
    s.face([P(-cut, at(cut) + lift, v), P(cut, at(cut) + lift, v), P(0, top + lift, v - sign * inset)], skin, color, {
      out,
      shade: 0.12,
    });
    s.face([P(-cut, at(cut), v), P(cut, at(cut), v), P(cut, at(cut) + lift, v), P(-cut, at(cut) + lift, v)], 'rim', r.rim ?? color, {
      out: axis === 'z' ? [0, 0, sign] : [sign, 0, 0],
      level: thick > 0.2 ? 0 : 1,
    });
  }
  // 山牆
  if (gable) {
    for (const { sign, k, cut } of ends) {
      if (k === 1) continue;
      const out = axis === 'z' ? [0, 0, sign] : [sign, 0, 0];
      const corners = [P(-half, y, sign * long), P(half, y, sign * long)];
      if (k)
        corners.push(
          P(Math.min(half, cut), at(Math.min(half, cut)), sign * long),
          P(-Math.min(half, cut), at(Math.min(half, cut)), sign * long),
        );
      else corners.push(P(0, top, sign * long));
      s.face(corners, gable.skin, gable.color, { out });
      if (gable.bars && s.finest > 1 && !k) {
        const put = (from, to) => s.pole(from, to, 0.07, 'timber', gable.bars, { sides: 4, level: 2 });
        const o = sign * (long + 0.02);
        put(P(0, y, o), P(0, top - 0.1, o));
        for (const u of [-0.5, 0.5]) put(P(u * half, y, o), P(u * half, y + rise * 0.48, o));
        put(P(-half * 0.56, y + rise * 0.44, o), P(half * 0.56, y + rise * 0.44, o));
      }
    }
  }
  if (!ridge) return;
  const tint = r.cap ?? color;
  const [from, to] = [P(0, top + lift, ridgeBack), P(0, top + lift, ridgeFront)];
  if (skin === 'thatch') {
    s.pole(from, to, 0.2, 'thatch', r.cap ?? '#a8935e', { sides: 6, level: 1 });
  } else if (skin !== 'turf' && !sag) s.pole(from, to, 0.09, skin, tint, { sides: 5, level: 2 });
}

// 只往一邊斜的屋頂：from 高的那條邊，to 低的那條邊
export function shed(s, { corners, skin, color, out = [0, 1, 0], thick = 0.13, level = 0 }) {
  const upper = corners.map(([x, y, z]) => [x, y + thick, z]);
  s.face(upper, skin, color, { out: [0, 1, 0], level, shade: 0.12 });
  s.face(corners, 'under', '#6b5644', { out: [0, -1, 0], level });
  for (let i = 0; i < corners.length; i++) {
    const j = (i + 1) % corners.length;
    const middle = [0, 2].map(k => (corners[i][k] + corners[j][k]) / 2 - corners.reduce((sum, c) => sum + c[k], 0) / corners.length);
    s.face([corners[i], corners[j], upper[j], upper[i]], 'rim', color, { out: [middle[0], 0, middle[1]], level: Math.max(level, 1) });
  }
  return out;
}

// 圓錐或角錐的頂，尖端往外翹一點
function spire(s, { x, z, r, y, h, sides, skin, color, turn = 0 }) {
  const ring = (radius, up) =>
    Array.from({ length: sides }, (_, i) => [
      x + Math.cos((i / sides) * TAU + turn) * radius,
      up,
      z + Math.sin((i / sides) * TAU + turn) * radius,
    ]);
  const [low, bend] = [ring(r, y), ring(r * 0.62, y + h * 0.3)];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const out = [low[i][0] + low[j][0] - 2 * x, 1.2, low[i][2] + low[j][2] - 2 * z];
    s.face([low[i], low[j], bend[j], bend[i]], skin, color, { out });
    s.face([bend[i], bend[j], [x, y + h, z]], skin, color, { out });
  }
  s.face(low, 'under', '#5d4b3c', { out: [0, -1, 0] });
}

// ---- 煙囪：位置和形狀都不一樣
const POTS = {
  square: (s, x, z, top, tint) => s.box(0.92, 0.17, 0.92, 'stone', '#8f897e', [x, top - 0.12, z]),
  pair: (s, x, z, top) => {
    for (const side of [-0.17, 0.17]) s.drum(0.1, 0.13, 0.45, 'plain', '#a5603f', [x + side, top, z], { sides: 6, level: 1 });
  },
  hood: (s, x, z, top) => {
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      s.box(0.12, 0.34, 0.12, 'stone', '#8f897e', [x + i * 0.27, top, z + j * 0.27], { level: 1 });
    roof(s, {
      x,
      z,
      w: 0.72,
      d: 0.72,
      y: top + 0.32,
      rise: 0.3,
      eave: 0.12,
      end: 0.12,
      skin: 'stone',
      color: '#9a9488',
      thick: 0.08,
      ridge: false,
    });
  },
  round: () => {},
  crooked: (s, x, z, top) => s.box(0.6, 0.55, 0.6, 'stone', '#9c9486', [x + 0.11, top, z + 0.05], { level: 0 }),
};
export function chimney(s, { kind, x, z, y0 = -0.4, top, wide = 0.78, color = '#a8a195', skin = 'stone' }) {
  if (kind === 'round') s.drum(wide * 0.42, wide * 0.66, top - y0, skin, color, [x, y0, z], { sides: 8, level: 0 });
  else if (kind === 'stack') {
    // 貼在外牆上的大煙囪，下面寬、上面縮
    s.box(wide * 1.9, (top - y0) * 0.42, wide * 1.15, skin, color, [x, y0, z], { level: 0 });
    s.box(wide * 0.95, top - y0, wide * 0.95, skin, color, [x, y0, z], { level: 0 });
    POTS.pair(s, x, z, top);
  } else {
    s.box(wide, top - y0, wide, skin, color, [x, y0, z], { level: 0 });
    POTS[kind]?.(s, x, z, top);
  }
  s.smoke ??= [x, top + 0.45, z];
}

// ---- 門窗怎麼排

// 一面朝街的牆：門在哪、每層幾扇窗
export function openings(s, house, { x0, x1, z, y0 = GROUND, rows, facing = 0, door = true, along = 'x', style, start = 0 }) {
  const r = k => hash(house.seed, k, 41);
  const width = x1 - x0;
  const place = (t, y) => (along === 'x' ? { x: lerp(x0, x1, t), y, z: z + proud } : { x: z, y, z: lerp(x0, x1, t) });
  const isTiny = width < 3.4;
  const proud = s.finest < 2 ? 0 : style.ground === 'log' || style.upper === 'log' ? 0.13 : style.frame || style.groundFrame ? 0.07 : 0; // 有木格、有原木的牆，窗框要再往外
  const doorAt = isTiny ? 0.5 : [0.24, 0.5, 0.76][Math.floor(r(1) * 3)];
  const big = style.window ?? 0.78;
  if (door && start === 0) {
    s.doorX = place(doorAt, 0).x;
    s.opening(style.doorKind ?? 'door', { ...place(doorAt, y0), facing, w: 1.0, h: 2.0, color: style.door, frame: style.trim });
    if (!house.porch)
      s.box(1.5, 0.17, 0.7, 'stone', style.plinth, [place(doorAt, 0).x, 0.02, along === 'x' ? z + 0.4 : place(doorAt, 0).z], {
        level: 1,
      });
  }
  for (let row = start; row < rows; row++) {
    const count = Math.max(1, Math.round(width / (row ? 2.0 : 2.4) - 0.3 + (r(5 + row) - 0.5)));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count + (r(20 + row * 7 + i) - 0.5) * (0.12 / count);
      if (door && row === 0 && Math.abs(t - doorAt) * width < 1.25) continue;
      if (row === 0 && along === 'x' && !facing) s.windows.push(place(t, 0).x);
      const w = big * (0.86 + 0.28 * r(40 + row * 5 + i));
      const kind = style.windowKind ?? 'window';
      s.opening(kind, {
        ...place(t, y0 + row * STOREY + 0.95 + (house.sill ?? 0)),
        facing,
        w,
        h: w * (style.tallWindows ? 1.55 : 1.12),
        color: style.shutter,
        frame: style.trim,
        isLit: r(60 + row * 9 + i) < 0.55,
        someone: r(80 + row * 9 + i) < 0.35,
      });
    }
  }
  return { ...place(doorAt, y0), doorAt };
}

const sideWindows = (s, house, { x0, x1, z0, z1, style }) => {
  for (const [x, facing, k] of [
    [x1, Math.PI / 2, 1],
    [x0, -Math.PI / 2, 2],
  ]) {
    if (hash(house.seed, k, 43) < 0.25) continue;
    s.opening(style.windowKind ?? 'window', {
      x,
      y: GROUND + 1.0 + (house.sill ?? 0),
      z: lerp(z0, z1, 0.3 + 0.4 * hash(house.seed, k, 44)),
      facing,
      w: 0.72,
      h: 0.82,
      color: style.shutter,
      frame: style.trim,
      isLit: hash(house.seed, k, 45) < 0.4,
    });
  }
  // 門朝裡面的村子：從外面走過來先看到的是背面。背面也開窗，夜裡才看得出有人住
  if (!house.seenFromBehind) return;
  const out = s.finest < 2 ? 0 : style.ground === 'log' || style.upper === 'log' ? 0.13 : style.frame || style.groundFrame ? 0.07 : 0;
  for (let row = 0; row < (house.storeys ?? 1); row++)
    for (const [k, share] of [0.28, 0.7].entries()) {
      if (k && hash(house.seed, row, 47) < 0.45) continue;
      s.opening(style.windowKind ?? 'window', {
        x: lerp(x0, x1, share + 0.1 * (hash(house.seed, row, k, 48) - 0.5)),
        y: GROUND + row * STOREY + 1.0 + (house.sill ?? 0),
        z: z0 - out,
        facing: Math.PI,
        w: 0.7,
        h: 0.8,
        color: style.shutter,
        frame: style.trim,
        isLit: hash(house.seed, row, k, 49) < 0.62,
      });
    }
};

// ---- 各種形狀

const common = house => {
  const { style, width: w, depth: d, wall, rise, storeys = 1 } = house;
  const y1 = GROUND + wall;
  return { style, w, d, wall, rise, storeys, y1, x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
};
// 一樓和樓上可以是不同的材料
function body(s, house, { x0, x1, z0, z1, y1, jetty = 0 }) {
  const { style, storeys = 1 } = house;
  const split = storeys > 1 && (style.upper || jetty);
  const lower = { skin: style.ground, color: style.groundColor, frame: style.groundFrame, timber: style.trim };
  const upper = {
    skin: style.upper ?? style.ground,
    color: style.upperColor ?? style.groundColor,
    frame: style.frame,
    timber: style.trim,
  };
  if (!split) {
    block(s, { x0, x1, z0, z1, y1, ...(storeys > 1 ? upper : lower) });
    return { z1, x0, x1 };
  }
  const middle = GROUND + STOREY;
  block(s, { x0, x1, z0, z1, y1: middle, ...lower });
  const out = { x0: x0 - jetty * 0.4, x1: x1 + jetty * 0.4, z0, z1: z1 + jetty };
  block(s, { ...out, y0: middle, y1, ...upper });
  if (jetty) {
    s.face(
      [
        [out.x0, middle, z1],
        [out.x1, middle, z1],
        [out.x1, middle, out.z1],
        [out.x0, middle, out.z1],
      ],
      'under',
      '#6b5644',
      { out: [0, -1, 0] },
    );
    s.box(out.x1 - out.x0 + 0.06, 0.24, 0.22, 'timber', style.trim, [(out.x0 + out.x1) / 2, middle - 0.1, out.z1 - 0.06], { level: 1 });
    const beams = Math.round((x1 - x0) / 0.8);
    for (let i = 0; i <= beams; i++) {
      const x = lerp(x0 + 0.1, x1 - 0.1, i / beams);
      s.pole([x, middle - 0.5, z1], [x, middle - 0.06, out.z1 - 0.05], 0.07, 'timber', style.trim, { sides: 4, level: 2 });
    }
  }
  return out;
}
const gableOf = style => ({
  skin: style.gable ?? style.upper ?? style.ground,
  color: style.gableColor ?? style.upperColor ?? style.groundColor,
  bars: style.frame ? style.trim : null,
});
const roofOf = style => ({
  skin: style.roof,
  color: style.roofColor,
  rim: style.rim,
  cap: style.cap,
  thick: style.thick,
  eave: style.eave,
  end: style.end,
});

// 屋頂上的露台：壓頂石、挑出來的樑頭、上樓的小屋。從路上抬頭看，才知道上面是走得上去的
function terraceTop(s, h) {
  const top = h.y1 + 0.75;
  for (const z of [h.z0 + 0.1, h.z1 - 0.1]) s.box(h.w + 0.24, 0.11, 0.46, 'lime', '#cdc4b0', [0, top, z], { level: 0 });
  for (const x of [h.x0 + 0.1, h.x1 - 0.1]) s.box(0.46, 0.11, h.d - 0.5, 'lime', '#cdc4b0', [x, top, 0], { level: 0 });
  const beams = Math.max(3, Math.round(h.w / 1.1));
  for (let i = 0; i < beams; i++)
    s.box(0.16, 0.16, 0.3, 'timber', h.style.trim, [lerp(h.x0 + 0.35, h.x1 - 0.35, i / (beams - 1)), h.y1 - 0.2, h.z1 + 0.14], {
      isFlush: true,
    });
  const [w, d, high] = [Math.min(2, h.w * 0.36), Math.min(2.1, h.d * 0.4), 2];
  const [x, z] = [h.x1 - 0.3 - w / 2, h.z0 + 0.3 + d / 2];
  s.box(w, high, d, 'board', '#b8956c', [x, h.y1, z], { level: 0 });
  s.box(0.8, 1.7, 0.06, 'timber', h.style.trim, [x, h.y1 + 0.05, z + d / 2 + 0.02], { isFlush: true });
  const out = 0.25;
  for (const side of [-1, 1])
    for (const up of [1, -1])
      s.face(
        [
          [x + side * (w / 2 + out), h.y1 + high - 0.18, z - d / 2 - out],
          [x + side * (w / 2 + out), h.y1 + high - 0.18, z + d / 2 + out],
          [x, h.y1 + high + 0.85, z + d / 2 + out],
          [x, h.y1 + high + 0.85, z - d / 2 - out],
        ],
        'shingle',
        '#8d7f6c',
        { out: [side * up * 0.5, up, 0] },
      );
  for (const side of [-1, 1])
    s.face(
      [
        [x - w / 2, h.y1 + high, z + (side * d) / 2],
        [x + w / 2, h.y1 + high, z + (side * d) / 2],
        [x, h.y1 + high + 0.82, z + (side * d) / 2],
      ],
      'board',
      '#b8956c',
      { out: [0, 0, side] },
    );
}

const FORMS = {
  // 山牆朝街，最普通的一種；陡或緩由 rise 決定
  gable(s, house) {
    const h = common(house);
    body(s, house, h);
    roof(s, { w: h.w, d: h.d, y: h.y1, rise: h.rise, ...roofOf(h.style), gable: gableOf(h.style), sag: house.sag });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    if (h.rise > 2.2)
      s.opening('slit', {
        x: 0,
        y: h.y1 + h.rise * 0.2,
        z: h.z1,
        w: 0.55,
        h: 0.7,
        frame: h.style.trim,
        isLit: hash(house.seed, 70) < 0.4,
      });
    return h;
  },
  // 長邊朝街
  long(s, house) {
    const h = common(house);
    body(s, house, h);
    roof(s, {
      w: h.w,
      d: h.d,
      axis: 'x',
      y: h.y1,
      rise: h.rise,
      ...roofOf(h.style),
      gable: gableOf(h.style),
      sag: house.sag,
      hip: house.hip,
    });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 山牆頂端斜切一塊
  half: (s, house) => FORMS.gable(s, { ...house, isCut: true }),
  // 四面都是斜的
  hip(s, house) {
    const h = common(house);
    body(s, house, h);
    const axis = h.w > h.d ? 'x' : 'z';
    roof(s, { w: h.w, d: h.d, axis, y: h.y1, rise: h.rise, ...roofOf(h.style), hip: [1, 1] });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 樓上往街上挑出來
  jetty(s, house) {
    const h = common(house);
    const jetty = 0.62;
    const out = body(s, house, { ...h, z1: h.z1 - jetty, x0: h.x0 + 0.25, x1: h.x1 - 0.25, jetty });
    const front = h.z1 - jetty;
    const deep = out.z1 - h.z0;
    roof(s, {
      z: (out.z1 + h.z0) / 2,
      w: out.x1 - out.x0,
      d: deep,
      y: h.y1,
      rise: h.rise,
      ...roofOf(h.style),
      gable: gableOf(h.style),
      hip: [0, house.isCut ? 0.42 : 0],
    });
    openings(s, house, { x0: h.x0 + 0.25, x1: h.x1 - 0.25, z: front, rows: 1, style: h.style });
    openings(s, house, { x0: out.x0, x1: out.x1, z: out.z1, rows: h.storeys, start: 1, style: h.style });
    return { ...h, front };
  },
  // 旁邊靠著一間矮的，屋頂一路斜下去
  lean(s, house) {
    const h = common(house);
    const side = hash(house.seed, 71) < 0.5 ? -1 : 1;
    const split = side * h.w * 0.17; // 正屋和矮屋的界線
    const main = side > 0 ? { x0: h.x0, x1: split } : { x0: split, x1: h.x1 };
    const annex = side > 0 ? { x0: split, x1: h.x1 } : { x0: h.x0, x1: split };
    body(s, house, { ...h, ...main });
    const wide = main.x1 - main.x0;
    roof(s, { x: (main.x0 + main.x1) / 2, w: wide, d: h.d, y: h.y1, rise: h.rise, ...roofOf(h.style), gable: gableOf(h.style) });
    const low = 2.05;
    const back = h.z0 + 0.3;
    const front = h.z1 - 0.5;
    block(s, {
      ...annex,
      z0: back,
      z1: front,
      y1: low + GROUND,
      skin: h.style.annex ?? 'board',
      color: h.style.annexColor ?? '#b08d66',
    });
    const [inner, outer] = side > 0 ? [annex.x0, annex.x1 + 0.35] : [annex.x1, annex.x0 - 0.35];
    const high = Math.min(h.y1 - 0.15, low + 1.75);
    shed(s, {
      corners: [
        [inner, high, back - 0.3],
        [inner, high, front + 0.4],
        [outer, low, front + 0.4],
        [outer, low, back - 0.3],
      ],
      skin: h.style.annexRoof ?? h.style.roof,
      color: h.style.annexRoofColor ?? h.style.roofColor,
    });
    s.face(
      [
        [inner, low, front],
        [side > 0 ? annex.x1 : annex.x0, low + GROUND, front],
        [inner, high, front],
      ],
      h.style.annex ?? 'board',
      h.style.annexColor ?? '#b08d66',
      { out: [0, 0, 1] },
    );
    openings(s, house, { ...main, z: h.z1, rows: h.storeys, style: h.style });
    s.opening('barn', {
      x: (annex.x0 + annex.x1) / 2,
      y: GROUND,
      z: front,
      w: Math.min(1.5, (annex.x1 - annex.x0) * 0.66),
      h: 1.75,
      color: '#8a6f52',
      frame: h.style.trim,
    });
    return { ...h, main };
  },
  // 橫著的長屋，前面伸出一翼
  wing(s, house) {
    const h = common(house);
    const side = hash(house.seed, 72) < 0.5 ? -1 : 1;
    const split = lerp(h.z0, h.z1, 0.56);
    const arm = side > 0 ? { x0: h.x1 - h.w * 0.5, x1: h.x1 } : { x0: h.x0, x1: h.x0 + h.w * 0.5 };
    body(s, house, { ...h, z1: split });
    const roofing = roofOf(h.style);
    roof(s, {
      z: (h.z0 + split) / 2,
      w: h.w,
      d: split - h.z0,
      axis: 'x',
      y: h.y1,
      rise: h.rise * 0.86,
      ...roofing,
      gable: gableOf(h.style),
    });
    block(s, {
      ...arm,
      z0: split - 0.4,
      z1: h.z1,
      y1: h.y1,
      skin: h.style.wing ?? h.style.upper ?? h.style.ground,
      color: h.style.wingColor ?? h.style.upperColor ?? h.style.groundColor,
      frame: h.style.wing ? null : (h.style.frame ?? h.style.groundFrame),
      timber: h.style.trim,
    });
    const long = h.z1 - (h.z0 + split) / 2;
    roof(s, {
      x: (arm.x0 + arm.x1) / 2,
      z: h.z1 - long / 2,
      w: h.w * 0.5,
      d: long,
      y: h.y1,
      rise: h.rise,
      ...roofing,
      gable: gableOf(h.style),
    });
    openings(s, house, { ...arm, z: h.z1, rows: h.storeys, style: h.style, door: false });
    const rest = side > 0 ? { x0: h.x0, x1: arm.x0 } : { x0: arm.x1, x1: h.x1 };
    openings(s, house, { ...rest, z: split, rows: h.storeys, style: h.style });
    return { ...h, front: split };
  },
  // 屋頂折一次，像穀倉
  gambrel(s, house) {
    const h = common(house);
    body(s, house, h);
    const roofing = roofOf(h.style);
    const [u, up] = [h.w * 0.33, h.rise * 0.66];
    const end = 0.5;
    const eave = 0.35;
    const lift = 0.16;
    for (const side of [-1, 1]) {
      const strip = (a, b) =>
        shed(s, {
          corners: [
            [side * a[0], a[1], h.z0 - end],
            [side * a[0], a[1], h.z1 + end],
            [side * b[0], b[1], h.z1 + end],
            [side * b[0], b[1], h.z0 - end],
          ],
          skin: roofing.skin,
          color: roofing.color,
          thick: lift,
        });
      strip([0, h.y1 + h.rise], [u, h.y1 + up]);
      strip([u, h.y1 + up], [h.w / 2 + eave, h.y1 - 0.5]);
    }
    const { skin, color } = gableOf(h.style);
    for (const [z, out] of [
      [h.z1, 1],
      [h.z0, -1],
    ])
      s.face(
        [
          [h.x0, h.y1, z],
          [h.x1, h.y1, z],
          [u, h.y1 + up, z],
          [0, h.y1 + h.rise, z],
          [-u, h.y1 + up, z],
        ],
        skin,
        color,
        { out: [0, 0, out] },
      );
    s.opening('dark', { x: 0, y: h.y1 + 0.45, z: h.z1, w: 1.1, h: 1.2, frame: h.style.trim }); // 往閣樓吊東西的門
    s.pole([0, h.y1 + h.rise - 0.25, h.z1], [0, h.y1 + h.rise - 0.2, h.z1 + 1.25], 0.08, 'timber', h.style.trim, { level: 1 });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 長邊朝街，屋頂上開老虎窗
  dormers(s, house) {
    const h = FORMS.long(s, house);
    const count = h.w > 7 ? 2 : 1;
    const roofing = roofOf(h.style);
    for (let i = 0; i < count; i++) {
      const x = count > 1 ? (i - 0.5) * h.w * 0.46 : h.w * 0.12 * (hash(house.seed, 73) < 0.5 ? -1 : 1);
      const z = h.z1 - h.d * 0.12;
      const y = h.y1 + (h.rise * (h.z1 - z)) / (h.d / 2) - 0.1;
      const depth = Math.min(h.d * 0.36, ((1.35 + 0.1) / h.rise) * (h.d / 2) + 0.5);
      const [skin, color] = [h.style.upper ?? h.style.ground, h.style.upperColor ?? h.style.groundColor];
      block(s, {
        x0: x - 0.62,
        x1: x + 0.62,
        z0: z - depth,
        z1: z,
        y0: y,
        y1: y + 1.05,
        skin: skin === 'log' ? 'board' : skin,
        color,
        open: ['back'],
      });
      if (house.seed % 2)
        roof(s, {
          x,
          z: z - depth / 2,
          w: 1.24,
          d: depth,
          y: y + 1.05,
          rise: 0.62,
          ...roofing,
          eave: 0.18,
          end: 0.2,
          thick: 0.1,
          gable: gableOf(h.style),
          ridge: false,
        });
      else
        shed(s, {
          corners: [
            [x - 0.85, y + 1.6, z - depth],
            [x + 0.85, y + 1.6, z - depth],
            [x + 0.85, y + 1.05, z + 0.3],
            [x - 0.85, y + 1.05, z + 0.3],
          ],
          skin: roofing.skin,
          color: roofing.color,
        });
      s.opening('slit', { x, y: y + 0.16, z, w: 0.7, h: 0.76, frame: h.style.trim, isLit: hash(house.seed, 74 + i) < 0.6 });
    }
    return h;
  },
  // 牆角一座圓塔
  turret(s, house) {
    const h = common(house);
    const side = hash(house.seed, 75) < 0.5 ? -1 : 1;
    body(s, house, { ...h, z1: h.z1 - 0.5 });
    const axis = 'x';
    roof(s, {
      z: -0.25,
      w: h.w,
      d: h.d - 0.5,
      axis,
      y: h.y1,
      rise: h.rise,
      ...roofOf(h.style),
      gable: gableOf(h.style),
      hip: side > 0 ? [0, 1] : [1, 0],
    });
    const [r, x, z] = [1.45, side * (h.w / 2 - 1.05), h.z1 - 1.25];
    const top = h.y1 + 1.25;
    const sides = 8;
    for (let i = 0; i < sides; i++) {
      const point = k => [x + Math.cos((k / sides) * TAU + 0.39) * r, z + Math.sin((k / sides) * TAU + 0.39) * r];
      const [a, b] = [point(i), point(i + 1)];
      s.face(
        [
          [a[0], -0.4, a[1]],
          [b[0], -0.4, b[1]],
          [b[0], top, b[1]],
          [a[0], top, a[1]],
        ],
        h.style.tower ?? 'stone',
        h.style.towerColor ?? h.style.plinth,
        { out: [a[0] + b[0] - 2 * x, 0, a[1] + b[1] - 2 * z] },
      );
    }
    spire(s, { x, z, r: r + 0.42, y: top - 0.05, h: 3.3, sides, skin: h.style.roof, color: h.style.roofColor, turn: 0.39 });
    const face = r * Math.cos(Math.PI / sides);
    for (const up of [1.2, 1.2 + STOREY])
      if (up < top - 1) s.opening('slit', { x, y: GROUND + up, z: z + face, w: 0.5, h: 0.95, frame: h.style.trim, isLit: true });
    const rest = side > 0 ? { x0: h.x0, x1: x - r } : { x0: x + r, x1: h.x1 };
    openings(s, house, { ...rest, z: h.z1 - 0.5, rows: h.storeys, style: h.style });
    return { ...h, front: h.z1 - 0.5 };
  },
  // 方塔加一間矮屋
  tower(s, house) {
    const h = common(house);
    const side = hash(house.seed, 76) < 0.5 ? -1 : 1;
    const size = Math.min(3.5, h.w * 0.46);
    const keep = side > 0 ? { x0: h.x1 - size, x1: h.x1 } : { x0: h.x0, x1: h.x0 + size };
    const rest = side > 0 ? { x0: h.x0, x1: keep.x0 } : { x0: keep.x1, x1: h.x1 };
    const [skin, color] = [h.style.tower ?? h.style.ground, h.style.towerColor ?? h.style.groundColor];
    const high = h.y1 + 2.9;
    const back = h.z1 - 0.4 - size;
    block(s, { ...keep, z0: back, z1: h.z1 - 0.4, y0: -0.4, y1: high, skin, color });
    s.box(
      size + 0.3,
      0.22,
      size + 0.3,
      skin,
      h.style.trimStone ?? color,
      [(keep.x0 + keep.x1) / 2, high - 0.1, h.z1 - 0.4 - size / 2],
      { level: 1 },
    );
    spire(s, {
      x: (keep.x0 + keep.x1) / 2,
      z: h.z1 - 0.4 - size / 2,
      r: (size / 2 + 0.3) * Math.SQRT2,
      y: high + 0.1,
      h: 2.5,
      sides: 4,
      skin: h.style.roof,
      color: h.style.roofColor,
      turn: Math.PI / 4,
    });
    body(s, house, { ...h, ...rest });
    const wide = rest.x1 - rest.x0;
    roof(s, {
      x: (rest.x0 + rest.x1) / 2,
      w: wide,
      d: h.d,
      axis: 'x',
      y: h.y1,
      rise: h.rise,
      ...roofOf(h.style),
      end: 0.3,
      gable: gableOf(h.style),
    });
    openings(s, house, { ...rest, z: h.z1, rows: h.storeys, style: h.style });
    for (let up = 1.4; up < high - 1.2; up += 2.3)
      s.opening('slit', {
        x: (keep.x0 + keep.x1) / 2,
        y: GROUND + up,
        z: h.z1 - 0.4,
        w: 0.5,
        h: 1.0,
        frame: h.style.trimStone ?? h.style.trim,
        isLit: up > 2,
      });
    return { ...h, rest };
  },
  // 石砌的山牆高過屋頂，一階一階往上
  crow(s, house) {
    const h = common(house);
    body(s, house, h);
    roof(s, { w: h.w, d: h.d - 0.5, y: h.y1, rise: h.rise, ...roofOf(h.style), end: 0 });
    const steps = 5;
    const { skin, color } = { skin: h.style.gable ?? h.style.ground, color: h.style.gableColor ?? h.style.groundColor };
    for (const z of [h.z1 - 0.22, h.z0 + 0.22]) {
      for (let i = 0; i < steps; i++) {
        const wide = h.w * (1 - i / steps) + 0.12;
        s.box(wide, h.rise / steps + (i === steps - 1 ? 0.5 : 0.02), 0.44, skin, color, [0, h.y1 + (h.rise * i) / steps, z], {
          level: 0,
        });
        s.box(
          wide + 0.12,
          0.1,
          0.56,
          skin,
          h.style.trimStone ?? '#8f8a80',
          [0, h.y1 + (h.rise * (i + 1)) / steps + (i === steps - 1 ? 0.48 : 0), z],
          { level: 1 },
        );
      }
    }
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    s.opening('round', {
      x: 0,
      y: h.y1 + h.rise * 0.32,
      z: h.z1,
      w: 0.62,
      h: 0.75,
      frame: h.style.trimStone ?? h.style.trim,
      isLit: true,
    });
    return h;
  },
  // 兩個山牆並排，中間一條溝
  twin(s, house) {
    const h = common(house);
    body(s, house, h);
    const ratio = 0.42 + 0.16 * hash(house.seed, 77);
    const split = lerp(h.x0, h.x1, ratio);
    for (const [a, b, k] of [
      [h.x0, split, 1],
      [split, h.x1, 0.86],
    ])
      roof(s, {
        x: (a + b) / 2,
        w: b - a,
        d: h.d,
        y: h.y1,
        rise: h.rise * k * ((b - a) / (h.w / 2)) ** 0.6,
        ...roofOf(h.style),
        eave: 0.12,
        gable: gableOf(h.style),
      });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 外面有樓梯，門在二樓
  stairs(s, house) {
    const h = common(house);
    const side = hash(house.seed, 78) < 0.5 ? -1 : 1;
    const main = side > 0 ? { x0: h.x0, x1: h.x1 - 1.15 } : { x0: h.x0 + 1.15, x1: h.x1 };
    body(s, house, { ...h, ...main });
    const wide = main.x1 - main.x0;
    roof(s, {
      x: (main.x0 + main.x1) / 2,
      w: wide,
      d: h.d,
      axis: hash(house.seed, 79) < 0.5 ? 'x' : 'z',
      y: h.y1,
      rise: h.rise,
      ...roofOf(h.style),
      gable: gableOf(h.style),
      hip: [0.4, 0.4],
    });
    const wallAt = side > 0 ? main.x1 : main.x0;
    const middle = wallAt + side * 0.56;
    const [skin, color] = h.style.stairSkin ?? ['stone', h.style.plinth];
    const count = 9;
    const top = GROUND + STOREY - 0.2;
    const [from, to] = [h.z1 + 0.35, h.z1 - h.d * 0.52];
    if (s.finest < 1) {
      s.face(
        [
          [middle + side * 0.5, 0, from],
          [middle + side * 0.5, 0, to],
          [middle + side * 0.5, top, to],
        ],
        skin,
        color,
        { out: [side, 0, 0] },
      );
      s.face(
        [
          [middle - 0.5, 0, from],
          [middle + 0.5, 0, from],
          [middle + 0.5, top, to],
          [middle - 0.5, top, to],
        ],
        skin,
        color,
        { out: [0, 1, 1] },
      );
    } else {
      for (let i = 0; i < count; i++) {
        const [z, up] = [lerp(from, to, (i + 0.5) / count), (top * (i + 1)) / count];
        s.box(1.05, up + 0.4, (from - to) / count + 0.02, skin, color, [middle, -0.4, z], { level: 1 });
      }
    }
    s.box(1.05, top + 0.4, h.d * 0.2, skin, color, [middle, -0.4, to - h.d * 0.1], { level: 0 });
    s.opening('door', {
      x: wallAt,
      y: top,
      z: to - h.d * 0.1,
      facing: (side * Math.PI) / 2,
      w: 0.92,
      h: 1.95,
      color: h.style.door,
      frame: h.style.trim,
    });
    s.pole([middle + side * 0.5, top + 0.9, to - h.d * 0.2], [middle + side * 0.5, 0.95, from], 0.04, 'timber', h.style.trim, {
      level: 1,
    });
    for (const t of [0, 0.5, 1])
      s.pole(
        [middle + side * 0.5, lerp(0.05, top, t), lerp(from, to, t)],
        [middle + side * 0.5, lerp(0.95, top + 0.9, t), lerp(from, to, t)],
        0.035,
        'timber',
        h.style.trim,
        { level: 1 },
      );
    openings(s, house, { ...main, z: h.z1, rows: h.storeys, style: h.style });
    return { ...h, main };
  },
  // 圓的小屋：牆是一圈，頂是一個尖帽子
  round(s, house) {
    const h = common(house);
    const sides = s.finest > 1 ? 14 : 10;
    const r = Math.min(h.w, h.d) / 2;
    const turn = Math.PI / 2 - Math.PI / sides; // 有一面正對著門口
    for (let i = 0; i < sides; i++) {
      const point = (k, radius) => [Math.cos((k / sides) * TAU + turn) * radius, Math.sin((k / sides) * TAU + turn) * radius];
      const [a, b, c, e] = [point(i, r), point(i + 1, r), point(i + 1, r * (house.taper ?? 1)), point(i, r * (house.taper ?? 1))];
      s.face(
        [
          [a[0], -0.4, a[1]],
          [b[0], -0.4, b[1]],
          [c[0], h.y1, c[1]],
          [e[0], h.y1, e[1]],
        ],
        h.style.ground,
        h.style.groundColor,
        { out: [a[0] + b[0], 0, a[1] + b[1]] },
      );
    }
    spire(s, {
      x: 0,
      z: 0,
      r: r * (house.taper ?? 1) + (house.taper ? 0.12 : 0.7),
      y: h.y1 - (house.taper ? 0.02 : 0.35),
      h: h.rise + 0.35,
      sides,
      skin: h.style.roof,
      color: h.style.roofColor,
      turn,
    });
    const flat = r * Math.cos(Math.PI / sides);
    s.opening(h.style.doorKind ?? 'door', {
      x: 0,
      y: GROUND,
      z: flat,
      w: Math.min(0.95, r * 0.5),
      h: 1.85,
      color: h.style.door,
      frame: h.style.trim,
    });
    s.opening('slit', {
      x: flat * 0.95 * Math.sin(1.35),
      y: 1.3,
      z: flat * 0.95 * Math.cos(1.35),
      facing: 1.35,
      w: 0.45,
      h: 0.5,
      frame: h.style.trim,
      isLit: true,
    });
    return h;
  },
  // 屋頂一路蓋到地上
  aframe(s, house) {
    const h = common(house);
    const high = h.y1 + h.rise;
    const { skin, color } = roofOf(h.style);
    for (const side of [-1, 1])
      shed(s, {
        corners: [
          [0, high, h.z0 - 0.5],
          [0, high, h.z1 + 0.7],
          [side * (h.w / 2 + 0.35), 0.05, h.z1 + 0.35],
          [side * (h.w / 2 + 0.35), 0.05, h.z0 - 0.35],
        ],
        skin,
        color,
        thick: h.style.thick ?? 0.18,
      });
    for (const [z, out] of [
      [h.z1 - 0.3, 1],
      [h.z0 + 0.1, -1],
    ]) {
      s.face(
        [
          [h.x0, 0, z],
          [h.x1, 0, z],
          [0, high - 0.1, z],
        ],
        h.style.gable ?? 'board',
        h.style.gableColor ?? '#b89468',
        { out: [0, 0, out] },
      );
    }
    for (const side of [-1, 1])
      s.pole([side * (h.w / 2 + 0.3), 0, h.z1 + 0.45], [-side * 0.45, high + 0.75, h.z1 + 0.75], 0.09, 'timber', h.style.trim, {
        level: 1,
      }); // 兩根交叉的木頭高過屋脊
    s.opening('door', { x: 0, y: GROUND, z: h.z1 - 0.3, w: 1.0, h: 1.95, color: h.style.door, frame: h.style.trim });
    s.opening('window', {
      x: 0,
      y: GROUND + 2.75,
      z: h.z1 - 0.3,
      w: 0.7,
      h: 0.75,
      color: h.style.shutter,
      frame: h.style.trim,
      isLit: true,
    });
    return { ...h, front: h.z1 - 0.3 };
  },
  // 一條翻過來的船當屋頂
  boat(s, house) {
    const h = common(house);
    body(s, house, h);
    const stations = s.finest > 1 ? 9 : 6;
    const ribs = s.finest > 1 ? 7 : 4;
    const long = h.d / 2 + 1.0;
    const hull = (i, j) => {
      const v = (i / stations) * 2 - 1;
      const t = (j / ribs) * Math.PI;
      const narrow = Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 6)) || 0.02;
      return [
        Math.cos(t) * (h.w / 2 + 0.4) * narrow,
        h.y1 - 0.12 + Math.sin(t) * h.rise * (0.55 + 0.45 * narrow) + 0.5 * v ** 4,
        v * long,
      ];
    };
    for (let i = 0; i < stations; i++)
      for (let j = 0; j < ribs; j++) {
        const corners = [hull(i, j), hull(i + 1, j), hull(i + 1, j + 1), hull(i, j + 1)];
        const middle = corners.reduce((sum, c) => [sum[0] + c[0], sum[1] + c[1] - h.y1 + 0.5, sum[2] + c[2] * 0.3], [0, 0, 0]);
        for (const three of [
          [corners[0], corners[1], corners[2]],
          [corners[0], corners[2], corners[3]],
        ])
          s.face(three, 'board', j % 2 ? h.style.roofColor : (h.style.cap ?? h.style.roofColor), { out: middle });
      }
    // 前後兩端：船底以下的牆補到牆面的位置
    for (const sign of [-1, 1]) {
      const v = (sign * h.d) / 2 / long;
      const narrow = Math.sqrt(1 - Math.abs(v) ** 6);
      const arc = Array.from({ length: ribs + 1 }, (_, j) => {
        const t = (j / ribs) * Math.PI;
        return [
          Math.cos(t) * (h.w / 2 + 0.4) * narrow,
          h.y1 - 0.1 + Math.sin(t) * h.rise * (0.55 + 0.45 * narrow) + 0.5 * v ** 4,
          (sign * h.d) / 2,
        ];
      });
      s.face(arc, 'board', h.style.gableColor ?? h.style.groundColor, { out: [0, 0, sign] });
    }
    s.pole([0, h.y1 + h.rise * 0.62, -long - 0.1], [0, h.y1 + h.rise + 0.02, 0], 0.07, 'timber', h.style.trim, { level: 1 }); // 龍骨
    s.pole([0, h.y1 + h.rise + 0.02, 0], [0, h.y1 + h.rise * 0.62, long + 0.1], 0.07, 'timber', h.style.trim, { level: 1 });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: 1, style: h.style });
    return h;
  },
  // 一整片往後斜的屋頂
  mono(s, house) {
    const h = common(house);
    const high = h.y1 + h.rise * 0.62;
    block(s, { ...h, skin: h.style.ground, color: h.style.groundColor, frame: h.style.groundFrame, timber: h.style.trim });
    const { skin, color } = gableOf(h.style);
    s.face(
      [
        [h.x0, h.y1, h.z1],
        [h.x1, h.y1, h.z1],
        [h.x1, high, h.z1],
        [h.x0, high, h.z1],
      ],
      skin,
      color,
      { out: [0, 0, 1] },
    );
    for (const [x, out] of [
      [h.x0, -1],
      [h.x1, 1],
    ])
      s.face(
        [
          [x, h.y1, h.z0],
          [x, h.y1, h.z1],
          [x, high, h.z1],
        ],
        skin,
        color,
        { out: [out, 0, 0] },
      );
    shed(s, {
      corners: [
        [h.x0 - 0.4, high + 0.12, h.z1 + 0.55],
        [h.x1 + 0.4, high + 0.12, h.z1 + 0.55],
        [h.x1 + 0.4, h.y1 - 0.12, h.z0 - 0.5],
        [h.x0 - 0.4, h.y1 - 0.12, h.z0 - 0.5],
      ],
      ...roofOf(h.style),
    });
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 平的屋頂，四周一圈矮牆，上面有人曬東西
  flat(s, house) {
    const h = common(house);
    body(s, house, h);
    s.face(
      [
        [h.x0, h.y1, h.z0],
        [h.x1, h.y1, h.z0],
        [h.x1, h.y1, h.z1],
        [h.x0, h.y1, h.z1],
      ],
      'plaster',
      '#a99f8c',
      { out: [0, 1, 0] },
    );
    const [skin, color] = [h.style.upper ?? h.style.ground, h.style.upperColor ?? h.style.groundColor];
    for (const [x, z, w, d] of [
      [0, h.z1 - 0.14, h.w, 0.28],
      [0, h.z0 + 0.14, h.w, 0.28],
      [h.x0 + 0.14, 0, 0.28, h.d],
      [h.x1 - 0.14, 0, 0.28, h.d],
    ])
      s.box(w, 0.75, d, skin, color, [x, h.y1, z], { level: 0 });
    terraceTop(s, h);
    for (const side of [-1, 1]) s.drum(0.05, 0.06, 2.1, 'timber', h.style.trim, [side * h.w * 0.32, h.y1, 0.3], { sides: 5, level: 0 });
    const cloths = ['#8fa0a8', '#d9cfb8', '#a8654f', '#c9b48e'];
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * h.w * 0.2;
      const c = cloths[(i + house.seed) % 4];
      for (const out of [1, -1])
        s.face(
          [
            [x - 0.5, h.y1 + 0.95, 0.3],
            [x + 0.5, h.y1 + 1.0, 0.3],
            [x + 0.5, h.y1 + 1.98, 0.3],
            [x - 0.5, h.y1 + 1.98, 0.3],
          ],
          'linen',
          c,
          { out: [0, 0, out] },
        );
    }
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
  // 塌了一角，用帆布蓋著，還有人住
  patched(s, house) {
    const h = common(house);
    body(s, house, h);
    const gap = h.z1 - h.d * 0.38;
    const sound = gap - h.z0;
    roof(s, { z: (h.z0 + gap) / 2, w: h.w, d: sound, y: h.y1, rise: h.rise, ...roofOf(h.style), end: 0.12, gable: gableOf(h.style) });
    s.pole([0, h.y1 + h.rise + 0.05, gap - 0.4], [0, h.y1 + h.rise * 0.94, h.z1 + 0.3], 0.09, 'timber', h.style.trim, { level: 0 });
    for (const side of [-1, 1]) {
      const cloth = [
        [0, h.y1 + h.rise * 0.93, h.z1 + 0.2],
        [0, h.y1 + h.rise + 0.02, gap - 0.2],
        [side * (h.w / 2 + 0.3), h.y1 - 0.05, gap - 0.2],
        [side * (h.w / 2 + 0.15), h.y1 + 0.12, h.z1 + 0.1],
      ];
      for (const up of [1, -1]) s.face(cloth, 'linen', side > 0 ? '#c9bb98' : '#b9ab8a', { out: [side * up, up, 0] });
      for (let i = 0; i < 3; i++)
        s.pole(
          [0, h.y1 + h.rise - 0.05, gap + 0.6 + i * 0.75],
          [side * h.w * 0.5, h.y1, gap + 0.6 + i * 0.75],
          0.05,
          'timber',
          h.style.trim,
          { level: 2 },
        );
    }
    openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
    return h;
  },
};

// 山牆朝街而且要斜切時，借 gable 的做法，只換屋頂
FORMS.half = (s, house) => {
  const h = common(house);
  body(s, house, h);
  const isWide = house.seed % 2 === 0;
  roof(s, {
    w: h.w,
    d: h.d,
    axis: isWide ? 'x' : 'z',
    y: h.y1,
    rise: h.rise,
    ...roofOf(h.style),
    gable: gableOf(h.style),
    hip: [0.46, 0.46],
  });
  openings(s, house, { x0: h.x0, x1: h.x1, z: h.z1, rows: h.storeys, style: h.style });
  return h;
};

// 門廊：老樣子是一片斜頂；也可以是拱廊，或二樓的陽台
function porch(s, house) {
  const { style, width: w, depth: d } = house;
  const z = d / 2;
  const reach = PORCH_REACH;
  const kind = style.porch ?? 'roof';
  s.box(
    w,
    0.16,
    reach + 0.3,
    kind === 'arcade' ? 'stone' : 'timber',
    kind === 'arcade' ? style.plinth : '#8f7354',
    [0, 0.02, z + reach / 2],
    { level: 0 },
  );
  if (kind === 'arcade') {
    const bays = Math.max(2, Math.round(w / 2.3));
    const [skin, color] = [style.ground, style.groundColor];
    for (let i = 0; i <= bays; i++)
      s.box(0.46, 2.0, 0.46, skin, color, [lerp(-w / 2 + 0.23, w / 2 - 0.23, i / bays), 0.1, z + reach - 0.1], { level: 0 });
    const each = (w - 0.46) / bays;
    for (let i = 0; i < bays; i++) {
      const middle = -w / 2 + 0.23 + (i + 0.5) * each;
      const r = each / 2 - 0.22;
      const shape = new THREE.Shape();
      shape.moveTo(-each / 2, 0);
      shape.lineTo(-r, 0);
      shape.absellipse(0, 0, r, 0.62, Math.PI, 0, true);
      shape.lineTo(each / 2, 0);
      shape.lineTo(each / 2, 0.95);
      shape.lineTo(-each / 2, 0.95);
      s.solid(
        new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: s.finest > 1 ? 7 : 3 }),
        skin,
        color,
        [middle, 2.08, z + reach - 0.28],
        { level: 0 },
      );
    }
    shed(s, {
      corners: [
        [-w / 2 - 0.15, 3.75, z],
        [w / 2 + 0.15, 3.75, z],
        [w / 2 + 0.15, 3.02, z + reach + 0.4],
        [-w / 2 - 0.15, 3.02, z + reach + 0.4],
      ],
      skin: style.roof,
      color: style.roofColor,
    });
    return;
  }
  const posts = kind === 'balcony' || w > 7.6 ? [-1, 0, 1] : [-1, 1];
  for (const side of posts)
    s.drum(0.09, 0.11, 2.45, 'timber', style.post ?? '#d0ad84', [side * (w / 2 - 0.15), 0, z + reach], { sides: 6, level: 0 });
  if (kind === 'balcony' && (house.storeys ?? 1) > 1) {
    s.box(w + 0.1, 0.16, reach + 0.25, 'timber', '#8f7354', [0, 2.42, z + reach / 2], { level: 0 });
    s.box(w + 0.1, 0.09, 0.09, 'timber', style.trim, [0, 3.42, z + reach], { level: 0 });
    const bars = Math.round(w / 0.4);
    for (let i = 0; i <= bars; i++)
      s.box(0.05, 0.86, 0.05, 'timber', style.trim, [lerp(-w / 2, w / 2, i / bars), 2.56, z + reach], { level: 1 });
    return;
  }
  const low = 2.5;
  shed(s, {
    corners: [
      [-w / 2 - 0.25, low + 0.55, z - 0.05],
      [w / 2 + 0.25, low + 0.55, z - 0.05],
      [w / 2 + 0.25, low, z + reach + 0.4],
      [-w / 2 - 0.25, low, z + reach + 0.4],
    ],
    skin: style.porchRoof ?? style.roof,
    color: style.porchRoofColor ?? style.roofColor,
  });
  for (const side of posts)
    s.pole(
      [side * (w / 2 - 0.15), 1.95, z + reach],
      [side * (w / 2 - 0.15) - (Math.sign(side) || 1) * 0.55, 2.52, z + reach],
      0.05,
      'timber',
      style.trim,
      { sides: 4, level: 2 },
    );
}

// 房子下面：石腳，或一排木樁
function footing(s, house, deep) {
  const { style, width: w, depth: d, raised = 0 } = house;
  if (!raised) {
    if (house.form !== 'round')
      s.box(w + 0.26, deep + 0.34, d + 0.26, 'stone', style.plinth, [0, -deep - 0.1, 0], { level: 0, isCovered: true });
    return;
  }
  s.box(w + 0.2, 0.2, d + 0.2, 'timber', style.trim, [0, 0, 0], { level: 0 });
  const row = s.finest > 0 ? [-1, 0, 1] : [-1, 1];
  for (const i of row)
    for (const j of row)
      s.drum(0.13, 0.15, deep + 0.6, 'timber', '#8f7a62', [i * (w / 2 - 0.2), -deep - 0.6, j * (d / 2 - 0.2)], {
        sides: s.finest > 1 ? 7 : 4,
        level: 0,
      });
  if (!house.porch) return;
  // 兩級木階，兩邊各一根斜木托著
  for (const side of [-0.7, 0.7])
    s.pole([side, 0, d / 2 + PORCH_REACH + 0.05], [side, -0.72, d / 2 + PORCH_REACH + 1.05], 0.05, 'timber', style.trim, {
      level: 1,
      sides: 4,
    });
  for (const [k, drop] of [
    [0, 0.24],
    [1, 0.46],
  ])
    s.box(1.6, 0.12, 0.42, 'timber', '#a08a6a', [0, -drop, d / 2 + PORCH_REACH + 0.32 + k * 0.36], { level: 1 });
}

// deep：房子最低的一角比地板低多少；finest：畫到第幾級的細節
export function sketchHouse(house, deep, finest) {
  const s = new Sketch(finest);
  footing(s, house, deep);
  const shape = FORMS[house.form](s, house);
  if (house.form !== 'round' && house.form !== 'aframe' && house.form !== 'tower' && house.form !== 'lean')
    sideWindows(s, house, { ...shape, ...(shape.main ?? {}), style: house.style });
  if (house.porch) porch(s, house);
  if (house.chimney) {
    const kind = house.chimney === true ? 'square' : house.chimney;
    const side = hash(house.seed, 81) < 0.5 ? -1 : 1;
    const { x0, x1, z0, z1 } = { ...shape, ...(shape.main ?? {}), ...(shape.rest ?? {}) };
    const outside = kind === 'stack';
    const x = outside ? (side > 0 ? x1 + 0.28 : x0 - 0.28) : lerp(x0, x1, 0.5 + side * (0.12 + 0.2 * hash(house.seed, 82)));
    const z = lerp(z0, z1, outside ? 0.4 : 0.22 + 0.4 * hash(house.seed, 83));
    if (house.form === 'round')
      chimney(s, { kind, x: 0.5, z: -0.6, y0: shape.y1, top: shape.y1 + house.rise + 0.35, wide: 0.55, color: house.style.stack });
    else
      chimney(s, {
        kind,
        x,
        z,
        y0: outside ? -deep - 0.2 : 0.4,
        top: shape.y1 + house.rise + 0.35 + 0.55 * hash(house.seed, 84),
        wide: kind === 'round' ? 0.95 : 0.66 + 0.2 * hash(house.seed, 85),
        color: house.style.stack,
      });
  }
  addTrade(s, house, shape);
  return s;
}
