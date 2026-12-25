// 北大路上看得到的東西：湊隊伍的木板、六塊很矮的牌子、斷輪疊成的塔、一朵花。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { barrel, bench, wheel } from '../../places/fittings.js';
import { drawText } from '../../places/drawn-text.js';
import { PropBatch, beam, box, drum, headingOf, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { SIGNS } from './plan.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
const all = (batch, name, materials, tall, within) =>
  batch.build(name, materials).map(mesh => ({ mesh, ...(within ? { within } : { tall }), castsShadow: true }));

// 湊隊伍的木板：上面一道一道，湊成幾隊劃幾道
export function createPartyBoard(materials) {
  const batch = new PropBatch();
  const { board } = SPOTS;
  const put = options => beside(batch, board, options);
  for (const forward of [-0.8, 0.8]) put({ forward, height: -0.15 })(drum(0.05, 0.065, 2.0, 6), 'wood', DARK_WOOD);
  put({ height: 0.85, turn: -Math.PI / 2 })(box(1.8, 0.95, 0.06), 'wood', WOOD);
  const face = new THREE.Mesh(
    placeAt(board, new THREE.PlaneGeometry(1.72, 0.88).translate(0, 0.475, 0.034), { height: 0.85, turn: -Math.PI / 2 }),
    drawText(512, 262, context => {
      context.textAlign = 'center';
      context.font = '600 40px "Noto Serif TC", "Songti TC", serif';
      context.fillText('今天出去，今天回來', 256, 62);
      context.lineWidth = 7;
      for (let i = 0; i < 11; i++) {
        const group = Math.floor(i / 5);
        const inGroup = i % 5;
        const x = 96 + group * 130 + inGroup * 20;
        context.beginPath();
        if (inGroup === 4) {
          context.moveTo(x - 92, 190);
          context.lineTo(x - 8, 120);
        } else {
          context.moveTo(x, 112 + 6 * Math.sin(i * 2));
          context.lineTo(x + 4, 198);
        }
        context.stroke();
      }
    }),
  );
  face.geometry.computeBoundingSphere();
  face.name = 'party-board';
  bench(put({ right: 0.9, forward: 2.2, turn: -Math.PI / 2 }), { length: 1.6 });
  barrel(put({ right: 0.9, forward: 3.6 }), { radius: 0.28, height: 0.72 });
  for (let i = 0; i < 9; i++)
    put({ right: -2.4 + 0.5 * hash(i, 881), forward: -1.2 + 0.32 * i })(rock(0.08 + 0.05 * hash(i, 882), i), 'plain', '#9a958a'); // 他站的地方前面，一排小石子：走到哪裡了
  return {
    solids: [
      { x: board.x, y: board.y, radius: 0.7 },
      { ...offsetFrom(board, 0.9, 2.2), radius: 0.6 },
    ],
    meshes: [...all(batch, 'party', materials, 1.6), { mesh: face, tall: 0.8 }],
  };
}

// 很矮的牌子
export function createLowSigns(materials) {
  const batch = new PropBatch();
  const faces = [];
  for (const sign of SIGNS) {
    beside(batch, sign, { height: -0.12 })(drum(0.025, 0.035, 0.42, 6), 'wood', DARK_WOOD);
    beside(batch, sign, { height: 0.24, turn: -Math.PI / 2 + 0.55 })(box(0.62, 0.21, 0.03), 'wood', WOOD);
    const plate = new THREE.Mesh(
      placeAt(sign, new THREE.PlaneGeometry(0.59, 0.19).translate(0, 0.105, 0.017), { height: 0.24, turn: -Math.PI / 2 + 0.55 }),
      drawText(384, 124, context => {
        context.textAlign = 'center';
        context.font = '600 34px "Noto Serif TC", "Songti TC", serif';
        context.fillText(sign.text, 192, 74, 360);
      }),
    );
    plate.geometry.computeBoundingSphere();
    plate.name = 'low-sign';
    faces.push({ mesh: plate, within: 60 });
  }
  return {
    solids: SIGNS.map(({ x, y }) => ({ x, y, radius: 0.18 })),
    meshes: [...all(batch, 'low-signs', materials, 0.4, 90), ...faces],
  };
}

// 斷輪坡：每天換下來的輪子疊成一座塔，最底下的長了草
// 旁邊三根長桿搭成架子，最大的那個輪子掛在最上面，風來了會轉。兩頭的稜線上都看得到
const RACK = { right: -3.1, forward: 0.4, height: 8.6, spread: 2.3, wheel: 1.55, hangs: 6.3 };
function createWheelRack(quality, materials, clock) {
  const batch = new PropBatch();
  const { cairn } = SPOTS;
  const isFine = quality.name === 'desktop';
  const top = { ...offsetFrom(cairn, RACK.right, RACK.forward), tx: cairn.tx, ty: cairn.ty };
  const place = (geometry, material, color, variation) => batch.add(placeAt(top, geometry), material, color, variation);
  const feet = [
    [-1, 0.7],
    [1, 0.7],
    [0, -1.25],
  ].map(([x, z]) => new THREE.Vector3(x * RACK.spread, -0.5, z * RACK.spread));
  const crown = new THREE.Vector3(0, RACK.height, 0);
  for (const foot of feet) {
    const beyond = crown.clone().sub(foot).multiplyScalar(1.09).add(foot); // 桿頭交叉穿出去一截
    place(beam(foot, beyond, 0.13, { sides: isFine ? 8 : 5, tipRadius: 0.075 }), 'wood', '#b99a72');
  }
  for (let i = 0; i < (isFine ? 7 : 3); i++)
    place(
      new THREE.TorusGeometry(0.2 - 0.008 * i, 0.028, 5, 10).rotateX(Math.PI / 2).translate(0, RACK.height - 0.24 + i * 0.07, 0),
      'rope',
      '#c9ad78',
    );
  // 桿子之間綁著橫木，掛小一號的輪子：每個都斷在不同的地方
  const between = (a, b, up) => {
    const t = (up + 0.5) / (RACK.height + 0.5);
    return [feet[a], feet[b]].map(foot => foot.clone().lerp(crown, t));
  };
  [
    [0, 2, 2.5, 0.52],
    [1, 2, 3.2, 0.44],
    [0, 1, 1.75, 0.6],
  ].forEach(([a, b, up, radius], i) => {
    const [from, to] = between(a, b, up);
    place(beam(from, to, 0.06, { sides: 6 }), 'wood', '#a5876a');
    const middle = from.clone().lerp(to, 0.5);
    const turn = Math.atan2(-(to.z - from.z), to.x - from.x);
    const put = geometry =>
      geometry
        .translate(0, -radius, 0)
        .rotateY(turn)
        .translate(middle.x, middle.y - radius - 0.32, middle.z);
    wheel((geometry, material, color) => place(put(geometry), material, i === 1 ? '#8f7f68' : color), radius);
    place(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 4).translate(middle.x, middle.y - 0.17, middle.z), 'rope', '#b59b6d');
  });
  // 從桿頭拉到地上的繩子，綁滿舊車篷的布條
  const cloths = ['#a8483a', '#d9cfb8', '#4f6f94', '#c9a04a', '#6b8a5c'];
  for (const [side, peg] of [
    [-1, new THREE.Vector3(-6.4, 0, 2.6)],
    [1, new THREE.Vector3(5.2, 0, 4.4)],
  ]) {
    const at = t =>
      crown
        .clone()
        .lerp(peg, t)
        .add(new THREE.Vector3(0, -0.8 * Math.sin(t * Math.PI), 0));
    const many = isFine ? 13 : 7;
    for (let i = 0; i < many; i++) {
      place(beam(at(i / many), at((i + 1) / many), 0.016, { sides: 4 }), 'rope', '#b59b6d');
      if (i === many - 1) continue;
      const knot = at((i + 0.5) / many);
      const [wide, drop, blown] = [0.24 + 0.1 * hash(i, side, 895), 0.55 + 0.6 * hash(i, side, 896), 0.25 + 0.3 * hash(i, side, 897)];
      const strip = new THREE.PlaneGeometry(wide, drop, 1, 3).translate(0, -drop / 2, 0);
      const { position } = strip.attributes;
      for (let k = 0; k < position.count; k++) position.setZ(k, blown * (position.getY(k) / drop) ** 2 * drop);
      const shape = strip.rotateY(0.9 * side + 1.4 * (hash(i, side, 898) - 0.5)).translate(knot.x, knot.y, knot.z);
      const tint = cloths[(i + (side > 0 ? 2 : 0)) % cloths.length];
      for (const face of [flipped(shape), shape]) place(face, 'linen', tint);
    }
    place(box(0.1, 0.6, 0.1).translate(peg.x, -0.25, peg.z), 'wood', '#a5876a');
  }
  // 最大的輪子自己一個網格，才轉得動
  const big = new PropBatch();
  const part = (geometry, material, color) => big.add(geometry, material, color);
  const r = RACK.wheel;
  part(new THREE.TorusGeometry(r, 0.085, isFine ? 8 : 5, isFine ? 36 : 18), 'wood', '#b08d66');
  part(new THREE.TorusGeometry(r + 0.075, 0.026, 4, isFine ? 36 : 18), 'iron', '#4b4845');
  part(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12).rotateX(Math.PI / 2), 'wood', '#a5876a');
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * TAU;
    const reach = i === 3 ? 0.55 : r; // 少半根輻條
    part(new THREE.CylinderGeometry(0.035, 0.045, reach, 6).translate(0, reach / 2, 0).rotateZ(angle), 'wood', '#cbb08a');
  }
  const wheels = big.build('great-wheel', materials);
  const base = placeAt(
    top,
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, RACK.hangs, 0], 3)),
  );
  const [x, y, z] = base.attributes.position.array;
  for (const mesh of wheels) {
    mesh.position.set(x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = headingOf(top);
  }
  place(
    new THREE.CylinderGeometry(0.02, 0.02, RACK.height - RACK.hangs - r, 5).translate(0, (RACK.height + RACK.hangs + r) / 2, 0),
    'rope',
    '#b59b6d',
  );
  return {
    solids: feet.map(foot => ({ ...offsetFrom(top, foot.x, -foot.z), radius: 0.3 })),
    meshes: [...all(batch, 'wheel-rack', materials, 9), ...wheels.map(mesh => ({ mesh, tall: 4, castsShadow: true }))],
    update() {
      const t = clock.value;
      for (const mesh of wheels) mesh.rotation.z = 0.32 * t + 0.9 * Math.sin(t * 0.23) + 0.3 * Math.sin(t * 0.61);
    },
  };
}
// 薄布的另外一面
function flipped(geometry) {
  const other = geometry.clone().toNonIndexed();
  const { array } = other.attributes.position;
  for (let i = 0; i < array.length; i += 9)
    for (let k = 0; k < 3; k++) [array[i + k], array[i + 3 + k]] = [array[i + 3 + k], array[i + k]];
  return other;
}

