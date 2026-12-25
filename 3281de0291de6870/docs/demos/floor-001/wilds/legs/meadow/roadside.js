// 沿路的地點：蟲丘、獨木橋、里程石、蜂樹、泥塘、炭窯、刻記號的樹。狼丘在 wolf-hill.js。
import { deckDetails } from '../../places/joinery.js';
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { weatherStone } from '../../places/waystones.js';
import { TAU, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, WORM_PATCHES, distanceToStream, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { buildHollowTree } from '../../places/hollow-tree.js';
import { registerDeck } from '../../places/floors.js';
import { rampedDeck } from '../../places/ramps.js';
import { PropBatch, beam, box, drum, headingOf, leaningBox, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { createPool, createStream } from '../../places/water.js';
import { createWolfHill } from './wolf-hill.js';

const GREY_ROCK = '#8f8b81';
const WOOD = '#c0a27c';

const allTall = (meshes, tall, castsShadow = true) => meshes.map(mesh => ({ mesh, tall, castsShadow }));

function createWormMounds(materials, low) {
  const batch = new PropBatch();
  WORM_PATCHES.forEach((patch, i) => {
    for (let k = 0; k < 5; k++) {
      const angle = k * 2.4 + i;
      const away = patch.radius * 0.62 * Math.sqrt(k / 5);
      const x = patch.x + Math.cos(angle) * away;
      const y = patch.y + Math.sin(angle) * away;
      const size = 0.55 + 0.75 * hash(i, k, 61);
      const mound = new THREE.CylinderGeometry(0.16 * size, 1.05 * size, 0.62 * size, low ? 7 : 12, 2);
      const position = mound.attributes.position;
      for (let v = 0; v < position.count; v++) {
        position.setX(v, position.getX(v) * (0.85 + 0.3 * hash(v, i, k)));
        position.setZ(v, position.getZ(v) * (0.85 + 0.3 * hash(v, k, i)));
      }
      const at = onGround(x, y, 0.2 * size);
      batch.add(mound.translate(at.x, at.y, at.z), 'earth', '#6d4e35', 0.25);
      for (let c = 0; c < 4; c++) {
        const turn = hash(i, k * 9 + c) * TAU;
        const reach = size * (1 + 0.5 * hash(c, k));
        const spot = onGround(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, 0.03);
        batch.add(rock(0.09 + 0.1 * hash(c, i), c, { detail: 0 }).translate(spot.x, spot.y, spot.z), 'earth', '#7c5a40');
      }
    }
  });
  return { solids: [], meshes: allTall(batch.build('worm-mounds', materials), 0.6) };
}

// 橋面的位置，玩家走上去時要用
function describeBridge() {
  const middle = pointOnRoad(STOP_AT.bridge);
  const reach = 6.6;
  const ends = [-reach, reach].map(offset => {
    const p = pointOnRoad(STOP_AT.bridge + offset);
    return groundHeight(p.x, p.y);
  });
  return { ...middle, halfLength: 7.5, halfWidth: 0.62, height: Math.max(...ends) + 0.34 };
}

function createBridge(materials, low, uniforms) {
  const bridge = describeBridge();
  const batch = new PropBatch();
  const along = (forward, right, height) => new THREE.Vector3(
    bridge.x + bridge.tx * forward + bridge.ty * right,
    bridge.height + height,
    -(bridge.y + bridge.ty * forward - bridge.tx * right),
  );
  batch.add(beam(along(-7.6, 0, -0.5), along(7.6, 0, -0.5), 0.58, { sides: low ? 8 : 14, tipRadius: 0.5 }), 'wood', '#8f7355');
  const deck = box(1.02, 0.1, 15).rotateY(headingOf(bridge)).translate(bridge.x, bridge.height - 0.09, -bridge.y);
  batch.add(deck, 'wood', '#d8bb92');
  // 兩頭各一塊斜板，從地面踩上來。headingOf 轉過以後，+z 是往回的方向
  const planks = rampedDeck({ at: bridge, half: bridge.halfLength, halfWidth: bridge.halfWidth + 0.25, top: bridge.height, slope: 0.2 });
  registerDeck(planks.surface, 'wood', planks.edges);
  for (const { side, length } of planks.ramps) {
    const long = length + 0.35;
    const p = offsetFrom(bridge, 0, side * (planks.half + long / 2));
    const board = leaningBox(1.3, 0.3, long, { slope: planks.slope, side: -side }).rotateY(headingOf(bridge));
    batch.add(board.translate(p.x, bridge.height - 0.29, -p.y), 'wood', '#c9a67d');
  }
  for (const forward of [-7.8, 7.8]) {
    for (const right of [-0.95, 0.95]) {
      batch.add(placeAt(bridge, drum(0.09, 0.11, 1.5, 7), { right, forward, height: -0.2 }), 'wood', WOOD);
    }
  }
  deckDetails(batch, bridge, low);
  const ropeSegments = 8;
  for (const right of [-0.95, 0.95]) {
    const ropeAt = t => {
      const forward = (t * 2 - 1) * 7.8;
      return along(forward, right, 0.75 - 0.22 * (1 - (forward / 7.8) ** 2));
    };
    for (let k = 0; k < ropeSegments; k++) {
      batch.add(beam(ropeAt(k / ropeSegments), ropeAt((k + 1) / ropeSegments), 0.022, { sides: 4 }), 'plain', '#b59b6d');
    }
  }
  const rocks = [];
  for (let i = 0; i < 22; i++) {
    const bank = (i % 2 ? 1 : -1) * (4.0 + 2.4 * hash(i, 71));
    const p = pointOnRoad(STOP_AT.bridge + bank, (hash(i, 72) - 0.5) * 26);
    const at = onGround(p.x, p.y, 0.03);
    const radius = 0.18 + 0.55 * hash(i, 73) ** 2;
    if (distanceToStream(p.x, p.y) < 3.35 + radius) rocks.push({ ...p, radius });
    batch.add(rock(radius, i + 9).translate(at.x, at.y, at.z), 'plain', GREY_ROCK);
  }
  return {
    bridge,
    solids: [],
    meshes: [
      ...allTall(batch.build('bridge', materials), 1),
      { mesh: createStream(uniforms, { obstacles: rocks }), within: 900, castsShadow: false },
    ],
  };
}

function createMilestone(materials) {
  const spot = SPOTS.milestone;
  const batch = new PropBatch();
  const pillar = box(0.95, 2.7, 0.42);
  const position = pillar.attributes.position;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 1) continue;
    const x = position.getX(i);
    position.setXYZ(i, x * 0.72, position.getY(i) + x * 0.22, position.getZ(i) * 0.8);
  }
  batch.add(placeAt(spot, pillar, { height: -0.1, turn: Math.PI / 2 + 0.12 }), 'plain', '#aca79a');
  batch.add(placeAt(spot, box(1.8, 0.3, 1.5), { height: -0.08, turn: 0.1 }), 'plain', GREY_ROCK);
  for (let k = 0; k < 7; k++) {
    const line = box(0.02, 0.05, 0.42 - 0.05 * k);
    batch.add(placeAt(spot, line, { right: -0.21 - 0.003 * k, height: 1 + k * 0.19, turn: 0.12 }), 'plain', '#3c3932');
  }
  batch.add(placeAt(spot, box(0.42, 0.4, 2.3), { right: 1.9, forward: -1.6, turn: 0.2 }), 'plain', '#9d988b');
  for (let i = 0; i < 7; i++) {
    const at = { right: 1.6 * Math.cos(i * 1.3) + 0.6, forward: 2.4 * Math.sin(i * 1.7) };
    batch.add(placeAt(spot, rock(0.2 + 0.32 * hash(i, 81), i, { flatness: 0.6 }), at), 'plain', GREY_ROCK);
  }
  return { solids: [{ x: spot.x, y: spot.y, radius: 0.95 }], meshes: allTall(batch.build('milestone', materials), 1.9) };
}

