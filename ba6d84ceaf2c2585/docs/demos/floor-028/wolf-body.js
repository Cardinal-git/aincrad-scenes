// 第 028 層「狼之原」機制原型：血狼／血狼首領的平滑身體與動作。
// AI-assisted（Claude），human_curator: @clktease。
// 技術參考 docs/demos/floor-041/cats.js（未複製程式）：橢球距離場 smooth union → surface nets 取等值面成一整塊身體網格，
// 每幀在 CPU 依腳掌落點、脊椎彎曲與頭頸姿勢變形；毛色、鞍紋、腹白、毛流與邊緣光在 onBeforeCompile 裡畫。
// 單位公尺，區域座標 +Z 是鼻尖方向，原點在兩前後腳中間的地面。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { createRigDriver } from './wolf-rig.js';

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const PI = Math.PI;

// ---------------- 距離場 ----------------
function ell(X, y, z, a, b, c, w, h, d) {
  const u = (X - a) / w, v = (y - b) / h, q = (z - c) / d;
  return (Math.sqrt(u * u + v * v + q * q) - 1) * Math.min(w, h, d);
}
function join(a, b, r) {
  const k = Math.max(0, r - Math.abs(a - b));
  return Math.min(a, b) - (k * k) / (4 * r);
}
const LEG_X = 0.1, FRONT_Z = 0.34, HIND_Z = -0.42, PAW_Y = 0.045;

function bodyField(mane, king = false, spikes = true) {
  return (x, y, z) => {
    const X = Math.abs(x);
    // 深胸、收腰、結實的後臀；頸部往前上方伸，外面再包一圈厚鬃毛
    const chest = ell(X, y, z, 0, 0.77, 0.22, 0.175 * (king ? 1.12 : 1), 0.29, 0.31);
    const waist = ell(X, y, z, 0, 0.85, -0.1, 0.135, 0.16, 0.3);
    const rump = ell(X, y, z, 0, 0.84, -0.37, 0.15, 0.175, 0.2);
    const neck = ell(X, y, z, 0, 1.02, 0.53, 0.115, 0.15, 0.17);
    let ruff = ell(X, y, z, 0, 0.93, 0.4, 0.2 * mane, 0.22 * mane, 0.19 * mane);
    if (king) {                                       // 狼王：鬃毛一綹一綹往後披，輪廓是鋸齒狀的
      ruff = join(ruff, ell(X, y, z, 0, 1.0, 0.2, 0.085, 0.075, 0.24), 0.06);   // 背脊的鬃毛脊
      if (spikes) {
        // 一束束往後、往外翹的鬃毛尖：角度方向的尖峰 × 沿 z 往後錯開
        // 一格一格錯開的毛束（角度 × 前後），每束是往外的小尖錐
        const a = Math.atan2(y - 0.92, X);
        const tb = Math.max(0, Math.sin(a * 9 + z * 8)) * Math.max(0, Math.sin(z * 30 + a * 3));
        const out = smoothstep(z, 0.14, 0.3) * (1 - smoothstep(z, 0.56, 0.66));
        ruff -= 0.06 * tb * tb * out;
        // 背上一排逆立的護毛脊，從頸後延到腰
        const crest = ell(X, y, z, 0, 1.03 - 0.12 * Math.max(0, 0.2 - z), 0.02, 0.035, 0.06, 0.4);
        const teeth = Math.max(0, Math.sin(z * 34)) ** 2;
        ruff = Math.min(ruff, crest - 0.028 * teeth + 0.01);
      }
    }
    let body = join(join(chest, waist, 0.12), rump, 0.1);
    body = join(body, join(neck, ruff, 0.07), 0.08);
    // 前腳：肩胛 → 前臂 → 腕 → 掌
    const lk = king ? 1.28 : 1, sk = king ? 1.14 : 1, lo = king ? 1.06 : 1;   // 狼王上臂與大腿更粗，腕以下收細
    const fSh = ell(X, y, z, 0.11, 0.62, 0.3, 0.075 * sk, 0.19, 0.1 * sk);
    const fArm = ell(X, y, z, LEG_X, 0.34, 0.32, 0.05 * lk, 0.2, 0.056 * lk);
    const fWrist = ell(X, y, z, LEG_X, 0.12, 0.335, 0.04 * lo, 0.085, 0.043 * lo);
    const fPaw = Math.max(ell(X, y, z, LEG_X, PAW_Y, FRONT_Z + 0.03, 0.052 * (lk + lo) / 2, 0.046, 0.075 * (lk + lo) / 2), -y);
    let front = join(join(join(fSh, fArm, 0.05), fWrist, 0.025), fPaw, 0.03);
    if (king) {                                      // 肘頭往後凸、前臂上粗下細
      front = join(front, ell(X, y, z, 0.112, 0.47, 0.255, 0.058, 0.075, 0.06), 0.04);
      front = join(front, ell(X, y, z, LEG_X, 0.4, 0.33, 0.062, 0.11, 0.07), 0.04);
    }
    // 後腳：大腿 → 往後折的跗關節 → 蹠骨 → 掌
    const hTh = ell(X, y, z, 0.115, 0.64, -0.37, 0.09 * sk, 0.22, 0.14 * sk);
    const hSh = ell(X, y, z, LEG_X, 0.39, -0.49, 0.052 * lk, 0.14, 0.065 * lk);
    const hMt = ell(X, y, z, LEG_X, 0.17, -0.455, 0.04 * lo, 0.13, 0.047 * lo);
    const hPaw = Math.max(ell(X, y, z, LEG_X, PAW_Y, HIND_Z + 0.02, 0.052 * (lk + lo) / 2, 0.046, 0.075 * (lk + lo) / 2), -y);
    let hind = join(join(join(hTh, hSh, 0.05), hMt, 0.03), hPaw, 0.03);
    if (king) {                                      // 小腿肌往後鼓、跗關節尖角
      hind = join(hind, ell(X, y, z, 0.11, 0.46, -0.47, 0.068, 0.13, 0.085), 0.05);
      hind = join(hind, ell(X, y, z, LEG_X, 0.26, -0.525, 0.04, 0.055, 0.045), 0.03);
    }
    return join(body, Math.min(front, hind), 0.05);
  };
}
/** 狼王的鏈甲與護頸：身體距離場往外推一層，只留前半身、腿根以上。 */
function armorField() {
  const body = bodyField(KING_MANE, true, false);
  return (x, y, z) => {
    const d = body(x, y, z) - 0.024;
    // 背甲：肩到腰的上半身，下緣是一片片甲片的弧
    const back = Math.max(-0.08 - z, z - 0.36, 0.87 - y + 0.022 * Math.abs(Math.sin(z * 26)));
    // 護頸：一道斜套在頸根的厚環
    const collar = Math.max(Math.abs(z - 0.47 - 0.35 * (y - 0.95)) - 0.04, 0.7 - y);
    return Math.max(d, Math.min(back, collar));
  };
}
const KING_MANE = 1.48;
/** 狼王的頭：吻部更長更方、額段明顯、眉骨厚、兩頰有往後翹的頰毛。 */
function kingHeadField() {
  return (x, y, z) => {
    const X = Math.abs(x);
    const cranium = ell(X, y, z, 0, 0.025, -0.03, 0.11, 0.092, 0.125);
    const cheek = ell(X, y, z, 0.058, -0.03, 0.01, 0.07, 0.064, 0.09);
    const taper = 1 + Math.max(0, z - 0.12) * 1.1;
    const muzzle = ell(X * taper, y, z, 0, -0.028, 0.17, 0.062, 0.054, 0.18);
    const bridge = ell(X, y, z, 0, 0.0, 0.18, 0.04, 0.03, 0.16);
    const brow = ell(X, y, z, 0.042, 0.058, 0.07, 0.046, 0.027, 0.045);
    let f = join(join(cranium, cheek, 0.04), join(muzzle, bridge, 0.03), 0.045);
    f = join(f, brow, 0.02);
    // 頰毛：往後下方翹的幾束尖毛
    const a = Math.atan2(y + 0.02, X);
    const tuft = ell(X, y, z, 0.072, -0.02, -0.07, 0.05, 0.07, 0.055) - 0.02 * Math.max(0, Math.sin(a * 7 + z * 30)) ** 3;
    return join(f, tuft, 0.03);
  };
}
function headField(leader) {
  return (x, y, z) => {
    const X = Math.abs(x);
    const cranium = ell(X, y, z, 0, 0.02, -0.03, 0.112, 0.095, 0.12);
    const cheek = ell(X, y, z, 0.055, -0.03, 0.02, 0.07, 0.062, 0.085);
    // 吻部往前漸細
    const taper = 1 + Math.max(0, z - 0.1) * 1.7;
    const muzzle = ell(X * taper, y, z, 0, -0.035 + Math.max(0, z - 0.1) * 0.06, 0.15, 0.06, 0.05, 0.15);
    const brow = ell(X, y, z, 0.038, 0.05, 0.06, 0.04, 0.025, 0.04);
    let f = join(join(cranium, cheek, 0.04), muzzle, 0.05);
    f = join(f, brow, 0.02);
    if (leader) f = join(f, ell(X, y, z, 0, 0.07, -0.06, 0.06, 0.04, 0.09), 0.03); // 首領額頭更高
    return f;
  };
}

