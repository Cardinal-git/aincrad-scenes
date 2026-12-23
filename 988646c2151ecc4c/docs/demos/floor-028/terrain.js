// 第 028 層地面高度（純函式，不依賴 three.js）：遊戲（world.js）和離線烘焙腳本（tools/bake-cliff.mjs）共用同一份，
// 烘焙出的北側崖壁腳才會剛好貼在遊戲的地面上。
// AI-assisted（Claude），human_curator: @clktease。
export const MAP_HALF = 130;          // 260 m × 260 m 的一小片狼之原（全層直徑 7.3 km）
// 2026-12 擴建：城牆由 72×60 m 擴到 120×96 m（舊城核心——廣場、狼燈亭、鍛冶場、道具屋——原地不動，新街區在西、東、南三側）
export const TOWN = { x0: -60, x1: 60, z0: 140, z1: 236, y: 1.2, plaza: [0, 168], gateHalf: 2.9 };

// 碎石路（南→北蜿蜒）與溪水（西→東），座標 [x, z]，-Z 為北。
export const ROAD = [[0, 139], [0, 124], [0, 110], [4, 84], [-6, 62], [-10, 40], [-3, 18], [8, 0], [10, -22], [2, -46], [-10, -68], [-8, -90], [-2, -112], [0, -126]];
export const STREAM = [[-140, -30], [-96, -14], [-62, -4], [-30, 2], [-6, -6], [18, -18], [46, -28], [78, -22], [106, -8], [140, 2], [166, 12], [190, 18], [202, 17]];
// 2026-12 第四階段：地圖往東延伸成「針葉人狼森林」（x 118～236）；溪水的源頭在林中的水潭（POND）。
export const FOREST = { x0: 118, x1: 236, z0: -100, z1: 100 };
export const POND = [212, 14];
export const POND_FLOOR = -1.7, POND_LEVEL = -0.95;
export const GLADE = { pos: [168, 44], r: 15 };          // 林間空地（鹿群、夜裡的螢火蟲）
export const KILN = [170, -26];                            // 燒炭人的炭窯（黑岩關的炭從這裡來）
export const CAVE = [222, -68];                            // 第五階段：狼王舊巢洞口（東北角岩壁腳）
export const OLD_TREE = [192, -16];                        // 倒下的老杉（巨大倒木與翻起的根盤）
// 2026-12 第二輪試玩回饋：森林裡的小木屋（forest-folk.js）——樵夫埃納爾、獵人希爾德、旅人的避雨小屋；樹不種在空地上
export const CABINS = [
  { id: 'wood', pos: [186, 78], yaw: 0, name: '樵夫小屋' },
  { id: 'hunt', pos: [160, -80], yaw: Math.PI / 2, name: '獵人小屋' },
  { id: 'rest', pos: [214, 84], yaw: Math.PI, name: '避雨小屋' }
];
// 林間小徑：從碎石路（溪北）往東穿過草原進林，通到東北角的岩壁（第五階段的洞穴）
export const TRAIL = [[5, -38], [30, -45], [56, -46], [84, -38], [110, -31], [134, -28], [156, -36], [176, -50], [196, -58], [214, -64]];
export const TRAIL_HALF_W = 1.1;
const NE_RIDGE = [[108, -116], [128, -92], [150, -70]];
/** 林內程度 0～1（林緣 12 m 漸入）：嗅跡 ×1.5、天光變暗都用它。 */
export function forestK(x, z) {
  return smooth(FOREST.x0 - 2, FOREST.x0 + 10, x) * smooth(FOREST.z0 - 4, FOREST.z0 + 8, z) * smooth(FOREST.z1 + 4, FOREST.z1 - 8, z);
}
export const ROAD_HALF_W = 2.4;
export const WATER_HALF_W = 3.4;

// 2026-12 第六階段：草原地標（poi.js）——第一守望者雕像、旅商驛站、半倒的瞭望塔、牧羊人小屋；r＝樹叢與灌木避讓的半徑
export const POIS = {
  statue: { pos: [-16, 118], r: 8, name: '第一守望者像' },
  post: { pos: [20, -40], r: 12, name: '旅商驛站' },
  tower: { pos: [-104, -44], r: 10, name: '半倒的瞭望塔' },
  hut: { pos: [-72, 104], r: 16, name: '牧羊人小屋' }
};
export const LAMB_START = [-54, 40];   // 走失的小羊
export const OUTCROPS = [
  { pos: [-58, -84], h: 7.5, r: 15 },
  { pos: [64, -66], h: 8.5, r: 17 },
  { pos: [-30, 70], h: 6.0, r: 13 },
  { pos: [92, 40], h: 6.5, r: 14 }
];