// 枯樹和掛在枝上的蜂巢
function createBeeTree(materials, low) {
  const spot = SPOTS['bee-tree'];
  const tree = new THREE.Mesh(buildHollowTree(low), materials.deadwood); // 樹皮早就褪成灰
  tree.name = 'bee-tree-trunk';
  tree.position.copy(onGround(spot.x, spot.y, -0.35));

  const nest = new THREE.SphereGeometry(0.85, low ? 9 : 16, low ? 9 : 18);
  const position = nest.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const band = 1 + 0.05 * Math.sin(position.getY(i) * 24);
    position.setXYZ(i, position.getX(i) * band * 0.85, position.getY(i) * 1.35, position.getZ(i) * band * 0.85);
  }
  const hive = onGround(spot.x - 1.15, spot.y + 1.3, 4.5);
  const batch = new PropBatch();
  batch.add(nest.translate(hive.x, hive.y, hive.z), 'plain', '#b8985f', 0.3);
  batch.add(new THREE.SphereGeometry(0.2, 8, 7).translate(hive.x, hive.y - 0.75, hive.z + 0.55), 'plain', '#21180f');
  return {
    solids: [{ x: spot.x, y: spot.y, radius: 1.5 }],
    meshes: [{ mesh: tree, tall: 9, castsShadow: true }, ...allTall(batch.build('hive', materials), 1)],
  };
}

