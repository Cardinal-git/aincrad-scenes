// 狼丘：不管幾點、晴雨經過，都看得出這裡是狼的地方。
// 坡上有窩口和刨出來的土，窩前和路邊有啃過的骨頭，樹樁上有爪痕。腳印在 beasts/tracks.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { PropBatch, beam, headingOf, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';

const GREY_ROCK = '#8f8b81';
const BONE = '#d9d0b8';
const OLD_BONE = '#b5ab92';
const EARTH = '#84684b';
const crest = SPOTS['wolf-crest'];
const den = SPOTS['wolf-den'];

function addCrestRocks(batch, solids) {
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.4;
    const away = 6 + 26 * Math.sqrt(i / 18);
    const at = { right: Math.cos(angle) * away - 6, forward: Math.sin(angle) * away * 0.7 };
    const spot = offsetFrom(crest, at.right, at.forward);
    const blocksDen = Math.hypot(spot.x - den.x, spot.y - den.y) < 13;
    if (at.right > 14 || blocksDen) continue; // 面向路的坡線留空，讓狼站
    const size = 0.5 + 1.7 * hash(i, 101);
    batch.add(placeAt(crest, rock(size, i + 30, { flatness: 0.85 }), { ...at, height: size * 0.12, turn: angle }), 'plain', GREY_ROCK);
    solids.push({ ...spot, radius: size * 0.8 });
  }
}

// 窩：兩塊側石頂著一塊橫石，裡面是黑的，前面一攤刨出來的土
function addDen(batch, litter, solids) {
  const stones = [
    { size: 1.5, right: 0.2, forward: -2.1, height: 0.35 },
    { size: 1.35, right: 0.1, forward: 2.0, height: 0.30 },
    { size: 1.75, right: -0.9, forward: 0.1, height: 1.75 },
    { size: 1.2, right: -1.6, forward: -2.4, height: 1.1 },
    { size: 1.1, right: -1.5, forward: 2.3, height: 1.0 },
  ];
  stones.forEach(({ size, ...at }, i) => {
    batch.add(placeAt(den, rock(size, 60 + i, { flatness: 0.72 }), { ...at, turn: i * 1.3 }), 'plain', GREY_ROCK);
  });
  const mouth = new THREE.SphereGeometry(1.25, 14, 10).scale(0.5, 0.86, 1.15);
  batch.add(placeAt(den, mouth, { right: -0.1, height: 0.62 }), 'ember', '#050403', 0);
  for (let i = 0; i < 26; i++) {
    const spread = (hash(i, 161) - 0.5) * 6;
    const out = 1.4 + 3.6 * hash(i, 162);
    const heap = rock(0.16 + 0.34 * hash(i, 163), 70 + i, { flatness: 0.34, detail: 0 });
    litter.add(placeAt(den, heap, { right: out, forward: spread, height: 0.02 }), 'earth', EARTH, 0.25);
  }
  // 窩和四周的石頭合成一整塊，中間不留縫：人不會擠進去出不來
  solids.push({ x: den.x, y: den.y, radius: 4.1 });
}

function longBone(length) {
  const shaft = new THREE.CylinderGeometry(0.022, 0.026, length, 6).rotateZ(Math.PI / 2);
  const knob = side => new THREE.SphereGeometry(0.047, 7, 5).translate((side * length) / 2, 0, 0);
  return [shaft, knob(-1), knob(1)];
}

function addScatteredBones(batch, spot, count, reach, salt) {
  for (let i = 0; i < count; i++) {
    const angle = hash(i, salt) * TAU;
    const away = reach * Math.sqrt(hash(i, salt + 1));
    const at = { right: Math.cos(angle) * away, forward: Math.sin(angle) * away, height: 0.05, turn: hash(i, salt + 2) * TAU };
    for (const piece of longBone(0.24 + 0.22 * hash(i, salt + 3))) {
      batch.add(placeAt(spot, piece, at), 'plain', i % 3 ? BONE : OLD_BONE, 0.05);
    }
  }
}

