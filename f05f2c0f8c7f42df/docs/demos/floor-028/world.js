// 第 028 層「狼之原」機制原型：一小片狼之原地形（草地／碎石路／溪水）、遺跡、遺跡哨營地、風旗與黑旗、雨與落雷。
// AI-assisted（Claude），human_curator: @clktease。全部為程序化幾何；PBR 石材貼圖以相對路徑共用 ../floor-001/textures/pbr/。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeVertices } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { noiseTexture, paintRock, pebbleGeometry } from './paint.js';
import { buildCamp } from './camp.js';
import { Q } from './quality.js';
import { buildTown } from './town.js';
import { inHall, hallHeight } from './boss-hall.js';
import { buildWindShrine, buildCairns, shrineLayout } from './shrine.js';

import { MAP_HALF, TOWN, ROAD, STREAM, ROAD_HALF_W, WATER_HALF_W, OUTCROPS, FOREST, POND, POND_LEVEL, GLADE, KILN, CAVE, OLD_TREE, TRAIL, TRAIL_HALF_W, POIS, LAMB_START, CABINS, forestK, distToPolyline, smooth, rawHeight, groundHeight, onBridge, bridges, bridgeDeckY, BRIDGE_LEN } from './terrain.js';
export { MAP_HALF, TOWN, ROAD, STREAM, ROAD_HALF_W, WATER_HALF_W, OUTCROPS, FOREST, POND, POND_LEVEL, GLADE, KILN, CAVE, OLD_TREE, TRAIL, TRAIL_HALF_W, POIS, LAMB_START, CABINS, forestK, distToPolyline, groundHeight, onBridge, bridges, bridgeDeckY, BRIDGE_LEN };
export const CAMP = [0, 98];          // 遺跡哨（南側出發點）
export const GOAL = [-2, -112];       // 北側半倒石拱門（終點）
// 風信祠【本計畫原創】：遺跡哨北方小丘上的主視覺地標（shrine.js），從出生點往北就看得到
export const SHRINE = [14, 64];
export const nearShrine = (x, z, pad = 0) => Math.hypot(x - SHRINE[0], z - SHRINE[1]) < 6.2 + pad;
// 主城黑岩關【本計畫原創】：在遺跡哨南方的山腳台地上（README §1 地形由南往北爬升、主城在南側山腳）。
// 城內地面整平在 y 高度；北牆中央是城門，城門外一段緩坡接回碎石路。
export function inTown(x, z) { return z > TOWN.z0 - 1 && z < TOWN.z1 && x > TOWN.x0 && x < TOWN.x1; }

// 三座遺跡石柱上的舊路標（原型目標，自選），與三座黑岩高點（落雷點）。
export const MARKERS = [
  { id: 1, pos: [-42, 50], name: '西坡斷柱' },
  { id: 2, pos: [40, -8], name: '溪畔雙柱' },
  { id: 3, pos: [-46, -60], name: '北丘殘門' }
];

const SHRINE_L = shrineLayout(SHRINE, groundHeight);   // 風信祠的台面與台階（站得上去）
const PADS = [];                                       // 黑岩關裡走得上去的階梯石台（buildTown 回填：旗桿座、轉移門）
const LEVELS = [];                                     // 多樓層建築（鐵爪聯隊本部）：依玩家目前的樓層回傳地板高度（buildTown 回填）
/** 第五階段：洞穴之類的獨立空間登記一個 { heightAt(x, z) → 高度|null } 進來（與本部的樓層同一套）。 */
export function registerLevel(L) { LEVELS.push(L); }
let CAVE_SURF = null;
/** 洞穴裡是石地（不吸氣味，同碎石路）。 */
export function setCaveSurface(fn) { CAVE_SURF = fn; }
export function heightAt(x, z) {
  if (inHall(x, z)) return hallHeight(x, z);          // 狼王的大廳（地圖外的要塞塔內部）
  const br = onBridge(x, z); if (br) return br.y;     // 溪上的橋：站在橋面上
  for (const L of LEVELS) { const h = L.heightAt(x, z); if (h != null) return h; }
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.tiers[0][0]) { let h = 0; for (const [r, top] of p.tiers) if (d < r) h = top; return p.y + h; }
  }
  return SHRINE_L.floorAt(x, z) ?? groundHeight(x, z);
}
/** 地形網格用：不含風信祠石台（石台與台階是自己的模型）。 */
const terrainAt = (x, z) => (inHall(x, z) ? hallHeight(x, z) : groundHeight(x, z));

/** 溪水水面高度（只在溪道附近有意義）。 */
export function waterLevelAt(x, z) {
  if (Math.hypot(x - POND[0], z - POND[1]) < 10) return pondLevel();
  const { i, t } = distToPolyline(x, z, STREAM);
  const [ax, az] = STREAM[i], [bx, bz] = STREAM[i + 1];
  return rawHeight(ax + (bx - ax) * t, az + (bz - az) * t) - 0.5;
}

/** 林內不種樹的地方：林間空地、水潭、小徑、炭窯、洞口前、老杉倒木。pad＝額外留空的半徑。 */
export function forestClear(x, z, pad = 0) {
  if (Math.hypot(x - GLADE.pos[0], z - GLADE.pos[1]) < GLADE.r - 3 + pad * 0.5) return false;
  if (Math.hypot(x - POND[0], z - POND[1]) < 11 + pad) return false;
  if (Math.hypot(x - KILN[0], z - KILN[1]) < 14 + pad) return false;
  if (Math.hypot(x - CAVE[0], z - CAVE[1]) < 16 + pad) return false;
  if (Math.abs(x - OLD_TREE[0]) < 13 + pad && Math.abs(z - OLD_TREE[1]) < 5 + pad) return false;
  if (z < -20 && distToPolyline(x, z, TRAIL).d < TRAIL_HALF_W + 0.6 + pad) return false;
  if (onBridge(x, z, 3 + pad)) return false;          // 林中木橋與兩端的引道
  if (CABINS.some((c) => Math.hypot(x - c.pos[0], z - c.pos[1]) < 10 + pad)) return false;   // 森林小木屋的空地
  return true;
}
/** 水潭水面高度（terrain.js 的 POND_LEVEL）。 */
export const pondLevel = () => POND_LEVEL;
const inPond = (x, z) => Math.hypot(x - POND[0], z - POND[1]) < 9.2 && groundHeight(x, z) < pondLevel() - 0.05;