function createWallow(materials, uniforms) {
  const spot = SPOTS.wallow;
  const batch = new PropBatch();
  const solids = [];
  for (const [angle, away] of [[0.6, 11], [2.2, 12], [4.4, 11.5]]) {
    const x = spot.x + Math.cos(angle) * away;
    const y = spot.y + Math.sin(angle) * away;
    const foot = onGround(x, y);
    // 樹皮被蹭掉、沾滿泥的一截
    const lean = height => foot.clone().add(new THREE.Vector3(0.15 * height, height, 0.11 * height));
    batch.add(beam(lean(-0.3), lean(2.6), 0.3, { sides: 8, tipRadius: 0.19 }), 'wood', '#a88a68');
    batch.add(beam(lean(0.05), lean(1), 0.305, { sides: 8, tipRadius: 0.265 }), 'earth', '#5a4230');
    solids.push({ x, y, radius: 0.4 });
  }
  const pool = createPool(spot, 7.4, groundHeight(spot.x, spot.y) + 0.17, uniforms);
  return { solids, meshes: [...allTall(batch.build('wallow', materials), 1.7), { mesh: pool, within: 420, castsShadow: false }] };
}

function createKiln(materials, low) {
  const spot = SPOTS.kiln;
  const batch = new PropBatch();
  const dome = new THREE.SphereGeometry(2.7, low ? 10 : 20, low ? 6 : 10, 0, TAU, 0, Math.PI / 2);
  const position = dome.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const bulge = 0.95 + 0.09 * hash(i, 111);
    position.setXYZ(i, position.getX(i) * bulge, position.getY(i) * 0.95, position.getZ(i) * bulge);
  }
  dome.userData.isSmooth = true;
  batch.add(placeAt(spot, dome), 'earth', '#5a493a', 0.2);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * TAU;
    const at = { right: Math.cos(angle) * 2.6, forward: Math.sin(angle) * 2.6 };
    batch.add(placeAt(spot, rock(0.34 + 0.16 * hash(i, 112), i + 60), at), 'plain', '#8d867b');
  }
  for (let layer = 0; layer < 4; layer++) {
    for (let k = 0; k < 7 - layer; k++) {
      const log = drum(0.17, 0.17, 2.1, 8).translate(0, -1.05, 0).rotateX(Math.PI / 2);
      const at = { right: -4.6, forward: -3.2 + k * 0.36 + layer * 0.18, height: 0.17 + layer * 0.3, turn: Math.PI / 2 };
      batch.add(placeAt(spot, log, at), 'wood', k % 2 ? '#b0926d' : '#c9a981');
    }
  }
  const point = (right, forward, height) => {
    const at = offsetFrom(spot, right, forward);
    return onGround(at.x, at.y, height);
  };
  for (const forward of [2.4, 5.4]) {
    batch.add(beam(point(-5, forward, -0.2), point(-5, forward, 1.5), 0.09, { sides: 6 }), 'wood', WOOD);
    batch.add(beam(point(-2.4, forward, -0.2), point(-2.4, forward, 2.5), 0.09, { sides: 6 }), 'wood', WOOD);
  }
  for (let k = 0; k < 9; k++) {
    const forward = 2.1 + k * 0.45;
    batch.add(beam(point(-5.4, forward, 1.42), point(-2.1, forward, 2.62), 0.12, { sides: 5 }), 'wood', '#a98c67');
  }
  batch.add(placeAt(spot, box(0.5, 0.42, 1.7), { right: -3.6, forward: 3.9 }), 'wood', WOOD);
  // 窯口砌了兩排燻黑的石頭，拱頂一塊一塊楔進去。火仍用原來那一處。
  const mouth = (g, x, y, color) => batch.add(
    placeAt(spot, g.translate(x, y, 0), { right: 1.9, forward: -1.9, turn: 0.78 }), 'rock', color);
  for (const side of [-1, 1]) for (let j = 0; j < 3; j++) {
    mouth(box(0.31, 0.24, 0.72).rotateZ(0.06 * Math.sin(j)), side * 0.54, j * 0.25, j === 2 ? '#493830' : '#736250');
  }
  for (let i = 0; i < 11; i++) {
    const a = (i + 0.5) * Math.PI / 11;
    const wedge = box(0.16, 0.28 + 0.1 * hash(i, 803), 0.9).translate(0, 0.4, 0).rotateZ(a - Math.PI / 2);
    mouth(wedge, 0, 0.73, i % 2 ? '#645344' : '#58493b');
  }
  mouth(new THREE.CircleGeometry(0.42, 10, 0, Math.PI).translate(0, 0, 0.06), 0, 0.73, '#241b15');
  mouth(box(1.34, 0.15, 0.86), 0, -0.04, '#4b4137');
  for (let i = 0; i < (low ? 9 : 26); i++) {
    const a = 1.1 + i * (TAU - 0.64) / (low ? 9 : 26);
    const stake = drum(0.055, 0.09, 1.11 + hash(i, 804) * 0.88, 5).rotateX(-0.33).translate(0, 0, 2.78).rotateY(a);
    batch.add(placeAt(spot, stake), 'wood', '#66513f');
  }
  batch.add(placeAt(spot, drum(0.29, 0.51, 0.44, 10), { height: 2.41 }), 'earth', '#403831');
  batch.add(placeAt(spot, drum(0.21, 0.21, 0.02, 10), { height: 2.845 }), 'rock', '#191714');
  batch.add(placeAt(spot, box(0.8, 0.62, 0.3), { right: 1.9, forward: -1.9, height: 0.12, turn: 0.78 }), 'ember', '#ff9a45');
  return { solids: [{ x: spot.x, y: spot.y, radius: 2.9 }], meshes: allTall(batch.build('kiln', materials), 3) };
}

