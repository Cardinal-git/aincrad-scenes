// 蜂樹：一棵枯了很久的老橡樹。樹幹粗、根部外張、半邊空心，只剩幾根主枝。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { mergeVertices } from '../../../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, hash, lerp, smoothstep } from '../lib/math.js';

// 沿著一串點長出一根會變細、帶瘤的枝
function limb(points, radiusFrom, radiusTo, { rings, sides, knots = 0.12, flare = 0, salt = 0 }) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  const frames = curve.computeFrenetFrames(rings, false);
  const positions = [];
  const index = [];
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const centre = curve.getPoint(t);
    const base = lerp(radiusFrom, radiusTo, t ** 0.8) * (1 + flare * (1 - smoothstep(0, 0.32, t)) ** 2);
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * TAU;
      const root = flare * 0.34 * (1 - smoothstep(0, 0.22, t)) * Math.max(0, Math.sin(angle * 5 + salt)) ** 2;
      const ridge = 0.07 * Math.sin(angle * 9 + t * 5 + salt);
      const knot = knots * (hash(ring, side, salt) - 0.5);
      const reach = base * (1 + root + ridge + knot);
      const c = Math.cos(angle) * reach;
      const s = Math.sin(angle) * reach;
      const n = frames.normals[ring];
      const b = frames.binormals[ring];
      positions.push(centre.x + n.x * c + b.x * s, centre.y + n.y * c + b.y * s, centre.z + n.z * c + b.z * s);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = ring * sides + side;
      const next = ring * sides + ((side + 1) % sides);
      index.push(a, next, a + sides, next, next + sides, a + sides);
    }
  }
  return { positions, index };
}

function join(parts) {
  const positions = [];
  const index = [];
  for (const part of parts) {
    const base = positions.length / 3;
    positions.push(...part.positions);
    index.push(...part.index.map(vertex => vertex + base));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  const smooth = mergeVertices(geometry, 0.0005);
  smooth.computeVertexNormals();
  smooth.computeBoundingSphere();
  return smooth;
}

export function buildHollowTree(low) {
  const sides = low ? 9 : 18;
  const parts = [
    limb(
      [
        [0, -0.5, 0],
        [0.08, 1.1, 0.05],
        [-0.1, 2.5, -0.05],
        [0.12, 3.7, 0.1],
      ],
      0.92,
      0.62,
      { rings: low ? 7 : 16, sides, flare: 0.75, salt: 2 },
    ),
  ];
  const boughs = 6;
  for (let i = 0; i < boughs; i++) {
    const angle = (i / boughs) * TAU + (hash(i, 71) - 0.5) * 0.7;
    const reach = 2.1 + 2.3 * hash(i, 72);
    const rise = 1.5 + 3.1 * hash(i, 73);
    const at = (share, height, wobble = 0) => [
      Math.cos(angle + wobble) * reach * share + 0.1,
      3.3 + rise * height,
      Math.sin(angle + wobble) * reach * share + 0.05,
    ];
    const elbow = (hash(i, 74) - 0.5) * 0.6;
    parts.push(
      limb([at(0.05, 0), at(0.38, 0.3, elbow), at(0.72, 0.52, -elbow * 0.4), at(1, 1)], 0.36 - 0.02 * i, 0.055, {
        rings: low ? 5 : 10,
        sides: low ? 5 : 9,
        salt: i + 5,
      }),
    );
    const twigs = low ? 1 : 3;
    for (let k = 0; k < twigs; k++) {
      const start = at(0.55 + 0.16 * k, 0.42 + 0.18 * k, -elbow * 0.3);
      const turn = angle + (k % 2 ? 0.9 : -0.9) + hash(i, k, 75) * 0.5;
      const length = 0.9 + 0.9 * hash(i, k, 76);
      const tip = [start[0] + Math.cos(turn) * length, start[1] + 0.35 + 0.8 * hash(i, k, 77), start[2] + Math.sin(turn) * length];
      const middle = start.map((value, axis) => (value + tip[axis]) / 2 + (axis === 1 ? 0.18 : 0));
      parts.push(limb([start, middle, tip], 0.1, 0.018, { rings: 4, sides: low ? 3 : 5, salt: k }));
    }
  }
  return join(parts);
}

// 歪樹的枝子從哪長到哪。花開在這些枝子上，見 places/blossom.js
export const crookedBranches = () =>
  Array.from({ length: 7 }, (_, i) => {
    const start = [0.75 + 0.2 * i, 1.75 + 0.13 * i, 0.08];
    const side = i % 2 ? 1 : -1;
    const length = 1.1 + 0.8 * hash(i, 81);
    const tip = [start[0] + length, start[1] + 0.55 + 0.7 * hash(i, 82), start[2] + side * length * 0.55];
    const middle = [(start[0] + tip[0]) / 2, (start[1] + tip[1]) / 2 + 0.2, (start[2] + tip[2]) / 2];
    const ends = [0, 1].map(k => [tip[0] + 0.35 + 0.3 * hash(i, k, 83), tip[1] + 0.2 * (k ? 1 : -0.4), tip[2] + (k ? 0.35 : -0.3)]);
    return { i, start, middle, tip, ends };
  });

// 里程石過去那棵長歪的樹：風從小就往同一邊吹，枝都往下風處長
export function buildCrookedTree() {
  const parts = [
    limb(
      [
        [0, -0.4, 0],
        [0.25, 0.9, 0.05],
        [0.95, 1.9, 0.1],
        [2.0, 2.55, 0],
      ],
      0.27,
      0.13,
      { rings: 12, sides: 10, flare: 0.5, salt: 9 },
    ),
  ];
  for (const { i, start, middle, tip, ends } of crookedBranches()) {
    parts.push(limb([start, middle, tip], 0.085, 0.016, { rings: 6, sides: 6, salt: i }));
    for (const [k, end] of ends.entries()) {
      parts.push(
        limb([middle, [(middle[0] + end[0]) / 2, (middle[1] + end[1]) / 2 + 0.12, (middle[2] + end[2]) / 2], end], 0.034, 0.009, {
          rings: 4,
          sides: 4,
          salt: k + 3,
        }),
      );
    }
  }
  return join(parts);
}
