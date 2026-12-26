// 第 028 層「狼之原」機制原型：景觀層（黑岩崖壁、玄武岩柱、針葉林、溪中石與白沫、暴風雲幕、雨幕）。
// AI-assisted（Claude），human_curator: @clktease。
// 全部程序生成（ShaderMaterial／InstancedMesh），手法參考 docs/demos/floor-041。
// 北側崖壁第十七版起改用離線烘焙的 models/north-cliff.glb（tools/bake-cliff.mjs：山脊、排水溝、崩積錐、玄武岩柱），
// 載入前與載入失敗時仍顯示下面程序生成的舊崖壁。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { paintRock, weatherStone, needleTexture, barkTexture, noiseTexture } from './paint.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { Q } from './quality.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { heightAt, waterLevelAt, distToPolyline, noise2, MAP_HALF, ROAD, STREAM, GOAL, CAMP, OUTCROPS, MARKERS, WATER_HALF_W, TOWN, nearShrine, FOREST, forestClear, POIS, onBridge, bridges } from './world.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 折線取樣：每 step 公尺一點，附切線與法線。 */
function samplePolyline(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < n; j++) out.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
  }
  out.push(pts[pts.length - 1]);
  return out.map(([x, z], i) => {
    const [px, pz] = out[Math.max(0, i - 1)], [qx, qz] = out[Math.min(out.length - 1, i + 1)];
    const tx = qx - px, tz = qz - pz, tl = Math.hypot(tx, tz) || 1;
    return { x, z, tx: tx / tl, tz: tz / tl, nx: -tz / tl, nz: tx / tl };
  });
}

