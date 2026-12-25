// 三種植物的立體模型：橡樹、冷杉、灌木。有主幹和枝，枝上長葉片，做法跟主城的橡樹一樣。
import { MeshBuilder } from '../lib/mesh-builder.js';
import { TAU, hash, lerp, smoothstep } from '../lib/math.js';
import { FOLIAGE_CELLS } from './textures.js';

const CELL_COUNT = 3;
const INSET = 0.004;

function cellUv(cell, u, v) {
  return [(cell + lerp(INSET, 1 - INSET, u)) / CELL_COUNT, lerp(INSET, 1 - INSET, v)];
}

const barkUv = repeat => (around, up) => cellUv(FOLIAGE_CELLS.bark, around, up * repeat);
const BARK_COLOR = [0.86, 0.84, 0.78]; // 偏藍灰：每棵樹還會染一次深淺，偏黃的那些樹幹才不會變橘

// 一片葉簇。法線從樹冠中心往外，整棵樹的明暗才會是一顆球，不是一堆紙片
function addLeafCard(builder, { centre, size, flatness = 1, turn, tilt, roll = 0, cell, crown, shade }) {
  const ct = Math.cos(turn);
  const st = Math.sin(turn);
  const cl = Math.cos(tilt);
  const sl = Math.sin(tilt);
  const right = [ct, 0, st];
  const up = [-st * sl, cl, ct * sl];
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const corner = (i, j) =>
    centre.map((value, k) => value + (right[k] * (i * cr - j * sr) + up[k] * (i * sr + j * cr) * flatness) * size);
  const outward = point => {
    const d = [point[0] - crown.x, (point[1] - crown.y) * 0.9 + crown.lift, point[2] - crown.z];
    const length = Math.hypot(...d) || 1;
    return d.map(value => value / length);
  };
  builder.quad(
    [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
    [cellUv(cell, 0, 0), cellUv(cell, 1, 0), cellUv(cell, 1, 1), cellUv(cell, 0, 1)],
    outward,
    shade,
  );
}

export function buildOak({ cards, sides, salt }) {
  const builder = new MeshBuilder();
  const trunkTop = [0.18, 3.5, 0.06];
  builder.limb([0, -0.7, 0], [0.04, 0.5, 0], 0.62, 0.36, sides, barkUv(0.3), BARK_COLOR);
  builder.limb([0.04, 0.5, 0], trunkTop, 0.36, 0.25, sides, barkUv(1), BARK_COLOR);

  const boughs = 5;
  const tips = [];
  for (let i = 0; i < boughs; i++) {
    const angle = (i / boughs) * TAU + (hash(i, salt, 1) - 0.5) * 0.9;
    const reach = 1.5 + 1.5 * hash(i, salt, 2);
    const rise = 0.9 + 2.7 * hash(i, salt, 3);
    const tip = [trunkTop[0] + Math.cos(angle) * reach, trunkTop[1] + rise, trunkTop[2] + Math.sin(angle) * reach];
    builder.limb(trunkTop, tip, 0.19, 0.06, Math.max(3, sides - 3), barkUv(0.8), BARK_COLOR);
    tips.push(tip);
  }
  tips.push([trunkTop[0], trunkTop[1] + 3.1, trunkTop[2]]);

  // 樹冠底下與內側暗，頂上亮
  const crown = { x: 0.2, y: 5.6, z: 0, lift: 0.7 };
  const shade = point => {
    const height = smoothstep(2.8, 8.2, point[1]);
    const outer = Math.min(1, Math.hypot(point[0], point[2]) / 3.4);
    const light = 0.2 + 0.48 * height + 0.26 * outer;
    return [light * 0.37, light * 0.49, light * 0.24];
  };
  for (let i = 0; i < cards; i++) {
    const tip = tips[i % tips.length];
    const spread = 1.55;
    const centre = [
      tip[0] + (hash(i, salt, 11) - 0.5) * spread * 2,
      tip[1] + (hash(i, salt, 12) - 0.55) * spread * 1.9,
      tip[2] + (hash(i, salt, 13) - 0.5) * spread * 2,
    ];
    addLeafCard(builder, {
      centre,
      size: (0.98 + 0.55 * hash(i, salt, 14)) * Math.sqrt(40 / cards),
      turn: hash(i, salt, 15) * TAU,
      tilt: (hash(i, salt, 16) - 0.5) * 1.5,
      roll: hash(i, salt, 17) * TAU,
      cell: FOLIAGE_CELLS.leaf,
      crown,
      shade,
    });
  }
  return builder.build();
}

// 冷杉：一層層往下垂的枝條裙，上面那層蓋住下面那層的頭；裡面一個暗的實心錐，從哪裡看都沒有洞。
// 頂端收成一個尖。層數少的裝置每一層高一點，輪廓一樣是尖塔
export function buildFir({ tiers, panels, trunkSides }) {
  const builder = new MeshBuilder();
  const [foot, peak, wide] = [0.95, 10.75, 2.15];
  const radiusAt = y => wide * Math.max(0, (peak - y) / (peak - foot)) ** 0.88;
  builder.limb([0, -0.6, 0], [0, 4, 0], 0.3, 0.16, trunkSides, barkUv(1.4), BARK_COLOR);
  const shadeBy = (inner, outer) => point => {
    const light =
      lerp(inner, outer, Math.min(1, Math.hypot(point[0], point[2]) / (radiusAt(point[1]) + 0.25))) +
      0.14 * smoothstep(2, 10, point[1]);
    return [light * 0.4, light * 0.58, light * 0.38];
  };
  const outward = lift => point => {
    const reach = Math.hypot(point[0], point[2]) || 1;
    const normal = [point[0] / reach, lift, point[2] / reach];
    const length = Math.hypot(...normal);
    return normal.map(value => value / length);
  };
  // 實心的裡面：用裙片最密的上緣那一段貼圖
  const core = 5;
  for (let k = 0; k < core; k++) {
    const at = (i, y, share) => [Math.cos((i / core) * TAU) * radiusAt(y) * share, y, Math.sin((i / core) * TAU) * radiusAt(y) * share];
    const uvs = [
      cellUv(FOLIAGE_CELLS.skirt, 0.1, 0.02),
      cellUv(FOLIAGE_CELLS.skirt, 0.9, 0.02),
      cellUv(FOLIAGE_CELLS.skirt, 0.5, 0.96),
      cellUv(FOLIAGE_CELLS.skirt, 0.5, 0.96),
    ];
    const top = [0, peak - 0.7, 0];
    builder.quad([at(k, foot + 0.48*hash(k,701), 0.53), at(k + 1, foot + 0.48*hash((k+1)%core,701), 0.53), top, top], uvs, outward(0.3), shadeBy(0.1, 0.16));
  }
  // 向下搭接樹幹的斜枝，枝端交錯伸到最下層裙片以下。
  const hanging=Math.min(5,panels);
  for (let j=0;j<hanging;j++) {
    const a=TAU*(j+.32)/hanging, c=Math.cos(a), s=Math.sin(a);
    const low=.39+1.06*hash(j,815);
    const tail=(r,y,w)=>[c*r-s*w,y,s*r+c*w];
    builder.quad([tail(1.58,low,-.57),tail(1.57,low+.23,.56),tail(.17,2.05,.22),tail(.17,2.15,-.24)],
      [[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>cellUv(FOLIAGE_CELLS.skirt,u,v)),outward(.43),shadeBy(.21,.54));
  }
  const step = (peak - foot) / (tiers + 0.35);
  for (let tier = 0; tier < tiers; tier++) {
    const low = foot + tier * step;
    const isTip = tier === tiers - 1;
    const high = isTip ? peak : Math.min(peak - 0.15, low + step * 1.85);
    const turn = tier * 2.4;
    // 每根枝條垂得不一樣長，邊緣才會是鋸齒，不是一個整齊的圈
    const ring = Array.from({ length: panels }, (_, i) => {
      const angle = turn + ((i + 0.35 * (hash(i, tier, 52) - 0.5)) / panels) * TAU;
      const reach = radiusAt(low) * (0.93 + 0.2 * hash(i, tier, 53)) + 0.08;
      const drop = tier ? 0.32 * step * hash(i,tier,54) : 0.06 + 0.62*hash(i,0,802);
      return { angle, foot: [Math.cos(angle) * reach, low - drop, Math.sin(angle) * reach] };
    });
    for (let i = 0; i < panels; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % panels]];
      const inner = isTip ? 0 : radiusAt(high) * 0.5;
      const head = ({ angle }) => [Math.cos(angle) * inner, high, Math.sin(angle) * inner];
      const [from, to] = i % 2 ? [1, 0] : [0, 1]; // 隔一塊左右反過來，看不出重複
      builder.quad(
        [a.foot, b.foot, head(b), head(a)],
        [
          cellUv(FOLIAGE_CELLS.skirt, from, 0),
          cellUv(FOLIAGE_CELLS.skirt, to, 0),
          cellUv(FOLIAGE_CELLS.skirt, to, 1),
          cellUv(FOLIAGE_CELLS.skirt, from, 1),
        ],
        outward(0.55),
        shadeBy(0.2, 0.56),
      );
    }
  }
  // 內錐和樹尖的四邊形只有第一個三角形有面積。
  const geometry=builder.build();
  const idx=[];
  const first=trunkSides*6, tip=geometry.attributes.position.count-panels*6;
  for (let i=0;i<geometry.attributes.position.count;i+=6){
    idx.push(i,i+1,i+2);
    if(i<first || (i>=first+core*6 && i<tip))idx.push(i+3,i+4,i+5);
  }
  geometry.setIndex(idx);
  return geometry;
}

