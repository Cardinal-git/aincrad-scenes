// 西林裡幾樣東西的位置。只有數字，不引用 three.js，居民和畫面都讀這裡。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS } from '../../terrain/land.js';

export const DECK_HEIGHT = 5.4; // 樹上的平台離樹根多高
export const BUCKET = offsetFrom(SPOTS.treehouse, -2.3, 0.2);
export const SEEDBED = offsetFrom(SPOTS.nursery, 1.8, 1.2);
