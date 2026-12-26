// 頭髮、鬍子：一頂貼著頭的髮帽，外面一束束從髮旋往下貼。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, lerp, smoothstep } from '../lib/math.js';
import { STUFF, markStuff } from './stuff.js';

// 髮束：沿著弧線的扁帶子，尾端才收尖。hang 是最後垂下來的程度
export function lock(from, to, bend, width, { sides = 6, rings = 8, thickness = 0.42 } = {}) {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(...bend), new THREE.Vector3(...to));
  const positions = [];
  const along = [];
  const index = [];
  const out = new THREE.Vector3();
  const across = new THREE.Vector3();
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const centre = curve.getPoint(t);
    out.set(centre.x, 0.02, centre.z).normalize();
    across.crossVectors(curve.getTangent(t), out).normalize();
    const reach = width * (0.55 + 0.6 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.62)) * (1 - smoothstep(0.62, 1, t) * 0.94);
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * TAU;
      const c = Math.cos(angle) * reach;
      const s = Math.sin(angle) * reach * thickness;
      positions.push(centre.x + across.x * c + out.x * s, centre.y + across.y * c + out.y * s, centre.z + across.z * c + out.z * s);
      along.push([0.5 + 0.5 * Math.cos(angle), t]);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return markStuff(geometry, STUFF.hair, { at: i => along[i], faceSlot: hash(from[0] * 100, to[0] * 100, 3) * 9 });
}

// side、back：兩側和後面長到哪；fringe：瀏海長到哪（0 沒有）；out：蓬多少；part：分邊在哪一側
const HAIR = {
  short: { side: 1.628, back: 1.57, fringe: 1.69, out: 0.002, locks: 30, part: 0.35 },
  tousled: { side: 1.618, back: 1.552, fringe: 1.672, out: 0.006, locks: 34, part: -0.4, messy: 1 },
  bob: { side: 1.548, back: 1.525, fringe: 1.682, out: 0.012, locks: 34, part: 0.2 },
  long: { side: 1.42, back: 1.27, fringe: 1.685, out: 0.014, locks: 36, part: 0.3 },
  bun: { side: 1.655, back: 1.61, fringe: 1.708, out: -0.002, locks: 26, bun: true, part: 0.1 },
  tail: { side: 1.63, back: 1.595, fringe: 1.688, out: 0.002, locks: 28, tail: true, part: -0.3 },
  thin: { side: 1.618, back: 1.572, fringe: 0, out: 0, locks: 24, bald: true, part: 0 },
};

export function addHair(look, attach, detail) {
  const fine = detail !== 'low';
  const style = HAIR[look.hairStyle];
  if (!style) return;
  const tint = i => new THREE.Color(look.hair).multiplyScalar(0.92 + 0.3 * hash(i, 8, 43));
  const crown = [0.02 * style.part, 1.765, -0.036];
  const shape = { high: { sides: 5, rings: 7 }, medium: { sides: 4, rings: 5 }, low: { sides: 3, rings: 4 } }[detail];
  if (!style.bald) {
    const cap = new THREE.SphereGeometry(0.1035, fine ? 18 : 9, fine ? 11 : 6, 0, TAU, 0, Math.PI * 0.62);
    markStuff(cap, STUFF.hair, { at: i => [cap.attributes.uv.getX(i) * 6, 0.12 + 0.5 * (1 - cap.attributes.uv.getY(i))] });
    attach(
      cap.scale(0.955, 1.03, 1.04).rotateX(-0.5).translate(0, 1.665, -0.018),
      'head',
      new THREE.Color(look.hair).multiplyScalar(0.8),
    );
  }
  const count = Math.ceil(style.locks * { high: 1, medium: 0.8, low: 0.36 }[detail]);
  for (let i = 0; i < count; i++) {
    const around = ((i + 0.5 + 0.3 * (hash(i, 5, 41) - 0.5)) / count) * TAU;
    const facing = Math.cos(around);
    const s = Math.sin(around);
    const isFringe = facing > 0.6;
    if (isFringe && !style.fringe) continue;
    const jitter = hash(i, 3, 41) - 0.5;
    const rough = 0.014 + 0.016 * (style.messy ?? 0);
    const base = isFringe ? style.fringe : lerp(style.side, style.back, smoothstep(0.35, -0.75, facing));
    const length = base + jitter * rough * 1.6;
    const reach = 0.1025 + style.out + (i % 2) * 0.003;
    const swept = isFringe ? style.part * 0.05 : 0; // 瀏海往一邊撥
    const root = style.bald ? [s * 0.088, 1.68, facing * 0.092 - 0.012] : [crown[0] + s * 0.014, crown[1], crown[2] + facing * 0.014];
    const bend = style.bald
      ? [s * 0.108, 1.665, facing * 0.112 - 0.012]
      : [s * (reach + 0.024) + swept * 0.4, 1.77 + 0.006 * (i % 3), facing * (reach + 0.03) - 0.012];
    const end = [s * reach + jitter * rough + swept, length, facing * (reach + 0.003) - 0.01];
    attach(lock(root, end, bend, { high: 0.0215, medium: 0.026, low: 0.05 }[detail], shape), 'head', tint(i), true);
  }
  if (style.bun) {
    const bun = new THREE.SphereGeometry(0.05, fine ? 12 : 7, fine ? 9 : 5);
    markStuff(bun, STUFF.hair, { at: i => [bun.attributes.uv.getX(i) * 4, bun.attributes.uv.getY(i)] });
    attach(bun.rotateX(1.2).translate(0, 1.722, -0.118), 'head', tint(1), true);
  }
  if (style.tail) {
    for (const [offset, i] of fine
      ? [
          [-0.014, 1],
          [0.012, 2],
          [0, 3],
        ]
      : [[0, 1]]) {
      attach(
        lock(
          [offset, 1.7, -0.105],
          [0.01 + offset * 2, 1.37 + 0.02 * i, -0.15],
          [offset, 1.68, -0.235 + 0.008 * i],
          fine ? 0.028 : 0.042,
          { ...shape, thickness: 0.7 },
        ),
        'head',
        tint(i),
        true,
      );
    }
  }
}

export function addBeard(look, attach, fine) {
  if (!look.beard) return;
  const { color, length = 0.05 } = look.beard;
  const half = fine ? 6 : 3;
  for (let i = -half; i <= half; i++) {
    const s = i / half;
    const shade = new THREE.Color(color).multiplyScalar(0.9 + 0.2 * hash(i, 4, 47));
    const root = [s * 0.068, 1.59 + 0.032 * s * s, 0.074 - 0.052 * s * s];
    const tip = [s * 0.036, 1.566 - length * (1 - 0.35 * s * s) + 0.008 * (hash(i, 6, 47) - 0.5), 0.074 - 0.03 * s * s];
    attach(
      lock(root, tip, [s * 0.074, 1.57, 0.106 - 0.045 * s * s], fine ? 0.015 : 0.026, { sides: fine ? 5 : 3, rings: fine ? 6 : 3 }),
      'head',
      shade,
      true,
    );
  }
  for (const sign of [-1, 1]) {
    // 上唇
    attach(
      lock([sign * 0.003, 1.5985, 0.099], [sign * 0.042, 1.583, 0.078], [sign * 0.024, 1.602, 0.103], 0.0085, { sides: 4, rings: 4 }),
      'head',
      color,
      true,
    );
  }
}