// ---------------- Surface nets：每個跨越等值面的格子取一個頂點 ----------------
function surfaceNets(field, step, [x0, x1], [y0, y1], [z0, z1]) {
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const val = new Float32Array(nx * ny * nz), ids = new Int32Array(nx * ny * nz).fill(-1);
  const axis = [1, nx, nx * ny];
  const corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  let n = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[n++] = field(x0 + i * step, y0 + j * step, z0 + k * step);
  const pts = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = i + nx * (j + k * ny);
    let mask = 0;
    for (let c = 0; c < 8; c++) if (val[q + corners[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    ids[q] = pts.length / 3;
    let u = 0, v = 0, w = 0, cnt = 0;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      const b = c | (1 << a);
      if (c === b || (((mask >> c) ^ (mask >> b)) & 1) === 0) continue;
      const f = val[q + corners[c]], g = val[q + corners[b]], t = f / (f - g);
      u += (c & 1) + (a === 0 ? t : 0); v += ((c >> 1) & 1) + (a === 1 ? t : 0); w += (c >> 2) + (a === 2 ? t : 0); cnt++;
    }
    pts.push(x0 + (i + u / cnt) * step, y0 + (j + v / cnt) * step, z0 + (k + w / cnt) * step);
    for (let a = 0; a < 3; a++) {
      if (!((mask ^ (mask >> (1 << a))) & 1)) continue;
      if (i === 0 || j === 0 || k === 0) continue;
      const s = axis[(a + 1) % 3], t = axis[(a + 2) % 3];
      const A = ids[q], B = ids[q - s], C = ids[q - s - t], D = ids[q - t];
      if (A < 0 || B < 0 || C < 0 || D < 0) continue;
      if (mask & 1) idx.push(A, B, C, A, C, D); else idx.push(A, D, C, A, C, B);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

// ---------------- 毛色材質 ----------------
const FUR_COMMON = `
uniform vec3 uCoat; uniform vec3 uSaddle; uniform vec3 uCream; uniform vec3 uRust; uniform vec3 uRim; uniform float uFlash;
varying vec3 furPoint;
float fh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float fn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), f.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), f.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
const PAINT = {
  // 身體：背脊深色鞍紋＋一道鏽紅、腹側與喉部淡色、四肢下段偏淡、毛流沿身體往後
  body: `
    vec3 p = furPoint;
    float ax = abs(p.x);
    vec3 col = uCoat;
    float saddle = smoothstep(0.82, 0.99, p.y - 0.75 * ax + 0.04 * sin(p.z * 9.0)) * (1.0 - smoothstep(0.56, 0.7, p.z));
    float mane = smoothstep(0.25, 0.45, p.z) * smoothstep(0.82, 1.05, p.y) ;
    col = mix(col, uSaddle, max(saddle, mane * 0.7));
    col = mix(col, uRust, smoothstep(0.82, 1.04, p.y - 1.1 * ax + 0.04 * fn(p * 18.0)) * (1.0 - smoothstep(0.3, 0.6, p.z)) * 0.6);
    float belly = 1.0 - smoothstep(0.6, 0.76, p.y + 0.9 * ax - 0.05);
    float throat = smoothstep(0.42, 0.58, p.z) * (1.0 - smoothstep(0.8, 1.0, p.y + ax));
    col = mix(col, uCream, clamp(max(belly * step(0.45, p.y), throat) * 0.85, 0.0, 1.0));
    float shin = 1.0 - smoothstep(0.2, 0.5, p.y);
    col = mix(col, mix(uCoat, uCream, 0.55), shin * 0.8);
    float grain = fn(vec3(p.x * 85.0, p.y * 85.0, p.z * 16.0)) * 0.6 + fn(vec3(p.x * 30.0, p.y * 30.0, p.z * 6.0)) * 0.4;
    col *= 0.62 + 0.7 * grain;
    #ifdef KING
      // 狼王：粗硬的護毛一束束順著身體往後，背上與鬃毛尖端泛灰白
      float strand = fn(vec3(p.x * 95.0, p.y * 95.0, p.z * 9.0));
      col *= 0.72 + 0.56 * strand;
      float frost = smoothstep(0.55, 0.85, fn(vec3(p.x * 70.0, p.y * 70.0, p.z * 7.0))) * smoothstep(0.9, 1.08, p.y + 0.25 * mane);
      col = mix(col, vec3(0.46, 0.47, 0.5), frost * 0.5);
      // 黑鬃：頸根一整圈（含頸側、胸前上緣）壓成近黑
      float kmane = smoothstep(0.14, 0.3, p.z) * (1.0 - smoothstep(0.6, 0.7, p.z)) * smoothstep(0.66, 0.86, p.y);
      col = mix(col, uSaddle * (0.8 + 0.6 * strand), kmane * 0.85);
      // 鬃毛尖端（離身體最遠的部分）泛銀白
      float tipSil = smoothstep(1.06, 1.16, p.y + 0.4 * ax) * smoothstep(0.1, 0.3, p.z) * strand;
      col = mix(col, vec3(0.5, 0.51, 0.55), tipSil * 0.3);
    #endif
    diffuseColor.rgb = col;
  `,
  head: `
    vec3 p = furPoint;
    float ax = abs(p.x);
    vec3 col = uCoat;
    col = mix(col, uSaddle, smoothstep(0.03, 0.1, p.y - 0.4 * ax) * (1.0 - smoothstep(0.08, 0.2, p.z)));
    float mask = exp(-pow((ax - 0.045) / 0.03, 2.0) - pow((p.y - 0.03) / 0.03, 2.0) - pow((p.z - 0.1) / 0.06, 2.0));
    col = mix(col, uSaddle, mask * 0.75);
    float muzzle = (1.0 - smoothstep(-0.05, -0.02, p.y)) * smoothstep(0.02, 0.1, p.z);
    float cheek = (1.0 - smoothstep(-0.03, 0.0, p.y)) * smoothstep(0.035, 0.07, ax);
    col = mix(col, uCream, max(muzzle, cheek) * 0.85);
    col = mix(col, uSaddle * 0.6, smoothstep(0.19, 0.26, p.z) * smoothstep(-0.03, 0.0, p.y)); // 鼻樑深色
    #if defined(LEADER) && !defined(KING)
      float scar = 1.0 - smoothstep(0.003, 0.007, abs(p.x - 0.04 - (p.z - 0.05) * 0.4 + p.y * 0.3));
      col = mix(col, vec3(0.62, 0.52, 0.48), scar * step(-0.01, p.y) * step(p.z, 0.16) * step(0.0, p.x));
    #endif
    float grain = fn(vec3(p.x * 120.0, p.y * 120.0, p.z * 40.0));
    col *= 0.8 + 0.35 * grain;
    diffuseColor.rgb = col;
  `,
  ear: `
    vec3 p = furPoint;
    float inner = smoothstep(0.004, -0.004, p.z + 0.01) * smoothstep(0.1, 0.02, p.y) * (1.0 - smoothstep(0.012, 0.03, abs(p.x)));
    diffuseColor.rgb = mix(uSaddle, uCream * 0.85, inner);
  `,
  tail: `
    vec3 p = furPoint;
    float grain = fn(vec3(p.x * 60.0, p.y * 60.0, p.z * 60.0));
    diffuseColor.rgb *= 0.78 + 0.4 * grain;
  `
};
function furMaterial(part, colors, leader, flash, king) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0, vertexColors: part === 'tail' });
  if (leader || king) mat.defines = king ? { LEADER: 1, KING: 1 } : { LEADER: 1 };
  mat.customProgramCacheKey = () => 'wolf-fur-' + part + (king ? 'K' : leader ? 'L' : '');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, colors, { uFlash: flash });
    sh.vertexShader = 'varying vec3 furPoint;\n' + (part === 'body' ? 'attribute vec3 rest;\n' : '') +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfurPoint = ${part === 'body' ? 'rest' : 'position'};`);
    sh.fragmentShader = FUR_COMMON + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT[part])
      .replace('#include <opaque_fragment>', `
        float velvet = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        outgoingLight += uRim * velvet * (0.22 + 0.5 * dot(diffuseColor.rgb, vec3(0.33)));
        outgoingLight += vec3(1.0, 0.22, 0.12) * uFlash * 0.55;
        #include <opaque_fragment>`);
  };
  return mat;
}

