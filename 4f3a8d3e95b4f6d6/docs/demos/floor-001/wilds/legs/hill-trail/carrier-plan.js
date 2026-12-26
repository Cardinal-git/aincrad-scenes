// 薇拉幾點走到哪。她從谷口村背枴杖來霍倫卡，下午空手回去；荒野那一段用同一張表。只有數字。
import { LEG_ID } from '../current.js';

// 走在路上的時候，carrier.js 每格把位置寫進這裡
export const CARRIER = { x: 0, y: 0, heading: 0, isWalking: true };

// 每一段：[從幾點, 到幾點, 從路的幾成, 到幾成]。1 是荒野那一頭
const WALKS = {
  'hill-trail': [
    { from: 8.9, to: 12.4, start: 1, end: 0.004, carries: 12 },
    { from: 14, to: 16.6, start: 0.004, end: 1, carries: 0 },
  ],
  barrens: [
    { from: 6.5, to: 8.9, start: 0.93, end: 0, carries: 12 },
    { from: 16.6, to: 18.6, start: 0, end: 0.93, carries: 0 },
  ],
};
export const startOf = (hour, leg = LEG_ID) => WALKS[leg].find(({ from }) => from === hour).start;
export const walkAt = (hour, leg = LEG_ID) => WALKS[leg].find(({ from, to }) => hour >= from && hour < to) ?? null;
