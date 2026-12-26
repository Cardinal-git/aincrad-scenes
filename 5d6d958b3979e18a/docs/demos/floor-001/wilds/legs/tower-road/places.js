import { campfire } from '../../places/flame.js';
// 塔前的東西：掛著木片的樹、岩洞、補過的路、營地和那張地圖、長金色苔的老樹、塔的底座和門。
import { portal } from './portal.js';
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { barrel, bench, crate, sack } from '../../places/fittings.js';
import { PropBatch, beam, box, cone, drum, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { SPOTS, TOWER, groundHeight } from '../../terrain/land.js';
import { BASE_RADIUS, CLAPPER_TREES, DOOR, FIRE, MAP_SHEET, WEDGE } from './plan.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#8f7257';
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);

// 三棵樹之間拉著繩子，掛滿木片。巡邏的經過，它們會響
export function createClappers(quality, materials) {
  const batch = new PropBatch();
  const spots = CLAPPER_TREES.map(at => ({ ...at, tx: 1, ty: 0 }));
  for (let i = 0; i < 2; i++) {
    const from = onGround(spots[i].x, spots[i].y, 3.3);
    const to = onGround(spots[i + 1].x, spots[i + 1].y, 3.1);
    const at = t =>
      from
        .clone()
        .lerp(to, t)
        .add(new THREE.Vector3(0, -0.5 * Math.sin(t * Math.PI), 0));
    for (let k = 0; k < 8; k++) batch.add(beam(at(k / 8), at((k + 1) / 8), 0.015, { sides: 4 }), 'plain', '#a08a5e');
    const count = quality.name === 'desktop' ? 13 : 7;
    for (let k = 1; k < count; k++) {
      const { x, y, z } = at(k / count);
      const long = 0.28 + 0.22 * hash(i, k, 911);
      batch.add(box(0.012, 0.14, 0.012).translate(x, y - 0.14, z), 'plain', '#b59b6d');
      batch.add(
        box(0.09, long, 0.025)
          .rotateY(hash(i, k, 912) * 3)
          .translate(x, y - 0.14 - long, z),
        'wood',
        k % 3 ? WOOD : '#a5876a',
      );
    }
  }
  return { solids: [], meshes: all(batch, 'clappers', materials, 7) };
}

// 牠們的岩洞：一堆大石頭搭成的口，裡面是黑的
export function createCave(quality, materials) {
  const detail = quality.name === 'desktop' ? 2 : 1;
  const batch = new PropBatch();
  const { cave } = SPOTS;
  const put = options => beside(batch, cave, options);
  const stones = [
    [-3.6, 0, 2.6],
    [3.6, 0.4, 2.8],
    [-2.0, 2.6, 2.9],
    [2.2, 3.0, 3.0],
    [0, 4.6, 3.4],
    [-5.2, 3.2, 2.7],
    [5.4, 3.4, 2.6],
  ];
  stones.forEach(([right, forward, size], i) =>
    put({ right, forward, height: 0.3 })(
      rock(size, i + 70, { flatness: 1.0, detail }),
      'plain',
      ['#7f796f', '#8d877c', '#746e65'][i % 3],
    ),
  );
  put({ forward: 1.6, height: 3.1 })(rock(3.9, 81, { flatness: 0.5, detail }), 'plain', '#86806f');
  put({ forward: 1.9, height: -0.3 })(new THREE.SphereGeometry(2.0, 12, 8).scale(1.0, 1.3, 0.8), 'plain', '#0c0a09', 0);
  // 地上幾根木棒、一堆啃過的骨頭
  for (let i = 0; i < 7; i++)
    put({ right: -2.4 + 0.8 * i, forward: -3 - hash(i, 913), height: 0.05 })(
      drum(0.03, 0.045, 0.5 + 0.4 * hash(i, 914), 5)
        .rotateZ(1.5)
        .rotateY(i * 2),
      'plain',
      i % 2 ? '#d8cfb8' : '#7d6248',
    );
  return {
    solids: stones.map(([right, forward, size]) => ({ ...offsetFrom(cave, right, forward), radius: size * 0.85 })),
    meshes: all(batch, 'cave', materials, 5),
  };
}