/** 黑岩重鐵鏈甲：背上是一排排鉚接甲片，兩側與胸前是鏈環；甲片邊緣磨亮、凹處積灰。 */
function armorMaterial(flash) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.85 });
  mat.customProgramCacheKey = () => 'wolf-armor';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlash = flash;
    sh.vertexShader = 'attribute vec3 rest;\nvarying vec3 furPoint;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfurPoint = rest;');
    sh.fragmentShader = FUR_COMMON.replace('uniform vec3 uCoat; uniform vec3 uSaddle; uniform vec3 uCream; uniform vec3 uRust; uniform vec3 uRim; uniform float uFlash;', 'uniform float uFlash;') +
      'float gRough = 0.5; float gMetal = 0.85;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 p = furPoint;
        float ax = abs(p.x);
        float top = smoothstep(0.86, 0.95, p.y - 0.9 * ax);
        // 甲片：沿身體往後一排排疊，前緣有鉚釘
        float row = p.z * 15.0 + p.y * 3.0;
        float fr = fract(row);
        float lip = smoothstep(0.0, 0.08, fr) * (1.0 - smoothstep(0.82, 1.0, fr));
        float riv = 1.0 - smoothstep(0.012, 0.02, length(vec2(fract(ax * 22.0) - 0.5, fr - 0.88) * vec2(0.045, 0.067)));
        vec3 plate = vec3(0.19, 0.2, 0.215) * (0.55 + 0.45 * lip) + vec3(0.32) * smoothstep(0.86, 0.95, fr) * 0.6;
        plate += vec3(0.25) * riv;
        // 鏈環：兩組錯開的小圓環
        vec2 q = vec2(p.z * 70.0, p.y * 70.0);
        vec2 c1 = fract(q) - 0.5, c2 = fract(q + 0.5) - 0.5;
        float ring = max(1.0 - smoothstep(0.05, 0.1, abs(length(c1) - 0.33)), 1.0 - smoothstep(0.05, 0.1, abs(length(c2) - 0.33)));
        vec3 chain = mix(vec3(0.045, 0.045, 0.05), vec3(0.26, 0.27, 0.29), ring);
        float grime = fn(p * 30.0);
        vec3 col = mix(chain, plate, top);
        col *= 0.75 + 0.5 * grime;
        col = mix(col, vec3(0.16, 0.1, 0.07), smoothstep(0.62, 0.9, fn(p * 9.0)) * 0.35);   // 鏽
        diffuseColor.rgb = col;
        gRough = mix(mix(0.62, 0.32, ring), mix(0.55, 0.3, lip * (1.0 - grime)), top);
        gMetal = mix(0.75 * (0.3 + ring), 0.9, top);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = gMetal;')
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.0, 0.22, 0.12) * uFlash * 0.4;\n#include <opaque_fragment>');
  };
  return mat;
}

