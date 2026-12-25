// 第 028 層 NPC 的雕塑式身體：做法同第 41 層的貓與本層的狼——基本形（橢球、圓錐膠囊、圓角方塊）以 smooth union
// 合成距離場，再用 surface nets 取出一整塊平滑表面；衣服、皮革、金屬、頭髮、毛皮分層疊在身體外，
// 每個頂點依最近的基本形上色並標記材質種類，shader 依種類畫布紋、皮革、毛流與邊緣光。
// 身體、頭、上臂、前臂各自成塊，關節處重疊；手臂用兩段 IK 指到目標（擦燈、打鐵、在桌上畫陣形、寫記錄）。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';

export const K = { SKIN: 0, CLOTH: 1, LEATHER: 2, METAL: 3, HAIR: 4, FUR: 5 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- 距離場基本形 ----------------
function rotInv(r) {
  if (!r) return null;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])).invert().elements;
  return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
}
const PR = {
  sph(c, r) { return { a: [c, r], f: (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r, bb: [c[0] - r, c[0] + r, c[1] - r, c[1] + r, c[2] - r, c[2] + r] }; },
  ell(c, r, rot) {
    const R = rotInv(rot), ext = Math.max(r[0], r[1], r[2]);
    return {
      a: [c, r, rot || 0],
      f: (x, y, z) => {
        let X = x - c[0], Y = y - c[1], Z = z - c[2];
        if (R) { const a = R[0] * X + R[1] * Y + R[2] * Z, b = R[3] * X + R[4] * Y + R[5] * Z, d = R[6] * X + R[7] * Y + R[8] * Z; X = a; Y = b; Z = d; }
        const k0 = Math.sqrt((X / r[0]) ** 2 + (Y / r[1]) ** 2 + (Z / r[2]) ** 2), k1 = Math.sqrt((X / (r[0] * r[0])) ** 2 + (Y / (r[1] * r[1])) ** 2 + (Z / (r[2] * r[2])) ** 2);
        return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
      },
      bb: R ? [c[0] - ext, c[0] + ext, c[1] - ext, c[1] + ext, c[2] - ext, c[2] + ext] : [c[0] - r[0], c[0] + r[0], c[1] - r[1], c[1] + r[1], c[2] - r[2], c[2] + r[2]]
    };
  },
  cap(a, b, ra, rb = ra) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz || 1e-9, m = Math.max(ra, rb);
    return {
      a: [a, b, ra, rb],
      f: (x, y, z) => {
        const px = x - a[0], py = y - a[1], pz = z - a[2];
        const t = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
        return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
      },
      bb: [Math.min(a[0], b[0]) - m, Math.max(a[0], b[0]) + m, Math.min(a[1], b[1]) - m, Math.max(a[1], b[1]) + m, Math.min(a[2], b[2]) - m, Math.max(a[2], b[2]) + m]
    };
  },
  box(c, h, r = 0.01, rot) {
    const R = rotInv(rot), ext = Math.hypot(h[0], h[1], h[2]);
    return {
      a: [c, h, r, rot || 0],
      f: (x, y, z) => {
        let X = x - c[0], Y = y - c[1], Z = z - c[2];
        if (R) { const a = R[0] * X + R[1] * Y + R[2] * Z, b = R[3] * X + R[4] * Y + R[5] * Z, d = R[6] * X + R[7] * Y + R[8] * Z; X = a; Y = b; Z = d; }
        const qx = Math.abs(X) - h[0] + r, qy = Math.abs(Y) - h[1] + r, qz = Math.abs(Z) - h[2] + r;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
      },
      bb: R ? [c[0] - ext, c[0] + ext, c[1] - ext, c[1] + ext, c[2] - ext, c[2] + ext] : [c[0] - h[0], c[0] + h[0], c[1] - h[1], c[1] + h[1], c[2] - h[2], c[2] + h[2]]
    };
  }
};
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

