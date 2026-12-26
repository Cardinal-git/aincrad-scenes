// 狼之原的灌木、岩堆、羽扇豆花叢與四個小地標（A1）【本計畫原創】：
// 灌木／矮叢（卡片葉叢＋深色內核，順著遊戲內的風擺動）、成簇的大岩堆（有碰撞）、成片的羽扇豆花穗；
// 獵人營地（斜頂棚、營火與吊鍋、原木座、晾皮架）、翻倒的貨車（掉了一個輪子、散落的木箱與麻袋）、
// 西側窪地狼群的巢穴（土丘、岩石圍出的洞口、骨頭）、路旁的指路石（刻紋立石、石堆、雙向路牌）。
// 全部程序化；共用模型庫沒有適合草原的自然物件（只有寶箱、公會布告欄與水晶），所以不載 GLB。
// 同材質的地標零件合併成一個網格；灌木、岩石、花穗都是 InstancedMesh。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries, mergeVertices } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, surfaceAt, distToPolyline, noise2, MAP_HALF, ROAD, STREAM, GOAL, CAMP, OUTCROPS, MARKERS, WATER_HALF_W, SHRINE, POIS, onBridge } from './world.js';
import { paintRock, barkTexture, woodTexture, clothTexture, noiseTexture, runeTexture, flameMaterial, pebbleGeometry, canvasTexture } from './paint.js';
import { addSway, swayUniforms } from './art.js';
import { T, at, boxG, prep } from './town.js';
import { CRAFT, CHOSEN } from './scent-rules.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 四個地標的位置（世界座標）；小地圖與避讓都用這張表。 */
export const LANDMARKS = {
  hunters: { pos: [40, 22], name: '獵人營地' },
  cart: { pos: [-16, 31], name: '翻倒的貨車' },
  den: { pos: [-85, 7], name: '狼穴' },
  waystone: { pos: [15, 5], name: '指路石' }
};

// ---------------- 貼圖 ----------------
/** 葉叢卡片：透明底上一團葉片（中央最密，灌木內核就取中央的顏色）。blossom＝山楂白花。 */
function leafTexture(blossom, seed) {
  const r = mulberry(seed);
  return canvasTexture(256, 256, (c, w, h) => {
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 112;
      const x = 128 + Math.cos(a) * d, y = 132 + Math.sin(a) * d * 0.92;
      c.save(); c.translate(x, y); c.rotate(r() * Math.PI * 2);
      const L = pass ? 10 + r() * 7 : 13 + r() * 8;
      c.fillStyle = pass ? `hsl(${88 + r() * 26},${38 + r() * 18}%,${30 + r() * 16}%)` : `hsl(${95 + r() * 20},${30 + r() * 15}%,${22 + r() * 9}%)`;
      c.beginPath(); c.ellipse(0, 0, L, L * 0.42, 0, 0, Math.PI * 2); c.fill();
      if (pass) { c.strokeStyle = 'rgba(20,30,12,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.stroke(); }
      c.restore();
    }
    if (blossom) for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 132 + Math.sin(a) * d * 0.9;
      const pink = r() < 0.3;
      for (let k = 0; k < 5; k++) { const b = k / 5 * Math.PI * 2; c.fillStyle = pink ? '#f2cfd8' : '#f4f1e6'; c.beginPath(); c.arc(x + Math.cos(b) * 2.6, y + Math.sin(b) * 2.6, 2.2, 0, 7); c.fill(); }
      c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(x, y, 1.2, 0, 7); c.fill();
    }
  }, { repeat: false });
}
/** 羽扇豆花穗圖集（2×2：紫、藍、粉、白），每格三根花穗＋掌狀葉。 */
function lupineAtlas() {
  const r = mulberry(4242);
  return canvasTexture(256, 512, (c) => {
    const cols = [[268, 45, 58], [222, 52, 60], [322, 48, 70], [260, 18, 90]];
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * 128, oy = Math.floor(cell / 2) * 256, [hh, ss, ll] = cols[cell];
      for (let k = 0; k < 3; k++) {
        const x = ox + 30 + k * 34 + (r() - 0.5) * 10, top = oy + 18 + r() * 40, base = oy + 254;
        c.strokeStyle = '#4a6a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, base); c.lineTo(x + (r() - 0.5) * 6, top); c.stroke();
        for (let l = 0; l < 7; l++) { const a = -Math.PI / 2 + (l - 3) * 0.42; c.strokeStyle = `hsl(${95 + r() * 15},40%,${28 + r() * 10}%)`; c.lineWidth = 4; c.beginPath(); c.moveTo(x, base - 40); c.lineTo(x + Math.cos(a) * 26, base - 40 + Math.sin(a) * 18 + 22); c.stroke(); }
        const spikeH = (base - 60 - top) * 0.75;
        for (let y = top; y < top + spikeH; y += 4) {
          const t = (y - top) / spikeH, wdt = 3 + t * 9;
          for (const s of [-1, 1]) { c.fillStyle = `hsl(${hh + (r() - 0.5) * 10},${ss}%,${ll - 8 + t * 10 + r() * 8}%)`; c.beginPath(); c.ellipse(x + s * wdt * 0.6, y, wdt * 0.5, 3.2, 0, 0, 7); c.fill(); }
        }
      }
    }
  }, { repeat: false });
}
/** 路牌：木板上的字與箭頭（dir＝1 箭頭在右）。 */
function signTexture(text, dir) {
  return canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#7a5a3a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { c.strokeStyle = `rgba(40,25,12,${0.1 + Math.random() * 0.2})`; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 4 + i * 3.4); c.bezierCurveTo(w * 0.3, i * 3.4 + 6, w * 0.7, i * 3.4, w, i * 3.4 + 3); c.stroke(); }
    c.fillStyle = '#efe4c8'; c.font = 'bold 30px "Microsoft JhengHei","Noto Sans TC",sans-serif'; c.textBaseline = 'middle';
    c.textAlign = 'center'; c.fillText(text, w / 2 + (dir > 0 ? -14 : 14), h / 2 + 2);
    c.beginPath(); if (dir > 0) { c.moveTo(w - 10, h / 2); c.lineTo(w - 34, h / 2 - 14); c.lineTo(w - 34, h / 2 + 14); } else { c.moveTo(10, h / 2); c.lineTo(34, h / 2 - 14); c.lineTo(34, h / 2 + 14); } c.fill();
  }, { repeat: false });
}

