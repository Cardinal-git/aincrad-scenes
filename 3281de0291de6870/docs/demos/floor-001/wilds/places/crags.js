// 每一塊石頭有自己的走向。下端和背部埋進山裡，山脊、兩塊石頭之間留原來的草坡。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp, TAU } from '../lib/math.js';
import { groundHeight, pointOnRoad, nearestOnRoad } from '../terrain/land.js';
import { offsetFrom } from './prop-batch.js';
import { cragPaint } from './crag-paint.js';

// flatFace：回音壁站的地方。那一段不放一塊塊的岩體，放一整面磨平的
export function createCrags(quality, wide = false, flatFace = null) {
  const phone = quality.name === 'phone',
    fine = quality.name === 'desktop';
  const positions = [],
    colors = [],
    uvs = [],
    indices = [];
  // 谷內與鎮後不能用同一個包圍球：從鎮裡看山時，不送出身後整條谷道。
  const chunks = [];
  function flush() {
    if (!indices.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices.slice());
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    chunks.push(geometry);
    positions.length = colors.length = uvs.length = indices.length = 0;
  }
  const vertex = (p, color, u, v) => {
    positions.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
    uvs.push(u, v);
  };
  const quad = (a, b, c, d) => indices.push(a, b, d, b, c, d);
  function tuft(p, axis, size) {
    const k = positions.length / 3;
    for (const up of [-1, 1])
      for (const side of [-1, 1]) {
        const q = p.clone().addScaledVector(axis, side * size);
        q.y += up * size;
        vertex(q, new THREE.Color().setScalar(up > 0 ? 0.94 : 0.62), side > 0 ? 1 : 0, up > 0 ? 0.499 : 0);
      }
    quad(k, k + 1, k + 3, k + 2);
  }

  function ledge(spot, side, d, width, height, depth, seed, small, foliage = 1) {
    const centre = offsetFrom(spot, side * d, 0);
    if (nearestOnRoad(centre.x, centre.y).distance < depth + 9) return;
    if (flatFace && Math.hypot(centre.x - flatFace.x, centre.y - flatFace.y) < 17 + width) return;
    const rand = k => hash(seed, k, 817);
    const base = groundHeight(centre.x, centre.y);
    const origin = new THREE.Vector3(centre.x, base, -centre.y);
    const axis = new THREE.Vector3(spot.tx, 0, -spot.ty).multiplyScalar(side);
    const front = new THREE.Vector3(axis.z, 0, -axis.x);
    const n = phone ? (small ? 4 : 5) : small ? (fine ? 7 : 5) : fine ? 12 : 7;
    const rings =
      phone || (small && !fine)
        ? [
            [-0.83, 0.83],
            [0.42, 1],
            [0.62, 0.69],
          ]
        : [
            [-0.78, 0.75],
            [-0.23, 1],
            [0.36, 0.97],
            [0.52, 0.88],
            [0.59, 0.68],
          ];
    const tilt = (rand(16) - 0.5) * 0.38;
    const stone = new THREE.Color('#85817a').lerp(new THREE.Color('#c9b896'), rand(17));
    if (!fine && foliage < 1) stone.lerp(new THREE.Color('#97a386'), 0.38); // 遠處的岩塊沒有細節，顏色跟山坡近一點
    const moss = new THREE.Color('#79833e');
    const start = positions.length / 3;
    const curve = x => Math.sign(x) * Math.abs(x) ** 0.63;
    for (let j = 0; j < rings.length; j++) {
      const [y, scale] = rings[j];
      for (let i = 0; i < n; i++) {
        const a = (TAU * (i + rand(18))) / n;
        const r = scale * (0.86 + rand(i) * 0.26);
        const x = curve(Math.cos(a)) * r,
          z = curve(Math.sin(a)) * r;
        const p = origin
          .clone()
          .addScaledVector(axis, width * (x + tilt * y))
          .addScaledVector(front, depth * (z - y * 0.35));
        p.y += height * (y + x * tilt + (rand(32 + i) - 0.5) * 0.1);
        if (!j) p.y = Math.min(p.y, groundHeight(p.x, -p.z) - 1.5);
        const green = j === rings.length - 1 ? 0.94 : (1 - rand(i)) ** 2 * 0.83;
        const color = stone
          .clone()
          .lerp(moss, green)
          .multiplyScalar((0.68 + 0.72 * (y + 0.35)) * (0.75 + rand(i + 60) * 0.35));
        vertex(p, color, 0.32 + rand(41) * 0.36 + x * (rand(42) > 0.5 ? 0.26 : -0.26), 0.73 + rand(43) * 0.12 + 0.25 * y);
        if (j) {
          const k = start + j * n + i,
            next = start + j * n + ((i + 1) % n);
          quad(k - n, next - n, next, k);
        }
      }
    }
    const cap = positions.length / 3 - n;
    for (let i = 1; i < n - 1; i++) indices.push(cap, cap + i, cap + i + 1);
    if (small && width < 2) return;
    // 找朝路的岩緣，在兩頂點間取根，讓藤稍微往外垂。
    const edge = cap - n;
    const read = i => new THREE.Vector3().fromArray(positions, (edge + ((i + n) % n)) * 3);
    const middle = Math.round(n / 4 - rand(18));
    for (let i = 0; i < (phone ? (small ? (width > 12 ? 2 : 0) : 2) : small ? (fine ? 3 : width > 12 ? 3 : 1) : fine ? 8 : 4); i++) {
      const k = middle + Math.floor((rand(i + 84) - 0.5) * n * 0.29);
      const a = read(k),
        b = read(k + 1);
      const along = a.clone().sub(b).normalize();
      const root = a.lerp(b, rand(i + 100)).addScaledVector(front, 0.14);
      tuft(
        root,
        along.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.68 * (rand(i + 120) - 0.5)),
        (0.26 + 0.28 * rand(i + 94)) * width * foliage,
      );
    }
  }

  for (const side of wide ? [-1] : [-1, 1]) {
    const step = wide ? 26 : phone ? 14 : 12;
    for (let at = wide ? 70 : 180; at < (wide ? 335 : 560); at += step) {
      if (!wide && !phone && (at === 180 || at === 372)) flush();
      const spot = pointOnRoad(at);
      const ground = groundHeight(spot.x, spot.y);
      const rand = k => hash(at, k, side + 619);
      const slope = [];
      let top = 0;
      for (let d = 13; d < (wide ? 165 : 90); d += 2) {
        const p = offsetFrom(spot, side * d, 0);
        if (nearestOnRoad(p.x, p.y).distance < d * 0.75) break;
        const rise = groundHeight(p.x, p.y) - ground;
        if (rise < top - 2) break;
        slope.push({ d, rise });
        top = Math.max(top, rise);
      }
      if (top < 12 || (wide && at % 4 === 0)) continue;
      if (!wide) {
        const foot = slope.find(s => s.rise >= 2).d;
        for (let k = 0; k < (fine ? 6 : 1); k++) {
          const s = pointOnRoad(at + 11 * rand(k + 60));
          const size = 0.28 + rand(k + 80) ** 2 * 2.2;
          const dist = Math.max(11, foot - 5 * rand(k + 90));
          if (side > 0 && Math.abs(at - 284) < 12) continue;
          if (!phone) ledge(s, side, dist, size, size * 0.86, size * 0.73, at * side + k, true);
          const p = offsetFrom(s, side * dist, 0);
          tuft(new THREE.Vector3(p.x, groundHeight(p.x, p.y), -p.y), new THREE.Vector3(s.tx, 0, -s.ty), phone ? 2.6 : size * 0.85);
        }
      }
      const count = wide || phone ? 1 : 3;
      for (let j = 0; j < count; j++) {
        const level = wide ? 0.18 + 0.4 * rand(j) : phone ? 0.12 + 0.36 * rand(j) : (j + 0.24 + 0.5 * rand(j)) / count;
        const { d } = slope.find(s => s.rise >= top * level);
        const width = (wide ? 9 : phone ? 16 : 9) * (0.72 + 0.65 * rand(j + 3));
        const height = (wide ? 4 : phone ? 26 : 14) * (0.72 + 0.6 * rand(j + 6));
        const depth = Math.min(d - 10, 3 + 4 * rand(j + 9));
        const seed = at * side * 100 + j;
        ledge(spot, side, d, width, height, depth, seed, false);
        if (phone) {
          if (!wide && at % 84 === 12) ledge(spot, side, d - 3, width * 0.45, height * 0.36, depth * 0.62, seed + 10, true);
          continue;
        }
        for (let k = 1; k <= (fine ? 3 : 1); k++) {
          const scale = 0.79 / k;
          const s = pointOnRoad(at + (rand(j * 4 + k + 20) - 0.5) * width * 2);
          ledge(s, side, d - depth * 0.6, width * scale, height * scale, depth * scale, seed + 10 * k, true);
        }
      }
    }
  }
  flush();
  const inGorge = wide ? 0 : chunks.length;
  // 托爾巴納盆地北、東、西三面：順著原坡向埋住背面，鎮口和田地留空。
  if (!wide) {
    // 輕的兩檔塊數接近桌機，每塊簡單一點：塊數少、每塊放大的話，看起來像貼在山上的盤子
    const count = phone ? 46 : fine ? 84 : 72;
    for (let i = 0; i < count; i++) {
      const a = -0.55 + (4.2 * (i + hash(i, 318) * 0.55)) / count;
      const band = 38 + 46 * hash(i, 316);
      let x, y, top;
      for (let span = 1.04; span < 2.2; span += 0.025) {
        x = 640 + 262 * span * Math.cos(a);
        y = 3022 + 186 * span * Math.sin(a);
        top = groundHeight(x, y);
        if (top >= band) break;
      }
      if (top < 36 || nearestOnRoad(x, y).distance < 72) continue;
      const angle = Math.atan2(groundHeight(x, y + 3) - groundHeight(x, y - 3), groundHeight(x + 3, y) - groundHeight(x - 3, y));
      const spot = { x, y, tx: -Math.sin(angle), ty: Math.cos(angle) };
      const width = (phone ? 25 : 22) * (0.8 + 0.57 * hash(i, 328));
      const height = 13 + 19 * hash(i, 326);
      ledge(spot, 1, 0, width, height, 7 + 4 * hash(i, 325), 4400 + i, !fine, fine ? 0.58 : 0.42);
      if (fine) ledge(spot, 1, -9, width * 0.64, height * 0.53, 5, 4700 + i, true, 0.63);
    }
  }
  flush();
  // 一整面平的岩壁：微微凹進去，聲音才回得來。兩頭和頂上慢慢彎進山裡，看不到切口
  function face(spot) {
    const half = 18;
    const columns = phone ? 12 : fine ? 44 : 24;
    const rows = phone ? 6 : fine ? 22 : 13;
    const start = positions.length / 3;
    const [warm, cool, moss] = ['#c0b196', '#8d877d', '#79833e'].map(color => new THREE.Color(color));
    const high = along => 11.5 + 1.6 * Math.sin(along * 0.23 + 1) + 0.8 * Math.sin(along * 0.71);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const along = lerp(-half, half, i / columns);
        const v = j / rows;
        const atEnd = Math.max(0, (Math.abs(along) - 13) / 5);
        const over = Math.max(0, (v - 0.72) / 0.28); // 頂上這一截往後彎，最後落進山裡
        const top = high(along) * (1 - 0.72 * atEnd ** 2.2);
        const up = over ? top * (1 + 0.05 * Math.sin(over * Math.PI) - 0.75 * Math.max(0, over - 0.6) ** 1.2) : top * (v / 0.72);
        const layer = up / 1.7 + 0.35 * Math.sin(along * 0.19); // 岩層：每層的上緣縮進去一點
        const groove = 0.34 * (layer % 1) ** 3 + 0.16 * (hash(Math.floor(layer), 7, 903) - 0.5);
        const rough = 0.22 * (hash(i, j, 904) - 0.5) * (0.4 + atEnd + over);
        const right = 5.4 + 0.0045 * along * along + 0.08 * up + groove + rough + 5.5 * atEnd ** 2 + 9 * over ** 1.7;
        const p = offsetFrom(spot, right, along);
        const color = cool.clone().lerp(warm, 0.35 + 0.55 * hash(Math.floor(layer), 3, 905));
        color.lerp(moss, Math.min(0.9, over * 1.1 + Math.max(0, 0.5 - up) * 0.8)).multiplyScalar(0.84 + 0.2 * hash(i, j, 906));
        const across = Math.abs(((((along / 15) % 2) + 2) % 2) - 1); // 鏡像重複，接得起來
        const rise = Math.abs(((((up / 11) % 2) + 2) % 2) - 1);
        vertex(new THREE.Vector3(p.x, groundHeight(spot.x, spot.y) - 1.4 + up, -p.y), color, 0.04 + 0.92 * across, 0.53 + 0.44 * rise);
      }
    }
    const wide_ = columns + 1;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const k = start + j * wide_ + i;
        quad(k + 1, k, k + wide_, k + wide_ + 1);
      }
    const axis = new THREE.Vector3(spot.tx, 0, -spot.ty);
    for (let i = 0; i < (phone ? 4 : 13); i++) {
      const along = -14 + (28 * (i + hash(i, 1, 907))) / (phone ? 4 : 13);
      const p = offsetFrom(spot, 6.1 + 0.0045 * along * along + 0.08 * high(along), along);
      tuft(new THREE.Vector3(p.x, groundHeight(spot.x, spot.y) - 1.7 + high(along), -p.y), axis, 0.9 + 1.1 * hash(i, 2, 907));
    }
  }
  if (flatFace) face(flatFace);
  flush();
  const material = new THREE.MeshStandardMaterial({
    map: cragPaint(),
    vertexColors: true,
    roughness: 0.94,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });
  if (!phone) {
    material.bumpMap = material.map;
    material.bumpScale = 0.085;
  }
  // 近看再取一次細砂。鏡像重複以免石紋跨到下半張的植物。
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        if (vMapUv.y > 0.5 && vViewPosition.z < 25.) {
          vec2 uv = abs(fract(vMapUv * vec2(5.,10.)) * 2. - 1.);
          vec3 grain = texture2D(map, vec2(uv.x, 0.52 + 0.46 * uv.y)).rgb;
          diffuseColor.rgb *= mix(clamp(0.42 + grain * 0.87,0.62,1.21), vec3(1.), smoothstep(3.,25.,vViewPosition.z));
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 plain = normal;
        #include <normal_fragment_maps>
        if (vMapUv.y < 0.5 || any(isnan(normal))) normal = plain; // 草葉的邊緣算不出凹凸，會變成黑點`,
      );
  };
  const meshes = chunks.map((geometry, index) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = index ? 'crags-' + index : 'crags';
    // 筆電：鎮上看不到谷道深處，走近了才畫
    return quality.name === 'laptop' && index < inGorge ? { mesh, within: 300 } : { mesh, tall: 95 };
  });
  return { solids: [], meshes };
}
