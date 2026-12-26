// 沼堤和近路上看得到的東西。一個地方一個函式，回傳 { solids, walls, meshes }。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, hash } from '../../lib/math.js';
import { barrel, bench } from '../../places/fittings.js';
import { PropBatch, box, drum, leaningBox, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { SPOTS, STOP_AT, groundHeight, land, pointOnRoad } from '../../terrain/land.js';
import { DAMP_SPOT, EARTH_HEAP, HATCH, HOARD, LEVEL, ROOFS, SLUICE, SPARE_SWORD, STONES, STONE_TOP } from './plan.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#8f7a62';
const STONE = '#b7b0a2';

const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
const all = (batch, name, materials, tall, within) =>
  batch.build(name, materials).map(mesh => ({ mesh, ...(within ? { within } : { tall }), castsShadow: true }));

// ---- 水閘：石橋跨在河頭上，三道木閘門，旁邊一座絞盤

export function createSluice(materials) {
  const batch = new PropBatch();
  const { sluice } = SPOTS;
  const { waterLevel } = land();
  const water = waterLevel[Math.floor(waterLevel.length * 0.28)] ?? LEVEL - 0.6;
  const deck = SLUICE.top;
  const heading = Math.atan2(sluice.ty, sluice.tx) + Math.PI / 2;
  const put = (geometry, material, color, right, height, forward, variation) => {
    const at = offsetFrom(sluice, right, forward);
    batch.add(geometry.rotateY(heading).translate(at.x, height, -at.y), material, color, variation);
  };
  put(box(5.0, 0.55, SLUICE.half * 2), 'stone', STONE, 0, deck - 0.55, 0);
  // 引道：頂面照 SLUICE.slope 往外斜下去，末端埋進路面
  for (const { side, length } of SLUICE.ramps) {
    const long = length + 0.6;
    const middle = side * (SLUICE.half + long / 2);
    const lean = { slope: SLUICE.slope, side };
    put(leaningBox(SLUICE.rampHalf * 2 + 0.1, 2.6, long, lean), 'stone', STONE, 0, deck - 2.6, middle);
    for (const hand of [-1, 1])
      put(leaningBox(0.3, 0.24, long, lean), 'stone', '#c0b9ab', hand * (SLUICE.rampHalf - 0.1), deck, middle);
  }
  for (const forward of [-12.4, -6.2, 0, 6.2, 12.4])
    put(box(5.8, deck - water + 1.9, 1.5), 'stone', '#a8a195', 0, water - 1.9, forward);
  for (const side of [-1, 1]) put(box(0.34, 0.5, SLUICE.half * 2), 'stone', '#c0b9ab', side * 2.35, deck, 0);
  // 閘門和絞盤的架子：在上游那一邊
  for (const forward of [-9.3, -3.1, 3.1, 9.3]) {
    put(box(0.2, 2.2, 4.5), 'driftwood', '#a8957a', 3.0, water - 1.1 + (forward > 0 ? 0.35 : 0.1), forward);
    for (const z of [-2.0, 2.0]) put(box(0.18, 3.6, 0.18), 'driftwood', '#9a8769', 3.05, deck - 1.2, forward + z);
    put(box(0.2, 0.2, 4.6), 'driftwood', '#9a8769', 3.05, deck + 2.3, forward);
    put(drum(0.018, 0.018, 1.6, 4), 'plain', '#55524c', 3.05, deck + 0.8, forward);
  }
  put(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 10).rotateX(Math.PI / 2), 'driftwood', '#b39f82', 1.75, deck + 1.0, 3.1);
  for (let i = 0; i < 6; i++)
    put(
      box(0.05, 1.15, 0.05)
        .translate(0, -0.57, 0)
        .rotateZ((i / 6) * TAU),
      'driftwood',
      '#b39f82',
      1.75,
      deck + 1.0,
      2.35,
    );
  for (const z of [2.45, 3.75]) put(box(0.16, 1.05, 0.16), 'driftwood', '#9a8769', 1.75, deck, z);
  // 量水的木尺：一刀一刀刻上去的
  put(box(0.14, 2.6, 0.05), 'driftwood', '#cbb592', -2.7, water - 0.9, -6.2);
  for (let i = 0; i < 14; i++) put(box(i % 5 ? 0.05 : 0.1, 0.018, 0.02), 'plain', '#4b3a2a', -2.7, water - 0.7 + i * 0.16, -6.16);
  return {
    bridge: {
      x: sluice.x,
      y: sluice.y,
      tx: sluice.tx,
      ty: sluice.ty,
      halfLength: SLUICE.half,
      halfWidth: SLUICE.halfWidth - 0.25,
      height: deck,
    },
    solids: [...[offsetFrom(sluice, 1.75, 3.1), offsetFrom(sluice, 1.75, 2.35)].map(at => ({ ...at, radius: 0.45 }))],
    meshes: all(batch, 'sluice', materials, 3),
  };
}