export function createCairn(quality, materials, clock) {
  const rack = createWheelRack(quality, materials, clock);
  const batch = new PropBatch();
  const { cairn } = SPOTS;
  const isFine = quality.name === 'desktop';
  const layers = 13;
  for (let i = 0; i < layers; i++) {
    const place = beside(batch, cairn, {
      right: 0.13 * (hash(i, 891) - 0.5),
      forward: 0.13 * (hash(i, 892) - 0.5),
      height: 0.07 + i * 0.125,
      turn: i * 1.7,
    });
    const lay = (geometry, material, color) =>
      place(geometry.translate(0, -0.52, 0).rotateX(Math.PI / 2 + 0.05 * (hash(i, 893) - 0.5)), material, i < 4 ? '#8f7f68' : color);
    if (isFine || i % 2 === 0) wheel(lay, 0.52);
    else
      beside(batch, cairn, { height: 0.07 + i * 0.125 })(
        new THREE.TorusGeometry(0.52, 0.05, 4, 10).rotateX(Math.PI / 2),
        'wood',
        '#b08d66',
      );
  }
  for (const [right, forward, turn] of [
    [1.3, 0.3, 0.4],
    [-1.1, -0.9, 2.2],
    [0.6, 1.5, 1.2],
  ]) {
    beside(batch, cairn, { right, forward, turn })(
      (() => new THREE.TorusGeometry(0.5, 0.045, 6, isFine ? 20 : 10).rotateX(-1.25).translate(0, 0.2, 0))(),
      'wood',
      '#a5876a',
    );
  }
  for (let i = 0; i < 9; i++)
    beside(batch, cairn, { right: Math.cos(i * 0.7) * 0.75, forward: Math.sin(i * 0.7) * 0.75 })(
      new THREE.ConeGeometry(0.05, 0.42, 4).rotateZ(0.3 * (hash(i, 894) - 0.5)),
      'plain',
      i % 2 ? '#7a9048' : '#66823f',
      0.3,
    );
  // 路上那一塊突起來的石頭
  const bump = { ...pointOnRoad(STOP_AT.hill + 12, -1.3) };
  beside(batch, bump, { height: 0.0 })(rock(0.42, 97, { flatness: 0.42 }), 'plain', '#8f8b81');
  return {
    solids: [{ x: cairn.x, y: cairn.y, radius: 0.75 }, ...rack.solids],
    meshes: [...all(batch, 'cairn', materials, 1.7, quality.name === 'phone' ? 140 : null), ...rack.meshes],
    update: rack.update,
  };
}

