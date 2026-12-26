// 把這一段路四周量成 4 公尺一格的格點：高度、離路與離溪多遠、樹林、地表種類。
// 畫面、碰撞、草、樹都讀同一份，所以看到的和踩到的是同一塊地。
import { distanceToSegment, fbm, hash, lerp, smoothstep, clamp } from '../lib/math.js';
import { resample, valueAt } from '../lib/polyline.js';
import { MAP, onLeg } from '../legs/current.js';
import { FIRES } from './campfires.js';
import { rawHeight, woodDensity } from './heights.js';
import { FALSE_TRAILS, PLAN_SCALE, ROAD, ROAD_STEP, SPOTS, STOP_AT, STREAM, WORM_PATCHES, pointOnRoad } from './route.js';

export let BOX;
export let COLUMNS;
export let ROWS;
onLeg(() => {
  BOX = MAP.box;
  COLUMNS = BOX.width / BOX.cell + 1;
  ROWS = BOX.height / BOX.cell + 1;
});

// 地表貼圖的四個通道
export const SURFACE = { field: 0, mud: 1, softSoil: 2, bare: 3 };

// 沒算到的格子給極大值。距離有正負（左負右正），正負交界處內插才不會多出一條假的路
const FAR = 30000;

export function insideBox(x, y, margin = 0) {
  return x > BOX.x + margin && x < BOX.x + BOX.width - margin && y > BOX.y + margin && y < BOX.y + BOX.height - margin;
}

export function sampleGrid(grid, x, y) {
  const u = clamp((x - BOX.x) / BOX.cell, 0, COLUMNS - 1.001);
  const v = clamp((y - BOX.y) / BOX.cell, 0, ROWS - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const k = j * COLUMNS + i;
  const bottom = lerp(grid[k], grid[k + 1], u - i);
  const top = lerp(grid[k + COLUMNS], grid[k + COLUMNS + 1], u - i);
  return lerp(bottom, top, v - j);
}

// 只走訪某個地點四周 reach 公尺內的格子：visit(格子, x, y, 離地點多遠)
function forEachCellAround(spot, reach, visit) {
  const i0 = Math.max(0, Math.floor((spot.x - reach - BOX.x) / BOX.cell));
  const i1 = Math.min(COLUMNS - 1, Math.ceil((spot.x + reach - BOX.x) / BOX.cell));
  const j0 = Math.max(0, Math.floor((spot.y - reach - BOX.y) / BOX.cell));
  const j1 = Math.min(ROWS - 1, Math.ceil((spot.y + reach - BOX.y) / BOX.cell));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = BOX.x + i * BOX.cell;
      const y = BOX.y + j * BOX.cell;
      const away = Math.hypot(x - spot.x, y - spot.y);
      if (away < reach) visit(j * COLUMNS + i, x, y, away);
    }
  }
}

// 貴的函式每兩格算一次，中間補上，省四分之三
function fillHalfResolution(compute) {
  const grid = new Float32Array(COLUMNS * ROWS);
  const at = (i, j) => j * COLUMNS + i;
  for (let j = 0; j < ROWS; j += 2) {
    for (let i = 0; i < COLUMNS; i += 2) grid[at(i, j)] = compute(BOX.x + i * BOX.cell, BOX.y + j * BOX.cell);
  }
  // 格數是偶數的時候，最後一行、最後一列沒有下一格可以平均：直接算，不然整排是壞值，地形邊上會出現黑色的破洞
  const exact = (i, j) => compute(BOX.x + i * BOX.cell, BOX.y + j * BOX.cell);
  for (let j = 0; j < ROWS; j += 2) {
    for (let i = 1; i < COLUMNS; i += 2) grid[at(i, j)] = i + 1 < COLUMNS ? (grid[at(i - 1, j)] + grid[at(i + 1, j)]) / 2 : exact(i, j);
  }
  for (let j = 1; j < ROWS; j += 2) {
    for (let i = 0; i < COLUMNS; i++) grid[at(i, j)] = j + 1 < ROWS ? (grid[at(i, j - 1)] + grid[at(i, j + 1)]) / 2 : exact(i, j);
  }
  return grid;
}