// ---- 岔口：路邊插著一把劍，掛著一塊木牌

function drawBoard(lines) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  context.fillStyle = '#c4a67c';
  context.fillRect(0, 0, 384, 192);
  context.fillStyle = 'rgba(90, 62, 36, .22)';
  for (let i = 0; i < 20; i++) context.fillRect(0, i * 10 + 3 * Math.sin(i * 2.3), 384, 1.5);
  context.fillStyle = '#33241a';
  context.textAlign = 'center';
  lines.forEach(([text, size, y]) => {
    context.font = `600 ${size}px "Noto Serif TC", "Songti TC", serif`;
    context.fillText(text, 192, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
}
function board(batch, spot, { right = 0, forward = 0, turn = 0, width = 1.1, height = 0.95 }, lines) {
  beside(batch, spot, { right, forward, turn })(
    drum(0.035, 0.045, height + 0.35, 6).translate(0, -0.15, -0.05),
    'driftwood',
    DARK_WOOD,
  );
  beside(batch, spot, { right, forward, turn, height })(box(width, width * 0.5, 0.045).translate(0, 0, 0), 'driftwood', WOOD);
  const face = new THREE.PlaneGeometry(width * 0.95, width * 0.475).translate(0, width * 0.25, 0.026);
  const mesh = new THREE.Mesh(placeAt(spot, face, { right, forward, turn, height }), drawBoard(lines));
  mesh.geometry.computeBoundingSphere();
  mesh.name = 'board';
  return { mesh, tall: 0.6 };
}

export function createForkSword(materials) {
  const batch = new PropBatch();
  const spot = { ...SPARE_SWORD };
  const sign = board(batch, spot, { right: 0.85, forward: 0.5, turn: 1.35 }, [
    ['借用，請還。', 52, 88],
    ['要走近路的人', 30, 144],
  ]);
  const sword = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#a9adae', roughness: 0.4, metalness: 0.6 });
  const leather = new THREE.MeshStandardMaterial({ color: '#3b2b21', roughness: 0.8 });
  const add = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    sword.add(mesh);
  };
  add(new THREE.BoxGeometry(0.045, 0.62, 0.012).translate(0, 0.27, 0), steel);
  add(new THREE.BoxGeometry(0.17, 0.02, 0.025).translate(0, 0.59, 0), steel);
  add(new THREE.CylinderGeometry(0.013, 0.015, 0.13, 8).translate(0, 0.66, 0), leather);
  add(new THREE.SphereGeometry(0.021, 9, 7).translate(0, 0.735, 0), steel);
  sword.position.set(spot.x, groundHeight(spot.x, spot.y), -spot.y);
  sword.rotation.set(0.1, 0.6, 0.12);
  sword.name = 'spare-sword';
  beside(batch, spot, { height: -0.05 })(rock(0.36, 91, { flatness: 0.5 }), 'plain', '#8f8b81');
  return { spareSword: sword, solids: [{ x: spot.x, y: spot.y, radius: 0.35 }], meshes: [...all(batch, 'fork', materials, 1), sign] };
}

// ---- 枯井：井蓋是一座小石屋，井口朝著沼地，不朝路

export function createWell(materials) {
  const batch = new PropBatch();
  const { well } = SPOTS;
  const put = options => beside(batch, well, options);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * TAU + row * 0.26;
      put({ right: Math.cos(angle) * 0.82, forward: Math.sin(angle) * 0.82, height: row * 0.24 - 0.05, turn: -angle })(
        box(0.32, 0.25, 0.46),
        'stone',
        ['#a39d90', '#8f8a7e', '#b0a99b'][(i + row) % 3],
        0.2,
      );
    }
  }
  put({ height: 0.5 })(new THREE.CircleGeometry(0.72, 16).rotateX(-Math.PI / 2), 'plain', '#0b0908', 0);
  // 三面牆、一片斜頂；開口朝右（沼地深處）
  put({ right: -1.05, height: -0.1 })(box(0.3, 1.9, 2.5), 'stone', '#a39d90');
  for (const forward of [-1.15, 1.15]) put({ right: -0.1, forward, height: -0.1 })(box(1.9, 1.7, 0.3), 'stone', '#a8a195');
  put({ right: -0.1, height: 1.75 })(new THREE.BoxGeometry(2.6, 0.14, 2.9).rotateZ(-0.16), 'stone', '#8f8a7e');
  for (let i = 0; i < 6; i++)
    put({ right: -1 + 0.4 * i, forward: -1.2 + 0.45 * i, height: 1.86 - 0.05 * i })(
      rock(0.2 + 0.1 * hash(i, 791), i, { flatness: 0.3 }),
      'plain',
      '#5d7434',
      0.3,
    );
  // 屋頂後面立著舊的絞盤：從路上看，看得出底下是井
  for (const forward of [-1.0, 1.0]) put({ right: 1.12, forward, height: -0.2 })(box(0.16, 3.7, 0.16), 'wood', '#a5876a');
  put({ right: 1.12, height: 3.02 })(new THREE.CylinderGeometry(0.13, 0.13, 2.1, 10).rotateX(Math.PI / 2), 'wood', '#b99468');
  put({ right: 1.12, height: 3.02 })(new THREE.CylinderGeometry(0.18, 0.18, 0.7, 12).rotateX(Math.PI / 2), 'rope', '#c9ad78');
  put({ right: 1.12, forward: 1.16, height: 2.98 })(box(0.07, 0.5, 0.07), 'wood', '#a5876a');
  put({ right: 1.12, forward: 1.32, height: 3.44 })(
    new THREE.CylinderGeometry(0.035, 0.035, 0.34, 7).rotateX(Math.PI / 2),
    'wood',
    '#cbb08a',
  );
  // 沒水以後，桶子掛在朝路這一面的牆上
  const bucket = { right: -1.42, forward: 0.55 };
  put({ ...bucket, height: 1.18 })(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 5).translate(0, 0.31, 0), 'rope', '#b59b6d');
  put({ ...bucket, height: 0.78 })(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 11).translate(0, 0.18, 0), 'wood', '#b08d66');
  for (const up of [0.84, 1.06]) put({ ...bucket, height: up })(new THREE.CylinderGeometry(0.222, 0.212, 0.035, 11), 'iron', '#4b4845');
  return {
    solids: [
      ...[-1, 1].map(forward => ({ ...offsetFrom(well, 1.12, forward), radius: 0.22 })),
      { x: well.x, y: well.y, radius: 1.15 },
      { ...offsetFrom(well, -1.0, 0), radius: 0.9 },
    ],
    meshes: all(batch, 'well', materials, 1.8),
  };
}