// 補過的路：一排剛鋪的石頭，旁邊一車碎石、一把鏟子
export function createMendedRoad(quality, materials) {
  const isFine = quality.name === 'desktop';
  const detail = isFine ? 1 : 0;
  const batch = new PropBatch();
  const { mender } = SPOTS;
  for (let i = 0; i < 46; i++)
    beside(batch, mender, { right: 1.4 + 4.4 * hash(i, 915), forward: -7 + 14 * hash(i, 916), height: -0.05 })(
      rock(0.2 + 0.14 * hash(i, 917), i, { flatness: 0.45, detail }),
      'plain',
      ['#a49d91', '#8f897e', '#b3ac9f'][i % 3],
    );
  for (let i = 0; i < 26; i++)
    beside(batch, mender, { right: -1.6 + 1.5 * hash(i, 918), forward: 2 + 1.6 * hash(i, 919), height: 0.02 + 0.3 * hash(i, 920) })(
      rock(0.16 + 0.12 * hash(i, 921), i, { flatness: 0.8, detail }),
      'plain',
      '#99938a',
    );
  bench(beside(batch, mender, { right: -2.6, forward: -2.2, turn: 1.57 }), { length: 1.6 });
  return { solids: [{ ...offsetFrom(mender, -0.9, 2.8), radius: 1.0 }], meshes: all(batch, 'mended-road', materials, 1.2) };
}

// 塔前的營地：三頂帳篷、一堆火、一張掛在兩棵樹中間的地圖
export function createCamp(quality, materials, uniforms) {
  const batch = new PropBatch();
  const { camp } = SPOTS;
  const put = options => beside(batch, camp, options);
  const solids = [];
  for (const [right, forward, turn, color] of [
    [5.5, -6.5, 0.6, '#c9b48e'],
    [9.0, 0.5, 1.5, '#a8a08c'],
    [5.0, 8.2, 2.5, '#b98f6a'],
  ]) {
    const tent = new THREE.CylinderGeometry(0.02, 2.0, 2.3, 4, 1, true)
      .rotateY(Math.PI / 4)
      .scale(1, 1, 1.5)
      .translate(0, 1.15, 0);
    put({ right, forward, turn })(tent, 'linen', color, 0.12);
    put({ right, forward, turn })(new THREE.PlaneGeometry(1.0, 1.6).translate(0, 0.75, 1.55).rotateX(-0.42), 'plain', '#2a231d', 0);
    put({ right, forward, turn, height: -0.1 })(drum(0.05, 0.05, 2.6, 5), 'wood', DARK_WOOD);
    solids.push({ ...offsetFrom(camp, right, forward), radius: 1.7 });
  }
  const fire = { ...FIRE, tx: 1, ty: 0 };
  for (let i = 0; i < 9; i++)
    beside(batch, fire, { right: Math.cos((i / 9) * TAU) * 0.75, forward: Math.sin((i / 9) * TAU) * 0.75, height: 0 })(
      rock(0.19, i, { flatness: 0.8 }),
      'plain',
      '#8b857b',
    );
  for (let i = 0; i < 5; i++)
    beside(batch, fire, { height: 0.1 })(
      drum(0.06, 0.07, 1.0, 6)
        .rotateX(1.25)
        .rotateY(i * 1.26),
      'plain',
      '#4a3626',
    );
  solids.push({ x: fire.x, y: fire.y, radius: 0.9, lens: 0 });
  for (const [right, forward, turn] of [
    [-2.3, 0, Math.PI / 2],
    [0.3, -2.3, 0],
    [0.3, 2.4, 0],
  ]) {
    put({ right, forward, turn, height: 0.02 })(
      new THREE.CylinderGeometry(0.24, 0.26, 2.1, 8).rotateZ(Math.PI / 2).translate(0, 0.2, 0),
      'wood',
      '#c9b08c',
    );
  }
  barrel(put({ right: 2.6, forward: 5.6 }));
  crate(put({ right: 3.4, forward: 5.2 }), 0.55, WOOD);
  sack(put({ right: 2.0, forward: 6.2 }), '#cbb892', 3);
  // 地圖：一大塊布，樓梯畫了十幾座，每一座都用不同的筆
  const sheet = MAP_SHEET;
  const on = options => beside(batch, sheet, options);
  for (const forward of [-2.5, 2.5]) {
    on({ right: 0.1, forward, height: -0.2 })(drum(0.07, 0.1, 3.4, 6), 'wood', DARK_WOOD);
    solids.push({ ...offsetFrom(sheet, 0.1, forward), radius: 0.4 });
  }
  on({ height: 0.95 })(new THREE.BoxGeometry(0.02, 1.7, 4.2, 1, 2, 5).translate(0, 0.85, 0), 'linen', '#e9dfc6', 0.05);
  const inks = ['#5a3a2a', '#2f4a63', '#7a2f28', '#3f5a34'];
  for (let i = 0; i < 13; i++) {
    const [z, y] = [-1.8 + 3.6 * hash(i, 922), 1.1 + 1.3 * hash(i, 923)];
    for (let k = 0; k < 4; k++)
      on({ right: -0.025, height: y + k * 0.06, forward: z + k * 0.07 * (i % 2 ? 1 : -1) })(
        box(0.01, 0.018, 0.11),
        'plain',
        inks[i % 4],
        0,
      );
    on({ right: -0.025, height: y - 0.02, forward: z })(
      box(0.01, 0.014, 0.4 + 0.5 * hash(i, 924)).rotateX(hash(i, 925) - 0.5),
      'plain',
      inks[(i + 1) % 4],
      0,
    );
  }
  return {
    solids,
    meshes: [...all(batch, 'camp', materials, 2.6), ...campfire(fire, uniforms.clock, quality)],
  };
}