// 沿著一條線，把 reach 公尺內的格子交給 visit(格子, 帶正負的距離, 線上位置)
function stampLine(line, reach, visit) {
  for (let k = 0; k < line.length - 1; k++) {
    const a = line[k];
    const b = line[k + 1];
    const column = x => (x - BOX.x) / BOX.cell;
    const row = y => (y - BOX.y) / BOX.cell;
    const i0 = Math.max(0, Math.floor(column(Math.min(a[0], b[0]) - reach)));
    const i1 = Math.min(COLUMNS - 1, Math.ceil(column(Math.max(a[0], b[0]) + reach)));
    const j0 = Math.max(0, Math.floor(row(Math.min(a[1], b[1]) - reach)));
    const j1 = Math.min(ROWS - 1, Math.ceil(row(Math.max(a[1], b[1]) + reach)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const hit = distanceToSegment(BOX.x + i * BOX.cell, BOX.y + j * BOX.cell, a, b);
        if (hit.distance >= reach) continue;
        const signed = hit.side > 0 ? -hit.distance : hit.distance;
        visit(j * COLUMNS + i, signed, k + hit.t);
      }
    }
  }
}

// 沿線的高度，前後各 reach 點平均
function averagedProfile(line, reach) {
  const heights = line.map(([x, y]) => rawHeight(x, y));
  return heights.map((_, i) => {
    const from = Math.max(0, i - reach);
    const to = Math.min(heights.length - 1, i + reach);
    let sum = 0;
    for (let k = from; k <= to; k++) sum += heights[k];
    return sum / (to - from + 1);
  });
}

function carveStream(heights) {
  const distance = new Float32Array(heights.length).fill(FAR);
  if (!STREAM) return { distance, waterLevel: [] };
  const position = new Float32Array(heights.length);
  // 寬的河：把中間多出來的寬度扣掉再記，岸邊的一切（碎石、草、擋人）就跟小溪一樣算
  const { extra = 0, startLevel, drop = 0.012 } = MAP.stream; // drop：每一步至少往下掉多少
  stampLine(STREAM, 40 + extra, (cell, signed, along) => {
    const fromBank = Math.sign(signed) * Math.max(0.001, Math.abs(signed) - extra);
    if (Math.abs(fromBank) >= Math.abs(distance[cell])) return;
    distance[cell] = fromBank;
    position[cell] = along;
  });

  // 水面只往下游走低
  const bank = averagedProfile(STREAM, 3);
  let level = startLevel ?? bank[0] - 0.6;
  const waterLevel = bank.map(height => {
    level = Math.min(level - drop, height - 1.5);
    return level;
  });

  for (let cell = 0; cell < heights.length; cell++) {
    const d = Math.abs(distance[cell]);
    if (d >= 40) continue;
    const water = valueAt(waterLevel, position[cell]);
    if (d < 4.2) {
      heights[cell] = lerp(water - 0.95, water + 0.5, smoothstep(1.6, 4.2, d));
    } else {
      const slope = water + 0.55 + (d - 4.2) * 0.16;
      heights[cell] = lerp(slope, heights[cell], smoothstep(6, 38, d));
    }
  }
  return { distance, waterLevel };
}

