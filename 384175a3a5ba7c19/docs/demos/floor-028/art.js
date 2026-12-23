// 第 028 層「狼之原」機制原型：美術層——北境高原黃昏的天空、遠景樹林與山、草原細節（花、蕨、石、倒木、樹樁），
// 以及遺跡哨與石拱門的佈景（殘破石像、刻符石碑、石柱斷鼓、軍旗、火盆）。
// AI-assisted（Claude），human_curator: @clktease。
// 大量小物件一律 InstancedMesh；所有貼圖都由 paint.js 在執行時畫出，不放圖片檔。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries, mergeVertices } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, surfaceAt, distToPolyline, noise2, MAP_HALF, ROAD, STREAM, GOAL, CAMP, OUTCROPS, MARKERS, WATER_HALF_W, TOWN, nearShrine, SHRINE } from './world.js';
import {
  noiseTexture, barkTexture, ringTexture, treelineTexture, flowerAtlas, fernTexture, bannerTexture, runeTexture, paintRock
} from './paint.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 舊天穹（共用天空載入前或不支援 WebGL2 時的備援）的固定太陽：黃昏時太陽的方向（正西略偏南、仰角約 14°；-Z 是北）：主光、天空與霧色共用。 */
export const SUN_DIR = new THREE.Vector3(-0.95, 0.34, 0.12).normalize();   // 西斜約 19°：金色時段，影子長但不壓暗整片地

// ---------------- 天空 ----------------
export function buildSky(scene) {
  const uniforms = { uSun: { value: SUN_DIR.clone() }, uStorm: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noiseTexture() } };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 uSun; uniform float uStorm; uniform float uTime; uniform sampler2D uNoise;
      varying vec3 vDir;
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * texture2D(uNoise, p).r; p = p * 2.03 + vec2(0.17, 0.31); a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 sunH = normalize(vec3(uSun.x, 0.0, uSun.z));
        float toward = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), sunH), 0.0);
        float sunDot = max(dot(d, uSun), 0.0);
        vec3 zen = vec3(0.045, 0.16, 0.50);
        vec3 mid = vec3(0.17, 0.38, 0.78);
        vec3 hor = vec3(0.50, 0.64, 0.84);
        vec3 warm = vec3(1.18, 0.80, 0.52);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, zen, smoothstep(0.18, 0.8, h));
        col = mix(col, warm, (1.0 - smoothstep(-0.02, 0.32, h)) * pow(toward, 2.5) * 0.9);
        col += vec3(1.0, 0.62, 0.32) * pow(sunDot, 12.0) * 0.55 + vec3(1.4, 1.05, 0.7) * pow(sunDot, 900.0) * 8.0;
        // painted stratus bands: lit gold underneath on the sun side, violet away from it
        vec2 cp = d.xz / (max(h, 0.0) + 0.18);
        float n = fbm(cp * vec2(0.05, 0.16) + vec2(uTime * 0.0015, 0.0));
        float n2 = fbm(cp * vec2(0.11, 0.3) - vec2(uTime * 0.002, 0.0));
        float cl = smoothstep(0.52, 0.74, n * 0.75 + n2 * 0.35) * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.45, 0.85, h));
        vec3 cloudShade = vec3(0.56, 0.62, 0.78);
        vec3 cloudLit = mix(vec3(1.05, 1.0, 0.98), vec3(1.4, 1.0, 0.7), pow(toward, 2.0));
        vec3 cloudCol = mix(cloudShade, cloudLit, clamp(0.25 + pow(toward, 1.5) * 0.9 - n2 * 0.4, 0.0, 1.0));
        col = mix(col, cloudCol, cl * 0.85);
        // below the horizon: the plateau haze
        col = mix(col, hor * 0.8, smoothstep(0.0, -0.08, h));
        vec3 storm = mix(vec3(0.20, 0.22, 0.26), vec3(0.34, 0.36, 0.40), smoothstep(-0.1, 0.4, h));
        col = mix(col, storm, uStorm);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = -10;
  scene.add(dome);
  return {
    dome,
    update(t, camPos, storm) { if (!dome.visible) return; dome.position.copy(camPos); uniforms.uTime.value = t; uniforms.uStorm.value = storm; }
  };
}