// ---- 每天補的那一段：一堆土、木樁、柴把、兩個籃子、一張長椅

export function createPatch(quality, materials) {
  const batch = new PropBatch();
  const { patch } = SPOTS;
  const put = options => beside(batch, patch, options);
  for (let i = 0; i < 13; i++) {
    put({ right: -3.9 - 0.3 * hash(i, 801), forward: -5 + i * 0.8, height: -1.1 })(
      drum(0.05, 0.075, 1.75 + 0.35 * hash(i, 802), 6),
      'driftwood',
      DARK_WOOD,
    );
    if (i % 2)
      put({ right: -3.55, forward: -5 + i * 0.8, height: -0.55 + 0.1 * (i % 3) })(
        new THREE.CylinderGeometry(0.14, 0.14, 1.7, 7).rotateX(Math.PI / 2),
        'plain',
        i % 3 ? '#7d6a48' : '#8f7a52',
        0.3,
      );
  }
  const heap = { ...EARTH_HEAP };
  beside(batch, heap)(new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2).scale(1.7, 0.85, 1.4), 'earth', '#4a3828', 0.3);
  beside(batch, heap, { right: 0.4, forward: 0.2, height: 0.35 })(drum(0.02, 0.024, 1.5, 6).rotateZ(0.3), 'driftwood', WOOD);
  for (const [right, forward] of [
    [-1.9, 0.3],
    [-1.7, -0.7],
  ]) {
    beside(batch, heap, { right, forward })(
      new THREE.LatheGeometry(
        [
          [0.02, 0],
          [0.2, 0.01],
          [0.28, 0.32],
          [0.25, 0.32],
          [0.17, 0.05],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        12,
      ),
      'plain',
      '#a98d5e',
    );
  }
  beside(batch, DAMP_SPOT)(
    new THREE.CircleGeometry(1.6, 14)
      .rotateX(-Math.PI / 2)
      .scale(1, 1, 1.5)
      .translate(0, 0.06, 0),
    'earth',
    '#33261b',
    0.2,
  );
  bench(put({ right: 3.0, forward: 5.5, turn: -Math.PI / 2 }), { length: 1.5 });
  barrel(put({ right: 3.0, forward: 7.2 }), { radius: 0.26, height: 0.65 });
  return {
    solids: [
      { x: heap.x, y: heap.y, radius: 1.5 },
      { ...offsetFrom(patch, 3.0, 5.5), radius: 0.5 },
    ],
    meshes: all(batch, 'dyke-patch', materials, 1.2, quality.name === 'desktop' ? 0 : 110),
  };
}