// ---------- 幾何工具 ----------
export function distToPolyline(x, z, pts) {
  let best = Infinity, bestT = 0, bestI = 0, far = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], ax = a[0], az = a[1], bx = b[0], bz = b[1];
    // 這一段的外框已經比目前最近的還遠：不用細算（結果與逐段細算逐位元相同；far 多留一點點，擋掉捨入誤差）
    const ox = ax < bx ? (x < ax ? ax - x : x > bx ? x - bx : 0) : (x < bx ? bx - x : x > ax ? x - ax : 0);
    const oz = az < bz ? (z < az ? az - z : z > bz ? z - bz : 0) : (z < bz ? bz - z : z > az ? z - az : 0);
    if (ox * ox + oz * oz > far) continue;
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bestT = t; bestI = i; far = d * d * 1.000001 + 1e-9; }
  }
  return { d: best, i: bestI, t: bestT };
}
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function rawHeight(x, z) {
  let h = 2.6 * Math.sin(x * 0.021 + 0.7) * Math.cos(z * 0.017)
        + 1.6 * Math.sin((x + z) * 0.033)
        + 0.8 * Math.cos(x * 0.06 - z * 0.045)
        + 0.35 * Math.sin(x * 0.17 + z * 0.11);
  h += Math.max(0, -z) * 0.035;                // 地形由南往北爬升（README §1）
  for (const o of OUTCROPS) {
    const d2 = (x - o.pos[0]) ** 2 + (z - o.pos[1]) ** 2;
    h += o.h * Math.exp(-d2 / (o.r * o.r));
  }
  // 東側：森林帶（|z| < 104）內把邊緣丘陵推到 x ≈ 236 以外
  // 東北崖壁（scenery.js 的 cliffLines 第二條，models/north-cliff.glb 依舊地形烘焙）附近 26 m 內維持原本的地面，40 m 外才換成森林地形
  const keep = x > 80 && z < -40 ? smooth(26, 40, distToPolyline(x, z, NE_RIDGE).d) : 1;
  const ex = x > 0 ? x - 110 * smooth(126, 104, Math.abs(z)) * smooth(60, 118, x) * keep : x;
  const rim = Math.max(x > 0 ? Math.max(0, ex) : -x, Math.abs(z));
  const fk = forestK(x, z) * keep;
  if (fk > 0) {                                     // 林地：較大的起伏、往東北岩壁爬升
    h += fk * (1.6 * Math.sin(x * 0.045 + 1.3) * Math.sin(z * 0.038 - 0.4) + 0.9 * Math.cos(x * 0.09 + z * 0.07)
      + smooth(150, 236, x) * smooth(40, -80, z) * 7);
    const pd = Math.hypot(x - POND[0], z - POND[1]);
    const pm = 1 - smooth(5, 13, pd);               // 水潭：潭底整成一個碗
    h = h * (1 - pm) + (POND_FLOOR - 0.15 * (1 - pd / 5)) * pm;
  }
  h += smooth(MAP_HALF - 12, MAP_HALF + 20, rim) * 9; // 邊緣丘陵把這片草原圍起來
  h += smooth(TOWN.z1, TOWN.z1 + 50, z) * 16;           // 主城背後（南方）的山
  // 主城台地：城牆範圍內整平，北側一段緩坡從碎石路爬上城門
  const m = smooth(TOWN.x1 + 16, TOWN.x1 + 2.5, Math.abs(x)) * smooth(112, TOWN.z0 - 2, z) * smooth(TOWN.z1 + 16, TOWN.z1 + 3, z);
  if (m > 0) h = h * (1 - m) + TOWN.y * m;
  return h;
}

/** 地面高度（不含狼王大廳）：草原起伏、溪床、碎石路略凹。 */
export function groundHeight(x, z) {
  let h = rawHeight(x, z);
  const s = distToPolyline(x, z, STREAM).d;
  h -= 1.1 * (1 - smooth(2.5, 6.0, s));          // 溪床
  const r = distToPolyline(x, z, ROAD).d;
  h -= 0.12 * (1 - smooth(1.6, ROAD_HALF_W + 0.6, r)); // 碎石路略凹
  if (x > 0 && z < -20) h -= 0.08 * (1 - smooth(0.6, TRAIL_HALF_W + 0.5, distToPolyline(x, z, TRAIL).d));   // 林間小徑踩出的淺溝
  return h;
}

