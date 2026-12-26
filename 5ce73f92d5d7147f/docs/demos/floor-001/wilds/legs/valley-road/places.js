// 谷道上的地點：有抓痕的岩壁、回音壁、鎮外第一座風車和它的牌子、線那一頭的風箏。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { bench, sack } from '../../places/fittings.js';
import { PropBatch, box, drum, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { createWindmill } from '../../places/windmill.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { FIRST_MILL, LEDGES } from './plan.js';

const ROCKS = ['#8f8a80', '#9b958a', '#857f76'];
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);

// 最窄的地方：兩塊大石頭把路夾住，右邊那塊上面有四道很深的抓痕。這裡以前過不去
export function createPass(quality, materials) {
  const detail = quality.name === 'desktop' ? 2 : 1;
  const batch = new PropBatch();
  const spot = SPOTS.scratch;
  const put = options => beside(batch, spot, options);
  const solids = [];
  const slab = new THREE.BoxGeometry(3.4, 6.2, 9.5, 3, 5, 8);
  const { position } = slab.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const bump = hash(Math.round(x * 9), Math.round(y * 9), Math.round(z * 9)) - 0.5;
    position.setXYZ(i, x + (x < 0 ? 0.25 : 0.9) * bump - 0.12 * y, y + 0.7 * bump, z + 0.8 * bump);
  }
  slab.computeVertexNormals();
  // 直接向變形後的石面取樣，不用懸空的圓棒。中央暗、下刃露白，末端裂成細線。
  const ray = new THREE.Raycaster();
  const surface = new THREE.Mesh(slab);
  const cuts = [[], [], []];
  for (let i = 0; i < 4; i++) {
    let last;
    const steps = detail > 1 ? 32 : 12;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const y = 0.73 - t * (2.85 - 0.27 * Math.abs(i - 1.3)) + 0.12 * Math.sin(i * 2);
      const z = -1.72 + 0.57 * i + t * (1.4 + i * 0.07) + 0.36 * t * t + 0.073 * hash(j, i, 889);
      const w = (0.07 + 0.07 * hash(i, j, 881)) * Math.sin(t * Math.PI) ** 0.52;
      const row = [-1, -0.7, 0.57, 1].map(scale => {
        ray.set(new THREE.Vector3(-4, y, z + scale * w), new THREE.Vector3(1, 0, 0));
        const point = ray.intersectObject(surface)[0].point;
        point.x -= 0.017;
        return point.toArray();
      });
      if (last) {
        for (let k = 0; k < 3; k++) {
          cuts[k].push(...last[k], ...row[k], ...last[k + 1], ...last[k + 1], ...row[k], ...row[k + 1]);
        }
      }
      last = row;
    }
  }
  cuts.forEach((points, i) => {
    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    put({ right: 2.3, height: 2.3 })(strip, 'rock', ['#716353', '#2a2727', '#e5cca6'][i], 0.12);
  });
  surface.material.dispose();
  put({ right: 2.3, height: 2.3 })(slab, 'plain', '#a39c90', 0.2);

  for (const forward of [-3.4, -1.2, 1.2, 3.4]) solids.push({ ...offsetFrom(spot, 2.1, forward), radius: 1.7 });
  // 對面的那一塊，和滾到路邊的碎石
  put({ right: -21.5, forward: 2, height: 0.5 })(rock(3.1, 41, { flatness: 1.0, detail }), 'plain', '#928c82');
  solids.push({ ...offsetFrom(spot, -21.5, 2), radius: 2.7 });
  for (let i = 0; i < (quality.name === 'desktop' ? 34 : 14); i++) {
    const side = i % 2 ? -19.5 + 4 * hash(i, 891) : -2.6 - 2.5 * hash(i, 891);
    put({ right: side, forward: (hash(i, 892) - 0.5) * 34, height: 0.02 })(
      rock(0.18 + 0.42 * hash(i, 893) ** 2, i, { flatness: 0.75, detail: detail - 1 }),
      'plain',
      ROCKS[i % 3],
    );
  }
  // 岩羊踩的石臺：從坡上伸出來一塊平的
  LEDGES.forEach(({ x, y, heading }, i) => {
    const ledge = { x, y, tx: Math.cos(heading), ty: Math.sin(heading) };
    beside(batch, ledge, { forward: 0.1, height: -1.0 })(rock(1.55, i + 60, { flatness: 0.7, detail }), 'plain', ROCKS[i % 3]);
  });
  return { solids, meshes: all(batch, 'pass', materials, 5) };
}

// 回音壁底下，大家站過的那塊平石頭。岩壁本身跟谷道的山壁一起做，見 places/crags.js
export function createEchoWall(quality, materials) {
  const batch = new PropBatch();
  const spot = SPOTS.echo;
  const put = options => beside(batch, spot, options);
  put({ right: 0.2, height: -0.04 })(drum(0.95, 1.05, 0.2, 9), 'stone', '#b9b2a4');
  const solids = [-10, -7.4, -4.8, -2.2, 0.4, 3, 5.6, 8.2, 10.8].map(forward => ({
    ...offsetFrom(spot, 6.2 + 0.0045 * forward * forward, forward),
    radius: 1.6,
  }));
  return { solids, meshes: all(batch, 'echo-wall', materials, 9) };
}