// ---- 第三根里程石，和牛的牌子

export function createHalfway(materials) {
  const batch = new PropBatch();
  const { half } = SPOTS;
  const pillar = box(0.8, 1.45, 0.42);
  batch.add(placeAt(half, pillar, { height: -0.12, turn: -Math.PI / 2 + 0.25 }), 'plain', '#b5b0a4');
  batch.add(
    placeAt(half, new THREE.SphereGeometry(0.39, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.32, 0.55), {
      height: 1.32,
      turn: -Math.PI / 2 + 0.25,
    }),
    'plain',
    '#c4bfb3',
  );
  const at = pointOnRoad(STOP_AT.cows - 34, 4.2);
  const sign = board(batch, at, { turn: Math.PI + 0.25, width: 1.25 }, [['牛先走。', 74, 118]]);
  return {
    solids: [
      { x: half.x, y: half.y, radius: 0.55 },
      { x: at.x, y: at.y, radius: 0.3 },
    ],
    meshes: [...all(batch, 'halfway', materials, 1.4), sign],
  };
}

// ---- 近路：木棧道、漂著的瓦、沉下去的村子

export function createDrowned(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const solids = [];
  ROOFS.forEach((roof, n) => {
    const { x, y, turn, width: w, depth: d, up } = roof;
    const put = (geometry, material, color, px, height, pz, variation) =>
      batch.add(geometry.translate(px, height, pz).rotateY(turn).translate(x, LEVEL, -y), material, color, variation);
    const rise = w * 0.42;
    const run = w / 2 + 0.5;
    const drop = (rise * run) / (w / 2);
    for (const side of [-1, 1]) {
      const rows = isFine ? 9 : 4;
      for (let i = 0; i < rows; i++) {
        // 一排排木瓦；沒人掃的屋頂掉了一些，露出底下的樑
        const missing = !roof.isKept && hash(i, n, side + 811) > 0.86;
        if (missing) continue;
        const from = i / rows;
        const slab = new THREE.BoxGeometry(
          Math.hypot(run, drop) / rows + 0.16,
          0.07,
          d + 0.8 - (roof.isKept ? 0 : 0.7 * hash(i, n, 812)),
        )
          .translate(Math.hypot(run, drop) / rows / 2, 0, 0)
          .rotateZ(-Math.atan2(drop, run))
          .rotateY(side > 0 ? 0 : Math.PI);
        put(
          slab,
          'driftwood',
          roof.isKept ? (i % 2 ? '#b8a68a' : '#a8957a') : i % 2 ? '#8b8272' : '#7d7466',
          side * run * from,
          up - drop * from + 0.05,
          0,
          0.3,
        );
        if (!roof.isKept && isFine && hash(i, n, side + 813) > 0.45)
          put(
            rock(0.4, i + n * 9, { flatness: 0.25 }),
            'plain',
            '#61742f',
            side * run * (from + 0.06),
            up - drop * (from + 0.06) + 0.12,
            (hash(i, n, 814) - 0.5) * d * 0.8,
            0.3,
          );
      }
      for (let k = 0; k < 4; k++)
        put(
          new THREE.BoxGeometry(Math.hypot(run, drop), 0.1, 0.12)
            .translate(Math.hypot(run, drop) / 2, 0, 0)
            .rotateZ(-Math.atan2(drop, run))
            .rotateY(side > 0 ? 0 : Math.PI),
          'driftwood',
          '#6f6353',
          0,
          up - 0.08,
          -d / 2 + (k * d) / 3,
        );
    }
    if (roof.isKept) {
      // 屋脊那一頭的小閣樓：古德倫從這裡進出，樓下早就在水裡了
      put(box(1.15, 1.75, 1.15), 'driftwood', '#a8957a', 0, up - 0.35, HATCH);
      put(box(0.72, 1.22, 0.05), 'mixed', '#1c1611', 0, up + 0.1, HATCH - 0.58);
      for (const side of [-1, 1]) {
        put(box(0.09, 1.3, 0.09), 'driftwood', '#6f6353', side * 0.42, up + 0.1, HATCH - 0.6);
        put(new THREE.BoxGeometry(0.95, 0.08, 1.45).rotateZ(-side * 0.62), 'driftwood', '#8b7a60', side * 0.34, up + 1.6, HATCH);
      }
      put(box(1.0, 0.1, 0.1), 'driftwood', '#6f6353', 0, up + 1.38, HATCH - 0.6);
    }
    put(box(0.36, 0.09, d + 0.9), 'driftwood', roof.isKept ? '#cbb592' : '#8b8272', 0, up + 0.07, 0);
    for (const end of [-1, 1]) {
      const gable = new THREE.Shape();
      gable.moveTo(-w / 2, -rise);
      gable.lineTo(w / 2, -rise);
      gable.lineTo(0, 0);
      put(
        new THREE.ExtrudeGeometry(gable, { depth: 0.14, bevelEnabled: false }).translate(0, 0, -0.07),
        'driftwood',
        '#8f8270',
        0,
        up - 0.05,
        (end * d) / 2,
      );
    }
    if (roof.chimney) put(box(0.8, 1.9, 0.8), 'stone', '#a8a195', -w * 0.2, up - 1.2, d * 0.2);
    if (roof.vane) {
      put(drum(0.03, 0.05, 1.7, 6), 'plain', '#4b4640', 0, up, 0);
      put(box(0.9, 0.05, 0.03), 'plain', '#5f584e', 0, up + 1.5, 0);
      put(new THREE.ConeGeometry(0.13, 0.32, 4).rotateZ(-Math.PI / 2), 'plain', '#6b6356', 0.55, up + 1.52, 0);
    }
    if (roof.isKept) {
      // 掃得乾乾淨淨；屋脊上擺著一盆花、一把椅子，船綁在煙囪上
      put(box(0.75, 1.4, 0.75), 'stone', '#b0a99b', 1.5, up - 1.4, -d * 0.28);
      put(new THREE.CylinderGeometry(0.17, 0.12, 0.26, 9), 'plain', '#a5673f', 0, up + 0.27, d * 0.36);
      put(new THREE.IcosahedronGeometry(0.2, 0), 'plain', '#66823f', 0, up + 0.52, d * 0.36);
      for (let k = 0; k < 5; k++)
        put(
          new THREE.IcosahedronGeometry(0.05, 0),
          'plain',
          '#c8553d',
          0.14 * Math.cos(k * 1.3),
          up + 0.62,
          d * 0.36 + 0.14 * Math.sin(k * 1.3),
        );
    }
    const reach = Math.max(w, d) / 2;
    solids.push({ x, y, radius: reach * 0.86 });
  });
  // 船
  const boat = ROOFS[0];
  const hull = new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2).scale(0.55, 0.45, 1.7).rotateX(Math.PI);
  hull.userData.isSmooth = true;
  batch.add(
    hull
      .translate(0, 0.42, 0)
      .rotateY(0.7)
      .translate(boat.x + 5.4, LEVEL - 0.12, -(boat.y - 1.2)),
    'driftwood',
    '#a38c6c',
  );
  return { solids, meshes: all(batch, 'drowned', materials, 2.2) };
}

