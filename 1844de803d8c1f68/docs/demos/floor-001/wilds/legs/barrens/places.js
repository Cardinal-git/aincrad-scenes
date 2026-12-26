// 荒野上看得到的東西：伸到乾地上的碼頭、停在湖底的船、直直的溝、趴下來聽的地方、插滿枴杖的桶。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { barrel, clothesline, crate } from '../../places/fittings.js';
import { PropBatch, beam, box, cone, drum, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { seatMark } from '../../places/seats.js';
import { sticksBarrel } from '../../places/walking-sticks.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { BOAT, FURROWS, GAUGE, JETTY, JETTY_TOP, LISTEN, STUCK, alongFurrow } from './plan.js';

const WOOD = '#a89a84';
const DARK_WOOD = '#7f7260';
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);

export function createJetty(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  // 高度從碼頭的木板算起，不是從腳下的地面
  const put = ({ right = 0, forward = 0, height = 0, turn = 0 }) => {
    const { x, y } = offsetFrom(JETTY, right, forward);
    return (geometry, material, color, variation) =>
      batch.add(
        geometry.rotateY(turn + Math.atan2(JETTY.ty, JETTY.tx) - Math.PI / 2).translate(x, JETTY_TOP + height, -y),
        material,
        color,
        variation,
      );
  };
  const every = isFine ? 0.33 : 0.8;
  for (let forward = 0, i = 0; forward < JETTY.long; forward += every, i++) {
    if (hash(i, 1001) < 0.05) continue; // 少了幾片
    put({ forward, height: -0.07, turn: 0.03 * (hash(i, 1002) - 0.5) })(
      box(JETTY.half * 2 + 0.16 * hash(i, 1003), 0.07, every - 0.04),
      'driftwood',
      i % 4 ? WOOD : '#94856f',
      0.2,
    );
  }
  put({ forward: -1.2, height: -0.33 })(box(JETTY.half * 1.8, 0.07, 2.6).rotateX(0.23), 'driftwood', WOOD); // 走上去的斜板
  // 樁一直往下，越往外越長：以前的水有這麼深。隔一根高出木板，綁船用
  for (let forward = 1; forward <= JETTY.long; forward += 4)
    for (const right of [-JETTY.half, JETTY.half]) {
      const at = offsetFrom(JETTY, right, forward);
      const ground = groundHeight(at.x, at.y);
      const long = JETTY_TOP - ground + 0.3 + (((forward - 1) / 4) % 2 ? 0.75 : -0.06);
      batch.add(drum(0.1, 0.13, long, 8).translate(at.x, ground - 0.3, -at.y), 'driftwood', DARK_WOOD, 0.2);
      // 水曾經到過的地方，一圈一圈的白印
      for (let k = 1; k < 5; k++) {
        const up = JETTY_TOP - 0.55 - k * 0.42;
        if (up > ground + 0.2) batch.add(drum(0.134, 0.134, 0.035, 8).translate(at.x, up, -at.y), 'plain', '#cfc8b6', 0.1);
      }
    }
  for (const right of [-JETTY.half * 0.8, JETTY.half * 0.8])
    batch.add(
      beam(
        new THREE.Vector3(offsetFrom(JETTY, right, 0.3).x, JETTY_TOP - 0.14, -offsetFrom(JETTY, right, 0.3).y),
        new THREE.Vector3(
          offsetFrom(JETTY, right, JETTY.long - 0.2).x,
          JETTY_TOP - 0.14,
          -offsetFrom(JETTY, right, JETTY.long - 0.2).y,
        ),
        0.07,
        { sides: 5 },
      ),
      'driftwood',
      DARK_WOOD,
    );
  // 坐在尾端釣魚的地方：腳垂在外面
  const end = (geometry, material, color) =>
    batch.add(
      geometry
        .rotateY(Math.atan2(JETTY.ty, JETTY.tx) + Math.PI / 2)
        .translate(offsetFrom(JETTY, 0.3, JETTY.long - 0.35).x, JETTY_TOP, -offsetFrom(JETTY, 0.3, JETTY.long - 0.35).y),
      material,
      color,
    );
  end(seatMark(0.7, 0.01), 'seat');
  barrel(put({ right: -0.62, forward: JETTY.long - 1.6 }), { radius: 0.2, height: 0.42 }); // 裝魚的桶，空的
  // 量水位的木尺：一格一格往下，最下面一格離地還有一段
  const foot = groundHeight(GAUGE.x, GAUGE.y);
  const rule = JETTY_TOP + 0.7 - foot;
  batch.add(box(0.15, rule + 0.4, 0.06).translate(GAUGE.x, foot - 0.4, -GAUGE.y), 'driftwood', '#c9bfa8');
  for (let k = 0; k < rule / 0.2; k++)
    batch.add(box(k % 5 ? 0.075 : 0.13, 0.016, 0.066).translate(GAUGE.x, foot + 0.12 + k * 0.2, -GAUGE.y), 'plain', '#3a332a', 0);
  const solids = [{ x: GAUGE.x, y: GAUGE.y, radius: 0.15 }];
  return { solids, meshes: all(batch, 'jetty', materials, 2.4) };
}

