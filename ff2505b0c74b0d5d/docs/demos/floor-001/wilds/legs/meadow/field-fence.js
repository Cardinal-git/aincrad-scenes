// 西北門外那塊菜田：四面有欄杆，靠路倒了一段（人從那裡進去），田尾倒了一段（野豬每晚走那裡）。
import { createPlot } from '../../places/plot.js';
import { SPOTS } from '../../terrain/land.js';
import { DUG_PITS } from './field-pits.js';

export const PLOT = createPlot({
  spot: SPOTS.field,
  halfLength: 30,
  halfWidth: 20.5,
  pits: DUG_PITS,
  sides: [
    { side: 'road', panel: 3, gap: [6, 12] },
    { side: 'far', panel: 3 },
    { side: 'back', panel: 3.4 },
    { side: 'front', panel: 3.4, gap: [-3.5, 3.3] },
  ],
});
export const { inField } = PLOT;
export const FENCE_WALLS = PLOT.walls;