// ---------------- 共用幾何（所有狼共用，只在第一次需要時建立） ----------------
const cache = {};
function geometries(leader, king = false) {
  const key = king ? 'K' : leader ? 'L' : 'W';
  if (cache[key]) return cache[key];
  const bounds = [[-0.36, 0.36], [-0.03, 1.34], [-0.72, 0.82]];
  const field = bodyField(king ? KING_MANE : leader ? 1.22 : 1, king);
  const near = surfaceNets(field, king ? 0.0155 : 0.021, ...bounds);
  const far = surfaceNets(field, king ? 0.024 : 0.036, ...bounds);
  const head = king ? surfaceNets(kingHeadField(), 0.0062, [-0.2, 0.2], [-0.14, 0.16], [-0.2, 0.38])
    : surfaceNets(headField(leader), 0.009, [-0.17, 0.17], [-0.12, 0.16], [-0.17, 0.33]);
  const armor = king ? surfaceNets(armorField(), 0.0165, [-0.4, 0.4], [0.5, 1.38], [-0.14, 0.76]) : null;
  // 耳殼：尖、外凸內凹
  const earGeo = (notch) => {
    const g = new THREE.BufferGeometry(), pos = [], idx = [];
    const R = 14, N = 12;
    for (let r = 0; r <= R; r++) {
      const t = r / R;
      for (let j = 0; j < N; j++) {
        const a = (j / N) * PI * 2;
        let w = 0.058 * Math.pow(1 - t, 0.8), d = 0.036 * Math.pow(1 - t, 0.7);
        if (notch && Math.cos(a) > 0.2 && t > 0.42 && t < 0.66) w *= 0.35 + 0.65 * Math.abs(t - 0.54) / 0.12;   // 舊缺口
        const cup = Math.sin(a) > 0 ? 1 : 0.35;    // 前面內凹
        pos.push(Math.cos(a) * w, 0.14 * t, -Math.sin(a) * d * cup - 0.015 * t);
      }
    }
    for (let r = 0; r < R; r++) for (let j = 0; j < N; j++) {
      const a = r * N + j, b = r * N + ((j + 1) % N);
      idx.push(a, b, a + N, b, b + N, a + N);
    }
    g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  };
  const ear = earGeo(false), earNotched = king ? earGeo(true) : null;
  const jaw = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, PI * 0.5, PI * 0.5);
  if (king) { jaw.scale(0.052, 0.036, 0.165); jaw.translate(0, 0, 0.115); }
  else { jaw.scale(0.045, 0.034, 0.13); jaw.translate(0, 0, 0.1); }
  const eye = new THREE.SphereGeometry(1, 12, 8); eye.scale(0.013, 0.008, 0.008);
  const nose = new THREE.SphereGeometry(1, 12, 8); nose.scale(0.024, 0.018, 0.018);
  cache[key] = { near, far, head, ear, earNotched, armor, jaw, eye, nose, prep: new Map() };
  return cache[key];
}

/** 每個身體頂點的權重（只算一次）：屬於哪條腿、腿權重、腳掌剛性、頸權重。 */
function prepare(g) {
  const P = g.attributes.position, n = P.count;
  const leg = new Uint8Array(n), wLeg = new Float32Array(n), wPaw = new Float32Array(n), wNeck = new Float32Array(n), wKnee = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), X = Math.abs(x);
    const front = z > -0.04;
    leg[i] = (x < 0 ? 0 : 2) + (front ? 1 : 0);
    const lz = front ? 0.32 : -0.44;
    const near = smoothstep(X, 0.015, 0.06) * (1 - smoothstep(Math.abs(z - lz), 0.16, 0.3));
    wLeg[i] = near * (1 - smoothstep(y, 0.1, front ? 0.6 : 0.64));
    wPaw[i] = near * (1 - smoothstep(y, 0.05, 0.13));
    wKnee[i] = near * smoothstep(y, 0.1, 0.25) * (1 - smoothstep(y, 0.3, 0.55));
    wNeck[i] = smoothstep(z, 0.34, 0.6) * smoothstep(y, 0.78, 1.0);
  }
  const flexT = new Float32Array(n);
  for (let i = 0; i < n; i++) flexT[i] = Math.tanh(P.getZ(i) * 4);
  return { leg, wLeg, wPaw, wNeck, wKnee, flexT };
}