// 鎮外的第一座：旁邊沒有人，門口一塊牌子
export function createFirstMill(quality, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const mill = createWindmill(batch, glow, FIRST_MILL, materials, { low: quality.name !== 'desktop', id: 'first' });
  const sign = {
    x: FIRST_MILL.x + Math.cos(FIRST_MILL.facing) * 9,
    y: FIRST_MILL.y + Math.sin(FIRST_MILL.facing) * 9,
    tx: Math.cos(FIRST_MILL.facing),
    ty: Math.sin(FIRST_MILL.facing),
  };
  for (const right of [-0.6, 0.6]) beside(batch, sign, { right, height: -0.1 })(drum(0.04, 0.05, 1.5, 6), 'wood', '#a5876a');
  beside(batch, sign, { height: 0.85 })(box(1.6, 0.62, 0.06), 'wood', '#d8c19a');
  bench(beside(batch, sign, { right: 3.2, forward: -1 }), { length: 1.8 });
  for (let i = 0; i < 4; i++) sack(beside(batch, sign, { right: -4 + 0.6 * i, forward: -3.6 }), '#e4dac3', i + 31);
  return {
    mill,
    solids: [mill.solid, { x: sign.x, y: sign.y, radius: 0.5 }],
    meshes: [
      ...all(batch, 'first-mill', materials, 9),
      ...glow.build('first-mill-lamps', materials).map(mesh => ({ mesh, tall: 8 })),
      { mesh: mill.sails, tall: FIRST_MILL.sail, castsShadow: true },
    ],
  };
}

// 海德薇的風箏：一塊撿來的布、一條很長的線。在谷口就看得見
export class Kite {
  constructor(scene, anchor, { color = '#c8472f', size = 1.9, reach = 1, wild = 1 } = {}) {
    Object.assign(this, { reach, wild });
    this.anchor = anchor; // { x, y, height } 線從哪裡放出去
    const cloth = new THREE.BufferGeometry();
    const corners = [
      [0, 1.9, 0],
      [1.25, 0.45, -0.22],
      [0, 0.45, 0.12],
      [-1.25, 0.45, -0.22],
      [0, -1.7, 0],
    ];
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    cloth.setIndex([0, 2, 1, 0, 3, 2, 4, 1, 2, 4, 2, 3]);
    cloth.computeVertexNormals();
    this.group = new THREE.Group();
    this.group.name = 'kite';
    this.group.scale.setScalar(size);
    this.group.add(
      new THREE.Mesh(
        cloth,
        new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(color).multiplyScalar(0.16) }),
      ),
    );
    this.tail = Array.from({ length: 6 }, (_, i) => {
      const bow = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2 - i * 0.012).scale(1.5, 0.6, 0.4),
        new THREE.MeshStandardMaterial({ color: i % 2 ? '#e8dcc0' : '#4f7f96', roughness: 0.9 }),
      );
      this.group.add(bow);
      return bow;
    });
    this.line = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#e8e0d0', transparent: true, opacity: 0.55 }),
    );
    this.line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(17 * 3), 3));
    this.line.frustumCulled = false;
    this.group.frustumCulled = false;
    scene.add(this.group, this.line);
    this.time = 0;
    this.up = 0;
  }

  // isOut：白天才放；pull：玩家正拉著線，會往一邊扯
  update(dt, { isOut, pull, hand }) {
    this.time += dt;
    this.up += ((isOut ? 1 : 0) - this.up) * Math.min(1, dt * 0.6);
    this.group.visible = this.line.visible = this.up > 0.04;
    if (!this.group.visible) return;
    const { x, y, height } = this.anchor;
    const t = this.time;
    const from = hand ?? new THREE.Vector3(x, height, -y);
    const sway = this.wild * 4.5 * Math.sin(t * 0.37) + 2.2 * Math.sin(t * 0.91) + pull * 9 * Math.sin(t * 2.1);
    const at = new THREE.Vector3(x + sway, height + (36 + 3 * this.wild ** 2 * Math.sin(t * 0.53) - pull * 7) * this.reach * this.up, -y - 27 * this.reach * this.up);
    this.group.position.copy(at);
    this.group.rotation.set(
      -0.55 + 0.1 * Math.sin(t * 1.3),
      0.25 * Math.sin(t * 0.5),
      0.16 * Math.sin(t * 0.37 + 1) + 0.3 * pull * Math.sin(t * 2.1),
    );
    this.tail.forEach((bow, i) =>
      bow.position.set(0.28 * Math.sin(t * 3.1 - i * 0.9) * (i + 1) * 0.4, -2.2 - i * 0.62, 0.15 * i + 0.2 * Math.sin(t * 2.3 - i)),
    );
    const { position } = this.line.geometry.attributes;
    for (let i = 0; i < 17; i++) {
      const k = i / 16;
      position.setXYZ(
        i,
        from.x + (at.x - from.x) * k,
        from.y + (at.y - from.y) * k - 5 * Math.sin(k * Math.PI) * (1 - 0.7 * pull),
        from.z + (at.z - from.z) * k,
      );
    }
    position.needsUpdate = true;
  }
}
export const roofOf = mill => groundHeight(mill.x, mill.y) + mill.height + 1.2;