// 尼洛的船：船底上著新的焦油，坐在乾掉的湖底。甲板上一間小艙、一根桅杆、晾著的衣服
export function createBoat(quality, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const isFine = quality.name === 'desktop';
  const { long, half, side } = BOAT;
  const ribs = isFine ? 14 : 7;
  const around = isFine ? 8 : 5;
  const heading = Math.atan2(BOAT.ty, BOAT.tx);
  const ground = groundHeight(BOAT.x, BOAT.y);
  const settle = geometry =>
    geometry
      .rotateZ(0.05)
      .rotateY(heading + Math.PI / 2)
      .translate(BOAT.x, ground - 0.06, -BOAT.y);
  const put = (geometry, material, color, variation) => batch.add(settle(geometry), material, color, variation);
  // 船殼：一節一節的剖面接起來。u 從船尾 0 到船頭 1，v 從左舷到右舷
  const widthAt = u => half * Math.min(1, 0.62 + 1.5 * u) * (1 - Math.max(0, (u - 0.45) / 0.55) ** 2.1);
  const hullAt = (u, v) => {
    const angle = (v - 0.5) * Math.PI;
    const wide = Math.max(0.03, widthAt(u));
    const sheer = side + 0.92 * (u - 0.4) ** 2;
    const keel = 0.1 + 1.1 * Math.max(0, u - 0.72) ** 1.4;
    const out = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.72 * wide;
    return [out, keel + (sheer - keel) * (1 - Math.max(0, Math.cos(angle)) ** 0.85), (u - 0.5) * long];
  };
  const skin = (from, to, color, material) => {
    const points = [];
    for (let i = 0; i < ribs; i++)
      for (let k = 0; k < around; k++) {
        const [u0, u1] = [i / ribs, (i + 1) / ribs];
        const [v0, v1] = [k / around, (k + 1) / around];
        const middle = Math.abs((v0 + v1) / 2 - 0.5) * 2;
        if (middle < from || middle >= to) continue;
        const [a, b, c, d] = [hullAt(u0, v0), hullAt(u1, v0), hullAt(u1, v1), hullAt(u0, v1)];
        points.push(...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    put(geometry, material, color, 0.14);
  };
  skin(0, 0.66, '#2b2621', 'paint'); // 新上的焦油
  skin(0.66, 1.01, '#8d6f52', 'driftwood');
  // 船尾板、甲板、船舷的邊
  put(box(widthAt(0) * 1.9, side * 0.78, 0.08).translate(0, 0.32, -long / 2), 'driftwood', '#7d6248');
  for (let i = 0; i < (isFine ? 11 : 5); i++) {
    const u = 0.05 + (i / (isFine ? 11 : 5)) * 0.82;
    put(
      box(widthAt(u) * 1.86, 0.05, (0.8 * long) / (isFine ? 11 : 5)).translate(0, side - 0.28, (u - 0.46) * long),
      'driftwood',
      i % 2 ? WOOD : '#9a8b75',
    );
  }
  for (const sign of [-1, 1])
    for (let i = 0; i < ribs; i++) {
      const [a, b] = [hullAt(i / ribs, sign < 0 ? 0 : 1), hullAt((i + 1) / ribs, sign < 0 ? 0 : 1)].map(p => new THREE.Vector3(...p));
      put(beam(a, b, 0.055, { sides: 5 }), 'driftwood', '#6f5640');
    }
  // 小艙：弧形的頂
  const deck = side - 0.23;
  for (const sign of [-1, 1]) put(box(0.07, 1.25, 2.9).translate(sign * 0.98, deck, -1.55), 'driftwood', '#a8937a');
  for (const z of [-3.0, -0.1]) put(box(1.96, 1.3, 0.07).translate(0, deck, z), 'driftwood', '#b09c82');
  const vault = new THREE.CylinderGeometry(1.22, 1.22, 3.25, isFine ? 12 : 7, 1, false, -Math.PI / 2 - 0.02 + Math.PI / 2 - 0.94, 1.88)
    .rotateX(Math.PI / 2)
    .rotateZ(Math.PI);
  vault.rotateZ(Math.PI);
  put(vault.translate(0, deck + 0.56, -1.55), 'linen', '#8f8468');
  put(box(0.62, 1.12, 0.05).translate(0.1, deck, -0.04), 'driftwood', '#5f4a38'); // 艙門
  for (const sign of [-1, 1]) {
    put(box(0.04, 0.34, 0.5).translate(sign * 1.02, deck + 0.6, -1.5), 'glass', '#2b2f33');
    glow.add(settle(box(0.03, 0.32, 0.48).translate(sign * 1.045, deck + 0.61, -1.5)), 'glow', '#ffc977');
  }
  // 桅杆、上面一盞燈、一條晾衣繩
  put(drum(0.05, 0.08, 5.0, 8).translate(0, deck, 1.2), 'driftwood', '#8f7a60');
  glow.add(settle(box(0.2, 0.28, 0.2).translate(0, deck + 4.75, 1.2)), 'glow', '#ffd38a');
  put(cone(0.18, 0.16, 6).translate(0, deck + 5.03, 1.2), 'iron', '#3b3733');
  clothesline(
    (geometry, material, color, variation) => put(geometry.rotateY(Math.PI / 2).translate(0, deck, 2.55), material, color, variation),
    {
      length: 2.4,
      height: 1.55,
      colors: ['#c9bfa6', '#7d8f96', '#a8674e'],
    },
  );
  crate((geometry, ...rest) => put(geometry.translate(-0.7, deck, 0.7), ...rest), 0.42);
  // 上焦油的鍋子和刷子
  const pot = beside(batch, BOAT, { right: 2.5, forward: -1.4 });
  for (let i = 0; i < 5; i++)
    pot(rock(0.13, i + 20).translate(Math.cos(i * 1.26) * 0.32, 0.02, Math.sin(i * 1.26) * 0.32), 'rock', '#7d776b');
  pot(drum(0.22, 0.18, 0.3, 10).translate(0, 0.14, 0), 'iron', '#2c2927');
  pot(drum(0.2, 0.2, 0.012, 10).translate(0, 0.42, 0), 'glass', '#14110e');
  // 船撐在幾根木頭上
  for (const forward of [-3.2, -0.6, 2.0])
    for (const right of [-1, 1]) {
      const { x, y } = offsetFrom(BOAT, right * 2.0, forward);
      const near = offsetFrom(BOAT, right * 1.32, forward);
      batch.add(beam(onGround(x, y, -0.05), onGround(near.x, near.y, 0.85), 0.05, { sides: 5 }), 'driftwood', DARK_WOOD);
    }
  // 繩子從碼頭垂下來，在地上盤了好幾圈
  const post = offsetFrom(JETTY, JETTY.half, JETTY.long - 5);
  const nose = offsetFrom(BOAT, -1.2, 2.6);
  const from = new THREE.Vector3(post.x, JETTY_TOP + 0.05, -post.y);
  const to = onGround(nose.x, nose.y, 1.15);
  const curve = t =>
    from
      .clone()
      .lerp(to, t)
      .add(new THREE.Vector3(0, -1.5 * Math.sin(t * Math.PI), 0));
  for (let k = 0; k < 9; k++) batch.add(beam(curve(k / 9), curve((k + 1) / 9), 0.018, { sides: 4 }), 'rope', '#b59b6d');
  const coil = beside(batch, JETTY, { right: JETTY.half + 0.9, forward: JETTY.long - 5, height: 0.02 });
  for (let i = 0; i < 7; i++)
    coil(
      new THREE.TorusGeometry(0.42 - 0.03 * i, 0.02, 4, 18).rotateX(Math.PI / 2).translate(0.03 * (i % 2), 0.025 * i, 0),
      'rope',
      '#b59b6d',
    );
  const solids = [-3.4, -1.7, 0, 1.7, 3.2].map(forward => ({ ...offsetFrom(BOAT, 0, forward), radius: 1.65 }));
  return {
    solids,
    meshes: [...all(batch, 'boat', materials, 5), ...glow.build('boat-lamps', materials).map(mesh => ({ mesh, tall: 3 }))],
  };
}

// 直直的溝：新的那幾道是空的，舊的長出一整排草
export function createFurrows(quality, materials) {
  const batch = new PropBatch();
  const every = { desktop: 0.42, laptop: 0.9, phone: 1.9 }[quality.name];
  const lump = quality.name === 'phone' ? 1.7 : 1; // 手機的土塊少一半，每塊大一點
  FURROWS.forEach((furrow, i) => {
    const isOld = i % 2 === 0;
    for (let t = 0, k = 0; t < 1; t += every / furrow.long, k++) {
      const at = alongFurrow(furrow, t);
      if (Math.abs(nearRoad(at)) < 3) continue;
      const spot = { x: at.x, y: at.y, tx: Math.cos(at.heading), ty: Math.sin(at.heading) };
      const put = options => beside(batch, spot, options);
      // 兩邊翻起來的土
      for (const right of [-0.34, 0.34])
        put({ right: right + 0.05 * (hash(i, k, 1011) - 0.5), height: -0.03 })(
          rock((0.13 + 0.07 * hash(i, k, right > 0 ? 1012 : 1013)) * lump, k % 7, { detail: 0, flatness: 0.55 }),
          'earth',
          k % 3 ? '#8a6e4e' : '#a08460',
        );
      if (!isOld || hash(i, k, 1014) < 0.12) continue;
      for (let b = 0; b < 3; b++)
        put({ right: 0.16 * (hash(i, k, b, 1015) - 0.5), forward: 0.3 * (hash(k, b, 1016) - 0.5) })(
          new THREE.ConeGeometry(0.022, 0.16 + 0.24 * hash(i, k * 3 + b, 1017), 3)
            .translate(0, 0.09, 0)
            .rotateZ(0.7 * (hash(k, b, 1018) - 0.5)),
          'leaf',
          ['#6f9440', '#86a84e', '#5f8238'][b],
          0.2,
        );
    }
  });
  // 卡住球的那塊石頭
  beside(batch, STUCK, { right: 0.2, forward: 1.0 })(rock(0.55, 120, { flatness: 0.6, detail: 2 }), 'rock', '#7d766a');
  return { solids: [{ ...offsetFrom(STUCK, 0.2, 1.0), radius: 0.5 }], meshes: all(batch, 'furrows', materials, 0.5) };
}
const nearRoad = ({ x, y }) => {
  let best = Infinity;
  for (let along = STOP_AT.furrows - 90; along < STOP_AT.furrows + 150; along += 4) {
    const p = pointOnRoad(along);
    best = Math.min(best, Math.hypot(p.x - x, p.y - y));
  }
  return best;
};

// 趴下來聽的地方：一塊平石頭，邊上被很多隻手磨過
export function createListen(materials) {
  const batch = new PropBatch();
  const put = beside(batch, LISTEN, { height: -0.02 });
  put(rock(1.15, 131, { flatness: 0.16, detail: 2 }), 'rock', '#8a8375');
  put(drum(0.32, 0.3, 0.03, 14).translate(0.1, 0.13, 0.1), 'rock', '#a59d8d');
  return { solids: [], meshes: all(batch, 'listen', materials, 0.3) };
}

export function createFullBarrel(quality, materials) {
  const batch = new PropBatch();
  sticksBarrel(batch, SPOTS.sticks, { inside: 14, outside: quality.name === 'desktop' ? 26 : 14 });
  // 一塊木牌，釘在桶邊的柱子上
  const put = options => beside(batch, SPOTS.sticks, options);
  put({ right: 1.5, forward: -0.9, height: -0.15 })(drum(0.05, 0.065, 1.35, 6), 'wood', '#8f7257');
  put({ right: 1.5, forward: -0.9, height: 0.86, turn: -Math.PI / 2 })(box(0.72, 0.3, 0.035), 'wood', '#cbb08a');
  const face = new THREE.Mesh(
    placeAt(SPOTS.sticks, new THREE.PlaneGeometry(0.68, 0.26).translate(0, 0.15, 0.019), {
      right: 1.5,
      forward: -0.9,
      height: 0.86,
      turn: -Math.PI / 2,
    }),
    writtenBoard('滿了就靠旁邊'),
  );
  face.geometry.computeBoundingSphere();
  face.name = 'barrel-sign';
  return {
    solids: [{ ...SPOTS.sticks, radius: 0.95 }],
    meshes: [...all(batch, 'full-barrel', materials, 1.3), { mesh: face, within: 50 }],
  };
}

function writtenBoard(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 122;
  const context = canvas.getContext('2d');
  context.fillStyle = '#c4a67c';
  context.fillRect(0, 0, 320, 122);
  context.fillStyle = 'rgba(90, 62, 36, .22)';
  for (let i = 0; i < 12; i++) context.fillRect(0, i * 10 + 3 * Math.sin(i * 2.3), 320, 1.5);
  context.fillStyle = '#33241a';
  context.textAlign = 'center';
  context.font = '600 40px "Noto Serif TC", "Songti TC", serif';
  context.fillText(text, 160, 76, 300);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
}