// 離塔不遠的一塊圓空地：老樹（map.js 的 trees）上長著金色的苔，底下的草很軟
const MOSS_TRUNK = 0.62;
export function createMossTree(quality, materials) {
  const batch = new PropBatch();
  const spot = { ...SPOTS.moss, tx: 1, ty: 0 };
  const put = beside(batch, spot, {});
  for (let i = 0; i < (quality.name === 'desktop' ? 46 : 20); i++) {
    const [angle, up] = [hash(i, 926) * TAU, 0.2 + 4.2 * hash(i, 927) ** 1.3];
    const lump = new THREE.SphereGeometry(0.2 + 0.18 * hash(i, 928), 6, 4)
      .scale(1, 0.8, 0.35)
      .translate(0, up, MOSS_TRUNK * (1.25 - up * 0.09))
      .rotateY(angle);
    put(lump, 'plain', ['#c9a83e', '#b8942f', '#d9bd58'][i % 3], 0.25);
  }
  // 圍著空地的矮刺叢，開著很小的花
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * TAU;
    if (Math.abs(Math.sin(angle / 2 - 0.4)) < 0.12) continue; // 留一個口
    const at = { right: Math.cos(angle) * (5.6 + 0.6 * hash(i, 929)), forward: Math.sin(angle) * (5.6 + 0.6 * hash(i, 929)) };
    beside(batch, spot, { ...at, height: 0.1 })(
      rock(0.5 + 0.2 * hash(i, 930), i, { flatness: 0.8, detail: quality.name === 'desktop' ? 1 : 0 }),
      'plain',
      i % 2 ? '#4c5f35' : '#5a6b3c',
      0.4,
    );
    for (let k = 0; k < (quality.name === 'desktop' ? 3 : 1); k++)
      beside(batch, spot, {
        right: at.right + 0.5 * (hash(i, k, 931) - 0.5),
        forward: at.forward + 0.5 * (hash(i, k, 932) - 0.5),
        height: 0.5 + 0.12 * k,
      })(new THREE.OctahedronGeometry(0.045), 'plain', '#f3ecf2', 0);
  }
  return { solids: [{ x: spot.x, y: spot.y, radius: 1.2 }], meshes: all(batch, 'moss-tree', materials, 7) };
}