// 灌木：幾股往外長、高低不一，不是一顆球
export function buildShrub({ cards }) {
  const builder = new MeshBuilder();
  const stems = 4;
  for (let i = 0; i < cards; i++) {
    const stem = i % stems;
    const angle = (stem / stems) * TAU + hash(stem, 61) * 1.4;
    const reach = 0.25 + 0.95 * hash(stem, 62);
    const height = 0.45 + 0.95 * hash(stem, 63);
    addLeafCard(builder, {
      centre: [
        Math.cos(angle) * reach + (hash(i, 64) - 0.5) * 0.8,
        height * (0.55 + 0.6 * hash(i, 65)),
        Math.sin(angle) * reach + (hash(i, 66) - 0.5) * 0.8,
      ],
      size: 0.52 + 0.34 * hash(i, 67),
      turn: hash(i, 68) * TAU,
      tilt: (hash(i, 69) - 0.5) * 1.2,
      roll: hash(i, 70) * TAU,
      cell: FOLIAGE_CELLS.leaf,
      crown: { x: 0, y: 0.2, z: 0, lift: 0.3 },
      shade: point => {
        const light = 0.24 + 0.46 * smoothstep(0, 1.6, point[1]);
        return [light * 0.5, light * 0.6, light * 0.29];
      },
    });
  }
  return builder.build();
}