// ---------------- 遠景：層層樹林剪影＋雪頂遠山 ----------------
export function buildBackdrop(scene) {
  const rand = mulberry(2829);
  const tex = treelineTexture();
  // 三圈剪影：近的深綠、遠的被空氣染成藍灰
  const rings = [
    { r: 168, h: 22, color: 0x18231c, n: 30, y: -3 },
    { r: 215, h: 27, color: 0x222c28, n: 34, y: 1 },
    { r: 285, h: 32, color: 0x2c3440, n: 40, y: 6 }
  ];
  for (const ring of rings) {
    const mat = new THREE.MeshLambertMaterial({ color: ring.color, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(geo, mat, ring.n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + rand() * 0.05, r = ring.r + (rand() - 0.5) * 14;
      const w = (2 * Math.PI * ring.r / ring.n) * 1.35;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      q.setFromEuler(e.set(0, -a - Math.PI / 2, 0));
      if (ring.r < 250 && z > 90 && Math.abs(x) < TOWN.x1 + 70) { m4.makeScale(0, 0, 0); im.setMatrixAt(i, m4); continue; }   // 主城那一側改種真的樹
      if (ring.r < 250 && x > 100 && Math.abs(z) < 135) { m4.makeScale(0, 0, 0); im.setMatrixAt(i, m4); continue; }   // 東側已經是真的森林（第四階段）
      m4.compose(new THREE.Vector3(x, heightAt(Math.max(-MAP_HALF, Math.min(MAP_HALF, x)), Math.max(-MAP_HALF, Math.min(MAP_HALF, z))) + ring.y, z), q,
        new THREE.Vector3(w, ring.h * (0.8 + rand() * 0.4), 1));
      im.setMatrixAt(i, m4);
    }
    // 讓剪影帶的 UV 每片取不同段
    const off = new Float32Array(ring.n); for (let i = 0; i < ring.n; i++) off[i] = rand();
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 1));
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = vMapUv.x * 0.5 + aOff;');
    };
    im.frustumCulled = false;
    scene.add(im);
  }
}