/** 雕塑：每個基本形帶顏色、材質種類、與前面融合的半徑 k；layer 不同的部件各自先合併（含各自的挖空），最後再接起來。 */
export class Sculpt {
  constructor() { this.prims = []; this.layer = 0; }
  setLayer(l) { this.layer = l; return this; }
  _push(p, col, kind, k, op, paint) { this.prims.push({ ...p, col: new THREE.Color(col), kind, k, op, paint, layer: this.layer }); return this; }
  sph(c, r, col, kind, k = 0.02, paint) { return this._push(PR.sph(c, r), col, kind, k, 'add', paint); }
  ell(c, r, col, kind, k = 0.02, rot, paint) { return this._push(PR.ell(c, r, rot), col, kind, k, 'add', paint); }
  cap(a, b, ra, rb, col, kind, k = 0.02, paint) { return this._push(PR.cap(a, b, ra, rb), col, kind, k, 'add', paint); }
  box(c, h, r, col, kind, k = 0.01, rot, paint) { return this._push(PR.box(c, h, r, rot), col, kind, k, 'add', paint); }
  cutSph(c, r, k = 0.01) { return this._push(PR.sph(c, r), 0, 0, k, 'sub'); }
  cutEll(c, r, k = 0.01, rot) { return this._push(PR.ell(c, r, rot), 0, 0, k, 'sub'); }
  cutBox(c, h, r = 0.005, k = 0.01, rot) { return this._push(PR.box(c, h, r, rot), 0, 0, k, 'sub'); }
  cutCap(a, b, ra, rb, k = 0.005) { return this._push(PR.cap(a, b, ra, rb), 0, 0, k, 'sub'); }

  _layers() {
    const L = new Map();
    for (const p of this.prims) { if (!L.has(p.layer)) L.set(p.layer, []); L.get(p.layer).push(p); }
    return [...L.values()];
  }
  /** 這個雕塑的指紋：形狀、顏色、塗色、層次、格子大小，以及產生它的程式，差 0.001 公釐以上就是另一個。 */
  key(step) { return `${this.prims.length}-${hash(JSON.stringify([MAKER, step, this.prims.map((p) => [p.op, p.layer, p.k, p.kind, p.col.getHex(), p.paint ? painted(p) : 0, p.a])], (_, v) => (typeof v === 'number' ? micron(v) : v)))}`; }
  /** 回傳 BufferGeometry（含 color 與 aKind）。有烘好的（Sculpt.baked，只在外殼裡，見 seed-lite.js）就用，沒有或指紋不合就現算。 */
  mesh(step) { return Sculpt.baked?.(this.key(step)) ?? this.sculpt(step); }
  sculpt(step) {
    const layers = this._layers();
    const M = 0.05;
    const near = (p, x, y, z) => {
      const b = p.bb, dx = Math.max(b[0] - x, 0, x - b[1]), dy = Math.max(b[2] - y, 0, y - b[3]), dz = Math.max(b[4] - z, 0, z - b[5]);
      return Math.max(dx, dy, dz);
    };
    const layerD = (ps, x, y, z) => {
      let d = 1e9;
      for (const p of ps) {
        const o = near(p, x, y, z);
        if (p.op === 'sub') { if (o > p.k + 0.002) continue; d = smax(d, -p.f(x, y, z), p.k); }
        else d = smin(d, o > M ? o : p.f(x, y, z), p.k);
      }
      return d;
    };
    const field = (x, y, z) => { let d = 1e9; for (const ps of layers) d = smin(d, layerD(ps, x, y, z), 0.008); return d; };
    let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (const p of this.prims) if (p.op === 'add') for (let i = 0; i < 6; i++) bb[i] = i % 2 ? Math.max(bb[i], p.bb[i]) : Math.min(bb[i], p.bb[i]);
    const pad = 0.03;
    const g = surfaceNets(field, step, [bb[0] - pad, bb[1] + pad], [bb[2] - pad, bb[3] + pad], [bb[4] - pad, bb[5] + pad]);
    // 上色：先找最近的「層」，再在層內找最近的基本形
    const pos = g.attributes.position, n = pos.count;
    const col = new Float32Array(n * 3), kind = new Float32Array(n), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let bestL = null, bd = 1e9;
      for (const ps of layers) { const d = layerD(ps, x, y, z); if (d < bd) { bd = d; bestL = ps; } }
      let best = null; bd = 1e9;
      for (const p of bestL) { if (p.op === 'sub' || near(p, x, y, z) > 0.04) continue; const d = p.f(x, y, z); if (d < bd) { bd = d; best = p; } }
      if (!best) best = bestL.find((p) => p.op === 'add');
      c.copy(best.col); if (best.paint) best.paint(x, y, z, c);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; kind[i] = best.kind;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    return g;
  }
}