// 一副野豬的肋骨和頭骨：從路上一眼看得到
function addBoarRemains(batch, spot) {
  const heading = headingOf(spot) + 0.5;
  const base = onGround(spot.x, spot.y);
  const place = geometry => geometry.rotateY(heading).translate(base.x, base.y, base.z);
  batch.add(place(beam(new THREE.Vector3(0, 0.12, -0.75), new THREE.Vector3(0, 0.16, 0.7), 0.045, { sides: 6 })), 'plain', OLD_BONE);
  for (let i = 0; i < 7; i++) {
    for (const side of [-1, 1]) {
      if (hash(i, side + 2, 171) < 0.16) continue; // 少了幾根
      const size = 0.30 + 0.10 * Math.sin((i / 6) * Math.PI);
      const rib = new THREE.TorusGeometry(size, 0.017, 5, 9, 2.1).rotateZ(side > 0 ? -0.55 : 1.59).translate(0, 0.14, -0.55 + i * 0.17);
      batch.add(place(rib), 'plain', BONE, 0.05);
    }
  }
  const skull = new THREE.SphereGeometry(0.15, 10, 8).scale(0.85, 0.85, 1.1).translate(0.1, 0.13, 1.12);
  const snout = new THREE.CylinderGeometry(0.055, 0.11, 0.34, 8).rotateX(Math.PI / 2).translate(0.1, 0.10, 1.36);
  batch.add(place(skull), 'plain', BONE, 0.05);
  batch.add(place(snout), 'plain', BONE, 0.05);
  for (const side of [-1, 1]) {
    const socket = new THREE.SphereGeometry(0.036, 6, 5).translate(0.1 + side * 0.09, 0.17, 1.2);
    batch.add(place(socket), 'ember', '#0d0a07', 0);
    const tusk = new THREE.TorusGeometry(0.075, 0.013, 5, 7, 1.7).rotateY(Math.PI / 2).translate(0.1 + side * 0.09, 0.10, 1.42);
    batch.add(place(tusk), 'plain', '#efe6cd', 0);
  }
}

// 路邊的枯樁：狼在上面磨爪
function addClawedStump(batch, solids) {
  const spot = pointOnRoad(STOP_AT.wolf - 74, -5.2);
  const foot = onGround(spot.x, spot.y, -0.3);
  const top = foot.clone().add(new THREE.Vector3(0.12, 1.75, 0.05));
  batch.add(beam(foot, top, 0.30, { sides: 9, tipRadius: 0.21 }), 'wood', '#a88a68');
  for (let i = 0; i < 4; i++) {
    const scratch = new THREE.BoxGeometry(0.022, 0.52 - 0.06 * i, 0.03).rotateZ(0.12);
    batch.add(placeAt(spot, scratch, { right: 0.245, forward: -0.12 + i * 0.075, height: 1.0 }), 'plain', '#ecd7ab', 0);
  }
  solids.push({ x: spot.x, y: spot.y, radius: 0.4 });
}

export function createWolfHill(materials) {
  const rocks = new PropBatch();
  const litter = new PropBatch(); // 骨頭、碎土：小東西，走近才畫
  const solids = [];
  addCrestRocks(rocks, solids);
  addDen(rocks, litter, solids);
  addClawedStump(rocks, solids);
  addScatteredBones(litter, { ...den, ...offsetFrom(den, 4.2, 0.6) }, 12, 3.6, 181);
  addBoarRemains(litter, pointOnRoad(STOP_AT.wolf - 58, -5.6));
  addScatteredBones(litter, pointOnRoad(STOP_AT.wolf - 57, -4.6), 6, 1.8, 191);
  return {
    solids,
    meshes: [
      ...rocks.build('wolf-hill', materials).map(mesh => ({ mesh, tall: 2.4, castsShadow: true })),
      ...litter.build('wolf-litter', materials).map(mesh => ({ mesh, tall: 0.4, castsShadow: true })),
    ],
  };
}