export function buildScenery(scene, { colliders = [] } = {}) {
  const rand = mulberry(28041);
  const shared = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 1) }, uGust: { value: 0.3 } };
  const updaters = [];

  // ================= 黑岩崖壁（北側＝黑岩山道方向、西北與東北山脊） =================
  // 崖面：三平面投影的柱狀節理岩紋＋頂面與突出處的苔蘚（paint.js），平滑著色
  // 再疊一層世界座標風化：冷暖岩色交錯、鐵鏽色垂直流痕、頂面日曬褪色（崖面高低差大，不做返潮）
  const basalt = weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, metalness: 0.04 }), { scale: 0.07, moss: 1, mossFrom: 0.3, mossColor: 0x56692c, wet: 0.35 }),
    { base: -1e3, streak: 1.5, stain: 0x7a4f30, bleach: 0.6 });
  const cliffLines = [
    // 法線朝向草原內側；外側會往外傾、加頂面，鳥瞰時看起來是一整塊岩山
    [[-150, -20], [-132, -52], [-126, -84], [-110, -110], [-72, -128], [-34, -134], [-14, -130]],
    [[10, -132], [42, -138], [78, -132], [108, -116], [128, -92], [150, -70]]
  ];
  // 玄武岩：藍灰底、層理帶一點赭黃（參考第 41 層冷暖交錯的岩色）；崖腳頂點色預先壓暗（烘焙的環境遮蔽）
  const oldCliff = [];
  const cDark = new THREE.Color(0x353a44), cMid = new THREE.Color(0x5f6570), cWet = new THREE.Color(0x48525f), cMoss = new THREE.Color(0x4a5a2c), cOchre = new THREE.Color(0x7d6c52);
  for (const line of cliffLines) {
    const S = samplePolyline(line, 2.2);
    const ROWS = 12;
    const pos = [], colr = [], idx = [];
    // 法線方向：指向地圖中心那一側
    const inward = (p) => { const s = Math.sign(p.nx * -p.x + p.nz * -p.z) || 1; return [p.nx * s, p.nz * s]; };
    S.forEach((p, i) => {
      const [ix, iz] = inward(p);
      const base = heightAt(p.x, p.z) - 3;
      const H = 16 + 12 * noise2(p.x * 0.03 + 7, p.z * 0.03) + 6 * noise2(p.x * 0.11, p.z * 0.11);
      for (let r = 0; r <= ROWS + 2; r++) {
        let x, y, z;
        if (r <= ROWS) {
          const v = r / ROWS;
          // 立面：底部往內鼓、上半部後傾，表面用雜訊做出縱向稜線（玄武岩柱狀節理）
          const flute = Math.sin(i * 1.9 + noise2(p.x * 0.2, v * 3) * 4) * 0.6;
          const bulge = 1.6 * Math.sin(v * Math.PI) * noise2(p.x * 0.07 + v * 2, p.z * 0.07) - v * v * 5.5 + flute;
          x = p.x + ix * bulge; z = p.z + iz * bulge; y = base + v * H;
        } else {
          // 頂面往外延伸，蓋住背面
          const k = r - ROWS;
          x = p.x - ix * (k * 14 + 5.5); z = p.z - iz * (k * 14 + 5.5); y = base + H + k * 4 + noise2(p.x * 0.05, k) * 4;
        }
        pos.push(x, y, z);
        const v = Math.min(1, r / ROWS);
        const strata = noise2(p.x * 0.4 + y * 0.9, p.z * 0.4) ;
        const c = cDark.clone().lerp(cMid, strata * 0.85).lerp(cWet, Math.max(0, Math.sin(i * 0.7 + y * 0.15)) * 0.25 * (1 - v));
        c.lerp(cOchre, Math.max(0, noise2(p.x * 0.05 + 30, y * 0.22) - 0.55) * 1.6);          // 赭黃層理帶
        c.multiplyScalar(0.62 + 0.38 * Math.min(1, v * 4));                                        // 崖腳壓暗
        if (r > ROWS || v > 0.92) c.lerp(cMoss, 0.45);
        colr.push(c.r, c.g, c.b);
      }
      if (i > 0) {
        const W = ROWS + 3;
        for (let r = 0; r < ROWS + 2; r++) {
          const a = (i - 1) * W + r, b = i * W + r;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, basalt);
    m.material.side = THREE.DoubleSide;
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m); oldCliff.push(m);
  }
  // 烘焙崖壁：位置 int16（節點縮放還原）、法線 int8、顏色存 sRGB 的 uint8 → 這裡轉回線性浮點；材質沿用上面的玄武岩（即時打光）
  const cliff = { ready: false, foot: [], blocks: () => false };
  getSmartGltfLoader().loadAsync(new URL('./models/north-cliff.glb', import.meta.url).href).then((gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const c = o.geometry.attributes.color;
      if (c) {
        const f = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { f[i * 3] = Math.pow(c.getX(i), 2.2); f[i * 3 + 1] = Math.pow(c.getY(i), 2.2); f[i * 3 + 2] = Math.pow(c.getZ(i), 2.2); }
        o.geometry.setAttribute('color', new THREE.BufferAttribute(f, 3));
      }
      o.material = basalt; o.castShadow = true; o.receiveShadow = true;
    });
    scene.add(root);
    for (const m of oldCliff) { scene.remove(m); m.geometry.dispose(); }
    // 碰撞：崖腳取樣 [x, z, 往草原的法線 x, z, 崩積錐寬]；站上崩積錐一半以上或穿進崖壁就擋住
    const foot = (gltf.scenes?.[0] || root).userData?.foot || root.userData?.foot || [];
    cliff.foot = foot; cliff.ready = true;
    cliff.blocks = (x, z) => {
      if (z > -95 && Math.abs(x) < 100) return false;
      let best = 400, b = null;
      for (const f of foot) { const d = (x - f[0]) ** 2 + (z - f[1]) ** 2; if (d < best) { best = d; b = f; } }
      if (!b) return false;
      return (x - b[0]) * b[2] + (z - b[1]) * b[3] < b[4] * 0.55;
    };
  }).catch((e) => console.warn('[f028] 北側崖壁模型載入失敗，沿用程序生成的崖壁', e));

  // ================= 玄武岩柱群（六角柱 InstancedMesh：崖腳、黑岩高點周圍） =================
  {
    // 三種斷面：斜斷、階狀、碎頂；側面略收、稜角倒角
    const hexes = [0, 1, 2].map((kind) => {
      const g = new THREE.CylinderGeometry(0.93, 1, 1, 6, 5); g.translate(0, 0.5, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const bulge = 1 + 0.03 * Math.sin(y * 9 + kind * 2);
        let ny = y;
        if (y > 0.99) {
          // 實例會沿 y 放大數倍，頂面起伏要很小，且中心不得高於邊緣（否則像屋頂）
          const rr = Math.hypot(x, z);
          if (kind === 0) ny = y - 0.06 * (x * 0.8 + z * 0.6) - 0.06;
          else if (kind === 1) ny = y - (x > 0.05 ? 0.045 : 0);
          else ny = y - 0.025 * Math.abs(Math.sin(Math.atan2(z, x) * 3)) * rr - 0.02 * (1 - rr);
        }
        p.setXYZ(i, x * bulge, ny, z * bulge);
      }
      g.computeVertexNormals();
      return g;
    });
    const cols = [];
    const cluster = (cx, cz, n, rMax, hMin, hMax) => {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rMax;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (distToPolyline(x, z, ROAD).d < 3.5 || distToPolyline(x, z, STREAM).d < 5) continue;
        if (Math.hypot(x - GOAL[0], z - GOAL[1]) < 9) continue;
        const h = (hMin + (hMax - hMin) * rand()) * (1 - d / rMax * 0.6);
        cols.push([x, z, 0.55 + rand() * 0.35, h, rand() * 0.5]);
      }
    };
    // 崖腳
    for (const line of cliffLines) samplePolyline(line, 9).forEach((p) => cluster(p.x, p.z, 7, 5, 1.5, 7));
    // 黑岩高點（落雷點）旁邊
    OUTCROPS.forEach((o) => cluster(o.pos[0], o.pos[1], 34, 6.5, 1.2, 5.5));
    const hexMat = weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.06, flatShading: true }), { scale: 0.3, moss: 0.95, mossFrom: 0.45 }), { base: -1e3, stain: 0x7a4f30, bleach: 0.6 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    hexes.forEach((hex, kind) => {
      const mine = cols.filter((_, i) => i % 3 === kind);
      const im = new THREE.InstancedMesh(hex, hexMat, mine.length);
      mine.forEach(([x, z, r, h, tilt], i) => {
        q.setFromEuler(e.set((rand() - 0.5) * 0.12, rand() * 1.05, (rand() - 0.5) * 0.12));
        m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.4, z), q, new THREE.Vector3(r, h + 0.4, r));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, c.setHSL(0.62, 0.06, 0.2 + rand() * 0.1 + tilt * 0.05, THREE.SRGBColorSpace));
      });
      im.castShadow = true; im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ================= 針葉林（InstancedMesh；樹冠隨風搖） =================
  {
    // 樹冠：7 層下垂的枝層，每層是一圈放射狀針葉貼圖（paint.js，外緣透明成鋸齒），層層往上縮小
    const tiers = [];
    const TIERS = 7;
    for (let k = 0; k < TIERS; k++) {
      const R = 2.35 * Math.pow(1 - k / (TIERS + 0.6), 0.85), y0 = 1.7 + k * 1.02, hgt = 1.45 - k * 0.06, SEG = 18;
      const pos = [], uv = [], shade = [], idx = [];
      pos.push(0, y0 + hgt, 0); uv.push(0.5, 0.5); shade.push(0.25 + k / TIERS * 0.5);
      for (const [rr, yy, sh] of [[0.5, y0 + hgt * 0.42, 0.55], [1, y0 - 0.32, 1]]) {
        for (let j = 0; j < SEG; j++) {
          const a2 = (j / SEG) * Math.PI * 2 + k * 0.7, jag = 1 + 0.08 * Math.sin(j * 5.3 + k);
          const x = Math.cos(a2) * R * rr * jag, z = Math.sin(a2) * R * rr * jag;
          pos.push(x, yy - (rr === 1 ? 0.12 * Math.sin(j * 2.1 + k) : 0), z);
          uv.push(0.5 + Math.cos(a2 - k * 0.7) * rr * 0.5, 0.5 + Math.sin(a2 - k * 0.7) * rr * 0.5);
          shade.push(sh * (0.55 + 0.45 * k / TIERS) + (rr === 1 ? 0.15 : 0));
        }
      }
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG;
        idx.push(0, 1 + j1, 1 + j);
        idx.push(1 + j, 1 + j1, 1 + SEG + j, 1 + j1, 1 + SEG + j1, 1 + SEG + j);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
      g.setIndex(idx);
      tiers.push(g.toNonIndexed());
    }
    const crownGeo = mergeGeometries(tiers);
    crownGeo.computeVertexNormals();
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.32, 4.2, 7); trunkGeo.translate(0, 2.1, 0);
    { const uv = trunkGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2.5); }

    const spots = [];
    const behindCliff = (x, z) => cliffLines.some((line) => {
      const { d, i, t } = distToPolyline(x, z, line);
      if (d > 34) return false;
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      return d < 12 || Math.hypot(x, z) > Math.hypot(px, pz);   // 崖腳 12 m 內（崩積錐上不種樹）、或在崖後
    });
    const tryAdd = (x, z, s) => {
      if (behindCliff(x, z)) return;
      if (Math.abs(x) < TOWN.x1 + 6 && z > 110 && z < TOWN.z1 + 6) return;   // 主城與城門前緩坡
      if (Math.hypot(x - GOAL[0], z - GOAL[1]) < 16 || Math.hypot(x - CAMP[0], z - CAMP[1]) < 18 || nearShrine(x, z, 9)) return;
      if (distToPolyline(x, z, ROAD).d < 5 || distToPolyline(x, z, STREAM).d < 6.5) return;
      if (MARKERS.some((m) => Math.hypot(x - m.pos[0], z - m.pos[1]) < 10)) return;
      if (Object.values(POIS).some((m) => Math.hypot(x - m.pos[0], z - m.pos[1]) < m.r + 3)) return;   // 草原地標（第六階段）
      if (OUTCROPS.some((o) => Math.hypot(x - o.pos[0], z - o.pos[1]) < o.r * 0.7)) return;
      if (x > FOREST.x0 - 14 && !forestClear(x, z, 1.6 + s)) return;   // 林間空地、水潭、小徑、炭窯、洞口前留空
      if (x > FOREST.x0 - 14 && spots.some((q) => Math.abs(q[0] - x) < 3.1 && Math.abs(q[1] - z) < 3.1)) return;   // 林內樹幹不疊在一起
      spots.push([x, z, s]);
      if (x > FOREST.x0 - 6 && Math.abs(z) < FOREST.z1 + 8) colliders.push({ x, z, r: 0.28 * s + 0.22 });   // 林內的樹幹擋人
    };
    // 東側人狼森林（第四階段延伸到 x 236）：林緣較疏，往裡越密；雜訊決定一片片的密林與稀處，再往東是丘陵上的樹
    for (let i = 0; i < 900; i++) { const x = 100 + Math.pow(rand(), 0.7) * 20, z = (rand() * 2 - 1) * 150; tryAdd(x, z, 0.85 + rand() * 0.9); }
    for (let i = 0; i < 2700; i++) {   // 林內疏一些（原 4200）：留出小木屋、動物活動的空間
      const x = FOREST.x0 - 2 + rand() * (FOREST.x1 + 40 - FOREST.x0), z = (rand() * 2 - 1) * (FOREST.z1 + 30);
      const dens = 0.35 + 0.65 * Math.min(1, (x - FOREST.x0) / 30) * (0.45 + 0.75 * noise2(x * 0.025 + 5, z * 0.025 - 9));
      if (rand() > dens) continue;
      tryAdd(x, z, 0.9 + rand() * 1.0 + Math.min(0.4, (x - FOREST.x0) / 200));
    }
    // 北側山腳與西側（疏）
    for (let i = 0; i < 260; i++) { tryAdd((rand() * 2 - 1) * 140, -112 - rand() * 18, 0.7 + rand() * 0.7); }
    for (let i = 0; i < 260; i++) { tryAdd(-110 - rand() * 40, (rand() * 2 - 1) * 140, 0.75 + rand() * 0.8); }
    // 南側
    for (let i = 0; i < 160; i++) { tryAdd((rand() * 2 - 1) * 140, 116 + rand() * 30, 0.7 + rand() * 0.8); }
    // 主城兩側與背後的山坡
    for (let i = 0; i < 320; i++) { const sx = rand() < 0.5 ? -1 : 1; tryAdd(sx * (TOWN.x1 + 9 + rand() * 60), 128 + rand() * 115, 0.8 + rand() * 0.8); }
    for (let i = 0; i < 160; i++) { tryAdd((rand() * 2 - 1) * (TOWN.x1 + 10), TOWN.z1 + 9 + rand() * 40, 0.85 + rand() * 0.8); }
    // 草原中的幾片小樹叢
    [[48, 64, 7], [-70, 20, 8], [70, -40, 6], [-40, -96, 6], [-88, 92, 7]].forEach(([cx, cz, n]) => {
      for (let i = 0; i < n; i++) tryAdd(cx + (rand() - 0.5) * 16, cz + (rand() - 0.5) * 16, 0.6 + rand() * 0.6);
    });

    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: needleTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9 });
    crownMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared);
      sh.fragmentShader = 'varying float vShade;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.62 + 0.75 * vShade;');
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;\nuniform float uGust;\nattribute float aShade;\nvarying float vShade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = aShade;')
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            vec3 root = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            mvPosition = instanceMatrix * mvPosition;
            float hh = max(0.0, mvPosition.y - root.y) / 9.0;
            float ph = uTime * 1.3 + root.x * 0.07 + root.z * 0.05;
            float sway = (0.35 + 0.65 * sin(ph) * 0.5 + 0.5 * sin(ph * 2.3)) * uGust;
            mvPosition.xz += uWind * sway * hh * hh * 0.9;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
    };
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0x9a8070, roughness: 1 });
    // 依 40 m 分區各建一組 InstancedMesh，讓視錐與陰影相機能按區剔除
    const cells = new Map();
    spots.forEach((sp) => { const key = Math.floor((sp[0] + 200) / 40) * 100 + Math.floor((sp[1] + 200) / 40); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(sp); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const list of cells.values()) {
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, list.length);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
      list.forEach(([x, z, s], i) => {
        q.setFromEuler(e.set((rand() - 0.5) * 0.06, rand() * 6.28, (rand() - 0.5) * 0.06));
        m4.compose(v.set(x, heightAt(x, z) - 0.15, z), q, sc.set(s, s * (0.85 + rand() * 0.5) * (x > FOREST.x0 - 4 ? 1.45 : 1), s));   // 林內的雲杉更高、枝下更空（相機與人走得過）
        crowns.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4);
        crowns.setColorAt(i, c.setHSL(0.27 + rand() * 0.1, 0.3 + rand() * 0.2, 0.62 + rand() * 0.18, THREE.SRGBColorSpace));
      });
      [crowns, trunks].forEach((im) => { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); });
    }
  }

  // ================= 溪中石與白沫 =================
  {
    const S = samplePolyline(STREAM, 7);
    const rocks = [];
    S.forEach((p, i) => {
      if (Math.abs(p.x) > MAP_HALF + 6) return;
      if (onBridge(p.x, p.z, 3)) return;                  // 橋下與兩側留空
      const n = rand() < 0.55 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const off = (rand() * 2 - 1) * (WATER_HALF_W - 0.6);
        rocks.push([p.x + p.nx * off, p.z + p.nz * off, 0.35 + rand() * 0.55, p.tx, p.tz]);
      }
    });
    const rg = new THREE.DodecahedronGeometry(1, 0); rg.scale(1.3, 0.55, 1);
    const rIm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: 0x34363a, roughness: 0.55, metalness: 0.05, flatShading: true }), rocks.length);
    // 白沫：每顆石頭下游一片 ShaderMaterial 水花（沿流向拉長、往下游流動）
    const foamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uStorm: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.11;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uStorm;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float body = smoothstep(1.0, 0.25, length(p * vec2(1.0, 0.55)));
          float streak = 0.5 + 0.5 * sin(p.x * 13.0 + sin(p.y * 4.0 + vSeed) * 2.0);
          float flow = 0.5 + 0.5 * sin(p.y * 9.0 - uTime * 6.0 + vSeed * 3.0);
          float a = body * (0.25 + 0.55 * streak * flow) * (0.55 + 0.45 * uStorm);
          gl_FragColor = vec4(vec3(0.9, 0.95, 0.97), a * 0.75);
        }`,
      transparent: true, depthWrite: false
    });
    const fg = new THREE.PlaneGeometry(1, 1); fg.rotateX(-Math.PI / 2);
    const fIm = new THREE.InstancedMesh(fg, foamMat, rocks.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    rocks.forEach(([x, z, s, tx, tz], i) => {
      const wl = waterLevelAt(x, z);
      q.setFromEuler(e.set(rand() * 0.3, rand() * 6.28, rand() * 0.3));
      m4.compose(v.set(x, wl - s * 0.15, z), q, sc.set(s, s, s));
      rIm.setMatrixAt(i, m4);
      const yaw = Math.atan2(tx, tz);
      q.setFromEuler(e.set(0, yaw, 0));
      m4.compose(v.set(x + tx * s * 1.4, wl + 0.03, z + tz * s * 1.4), q, sc.set(s * 1.8, 1, s * 4.2));
      fIm.setMatrixAt(i, m4);
    });
    rIm.castShadow = true; rIm.receiveShadow = true;
    fIm.renderOrder = 2;
    scene.add(rIm, fIm);
    updaters.push((ctx) => { foamMat.uniforms.uStorm.value = ctx.stormAmt; });
  }

  // ================= 暴風雲幕（天空罩，雨前逐漸壓下） =================
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(640, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uWind: shared.uWind, uCover: { value: 0 }, uFlash: { value: 0 } },
      vertexShader: `
        varying vec3 vDir;
        uniform float uCover;
        void main() {
          if (uCover <= .01) { gl_Position = vec4(2.,2.,2.,1.); return; }
          vDir = normalize(position);
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec2 uWind;
        uniform float uCover;
        uniform float uFlash;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float s = 0.0, a = 0.5;
          s += a * vnoise(p); p *= 2.03; a *= 0.5;
          s += a * vnoise(p); p *= 2.01; a *= 0.5;
          s += a * vnoise(p); p *= 2.02; a *= 0.5;
          s += a * vnoise(p);
          return s;
        }
        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.02);
          vec2 uv = d.xz / (up + 0.18) * 1.6 - uWind * uTime * 0.035;
          float n = fbm(uv);
          float n2 = fbm(uv * 2.7 + 13.0);
          // cover advances from the upwind side
          float front = dot(normalize(d.xz + 1e-4), -uWind) * 0.5 + 0.5;
          float cover = clamp(uCover * 1.6 - (1.0 - front) * (1.0 - uCover) * 1.2, 0.0, 1.0);
          float dens = smoothstep(0.35 - cover * 0.45, 0.75, n + cover * 0.4);
          vec3 dark = vec3(0.12, 0.135, 0.15);
          vec3 lit = vec3(0.38, 0.40, 0.43);
          vec3 col = mix(lit, dark, smoothstep(0.3, 0.9, n2 * 0.6 + dens * 0.6));
          col += vec3(0.75, 0.8, 0.95) * uFlash * (0.4 + 0.6 * n2);
          float horizon = smoothstep(0.0, 0.18, d.y);
          float a = dens * cover * mix(0.85, 1.0, horizon);
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false
    })
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  scene.add(dome);

  function update(t, ctx) {
    shared.uTime.value = t;
    shared.uWind.value.set(-ctx.windFrom[0], -ctx.windFrom[1]);   // 下風方向
    shared.uGust.value = (0.2 + ctx.windSpeed / 14 * 0.45) * (1 + ctx.stormAmt * 1.2);
    updaters.forEach((fn) => fn(ctx));
    // 雲幕：預警期間逐步壓下，暴風雨中全罩
    const cover = Math.max(ctx.stormAmt, ctx.build * 0.75);
    dome.material.uniforms.uCover.value = cover;
    dome.material.uniforms.uFlash.value = ctx.flash;
    dome.position.set(ctx.camPos.x, 0, ctx.camPos.z);
  }

  return { update, cliff };
}