/** sin、cos 的最後一位各家瀏覽器不一樣：取指紋前只留到百萬分之一。 */
const micron = (v) => Number(v.toFixed(6));
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(16); };
/** 函式的程式與它的 from（裡面再叫的函式、從外面帶進來的值），一路往下。 */
const code = (x) => (typeof x === 'function' ? x.toString() + (x.from ?? []).map(code).join() : JSON.stringify(x) ?? '');
/**
 * 塗色函式的樣子：它的程式，加上在自己範圍裡每 1.8 公分實際塗出來的顏色。取樣會漏掉細的花紋，所以塗色函式用到的函式與常數
 * 要寫在它的 from；npc-bodies.test.mjs 會檢查有沒有漏。
 */
function painted({ paint, bb: exact, col }) {
  const bb = exact.map(micron);
  const c = new THREE.Color(), n = [0, 1, 2].map((a) => Math.min(40, Math.max(2, Math.ceil((bb[a * 2 + 1] - bb[a * 2]) / 0.018)))), at = (a, i) => bb[a * 2] + (bb[a * 2 + 1] - bb[a * 2]) * (i + 0.5) / n[a];
  let h = 2166136261;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    c.copy(col); paint(at(0, i), at(1, j), at(2, k), c);
    for (const v of [c.r, c.g, c.b]) h = Math.imul(h ^ Math.round(v * 4095), 16777619);
  }
  return hash(code(paint)) + (h >>> 0).toString(16);
}
/** 把雕塑變成網格的程式本身。改了任何一段，烘好的就不能用。多用一個函式就要加進來，npc-bodies.test.mjs 會檢查。 */
const MAKER = hash([THREE.REVISION, Sculpt.prototype._push, Sculpt.prototype.sculpt, Sculpt.prototype._layers, surfaceNets, smin, smax, clamp, rotInv, ...Object.values(PR)].join());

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