// 塔的底座：看得見一塊一塊石頭的弧形牆、扶壁、門、兩扇開著的門板。再往上是 horizon.js 的塔身
export function createTowerBase(quality, materials) {
  const batch = new PropBatch();
  const ground = groundHeight(SPOTS.yard.x, SPOTS.yard.y);
  const radius = BASE_RADIUS;
  const isFine = quality.name === 'desktop';
  const put = (geometry, material, color, variation) =>
    batch.add(geometry.translate(TOWER.x, ground, -TOWER.y), material, color, variation);
  const DOOR_ANGLE = Math.asin((DOOR.width / 2 + 0.6) / radius);
  const spread = 1.25;
  const courses = isFine ? 13 : 7;
  const tall = 58;
  for (let course = 0; course < courses; course++) {
    const [low, high] = [(tall * course) / courses, (tall * (course + 1)) / courses];
    const isDoorHigh = low < DOOR.height + 1;
    const out = radius + 0.9 - course * (0.9 / courses);
    for (const side of [-1, 1]) {
      const from = isDoorHigh ? DOOR_ANGLE : 0;
      // three.js 的圓柱從 +z 起算；南邊就是 +z
      const arc = new THREE.CylinderGeometry(out, out, high - low, isFine ? 22 : 11, 1, true, side > 0 ? from : -spread, spread - from);
      put(arc.translate(0, (low + high) / 2 - 1, 0), 'plain', course % 2 ? '#807c75' : '#857f76', 0.04);
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = 0.13 + 0.155 * i;
    for (const side of [-1, 1]) {
      const rib = box(3.2, tall - 6 - 2 * i, 3.4)
        .translate(0, -1, radius + 1.2)
        .rotateY(side * angle);
      put(rib, 'plain', '#99958a', 0.1);
      put(
        cone(2.6, 5, 4)
          .rotateY(Math.PI / 4)
          .translate(0, tall - 7 - 2 * i, radius + 1.2)
          .rotateY(side * angle),
        'stone',
        '#737a81',
        0.1,
      );
    }
  }
  oldGallery(put, radius, isFine);
  for (const [y,r,h,color] of [[54,2,1.6,'#504e4d'],[55.6,4,1.3,'#b6ac98'],[56.9,3,1.6,'#797469']]) {
    const rim = new THREE.CylinderGeometry(radius+r,radius+r-0.6,h,isFine ? 56 : 22,1,true,-spread,2*spread);
    put(rim.translate(0,y+h/2,0),'plain',color);
  }
  // 跨過底座斜面，接住上層的扶壁。收腳對齊兩側的第一對牆柱。
  for (const side of [-1,1]) {
    for (const i of (isFine ? [0,1,2,3,4,5,6,7] : [0,4])) {
      const a = side*(0.13+0.155*i);
      const y = 48-2*i;
      put(box(4.1,56-y,4.4).translate(0,y,radius+1).rotateY(a),'plain','#9d9585');
      put(box(5.4,1.1,5.2).translate(0,53,radius+1).rotateY(a),'plain','#b0a58e');
    }
  }
  // 底座頂上一圈斜面，收到塔身
  put(
    new THREE.CylinderGeometry(TOWER.radius * 0.93, radius + 2.6, 9, isFine ? 44 : 22, 1, true, -spread, spread * 2).translate(
      0,
      tall + 3.4,
      0,
    ),
    'plain',
    '#958e82',
    0.1,
  );
  // 線腳的底面也封住，從庭院仰看不會在兩層之間漏光。
  for (const [y,inner,outer] of [[54,radius-1,radius+1.5],[55.6,radius+1.9,radius+3.5]]) {
    const soffit = new THREE.RingGeometry(inner,outer,isFine ? 56 : 22,1,Math.PI/2-spread,2*spread);
    put(soffit.rotateX(Math.PI/2).translate(0,y,0),'plain','#534f49');
  }
  // 門框、門楣、三級臺階、門裡面的黑
  const face = radius + 1.2;
  const { width, height } = DOOR;
  portal(put, radius, isFine);
  for (let i = 0; i < 3; i++)
    put(box(width + 5 - i * 1.4, 0.34, 1.6).translate(0, -0.25 + i * 0.17, face + 3.4 - i * 1.0), 'stone', '#9a9388');
  put(box(width + 0.2, height + 0.4, 0.4).translate(0, 0, face - 4.6), 'plain', '#050505', 0);
  for (const side of [-1, 1]) put(box(0.4, height, 6).translate(side * (width / 2 + 0.1), 0, face - 2), 'stone', '#3b3733', 0.1);
  put(box(width + 0.2, 0.3, 4.5).translate(0, height - 0.2, face - 2.45), 'plain', '#09090a', 0);
  put(box(width + 0.2, 0.2, 6).translate(0, 0.0, face - 2), 'stone', '#57524b', 0.1);
  // 門板往裡開，貼著兩邊的牆
  for (const side of [-1, 1]) {
    const leaf = (geometry, color, material = 'wood') =>
      put(
        geometry
          .translate(0, 0.25, -2.2)
          .rotateY(side * 0.16)
          .translate(side * (width / 2 - 0.25), 0, face),
        material,
        color,
      );
    leaf(box(0.34, height - 0.6, 4.3), '#5a4636');
    for (const up of [1.6, 5.6, 9.6, 13.0]) leaf(box(0.44, 0.45, 4.35).translate(0, up, 0), '#2b2927', 'plain');
  }
  // 門擋：一塊店裡用的小木頭，墊在左邊那一扇底下
  batch.add(
    placeAt({ ...WEDGE, tx: 0, ty: 1 }, new THREE.CylinderGeometry(0.02, 0.34, 0.9, 4).rotateX(Math.PI / 2).scale(0.7, 0.5, 1), {
      height: 0.35,
    }),
    'wood',
    '#e0c49a',
  );
  const { x: tx, y: ty } = TOWER;
  const onWall = angle => ({ x: tx + Math.sin(angle) * (radius + 1), y: ty - Math.cos(angle) * (radius + 1) });
  const solids = [];
  for (let angle = DOOR_ANGLE + 0.015; angle < 0.62; angle += 0.022)
    for (const side of [-1, 1]) solids.push({ ...onWall(side * angle), radius: 2.0 });
  // 掃成一堆一堆的葉子
  for (let i = 0; i < 5; i++) {
    const heap = { x: -7 - 2.4 * i, y: DOOR.y - 9 - 1.6 * (i % 2), tx: 0, ty: 1 };
    for (let k = 0; k < (isFine ? 16 : 7); k++)
      beside(batch, heap, {
        right: 0.9 * (hash(i, k, 941) - 0.5),
        forward: 0.9 * (hash(i, k, 942) - 0.5),
        height: 0.02 + 0.16 * hash(i, k, 943),
      })(
        new THREE.CircleGeometry(0.11, 5).rotateX(-1.2 + hash(i, k, 944)).rotateY(k),
        'plain',
        ['#8a6a34', '#a07a3a', '#6f5a34'][k % 3],
        0.3,
      );
  }
  return { solids, meshes: all(batch, 'tower-base', materials, 60) };
}

// 門上方的盲窗，一圈券石略有缺損。新長的藤先在扶壁的縫裡扎根，再向外垂。
function oldGallery(put, radius, isFine) {
  for (let i = isFine ? -3 : 0; i <= (isFine ? 3 : 0); i++) {
    const angle = i * 0.155;
    const base = 28 + (i === 0 ? 4 : 0);
    const place = (g, x, y, z, color, kind = 'stone') =>
      put(g.translate(x, y, radius + z).rotateY(angle), kind, color);
    place(box(5.6, 11, 0.24), 0, base, 0.72, '#151a21', 'plain');
    place(new THREE.CircleGeometry(2.8, 12, 0, Math.PI), 0, base + 11, 0.85, '#151a21', 'plain');
    place(box(0.45, 13.8, 0.7), 0, base, 1, '#999c99');
    place(box(8, 0.85, 1.8), 0, base - 0.85, 1.1, '#b5b6ac');
    for (const side of [-1, 1]) place(box(0.84, 11, 1.1), side * 3.2, base, 1, '#a4a59f');
    const n = isFine ? 13 : 7;
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) * Math.PI / n;
      const wear = hash(i, k, 241);
      const stone = box(9.8 / n, 0.78 + 0.3 * wear, 0.94 + 0.54 * wear).translate(0, 2.76, 0).rotateZ(a - Math.PI / 2);
      place(stone, 0, base + 11, 1, wear > 0.24 ? '#b8b8ad' : '#919694');
    }
  }
  for (const side of [-1, 1]) {
    // 貼著門旁的石縫往上爬，不伸進通道。
    const count = isFine ? 96 : 18;
    for (let j = 0; j < count; j++) {
      const t = j / count;
      const x = side * (8.5 + 1.7 * Math.sin(7 * t) + hash(j, side, 345) * (1.8 - t));
      const y = 0.2 + t * (side > 0 ? 9 : 14);
      const size = (isFine ? 0.51 : 0.85) * (1.35 - t * 0.7);
      const leaf = new THREE.CircleGeometry(size, isFine ? 5 : 4).scale(0.71, 1, 1).rotateZ(j * 2.4);
      put(leaf.translate(x, y, radius + 1.9 - x * x / (2 * radius) + 0.12 * hash(j, side, 346)),
        'leaf', ['#576337', '#788a40', '#415732'][j % 3]);
    }
    for (let i = 0; i < (isFine ? 14 : 2); i++) {
      const a = side * (0.13 + 0.155 * (i % 4));
      const length = 4 + 16 * hash(i, side, 342);
      for (let j = 0; j < length; j += isFine ? 0.4 : 1.35) {
        const x = 1.55 * Math.sin(i * 8) + 0.42 * Math.sin(i + j * 0.7);
        const y = 51 - 2 * (i % 4) - j;
        const size = (isFine ? 0.95 : 1.4) * (1 - j / length * 0.7);
        const leaf = new THREE.CircleGeometry(size, isFine ? 6 : 4).scale(0.84, 1.45, 1).rotateZ(0.6 * Math.sin(j * 3));
        put(leaf.translate(x, y, radius + 3 + 0.18 * hash(i, Math.floor(j * 10), 34)).rotateY(a),
          'leaf', ['#596c38', '#7d883b', '#435934'][Math.floor(i + j) % 3]);
      }
    }
  }
}