// 近路上濕的地方鋪了幾塊木板
export function createBoardwalk(quality, materials, trail) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  let walked = 0;
  for (let i = 0; i < trail.length - 1; i++) {
    const [a, b] = [trail[i], trail[i + 1]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [tx, ty] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    for (let t = 0; t < length; t += isFine ? 0.62 : 1.24) {
      walked += isFine ? 0.62 : 1.24;
      if (hash(Math.floor(walked / 34), 821) > 0.52) continue; // 一段有、一段沒有
      const spot = { x: a[0] + tx * t, y: a[1] + ty * t, tx, ty };
      if (groundHeight(spot.x, spot.y) < LEVEL + 0.02) continue;
      const lean = 0.12 * (hash(Math.round(walked * 10), 822) - 0.5);
      beside(batch, spot, { height: 0.02, turn: lean * 2 })(
        box(1.45, 0.06, isFine ? 0.5 : 1.0).rotateZ(lean * 0.5),
        'driftwood',
        hash(Math.round(walked * 10), 823) > 0.5 ? '#a8957a' : '#8f8270',
        0.25,
      );
    }
  }
  return { solids: [], meshes: all(batch, 'boardwalk', materials, 0.5, isFine ? 210 : 60) };
}

// ---- 踏石：五塊，會沉。石頭上刻著點數，頭尾兩塊多一個小記號