// ---------------- 幾何 ----------------
/** 灌木：n 張葉片卡片圍成半球＋深色內核；法線由中心往外，光線柔和。 */
function bushGeometry(n, seed) {
  const r = mulberry(seed), parts = [];
  const C = V(0, 0.4, 0), dir = new THREE.Vector3(), tmp = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    const a = r() * Math.PI * 2, el = 0.1 + r() * 1.2;
    dir.set(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a));
    const s = 1.0 + r() * 0.35;
    const g = new THREE.PlaneGeometry(s, s).toNonIndexed();
    g.lookAt(dir);
    g.translate(dir.x * 0.42, 0.42 + dir.y * 0.36, dir.z * 0.42);
    const p = g.attributes.position, nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { tmp.fromBufferAttribute(p, i).sub(C).normalize().lerp(dir, 0.4).normalize(); nn.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    parts.push(g);
  }
  const core = new THREE.IcosahedronGeometry(0.4, 0); core.scale(1, 0.75, 1); core.translate(0, 0.36, 0);
  const uv = core.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.48);
  parts.push(core);
  return mergeGeometries(parts);
}
function boulderGeometry(k) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 3)), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + 0.2 * noise2(v.x * 1.5 + k * 17, v.z * 1.5 + v.y * 1.2) + 0.08 * noise2(v.x * 5 + k, v.y * 5 - k);
    v.multiplyScalar(n);
    v.y = v.y > 0 ? v.y * (0.7 + k * 0.15) : v.y * 0.35;
    if (k === 1) { v.x *= 1.35; v.z *= 0.85; }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildGrassland(root, { colliders = [], craft = CRAFT } = {}) {
  const scene = new THREE.Group(); scene.name = 'grassland'; root.add(scene);   // 全部放在一個群組裡（除錯時可整組隱藏）
  const rand = mulberry(2828028);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();

  // 避讓：路、溪、出發點、終點、祠、路標、黑岩高點、採集點、四個地標
  const keepOut = [
    ...Object.values(LANDMARKS).map((l) => [l.pos[0], l.pos[1], 7.5]),
    ...Object.values(POIS).map((l) => [l.pos[0], l.pos[1], l.r]),
    ...(craft.resinTrees || []).map(([x, z]) => [x, z, 4])
  ];
  const clear = (x, z, road = 3.6, water = WATER_HALF_W + 1.4) => {
    if (onBridge(x, z, 3)) return false;               // 橋與兩端引道
    if (Math.abs(x) > MAP_HALF - 2 || Math.abs(z) > MAP_HALF - 2) return false;
    if (distToPolyline(x, z, ROAD).d < road || distToPolyline(x, z, STREAM).d < water) return false;
    if (Math.hypot(x - CAMP[0], z - CAMP[1]) < 13 || Math.hypot(x - GOAL[0], z - GOAL[1]) < 7 || Math.hypot(x - SHRINE[0], z - SHRINE[1]) < 11) return false;
    if (MARKERS.some((m) => Math.hypot(x - m.pos[0], z - m.pos[1]) < 4)) return false;
    if (OUTCROPS.some((o) => Math.hypot(x - o.pos[0], z - o.pos[1]) < o.r * 0.55)) return false;
    if (keepOut.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r)) return false;
    return surfaceAt(x, z) === 'grass';
  };

  // ================= 灌木與矮叢 =================
  const bushes = [], shrubs = [];
  {
    const clump = (cx, cz, n, spread, big = 0.5) => {
      for (let i = 0; i < n; i++) {
        const x = cx + (rand() - 0.5) * spread * 2, z = cz + (rand() - 0.5) * spread * 2;
        if (!clear(x, z)) continue;
        if (rand() < big) bushes.push([x, z, 0.9 + rand() * 0.9, rand() < 0.22 ? 1 : 0]);
        else shrubs.push([x, z, 0.55 + rand() * 0.5, rand() < 0.12 ? 1 : 0]);
      }
    };
    // 路旁斷續的樹籬（6–10 m 外，一段一段）
    for (let i = 0; i < ROAD.length - 1; i++) {
      const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let d = 5; d < len; d += 14 + rand() * 16) {
        const side = rand() < 0.5 ? -1 : 1, off = 6.5 + rand() * 4, t = d / len;
        const cx = ax + (bx - ax) * t + nx * side * off, cz = az + (bz - az) * t + nz * side * off;
        for (let k = 0; k < 3 + rand() * 4; k++) clump(cx + (bx - ax) / len * k * 1.3, cz + (bz - az) / len * k * 1.3, 1, 0.5, 0.65);
      }
    }
    // 溪岸（柳叢般的一團團）
    for (let i = 0; i < STREAM.length - 1; i++) {
      const [ax, az] = STREAM[i], [bx, bz] = STREAM[i + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let d = 3; d < len; d += 10 + rand() * 12) {
        const side = rand() < 0.5 ? -1 : 1, off = WATER_HALF_W + 2.5 + rand() * 3, t = d / len;
        clump(ax + (bx - ax) * t + nx * side * off, az + (bz - az) * t + nz * side * off, 3 + Math.floor(rand() * 4), 1.6, 0.55);
      }
    }
    // 黑岩高點腳下
    for (const o of OUTCROPS) for (let k = 0; k < 9; k++) { const a = rand() * 6.28, d = o.r * 0.65 + rand() * 6; clump(o.pos[0] + Math.cos(a) * d, o.pos[1] + Math.sin(a) * d, 3, 1.5, 0.45); }
    // 原野上零星的叢（大尺度雜訊決定疏密）與東側林緣
    for (let c = 0; c < 140; c++) {
      const x = (rand() * 2 - 1) * (MAP_HALF - 8), z = (rand() * 2 - 1) * (MAP_HALF - 8);
      if (noise2(x * 0.03 + 5, z * 0.03 - 9) < -0.15) continue;
      clump(x, z, 2 + Math.floor(rand() * 5), 2.2, 0.4);
    }
    for (let c = 0; c < 40; c++) clump(84 + rand() * 30, (rand() * 2 - 1) * 115, 4, 2.5, 0.6);
    // 地標四周
    { const [hx, hz] = LANDMARKS.hunters.pos; for (const [dx, dz] of [[-7, -5], [8, -3], [6, 7], [-8, 6]]) clump(hx + dx, hz + dz, 3, 1.4, 0.6); }
    { const [dx, dz] = LANDMARKS.den.pos; for (let k = 0; k < 8; k++) { const a = rand() * 6.28; clump(dx + Math.cos(a) * 9, dz + Math.sin(a) * 9, 3, 1.6, 0.6); } }
    { const [cx, cz] = LANDMARKS.cart.pos; clump(cx - 6, cz + 4, 4, 1.5, 0.5); clump(cx + 1, cz - 7, 3, 1.2, 0.5); }

    const mats = [false, true].map((bl, i) => {
      const m = addSway(new THREE.MeshStandardMaterial({ map: leafTexture(bl, 77 + i), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }), 0.09, false);
      return m;
    });
    const geoBig = bushGeometry(9, 11), geoSmall = bushGeometry(6, 23); geoSmall.scale(1, 0.7, 1);
    // 依 64 m 分區各建一組 InstancedMesh：視錐與陰影相機都能按區剔除（陰影只畫玩家附近幾區）
    const cellOf = (b) => Math.floor((b[0] + 192) / 64) * 16 + Math.floor((b[1] + 192) / 64);
    for (const [list, geo, flat] of [[bushes, geoBig, 1], [shrubs, geoSmall, 0.85]]) for (const kind of [0, 1]) for (const cell of new Set(list.map(cellOf))) {
      const L = list.filter((b) => b[3] === kind && cellOf(b) === cell);
      if (!L.length) continue;
      const im = new THREE.InstancedMesh(geo, mats[kind], L.length);
      L.forEach(([x, z, sc], i) => {
        m4.compose(v.set(x, heightAt(x, z) - 0.08, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc * (0.9 + rand() * 0.3), sc * flat * (0.8 + rand() * 0.4), sc * (0.9 + rand() * 0.3)));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, col.setHSL(0.24 + rand() * 0.07, 0.25 + rand() * 0.2, 0.62 + rand() * 0.22, THREE.SRGBColorSpace));
      });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
      scene.add(im);
    }
  }

  // ================= 大岩堆（有碰撞） =================
  const rockMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x86827a, roughness: 0.9 }), { scale: 0.32, moss: 0.85, mossFrom: 0.5, mossColor: 0x5d6b33 });
  {
    const shapes = [boulderGeometry(0), boulderGeometry(1)], spots = [[], []];
    const pile = (cx, cz, big) => {
      for (let i = 0; i < big; i++) {
        const x = cx + (rand() - 0.5) * 3.5, z = cz + (rand() - 0.5) * 3.5, sc = 1.1 + rand() * 1.3;
        if (!clear(x, z, 4.5, WATER_HALF_W + 2)) continue;
        spots[i % 2].push([x, z, sc]); colliders.push({ x, z, r: sc * 0.95 + 0.3 });
      }
      for (let i = 0; i < 4 + rand() * 6; i++) {
        const a = rand() * 6.28, d = 2 + rand() * 3.5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (clear(x, z, 3.2, WATER_HALF_W + 1)) spots[Math.floor(rand() * 2)].push([x, z, 0.3 + rand() * 0.5]);
      }
    };
    let n = 0;
    for (let tries = 0; tries < 400 && n < 22; tries++) {
      const x = (rand() * 2 - 1) * (MAP_HALF - 12), z = (rand() * 2 - 1) * (MAP_HALF - 12);
      if (!clear(x, z, 9, WATER_HALF_W + 6)) continue;
      if (OUTCROPS.some((o) => Math.hypot(x - o.pos[0], z - o.pos[1]) < o.r * 0.55 + 4)) continue;   // 黑岩落石堆（採集點）旁邊不堆岩
      pile(x, z, 1 + Math.floor(rand() * 3)); n++;
    }
    shapes.forEach((g, k) => {
      const im = new THREE.InstancedMesh(g, rockMat, spots[k].length);
      spots[k].forEach(([x, z, sc], i) => {
        m4.compose(v.set(x, heightAt(x, z) - sc * 0.12, z), q.setFromEuler(e.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25)), s.set(sc, sc, sc));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, col.setHSL(0.6, 0.02 + rand() * 0.03, 0.42 + rand() * 0.14, THREE.SRGBColorSpace));
      });
      im.castShadow = true; im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ================= 羽扇豆花叢（成片同色） =================
  {
    const g1 = new THREE.PlaneGeometry(0.55, 1.1); g1.translate(0, 0.55, 0);
    const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
    const geo = mergeGeometries([g1, g2]);
    const spots = [];
    for (let c = 0, made = 0; c < 200 && made < 18; c++) {
      const cx = (rand() * 2 - 1) * (MAP_HALF - 10), cz = (rand() * 2 - 1) * (MAP_HALF - 10);
      if (!clear(cx, cz, 5, WATER_HALF_W + 2)) continue;
      made++;
      const kind = Math.floor(rand() * 4), n = 90 + Math.floor(rand() * 110), sp = 2.5 + rand() * 2.5, ang = rand() * 3.14, st = 1.5 + rand() * 1.5;
      for (let i = 0; i < n; i++) {
        const u = (rand() + rand() + rand() - 1.5) * sp * st, w = (rand() + rand() + rand() - 1.5) * sp;
        const x = cx + u * Math.cos(ang) - w * Math.sin(ang), z = cz + u * Math.sin(ang) + w * Math.cos(ang);
        if (clear(x, z, 3.2, WATER_HALF_W + 1)) spots.push([x, z, rand() < 0.85 ? kind : Math.floor(rand() * 4)]);
      }
    }
    const mat = addSway(new THREE.MeshStandardMaterial({ map: lupineAtlas(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), 0.3);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + vec2(mod(aCell, 2.0), 1.0 - floor(aCell / 2.0)) * 0.5;');
    };
    mat.customProgramCacheKey = () => 'lupine';
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    const cells = new Float32Array(spots.length);
    spots.forEach(([x, z, k], i) => {
      const sc = 0.65 + rand() * 0.55;
      m4.compose(v.set(x, heightAt(x, z) - 0.04, z), q.setFromEuler(e.set(0, rand() * 3.14, 0)), s.set(sc, sc * (0.85 + rand() * 0.4), sc));
      im.setMatrixAt(i, m4); cells[i] = k;
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 1));
    im.receiveShadow = true;
    scene.add(im);
  }

  // ================= 四個地標（同材質合併） =================
  const buckets = new Map();
  const put = (mat, geo, m) => { let l = buckets.get(mat); if (!l) buckets.set(mat, (l = [])); l.push(prep(geo).applyMatrix4(m)); };
  const UP = V(0, 1, 0);
  const rod = (F, mat, a, b, r = 0.05, r2 = r) => {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(len)), V(1, 1, 1));
    put(mat, new THREE.CylinderGeometry(r2, r, len, 7), F.clone().multiply(m));
  };
  const frameAt = (x, z, ry) => T(x, heightAt(x, z), z, ry);
  const circle = (F, lx, lz, r) => { const p = V(lx, 0, lz).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r }); };
  const M = {
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x8a7058, roughness: 0.9 }),
    bark: new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 }),
    cloth: new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0xa89474, roughness: 0.95, side: THREE.DoubleSide }),
    pelt: new THREE.MeshStandardMaterial({ map: noiseTexture(), color: 0x9a8a78, roughness: 1, side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.8 }),
    char: new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 1 }),
    ember: new THREE.MeshStandardMaterial({ color: 0x2a140a, emissive: 0xff5a1a, emissiveIntensity: 1.4, roughness: 1 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xd6cdb6, roughness: 0.7 }),
    dark: new THREE.MeshBasicMaterial({ color: 0x040303 }),
    earth: paintRock(new THREE.MeshStandardMaterial({ color: 0x6e604c, roughness: 1 }), { scale: 0.22, moss: 1, mossFrom: 0.35, mossColor: 0x55682c, strength: 0.6 }),
    rune: new THREE.MeshStandardMaterial({ map: runeTexture(), roughness: 0.9 }),
    stone: rockMat
  };
  const boulder = boulderGeometry(0), pebble = pebbleGeometry(1, 7, 0.22, 0.5);
  const peltGeo = (w, h) => {
    const P = [[0, 0.5], [0.09, 0.42], [0.13, 0.46], [0.16, 0.36], [0.3, 0.33], [0.42, 0.38], [0.48, 0.22], [0.38, 0.1], [0.36, -0.05], [0.44, -0.2], [0.5, -0.38], [0.36, -0.34], [0.22, -0.3], [0.08, -0.38], [0.04, -0.5]];
    const pts = P.map(([x, y]) => new THREE.Vector2(x * w, y * h));
    const g = new THREE.ShapeGeometry(new THREE.Shape([...pts, ...pts.slice().reverse().map((p) => new THREE.Vector2(-p.x, p.y))]));
    const uv = g.attributes.uv, pos = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
    return g;
  };
  const crate = (F, x, y, z, sc, ry = 0, rz = 0) => {
    const G = at(F, x, y + sc / 2, z, ry, 0, rz);
    put(M.wood, boxG(sc, sc, sc, 0.8, 0.4), G);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { put(M.bark, boxG(0.06, sc + 0.02, 0.06), at(G, a * sc / 2, 0, b * sc / 2)); put(M.bark, boxG(sc + 0.02, 0.06, 0.06), at(G, 0, a * sc / 2, b * sc / 2)); }
  };
  const flames = [];
  const fireMat = flameMaterial(swayUniforms.uTime);

  // ---- 獵人營地：斜頂棚、營火與吊鍋、原木座、晾皮架、行囊與長矛 ----
  {
    const [x, z] = LANDMARKS.hunters.pos, F = frameAt(x, z, 2.3);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; put(M.stone, pebble, at(F, Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, a, 0, 0, 0.2, 0.16, 0.17)); }
    put(M.char, new THREE.CircleGeometry(0.58, 16).rotateX(-Math.PI / 2), at(F, 0, 0.03, 0));
    put(M.ember, new THREE.IcosahedronGeometry(0.26, 0).scale(1, 0.3, 1), at(F, 0, 0.06, 0));
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; rod(F, M.char, V(Math.cos(a) * 0.45, 0.05, Math.sin(a) * 0.45), V(Math.cos(a) * 0.05, 0.38, Math.sin(a) * 0.05), 0.05, 0.04); }
    for (const r of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.75), fireMat); at(F, 0, 0.4, 0, r).decompose(m.position, m.quaternion, m.scale); m.renderOrder = 2; scene.add(m); flames.push(m); }
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; rod(F, M.bark, V(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85), V(0, 1.55, 0), 0.03); }
    rod(F, M.iron, V(0, 1.55, 0), V(0, 0.98, 0), 0.008);
    put(M.iron, new THREE.CylinderGeometry(0.2, 0.15, 0.24, 12, 1, true), at(F, 0, 0.86, 0));
    put(M.char, new THREE.CircleGeometry(0.19, 12).rotateX(-Math.PI / 2), at(F, 0, 0.95, 0));
    circle(F, 0, 0, 1.0);
    // 斜頂棚（背對營火的那一側）
    const lz = -2.6;
    for (const sx of [-1.35, 1.35]) rod(F, M.bark, V(sx, 0, lz), V(sx, 1.7, lz), 0.06);
    rod(F, M.bark, V(-1.6, 1.68, lz), V(1.6, 1.68, lz), 0.055);
    for (const sx of [-1.3, 0, 1.3]) rod(F, M.bark, V(sx, 1.68, lz), V(sx, 0, lz - 1.9), 0.04);
    const sheetLen = Math.hypot(1.68, 1.9), tilt = Math.atan2(1.9, 1.68);
    put(M.cloth, new THREE.PlaneGeometry(3.0, sheetLen + 0.1), at(F, 0, 0.88, lz - 0.95, 0, tilt, 0));
    put(M.pelt, peltGeo(0.9, 1.6), at(F, -0.55, 0.06, lz - 0.85, 0.1, -Math.PI / 2));
    put(M.cloth, new THREE.CylinderGeometry(0.17, 0.17, 1.0, 10).rotateZ(Math.PI / 2), at(F, 0.6, 0.17, lz - 0.7, 0.2));
    put(M.cloth, boxG(0.45, 0.55, 0.3), at(F, 1.05, 0.28, lz - 0.3, 0.4));
    rod(F, M.wood, V(1.55, 0, lz + 0.15), V(1.3, 2.3, lz + 0.05), 0.025); put(M.iron, new THREE.ConeGeometry(0.04, 0.22, 4), at(F, 1.28, 2.4, lz + 0.04));
    circle(F, 0, lz - 0.9, 1.7);
    // 原木座
    for (const [sx, sz, r] of [[-1.7, 0.4, 0.3], [1.5, 0.9, -0.4]]) put(M.bark, new THREE.CylinderGeometry(0.22, 0.24, 1.4, 10).rotateZ(Math.PI / 2), at(F, sx, 0.2, sz, Math.PI / 2 + r));
    // 晾皮架
    { const G = at(F, 2.9, 0, -1.2, 0.9);
      for (const sx of [-1, 1]) { rod(G, M.bark, V(sx, 0, -0.45), V(sx, 1.85, 0), 0.04); rod(G, M.bark, V(sx, 0, 0.45), V(sx, 1.85, 0), 0.04); }
      rod(G, M.bark, V(-1.15, 1.82, 0), V(1.15, 1.82, 0), 0.035);
      put(M.pelt, peltGeo(0.8, 1.25), at(G, -0.45, 1.15, 0.02, 0, 0, 0.05));
      put(M.pelt, peltGeo(0.75, 1.15), at(G, 0.5, 1.2, -0.02, 0, 0, -0.04));
      const p = V(2.9, 0, -1.2).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r: 1.1 }); }
  }

  // ---- 翻倒的貨車：缺一個輪子、車斗斜在地上，散落的木箱、麻袋與破桶 ----
  {
    const [x, z] = LANDMARKS.cart.pos, F = frameAt(x, z, 0.5);
    const G = at(F, 0, 0.3, 0, 0, 0.06, 0.45);
    put(M.wood, boxG(1.5, 0.08, 2.7, 0.8, 0.4), at(G, 0, 0.18, 0));
    for (const sx of [-1, 1]) for (let k = -1; k <= 1; k++) put(M.bark, boxG(0.08, 0.1, 0.1), at(G, sx * 0.68, 0.1, k * 1.1));
    put(M.wood, boxG(0.06, 0.38, 2.7, 0.8, 0.4), at(G, 0.74, 0.4, 0));
    put(M.wood, boxG(0.06, 0.38, 1.5, 0.8, 0.4), at(G, -0.74, 0.4, 0.6, 0, 0, 0.12));
    put(M.wood, boxG(1.5, 0.38, 0.06, 0.8, 0.4), at(G, 0, 0.4, -1.33));
    rod(G, M.iron, V(-0.85, 0, 0.2), V(0.95, 0, 0.2), 0.04);
    const wheel = (W) => {
      put(M.wood, new THREE.TorusGeometry(0.5, 0.055, 6, 18), W);
      put(M.iron, new THREE.TorusGeometry(0.53, 0.02, 4, 18), W);
      put(M.wood, new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10).rotateX(Math.PI / 2), W);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; rod(W, M.wood, V(0, 0, 0), V(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0), 0.025); }
    };
    wheel(at(F, 0.95, 0.52, 0.2, Math.PI / 2, 0, 0.05));
    wheel(at(F, -2.0, 0.07, 1.3, 0.3, -Math.PI / 2 + 0.08));
    for (const sx of [-0.4, 0.4]) rod(F, M.wood, V(sx, 0.62, 1.4), V(sx * 1.3, 0.04, 3.1), 0.045);
    crate(F, -1.5, 0, -0.5, 0.6, 0.5, 0.05); crate(F, -1.0, 0, -1.7, 0.5, 1.2, Math.PI / 2); crate(F, 1.6, 0, -1.2, 0.55, -0.3);
    for (const [sx, sz] of [[-1.9, 0.2], [-2.3, -0.6]]) put(M.cloth, new THREE.SphereGeometry(0.3, 10, 8).scale(1, 0.62, 1.3), at(F, sx, 0.17, sz, sx));
    put(M.wood, new THREE.CylinderGeometry(0.3, 0.3, 0.8, 12, 1, true).rotateZ(Math.PI / 2), at(F, 1.7, 0.3, 0.6, 0.8));
    put(M.wood, boxG(0.2, 0.02, 0.6), at(F, 2.1, 0.02, 1.2, 0.5));
    circle(F, 0, 0, 1.6); circle(F, -1.4, -0.9, 0.6); circle(F, 1.6, -0.5, 0.6);
  }

  // ---- 狼穴：土丘、兩塊岩石夾著洞口、頂上的石板、門前踩實的空地與骨頭（洞口朝向西側窪地群的巢） ----
  {
    const [x, z] = LANDMARKS.den.pos, den = CHOSEN.packs.find((p) => p.id === 'B')?.den || [-72, 18];
    const F = frameAt(x, z, Math.atan2(den[0] - x, den[1] - z));
    const mound = boulderGeometry(1); put(M.earth, mound, at(F, 0, -0.6, -1.8, 0.4, 0, 0, 4.0, 3.4, 4.0));
    put(M.earth, boulderGeometry(0), at(F, -2.6, -0.3, -0.6, 1.1, 0, 0, 2.2, 2.0, 2.0));
    put(M.stone, boulder, at(F, -1.3, 0.3, 2.2, 0.6, 0, 0, 1.0, 1.5, 1.1));
    put(M.stone, boulder, at(F, 1.35, 0.25, 2.15, 2.1, 0, 0, 1.1, 1.45, 1.0));
    put(M.stone, boulderGeometry(1), at(F, 0.1, 1.3, 1.7, 0.2, 0.12, 0.06, 1.2, 0.62, 0.95));
    for (const [sx, sz, sc] of [[-2.4, 2.0, 0.6], [2.5, 1.6, 0.7], [-0.6, -0.2, 0.55], [1.6, 0.4, 0.5], [3.0, 3.0, 0.35], [-3.0, 3.2, 0.4]]) put(M.stone, boulder, at(F, sx, sc * 0.2, sz, sx * 2, 0, 0, sc, sc * 0.9, sc));
    put(M.dark, boxG(1.6, 1.35, 1.2), at(F, 0.02, 0.66, 1.85));
    put(M.earth, new THREE.CircleGeometry(2.6, 20).rotateX(-Math.PI / 2).scale(1, 1, 1.3), at(F, 0, 0.05, 4.3));
    const femur = (G) => { put(M.bone, new THREE.CylinderGeometry(0.025, 0.03, 0.38, 6).rotateZ(Math.PI / 2), G); for (const sx of [-0.2, 0.2]) put(M.bone, new THREE.SphereGeometry(0.045, 6, 5), at(G, sx, 0, 0)); };
    for (let k = 0; k < 7; k++) femur(at(F, (rand() - 0.5) * 3.4, 0.08, 3.2 + rand() * 2.4, rand() * 6));
    { const G = at(F, 1.3, 0.1, 4.6, 0.7); for (let k = 0; k < 5; k++) put(M.bone, new THREE.TorusGeometry(0.2 - k * 0.015, 0.016, 4, 10, Math.PI), at(G, 0, 0, k * 0.09 - 0.18, 0, 0, Math.PI / 2 + 0.3)); rod(G, M.bone, V(0, 0.02, -0.3), V(0, 0.02, 0.3), 0.02); }
    put(M.bone, new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.8, 1.5), at(F, -1.1, 0.1, 4.9, 2.2));
    circle(F, 0, -1.6, 4.1); circle(F, -1.3, 2.3, 0.9); circle(F, 1.35, 2.25, 0.9); circle(F, 0, 2.2, 0.8);
  }

  // ---- 指路石：刻紋立石、石堆、雙向路牌（石拱門／黑岩關） ----
  {
    const [x, z] = LANDMARKS.waystone.pos, roadDir = Math.atan2(9 - x, 1.5 - z) - Math.PI / 2;   // 刻紋面朝向碎石路
    const F = frameAt(x, z, 0);
    const stone = new THREE.CylinderGeometry(0.3, 0.42, 2.1, 4, 1).rotateY(Math.PI / 4).scale(1.3, 1, 0.75);
    put(M.stone, stone, at(F, 0, 1.0, 0, roadDir + Math.PI / 2, 0.04, 0.03));
    put(M.rune, new THREE.PlaneGeometry(0.56, 1.5), at(F, 0, 1.05, 0, roadDir + Math.PI / 2, 0.04, 0.03).multiply(T(0, 0, 0.2, 0, -0.029)));
    for (let k = 0; k < 6; k++) put(M.stone, pebble, at(F, 1.2, 0.12 + k * 0.17, 0.5, k * 1.3, 0, 0, 0.42 - k * 0.05, 0.3, 0.38 - k * 0.04));
    rod(F, M.wood, V(-1.0, 0, 0.6), V(-1.0, 2.5, 0.6), 0.06);
    const board = (target, label, y) => {
      const ang = Math.atan2(target[0] - (x - 1.0), target[1] - (z + 0.6)), ry = ang - Math.PI / 2;
      const G = at(F, -1.0, y, 0.6, ry).multiply(T(0.62, 0, 0));
      put(M.wood, boxG(1.24, 0.28, 0.05), G);
      put(new THREE.MeshStandardMaterial({ map: signTexture(label, 1), roughness: 0.9 }), new THREE.PlaneGeometry(1.2, 0.26), at(G, 0, 0, 0.027));
      put(new THREE.MeshStandardMaterial({ map: signTexture(label, -1), roughness: 0.9 }), new THREE.PlaneGeometry(1.2, 0.26), at(G, 0, 0, -0.027, Math.PI));
    };
    board(GOAL, '石拱門', 2.2);
    board([0, 140], '黑岩關', 1.85);
    circle(F, 0, 0, 0.8); circle(F, -1.0, 0.6, 0.3);
  }

  for (const [mat, list] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mat !== M.dark && mat !== M.ember; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  return {
    group: scene, counts: { bushes: bushes.length, shrubs: shrubs.length },
    update(t, ctx) {
      const storm = (ctx.stormAmt || 0) > 0.5;                        // 雨中營火只剩炭
      for (const f of flames) f.visible = !storm;
      M.ember.emissiveIntensity = (storm ? 0.5 : 1.3) + 0.3 * Math.sin(t * 5.3) * Math.sin(t * 2.1);
    }
  };
}
