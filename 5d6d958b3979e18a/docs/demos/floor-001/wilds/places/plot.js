// 一塊有欄杆的菜田：欄杆在哪、哪幾段倒了、菜種在哪。畫面、碰撞和動物進出都讀同一份。
// 田裡的位置：沿路 along、離路 across（往路的方向為正），都從田的中心算起。
// 這個檔不引用 three.js，測試和動物才能直接用；畫出來的部分在 cabbages.js。
import { createWall } from '../lib/walls.js';

const ALMOST = 0.01;

// spot：田的中心 { x, y, tx, ty }
// sides：每一面 { side: 'road'|'far'|'back'|'front', panel: 一格多長, gap: [從第幾公尺, 到第幾公尺] 倒了 }；沒列到的面沒有欄杆
export function createPlot({ spot, halfLength, halfWidth, sides, pits = [] }) {
  const inField = ({ along, across }) => ({
    x: spot.x + across * spot.ty + along * spot.tx,
    y: spot.y - across * spot.tx + along * spot.ty,
  });
  const LINES = {
    road: { place: s => ({ along: s, across: halfWidth }), end: halfLength },
    far: { place: s => ({ along: s, across: -halfWidth }), end: halfLength },
    back: { place: s => ({ along: -halfLength, across: s }), end: halfWidth },
    front: { place: s => ({ along: halfLength, across: s }), end: halfWidth },
  };
  const lines = sides.map(({ side, ...rest }) => ({ ...LINES[side], ...rest }));

  // 一格一格的欄杆：{ from, to, isDown, isFirstDown }
  const panels = lines.flatMap(({ place, end, panel, gap }) => {
    const row = [];
    for (let start = -end; start < end - 0.5; start += panel) {
      const isDown = Boolean(gap) && start > gap[0] - ALMOST && start + panel < gap[1] + ALMOST;
      row.push({ from: place(start), to: place(Math.min(end, start + panel)), isDown, isFirstDown: isDown && start < gap[0] + ALMOST });
    }
    return row;
  });
  // 玩家扶得起來的那一格：倒著的第一格
  const mendable = panels.find(({ isFirstDown }) => isFirstDown) ?? null;

  return {
    mendable,
    // 扶起來以後擋得住人的那一段
    mendedWall: mendable && { ...createWall(inField(mendable.from), inField(mendable.to)), says: '剛扶起來的。' },
    spot,
    halfLength,
    halfWidth,
    pits,
    inField,
    panels,
    // 擋得住人的部分
    walls: lines.flatMap(({ place, end, gap }) => {
      const runs = gap ? [[-end, gap[0]], [gap[1], end]] : [[-end, end]];
      return runs.map(([from, to]) => ({ ...createWall(inField(place(from)), inField(place(to))), says: '從倒下的欄杆走過去。' }));
    }),
    // 缺口兩邊的柱子
    gapPosts: lines.filter(line => line.gap).flatMap(({ place, gap }) => gap.map(at => ({ ...inField(place(at)), radius: 0.1 }))),
  };
}