// 真路兩旁的樹幹上各有三道刀痕
function createMarkedTrees(materials) {
  const batch = new PropBatch();
  const solids = [];
  for (let i = 0; i < 9; i++) {
    const along = STOP_AT.fork - 20 + i * 27;
    const right = (i % 2 ? 1 : -1) * 2.9;
    const tree = pointOnRoad(along, right);
    const foot = onGround(tree.x, tree.y);
    const top = foot.clone().add(new THREE.Vector3(0.3 * hash(i, 121), 8, 0));
    batch.add(beam(foot.clone().setY(foot.y - 0.5), top, 0.34, { sides: 9, tipRadius: 0.2 }), 'wood', '#9d8468');
    const face = pointOnRoad(along, right * 0.885);
    for (let k = 0; k < 3; k++) {
      const notch = new THREE.BoxGeometry(0.36, 0.075, 0.1)
        .rotateY(Math.atan2(tree.ty, tree.tx))
        .translate(face.x, foot.y + 1.28 + k * 0.17, -face.y);
      batch.add(notch, 'plain', '#f0dcae', 0);
    }
    solids.push({ x: tree.x, y: tree.y, radius: 0.42 });
  }
  return { solids, meshes: allTall(batch.build('marked-trees', materials), 0.6) };
}

export function createRoadside(quality, materials, uniforms) {
  const low = quality.name === 'phone';
  const crossing = createBridge(materials, low, uniforms);
  const places = [
    createWormMounds(materials, low),
    crossing,
    weatherStone(createMilestone(materials),materials,SPOTS.milestone,0),
    createBeeTree(materials, low),
    createWallow(materials, uniforms),
    createWolfHill(materials),
    createKiln(materials, low),
    createMarkedTrees(materials),
  ];
  return {
    bridge: crossing.bridge,
    solids: places.flatMap(place => place.solids),
    meshes: places.flatMap(place => place.meshes),
  };
}
