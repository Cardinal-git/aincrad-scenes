// 路肩上的乾砌石座。兩側墩頭夾住遠塔，面朝路的半圈留空讓人走進來。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { STUFFS } from '../../view/stuffs.js';
import { hash } from '../../lib/math.js';
import { groundHeight, pointOnRoad, TOWER } from '../../terrain/land.js';
import { PropBatch, beam, rock } from '../../places/prop-batch.js';

export function windbreak(quality, materials) {
  const fine = quality.name === 'desktop';
  const phone = quality.name === 'phone';
  // 低檔保留靠近觀景缺口的磨角；背面兩角收直。
  const profile = [
    [1, 0.98],
    [-1, 0.98],
    [-1, -0.69],
    [-0.74, -1],
    [0.72, -1],
    [1, -0.71],
  ];
  const batch = new PropBatch();
  const hub = pointOnRoad(1115, 8);
  const yaw = Math.atan2(TOWER.x - hub.x, hub.y - TOWER.y);
  const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const at = (x, z, h) => {
    const p = new THREE.Vector3(hub.x, 0, -hub.y).addScaledVector(dir, z);
    p.x -= x * dir.z;
    p.z += x * dir.x;
    p.y = groundHeight(p.x, -p.z) + h;
    return p;
  };
  // 一種砂岩，先磨掉四角再收頂，砌縫不依柱高換色。
  const stone = (p, a, w, h, d, seed) => {
    const n = fine ? 12 : phone ? profile.length : 8,
      vertices = [],
      indices = [];
    const rings = fine
      ? [
          [0, 0.925],
          [0.13, 0.99],
          [0.82, 1],
          [1, 0.89],
        ]
      : [
          [0, 1],
          [1, 0.942],
        ];
    const round = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.32);
    for (const [j, [y, r]] of rings.entries())
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) * Math.PI * 2) / n;
        const [x, z] = phone ? profile[i] : [round(Math.cos(t)), round(Math.sin(t))];
        const at = j * n + i,
          next = j * n + ((i + 1) % n);
        const wear = hash(i, seed, 44) - 0.5;
        vertices.push(x * w * 0.51 * r * (1 + 0.09 * wear), h * y + wear * 0.046, z * d * 0.5 * r * (1 + 0.13 * wear));
        if (j) indices.push(at - n, at, next, at - n, next, next - n);
      }
    const k = (rings.length - 1) * n;
    for (let i = 1; i < n - 1; i++) indices.push(k, k + i + 1, k + i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.rotateY(yaw - a).translate(...p.toArray());
    g.computeVertexNormals();
    g.userData.isSmooth = true;
    const tint = new THREE.Color('#a69c85').multiplyScalar(0.92 + 0.12 * hash(seed, 55));
    // 用砌石本身的位置定紋理，不讓平滑法線在圓角把石紋拉成一片。
    const flat = g.toNonIndexed(),
      { position, normal } = flat.attributes;
    const uv = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) - p.x,
        z = position.getZ(i) - p.z,
        y = position.getY(i) - p.y;
      uv.push(x + 0.53 * z + hash(seed, 54), y - 0.58 * z + 0.16 * x);
    }
    batch.addRaw('plain', position.array, normal.array, uv, tint, 0.06, { kind: 'rock' });
  };
  for (const side of [-1, 1]) {
    const radius = 3.18;
    const n = fine ? 8 : 4,
      rows = fine ? 3 : 2;
    for (let j = 0; j < rows; j++) {
      const edge = (i) => (i === 0 ? 0 : i === n ? 1 : (i + 0.56 * (hash(i, j, side) - 0.5)) / n);
      for (let i = 0; i < n; i++) {
        const t = (edge(i) + edge(i + 1)) * 0.5;
        const a = side * ((side > 0 ? 0.455 : 0.31) + 1.52 * t);
        const p = at(radius * Math.sin(a), radius * Math.cos(a), -0.11 + (j * 0.57) / rows);
        stone(
          p,
          a,
          1.52 * (edge(i + 1) - edge(i)) * radius * 1.07,
          0.57 / rows + 0.018,
          j === rows - 1 ? 0.7 : 0.62,
          61 * j + i + side * 130,
        );
      }
    }
    const bearing = side * (side > 0 ? 0.423 : 0.284);
    const bed = (up) => at(radius * Math.sin(bearing), radius * Math.cos(bearing), up);
    stone(bed(-0.14), bearing, 0.74, 0.61, 0.79, 213 + side);
    if (fine) stone(bed(-0.08), bearing, 0.89, 0.26, 0.91, 141 + side);
    const levels = side === 1 ? 4 : 5;
    const seam = (j) => j * 0.222 + 0.04 * Math.sin(2 * j + side);
    for (let j = 0; j < levels; j++) {
      const a = side * (side > 0 ? 0.423 : 0.284),
        cap = j === levels - 1;
      const p = at(radius * Math.sin(a), radius * Math.cos(a), 0.395 + seam(j));
      stone(
        p,
        a + 0.035 * Math.sin(11 * j),
        cap ? 0.75 : 0.62 + 0.044 * Math.sin(j * 2),
        seam(j + 1) - seam(j) + 0.019,
        cap ? 0.84 : 0.72,
        58 + j * side,
      );
    }
    // 岩隙的苔片和枯草生在結構上，不另動地表草場。
    for (let i = 0; i < (fine ? 42 : 9); i++) {
      const a = side * (0.42 + 1.43 * hash(i, side, 801)),
        r = radius - 0.32;
      const p = at(r * Math.sin(a), r * Math.cos(a), 0.13 + 0.09 * hash(i, side, 811));
      const g = rock(0.12 + 0.12 * hash(i, side, 812), i, { detail: 0 });
      g.scale(1.28, 0.48, 0.54)
        .rotateY(yaw - a)
        .translate(...p.toArray());
      if (!phone && (fine || i < 1)) batch.add(g, 'leaf', i % 2 ? '#737542' : '#6b7438');
      const foot = at((r - 0.11) * Math.sin(a), (r - 0.11) * Math.cos(a), -0.02);
      const points = [];
      for (let j = 0; j < (fine ? 12 : 3); j++) {
        const b = j * 2.4,
          dx = Math.cos(b),
          dz = Math.sin(b);
        const h = 0.13 + 0.29 * hash(i, j, side);
        const start = foot.clone().add(new THREE.Vector3(dx * 0.086, 0, dz * 0.086));
        const tip = start.clone().add(new THREE.Vector3(0.12 * dx, h, 0.12 * dz));
        const end = start.clone().add(new THREE.Vector3(-dz * 0.05, 0, dx * 0.05));
        points.push(start, end, tip);
      }
      batch.add(new THREE.BufferGeometry().setFromPoints(points), 'leaf', i % 2 ? '#85923e' : '#6b8236');
    }
    if (fine)
      for (let j = 0; j < levels; j++) {
        const a = side * (side > 0 ? 0.423 : 0.284);
        const p = at(radius * Math.sin(a), radius * Math.cos(a), 0.395 + seam(j));
        for (let i = 0; i < 7; i++) {
          const u = 0.74 + 0.19 * i + 0.28 * Math.sin(j * 2.7),
            w = 0.285 + 0.034 * Math.sin(j * 2);
          const g = rock(0.035 + 0.05 * hash(i, j, 315), i + 44, { detail: 0 })
            .scale(1, 0.47, 1)
            .translate(w * Math.cos(u), 0.08 + hash(i, j, 231) * 0.104, 0.35 * Math.sin(u))
            .rotateY(yaw - a)
            .translate(...p.toArray());
          batch.add(g, 'leaf', i % 2 ? '#747b4a' : '#626638');
        }
      }
  }
  // 折下的枝條靠在樹腳，朝路側的斷口露出淺色心材。
  const foot = pointOnRoad(1113, 11.7);
  const root = new THREE.Vector3(foot.x, groundHeight(foot.x, foot.y), -foot.y);
  const elbow = root.clone().add(new THREE.Vector3(-0.48, 1.04, 0.84));
  const tip = at(2.2, -3.2, 0.18);
  const stick = (a, b, r, s) => batch.add(beam(a, b, r, { tipRadius: s, sides: fine ? 10 : 6 }), 'paint', '#6a5037');
  // 肩部在樹幹裡變粗，彎到外側後突然劈開。外皮與斷面共用同一道不齊的輪廓。
  const collar = new THREE.CatmullRomCurve3(
    [
      [-0.14, 3.1, 0.02],
      [-0.48, 3.22, 0.16],
      [-0.87, 3.61, 0.28],
      [-1.34, 3.95, 0.34],
      [-1.76, 4.08, 0.41],
    ].map((v) => root.clone().add(new THREE.Vector3(...v))),
  );
  const count = fine ? 12 : phone ? 3 : 4,
    sides = fine ? 17 : 7;
  const branch = new THREE.TubeGeometry(collar, count, 1, sides);
  const pos = branch.attributes.position;
  const centre = collar.getPointAt(1),
    grain = collar.getTangentAt(1);
  const broken = [];
  for (let j = 0; j <= count; j++) {
    const t = j / count,
      mid = collar.getPointAt(t);
    for (let i = 0; i <= sides; i++) {
      const k = j * (sides + 1) + i;
      const wave = hash(i % sides, 561);
      const point = new THREE.Vector3().fromBufferAttribute(pos, k).sub(mid);
      point.multiplyScalar(0.145 + 0.21 * (1 - t) ** 2 + 0.052 * wave).add(mid);
      if (j === count) point.addScaledVector(grain, 0.32 * wave - 0.1);
      pos.setXYZ(k, ...point.toArray());
      if (j === count && i < sides) broken.push(point);
    }
  }
  branch.computeVertexNormals();
  branch.userData.isSmooth = true;
  const flat = branch.toNonIndexed().attributes;
  batch.addRaw('plain', flat.position.array, flat.normal.array, flat.uv.array, new THREE.Color('#574132'), 0.085, {
    kind: 'paint',
  });
  const end = centre.clone().addScaledVector(grain, 0.04);
  for (const [i, p] of broken.entries()) {
    const q = broken[(i + 1) % sides];
    const outward = q.clone().sub(p).cross(end.clone().sub(p)).dot(grain) > 0;
    batch.add(
      new THREE.BufferGeometry().setFromPoints(outward ? [p, q, end] : [q, p, end]),
      'paint',
      i % 3 ? '#c39764' : '#ad7a48',
    );
    if (i % 3 === 0)
      batch.add(
        beam(p, p.clone().addScaledVector(grain, 0.23 + hash(i, 815) * 0.16), 0.043, { tipRadius: 0.005, sides: 4 }),
        'paint',
        '#d2a267',
      );
  }
  stick(root, elbow, 0.35, 0.28);
  stick(elbow, tip, 0.28, 0.21);
  stick(elbow, elbow.clone().add(new THREE.Vector3(-0.67, 0.64, 0.2)), 0.14, 0.065);
  batch.add(
    beam(tip, tip.clone().addScaledVector(tip.clone().sub(elbow).normalize(), 0.026), 0.163, { sides: 8 }),
    'paint',
    '#c4a06a',
  );
  const meshes = batch.build('wind-seat', materials);
  for (const mesh of meshes) {
    const { stuff, position, color } = mesh.geometry.attributes;
    for (let i = 0; i < stuff.count; i++)
      if (stuff.getX(i) === STUFFS.rock[0]) {
        stuff.setZ(i, 1.9);
        stuff.setW(i, 0.42);
        const x = position.getX(i),
          z = position.getZ(i),
          y = position.getY(i);
        const streak = Math.max(0, Math.sin(8 * x + z * 6) * Math.cos(4 * y - 2 * z));
        const c = new THREE.Color().fromBufferAttribute(color, i).lerp(new THREE.Color('#69763f'), 0.66 * streak);
        color.setXYZ(i, c.r, c.g, c.b);
      }
  }
  return {
    solids: [],
    meshes: meshes.map((mesh) => ({ mesh, within: 150, castsShadow: true })),
  };
}
