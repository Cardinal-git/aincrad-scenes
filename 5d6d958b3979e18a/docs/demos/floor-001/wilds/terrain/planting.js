// 哪裡長什麼。每個位置都由座標決定，不存檔；畫面和碰撞讀同一個答案。
import { distance, fbm, hash, smoothstep } from '../lib/math.js';
import {
  BOX,
  SPOTS,
  STOP_AT,
  WORM_PATCHES,
  cityEdge,
  distanceToRoad,
  distanceToStream,
  insideBox,
  pointOnRoad,
  woodAt,
} from './land.js';
import { MAP, onLeg } from '../legs/current.js';
import { FIRES } from './campfires.js';
import { isBuiltOn } from '../places/floors.js';
import { formOf } from './tree-forms.js';
import { dryness, isInLake, marshShare, relief } from './heights.js';

export const TREE_CELL = 7;

const around = ([id, radius]) => ({ x: SPOTS[id].x, y: SPOTS[id].y, radius });
let CLEARINGS; // 四周不長樹
let COPSES; // 一定有樹叢
let LANDMARK_TREES; // 地圖上指定的樹：一定在那裡，大小也指定
let OLD_WOOD; // 老林子：樹大、擠、很少空地
let QUIET;

const spotTree = ({ spot, kind, scale }) => ({ x: SPOTS[spot].x, y: SPOTS[spot].y, kind, scale, turn: 1.3, tint: 0.35 });
// 依里程定位，毋須新增會排擠路邊小物的命名地點。樹幹、遮蔭和照片仍共用同一株。
const roadOak = ([along, right, scale, turn]) => {
  const { x, y } = pointOnRoad(along, right);
  return { x, y, scale, turn, tint: 0.35, kind: 'oak' };
};
// 路兩旁靠得很近的大樹，枝葉在頭頂上碰在一起：{ from, to 兩個停點, every 幾公尺一棵, right 離路多遠, scale }
function avenueTrees({ from, to, every, right, scale }) {
  const trees = [];
  for (let along = STOP_AT[from], i = 0; along < STOP_AT[to]; along += every, i++) {
    for (const side of [-1, 1]) {
      const { x, y } = pointOnRoad(along + every * 0.7 * hash(i, side, 951), side * (right + 1.6 * hash(i, side, 952)));
      if (hash(i, side, 953) < 0.12 || CLEARINGS.some(clearing => distance({ x, y }, clearing) < clearing.radius)) continue;
      trees.push({ x, y, kind: 'oak', scale: scale * (0.85 + 0.35 * hash(i, side, 954)), turn: i * 2.1 + side, tint: hash(i, side, 955) });
    }
  }
  return trees;
}
onLeg(() => {
  CLEARINGS = [...MAP.clearings.map(around), ...FIRES.filter(({ isBuilt }) => !isBuilt).map(({ x, y }) => ({ x, y, radius: 3.6 }))];
  COPSES = MAP.copses.map(around);
  LANDMARK_TREES = [...(MAP.trees ?? []).map(spotTree), ...(MAP.roadOaks ?? []).map(roadOak), ...(MAP.avenues ?? []).flatMap(avenueTrees)];
  OLD_WOOD = Boolean(MAP.isOldWood);
  QUIET = MAP.quiet && { ...pointOnRoad(STOP_AT[MAP.quiet.stop]), radius: MAP.quiet.radius - 20 };
});

function isKeptClear(x, y, inForest) {
  if (Math.hypot(x, y) > 4950 || (!MAP.isInsideCity && cityEdge(x, y) < 1.02)) return true;
  if (distanceToRoad(x, y) < (inForest ? 3.4 : 6.5) || distanceToStream(x, y) < 6) return true;
  if (isInLake(x, y) || marshShare(x, y) > 0.3 || dryness(x, y) > 0.25) return true;
  const here = { x, y };
  if (CLEARINGS.some(clearing => distance(here, clearing) < clearing.radius)) return true;
  if (WORM_PATCHES.some(patch => distance(here, patch) < patch.radius + 3)) return true;
  if (QUIET && distance(here, QUIET) < QUIET.radius) return true;
  return (relief.keepsClear?.(x, y) ?? false) || isBuiltOn(x, y, 2.6);
}

// 草原上的樹成叢：這個值高的地方才有樹，叢與叢之間是空地
const groveStrength = (x, y) => smoothstep(0.6, 0.72, fbm(x / 92, y / 92, 81, 2));
const glade = (x, y) => smoothstep(0.6, 0.7, fbm(x / 46, y / 46, 85, 2));
const thicket = (x, y) => smoothstep(0.5, 0.68, fbm(x / 21, y / 21, 88, 2));

// 這棵樹是哪一種體型。水邊多白楊，林子裡多高樹，草原上一叢一種；樹枝會伸到路上的地方只種圓的和高的
function pickForm(x, y, isFir, inForest) {
  const dice = hash(Math.round(x * 4), Math.round(y * 4), 23);
  if (isFir) return dice < 0.42 ? 0 : dice < 0.76 ? 1 : 2;
  if (distanceToRoad(x, y) < 7.5) return dice < 0.5 ? 0 : 3;
  if (inForest) return dice < 0.4 ? 0 : dice < 0.76 ? 3 : dice < 0.9 ? 2 : 1;
  const own = fbm(x / 130, y / 130, 89, 2); // 一叢裡多半是同一種
  const usual = distanceToStream(x, y) < 70 ? 1 : own < 0.42 ? 2 : own < 0.55 ? 0 : own < 0.64 ? 1 : 3;
  return dice < 0.72 ? usual : dice < 0.9 ? 0 : 2;
}