// ---------------- 材質：依種類畫細節 ----------------
const NOISE = `
float nh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float nn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(nh(i), nh(i + vec3(1,0,0)), f.x), mix(nh(i + vec3(0,1,0)), nh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(nh(i + vec3(0,0,1)), nh(i + vec3(1,0,1)), f.x), mix(nh(i + vec3(0,1,1)), nh(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
let sharedMat = null;
// 走路：身體是一整塊雕塑網格（腿沒有骨頭），改在頂點 shader 裡把髖以下的頂點繞髖關節前後擺、膝以下再往後彎。
// 左右腿依 x 的正負分開，越靠中線權重越小（裙子、長外套的中間不會撕開）。uWalk = (大腿擺幅 rad, 相位, 膝彎幅度, 0)。
const WALK_GLSL = `
uniform vec4 uWalk;
vec2 wRot(vec2 d, float a) { float c = cos(a), s = sin(a); return vec2(d.x * c + d.y * s, -d.x * s + d.y * c); }
vec2 wAng(vec3 p) {
  float sg = p.x < 0.0 ? -1.0 : 1.0, w = clamp(abs(p.x) / 0.075, 0.0, 1.0);
  // 離腿軸遠的是衣襬（斗篷、棉甲下擺、裙子）：膝以上只跟著擺一點點，免得整片布被腿掀起來；靴子與腳一律全擺
  float ax = length(vec2(abs(p.x) - 0.1, p.z - 0.012));
  w *= mix(1.0, smoothstep(0.17, 0.1, ax), smoothstep(0.24, 0.32, p.y));
  float A = uWalk.x * sin(uWalk.y) * sg * w * smoothstep(0.97, 0.8, p.y);
  float Kn = uWalk.z * max(0.0, sg * cos(uWalk.y)) * w * smoothstep(0.58, 0.44, p.y);
  return vec2(A, Kn);
}
vec3 walkP(vec3 p) {
  if (uWalk.x == 0.0 || p.y > 0.97) return p;
  vec2 a = wAng(p);
  vec2 d = vec2(p.y - 0.5, p.z - 0.012); d = wRot(d, -a.y); p.y = d.x + 0.5; p.z = d.y + 0.012;
  d = vec2(p.y - 0.93, p.z); d = wRot(d, a.x); p.y = d.x + 0.93; p.z = d.y;
  return p;
}
vec3 walkN(vec3 p, vec3 n) {
  if (uWalk.x == 0.0 || p.y > 0.97) return n;
  vec2 a = wAng(p);
  n.yz = wRot(n.yz, -a.y); n.yz = wRot(n.yz, a.x);
  return n;
}
`;
function patchWalk(sh, uWalk) {
  sh.uniforms.uWalk = uWalk;
  sh.vertexShader = WALK_GLSL + sh.vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = walkN(position, objectNormal);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = walkP(position);');
}
/** 會走路的身體材質（每人一份、共用同一支 shader 程式）；另附陰影用的深度材質。 */
export function npcWalkMaterial(uWalk) {
  const base = npcMaterial();
  const m = base.clone();
  m.onBeforeCompile = (sh, r) => { base.onBeforeCompile(sh, r); patchWalk(sh, uWalk); };
  m.customProgramCacheKey = () => 'npc-sculpt-walk';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => patchWalk(sh, uWalk);
  depth.customProgramCacheKey = () => 'npc-walk-depth';
  return { mat: m, depth };
}
export function npcMaterial() {
  if (sharedMat) return sharedMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aKind;\nvarying float vKind;\nvarying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vObj = position;');
    sh.fragmentShader = 'varying float vKind;\nvarying vec3 vObj;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p = vObj; float k = vKind;
          if (k < 0.5) {
            diffuseColor.rgb *= 0.93 + 0.1 * nn(p * 70.0);
          } else if (k < 1.5) {
            float weave = sin(p.x * 700.0 + p.y * 300.0) * sin(p.y * 700.0 - p.z * 300.0);
            diffuseColor.rgb *= 0.92 + 0.05 * weave + 0.16 * (nn(p * 9.0) - 0.5) + 0.08 * (nn(p * 40.0) - 0.5);
          } else if (k < 2.5) {
            diffuseColor.rgb *= 0.82 + 0.26 * nn(p * 55.0) + 0.1 * (nn(p * 8.0) - 0.5);
          } else if (k < 3.5) {
            diffuseColor.rgb *= 0.85 + 0.25 * nn(p * 25.0);
          } else if (k < 4.5) {
            diffuseColor.rgb *= 0.74 + 0.4 * nn(vec3(p.x * 220.0, p.y * 18.0, p.z * 220.0));
          } else {
            float fur = nn(vec3(p.x * 120.0, p.y * 22.0, p.z * 120.0));
            diffuseColor.rgb *= 0.6 + 0.6 * fur * fur + 0.15 * (nn(p * 10.0) - 0.5);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = vKind > 2.5 && vKind < 3.5 ? 0.36 : (vKind < 0.5 ? 0.6 : (vKind > 1.5 && vKind < 2.5 ? 0.5 : (vKind > 3.5 && vKind < 4.5 ? 0.55 : 0.92)));`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = vKind > 2.5 && vKind < 3.5 ? 0.85 : 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
          float soft = (vKind > 0.5 && vKind < 1.5) || vKind > 4.5 ? 0.32 : (vKind < 0.5 ? 0.18 : 0.1);
          totalEmissiveRadiance += diffuseColor.rgb * rim * soft;
        }`);
  };
  m.customProgramCacheKey = () => 'npc-sculpt';
  sharedMat = m;
  return m;
}

// ---------------- 骨架：兩段 IK、看向 ----------------
const Y_ = new THREE.Vector3(), Z_ = new THREE.Vector3(), X_ = new THREE.Vector3(), M_ = new THREE.Matrix4();
/** 讓部件的 -Y 軸由 from 指向 to，+Z 朝 pole。 */
function orient(obj, from, to, pole) {
  Y_.copy(from).sub(to).normalize();
  Z_.copy(pole).addScaledVector(Y_, -pole.dot(Y_));
  if (Z_.lengthSq() < 1e-6) Z_.set(0, 0, 1).addScaledVector(Y_, -Y_.z);
  Z_.normalize();
  X_.crossVectors(Y_, Z_);
  M_.makeBasis(X_, Y_, Z_);
  obj.quaternion.setFromRotationMatrix(M_);
  obj.position.copy(from);
}
const D_ = new THREE.Vector3(), P_ = new THREE.Vector3();
export function solveArm(S, T, a, b, pole, outE, outT) {
  D_.copy(T).sub(S); let L = D_.length(); D_.divideScalar(L || 1);
  L = clamp(L, Math.abs(a - b) + 1e-3, a + b - 1e-3);
  outT.copy(S).addScaledVector(D_, L);
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  P_.copy(pole).addScaledVector(D_, -pole.dot(D_)).normalize();
  outE.copy(S).addScaledVector(D_, x).addScaledVector(P_, h);
}

/**
 * 組裝角色。def：{ body: Sculpt, head: Sculpt, upper: [L, R], fore: [L, R], shoulder: [x,y,z], neck: [x,y,z],
 * a, b（上臂、前臂到掌心長）, eyes: [[x,y,z],...] (頭座標), eyeR, props: {L: Object3D, R: Object3D} }
 */
export function assemble(def) {
  const mat = npcMaterial();
  const group = new THREE.Group();
  const root = new THREE.Group(); group.add(root);
  const body = new THREE.Mesh(def.body.mesh(def.step || 0.013), mat); body.castShadow = true; body.receiveShadow = true; root.add(body);
  const headPivot = new THREE.Group(); headPivot.position.set(...def.neck); root.add(headPivot);
  const head = new THREE.Mesh(def.head.mesh(0.0075), mat); head.castShadow = true; headPivot.add(head);
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.3 });
  const eyeI = new THREE.MeshStandardMaterial({ color: def.iris || 0x2a1d14, roughness: 0.15, metalness: 0.1 });
  for (const [x, y, z] of def.eyes) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(def.eyeR || 0.0135, 12, 8), eyeW); w.scale.set(1.05, 0.66, 0.55); w.position.set(x, y, z); head.add(w);
    const i = new THREE.Mesh(new THREE.SphereGeometry((def.eyeR || 0.0135) * 0.62, 10, 8), eyeI); i.position.set(x * 0.96, y, z + (def.eyeR || 0.0135) * 0.42); i.scale.set(1, 1, 0.6); head.add(i);
  }
  const arms = [0, 1].map((s) => {
    const up = new THREE.Mesh(def.upper[s].mesh(0.009), mat), fo = new THREE.Mesh(def.fore[s].mesh(0.0085), mat);
    [up, fo].forEach((m) => { m.castShadow = true; root.add(m); });
    const S = new THREE.Vector3(def.shoulder[0] * (s ? 1 : -1), def.shoulder[1], def.shoulder[2]);
    if (def.props && def.props[s ? 'R' : 'L']) fo.add(def.props[s ? 'R' : 'L']);
    return { up, fo, S, E: new THREE.Vector3(), T: new THREE.Vector3(), Tw: new THREE.Vector3(), target: new THREE.Vector3(S.x * 1.05, S.y - def.a - def.b + 0.02, 0.05), pole: new THREE.Vector3(s ? 0.4 : -0.4, 0, -1) };
  });
  const look = { yaw: 0, pitch: 0, wantYaw: 0, wantPitch: 0 };
  const tmp = new THREE.Vector3();
  return {
    group, root, body, head, headPivot, arms,
    /** 手臂目標（身體座標）平滑追過去，再解 IK。 */
    pose(dt, rate = 10) {
      const k = Math.min(1, dt * rate);
      for (const arm of arms) {
        arm.Tw.lerp(arm.target, arm.Tw.lengthSq() ? k : 1);
        solveArm(arm.S, arm.Tw, def.a, def.b, arm.pole, arm.E, arm.T);
        orient(arm.up, arm.S, arm.E, arm.pole);
        orient(arm.fo, arm.E, arm.T, arm.pole);
      }
      look.yaw += (look.wantYaw - look.yaw) * Math.min(1, dt * 4);
      look.pitch += (look.wantPitch - look.pitch) * Math.min(1, dt * 4);
      headPivot.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    },
    /** 頭看向身體座標中的一點（限制角度）。 */
    lookAt(p, extraPitch = 0) {
      tmp.copy(p).sub(headPivot.position);
      look.wantYaw = clamp(Math.atan2(tmp.x, tmp.z), -1.0, 1.0);
      look.wantPitch = clamp(-Math.atan2(tmp.y - 0.1, Math.hypot(tmp.x, tmp.z)) + extraPitch, -0.6, 0.6);
    },
    look
  };
}