// ---------- 溪上的橋（2026-12 試玩回饋：溪的兩邊要有橋）【本計畫原創】 ----------
// 碎石路過溪處的石拱橋（取代原本的涉水踏石）、西段（瞭望塔與狼穴之間）與東段（森林裡，往林間空地）兩座木板橋。
// u＝沿橋方向（-L/2..L/2），v＝橫向；橋面高度兩端接地、中間拱起。heightAt／surfaceAt／植被避讓都用這裡。
export const BRIDGE_LEN = 14;
const BRIDGE_DEF = [
  { id: 'road', x: 9, kind: 'stone', w: 5.4, rise: 0.75, name: '溪口石橋', alongRoad: true },
  { id: 'west', x: -80, kind: 'wood', w: 2.4, rise: 0.5, name: '西段木橋' },
  { id: 'east', x: 150, kind: 'wood', w: 2.4, rise: 0.5, name: '林中木橋' }
];
let BRIDGE_CACHE = null;
function streamAtX(X) {
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [ax, az] = STREAM[i], [bx, bz] = STREAM[i + 1];
    if ((X - ax) * (X - bx) <= 0) { const t = (X - ax) / (bx - ax); return { x: X, z: az + (bz - az) * t, tx: bx - ax, tz: bz - az }; }
  }
  return null;
}
export function bridges() {
  if (BRIDGE_CACHE) return BRIDGE_CACHE;
  BRIDGE_CACHE = BRIDGE_DEF.map((d) => {
    const s = streamAtX(d.x);
    let ux, uz, cx = s.x, cz = s.z;
    if (d.alongRoad) {
      // 沿碎石路的方向，中心取路與溪的交點（路線最接近溪中心的點）
      let best = null;
      for (let i = 0; i < ROAD.length - 1; i++) {
        const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1];
        for (let k = 0; k <= 200; k++) { const t = k / 200, x = ax + (bx - ax) * t, z = az + (bz - az) * t, dd = distToPolyline(x, z, STREAM).d; if (!best || dd < best.d) best = { d: dd, x, z, tx: bx - ax, tz: bz - az }; }
      }
      cx = best.x; cz = best.z; const l = Math.hypot(best.tx, best.tz); ux = best.tx / l; uz = best.tz / l;
    } else { const l = Math.hypot(s.tx, s.tz); ux = -s.tz / l; uz = s.tx / l; }
    const L = BRIDGE_LEN, hA = groundHeight(cx - ux * L / 2, cz - uz * L / 2), hB = groundHeight(cx + ux * L / 2, cz + uz * L / 2);
    // 水面在橋軸上的範圍（拱洞／橋墩位置用）
    let w0 = 0, w1 = 0;
    for (let u = -L / 2; u <= L / 2; u += 0.1) if (distToPolyline(cx + ux * u, cz + uz * u, STREAM).d < WATER_HALF_W + 0.2) { if (!w0) w0 = u; w1 = u; }
    const water = rawHeight(cx, cz) - 0.5;
    return { ...d, cx, cz, ux, uz, L, hA, hB, w0, w1, water };
  });
  return BRIDGE_CACHE;
}
/** 橋面高度（橋面頂）：兩端接地、中間拱起 rise。 */
export function bridgeDeckY(b, u) { const s = (u + b.L / 2) / b.L; return b.hA + (b.hB - b.hA) * s + b.rise * Math.sin(Math.PI * Math.max(0, Math.min(1, s))) + 0.04; }
/** 站在橋上嗎？是的話回傳 { b, u, v, y }（y＝橋面高度）。pad＞0 時用來讓植被、石頭避開。 */
export function onBridge(x, z, pad = 0) {
  for (const b of bridges()) {
    const dx = x - b.cx, dz = z - b.cz, u = dx * b.ux + dz * b.uz, v = -dx * b.uz + dz * b.ux;
    if (Math.abs(u) <= b.L / 2 + pad && Math.abs(v) <= b.w / 2 + pad) return { b, u, v, y: bridgeDeckY(b, u) };
  }
  return null;
}