// 那朵花：路邊只有這一朵是紅的
export function createFlower(materials) {
  const batch = new PropBatch();
  const { flower } = SPOTS;
  const put = options => beside(batch, flower, options);
  put({})(new THREE.CylinderGeometry(0.007, 0.01, 0.42, 5).translate(0, 0.21, 0).rotateZ(0.12), 'plain', '#5f7f3c');
  for (const side of [-1, 1])
    put({ height: 0.12 })(
      new THREE.SphereGeometry(0.06, 6, 4)
        .scale(1.5, 0.25, 0.6)
        .rotateZ(side * 0.5)
        .translate(side * 0.07, 0, 0),
      'plain',
      '#66823f',
    );
  for (let i = 0; i < 6; i++) {
    const petal = new THREE.SphereGeometry(0.05, 7, 5)
      .scale(0.7, 0.25, 1.25)
      .translate(0, 0, 0.055)
      .rotateX(-0.45)
      .rotateY((i / 6) * TAU);
    put({ right: -0.05, height: 0.43 })(petal, 'plain', i % 2 ? '#c9402f' : '#d6503c', 0.1);
  }
  put({ right: -0.05, height: 0.44 })(new THREE.SphereGeometry(0.028, 7, 5), 'plain', '#e8c14a');
  // 一圈小石頭，怕車子壓到
  for (let i = 0; i < 7; i++)
    put({ right: Math.cos((i / 7) * TAU) * 0.3, forward: Math.sin((i / 7) * TAU) * 0.3 })(
      rock(0.06, i, { flatness: 0.7 }),
      'plain',
      '#b0aa9c',
    );
  return { solids: [], meshes: all(batch, 'flower', materials, 0.4, 70) };
}
