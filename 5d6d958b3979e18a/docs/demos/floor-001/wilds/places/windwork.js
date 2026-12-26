// 主路視線內的布、掛飾和風輪。每處共一批，依原本場景的時鐘與風量更新。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { LEG_ID } from '../legs/current.js';
import { groundHeight, pointOnRoad } from '../terrain/land.js';
import { housesNear, footingOf } from './floors.js';
import { Sketch } from './house-sketch.js';
import { moorings } from './moorings.js';

const rust = '#b95439',
  ochre = '#d8a047',
  flax = '#e0c18a',
  blue = '#417486',
  wood = '#73462d';
const above = (x, y, h) => [x, groundHeight(x, y) + h, -y];

export function windwork(uniforms, quality) {
  const moves = [],
    colors = [],
    pts = [],
    triangles = [],
    pieces = [];
  const light = quality.name !== 'desktop';
  const part = (name, draw) => {
    const start = pts.length / 3;
    draw();
    pieces.push({ name, start, end: pts.length / 3 });
  };
  // x 為掛件橫軸，z 迎著來路。每個頂點只記一次固定點與可動方向。
  function frame([x, y, z], angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return (u, v, w) => [x + c * u + s * w, y + v, z - s * u + c * w];
  }
  function quad(points, tint) {
    const j = pts.length / 3,
      color = new THREE.Color(tint);
    for (const p of points) {
      if (typeof p === 'function') {
        moves.push([pts.length, p]);
        pts.push(...p(0, 0.3));
      } else pts.push(...p);
      colors.push(...color.toArray());
    }
    triangles.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  function pole(at, h, r) {
    for (let j = 0; j < 4; j++) {
      const atY = (k, y) => at(r * Math.cos(k * 1.571), y, r * Math.sin(k * 1.571));
      quad([atY(j, 0), atY(j + 1, 0), atY(j + 1, h), atY(j, h)], wood);
    }
  }
  function cross(at, l, r, h, thick) {
    quad([at(l, h, 0), at(r, h, 0), at(r, h + thick, 0), at(l, h + thick, 0)], wood);
    quad([at(l, h, 0), at(r, h, 0), at(r, h, thick), at(l, h, thick)], wood);
  }
  // 尾端分叉，縫邊和布身一起吃風。
  function pennant(origin, angle, w, h, tint, seed) {
    const at = frame(origin, angle);
    const n = light ? 6 : 11;
    const p = (k, v) => (t, wind) => {
      const u = k / n,
        wave = 3.62 * t - 7.6 * u + seed;
      const billow = Math.sin(wave) + 0.47 * Math.sin(1.72 * wave - seed);
      return at(
        w * u * (1 - 0.21 * (1 - Math.abs(v * 2 - 1)) * u ** 5),
        -h * v * (1 - 0.32 * u) - h * u * (0.28 - (seed === 5 ? 0.43 : 0.27) * wind * billow),
        w * 0.21 * wind * billow * u,
      );
    };
    for (let i = 0; i < n; i++)
      for (const [a, b, c] of [
        [0, 0.47, tint],
        [0.47, 0.59, flax],
        [0.59, 1, tint],
      ])
        quad([p(i, a), p(i + 1, a), p(i + 1, b), p(i, b)], i === 0 ? ochre : c);
  }
  function sample(origin, angle, w, h, tint, seed) {
    const at = frame(origin, angle);
    const n = light ? 3 : 6;
    const p = (u, v) => (t, wind) => {
      const sway = wind * (0.44 * Math.sin(t * 2.84 + seed - v * 1.84) + 0.16 * Math.sin(5.1 * t + u * 4 + seed));
      return at(
        (u - 0.5) * w + 0.19 * h * v * sway,
        -v * h * (1 - 0.45 * sway * sway) + 0.055 * w * v * Math.sin(6 * u + seed),
        v * h * sway + 0.045 * w * Math.cos(u * 7),
      );
    };
    for (let i = 0; i < n; i++)
      for (const [a, b, c] of [
        [0, 0.34, tint],
        [0.34, 0.78, tint],
        [0.78, 0.89, flax],
        [0.89, 1, tint],
      ])
        quad([p(i / n, a), p((i + 1) / n, a), p((i + 1) / n, b), p(i / n, b)], c);
  }
  function wheel(origin, angle, r, tint, seed) {
    const at = frame(origin, angle);
    pole(at, 1.66 * r, 0.073 * r);
    cross(at, -0.13 * r, 0.13 * r, 1.49 * r, 0.19 * r);
    for (let j = 0; j < 6; j++) {
      const blade = (a, d, z) => (t, wind) => {
        const spin = t * 1.78 + 0.53 * wind * Math.sin(t * 2.7 + seed) + (j * Math.PI) / 3 + seed + a;
        return at(d * r * Math.cos(spin), r * (1.55 + d * Math.sin(spin)), r * z);
      };
      quad(
        [blade(0, 0.04, 0.16), blade(0.37, 0.88, 0.11), blade(0.08, 1, 0.25), blade(-0.17, 0.85, 0.31)],
        j % 2 ? tint : flax,
      );
    }
  }
  if (LEG_ID === 'river-road') {
    moorings((_, spot, floor, draw, id) => {
      const at = Sketch.placer(spot, floor);
      if (id === 0) part('mast', () => pennant(at(1.36, 17.93, 0), 1.14, 5.2, 1.36, rust, 1));
      if (id === 1)
        part('net', () => {
          const post = frame(at(4.8, 8.69, 0), spot.turn);
          pole(post, 3.82, 0.085);
          cross(post, -2.73, 0.17, 3.66, 0.11);
          sample(post(-1.33, 3.7, 0.04), spot.turn, 2.23, 3.07, ochre, 3);
        });
      if (id === 2) part('boom', () => pennant(at(2, 17.8, 0), 1.04, 6.18, 2.01, blue, 5));
    });
  } else if (LEG_ID === 'outer-town') {
    for (const h of housesNear(pointOnRoad(610), 60)) {
      if (!['tailor', 'leather'].includes(h.name)) continue;
      const at = Sketch.placer(h, footingOf(h).high + 0.12),
        sign = h.name === 'tailor' ? 1 : -1;
      part(h.name, () =>
        sample(
          at(sign * (h.width / 2 - 0.4), 4.2, h.depth / 2 + 2.57),
          h.turn + 1.57,
          sign > 0 ? 0.38 : 0.52,
          1.62,
          sign > 0 ? rust : ochre,
          sign,
        ),
      );
    }
    const { x, y, tx, ty } = pointOnRoad(615.525);
    const at = Sketch.placer({ x, y, turn: Math.atan2(ty, tx) - Math.PI / 2 }, groundHeight(x, y));
    part('lines', () => sample(at(-5.12, 4.53, 0), Math.atan2(ty, tx) - Math.PI / 2, 0.93, 1.48, blue, 4));
  } else if (LEG_ID === 'valley-road' || LEG_ID === 'tower-road') {
    for (const [i, a] of [2.4, 0.75].entries()) {
      const x = 569 + 10.5 * Math.cos(a),
        y = 3034 + 10.5 * Math.sin(a);
      part('lamp' + i, () => {
        const at = frame(above(x, y, 3.09), -0.6);
        pole(at, 1.89, 0.049);
        cross(at, -1.45, 0.15, 1.78, 0.068);
        sample(at(-0.79, 1.81, 0.027), -0.6, 1.09, 1.51, i ? rust : blue, i * 5);
      });
    }
    part('arch', () => {
      const at = frame(above(570.75, 3126.68, 6.15));
      pole(at, 3.4, 0.076);
      pennant(at(0, 3.3, 0), 0.25, 5.33, 1.38, rust, 0.45);
    });
  } else if (LEG_ID === 'meadow' || LEG_ID === 'east-road') {
    part('belfry', () => {
      const at = frame(above(-3150, 250, 6.73));
      pole(at, 2.04, 0.07);
      pennant(at(0, 1.93, 0), -0.18, 2.64, 0.74, rust, 2);
    });
    for (const h of housesNear({ x: -3150, y: 250 }, 48)) {
      const at = Sketch.placer(h, footingOf(h).high + 0.12);
      if (h.seed === 5) part('smith', () => wheel(at(0, h.wall + h.rise - 0.67, 0), -0.2, 1.14, blue, 4));
      if (h.seed === 9)
        part('linen', () => {
          const mount = frame(at(0, 2.36, h.depth / 2 + 1.94), h.turn);
          cross(mount, -h.width / 2 + 0.08, h.width / 2 - 0.08, 0, 0.068);
          sample(mount(0.8, 0.03, 0), h.turn, 0.88, 1.22, ochre, 5);
        });
    }
  }
  if (!moves.length) return null;
  const geo = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(pts, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 4;
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, roughness: 0.94 }),
  );
  mesh.name = 'town-wind';
  mesh.userData.pieces = pieces;
  return {
    meshes: [{ mesh, within: LEG_ID === 'river-road' ? 340 : 210 }],
    update() {
      if (!mesh.visible) return;
      const t = uniforms.clock.value,
        wind = uniforms.windStrength.value;
      for (const [i, move] of moves) position.array.set(move(t, wind), i);
      position.needsUpdate = true;
    },
  };
}