function levelRoad(heights, streamDistance) {
  const distance = new Float32Array(heights.length).fill(FAR);
  const position = new Float32Array(heights.length);

  // 路在城門前多畫一截，端點才不會在門口切齊
  const [start, second] = ROAD;
  const intoCity = [start[0] - (second[0] - start[0]) * 7, start[1] - (second[1] - start[1]) * 7];
  stampLine([intoCity, start], 32, (cell, signed) => {
    if (Math.abs(signed) < Math.abs(distance[cell])) distance[cell] = signed;
  });
  stampLine(ROAD, 32, (cell, signed, along) => {
    if (Math.abs(signed) >= Math.abs(distance[cell])) return;
    distance[cell] = signed;
    position[cell] = along;
  });

  // 沿路磨平；橋兩端各 34 公尺照溪岸的高度
  const averaged = averagedProfile(ROAD, 5);
  const roadHeight = ROAD.map(([x, y], i) => {
    const toBridge = STREAM && MAP.stream.stop ? Math.abs(i * ROAD_STEP - STOP_AT[MAP.stream.stop]) : Infinity;
    return lerp(sampleGrid(heights, x, y), averaged[i], smoothstep(34, 80, toBridge));
  });
  // 堤：路抬高，兩邊的坡收得很窄
  const { embankment } = MAP;
  const onBank = along =>
    embankment
      ? smoothstep(STOP_AT[embankment.from] - 6, STOP_AT[embankment.from] + 60, along) *
        (1 - smoothstep(STOP_AT[embankment.to] - 60, STOP_AT[embankment.to] + 40, along))
      : 0;
  for (let cell = 0; cell < heights.length; cell++) {
    const d = Math.abs(distance[cell]);
    if (d >= 20 || Math.abs(streamDistance[cell]) <= 7) continue;
    const bank = onBank(position[cell] * ROAD_STEP);
    const base = valueAt(roadHeight, position[cell]) - 0.05;
    const top = bank > 0 ? lerp(base, Math.max(base, MAP.marsh.level + embankment.height), bank) : base;
    heights[cell] = lerp(top, heights[cell], smoothstep(lerp(2.5, 3.2, bank), lerp(19, 10.5, bank), d));
  }

  for (const trail of FALSE_TRAILS) {
    stampLine(trail.points, 24, (cell, signed) => {
      const faint = Math.abs(signed) + 0.5;
      if (faint < Math.abs(distance[cell])) distance[cell] = trail.side * faint;
    });
  }
  return distance;
}

function flatten(heights, spot, radius) {
  const level = sampleGrid(heights, spot.x, spot.y);
  forEachCellAround(spot, radius * 1.5, (cell, x, y, away) => {
    heights[cell] = lerp(level, heights[cell], smoothstep(radius * 0.8, radius * 1.45, away));
  });
}

// 小起伏：斜光照過來才有明暗。路面與水邊不加
function addBumps(heights, roadDistance, streamDistance) {
  const bumps = fillHalfResolution((x, y) => (fbm(x / 24, y / 24, 71, 2) - 0.5) * 1.2);
  for (let cell = 0; cell < heights.length; cell++) {
    const clear = smoothstep(3, 9, Math.abs(roadDistance[cell])) * smoothstep(6, 14, Math.abs(streamDistance[cell]));
    heights[cell] += (bumps[cell] + (hash(cell, 73) - 0.5) * 0.12) * clear;
  }
}

// 菜田自己的座標：沿著路 along、離路 across
export function fieldCoordinates(x, y) {
  const field = SPOTS.field;
  return {
    along: (x - field.x) * field.tx + (y - field.y) * field.ty,
    across: (x - field.x) * field.ty - (y - field.y) * field.tx,
  };
}

const discMask = (x, y, spot, inner, outer) => 1 - smoothstep(inner, outer, Math.hypot(x - spot.x, y - spot.y));

function fieldMask(x, y) {
  if (!MAP.field) return 0;
  const { halfLength, halfWidth } = MAP.field;
  const { along, across } = fieldCoordinates(x, y);
  return (1 - smoothstep(halfLength - 4, halfLength, Math.abs(along))) * (1 - smoothstep(halfWidth - 4, halfWidth, Math.abs(across)));
}

const strongest = (marks, x, y) =>
  (marks ?? []).reduce(
    (most, { spot, inner, outer, strength = 1 }) => Math.max(most, strength * discMask(x, y, SPOTS[spot], inner, outer)),
    0,
  );
const mudMask = (x, y) => strongest(MAP.surfaces.mud, x, y);
// 火堆四周踩禿了
const bareMask = (x, y) => Math.max(strongest(MAP.surfaces.bare, x, y), ...FIRES.map(fire => (fire.isBuilt ? 0 : 0.9 * discMask(x, y, fire, 1.2, 4.6))));
const softSoilMask = (x, y) =>
  Math.max(0, ...WORM_PATCHES.map(patch => discMask(x, y, patch, patch.radius * 0.7, patch.radius * 1.15)));