export function createSteppingStones() {
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const [dry, moss, wet] = ['#8d8573', '#5b6a35', '#2f3028'].map(color => new THREE.Color(color));
  const dark = new THREE.MeshStandardMaterial({ color: '#3b362f', roughness: 1 });
  const group = new THREE.Group();
  group.name = 'stepping-stones';
  const pieces = STONES.map(({ x, y, number }) => {
    const one = new THREE.Group();
    // 河床上撿來的大石頭：邊緣磨圓、一邊低一點；頂上乾、邊上長苔、水線以下是黑的
    const profile = [
      [0, 0],
      [0.24, 0],
      [0.45, -0.004],
      [0.6, -0.035],
      [0.68, -0.12],
      [0.73, -0.3],
      [0.7, -0.7],
      [0.6, -1.5],
    ].reverse();
    const slab = new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)),
      15,
    ).toNonIndexed();
    const { position } = slab.attributes;
    const colors = [];
    const tint = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      const angle = Math.atan2(pz, px);
      const r =
        1 + 0.1 * Math.sin(angle * 2 + number * 2) + 0.05 * Math.sin(angle * 3 + number * 5) + 0.03 * Math.sin(angle * 7 + number);
      const dent = py > -0.2 ? 0.012 * Math.sin(px * 9 + number) * Math.sin(pz * 8) * Math.hypot(px, pz) : 0;
      position.setXYZ(i, px * r, py + dent, pz * r);
      const speckle = hash(Math.round(px * 40), Math.round(pz * 40), number);
      const mossy = clamp((Math.hypot(px, pz) - 0.42) * 4 + (speckle - 0.5) * 1.4, 0, 1) * 0.8;
      tint
        .copy(dry)
        .multiplyScalar(0.8 + 0.35 * speckle)
        .lerp(moss, mossy);
      if (py < -0.1) tint.lerp(wet, clamp((-0.1 - py) * 6, 0.35, 1));
      colors.push(tint.r, tint.g, tint.b);
    }
    slab.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    slab.computeVertexNormals();
    const mesh = new THREE.Mesh(slab, stone);
    mesh.castShadow = mesh.receiveShadow = true;
    one.add(mesh);
    for (let k = 0; k < number; k++) {
      const angle = (k / number) * TAU;
      const away = number === 1 ? 0 : 0.17;
      one.add(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.01, 10).translate(Math.cos(angle) * away, 0.004, Math.sin(angle) * away),
          dark,
        ),
      );
    }
    if (number === 1 || number === 4) {
      // 半圈，裡面一點
      one.add(
        new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 5, 14, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.006, 0.42), dark),
      );
      one.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 8).translate(0, 0.006, 0.39), dark));
    }
    one.position.set(x, LEVEL + STONE_TOP, -y);
    group.add(one);
    return one;
  });
  return { group, pieces };
}

// ---- 狗頭人的窩：壓平的蘆葦、三個凹下去的位子、一塊板上排著擦亮的東西

