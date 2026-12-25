// 安全的線。平常照城牆走；牆缺了一段，線就退進來，穿過合租的田，用白石頭標著。
// 線外就算在城裡，野豬也走得進來。
import { SPOTS, cityEdge } from '../../terrain/land.js';
import { MAP, WALL_GAP } from './map.js';

const { halfLength } = MAP.field;
export const LINE_ACROSS = -13; // 線在田裡的哪一壟（離路 across）

const inField = (along, across) => {
  const { x, y, tx, ty } = SPOTS.field;
  return { x: x + across * ty + along * tx, y: y - across * tx + along * ty };
};
// 從缺口的一頭，經過田，到另一頭
export const SAFE_LINE = [
  WALL_GAP[0],
  inField(halfLength, LINE_ACROSS),
  inField(-halfLength, LINE_ACROSS),
  WALL_GAP[1],
];

function isInsideBulge(x, y) {
  let inside = false;
  for (let i = 0, j = SAFE_LINE.length - 1; i < SAFE_LINE.length; j = i++) {
    const a = SAFE_LINE[i];
    const b = SAFE_LINE[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
export const isBeyondLine = (x, y) => cityEdge(x, y) > 1.001 || isInsideBulge(x, y);