const TAIL_RINGS = 20, TAIL_SIDES = 10;
function tailGeometry(coat, tip) {
  const n = TAIL_RINGS * TAIL_SIDES, idx = [], colors = [];
  const c0 = new THREE.Color(coat), c1 = new THREE.Color(tip);
  for (let r = 0; r < TAIL_RINGS; r++) {
    const c = c0.clone().lerp(c1, smoothstep(r / (TAIL_RINGS - 1), 0.62, 0.95));
    for (let j = 0; j < TAIL_SIDES; j++) colors.push(c.r, c.g, c.b);
  }
  for (let r = 1; r < TAIL_RINGS; r++) for (let j = 0; j < TAIL_SIDES; j++) {
    const a = (r - 1) * TAIL_SIDES + j, b = (r - 1) * TAIL_SIDES + ((j + 1) % TAIL_SIDES);
    idx.push(a, b, a + TAIL_SIDES, b, b + TAIL_SIDES, a + TAIL_SIDES);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  return g;
}

// 地面接觸陰影（canvas 生成的柔和橢圓）
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(20,16,12,0.55)'); g.addColorStop(0.6, 'rgba(20,16,12,0.25)'); g.addColorStop(1, 'rgba(20,16,12,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

const PALETTE = {
  wolf: { coat: 0x766a60, saddle: 0x2b2624, cream: 0xcbbca4, rust: 0x6b4232, rim: 0xffc890, tip: 0x1d1a19, eye: 0xffb030 },
  leader: { coat: 0x30262a, saddle: 0x0e0a0b, cream: 0x7d655c, rust: 0x7e1d15, rim: 0xd8826a, tip: 0x0b0808, eye: 0xff3a1a },
  king: { coat: 0x3d3a38, saddle: 0x0b0a0a, cream: 0x77706a, rust: 0x23211f, rim: 0x5c6478, tip: 0x060606, eye: 0xd6e2ee }
};

/**
 * 建一隻狼。回傳 { group, eyeMat, update(w, dt, t, ctx) }。
 * group 由 wolves.js 放到世界座標（位置＝兩前後腳中間的地面、rotation.y＝朝向、首領 scale 1.3）。
 */
/**
 * @param {object} [o.model]  換用有骨架的外部模型：{ root（已縮放對齊本檔的狼身座標：腳在 y=0、頭朝 +z）, material,
 *   restTips（模型四個腳掌著地點的靜止位置，鍵 LH／LF／RH／RF）, feet（步態用的四個腳位 [x, z]，順序同 legs）}。
 *   程序化的身體、頭、尾與鏈甲照算但不畫，每幀的姿勢交給 wolf-rig.js 換算成骨頭變換（GPU 蒙皮）。
 */
export function createWolfBody({ leader = false, king = false, seed = 0, model = null } = {}) {
  const G = geometries(leader, king);
  const pal = king ? PALETTE.king : leader ? PALETTE.leader : PALETTE.wolf;
  const colors = {
    uCoat: { value: new THREE.Color(pal.coat) }, uSaddle: { value: new THREE.Color(pal.saddle) },
    uCream: { value: new THREE.Color(pal.cream) }, uRust: { value: new THREE.Color(pal.rust) }, uRim: { value: new THREE.Color(pal.rim) }
  };
  const flash = { value: 0 };
  const mats = {
    body: furMaterial('body', colors, leader, flash, king), head: furMaterial('head', colors, leader, flash, king),
    ear: furMaterial('ear', colors, leader, flash), tail: furMaterial('tail', colors, leader, flash)
  };
  mats.ear.side = THREE.DoubleSide;
  const group = new THREE.Group();
  if (leader) group.scale.setScalar(1.3);

  function skin(bind) {
    const g = bind.clone();
    g.setAttribute('rest', bind.attributes.position);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    if (!G.prep.has(bind)) G.prep.set(bind, prepare(bind));
    const m = new THREE.Mesh(g, mats.body);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    group.add(m);
    return { mesh: m, w: G.prep.get(bind) };
  }
  let bodyNear = null, bodyFar = null;
  if (model) group.add(model.root);
  else { bodyNear = skin(G.near); bodyFar = skin(G.far); }
  // 狼王的鏈甲：同一套蒙皮權重，跟著身體一起彎
  let armor = null;
  if (king && !model) {
    const g = G.armor.clone();
    g.setAttribute('rest', G.armor.attributes.position);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    if (!G.prep.has(G.armor)) G.prep.set(G.armor, prepare(G.armor));
    const m = new THREE.Mesh(g, armorMaterial(flash)); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    group.add(m);
    armor = { mesh: m, w: G.prep.get(G.armor) };
  }

  // 頭（含耳、眼、鼻、下顎）掛在頸部樞紐
  const neckPivot = new THREE.Group(); group.add(neckPivot);
  const headJoint = new THREE.Group(); headJoint.position.set(0, 0.17, 0.3); headJoint.scale.setScalar(king ? 1.3 : 1.22); neckPivot.add(headJoint);
  const head = new THREE.Mesh(G.head, mats.head); head.castShadow = true; headJoint.add(head);
  const eyeMat = new THREE.MeshStandardMaterial({ color: king ? 0x5a6068 : 0x1a0800, emissive: pal.eye, emissiveIntensity: 0.4, roughness: 0.25 });
  const pupils = [];
  const dark = new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.45 });
  const ears = [-1, 1].map((s) => {
    const j = new THREE.Group(); j.position.set(s * 0.058, 0.07, -0.05); j.rotation.set(-0.15, s * 0.35, -s * 0.28);
    const e = new THREE.Mesh(king && s < 0 ? G.earNotched : G.ear, mats.ear); e.castShadow = true; j.add(e); headJoint.add(j);
    const eye = new THREE.Mesh(G.eye, eyeMat); eye.position.set(s * (king ? 0.06 : 0.05), king ? 0.034 : 0.035, king ? 0.108 : 0.095); if (king) eye.scale.setScalar(1.15); eye.rotation.set(0, s * 0.45, s * 0.2); headJoint.add(eye);
    if (king) {                                                       // 冷灰色眼睛、鎖定時瞳孔收成一線
      const pu = new THREE.Mesh(G.eye, dark); pu.scale.set(0.3, 1.05, 1.05); pu.position.set(0.004, 0, 0.002); eye.add(pu); pupils.push(pu);
    }
    return j;
  });
  const nose = new THREE.Mesh(G.nose, dark); nose.position.set(0, king ? -0.008 : -0.012, king ? 0.345 : 0.305); if (king) nose.scale.set(1.25, 1.05, 1.1); headJoint.add(nose);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.045, 0.03); headJoint.add(jaw);
  const jawMesh = new THREE.Mesh(G.jaw, mats.head); jawMesh.castShadow = true; jaw.add(jawMesh);

  // 尾巴
  const tailGeo = tailGeometry(pal.coat, pal.tip);
  const tail = new THREE.Mesh(tailGeo, mats.tail); tail.castShadow = true; tail.frustumCulled = false; group.add(tail);
  if (model) { neckPivot.visible = false; tail.visible = false; }   // 外部模型自帶頭與尾：程序化的照算但不畫

  // 接觸陰影
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.45).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.renderOrder = 1; group.add(blob);

  // ---- 腳 ----
  const legs = [];
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    legs.push({ side, end, beat: 0, wx: 0, wz: 0, fx: 0, fz: 0, lx: side * LEG_X, ly: 0, lz: end > 0 ? FRONT_Z : HIND_Z, lift: 0, stance: true, init: false,
      x0: side * LEG_X, z0: end > 0 ? FRONT_Z : HIND_Z });       // x0／z0：這隻腳的靜止腳位（外部模型用它自己的腳位）
  }
  if (model) legs.forEach((L, i) => { L.x0 = L.lx = model.feet[i][0]; L.z0 = L.lz = model.feet[i][1]; });
  const rig = model ? createRigDriver(model.root, group, { restTips: model.restTips }) : null;
  const tailDirs = Array.from({ length: TAIL_RINGS - 1 }, () => [0, 0, -1]);
  const neckE = new THREE.Euler(), neckQ = new THREE.Quaternion(), headQ = new THREE.Quaternion();
  // legs 順序：[L hind, L front, R hind, R front]，與 prepare() 的 leg 索引一致
  const state = { armorFrame: 0, frame: 0, lastBody: null, travel: seed * 3, snap: 0, prevBite: 0, flexPhase: 0, look: 0, ready: false };
  const B = { y: 0, pitch: 0, roll: 0, flex: 0, x: 0, z: 0, neck: 0, cy: 0.86 };
  const tmp = new THREE.Vector3();
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.2);

  // 身體剛體變換（含脊椎彎曲），把靜止座標 (x,y,z) 變到目前姿勢
  function bodyPoint(x, y, z, out) {
    const a = B.pitch + B.flex * Math.tanh(z * 4);
    const ca = Math.cos(a), sa = Math.sin(a);
    let yy = y - B.cy, zz = z;
    let y1 = yy * ca - zz * sa, z1 = yy * sa + zz * ca;
    const cr = Math.cos(B.roll), sr = Math.sin(B.roll);
    const x2 = x * cr - y1 * sr, y2 = x * sr + y1 * cr;
    out[0] = x2 + B.x; out[1] = y2 + B.cy + B.y; out[2] = z1 + B.z;
  }

  function gaitParams(speed) {
    // 走（側對步）→ 小跑（對角步）→ 奔跑（旋轉襲步）
    if (speed < 2.2) return { stride: 0.78, duty: 0.62, beats: [0, 0.25, 0.5, 0.75], lift: 0.09 };
    if (speed < 4.6) return { stride: 1.15, duty: 0.5, beats: [0.5, 0, 0, 0.5], lift: 0.12 };
    return { stride: 1.75, duty: 0.4, beats: [0.62, 0.12, 0.52, 0.0], lift: 0.16 };
  }

  const P3 = [0, 0, 0];
  function update(w, dt, t, ctx) {
    const s = group.scale.x;
    const hx = Math.sin(w.heading), hz = Math.cos(w.heading);
    const rootX = w.x, rootZ = w.z, rootY = group.position.y;
    flash.value = Math.max(0, w.flash);
    if (model && model.material.emissive) model.material.emissive.setRGB(0.55 * flash.value, 0.1 * flash.value, 0.06 * flash.value);   // 受擊閃紅
    // ---- 可見度與遠近細節 ----
    sphere.center.set(rootX, rootY + 0.8 * s, rootZ); sphere.radius = 1.2 * s;
    vp.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    const d2 = ctx.camera.position.distanceToSquared(sphere.center);
    const visible = frustum.intersectsSphere(sphere) && d2 < 260 * 260;
    const close = d2 < (king ? 45 * 45 : 18 * 18);
    if (visible || !state.ready) {           // 看不到時保留上一幀的模型（鳥瞰暫停時也有東西可看）
      if (bodyFar !== bodyNear) { bodyNear.mesh.visible = close; bodyFar.mesh.visible = !close; }
    }

    // ---- 姿勢參數 ----
    const fall = w.fall || 0, lie = w.lie * (1 - fall);
    const ov = w.pose || NO_POSE;                  // 狼王的招式姿勢（伏低、人立、張口……）
    const lunge = w.biteWind > 0 ? 1 - w.biteWind / (w.biteWindMax || 0.35) : 0;
    if (state.prevBite > 0 && w.biteWind <= 0) state.snap = 0.28;   // 咬下去的一瞬間
    state.prevBite = w.biteWind;
    if (state.snap > 0) state.snap = Math.max(0, state.snap - dt);
    const snap = state.snap > 0 ? Math.sin((state.snap / 0.28) * PI) : 0;
    const speed = w.speedNow;
    const kb = Math.hypot(w.kbx, w.kbz);
    // 擊退在區域座標中的方向（往後被推→身體後仰）
    const kbLocalZ = kb > 0.01 ? (w.kbx * hx + w.kbz * hz) / kb : 0;
    const kbLocalX = kb > 0.01 ? (w.kbx * hz - w.kbz * hx) / kb : 0;
    const kbAmt = Math.min(1, kb / 6);
    const gp = gaitParams(speed);
    state.travel += speed * dt / s;
    const gait = state.travel / gp.stride;
    const run = smoothstep(speed, 2.0, 5.2);
    const hunting = w.state === 'hunt' || w.state === 'track';

    B.y = -0.4 * lie - 0.05 * w.sniff * (1 - lie) - 0.08 * lunge * (1 - snap) + 0.035 * Math.abs(Math.sin(gait * PI * 2)) * run
      - 0.06 * kbAmt + 0.02 * Math.sin(t * 2 + seed) * (1 - Math.min(1, speed));
    B.pitch = 0.1 * w.sniff * (1 - lie) + 0.12 * lunge - 0.22 * snap + 0.12 * kbAmt * -kbLocalZ + 0.06 * lie;
    B.flex = (0.1 * Math.sin(gait * PI * 2) * smoothstep(speed, 4.2, 5.4));
    B.roll = 0.03 * Math.sin(gait * PI * 2) * (1 - run) * smoothstep(speed, 0.2, 1) + 0.18 * kbAmt * kbLocalX;
    B.z = 0.18 * snap + 0.06 * lunge - 0.08 * kbAmt * -kbLocalZ;
    B.x = 0;
    B.y += -0.17 * ov.crouch + 0.1 * ov.rear;
    if (model) B.y -= 0.04 * smoothstep(speed, 1.5, 4);
    if (model) B.y += 0.2 * ov.rear;                     // 模型身體較長（髖部在 z≈−0.76），人立時繞身體中心後仰會把髖部壓進地面：補回來   // 外部模型的腿在站姿幾乎打直：小跑以上把身體壓低一點，腿才搆得到鎖在地上的腳
    B.pitch += 0.1 * ov.crouch - 0.62 * ov.rear + ov.pitch;
    B.roll += ov.roll;
    // 倒地：側翻並貼地
    if (fall > 0.001) {
      B.roll = lerp(B.roll, 1.42, fall);
      B.y = lerp(B.y, -0.6, fall);
      B.pitch = lerp(B.pitch, 0.05, fall);
    }

    // ---- 腳掌：站立相鎖在世界座標，擺動相飛向下一個落點 ----
    const cosH = Math.cos(w.heading), sinH = Math.sin(w.heading);
    const toWorld = (lx, lz) => [rootX + (lx * cosH + lz * sinH) * s, rootZ + (-lx * sinH + lz * cosH) * s];
    const toLocal = (wx, wz) => { const dx = (wx - rootX) / s, dz = (wz - rootZ) / s; return [dx * cosH - dz * sinH, dx * sinH + dz * cosH]; };
    let fy = 0, hy = 0;
    legs.forEach((L, i) => {
      const [rx, rz] = toWorld(L.x0, L.z0);
      if (!L.init || !state.ready) { L.wx = L.fx = rx; L.wz = L.fz = rz; L.init = true; }
      if (fall > 0.3 || !visible || w.air > 0.05) {
        // 倒地或看不到：腳跟著身體，不鎖地
        L.wx = rx; L.wz = rz; L.stance = true; L.lift = 0;
      } else if (speed > 0.25) {
        const ph = gait + gp.beats[i];
        const phase = ph - Math.floor(ph);
        const stance = phase < gp.duty;
        const ahead = gp.duty * gp.stride * 0.5 * s;
        const tx = rx + hx * ahead, tz = rz + hz * ahead;
        if (stance && !L.stance) { L.wx = tx; L.wz = tz; }            // 落地
        if (!stance && L.stance) { L.fx = L.wx; L.fz = L.wz; }        // 離地
        L.stance = stance;
        if (stance) {
          if (Math.hypot(L.wx - rx, L.wz - rz) > 0.7 * s) { L.wx = rx; L.wz = rz; } // 被推太遠就重踩
          L.lift = 0;
        } else {
          const u = (phase - gp.duty) / (1 - gp.duty), e = u * u * (3 - 2 * u);
          L.wx = lerp(L.fx, tx, e); L.wz = lerp(L.fz, tz, e);
          L.lift = Math.pow(Math.sin(PI * u), 2) * gp.lift;
        }
      } else {
        // 停下：離靜止位置太遠的腳補一步
        const dd = Math.hypot(L.wx - rx, L.wz - rz);
        const k = Math.min(1, dt * 9);
        if (dd > 0.06 * s || kb > 0.5) { L.wx = lerp(L.wx, rx, k); L.wz = lerp(L.wz, rz, k); L.lift = Math.min(0.07, dd * 0.6); }
        else L.lift = Math.max(0, L.lift - dt * 0.6);
        L.stance = true;
      }
      const [lx, lz] = toLocal(L.wx, L.wz);
      L.lx = lx; L.lz = lz;
      L.ly = (ctx.heightAt(L.wx, L.wz) - rootY) / s + L.lift + (L.end > 0 ? 0.42 * ov.rear : 0);
      if (w.air > 0.05) L.ly = 0.1 + (L.end > 0 ? 0.08 : 0.02);
      if (L.end > 0 && ov.rear > 0) L.lz += 0.12 * ov.rear;
      if (model && L.end < 0 && ov.rear > 0) L.lz += 0.26 * ov.rear;   // 模型人立時髖部往前移約 0.26：後腳跟著收到身體下面
      if (L.end > 0) fy += L.ly * 0.5; else hy += L.ly * 0.5;
    });
    state.ready = true;
    // 身體依前後腳高度貼合坡面
    B.y += (fy + hy) * 0.5 * (1 - fall);
    B.pitch += -Math.atan2(fy - hy, legs[1].z0 - legs[0].z0) * (1 - fall);   // 前後腳距（外部模型用它自己的腳位）
    // 趴下：前腳往前伸、後腳收在身下
    const lieF = lie;

    // ---- 變形身體 ----
    const pawB = legs.map((L) => {
      // 倒地時腳掌位置＝身體帶著走＋踢腿
      bodyPoint(L.x0, PAW_Y + 0.25, L.z0, P3);
      const kick = fall > 0 ? Math.sin(t * 13 + L.side + L.end * 2) * 0.12 * fall : 0;
      const bx = P3[0] + L.side * 0.25 * fall, by = P3[1] - 0.25 + kick, bz = P3[2] + kick * L.end;
      const lzLie = L.lz + (L.end > 0 ? 0.22 : 0.06) * lieF;
      return [lerp(L.lx, bx, fall), lerp(L.ly, by, fall), lerp(lzLie, bz, fall), L.lift];
    });
    const body = !visible || !bodyNear ? null : bodyNear.mesh.visible ? bodyNear : bodyFar;
    const deform = (body, every) => {
      const g = body.mesh.geometry, rest = g.attributes.rest, out = g.attributes.position;
      const { leg, wLeg, wPaw, wNeck, wKnee } = body.w;
      const neckA = B.neck;
      // 內聯的 bodyPoint（逐頂點，直接讀寫陣列）
      const R = rest.array, O = out.array, flexT = body.w.flexT, cy = B.cy;
      const cr = Math.cos(B.roll), sr = Math.sin(B.roll), by = B.cy + B.y;
      const lieHind = 0.18 * lieF;
      for (let i = 0, n = rest.count; i < n; i++) {
        const k3 = i * 3, x = R[k3], y = R[k3 + 1], z = R[k3 + 2];
        let yy = y, zz = z;
        const wn = wNeck[i];
        if (wn > 0) {
          const py = y - 0.92, pz = z - 0.42, ang = neckA * wn, c = Math.cos(ang), sn = Math.sin(ang);
          yy = 0.92 + py * c - pz * sn; zz = 0.42 + py * sn + pz * c;
        }
        const ang = B.pitch + B.flex * flexT[i], ca = Math.cos(ang), sa = Math.sin(ang);
        const y0 = yy - cy, y1 = y0 * ca - zz * sa;
        let X = x * cr - y1 * sr + B.x, Y = x * sr + y1 * cr + by, Z = y0 * sa + zz * ca + B.z;
        const wl = wLeg[i];
        if (wl > 0) {
          const li = leg[i], L = legs[li], pb = pawB[li];
          const restZ = L.end > 0 ? FRONT_Z : HIND_Z;
          const wp = wl > wPaw[i] ? wl : wPaw[i];
          X += (pb[0] + x - L.side * LEG_X - X) * wp;
          Y += (pb[1] + y - PAW_Y - Y) * wp;
          Z += (pb[2] + z - restZ - Z) * wp - wKnee[i] * (pb[3] * 1.4 + (L.end > 0 ? 0 : lieHind));
        }
        O[k3] = X; O[k3 + 1] = Y; O[k3 + 2] = Z;
      }
      out.needsUpdate = true;
      // 法線每兩幀重算一次（各隻錯開），身體姿勢的變化在一幀內看不出差別
      if (every) g.computeVertexNormals();
    };
    if (body) {
      deform(body, ((state.frame++ + (seed | 0)) & 1) === 0 || body !== state.lastBody);
      state.lastBody = body;
      if (armor && armor.mesh.visible) deform(armor, ((state.armorFrame++) & 1) === 1);
    }

    // ---- 頭頸 ----
    const hunt = hunting ? 1 : 0;
    const howl = Math.min(1, w.howl);
    const sniff = w.sniff * (1 - lie);
    B.neck = -howl * 0.75 + sniff * 0.55 + lie * 0.25 + lunge * 0.06 - snap * 0.1 + hunt * 0.12 * (1 - sniff) + 0.3 * ov.crouch - 0.35 * ov.rear + ov.neck - (king ? 0.14 : 0);
    bodyPoint(0, 0.92, 0.42, P3);
    neckPivot.position.set(P3[0], P3[1], P3[2]);
    neckPivot.rotation.set(B.pitch + B.flex + B.neck, 0, B.roll, 'ZXY');
    headJoint.rotation.x = -howl * 0.4 + sniff * 0.4 - lunge * 0.38 + Math.sin(t * 1.3 + seed) * 0.03 * (1 - howl);
    headJoint.position.z = 0.3 + 0.06 * snap + 0.03 * lunge;
    state.look += ((ctx.lookAt != null ? ctx.lookAt : Math.sin(t * 0.4 + seed) * 0.25) - state.look) * Math.min(1, dt * 4);
    headJoint.rotation.y = clamp(state.look, -0.7, 0.7) * (1 - fall);
    jaw.rotation.x = 0.05 + howl * 0.45 + lunge * 0.5 + snap * 0.7 * (1 - lunge) + (hunt && speed > 3 ? 0.18 : 0) + ov.jaw;
    headJoint.rotation.x += ov.head;
    for (const pu of pupils) pu.scale.x = ov.lock > 0.5 ? 0.12 : 0.34;
    // 耳朵：獵殺時壓平向後，警戒時豎直轉動
    ears.forEach((e, i) => {
      const sgn = i ? 1 : -1;
      e.rotation.x = -0.15 - hunt * 0.55 * (1 - howl) - fall * 0.6;
      e.rotation.y = sgn * (0.35 + 0.15 * Math.sin(t * 1.7 + seed + i));
    });

    // ---- 尾巴 ----
    {
      const attr = tailGeo.attributes.position;
      bodyPoint(0, 0.9, -0.56, P3);
      let x = P3[0], y = P3[1], z = P3[2];
      const rhythm = gait * PI * 2;
      const raise = hunt * 0.55 + run * 0.25 - lie * 0.3 - fall * 0.2 + (w.leader || king ? 0.15 : 0) + ov.tail;
      let n = 0;
      for (let k = 0; k < TAIL_RINGS; k++) {
        const f = k / (TAIL_RINGS - 1);
        const sway = 0.25 * Math.sin(t * (speed > 0.3 ? 7 : 1.6) + seed - 2.2 * f) * (0.4 + f) + 0.12 * Math.sin(rhythm - 2.5 * f) * run
          + ov.tailSwing * (0.3 + f) * Math.sin(t * 16 - 2 * f);
        const bend = -0.55 - B.pitch + raise * (1 - f * 0.6) - 0.5 * f * (1 - run) * (1 - hunt); // 自然下垂、尾端微捲
        const ax = Math.sin(sway), ay = Math.cos(sway) * Math.sin(bend), az = -Math.cos(sway) * Math.cos(bend);
        const len = 0.032;
        if (k > 0) { x += ax * len; y += ay * len; z += az * len; const d = tailDirs[k - 1]; d[0] = ax; d[1] = ay; d[2] = az; }
        if (model) continue;
        const r = (0.035 + 0.06 * Math.sin(PI * Math.pow(f, 0.55))) * (1 - 0.8 * smoothstep(f, 0.72, 1)) * (k === TAIL_RINGS - 1 ? 0.3 : 1) * (king ? 1.35 : 1);
        // 環的局部座標：垂直於尾巴走向
        let sx = -az, sz = ax; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        const ux = ay * sz, uy = az * sx - ax * sz, uz = -ay * sx;
        for (let j = 0; j < TAIL_SIDES; j++) {
          const a = (j / TAIL_SIDES) * PI * 2, cu = Math.cos(a), su = Math.sin(a);
          attr.setXYZ(n++, x + r * (cu * sx + su * ux), y + r * su * uy, z + r * (cu * sz + su * uz));
        }
      }
      if (!model) {
        attr.needsUpdate = true;
        tailGeo.computeVertexNormals();
        tailGeo.computeBoundingSphere();
      }
    }
    // ---- 外部模型：把上面算好的姿勢交給骨架 ----
    if (rig && (visible || !state.rigReady)) {
      state.rigReady = true;
      // 狼王的頸部本來就壓低 0.14（程序化頭的造型），模型的靜止姿勢已經是自己的頭位，扣掉這個基準
      neckE.set(B.pitch + B.flex + B.neck + (king ? 0.14 : 0), 0, B.roll, 'ZXY');
      neckQ.setFromEuler(neckE);
      headQ.setFromEuler(headJoint.rotation);
      rig.update({ B, bodyPoint, pawB, neckQ, headQ, jawX: jaw.rotation.x, tailDirs });
    }
    blob.position.set(0, (fy + hy) * 0.5 + 0.02, -0.04);
    blob.material.opacity = 0.9 - 0.4 * fall;
    blob.scale.set(1 + fall * 0.8, 1, 1);
  }

  // 頭部的世界座標（Boss 名牌掛在這裡）：有骨架的模型取 head 骨頭，程序化狼取頭部樞紐
  const headNode = rig ? rig.bones.head : headJoint;
  function headWorld(out) { headNode.updateWorldMatrix(true, false); return headNode.getWorldPosition(out); }
  return { group, eyeMat, update, headWorld, armor: armor && armor.mesh };
}
const NO_POSE = { crouch: 0, rear: 0, pitch: 0, roll: 0, neck: 0, head: 0, jaw: 0, lock: 0, tail: 0, tailSwing: 0 };
