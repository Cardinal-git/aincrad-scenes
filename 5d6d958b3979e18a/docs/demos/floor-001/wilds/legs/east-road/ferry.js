// 渡口的樣子：一條橫過河的纜繩、一塊平底的渡船、兩頭的木碼頭、三根沒接起來的橋墩。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { bench, lampPost } from '../../places/fittings.js';
import { PropBatch, beam, box, drum, leaningBox } from '../../places/prop-batch.js';
import { groundHeight } from '../../terrain/land.js';
import { BANKS, BENCH, BRAZIER, DECK, DOCK_REACH, DOCK_STEP, RAFT, RaftMotion, WATER, aside, onLine, tx, ty } from './ferry-plan.js';

export function createFerry(materials) {
  const batch = new PropBatch();
  const heading = Math.atan2(ty, tx) + Math.PI / 2;
  const put = (geometry, material, color, away, right, height) => {
    const { x, y } = onLine(away);
    batch.add(geometry.rotateY(heading).translate(x + ty * right, height, -(y - tx * right)), material, color);
  };
  for (const [bank, sign] of [
    [BANKS.near, 1],
    [BANKS.far, -1],
  ]) {
    const middle = bank + sign * (DOCK_REACH / 2 - 1.8);
    put(box(2.6, 0.12, DOCK_REACH + 3.6), 'driftwood', '#b7a184', middle, 0, DECK - 0.12);
    const step = bank - sign * (3.6 + DOCK_STEP.reach / 2);
    put(leaningBox(2.4, 0.2, DOCK_STEP.reach, { slope: DOCK_STEP.slope, side: -sign }), 'driftwood', '#a8957a', step, 0, DECK - 0.2);
    for (let k = 0; k < 4; k++)
      for (const right of [-1.2, 1.2])
        put(drum(0.1, 0.12, 2.6, 7), 'driftwood', '#8f7a62', bank + sign * (DOCK_REACH - 0.3 - k * 2.1), right, DECK - 2.3);
    // 綁纜繩的柱子
    put(drum(0.16, 0.2, 3.1, 8), 'driftwood', '#9d8468', bank - sign * 1.4, -1.75, DECK - 1.0);
    put(new THREE.TorusGeometry(0.2, 0.03, 5, 12).rotateX(Math.PI / 2), 'plain', '#b59b6d', bank - sign * 1.4, -1.75, DECK + 1.05);
  }
  // 纜繩：中間垂一點
  const ropeAt = t => {
    const { x, y } = onLine(BANKS.near - 1.4 + (BANKS.far - BANKS.near + 2.8) * t);
    return new THREE.Vector3(x - ty * 1.75, DECK + 1.05 - 0.35 * Math.sin(t * Math.PI), -(y + tx * 1.75));
  };
  for (let i = 0; i < 12; i++) batch.add(beam(ropeAt(i / 12), ropeAt((i + 1) / 12), 0.03, { sides: 5 }), 'plain', '#a08a5e');
  // 告示，和掛著的一口小鐘：對岸有人要過來時敲
  const sign = { away: BANKS.near - 3.4, right: 2.1 };
  for (const side of [-0.5, 0.5])
    put(drum(0.04, 0.05, 1.7, 6).translate(side, 0, 0), 'driftwood', '#8f7a62', sign.away, sign.right, DECK - 0.7);
  put(box(1.35, 0.55, 0.05), 'driftwood', '#cbb08a', sign.away, sign.right, DECK + 0.4);
  // 火盆和對岸的長凳
  const bowl = new THREE.LatheGeometry(
    [
      [0.05, 0],
      [0.24, 0.05],
      [0.33, 0.2],
      [0.3, 0.2],
      [0.2, 0.08],
      [0.05, 0.05],
    ].map(([r, h]) => new THREE.Vector2(r, h)),
    14,
  );
  const ground = groundHeight(BRAZIER.x, BRAZIER.y);
  batch.add(bowl.translate(BRAZIER.x, ground + 0.62, -BRAZIER.y), 'plain', '#3f3a35');
  for (let i = 0; i < 3; i++)
    batch.add(
      drum(0.02, 0.025, 0.7, 5)
        .rotateX(0.16)
        .rotateY(i * 2.09)
        .translate(BRAZIER.x + 0.12 * Math.sin(i * 2.09), ground, -BRAZIER.y + 0.12 * Math.cos(i * 2.09)),
      'plain',
      '#3f3a35',
    );
  const fire = new PropBatch().add(
    new THREE.SphereGeometry(0.26, 10, 5, 0, 7, 0, 1.5).scale(1, 0.4, 1).translate(BRAZIER.x, ground + 0.72, -BRAZIER.y),
    'ember',
    '#ff8f42',
    0.4,
  );
  const [brazierFire] = fire.build('brazier', materials);
  const seat = aside(BENCH.away, BENCH.right);
  bench(
    (geometry, material, color, variation) =>
      batch.add(
        geometry.rotateY(Math.atan2(ty, tx) + Math.PI / 2).translate(seat.x, groundHeight(seat.x, seat.y), -seat.y),
        material,
        color,
        variation,
      ),
    { length: 2.2 },
  );
  // 三根橋墩：上面什麼都沒有接。第四根只露出一個頂
  const glow = new PropBatch();
  const pierLamps = [];
  const piers = [];
  // 對岸水邊的三盞燈：天黑以後，晚回來的船照著它靠岸
  const lamps = [-13, 7.5, 18].map(right => {
    const { x, y } = aside(BANKS.far + 1.6, right);
    const ground = groundHeight(x, y);
    const put = (geometry, material, color) => batch.add(geometry.rotateY(heading).translate(x, ground, -y), material, color);
    const lamp = lampPost(put, 2.7);
    glow.add(box(0.2, 0.3, 0.2).translate(lamp.x, lamp.y, 0).rotateY(heading).translate(x, ground, -y), 'glow', '#ffc977');
    return { x, y, height: ground + lamp.y, foot: { x, y } };
  });
  [
    [7.5, 2.75],
    [12.4, 2.7],
    [17.2, 2.6],
    [21.6, 0.42],
  ].forEach(([offset, tall], i) => {
    const { x, y } = onLine(BANKS.near + offset);
    const at = { x: x + ty * 9.5, y: y - tx * 9.5 };
    piers.push({ ...at, radius: 1.08 });
    const pier = new THREE.CylinderGeometry(0.95, 1.2, tall + 2.4, 10).translate(at.x, WATER + tall / 2 - 1.2, -at.y);
    batch.add(pier, 'stone', '#b7b0a2');
    if (i === 3) return;
    batch.add(new THREE.CylinderGeometry(1.12, 1.02, 0.28, 10).translate(at.x, WATER + tall, -at.y), 'stone', '#a39c8e');
    batch.add(drum(0.035, 0.045, 0.95, 6).translate(at.x, WATER + tall + 0.1, -at.y), 'plain', '#2f2b27');
    glow.add(box(0.26, 0.34, 0.26).translate(at.x, WATER + tall + 0.82, -at.y), 'glow', '#ffc977');
    pierLamps.push({ ...at, height: WATER + tall + 0.95 });
  });
  return {
    brazierFire,
    piers,
    lamps: [...lamps, ...pierLamps],
    solids: [
      ...lamps.map(({ foot }) => ({ ...foot, radius: 0.16 })),
      { ...aside(sign.away, sign.right), radius: 0.5 },
      { ...BRAZIER, radius: 0.4 },
      { ...seat, radius: 0.5 },
    ],
    meshes: [
      ...batch.build('ferry', materials).map(mesh => ({ mesh, tall: 2.4, castsShadow: true })),
      { mesh: brazierFire, tall: 0.6 },
      ...glow.build('pier-lamps', materials).map(mesh => ({ mesh, tall: 2.4 })),
    ],
  };
}

export class Raft extends RaftMotion {
  constructor(scene, materials) {
    super();
    const batch = new PropBatch();
    for (let i = 0; i < 7; i++)
      batch.add(
        new THREE.CylinderGeometry(0.2, 0.2, RAFT.length, 8).rotateX(Math.PI / 2).translate((i - 3) * 0.41, 0, 0),
        'driftwood',
        i % 2 ? '#a58d6e' : '#97805f',
      );
    batch.add(box(RAFT.width, 0.08, RAFT.length - 0.3).translate(0, 0.18, 0), 'driftwood', '#bfa884');
    for (const z of [-1.6, 1.6]) batch.add(drum(0.05, 0.06, 1.35, 6).translate(-1.35, 0.2, z), 'driftwood', '#8f7a62');
    this.group = new THREE.Group();
    this.group.add(...batch.build('raft', materials));
    scene.add(this.group);
  }

  update(dt, near) {
    super.update(dt);
    this.group.visible = near < 420;
    const { x, y } = this.place;
    this.group.position.set(x, WATER + this.bob, -y);
    this.group.rotation.set(0.012 * Math.sin(this.time * 1.1), Math.atan2(ty, tx) + Math.PI / 2, 0.015 * Math.sin(this.time * 0.9));
  }
}