// 一根躺著的蘆葦：中間寬兩頭尖，往旁邊彎，貼著地微微拱起來
function bentReed(length, bend, isFine) {
  const steps = isFine ? 4 : 2;
  const corners = [];
  const at = (k, side) => {
    const t = k / steps - 0.5;
    const width = 0.017 * (1 - (2 * t) ** 2 * 0.8);
    return [bend * (0.25 - t * t) * length + side * width, 0.03 * (1 - (2 * t) ** 2), t * length];
  };
  for (let k = 0; k < steps; k++) {
    const [a, b, c, d] = [at(k, -1), at(k, 1), at(k + 1, -1), at(k + 1, 1)];
    corners.push(...a, ...d, ...b, ...a, ...c, ...d);
  }
  const reed = new THREE.BufferGeometry();
  reed.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  reed.computeVertexNormals();
  return reed;
}

export function createNest(quality, materials) {
  const batch = new PropBatch();
  const { nest } = SPOTS;
  const put = options => beside(batch, nest, options);
  const isFine = quality.name === 'desktop';
  // 鋪在地上的蘆葦：細的、彎的，大致繞著窩心躺，是牠們一圈一圈踩出來的
  for (let i = 0; i < (isFine ? 210 : 44); i++) {
    const angle = hash(i, 831) * TAU;
    const away = 4.6 * Math.sqrt(hash(i, 832));
    put({
      right: Math.cos(angle) * away,
      forward: Math.sin(angle) * away,
      height: 0.02 + 0.05 * hash(i, 833),
      turn: -angle + 0.9 * (hash(i, 838) - 0.5),
    })(bentReed(0.8 + 0.7 * hash(i, 837), 0.5 * (hash(i, 839) - 0.3), isFine), 'plain', ['#a39a58', '#8f8a4c', '#b5a868'][i % 3], 0.25);
  }
  for (let i = 0; i < (isFine ? 130 : 40); i++) {
    // 四周的蘆葦綁在一起，頂上靠攏，像一頂沒蓋完的棚子
    const angle = (i / (isFine ? 130 : 40)) * TAU;
    if (Math.cos(angle - 3.3) > 0.8) continue;
    const long = 1.7 + 0.9 * hash(i, 834);
    put({ right: Math.cos(angle) * 4.9, forward: Math.sin(angle) * 4.9, height: -0.1 })(
      new THREE.CylinderGeometry(0.012, 0.045, long, 4)
        .translate(0, long / 2, 0)
        .rotateX(0.2 + 0.4 * hash(i, 835))
        .rotateZ(0.3 * (hash(i, 836) - 0.5))
        .rotateY(-angle - Math.PI / 2),
      'plain',
      i % 2 ? '#8f8a4c' : '#a39a58',
      0.3,
    );
  }
  for (const [right, forward] of [
    [2.2, 1.6],
    [2.6, -1.2],
    [-0.2, 2.8],
  ])
    put({ right, forward })(new THREE.TorusGeometry(0.62, 0.14, 5, 16).rotateX(Math.PI / 2), 'plain', '#a08f55', 0.3);
  // 那一排。最左邊空了一格
  const row = (geometry, color, i, up = 0.17) =>
    batch.add(placeAt({ ...HOARD, tx: nest.tx, ty: nest.ty }, geometry, { right: -0.9 + i * 0.26, height: up }), 'plain', color, 0.05);
  batch.add(placeAt({ ...HOARD, tx: nest.tx, ty: nest.ty }, box(2.3, 0.07, 0.42), { height: 0.1 }), 'driftwood', '#b39f82');
  const ladle = () => new THREE.SphereGeometry(0.035, 8, 5).scale(1, 0.4, 1.4);
  row(ladle(), '#d9dcdd', 1);
  row(drum(0.006, 0.006, 0.16, 5).rotateX(1.57), '#d9dcdd', 1);
  row(new THREE.TorusGeometry(0.03, 0.007, 5, 14).rotateX(1.57), '#e4c65a', 2);
  row(drum(0.045, 0.045, 0.012, 12), '#c8874a', 3);
  row(box(0.03, 0.012, 0.13), '#c3c6c8', 4);
  row(new THREE.TorusGeometry(0.024, 0.006, 5, 12).rotateX(1.57).translate(0, 0.006, 0.08), '#c3c6c8', 4);
  row(new THREE.ConeGeometry(0.05, 0.09, 12, 1, true), '#d9c26a', 5);
  row(new THREE.SphereGeometry(0.035, 10, 8), '#8fb0b8', 6, 0.2);
  return { solids: [], meshes: all(batch, 'nest', materials, 1.8, isFine ? 0 : 70) };
}