// 地表不是草的地方都在這幾塊裡
const markedAreas = () => [
  ...[...(MAP.surfaces.mud ?? []), ...(MAP.surfaces.bare ?? [])].map(({ spot, outer }) => ({ spot: SPOTS[spot], reach: outer + 6 })),
  ...(MAP.field ? [{ spot: SPOTS.field, reach: Math.hypot(MAP.field.halfLength, MAP.field.halfWidth) + 6 }] : []),
  ...WORM_PATCHES.map(patch => ({ spot: patch, reach: patch.radius * 1.15 + 6 })),
  ...FIRES.map(fire => ({ spot: fire, reach: 10 })),
];

function classifySurface(heights) {
  const surface = new Uint8Array(COLUMNS * ROWS * 4);
  for (const { spot, depth, inner, outer } of MAP.hollows ?? []) {
    forEachCellAround(SPOTS[spot], outer * 2, (cell, x, y, away) => {
      heights[cell] -= depth * (1 - smoothstep(inner, outer, away));
    });
  }
  const masks = [fieldMask, mudMask, softSoilMask, bareMask];
  for (const { spot, reach } of markedAreas()) {
    forEachCellAround(spot, reach, (cell, x, y) => {
      masks.forEach((mask, channel) => {
        surface[cell * 4 + channel] = 255 * clamp(mask(x, y), 0, 1);
      });
    });
  }
  // 石板路：{ from, to 沿路幾公尺, half 半寬 }；借用軟土的通道，見 view/ground.js
  for (const { from, to, half } of MAP.paving ?? []) {
    for (let plan = from; plan <= to; plan += 3) {
      forEachCellAround(pointOnRoad(plan * PLAN_SCALE), half + 3, (cell, x, y, away) => {
        const channel = cell * 4 + SURFACE.softSoil;
        surface[channel] = Math.max(surface[channel], 255 * (1 - smoothstep(half - 2.5, half + 2.5, away)));
      });
    }
  }
  return surface;
}

// 動物天天走，踩出來的小路
function stampAnimalPaths(surface) {
  for (const [fromStop, fromForward, toStop, toForward] of MAP.animalPaths ?? []) {
    const from = STOP_AT[fromStop] + fromForward;
    const to = STOP_AT[toStop] + toForward;
    const line = [];
    for (let along = from; along <= to; along += 6) {
      const p = pointOnRoad(along, -9.5 - 3 * Math.sin(along / 23));
      line.push([p.x, p.y]);
    }
    stampLine(line, 3.4, (cell, signed) => {
      const strength = 150 * (1 - smoothstep(0.4, 3.2, Math.abs(signed)));
      const channel = cell * 4 + SURFACE.bare;
      surface[channel] = Math.max(surface[channel], strength);
    });
  }
}

// 沼地裡的近路墊高一點；舊河道挖深。都在小起伏之後做，才不會被蓋掉
function shapeMarsh(heights, roadDistance) {
  const { marsh } = MAP;
  if (!marsh) return;
  const { channel, trail, level } = marsh;
  stampLine(resample(trail, 4), 7, (cell, signed) => {
    const d = Math.abs(signed);
    if (heights[cell] < level + 1.2)
      heights[cell] = lerp(Math.max(heights[cell], level + 0.26), heights[cell], smoothstep(2.2, 6.5, d));
  });
  stampLine(resample(channel.points, 4), channel.half + 6, (cell, signed) => {
    if (Math.abs(roadDistance[cell]) < 11 && heights[cell] > level + 0.9) return; // 堤不挖
    const bed = lerp(level - channel.depth, level + 0.3, smoothstep(channel.half * 0.55, channel.half + 3.4, Math.abs(signed)));
    heights[cell] = Math.min(heights[cell], bed);
  });
}

export function surveyLand() {
  const heights = fillHalfResolution(rawHeight);
  const wood = fillHalfResolution(woodDensity);
  const stream = carveStream(heights);
  const roadDistance = levelRoad(heights, stream.distance);
  addBumps(heights, roadDistance, stream.distance);
  shapeMarsh(heights, roadDistance);
  for (const [spot, radius] of MAP.flats) flatten(heights, SPOTS[spot], radius);
  const surface = classifySurface(heights);
  stampAnimalPaths(surface);
  return {
    heights,
    wood,
    roadDistance,
    streamDistance: stream.distance,
    waterLevel: stream.waterLevel,
    surface,
  };
}
