// 六個人合租的田：靠路的欄杆是好的；田的另一頭沒有欄杆，那裡是白石頭畫的線，線外種了也留不住。
import { createPlot } from '../../places/plot.js';
import { SPOTS } from '../../terrain/land.js';
import { MAP } from './map.js';

export const PLOT = createPlot({
  spot: SPOTS.field,
  halfLength: MAP.field.halfLength - 1,
  halfWidth: MAP.field.halfWidth - 0.5,
  // 坑都在線外（across 小於 LINE_ACROSS）
  pits: [
    { along: -14, across: -20 },
    { along: -5, across: -27 },
    { along: 11, across: -19 },
    { along: 17, across: -28 },
    { along: 1, across: -17 },
  ],
  sides: [
    { side: 'road', panel: 3, gap: [-12, -6] },
    { side: 'back', panel: 3.25 },
    { side: 'front', panel: 3.25 },
  ],
});