// 這一格有沒有樹。回傳 null，或 { x, y, kind, scale, turn, tint }
export function treeInCell(i, j) {
  const x = (i + 0.08 + 0.84 * hash(i, j, 1)) * TREE_CELL;
  const y = (j + 0.08 + 0.84 * hash(i, j, 2)) * TREE_CELL;
  const wood = woodAt(x, y);
  const roll = hash(i, j, 3);
  const inCopse = COPSES.some(copse => distance({ x, y }, copse) < copse.radius);
  const inForest = wood > 0.4;
  const forestEdge = smoothstep(0.03, 0.2, wood) * (1 - smoothstep(0.38, 0.6, wood));

  let treeChance = inCopse ? 0.6 : smoothstep(0.16, 0.5, wood) * (OLD_WOOD ? 0.97 : 0.84) * (1 - (OLD_WOOD ? 0.35 : 0.85) * glade(x, y));
  let shrubChance = 0;
  if (!inForest && !inCopse) {
    const grove = insideBox(x, y) ? groveStrength(x, y) : 0;
    treeChance = Math.max(treeChance, 0.46 * grove);
    shrubChance = thicket(x, y) * (0.1 + 0.55 * grove + 0.65 * forestEdge);
    if (distanceToStream(x, y) < 22) shrubChance += 0.3 * thicket(x, y);
  } else {
    shrubChance = 0.1 + 0.25 * forestEdge;
  }

  const isTree = roll < treeChance;
  const isShrub = !isTree && roll < treeChance + shrubChance;
  if ((!isTree && !isShrub) || isKeptClear(x, y, inForest)) return null;

  const firShare = inForest ? 0.44 : 0.12;
  const youth = isTree ? 1 - 0.34 * forestEdge : 1; // 林緣的樹小一點
  const scale = (0.72 + 0.62 * hash(i, j, 4)) * youth * (OLD_WOOD && isTree ? 1.42 : 1);
  // 冷杉的枝葉垂到地面，太靠近路會遮住走路的人：那幾棵改種枝葉在頭頂上的闊葉樹
  const isFir = hash(i, j, 7) < firShare && distanceToRoad(x, y) > 0.9 + 2.1 * scale;
  return {
    x,
    y,
    kind: isShrub ? 'shrub' : isFir ? 'fir' : 'oak',
    form: isShrub ? 0 : pickForm(x, y, isFir, inForest),
    scale,
    turn: hash(i, j, 5) * Math.PI * 2,
    tint: hash(i, j, 6),
  };
}

// 擋得住人的樹幹
export function trunksNear(x, y) {
  const ci = Math.floor(x / TREE_CELL);
  const cj = Math.floor(y / TREE_CELL);
  const trunks = LANDMARK_TREES.filter(tree => Math.hypot(tree.x - x, tree.y - y) < 9).map(({ x: tx, y: ty, scale }) => ({
    x: tx,
    y: ty,
    radius: 0.42 * scale,
  }));
  for (let j = cj - 1; j <= cj + 1; j++) {
    for (let i = ci - 1; i <= ci + 1; i++) {
      const tree = treeInCell(i, j);
      if (tree && tree.kind !== 'shrub') trunks.push({ x: tree.x, y: tree.y, radius: 0.42 * tree.scale * formOf(tree).wide });
    }
  }
  return trunks;
}

const FAR_CELL = TREE_CELL * 2;
const FAR_MARGIN = 1500; // 量測範圍外再種這麼遠，只當背景

// 量測範圍外的樹：只有大片的林子，種得疏、樹大一點。玩家走不到，永遠是遠景
function farTreeInCell(i, j, woodNear) {
  const x = (i + hash(i, j, 11)) * FAR_CELL;
  const y = (j + hash(i, j, 12)) * FAR_CELL;
  if (insideBox(x, y) || Math.hypot(x, y) > 4950 || isInLake(x, y)) return null;
  const wood = woodNear(x, y);
  if (hash(i, j, 13) > smoothstep(0.16, 0.5, wood) * 0.86) return null;
  const kind = hash(i, j, 17) < 0.44 ? 'fir' : 'oak';
  return {
    x,
    y,
    kind,
    form: Math.floor(hash(i, j, 24) * (kind === 'fir' ? 3 : 4)),
    scale: 1.05 + 0.75 * hash(i, j, 14),
    turn: hash(i, j, 15) * Math.PI * 2,
    tint: hash(i, j, 16),
  };
}

function eachCell(cell, margin, visit) {
  for (let j = Math.floor((BOX.y - margin) / cell); j <= (BOX.y + BOX.height + margin) / cell; j++) {
    for (let i = Math.floor((BOX.x - margin) / cell); i <= (BOX.x + BOX.width + margin) / cell; i++) visit(i, j);
  }
}

// 整段路看得到的每一棵樹。woodNear(x, y) 是量測範圍外的樹林濃度
export function plantEverything(woodNear) {
  const near = [...LANDMARK_TREES];
  const far = [];
  eachCell(TREE_CELL, 0, (i, j) => {
    const tree = treeInCell(i, j);
    if (tree && insideBox(tree.x, tree.y)) near.push(tree);
  });
  eachCell(FAR_CELL, FAR_MARGIN, (i, j) => {
    const tree = farTreeInCell(i, j, woodNear);
    if (tree) far.push(tree);
  });
  return { near, far };
}