// 屋頂和水面共用俯視投影，按實際三角形取樣，保留斜屋瓦、帳篷和潭岸的形狀。
function projectRain(scene, select, width, height, x0, z0, sx, sz, put) {
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  scene.traverse(m => {
    if (!select(m)) return;
    m.updateWorldMatrix(true, false);
    const { index, attributes: { position } } = m.geometry;
    for (let i = 0; i < (index || position).count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const p = vertices[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
        p.x = (p.x - x0) * sx; p.z = (p.z - z0) * sz;
      }
      const [a, b, c] = vertices;
      const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
      const det = bx * cz - bz * cx;
      if (Math.abs(det) < 1e-5) continue;
      const xmin = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), x1 = Math.min(width - 1, Math.max(a.x, b.x, c.x));
      const zmin = Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z))), z1 = Math.min(height - 1, Math.max(a.z, b.z, c.z));
      for (let z = zmin; z <= z1; z++) for (let x = xmin; x <= x1; x++) {
        const u = ((x - a.x) * cz - (z - a.z) * cx) / det;
        const v = (bx * (z - a.z) - bz * (x - a.x)) / det;
        if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue;
        const h = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        put(z * width + x, h);
      }
    }
  });
}

// 0 專指露天；1～255 以 1/7 m 存最高屋面（上限 30.43 m，含公會鐘樓）。
function rainCover(scene, size) {
  const data = new Uint8Array(size * size);
  const scale = size * 6 / 2048, origin = -96 + .5 / scale;
  projectRain(scene, m => m.material?.userData?.rainRoof, size, size, origin, origin, scale, scale, (j, h) => {
    data[j] = Math.max(data[j], 1, Math.min(255, Math.ceil((h + 6) * 7)));
  });
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  tex.needsUpdate = true;
  return tex;
}