/** 'water' | 'gravel' | 'grass'（溪水優先：碎石路涉水處算溪水）。 */
export function surfaceAt(x, z) {
  if (inTown(x, z) || inHall(x, z) || (CAVE_SURF && CAVE_SURF(x, z))) return 'gravel';   // 城內、大廳、洞穴的石地：不吸氣味（README §2）
  if (onBridge(x, z)) return 'gravel';                // 橋面：石／木，不吸氣味、不算涉水
  if (distToPolyline(x, z, STREAM).d < WATER_HALF_W || (x > 190 && inPond(x, z))) return 'water';
  if (distToPolyline(x, z, ROAD).d < ROAD_HALF_W) return 'gravel';
  return 'grass';
}

// ---------- 場景建造 ----------
export function buildWorld(scene, { pbrBase, maxAniso = 4 }) {
  const rand = mulberry(9028);
  const colliders = [];   // {x, z, r}
  const boxes = [];       // {x0, x1, z0, z1}（主城的牆與建築）
  const anim = [];        // (t, ctx) => void
  const worldTime = { value: 0 };
  let grass = null;
  const texLoader = new THREE.TextureLoader();
  const loadTex = (name, srgb) => {
    const tex = texLoader.load(`${pbrBase}${name}`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // --- 地形（頂點色分出三種地面） ---
  // 地形往南多延伸到主城背後的山（z 到 +310）
  // 第四階段起往東多延伸 140 m（針葉人狼森林與森林後的丘陵）
  const SIZE = MAP_HALF * 2 + 60, SEG = 230, SOUTH = 150, EAST = 140, SEGZ = Math.round(SEG * (SIZE + SOUTH) / SIZE), SEGX = Math.round(SEG * (SIZE + EAST) / SIZE);
  const tg = new THREE.PlaneGeometry(SIZE + EAST, SIZE + SOUTH, SEGX, SEGZ);
  tg.rotateX(-Math.PI / 2);
  tg.translate(EAST / 2, 0, SOUTH / 2);
  const pos = tg.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const roadOff = new Float32Array(pos.count);   // 到碎石路中線的有號距離（給著色器畫車轍與路中草）
  const cGrassA = new THREE.Color(0x4a6a2e), cGrassB = new THREE.Color(0x6e783a), cGrassC = new THREE.Color(0x36532a), cHeath = new THREE.Color(0x5a4448);
  const cGravel = new THREE.Color(0x8f8a76), cGravelDark = new THREE.Color(0x6b665e);
  const cBed = new THREE.Color(0x4a4537), cBank = new THREE.Color(0x5d5a3c), cTown = new THREE.Color(0x6a5c4a), cTownWet = new THREE.Color(0x4a4036), cTownDust = new THREE.Color(0x857864);
  const cLitter = new THREE.Color(0x4a3a26), cLitterDark = new THREE.Color(0x2e261b), cMoss = new THREE.Color(0x3b4a24), cDirt = new THREE.Color(0x6b5639);
  const tmp = new THREE.Color(), tmp2 = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, terrainAt(x, z));
    const n = noise2(x * 0.08, z * 0.08), n2 = noise2(x * 0.5 + 40, z * 0.5);
    const sd = distToPolyline(x, z, STREAM).d, rq = distToPolyline(x, z, ROAD), rd = rq.d;
    {
      const [ax, az] = ROAD[rq.i], [bx, bz] = ROAD[rq.i + 1];
      const side = Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)) || 1;
      roadOff[i] = rd >= 6 ? 6 : rd * side;   // 遠離路面一律 +6：路的延長線上左右號誌翻轉時，內插不會穿過 0 畫出假車轍（城內南北中線）
    }
    tmp.copy(cGrassA).lerp(cGrassB, smooth(0.35, 0.8, n)).lerp(cGrassC, smooth(0.55, 0.95, n2) * 0.5);
    tmp.lerp(cHeath, smooth(0.62, 0.9, noise2(x * 0.03 + 71, z * 0.03 - 13)) * 0.55);   // 石楠叢的紫褐色塊
    if (rd < ROAD_HALF_W + 0.7) {
      const g = tmp.clone().lerp(cGravel, 1 - smooth(ROAD_HALF_W - 0.5, ROAD_HALF_W + 0.7, rd));
      tmp.copy(g).lerp(cGravelDark, n2 * 0.35 * (rd < ROAD_HALF_W ? 1 : 0));
    }
    if (sd < 6.5) tmp.lerp(cBank, (1 - smooth(4, 6.5, sd)) * 0.7);
    // 城內：踩實的泥土地，牆腳偏暗
    const tw = smooth(TOWN.x1 + 1, TOWN.x1 - 1, Math.abs(x)) * smooth(TOWN.z0 - 1.5, TOWN.z0 + 0.5, z) * smooth(TOWN.z1 + 1, TOWN.z1 - 1, z);
    if (tw > 0) {
      const nd = noise2(x * 0.11 + 9, z * 0.11 - 4), nm = noise2(x * 0.35 - 20, z * 0.35 + 7);
      tmp.lerp(cTown, tw);
      tmp.lerp(cTownWet, tw * smooth(0.55, 0.85, nd) * 0.8).lerp(cTownDust, tw * smooth(0.6, 0.9, nm) * 0.5);
      tmp.lerp(cGrassC, tw * smooth(0.7, 0.95, noise2(x * 0.2 + 3, z * 0.2 + 50)) * 0.45);   // 牆腳與角落冒出的雜草
    }
    // 針葉林地：針葉落葉的褐色、苔蘚的暗綠斑塊；林間空地保留草色；小徑是踩實的泥土
    const fk = forestK(x, z);
    if (fk > 0) {
      const glade = 1 - smooth(GLADE.r - 5, GLADE.r + 2, Math.hypot(x - GLADE.pos[0], z - GLADE.pos[1]));
      tmp.lerp(tmp2.copy(cLitter).lerp(cMoss, smooth(0.45, 0.8, noise2(x * 0.06 + 31, z * 0.06 - 8))).lerp(cLitterDark, smooth(0.5, 0.9, n2) * 0.5), fk * (1 - glade * 0.85));
    }
    if (x > 0 && z < -20) { const td = distToPolyline(x, z, TRAIL).d; if (td < TRAIL_HALF_W + 0.8) tmp.lerp(cDirt, (1 - smooth(TRAIL_HALF_W - 0.4, TRAIL_HALF_W + 0.8, td)) * (0.75 + 0.25 * n2)); }
    if (sd < 4.2) tmp.lerp(cBed, 1 - smooth(2.5, 4.2, sd));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.setAttribute('aRoad', new THREE.BufferAttribute(roadOff, 1));
  tg.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  // 手繪地面：三個尺度的雜訊在世界座標上調變頂點色（大塊明暗、草叢斑駁、細碎顆粒），碎石路多一層卵石紋
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = 'attribute float aRoad;\nvarying float vRoad;\nvarying vec2 vGroundW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundW = position.xz;\nvRoad = aRoad;');
    sh.fragmentShader = 'varying float vRoad;\nvarying vec2 vGroundW;\nuniform sampler2D uNoise;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float n1 = texture2D(uNoise, vGroundW * 0.013).r;
        float n2 = texture2D(uNoise, vGroundW * 0.09).g;
        float n3 = texture2D(uNoise, vGroundW * 0.55).b;
        float grey = abs(diffuseColor.r - diffuseColor.g) + abs(diffuseColor.g - diffuseColor.b);
        float gravel = 1.0 - smoothstep(0.04, 0.12, grey);
        diffuseColor.rgb *= 0.74 + 0.42 * n1 + 0.28 * (n2 - 0.5) + mix(0.18, 0.5, gravel) * (n3 - 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.04, 0.8), smoothstep(0.6, 0.85, n2) * 0.35 * (1.0 - gravel));
        // 碎石路：兩道壓實偏濕的車轍、路中央一條稀疏的草、路緣被草吃進來（有號距離內插後取絕對值）
        float off = abs(vRoad);
        float onRoad = 1.0 - smoothstep(2.1, 2.7, off);
        float rut = (1.0 - smoothstep(0.1, 0.4, abs(off - 0.92 - (n2 - 0.5) * 0.25))) * onRoad;
        diffuseColor.rgb *= 1.0 - 0.3 * rut;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.92, 1.0), rut * 0.45);
        float crown = (1.0 - smoothstep(0.12, 0.42, off)) * smoothstep(0.42, 0.7, n3 * 0.6 + n2 * 0.6) * onRoad;
        float edge = smoothstep(1.55, 2.3, off + (n3 - 0.5) * 0.9 + (n2 - 0.5) * 0.6) * onRoad;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.34, 0.13) * (0.8 + 0.5 * n3), max(crown * 0.6, edge * 0.55));
      }`);
  };
  const terrain = new THREE.Mesh(tg, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // --- 碎石路上的碎石（InstancedMesh） ---
  {
    // 圓滑的卵石（不再是平面多面體），岩紋＋少量苔，顏色偏灰褐不一
    const geo = pebbleGeometry(1, 7, 0.28, 0.5); geo.scale(0.12, 0.12, 0.12);
    const mat = paintRock(new THREE.MeshStandardMaterial({ color: 0xb2aa9b, roughness: 0.85 }), { scale: 2.5, moss: 0.3, mossFrom: 0.75, wet: 0.2 });
    const COUNT = 7000;
    const im = new THREE.InstancedMesh(geo, mat, COUNT);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const c = new THREE.Color();
    let k = 0;
    for (let i = 0; i < ROAD.length - 1 && k < COUNT; i++) {
      const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1];
      const len = Math.hypot(bx - ax, bz - az), per = Math.floor(len * 6);
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let j = 0; j < per && k < COUNT; j++) {
        const t = rand(), off = (rand() * 2 - 1) * (ROAD_HALF_W - 0.2);
        const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
        if (surfaceAt(x, z) !== 'gravel' || onBridge(x, z, 0.8)) continue;   // 橋面是鋪石，不撒碎石
        if (Math.abs(Math.abs(off) - 0.92) < 0.3 && rand() < 0.88) continue;   // 車轍裡少碎石
        p.set(x, heightAt(x, z) + 0.02, z);
        q.setFromEuler(new THREE.Euler(rand() * 0.6, rand() * 6.28, rand() * 0.6));
        const sc = 0.4 + rand() * rand() * 1.8; s.set(sc * (0.75 + rand() * 0.5), sc * (0.7 + rand() * 0.6), sc * (0.75 + rand() * 0.5));
        im.setMatrixAt(k, m4.compose(p, q, s));
        im.setColorAt(k, c.setHSL(0.06 + rand() * 0.07, 0.03 + rand() * 0.08, 0.38 + rand() * 0.28, THREE.SRGBColorSpace));
        k++;
      }
    }
    im.count = k;
    im.receiveShadow = true;
    scene.add(im);
  }

  // --- 溪水（沿溪道的帶狀水面） ---
  const waterUniforms = { uTime: { value: 0 } };
  {
    const half = WATER_HALF_W + 1.4;
    const verts = [], uvs = [], idx = [];
    let along = 0;
    const samples = [];
    for (let i = 0; i < STREAM.length - 1; i++) {
      const [ax, az] = STREAM[i], [bx, bz] = STREAM[i + 1];
      const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 2);
      for (let j = 0; j < n; j++) samples.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
    }
    samples.push(STREAM[STREAM.length - 1]);
    for (let i = 0; i < samples.length; i++) {
      const [x, z] = samples[i];
      const [px, pz] = samples[Math.max(0, i - 1)], [qx, qz] = samples[Math.min(samples.length - 1, i + 1)];
      const tx = qx - px, tz = qz - pz, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      if (i > 0) along += Math.hypot(x - samples[i - 1][0], z - samples[i - 1][1]);
      const y = rawHeight(x, z) - 0.5;
      verts.push(x + nx * half, y, z + nz * half, x - nx * half, y, z - nz * half);
      uvs.push(0, along / 8, 1, along / 8);
      if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.8, envMapIntensity: 1.3 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = waterUniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlowUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlowUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlowUv;\nuniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 fu = vFlowUv * vec2(6.0, 9.0) + vec2(0.0, -uTime * 0.9);
          float w1 = sin(fu.y * 2.3 + sin(fu.x * 3.7 + fu.y * 0.7) * 2.1);
          float w2 = sin(fu.x * 5.7 - fu.y * 1.3 + uTime * 1.3) * sin(fu.y * 1.1 + fu.x * 2.0);
          normal = normalize(normal + vec3(w2 * 0.06, 0.0, w1 * 0.05));`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float edge = smoothstep(0.42, 0.5, abs(vFlowUv.x - 0.5));
          float foam = smoothstep(0.93, 1.0, sin(fu.y * 1.7 + sin(fu.x * 6.0) * 1.5) * 0.5 + 0.5) * 0.08;
          float lanes = sin(vFlowUv.x * 38.0 + sin(fu.y * 0.7 + vFlowUv.x * 5.0) * 2.6) * 0.5 + 0.5;
          float pulse = sin(fu.y * 2.6 - uTime * 2.2 + vFlowUv.x * 9.0) * 0.5 + 0.5;
          float streak = smoothstep(0.82, 1.0, lanes) * pulse * (1.0 - edge);
          gl_FragColor.rgb += vec3(0.85, 0.92, 0.95) * (foam + edge * 0.10 + streak * 0.09);`);
    };
    const water = new THREE.Mesh(g, mat);
    water.receiveShadow = true;
    scene.add(water);
    // （原本碎石路過溪處的涉水踏石，2026-12 改成石拱橋：bridges.js）
  }

  // --- 草（InstancedMesh；草浪著色器：順著遊戲內風向一波波推進，浪峰的葉尖反白） ---
  const grassUniforms = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 1) }, uAmp: { value: 0.22 },
    uWavePhase: { value: 0 }, uSheen: { value: new THREE.Color(0xdfe6c8) }, uStorm: { value: 0 }
  };
  {
    const blade = [];
    const BH = 0.72;
    for (let b = 0; b < 3; b++) {
      const a = b * Math.PI / 3 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
      const ox = (b - 1) * 0.07, oz = ((b * 7) % 3 - 1) * 0.06;
      const segs = 4;
      for (let s = 0; s < segs; s++) {
        const y0 = s / segs * BH, y1 = (s + 1) / segs * BH;
        const w0 = 0.055 * (1 - s / segs), w1 = 0.055 * (1 - (s + 1) / segs);
        const bend0 = (s / segs) ** 2 * 0.16, bend1 = ((s + 1) / segs) ** 2 * 0.16;
        const P = (w, y, bend) => [ox + ca * w - sa * bend, y, oz + sa * w + ca * bend];
        const p00 = P(-w0, y0, bend0), p01 = P(w0, y0, bend0), p10 = P(-w1, y1, bend1), p11 = P(w1, y1, bend1);
        blade.push(...p00, ...p01, ...p10, ...p01, ...p11, ...p10);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
    const nrm = new Float32Array(blade.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, grassUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;\nuniform float uAmp;\nuniform float uWavePhase;\nvarying float vTip;\nvarying float vWave;')
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          float hh = clamp(position.y / 0.72, 0.0, 1.0);
          vTip = hh;
          vec2 wdir = normalize(uWind + vec2(1e-4));
          vec2 wside = vec2(-wdir.y, wdir.x);
          // wave bands travel downwind; they bend slightly so the fronts are not straight lines
          float along = dot(mvPosition.xz, wdir);
          float across = dot(mvPosition.xz, wside);
          float band = along * 0.085 - uWavePhase + sin(across * 0.045 + along * 0.01) * 1.4;
          float wave = pow(0.5 + 0.5 * sin(band), 3.0);
          float flutter = 0.18 * sin(uTime * 7.0 + mvPosition.x * 1.7 + mvPosition.z * 1.3);
          float gust = 0.35 + 0.25 * sin(uTime * 2.1 + across * 0.2) + 1.25 * wave + flutter * hh;
          vWave = wave;
          mvPosition.xz += wdir * gust * hh * hh * uAmp;
          mvPosition.y -= gust * hh * hh * uAmp * 0.32;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTip;\nvarying float vWave;\nuniform vec3 uSheen;\nuniform float uStorm;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.08, vTip);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uSheen * mix(1.0, 0.55, uStorm), vWave * vTip * vTip * 0.42);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.15, 1.0, 0.1, 0.0)).xyz);'); // 草葉正反面都用朝上的法線，避免背面全黑
    };
    // 成簇分佈（參考第 41 層的手繪密度）：先撒「草叢中心」，每叢 6–24 片葉往外張開；
    // 大尺度雜訊決定哪裡是茂密草甸、哪裡是短草皮。顏色依地勢：溪邊濕地翠綠、坡地黃綠、高處乾草金黃，每叢一個色調
    const COUNT = Math.round(140000 * Q.grass), CLUMPED = Math.round(76000 * Q.grass);   // 低畫質約 35%   // 成簇的高草叢＋均勻鋪底的短草
    const im = new THREE.InstancedMesh(geo, mat, COUNT);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const c = new THREE.Color(), cLush = new THREE.Color(), cDry = new THREE.Color(), cMid = new THREE.Color();
    cLush.setHSL(0.27, 0.55, 0.3, THREE.SRGBColorSpace); cMid.setHSL(0.2, 0.55, 0.36, THREE.SRGBColorSpace); cDry.setHSL(0.125, 0.6, 0.43, THREE.SRGBColorSpace);
    const okBlade = (x, z) => surfaceAt(x, z) === 'grass' && distToPolyline(x, z, STREAM).d >= WATER_HALF_W + 0.8
      && Math.hypot(x - CAMP[0], z - CAMP[1]) >= 7 && !nearShrine(x, z, -0.3);
    let k = 0, tries = 0;
    while (k < CLUMPED && tries < COUNT * 4) {
      tries++;
      const x0 = (rand() * 2 - 1) * (MAP_HALF + 8), z0 = (rand() * 2 - 1) * (MAP_HALF + 8);
      if (!okBlade(x0, z0)) continue;
      const dens = noise2(x0 * 0.045 + 11, z0 * 0.045 - 7);
      if (rand() > 0.45 + dens * 0.9) continue;
      const roadD = distToPolyline(x0, z0, ROAD).d, sd = distToPolyline(x0, z0, STREAM).d;
      const n = 6 + Math.floor(rand() * (8 + 16 * dens)), rad = 0.25 + rand() * (0.5 + 0.7 * dens);
      const tall = (0.7 + rand() * 0.45 + dens * 0.45) * (0.55 + 0.45 * Math.min(1, (roadD - ROAD_HALF_W) / 4));
      const wet = 1 - smooth(5, 16, sd), dry = smooth(0.45, 0.85, noise2(x0 * 0.02 - 40, z0 * 0.02 + 9) * 0.6 + Math.max(0, heightAt(x0, z0) - 2) * 0.05);
      const base = c.copy(cMid).lerp(cDry, dry * 0.85).lerp(cLush, wet * 0.8).clone();
      const hj = (rand() - 0.5) * 0.06;
      for (let j = 0; j < n && k < CLUMPED; j++) {
        const a = rand() * 6.283, r = rad * Math.sqrt(rand());
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (!okBlade(x, z)) continue;
        p.set(x, heightAt(x, z) - 0.03, z);
        const tilt = 0.08 + 0.28 * r / (rad + 0.01);                 // 外圈的葉往外張開
        q.setFromEuler(e.set(Math.sin(a) * tilt, rand() * 6.283, -Math.cos(a) * tilt, 'XZY'));
        const sc = tall * (0.75 + rand() * 0.45) * (1 - 0.35 * r / (rad + 0.01));
        s.set(0.9 + rand() * 0.4, sc * (0.85 + rand() * 0.4), 0.9 + rand() * 0.4);
        im.setMatrixAt(k, m4.compose(p, q, s));
        const hsl = {}; base.getHSL(hsl);
        im.setColorAt(k, c.setHSL(hsl.h + hj + (rand() - 0.5) * 0.025, hsl.s * (0.85 + rand() * 0.3), hsl.l * (0.85 + rand() * 0.3)));
        k++;
      }
    }
    // 鋪底：均勻撒短草，補滿草叢之間的地面
    tries = 0;
    while (k < COUNT && tries < COUNT * 3) {
      tries++;
      const x = (rand() * 2 - 1) * (MAP_HALF + 8), z = (rand() * 2 - 1) * (MAP_HALF + 8);
      if (!okBlade(x, z)) continue;
      const sd = distToPolyline(x, z, STREAM).d, wet = 1 - smooth(5, 16, sd);
      const dry = smooth(0.45, 0.85, noise2(x * 0.02 - 40, z * 0.02 + 9) * 0.6 + Math.max(0, heightAt(x, z) - 2) * 0.05);
      c.copy(cMid).lerp(cDry, dry * 0.7).lerp(cLush, wet * 0.8);
      const hsl = {}; c.getHSL(hsl);
      p.set(x, heightAt(x, z) - 0.03, z);
      q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6.283, (rand() - 0.5) * 0.3));
      const sc = 0.55 + rand() * 0.45; s.set(1, sc, 1);
      im.setMatrixAt(k, m4.compose(p, q, s));
      im.setColorAt(k, c.setHSL(hsl.h + (rand() - 0.5) * 0.03, hsl.s * (0.8 + rand() * 0.3), hsl.l * (0.8 + rand() * 0.25)));
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    im.frustumCulled = false;
    scene.add(im); grass = im;
  }

  // --- 石材（共用 PBR：castle_stone） ---
  const stoneMat = new THREE.MeshStandardMaterial({
    map: loadTex('castle_stone_diff.webp', true),
    normalMap: loadTex('castle_stone_nor.webp', false),
    roughnessMap: loadTex('castle_stone_rough.webp', false),
    color: 0xb9b2a4, roughness: 1
  });
  const rockMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x4a4846, roughness: 0.82, metalness: 0.05 }), { scale: 0.18, moss: 0.9 });

  function pillar(x, z, h, broken = 0, r = 0.55) {
    const g = new THREE.CylinderGeometry(r * 0.92, r, h, 8, Math.max(1, Math.round(h / 0.6)));
    const pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i);
      if (broken && y > h / 2 - 0.01) pp.setY(i, y - broken * (0.5 + 0.5 * Math.sin(pp.getX(i) * 9 + pp.getZ(i) * 5)));
      const ring = Math.round((y + h / 2) / 0.6);
      const sc = 1 + ((ring % 2) ? 0.04 : -0.02);
      pp.setX(i, pp.getX(i) * sc); pp.setZ(i, pp.getZ(i) * sc);
    }
    g.computeVertexNormals();
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h / 2);
    const m = new THREE.Mesh(g, stoneMat);
    m.position.set(x, heightAt(x, z) + h / 2 - 0.15, z);
    m.rotation.set((rand() - 0.5) * 0.06, rand() * 6, (rand() - 0.5) * 0.06);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    colliders.push({ x, z, r: r + 0.35 });
    return m;
  }
  function block(x, y, z, sx, sy, sz, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(sx, sy, sz, 2, 1, 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(sx, sz) / 2, uv.getY(i) * sy / 2);
    const m = new THREE.Mesh(g, stoneMat);
    m.position.set(x, y, z); m.rotation.set(0, ry, rz);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // 北側半倒石拱門（終點）
  {
    const [gx, gz] = GOAL;
    const base = heightAt(gx, gz);
    pillar(gx - 3.2, gz, 6.2, 0, 0.75);
    pillar(gx + 3.2, gz, 4.1, 1.2, 0.75);
    const arch = new THREE.TorusGeometry(3.2, 0.55, 6, 10, Math.PI * 0.62);
    const am = new THREE.Mesh(arch, stoneMat);
    am.position.set(gx, base + 6.0, gz); am.rotation.z = Math.PI * 0.38;
    am.castShadow = true; scene.add(am);
    block(gx + 5.2, base + 0.35, gz + 2.0, 2.2, 0.7, 1.1, 0.4, 0.1);
    block(gx + 4.2, base + 0.3, gz - 1.6, 1.6, 0.6, 1.0, 1.2, -0.08);
  }
  // 中央遺跡群（原作的石造遺跡意象：半倒石柱）
  [[18, 30, 5.5, 0], [24, 33, 3.2, 1.0], [21, 38, 4.4, 0.6], [-22, -24, 4.8, 0.8], [-18, -30, 2.6, 0.9], [70, 6, 3.8, 0.7], [-84, 56, 4.2, 0.5]]
    .forEach(([x, z, h, b]) => pillar(x, z, h, b));
  block(22, heightAt(22, 35) + 0.3, 35, 3.6, 0.6, 1.0, 0.6, 0.05);
  block(-20, heightAt(-20, -27) + 0.3, -27, 2.8, 0.55, 0.9, 1.9, 0.0);

  // 三座舊路標石柱（原型目標）＋刻痕發光片
  const markerObjs = MARKERS.map((mk) => {
    const [x, z] = mk.pos;
    const p = pillar(x, z, 3.6, 0.35, 0.62);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.85, depthWrite: false });
    const glyph = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, 6), glowMat);
    glyph.position.set(x, heightAt(x, z) + 2.2, z + 0.66);
    scene.add(glyph);
    const glyph2 = glyph.clone(); glyph2.position.z = z - 0.66; glyph2.rotation.y = Math.PI; scene.add(glyph2);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.25, depthWrite: false }));
    beacon.position.set(x, heightAt(x, z) + 7.5, z); scene.add(beacon);
    return { ...mk, pillar: p, glowMat, beacon, done: false };
  });

  // --- 黑岩高點（落雷點） ---
  // 黑岩：六角柱狀節理的岩塊（角度往 6 個面收斂）、一層層的斷階、雜訊裂面；三平面岩紋與頂面苔蘚
  function cragGeometry(seed, R = 3.2) {
    // 黑岩：脊狀噪聲讓輪廓破碎、水平層理切出岩棚、垂直節理刻出裂溝
    const base = new THREE.IcosahedronGeometry(1, 5);
    base.deleteAttribute('normal'); base.deleteAttribute('uv');
    const g = mergeVertices(base);
    const pp = g.attributes.position, v = new THREE.Vector3();
    const ridge = (x, y) => 1 - Math.abs(noise2(x, y));
    for (let i = 0; i < pp.count; i++) {
      v.fromBufferAttribute(pp, i);
      const a = Math.atan2(v.z, v.x);
      let k = 0.78 + 0.34 * ridge(v.x * 1.3 + seed, v.z * 1.3 + v.y * 1.1) + 0.12 * noise2(v.x * 4.2 + seed, v.y * 4.2 - v.z);
      const groove = Math.pow(1 - Math.abs(Math.sin(a * 4.5 + noise2(v.y * 2, seed) * 1.5)), 10);
      k *= 1 - 0.12 * groove;
      let y = v.y;
      if (y > -0.2) {
        const t = (y + 0.2) * 3.2, f = t - Math.floor(t);
        const ledge = Math.floor(t) + Math.min(1, f * 1.6);   // 每層上緣平台、下緣陡壁
        y = ledge / 3.2 - 0.2;
        k *= 1 - 0.07 * (1 - Math.min(1, f * 1.6));
      }
      const sx = 1.08 + 0.12 * Math.sin(seed), sz = 0.9;
      pp.setXYZ(i, v.x * k * R * sx, (y > 0 ? y * 1.25 + 0.15 * noise2(v.x * 2 + seed, v.z * 2) : y * 0.5) * R, v.z * k * R * sz);
    }
    g.computeVertexNormals();
    return g;
  }
  const strikePoints = OUTCROPS.map((o, oi) => {
    const [x, z] = o.pos;
    const g = cragGeometry(oi * 3.7);
    const m = new THREE.Mesh(g, rockMat);
    const top = heightAt(x, z);
    m.position.set(x, top + 0.6, z); m.rotation.y = rand() * 6;
    m.castShadow = m.receiveShadow = true; scene.add(m);
    for (let i = 0; i < 5; i++) {
      const sg = pebbleGeometry(3, oi * 10 + i, 0.3, 0.75);
      const sm = new THREE.Mesh(sg, rockMat);
      const a = rand() * 6.28, d = 3.8 + rand() * 2.4, sc = 0.6 + rand() * 0.9;
      sm.scale.set(sc * 1.2, sc, sc);
      sm.position.set(x + Math.cos(a) * d, heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d) + 0.15 * sc, z + Math.sin(a) * d);
      sm.rotation.set(rand() * 0.4, rand() * 6, rand() * 0.4); sm.castShadow = sm.receiveShadow = true; scene.add(sm);
    }
    colliders.push({ x, z, r: 4.2 });
    return { x, z, y: top + 7.6 };
  });

  // （針葉林、黑岩崖壁、玄武岩柱、溪中石、雲幕與雨幕在 scenery.js）

  // --- 遺跡哨營地（細節版在 camp.js）：綁繩橫木的木柵、垂墜帆布帳篷、石圈營火、鐵旗桿與旗面 ---
  const camp = buildCamp(scene, { center: CAMP, colliders, anim, rand, uTime: worldTime });

  // --- 主城黑岩關（town.js） ---
  const town = buildTown(scene, { town: TOWN, colliders, boxes, anim, rand, uTime: worldTime });
  PADS.push(...town.pads); LEVELS.push(...town.levels);

  // --- 風信祠（主視覺地標）與碎石路兩側的路標石堆（shrine.js） ---
  const shrine = buildWindShrine(scene, { center: SHRINE, heightAt: groundHeight, colliders, anim, rand, uTime: worldTime });
  {
    const spots = [];
    let acc = 0, side = 1;
    for (let i = 0; i < ROAD.length - 1; i++) {
      const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], len = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let d = 0; d < len; d += 1) {
        if ((acc += 1) < 21) continue;
        const x = ax + (bx - ax) * d / len + nx * side * (ROAD_HALF_W + 1.1), z = az + (bz - az) * d / len + nz * side * (ROAD_HALF_W + 1.1);
        if (z > 118 || Math.hypot(x - CAMP[0], z - CAMP[1]) < 12 || Math.hypot(x - GOAL[0], z - GOAL[1]) < 7 || z < -118) continue;
        if (distToPolyline(x, z, STREAM).d < WATER_HALF_W + 2.5 || nearShrine(x, z, 1)) continue;
        spots.push([x, z]); colliders.push({ x, z, r: 0.45 }); acc = 0; side = -side;
      }
    }
    buildCairns(scene, { spots, heightAt, rand, anim });
  }

  // --- 遠山（雪頂、越高越被空氣染藍；顏色已預先混入天際霧色，不再吃場景霧） ---
  {
    const g = new THREE.CylinderGeometry(430, 470, 90, 180, 12, true);
    const pp = g.attributes.position;
    const colr = new Float32Array(pp.count * 3);
    const cBase = new THREE.Color(0x4f6684), cTop = new THREE.Color(0x8299b8), cSnow = new THREE.Color(0xf0f3f8), cc = new THREE.Color();
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), a = Math.atan2(z, x);
      const v = (y + 45) / 90;
      const ridge = 1 - Math.abs(noise2(a * 9 + 3, 1.7) * 2 - 1);
      const peak = 26 * noise2(a * 4 + 10, 3) + 22 * ridge * ridge + 10 * noise2(a * 23 - 4, 7) + (a < -1 && a > -2.2 ? 16 : 0);
      const top = 50 + peak;
      // 山形：越往上越收窄，表面加細碎起伏
      pp.setY(i, -45 + v * top + (v > 0.05 && v < 0.98 ? 3 * noise2(a * 60, v * 9) : 0));
      const k = 1 - v * 0.04 + 0.01 * noise2(a * 40, v * 5);
      pp.setX(i, x * k); pp.setZ(i, z * k);
      const sn = smooth(0.6, 0.78, v + 0.1 * noise2(a * 40, v * 8)) * smooth(22, 45, peak);
      cc.copy(cBase).lerp(cTop, v).lerp(cSnow, sn);
      colr[i * 3] = cc.r; colr[i * 3 + 1] = cc.g; colr[i * 3 + 2] = cc.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    g.computeVertexNormals();
    // 固定比例的空氣透視：吃場景霧的顏色，但不照距離（距離早已超過霧的遠端）
    const haze = { value: 0.42 };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uHaze = haze;
      sh.fragmentShader = 'uniform float uHaze;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, uHaze);\n#endif');
    };
    const m = new THREE.Mesh(g, mat);
    m.position.y = 20; scene.add(m);
    anim.push((t, ctx) => { haze.value = 0.42 + 0.58 * Math.max(ctx.stormAmt || 0, (ctx.build || 0) * 0.5); });
  }

  // --- 雨（LineSegments，暴風雨時顯示，隨風傾斜） ---
  const rain = {};
  {
    const N = 4200;
    const arr = new Float32Array(N * 6);
    const seeds = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { seeds[i * 3] = (rand() - 0.5) * 60; seeds[i * 3 + 1] = rand() * 30; seeds[i * 3 + 2] = (rand() - 0.5) * 60; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xc8d4de, transparent: true, opacity: 0, depthWrite: false });
    const lines = new THREE.LineSegments(g, mat);
    lines.frustumCulled = false;
    scene.add(lines);
    Object.assign(rain, { N, arr, seeds, g, mat, lines });
  }

  // --- 落雷：預警白光柱 + 閃電折線 ---
  const bolt = {};
  {
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const warnDisc = new THREE.Mesh(new THREE.RingGeometry(0.3, 5, 32), warnMat); warnDisc.rotation.x = -Math.PI / 2; scene.add(warnDisc);
    const warnBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 40, 12, 1, true), warnMat.clone()); scene.add(warnBeam);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    const boltLine = new THREE.Line(boltGeo, new THREE.LineBasicMaterial({ color: 0xf2f6ff, transparent: true, opacity: 0 }));
    boltLine.frustumCulled = false; scene.add(boltLine);
    Object.assign(bolt, { warnMat, warnDisc, warnBeam, boltGeo, boltLine });
  }

  function update(t, ctx) {
    worldTime.value = t;
    grassUniforms.uTime.value = t;
    waterUniforms.uTime.value = t;
    const [fx, fz] = ctx.windFrom;              // 風的來向；草往下風（反方向）倒
    const amp = (0.16 + 0.05 * ctx.windSpeed / 9) * (1 + ctx.stormAmt * 1.6);
    // 風向預報換向時，草浪方向在幾秒內轉過去（不瞬間跳）
    const w = grassUniforms.uWind.value, k = Math.min(1, ctx.dt * 0.8);
    w.set(w.x + (-fx - w.x) * k, w.y + (-fz - w.y) * k);
    if (w.lengthSq() < 1e-4) w.set(-fx, -fz);
    w.normalize();
    grassUniforms.uAmp.value = amp;
    grassUniforms.uWavePhase.value += ctx.dt * (0.9 + ctx.windSpeed * 0.16);   // 風越大浪推得越快
    grassUniforms.uStorm.value = ctx.stormAmt;
    anim.forEach((fn) => fn(t, ctx));
    updateFlag(camp.windFlag, t, ctx, 1);
    // 黑旗：預警／暴風雨時升起
    const want = ctx.stormPhase === 'clear' ? 0 : 1;
    camp.blackFlagHoist += (want - camp.blackFlagHoist) * Math.min(1, ctx.dt * 0.8);
    camp.blackFlag.anchorY = camp.blackFlagPole.y + 0.9 + camp.blackFlagHoist * (camp.blackFlagPole.h - 1.9);
    updateFlag(camp.blackFlag, t, ctx, 1);
    town.windFlags.forEach((f) => updateFlag(f, t, ctx));
    for (const b of town.blackFlags) {
      b.hoist += (want - b.hoist) * Math.min(1, ctx.dt * 0.8);
      b.flag.anchorY = b.pole.y + b.lo + b.hoist * (b.hi - b.lo);
      updateFlag(b.flag, t, ctx);
    }
    markerObjs.forEach((m, i) => {
      m.glowMat.opacity = m.done ? 0.12 : 0.6 + 0.35 * Math.sin(t * 3 + i);
      m.glowMat.color.set(m.done ? 0x557788 : 0x9fe6ff);
      m.beacon.visible = !m.done;
    });
    // 雨
    rain.mat.opacity = 0.55 * ctx.stormAmt;
    rain.lines.visible = ctx.stormAmt > 0.01 && !ctx.indoor;
    if (rain.lines.visible) {
      const { N, arr, seeds } = rain;
      const cx = ctx.camPos.x, cy = ctx.camPos.y, cz = ctx.camPos.z;
      const slant = 0.35 + 0.25 * ctx.windSpeed / 9;
      for (let i = 0; i < N; i++) {
        const fall = (seeds[i * 3 + 1] - t * 24) % 30;
        const y = cy - 8 + ((fall + 30) % 30);
        const x = cx + seeds[i * 3] - fx * slant * (y - cy), z = cz + seeds[i * 3 + 2] - fz * slant * (y - cy);
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - fx * 0.5 * slant; arr[i * 6 + 4] = y - 0.75; arr[i * 6 + 5] = z - fz * 0.5 * slant;
      }
      rain.g.attributes.position.needsUpdate = true;
    }
  }

  function showStrikeWarning(x, z, k) {
    const y = heightAt(x, z);
    bolt.warnDisc.position.set(x, y + 0.08, z);
    bolt.warnBeam.position.set(x, y + 20, z);
    const o = k > 0 ? 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(k * 30)) : 0;
    bolt.warnMat.opacity = o;
    bolt.warnBeam.material.opacity = o * 0.35;
  }
  function showBolt(x, z, amt) {
    const p = bolt.boltGeo.attributes.position;
    const y0 = heightAt(x, z);
    let bx = x, bz = z;
    for (let i = 0; i < 24; i++) {
      const y = y0 + (1 - i / 23) * 70;
      p.setXYZ(23 - i, bx, y, bz);
      bx = x + (Math.random() - 0.5) * 4 * (1 - i / 23); bz = z + (Math.random() - 0.5) * 4 * (1 - i / 23);
    }
    p.setXYZ(0, x, y0 + 70, z); p.setXYZ(23, x, y0, z);
    p.needsUpdate = true;
    bolt.boltLine.material.opacity = amt;
  }

  return { terrain, grass, colliders, boxes, town, markers: markerObjs, strikePoints, camp, update, showStrikeWarning, showBolt, stoneMat };
}

// ---------- 旗面（每幀更新頂點：旗面指向下風） ----------
function updateFlag(flag, t, ctx) {
  if (ctx.lazy && (flag.lagN = (flag.lagN || 0) + 1) % 2 && Math.hypot(flag.mesh.matrixWorld.elements[12] - ctx.camPos.x, flag.mesh.matrixWorld.elements[14] - ctx.camPos.z) > 40) return;   // 外殼裡的手機：遠處的旗面隔一格才動
  const { mesh, base, w } = flag;
  const [fx, fz] = ctx.windFrom;
  // 旗面沿下風方向伸展：旋轉 Y 讓 +X 指向下風（-windFrom）。
  mesh.rotation.y = Math.atan2(fz, -fx);
  mesh.position.y = flag.anchorY;
  const p = mesh.geometry.attributes.position;
  const amp = 0.12 + 0.1 * ctx.windSpeed / 9 + ctx.stormAmt * 0.18;
  for (let i = 0; i < p.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const k = x / w;
    p.setXYZ(i, x * (1 - 0.04 * k), y - k * k * 0.12 * (1 - ctx.windSpeed / 12), Math.sin(x * 3.2 - t * (6 + ctx.windSpeed)) * amp * k + Math.sin(y * 4 + t * 4) * 0.03 * k);
  }
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// ---------- 小工具 ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
