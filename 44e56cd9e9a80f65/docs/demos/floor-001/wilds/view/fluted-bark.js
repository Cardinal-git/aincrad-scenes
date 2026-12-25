// 各段路旁的樹和苗圃周圍的老樹。從原樹幹頂端一路放樣至地底，樹根不另外接圓柱。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, smoothstep } from '../lib/math.js';
import { pointOnRoad, groundHeight, nearestOnRoad, distanceToRoad } from '../terrain/land.js';
import { TREE_CELL } from '../terrain/planting.js';
import { formOf } from '../terrain/tree-forms.js';
import { LEG_ID } from '../legs/current.js';
import { DITHER_GLSL } from './fade.js';

function furrows() {
  const sheet = document.createElement('canvas');
  sheet.width = 512;
  sheet.height = 1024;
  const c = sheet.getContext('2d');
  c.fillStyle = '#9e8871';
  c.fillRect(0, 0, 512, 1024);
  // 直紋向下分股，裂口一明一暗；左右兩邊接起來。
  for (let i = 0; i < 6800; i++) {
    const x = 512 * hash(i, 721),
      y = 1240 * hash(i, 722) - 200;
    const size = i < 165 ? 1 : i < 1500 ? 0.34 : 0.115;
    const h = (55 + 220 * hash(i, 723)) * size,
      w = (1 + 6 * hash(i, 724)) * size;
    const split = new Path2D();
    split.moveTo(x, y);
    const bend = (hash(i, 725) - 0.5) * 20 * size;
    split.bezierCurveTo(x + bend, y + h * 0.42, x - bend, y + h * 0.7, x + 2 * bend, y + h);
    split.lineTo(x + w, y + 0.52 * h);
    split.closePath();
    for (const dx of [0, x < 256 ? 512 : -512]) {
      c.save();
      c.translate(dx, 0);
      c.fillStyle = '#ffe2b452';
      c.fill(split);
      c.translate(-w * 0.54, 0);
      c.fillStyle = i % 3 ? '#362f29a3' : '#69544791';
      c.fill(split);
      c.restore();
    }
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

export function roadsideTrunks(scene, quality, forest) {
  const groups = [];
  const nursery = LEG_ID === 'west-wood' ? pointOnRoad(700) : null;
  const reach = Math.min(quality.trees.solidWithin, quality.name === 'desktop' ? 44 : 19);
  const fine = quality.name === 'desktop',
    phone = quality.name === 'phone';
  const n = fine ? 72 : phone ? 14 : 32;
  const heights = phone
    ? [-0.2, 0.06, 0.28, 0.65, 1.5, 3.56]
    : [-0.26, -0.05, 0.07, 0.19, 0.34, 0.52, 0.78, 1.2, 1.8, 2.55, 3.25, 3.56];

  const positions = [],
    colors = [],
    uvs = [],
    triangles = [],
    seams = [];
  function grow(tree, seed) {
    const { x, y, turn, tint } = tree;
    const form = formOf(tree);
    const scale = tree.scale * form.wide;
    const fir = tree.kind === 'fir';
    const floor = groundHeight(x, y) - 0.15;
    const tall = tree.scale * (0.86 + 0.32 * tint) * form.trunk;
    const start = positions.length / 3;
    const here = groundHeight(x, y);
    for (const [j, h] of heights.entries()) {
      const fall = 1 - smoothstep(0, 1.05, h);
      const base = fir ? 0.305 - 0.036 * h : 0.38 - 0.039 * h;
      for (let i = 0; i <= n; i++) {
        const a = (TAU * (i % n)) / n;
        const phase = a + 0.12 * Math.sin(h * 1.17 + seed);
        const ridges = Math.max(0, Math.cos(phase * 5 + seed + 0.8 * Math.sin(a * 3))) ** 4;
        const flutes = Math.sin(phase * 14 + Math.sin(a * 5) + seed);
        const spread = 0.46 + 0.34 * Math.sin(a * 3 + seed) + 0.19 * Math.cos(7 * a);
        const foot = fall * (0.06 + spread * ridges) * (fir ? 0.68 : 1);
        const r =
          scale *
          (base + 0.026 + foot + 0.023 * flutes + 0.028 * Math.sin(phase * 6)) *
          (1 - 0.25 * smoothstep(3.14, 3.56, h));
        const lean = fir ? 0 : Math.max(0, h) * scale * 0.05;
        const px = x + Math.cos(a - turn) * r + lean * Math.cos(turn),
          pz = -y + Math.sin(a - turn) * r - lean * Math.sin(turn);
        const lift = (h - 0.02 - 0.12 * fall * (1 - ridges)) * tall;
        const py = floor + lift + fall * (groundHeight(px, -pz) - here);
        positions.push(px, py, pz);
        const shade =
          (0.63 + 0.19 * flutes + 0.16 * ridges + 0.12 * Math.cos(3 * a + seed)) * (0.76 + 0.24 * smoothstep(0, 0.48, h));
        const moss = fall * (0.45 + 0.43 * Math.sin(phase * 8 + seed));
        colors.push(shade * (1 - moss * 0.47), shade * (0.94 + moss * 0.16), shade * (0.9 - moss * 0.43));
        uvs.push(i / n, 0.07 + 0.25 * h + 0.026 * Math.cos(5 * a + seed) * fall);
        const k = start + j * (n + 1) + i;
        if (i === 0) seams.push([k, k + n]);
        if (i && j) triangles.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
      }
    }
    // 插在板根內的小根沿地勢收細，末段淺埋，避免樹腳像同高的圓裙。
    const branches = phone ? 2 : fine ? 7 : 4;
    const sides = phone ? 4 : 6;
    for (let k = 0; k < branches; k++) {
      const a = (TAU * k) / branches + seed;
      const origin = positions.length / 3;
      const along = scale * (0.94 + 0.68 * hash(k, seed * 100, 781));
      const bend = hash(k, seed * 100, 782) - 0.5;
      const rings = phone ? 3 : 6;
      for (let j = 0; j < rings; j++) {
        const t = j / (rings - 1);
        const angle = a + t * bend;
        const span = 0.23 * scale + t * along;
        const px = x + Math.cos(angle) * span,
          pz = -y + Math.sin(angle) * span;
        const py = groundHeight(px, -pz) + scale * (0.46 * (1 - t) ** 3 - 0.064 * t);
        for (let m = 0; m < sides; m++) {
          const b = (TAU * m) / sides,
            r = scale * (0.175 - 0.145 * t);
          positions.push(
            px - Math.sin(angle) * Math.cos(b) * r,
            py + r * Math.sin(b),
            pz + Math.cos(angle) * Math.cos(b) * r,
          );
          colors.push(0.45 + 0.19 * Math.sin(b), 0.41 + 0.18 * Math.sin(b), 0.32 + 0.16 * Math.sin(b));
          uvs.push((m / sides) * 0.32, t * 0.4);
          const v = origin + j * sides + m,
            u = origin + j * sides + ((m + 1) % sides);
          if (j) triangles.push(v - sides, v, u, v - sides, u, u - sides);
        }
      }
    }
  }
  for (const tree of forest.near) {
    const { x, y, kind } = tree;
    if (kind === 'shrub') continue;
    const original = nursery && Math.hypot(x - nursery.x, y - nursery.y) <= 15;
    if (!original && (distanceToRoad(x, y) > 12 || nearestOnRoad(x, y).distance > 4)) continue;
    const start = triangles.length;
    grow(tree, hash(Math.floor(x / TREE_CELL), Math.floor(y / TREE_CELL), 711) * TAU);
    groups.push({ x, y, start, end: triangles.length, shown: false });
  }
  if (!groups.length) return null;
  const g = new THREE.BufferGeometry();
  for (const [key, array, size] of [
    ['position', positions, 3],
    ['color', colors, 3],
    ['uv', uvs, 2],
  ])
    g.setAttribute(key, new THREE.Float32BufferAttribute(array, size));
  g.setIndex(triangles);
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  for (const [a, b] of seams) {
    const mid = new THREE.Vector3()
      .fromBufferAttribute(normal, a)
      .add(new THREE.Vector3().fromBufferAttribute(normal, b))
      .normalize();
    for (const i of [a, b]) normal.setXYZ(i, mid.x, mid.y, mid.z);
  }
  g.computeBoundingSphere();
  const map = furrows();
  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    bumpMap: phone ? null : map,
    bumpScale: 0.045,
    roughness: 1,
  });
  // 貼近角色時與原樹同樣讓開視線。保留原網格，只有外皮在近處隨距離漸顯。
  material.customProgramCacheKey = () => 'road-bark-' + reach;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      DITHER_GLSL +
      '\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
      float skin = (1.-smoothstep(${(reach * 0.73).toFixed(2)}, ${reach.toFixed(2)}, length(vViewPosition))) * smoothstep(.24, .65, vViewPosition.z);
      if(screenDither() >= skin) discard;`,
      );
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'road-bark';
  mesh.receiveShadow = Boolean(quality.shadows);
  // 原樹已投影。只在進出可見半徑時串起附近的索引，不逐棵繪製。
  const source = g.index.array.slice();
  const point = new THREE.Vector3();
  for (const group of groups) {
    group.bounds = new THREE.Box3();
    for (let i=group.start; i<group.end; i++)
      group.bounds.expandByPoint(point.fromBufferAttribute(g.attributes.position,source[i]));
  }
  g.index.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = false;
  scene.add(mesh);
  return (eye, frustum) => {
    let changed = false;
    for (const group of groups) {
      const shown = Math.hypot(eye.x - group.x, eye.y - group.y) < reach + 3.5 && frustum.intersectsBox(group.bounds);
      if (group.shown !== shown) changed = true;
      group.shown = shown;
    }
    if (!changed) return;
    let count = 0;
    for (const group of groups)
      if (group.shown) {
        g.index.array.set(source.subarray(group.start, group.end), count);
        count += group.end - group.start;
      }
    mesh.visible = count > 0;
    g.setDrawRange(0, count);
    g.index.needsUpdate = true;
  };
}