const coverGLSL = `
  uniform sampler2D uRoof;
  float roofCode(vec2 p) {
    return texture(uRoof, (p+96.)*6./2048.).r;
  }
  float roofHeight(float code) { return code * (255./7.) - 6.; }`;

// 只在建場時產生窪地深度。沿路肩和廣場邊緣聚水，野外取地形局部低點。
// 用偏斜的橢圓緩坡，不讓石板顆粒切碎水線。範圍含整張地圖（精細每公尺五格，流暢減半）。
function rainBasins(ground, size) {
  const scale = size * 5 / 2048, data = new Uint8Array(size * size), rand = mulberry(2812);
  function basin(x, z, a, b, angle) {
    const c = Math.cos(angle), s = Math.sin(angle), skew = 1.4 * (rand() - .5);
    const cx = (x + 150) * scale - .5, cz = (z + 150) * scale - .5, r = Math.ceil(a * scale * 1.2);
    for (let j = Math.max(0, Math.ceil(cz-r)); j <= Math.min(size-1, cz+r); j++) {
      for (let i = Math.max(0, Math.ceil(cx-r)); i <= Math.min(size-1, cx+r); i++) {
        const u = ((i-cx)*c + (j-cz)*s) / (scale*a);
        const v = ((j-cz)*c - (i-cx)*s) / (scale*b) + skew*u*u;
        const k = j*size+i;
        data[k] = Math.max(data[k], 255 * (1 - u*u - v*v * (1 + .33 * Math.sin(5*u + angle))));
      }
    }
  }
  const [px, pz] = TOWN.plaza;
  for (let i = 0; i < 15; i++) {
    const t = (i + rand()*.5)*Math.PI*2/15, r = 10.4 + rand()*1.7;
    basin(px+r*Math.cos(t), pz+r*Math.sin(t), 1.2+rand(), .5+rand()*.6, t+Math.PI/2);
  }
  for (const [x,z,a,b,t] of [[-4,-3,1.8,.85,.2],[2.8,-2,1.5,.8,-.5],[6,4,2,.8,1],[-6,5,1.5,.7,-1],[3,8,1.6,.9,.3]]) {
    basin(px+x,pz+z,a,b,t);
  }
  for (const {x,z,nx,nz,tx,tz} of samplePolyline([[0,pz-14], ...ROAD], 4.5)) {
    const offset = (rand() < .5 ? -1 : 1) * (1.45 + rand()*.65);
    basin(x+nx*offset,z+nz*offset,1+rand(),.48+rand()*.45,Math.atan2(tz,tx));
  }
  const p = ground.attributes.position, stride = ground.parameters.widthSegments + 1;
  for (let i = stride; i < p.count-stride; i++) {
    const y = p.getY(i);
    if (i%stride && (i+1)%stride && y < p.getY(i-1) && y < p.getY(i+1) &&
        y < p.getY(i-stride) && y < p.getY(i+stride)) {
      basin(p.getX(i),p.getZ(i),1.3+rand(),.7+rand()*.6,rand()*Math.PI);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

// 直接用地面的標準材質，不另鋪透明平面。窪處接天光，乾燥時退回原材質。
function wetGround(mat, uniforms) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + ':rain';
  mat.onBeforeCompile = function(sh, renderer) {
    before.call(this, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vRainWorld;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvRainWorld = (modelMatrix * vec4(position,1.)).xyz;');
    sh.fragmentShader = coverGLSL + `
      varying vec3 vRainWorld;
      uniform float uWet, uRain, uClock, uDay;
      uniform sampler2D uDips, uBasins;
    ` + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float pool = 0., wet = 0., ring = 0.;
      vec2 pRain = vRainWorld.xz;
      float flatness = abs(normalize(cross(dFdx(vRainWorld),dFdy(vRainWorld))).y);
      if (uWet > .001 && roofCode(pRain) == 0.) {
        wet = uWet * (.72 + .28 * textureLod(uDips,pRain*.029,3.).b);
        float depth = textureLod(uBasins,(pRain+150.)*5./2048.,0.).r;
        pool = smoothstep(.02,.84,depth - (1.-uWet)) * smoothstep(.968,.998,flatness);
        diffuseColor.rgb *= 1. - .36*wet - .31*pool;
        roughnessFactor = mix(roughnessFactor, .53-.18*pool, wet);
        ${Q.rain > 2 ? `
        if (pool > .1 && uRain > .01) {
          vec2 cell = pRain * 1.7;
          vec3 seed = textureLod(uDips,(floor(cell)+.5)/256.,0.).rgb;
          float time = uClock * (1.3+seed.g) + seed.r * 13.;
          vec2 centre = .3+.4*fract(seed.gb*31.+floor(time)*vec2(.61,.37));
          float age = fract(time);
          float d = length(fract(cell)-centre);
          ring = (1.-smoothstep(.006,.035,abs(d-age*.3))) * (1.-age) * uRain * smoothstep(.1,.5,pool);
        }` : ''}
      }
    `).replace('#include <opaque_fragment>', `
      float grazing = pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.), 3.);
      outgoingLight += vec3(.31,.44,.57)*uDay*(wet*.022*grazing+pool*(.37*grazing+.11*ring));
      #include <opaque_fragment>
    `);
  };
  mat.needsUpdate = true;
}

// 這五批不吃場景光和霧。Raw 材質的快取鍵不含夜間新增的點光源數。
// 後製接線性色；直繪沿用 main.js 的 ACES + sRGB。加法燈暈和原本一樣不轉色。
function rainMaterial({ vertexShader, fragmentShader, ...options }) {
  return new THREE.RawShaderMaterial({
    ...options, glslVersion: THREE.GLSL3,
    vertexShader: `
      precision highp float;
      precision highp sampler2D;
      uniform mat4 modelViewMatrix, viewMatrix, projectionMatrix;
      uniform vec3 cameraPosition;
      in vec3 position;
      in vec2 uv;
      ${vertexShader}`,
    fragmentShader: `
      precision highp float;
      precision highp sampler2D;
      out vec4 result;
      ${fragmentShader}`
  });
}

const rainColor = `
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  uniform bool uDirect;
  vec4 outputRain(vec3 color, float alpha) {
    if (uDirect) return sRGBTransferOETF(vec4(ACESFilmicToneMapping(color), alpha));
    return vec4(color, alpha);
  }`;

// 隨機種子只建一次；相機只決定取哪段循環，不參與雨滴位移。
function rainBatch(scene, uniforms, count, vertex, fragment) {
  const rand = mulberry(28247 + count), seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.attributes = quad.attributes;
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const mat = rainMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: coverGLSL + `
      in vec4 seed;
      uniform float uClock,uRain,uGust;
      uniform vec2 uBreeze,uDrift;
      uniform sampler2D uFloor;
      uniform vec4 uGrid;
      out float alpha, age;
      out vec2 v;
      // 先判斷是否在橋板內，再套 terrain.js 的 bridgeDeckY；橋外仍線性取地形和水面。
      struct Bridge { vec2 center, axis, halfSize; vec3 arch; };
      uniform Bridge uBridges[${bridges().length}];
      float surface(vec2 p) {
        for (int i = 0; i < uBridges.length(); i++) {
          Bridge b = uBridges[i];
          vec2 d = p - b.center;
          float along = dot(d, b.axis);
          float across = dot(d, vec2(-b.axis.y, b.axis.x));
          if (abs(along) <= b.halfSize.x && abs(across) <= b.halfSize.y) {
            float t = .5 + .5 * along / b.halfSize.x;
            return mix(b.arch.x, b.arch.y, t) + b.arch.z * sin(3.14159265 * t) + .04;
          }
        }
        float ground = texture(uFloor,(p-uGrid.xy)*uGrid.zw).r;
        float code = roofCode(p);
        return code == 0. ? ground : max(roofHeight(code), ground);
      }
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        if(uRain<.002)return;
        v=position.xy*2.;
        ${vertex}
      }`,
    fragmentShader: rainColor + `
      in float alpha, age;
      in vec2 v;
      uniform float uDay;
      void main(){
        ${fragment}
        result=outputRain(vec3(.46,.57,.69)*uDay,a*alpha);
      }`
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);
}

/**
 * 地面的濕度，0～1，照雨量慢慢濕、慢慢乾。step：天氣這一格走了幾秒（main.js；暫停時是 0，切到背景再回來最多算 1 秒）。
 * 離開的時候雨沒有下、也沒有停，地面就不會自己乾：回來時雨和地面還是對得上。
 */
export function createWetness() {
  let wet = 0, last = 0, tail = 0;                             // tail：殘雨。幀率低時雨量淡出得比較慢，不讓它又把地面打濕
  return (rain, clear, step) => {
    tail = clear || rain < last ? Math.min(rain, tail * Math.exp(-.6 * step)) : rain;
    last = rain;
    wet += (tail - wet) * (1 - Math.exp(-(tail > wet ? .65 : .032) * step));
    return wet;
  };
}

export function buildRain(scene, world) {
  const ground = world.terrain.geometry, p = ground.attributes.position;
  const { widthSegments: nx, heightSegments: nz, width, height } = ground.parameters;
  const dx = width / nx, dz = height / nz;
  // 保留原地形網格。水面只抬高被淹沒的點；橋板與水面不共用取樣點。
  const h = new Uint16Array(p.count);
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(p.getY(i));
  const x0 = p.getX(0), z0 = p.getZ(0);
  projectRain(scene, m => m.userData.rainWater, nx+1, nz+1, x0, z0, 1/dx, 1/dz, (i, y) => {
    if (y > THREE.DataUtils.fromHalfFloat(h[i])) h[i] = THREE.DataUtils.toHalfFloat(y);
  });
  const floor = new THREE.DataTexture(h, nx+1, nz+1, THREE.RedFormat, THREE.HalfFloatType);
  floor.minFilter = floor.magFilter = THREE.LinearFilter; floor.needsUpdate = true;
  // 進場建好，避免沒有預警就下雨時，同一格才配置、投影和上傳兩張大圖。
  const low = Q.rain < 3, size = low ? 1024 : 2048;
  const u = {
    uBasins: { value: rainBasins(ground, size) }, uRoof: { value: rainCover(scene, size) }, uFloor: { value: floor }, uDips: { value: noiseTexture() },
    uDirect: { value: false },
    uBridges: { value: bridges().map(b => ({
      center: new THREE.Vector2(b.cx, b.cz), axis: new THREE.Vector2(b.ux, b.uz),
      halfSize: new THREE.Vector2(b.L / 2, b.w / 2), arch: new THREE.Vector3(b.hA, b.hB, b.rise)
    })) },
    uGrid: { value: new THREE.Vector4(p.getX(0)-dx/2,p.getZ(0)-dz/2,1/(width+dx),1/(height+dz)) },
    uRain: { value: 0 }, uWet: { value: 0 }, uDay: { value: 1 }, uClock: { value: 0 }, uGust: { value: 0 },
    uBreeze: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() }
  };
  wetGround(world.terrain.material, u);
  scene.traverse(m => { if (m.material?.userData?.rainPaving) wetGround(m.material, u); });

  const particles = new THREE.Group();
  particles.visible = false; scene.add(particles);
  rainBatch(particles, u, low ? 6800 : 27000, `
    float span = ${low ? '24.' : '36.'};
    float speed = 7.+2.*seed.w;
    vec3 pos = seed.xyz*span + vec3(uDrift.x,-uClock*speed,uDrift.y);
    vec3 rel = mod(pos-cameraPosition+.5*span,span)-.5*span;
    float d = length(rel);
    if (d > span*.49 || d < .65) return;
    pos = cameraPosition + rel;
    float clearance = pos.y - surface(pos.xz);
    if (clearance < 0.) return;
    vec3 eye = (viewMatrix*vec4(pos,1.)).xyz;
    if (eye.z > -.3) return;
    vec3 velocity = mat3(viewMatrix)*vec3(uBreeze.x,-speed,uBreeze.y);
    vec2 dir = velocity.xy - velocity.z*eye.xy/eye.z;
    vec2 across = vec2(dir.y,-dir.x)/max(.001,length(dir));
    float shutter = .029 + .009*seed.w;
    eye += velocity*position.y*shutter;
    eye.xy += across*position.x*(.006 + d*.0026);
    gl_Position = projectionMatrix*vec4(eye,1.);
    float wave = sin(dot(pos.xz,vec2(.41,.23))-uClock*1.7);
    float band = smoothstep(-.15,.14,uGust+.22*wave-fract(seed.w*37.)*.88);
    alpha = uRain * (.09+.22*seed.w) * (.23+.77*band) * smoothstep(0.,.16,clearance)
      * smoothstep(.65,2.6,d) * (1.-smoothstep(4.,span*.49,d));
  `, `
    float a = (1.-smoothstep(.0,1.,abs(v.x))) * (1.-smoothstep(.16,1.,abs(v.y)));
  `);

  // 短命的飛沫貼在受雨面，視角往下時仍看得到兩粒分開的水珠。
  rainBatch(particles, u, low ? 480 : 1900, `
    float time = uClock*(1.1+seed.z)+seed.w*17.;
    float life = fract(time)*3.;
    age = life;
    if(life>1.)return;
    vec2 xz = seed.xy*24.+floor(time)*vec2(7.31,9.31);
    vec2 delta = mod(xz-cameraPosition.xz+12.,24.)-12.;
    xz = cameraPosition.xz+delta;
    vec3 pos = vec3(xz.x,surface(xz)+.038+.22*life*(1.-life),xz.y);
    float d = distance(pos,cameraPosition);
    if(d>11.)return;
    vec4 eye = viewMatrix*vec4(pos,1.);
    v.x *= 1. + life*2.;
    v.y += sign(v.x)*(seed.x-.5)*life;
    eye.xy += position.xy*vec2(.055*(1.+life*2.),.069)*(.65+seed.z*.65);
    gl_Position = projectionMatrix*eye;
    alpha = uRain * .61*(1.-life)*(1.-smoothstep(4.,11.,d));
  `, `
    float a = 1.-smoothstep(.06,.5,length(vec2((abs(v.x)-.45*(1.+2.*age))*2.,v.y)));
  `);

  // 遮雨圖邊界外才有簷滴，從簷口加速往下，不跟著陣風橫飛。
  if (!low) rainBatch(particles, u, 1800, `
    vec2 delta = mod(seed.xy*18.-cameraPosition.xz+9.,18.)-9.;
    if(length(delta)>8.9)return;
    vec2 xz = cameraPosition.xz+delta;
    if(roofCode(xz)>0.)return;
    vec2 gap = vec2(.19,0.);
    float lip = max(max(roofCode(xz+gap),roofCode(xz-gap)),
                    max(roofCode(xz+gap.yx),roofCode(xz-gap.yx)));
    if(lip == 0.)return;
    float t = fract(uClock*(.53+.41*seed.w)+seed.z)*1.35;
    float y = roofHeight(lip)-.08-4.9*t*t;
    if(y < surface(xz))return;
    vec4 eye = viewMatrix*vec4(xz.x,y,xz.y,1.);
    eye.xy += position.xy*vec2(.012+.002*length(delta),.034+.19*t);
    gl_Position = projectionMatrix*eye;
    alpha = uRain*.41*(1.-smoothstep(5.,8.9,length(delta)))*smoothstep(.35,1.3,-eye.z);
  `, `
    float a = 1.-smoothstep(.08,1.,length(v));
  `);

  // 預警的遠景只看得到成片的雨霧。用連續雜訊，避免細線在遠處閃爍。
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1,1,120,48,1,true,-1.1,2.2),
    rainMaterial({
      uniforms: { ...u, uFront: { value: 0 }, uRadius: { value: 40 } },
      transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: `
        out vec2 v;
        uniform float uRadius;
        void main() {
          v=vec2((uv.x-.5)*2.2*uRadius,position.y);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: rainColor + `
        uniform sampler2D uDips;
        uniform float uClock,uFront,uRadius,uDay;
        in vec2 v;
        void main(){
          vec2 p=vec2(v.x,v.y+uClock*8.);
          float n=texture(uDips,p*vec2(.001,.0006)).g;
          float f=texture(uDips,p*vec2(.009,.001)).b;
          float a=(1.-smoothstep(.72,1.1,abs(v.x)/uRadius))*smoothstep(-60.,-39.,v.y)*(1.-smoothstep(5.,59.,v.y));
          result=outputRain(vec3(.14,.19,.24)*uDay, a*uFront*(n+.48*f));
        }`
    }));
  wall.frustumCulled = false; wall.renderOrder = 2; wall.visible = false; scene.add(wall);

  // 霧裡散開的暖光：所有燈共一批，不新增點光源，實牆仍會擋住。
  const lights = new THREE.BufferGeometry().setFromPoints(world.town.rainLights);
  const glow = new THREE.Points(lights, rainMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uRain;
      out float strength;
      void main() {
        vec4 eye = modelViewMatrix*vec4(position,1.);
        float d = length(eye.xyz);
        if (uRain < .002) { gl_Position = vec4(2.,2.,2.,1.); return; }
        strength = uRain*(1.-smoothstep(19.,36.,d));
        gl_PointSize = clamp(1600./max(1.,-eye.z), 1., 180.);
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      in float strength;
      void main(){
        float r = length(gl_PointCoord-.5)*2.;
        result = vec4(vec3(1.,.42,.11),strength*.31*pow(max(0.,1.-r),3.));
      }`
  }));
  glow.renderOrder = 3; glow.frustumCulled = false; particles.add(glow);

  const wind = new THREE.Vector2();
  const wetness = createWetness();
  function update(t, ctx, hall, night) {
    const { camPos: c, dt, stormAmt: rain, windFrom: from } = ctx;
    u.uClock.value = t;
    u.uRain.value = hall || ctx.indoor ? 0 : rain;
    particles.visible = u.uRain.value >= .002;
    u.uWet.value = wetness(rain, ctx.stormPhase === 'clear', ctx.step);
    u.uDay.value = 1 - .77*night + ctx.flash;
    const gust = u.uGust.value = .71 + .21*Math.sin(t*1.43) + .08*Math.sin(t*3.52);
    wind.set(-from[0],-from[1]).multiplyScalar(ctx.windSpeed*(.14+.14*gust));
    u.uBreeze.value.lerp(wind, dt*2);
    const drift = u.uDrift.value.addScaledVector(u.uBreeze.value, dt);
    drift.x %= 72; drift.y %= 72;
    const w = wall.material.uniforms;
    w.uFront.value = hall || ctx.indoor ? 0 : Math.min(1,ctx.build*1.4)*(1-rain);
    wall.visible = w.uFront.value > .001;
    if (wall.visible) {
      const r = w.uRadius.value = THREE.MathUtils.lerp(360,40,Math.min(1,ctx.build+rain));
      wall.scale.set(r,1,r); wall.position.set(c.x,heightAt(c.x,c.z)+40,c.z);
      wall.rotation.y = Math.atan2(from[0],from[1]);
    }
  }
  // 外殼已有整場預編；單獨開啟時也用正式繪製的色彩空間預編隱藏批次。
  function prepare(renderer, camera, post, precompiled) {
    u.uDirect.value = !post;
    renderer.initTexture(floor);
    if (precompiled) return;
    const before = renderer.getRenderTarget();
    const target = post ? new THREE.WebGLRenderTarget(2, 2) : null;
    try {
      renderer.setRenderTarget(target);
      renderer.compile(particles, camera, scene);
      renderer.compile(wall, camera, scene);
    } finally {
      renderer.setRenderTarget(before);
      target?.dispose();
    }
  }
  return { update, prepare };
}