// ---------------- 共用：風搖（花、蕨、旗） ----------------
const swayUniforms = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 1) }, uGust: { value: 0.4 } };
function addSway(mat, k = 1, upNormal = true) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, swayUniforms);
    sh.vertexShader = 'uniform float uTime;\nuniform vec2 uWind;\nuniform float uGust;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float hh = max(position.y, 0.0);
        vec2 root = vec2(0.0);
        #ifdef USE_INSTANCING
          root = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #endif
        float ph = uTime * 2.3 + root.x * 0.4 + root.y * 0.3;
        float s = (0.4 + 0.6 * sin(ph) + 0.25 * sin(ph * 3.1)) * uGust * ${k.toFixed(3)} * hh * hh;
        #ifdef USE_INSTANCING
          vec3 wl = inverse(mat3(instanceMatrix)) * vec3(uWind.x, 0.0, uWind.y);
          transformed += normalize(wl + 1e-4) * s;
        #else
          transformed.xz += uWind * s;
        #endif
      }`);
    if (upNormal) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.1, 1.0, 0.15, 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => 'sway' + k + upNormal + mat.type + (mat.map ? mat.map.uuid : '');
  return mat;
}

export { addSway, swayUniforms };   // grassland.js 的灌木與花穗跟著同一陣風擺

// ---------------- 草原細節與遺跡佈景 ----------------
export function buildProps(scene, { colliders = [], stoneMat = null } = {}) {
  const rand = mulberry(28028);
  const anim = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const clearOf = (x, z, road = 3.2, water = WATER_HALF_W + 1.2) => {
    if (Math.abs(x) > MAP_HALF + 4 || Math.abs(z) > MAP_HALF + 4) return false;
    if (distToPolyline(x, z, ROAD).d < road || distToPolyline(x, z, STREAM).d < water) return false;
    if (Math.hypot(x - CAMP[0], z - CAMP[1]) < 11.5 || nearShrine(x, z, 0.4)) return false;
    if (Math.hypot(x - GOAL[0], z - GOAL[1]) < 5) return false;
    if (MARKERS.some((m) => Math.hypot(x - m.pos[0], z - m.pos[1]) < 2.5)) return false;
    if (OUTCROPS.some((o) => Math.hypot(x - o.pos[0], z - o.pos[1]) < 6)) return false;
    return true;
  };

  // ----- 野花（交叉兩片卡片，圖集四種花） -----
  {
    const g1 = new THREE.PlaneGeometry(1, 1); g1.translate(0, 0.5, 0);
    const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
    const geo = mergeGeometries([g1, g2]);
    const spots = [];
    const patch = (cx, cz, kind, n, spread, stretch = 1, ang = 0) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < n; i++) {
        // 高斯狀分佈（中心密、邊緣疏），可沿某方向拉長成一條花帶
        const u = (rand() + rand() + rand() - 1.5) * spread * stretch, w = (rand() + rand() + rand() - 1.5) * spread;
        const x = cx + u * ca - w * sa, z = cz + u * sa + w * ca;
        if (!clearOf(x, z, 2.8, WATER_HALF_W + 0.6) || surfaceAt(x, z) !== 'grass') continue;
        spots.push([x, z, rand() < 0.88 ? kind : Math.floor(rand() * 4)]);
      }
    };
    // 零星小叢
    for (let c = 0; c < 360; c++) {
      const cx = (rand() * 2 - 1) * MAP_HALF, cz = (rand() * 2 - 1) * MAP_HALF;
      if (surfaceAt(cx, cz) === 'grass') patch(cx, cz, Math.floor(rand() * 4), 6 + Math.floor(rand() * 18), 1.2 + rand() * 2);
    }
    // 大片花帶（參考第 41 層一整片同色的花，遠看也讀得出顏色）：沿等高方向拉長；溪岸偏風鈴草與柳蘭
    for (let c = 0; c < 80; c++) {
      const cx = (rand() * 2 - 1) * MAP_HALF, cz = (rand() * 2 - 1) * MAP_HALF;
      if (surfaceAt(cx, cz) !== 'grass') continue;
      const nearWater = distToPolyline(cx, cz, STREAM).d < 14;
      const kind = nearWater ? (rand() < 0.6 ? 2 : 0) : Math.floor(rand() * 4);
      patch(cx, cz, kind, 50 + Math.floor(rand() * 90), 2.2 + rand() * 2, 2 + rand() * 2, rand() * 3.14);
    }
    // 風信祠台腳一圈、碎石路兩側斷續的花邊
    for (let a = 0; a < 6.28; a += 0.5) patch(SHRINE[0] + Math.cos(a) * 7.6, SHRINE[1] + Math.sin(a) * 7.6, [0, 3, 1, 2][Math.floor(a * 2) % 4], 14, 0.9, 1.6, a + 1.57);
    for (let i = 0; i < ROAD.length - 1; i++) {
      const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], len = Math.hypot(bx - ax, bz - az);
      for (let d = 4; d < len; d += 9 + rand() * 8) {
        const side = rand() < 0.5 ? -1 : 1, t = d / len;
        patch(ax + (bx - ax) * t - (bz - az) / len * side * 4, az + (bz - az) * t + (bx - ax) / len * side * 4, Math.floor(rand() * 4), 10, 0.8, 2.2, Math.atan2(bz - az, bx - ax));
      }
    }
    const mat = addSway(new THREE.MeshStandardMaterial({ map: flowerAtlas(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), 0.35);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + vec2(mod(aCell, 2.0), 1.0 - floor(aCell / 2.0)) * 0.5;');
    };
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    const cells = new Float32Array(spots.length);
    spots.forEach(([x, z, k], i) => {
      const sc = 0.5 + rand() * 0.36;
      m4.compose(v.set(x, heightAt(x, z) - 0.03, z), q.setFromEuler(e.set(0, rand() * 3.14, 0)), s.set(sc, sc * (0.9 + rand() * 0.4), sc));
      im.setMatrixAt(i, m4); cells[i] = k;
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 1));
    im.receiveShadow = true;
    scene.add(im);
  }

  // ----- 蕨（7 片拱起的羽葉繞一圈） -----
  const fernSpots = [];
  {
    const fronds = [];
    for (let k = 0; k < 7; k++) {
      const g = new THREE.PlaneGeometry(0.34, 1, 1, 5); g.translate(0, 0.5, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        // 拱起：往外 y→水平距離，往下垂
        const a = 0.95 * y + 0.35;
        p.setXYZ(i, p.getX(i), Math.sin(a) * 0.62 * y + 0.04 - y * y * 0.35, Math.cos(0.4) * y * 0.95);
      }
      g.rotateY((k / 7) * Math.PI * 2 + (k % 2) * 0.3);
      fronds.push(g);
    }
    const geo = mergeGeometries(fronds);
    geo.computeVertexNormals();
    const near = (x, z) => !clearOf(x, z, 4, WATER_HALF_W + 1.5) ? false : surfaceAt(x, z) === 'grass';
    // 森林邊緣（東側人狼森林、北側山腳、西側）、黑岩高點腳下、溪岸
    for (let i = 0; i < 1100; i++) {
      const r = rand();
      let x, z;
      if (r < 0.35) { x = 92 + rand() * 36; z = (rand() * 2 - 1) * 128; }
      else if (r < 0.55) { x = (rand() * 2 - 1) * 126; z = -104 - rand() * 22; }
      else if (r < 0.7) { x = -100 - rand() * 28; z = (rand() * 2 - 1) * 126; }
      else if (r < 0.85) { const o = OUTCROPS[Math.floor(rand() * OUTCROPS.length)]; const a = rand() * 6.28, d = 6 + rand() * 7; x = o.pos[0] + Math.cos(a) * d; z = o.pos[1] + Math.sin(a) * d; }
      else { const t = Math.floor(rand() * (STREAM.length - 1)), u = rand(); const [ax, az] = STREAM[t], [bx, bz] = STREAM[t + 1]; const side = rand() < 0.5 ? -1 : 1; x = ax + (bx - ax) * u + side * (WATER_HALF_W + 2 + rand() * 2.5) * 0.6; z = az + (bz - az) * u + side * (WATER_HALF_W + 2 + rand() * 2.5) * 0.8; }
      if (near(x, z)) fernSpots.push([x, z]);
    }
    const mat = addSway(new THREE.MeshStandardMaterial({ map: fernTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }), 0.22);
    const im = new THREE.InstancedMesh(geo, mat, fernSpots.length);
    fernSpots.forEach(([x, z], i) => {
      const sc = 0.65 + rand() * 0.75;
      m4.compose(v.set(x, heightAt(x, z) - 0.04, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, sc * (0.8 + rand() * 0.4), sc));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.setHSL(0.22 + rand() * 0.06, 0.35, 0.42 + rand() * 0.18, THREE.SRGBColorSpace));
    });
    im.receiveShadow = true; im.castShadow = false;
    scene.add(im);
  }

  // ----- 石頭（三種外形，三平面岩紋＋頂面苔蘚） -----
  {
    const shapes = [0, 1, 2].map((k) => {
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, 3));
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n = 1 + 0.22 * noise2(v.x * 1.7 + k * 13, v.z * 1.7 + v.y * 1.3) + 0.12 * noise2(v.x * 4 + k, v.y * 4);
        v.multiplyScalar(n); v.y = v.y > 0 ? v.y * (0.55 + k * 0.12) : v.y * 0.3;
        if (k === 2) v.x *= 1.5;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      return g;
    });
    const spots = [[], [], []];
    for (let c = 0; c < 150; c++) {
      const cx = (rand() * 2 - 1) * MAP_HALF, cz = (rand() * 2 - 1) * MAP_HALF;
      const n = 1 + Math.floor(rand() * 5);
      for (let i = 0; i < n; i++) {
        const x = cx + (rand() - 0.5) * 6, z = cz + (rand() - 0.5) * 6;
        if (!clearOf(x, z, 2.8, WATER_HALF_W + 0.4)) continue;
        spots[Math.floor(rand() * 3)].push([x, z, i === 0 ? 0.7 + rand() * 0.9 : 0.25 + rand() * 0.45]);
      }
    }
    // 遺跡附近多一點碎石
    for (const [cx, cz, n] of [[GOAL[0], GOAL[1] + 4, 26], [CAMP[0], CAMP[1] - 14, 14], [21, 34, 16], [-20, -27, 12]]) {
      for (let i = 0; i < n; i++) {
        const a = rand() * 6.28, d = 3 + rand() * 9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (distToPolyline(x, z, ROAD).d < 2.6) continue;
        spots[Math.floor(rand() * 3)].push([x, z, 0.18 + rand() * 0.4]);
      }
    }
    const mat = paintRock(new THREE.MeshStandardMaterial({ color: 0x8a867f, roughness: 0.88 }), { scale: 0.45, moss: 0.75, mossFrom: 0.58, mossColor: 0x5d6b33 });
    shapes.forEach((g, k) => {
      const im = new THREE.InstancedMesh(g, mat, spots[k].length);
      spots[k].forEach(([x, z, sc], i) => {
        m4.compose(v.set(x, heightAt(x, z) - sc * 0.08, z), q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6.28, (rand() - 0.5) * 0.3)), s.set(sc, sc, sc));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, col.setHSL(0.6, 0.02 + rand() * 0.03, 0.4 + rand() * 0.16, THREE.SRGBColorSpace));
      });
      im.castShadow = true; im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ----- 倒木與樹樁（樹皮＋年輪切面＋苔） -----
  {
    const bark = paintRock(new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 }), { strength: 0, moss: 0.9, mossFrom: 0.5, mossColor: 0x56692c, wet: 0.2 });
    const rings = new THREE.MeshStandardMaterial({ map: ringTexture(), roughness: 0.9 });
    const logGeo = new THREE.CylinderGeometry(1, 1.06, 1, 12, 3); logGeo.rotateZ(Math.PI / 2);
    const lp = logGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) { const x = lp.getX(i); const k = 1 + 0.05 * Math.sin(x * 9 + lp.getZ(i) * 4); lp.setY(i, lp.getY(i) * k); lp.setZ(i, lp.getZ(i) * k); }
    logGeo.computeVertexNormals();
    const uv = logGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.5);
    const stumpGeo = new THREE.CylinderGeometry(1, 1.25, 1, 12, 1); stumpGeo.translate(0, 0.5, 0);
    const sp = stumpGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) if (sp.getY(i) > 0.99) sp.setY(i, 1 - 0.25 * Math.max(0, Math.sin(Math.atan2(sp.getZ(i), sp.getX(i)) * 3)) * Math.hypot(sp.getX(i), sp.getZ(i)));
    stumpGeo.computeVertexNormals();
    const logs = [], stumps = [];
    for (let i = 0; i < 400 && (logs.length < 34 || stumps.length < 60); i++) {
      const r = rand();
      const x = r < 0.45 ? 88 + rand() * 40 : (rand() * 2 - 1) * MAP_HALF, z = r < 0.45 ? (rand() * 2 - 1) * 125 : (rand() * 2 - 1) * MAP_HALF;
      if (!clearOf(x, z, 4.5, WATER_HALF_W + 2)) continue;
      if (rand() < 0.4 && logs.length < 34) logs.push([x, z]); else if (stumps.length < 60) stumps.push([x, z]);
    }
    const logIm = new THREE.InstancedMesh(logGeo, [bark, rings, rings], logs.length);
    logs.forEach(([x, z], i) => {
      const len = 3 + rand() * 4, rr = 0.22 + rand() * 0.15, a = rand() * 6.28;
      const y = (heightAt(x + Math.cos(a) * len / 2, z - Math.sin(a) * len / 2) + heightAt(x - Math.cos(a) * len / 2, z + Math.sin(a) * len / 2)) / 2;
      m4.compose(v.set(x, y + rr * 0.6, z), q.setFromEuler(e.set(0, a, (rand() - 0.5) * 0.08)), s.set(len, rr, rr));
      logIm.setMatrixAt(i, m4);
    });
    const stumpIm = new THREE.InstancedMesh(stumpGeo, [bark, rings, rings], stumps.length);
    stumps.forEach(([x, z], i) => {
      const rr = 0.2 + rand() * 0.22;
      m4.compose(v.set(x, heightAt(x, z) - 0.05, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(rr, 0.35 + rand() * 0.6, rr));
      stumpIm.setMatrixAt(i, m4);
    });
    [logIm, stumpIm].forEach((im) => { im.castShadow = true; im.receiveShadow = true; scene.add(im); });
  }

  // ----- 遺跡佈景 -----
  // 雕刻石材：細岩紋（不用磚紋）＋頂面苔蘚＋底部濕暗
  const sMat = paintRock(new THREE.MeshStandardMaterial({ color: 0xb3ab9c, roughness: 0.9 }), { scale: 0.55, strength: 0.6, moss: 0.85, mossFrom: 0.5, mossColor: 0x56632e, wet: 0.4 });
  const mossStone = sMat;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, collide = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; scene.add(m);
    if (collide) colliders.push({ x, z, r: collide });
    return m;
  };
  // 殘破守衛石像：披風人形的下半身（腰部斷口）站在台座上，上半身倒在一旁
  const robeLower = (() => {
    const pts = [[0.5, 0], [0.52, 0.15], [0.46, 0.6], [0.4, 1.1], [0.36, 1.45], [0.0, 1.5]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
      const fold = 1 + 0.07 * Math.sin(a * 7) * (y < 1.2 ? 1 : 0.5);
      p.setX(i, p.getX(i) * fold); p.setZ(i, p.getZ(i) * fold * 0.8);
      if (y > 1.3) p.setY(i, y - 0.28 * (0.5 + 0.5 * Math.sin(a * 3 + 1)) * Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) * 3));
    }
    g.computeVertexNormals();
    return g;
  })();
  const robeUpper = (() => {
    const pts = [[0.0, -0.02], [0.37, 0.0], [0.5, 0.25], [0.48, 0.6], [0.3, 0.8], [0.17, 0.9], [0.2, 1.08], [0.18, 1.28], [0.08, 1.38], [0.0, 1.4]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
      const k = y < 0.85 ? 1 + 0.08 * Math.sin(a * 6) : 1;
      p.setX(i, p.getX(i) * k * (y < 0.85 ? 1.25 : 1)); p.setZ(i, p.getZ(i) * k * 0.8);
      if (y < 0.05) p.setY(i, y + 0.2 * (0.5 + 0.5 * Math.sin(a * 3 + 1)));
    }
    g.computeVertexNormals();
    return g;
  })();
  const sword = new THREE.BoxGeometry(0.12, 1.6, 0.05); sword.translate(0, 0.8, 0);
  const plinth = new THREE.BoxGeometry(1.5, 0.9, 1.5, 2, 1, 2);
  const statue = (x, z, ry, fallen = true) => {
    const y = heightAt(x, z);
    add(plinth, sMat, x, y + 0.35, z, 0, ry, 0, 1.0);
    add(robeLower, sMat, x, y + 0.8, z, 0, ry, 0);
    add(sword, sMat, x + Math.cos(ry) * 0.48, y + 0.8, z - Math.sin(ry) * 0.48, 0, ry, 0.08);
    if (fallen) {
      const fx = x + Math.cos(ry + 0.9) * 2.2, fz = z - Math.sin(ry + 0.9) * 2.2;
      add(robeUpper, sMat, fx, heightAt(fx, fz) + 0.38, fz, 0.2, ry + 1.4, Math.PI / 2 - 0.12, 0.9);
    }
  };
  // 刻符石碑
  const runeMat = mossStone ? paintRock(new THREE.MeshStandardMaterial({ map: runeTexture(), roughness: 0.92 }), { strength: 0, moss: 0.6, mossFrom: 0.5, mossColor: 0x52602c }) : new THREE.MeshStandardMaterial({ map: runeTexture() });
  const steleGeo = new THREE.BoxGeometry(0.95, 2.3, 0.32); steleGeo.translate(0, 1.15, 0);
  { const p = steleGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 2.2) p.setY(i, 2.3 - 0.35 * Math.abs(p.getX(i)) - (p.getX(i) > 0 ? 0.3 : 0)); steleGeo.computeVertexNormals(); }
  const stele = (x, z, ry, tilt = 0.08) => add(steleGeo, [sMat, sMat, sMat, sMat, runeMat, runeMat], x, heightAt(x, z) - 0.25, z, tilt, ry, (rand() - 0.5) * 0.1, 0.7);
  // 石柱斷鼓（有凹槽的短圓柱，倒在草裡）
  const drum = new THREE.CylinderGeometry(0.55, 0.55, 0.7, 16, 1);
  { const p = drum.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)); if (r > 0.3) { const k = 1 - 0.06 * Math.max(0, Math.cos(a * 8)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } drum.computeVertexNormals(); }
  const drums = (cx, cz, n) => {
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.28, d = 1.5 + rand() * 5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (distToPolyline(x, z, ROAD).d < 2.8) continue;
      const lying = rand() < 0.7;
      add(drum, sMat, x, heightAt(x, z) + (lying ? 0.42 : 0.3), z, lying ? Math.PI / 2 : 0, rand() * 6.28, lying ? 0 : (rand() - 0.5) * 0.2, 0.6);
    }
  };
  // 火盆：三腳鐵架＋鐵碗＋炭火＋程序火焰
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.55, metalness: 0.8 });
  const bowl = new THREE.LatheGeometry([[0.0, 0.0], [0.3, 0.02], [0.48, 0.16], [0.55, 0.3], [0.5, 0.32], [0.42, 0.2], [0.0, 0.18]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const leg = new THREE.CylinderGeometry(0.035, 0.045, 1.15, 6); leg.translate(0, 0.575, 0);
  const coal = new THREE.CircleGeometry(0.42, 14); coal.rotateX(-Math.PI / 2);
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff6a20 });
  const flameUniforms = { uTime: swayUniforms.uTime, uNoise: { value: noiseTexture() }, uStorm: { value: 0 } };
  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vSeed = modelMatrix[3][0] * 0.13 + modelMatrix[3][2] * 0.07; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform float uStorm;
      varying vec2 vUv; varying float vSeed;
      void main() {
        vec2 p = vUv;
        float n = texture2D(uNoise, vec2(p.x * 0.6 + vSeed, p.y * 0.5 - uTime * 0.9)).r;
        float n2 = texture2D(uNoise, vec2(p.x * 1.3 - vSeed, p.y * 1.1 - uTime * 1.7)).g;
        float w = (1.0 - p.y) * 0.42 + 0.06;
        float body = 1.0 - smoothstep(w * 0.6, w, abs(p.x - 0.5 + (n - 0.5) * 0.25 * p.y));
        float f = body * smoothstep(1.0, 0.25, p.y + (n2 - 0.5) * 0.5) * smoothstep(0.0, 0.08, p.y);
        vec3 c = mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.85, 0.45), smoothstep(0.2, 0.9, f));
        gl_FragColor = vec4(c * f * 1.6 * (1.0 - 0.6 * uStorm), f);
      }`
  });
  const flameGeo = (() => { const a = new THREE.PlaneGeometry(0.8, 1.5); a.translate(0, 0.75, 0); const b = a.clone(); b.rotateY(Math.PI / 2); return mergeGeometries([a, b]); })();
  const lights = [];
  const brazier = (x, z) => {
    const y = heightAt(x, z);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      add(leg, iron, x + Math.cos(a) * 0.32, y, z + Math.sin(a) * 0.32, Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
    }
    add(bowl, iron, x, y + 1.05, z);
    const c = new THREE.Mesh(coal, coalMat); c.position.set(x, y + 1.3, z); scene.add(c);
    const f = new THREE.Mesh(flameGeo, flameMat); f.position.set(x, y + 1.28, z); f.renderOrder = 2; scene.add(f);
    colliders.push({ x, z, r: 0.6 });
    return [x, y + 2.0, z];
  };
  const fireLight = (pts) => {
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, cz = pts.reduce((a, p) => a + p[2], 0) / pts.length;
    const L = new THREE.PointLight(0xff8a3a, 16, 16, 2); L.position.set(cx, cy, cz); scene.add(L); lights.push(L);
  };
  // 掛旗：T 形旗桿＋撕裂軍旗（頂點擺動）
  const wood = new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0x8a6e58, roughness: 0.95 });
  const clothGeo = new THREE.PlaneGeometry(1.05, 2.2, 6, 14); clothGeo.translate(0, -1.1, 0);
  const bannerMat = (hue) => {
    const m = new THREE.MeshStandardMaterial({ map: bannerTexture(hue), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, swayUniforms);
      sh.vertexShader = 'uniform float uTime;\nuniform vec2 uWind;\nuniform float uGust;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float hang = -position.y / 2.2;
        float ph = uTime * 3.2 - hang * 4.0 + modelMatrix[3][0];
        transformed.z += (sin(ph) * 0.12 + sin(ph * 2.3 + position.x * 3.0) * 0.05) * hang * (0.4 + uGust);
        transformed.x += sin(ph * 0.7) * 0.04 * hang;
        vec3 wl = inverse(mat3(modelMatrix)) * vec3(uWind.x, 0.0, uWind.y);
        transformed += normalize(wl + 1e-4) * hang * hang * (0.2 + 0.7 * uGust);`);
    };
    m.customProgramCacheKey = () => 'banner' + hue;
    return m;
  };
  const pole = new THREE.CylinderGeometry(0.07, 0.09, 4.6, 7); pole.translate(0, 2.3, 0);
  const bar = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6); bar.rotateZ(Math.PI / 2);
  const banner = (x, z, ry, hue = 0) => {
    const y = heightAt(x, z);
    add(pole, wood, x, y - 0.1, z, 0, ry, 0, 0.35);
    add(bar, wood, x, y + 4.25, z, 0, ry, 0);
    const cloth = new THREE.Mesh(clothGeo, bannerMat(hue));
    cloth.position.set(x, y + 4.22, z + 0.02); cloth.rotation.y = ry; cloth.castShadow = true; scene.add(cloth);
  };

  // 遺跡哨：北側出口兩側火盆與軍旗、刻符石碑、斷鼓
  {
    const [cx, cz] = CAMP;
    fireLight([brazier(cx - 3.0, cz - 8.4), brazier(cx + 3.2, cz - 8.3)]);
    banner(cx - 5.6, cz - 11.6, 0, 0);
    banner(cx + 6.0, cz - 11.2, 0, 1);
    stele(cx - 6.5, cz - 13.5, 0.3);
    drums(cx + 9, cz - 14, 4);
    statue(cx + 6.8, cz - 15, Math.PI * 0.05, true);
  }
  // 石拱門：守衛石像兩尊（一尊倒下）、火盆、殘旗、石碑、斷鼓與崩落的拱石
  {
    const [gx, gz] = GOAL;
    statue(gx - 6.2, gz + 6.5, 0.15, false);
    statue(gx + 6.4, gz + 6.2, -0.2, true);
    fireLight([brazier(gx - 4.6, gz + 3.2), brazier(gx + 4.8, gz + 3.0)]);
    banner(gx - 3.2, gz + 1.4, 0, 0);
    stele(gx + 8.5, gz - 2, -0.5, -0.12);
    stele(gx - 9, gz + 1, 0.6, 0.15);
    drums(gx, gz + 9, 7);
    const wedge = new THREE.BoxGeometry(0.9, 0.55, 0.7); { const p = wedge.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) * 0.7); wedge.computeVertexNormals(); }
    for (let i = 0; i < 6; i++) {
      const x = gx + 1.5 + rand() * 4, z = gz - 1 + rand() * 4;
      add(wedge, sMat, x, heightAt(x, z) + 0.2, z, rand(), rand() * 6, rand() * 0.6);
    }
  }
  // 中央遺跡群：石碑與斷鼓
  stele(25.5, 29, 1.1); drums(20, 34, 5); drums(-20, -27, 4); stele(-24, -21, -0.4, 0.2);

  return {
    lights,
    update(t, ctx) {
      swayUniforms.uTime.value = t;
      if (ctx.windFrom) swayUniforms.uWind.value.set(-ctx.windFrom[0], -ctx.windFrom[1]);   // 下風方向
      swayUniforms.uGust.value = 0.25 + Math.min(1, (ctx.windSpeed || 4) / 12) * 0.6 + (ctx.stormAmt || 0) * 0.6;
      flameUniforms.uStorm.value = (ctx.stormAmt || 0) > 0.5 ? 1 : 0;
      lights.forEach((L, i) => { L.intensity = ((ctx.stormAmt || 0) > 0.5 ? 4 : 16) + Math.sin(t * 13 + i * 2) * 2.2 + Math.sin(t * 31 + i) * 1.2; });
    }
  };
}
