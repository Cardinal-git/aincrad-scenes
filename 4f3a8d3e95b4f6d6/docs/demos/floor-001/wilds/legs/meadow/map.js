// 西北門到霍倫卡的地圖。只有數字；位置照整層藍圖，都是估的。
// right 為正在路的右側（東北側）。
import { ellipseMask, smoothstep, distanceToSegment } from '../../lib/math.js';

// 沿路的公尺數都是「藍圖上的第幾公尺」
const LONG_HILL_AT = [-520, -260, 0, 300, 640, 980, 1280, 1580, 1900, 2250, 2560, 2820, 3060, 3310];

export const MAP = {
  road: [
    [-1850, -2260], [-2080, -2010], [-2350, -1830], [-2700, -1415], [-2950, -1050],
    [-2880, -640], [-3200, -260], [-3060, 20], [-3150, 250],
  ],
  planLength: 3310,
  grasses: [0.75, 0.6, 0.8], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 5, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -4100, y: -2780, width: 2600, height: 3500, cell: 4 }, // 量得仔細的範圍
  roadside: ['stile', 'cairn', 'cart', 'spring', 'pole', 'doorway', 'camp', 'shrine', 'chair'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 560, to: 650, side: 1, off: 7.5, away: 180 },
    { from: 1080, to: 1180, side: -1, off: 8, away: 190 },
    { from: 1345, to: 1420, side: 1, off: 7, away: 150 },
    { from: 2020, to: 2105, side: -1, off: 8, away: 200 },
  ],
  roadOaks: [[3223, 5.2, 1.06, 2.1], [3255, -5.1, 1.29, 0.4]],
  // within：離多近出地名，沒寫是 20 公尺；isOnce：牠們在的時候出過，就不再出
  stops: [
    { id: 'gate', plan: 0, name: '西北門' },
    { id: 'field', plan: 230, name: '被翻開的菜田' },
    { id: 'herd', plan: 473, name: '吃草的野豬群', within: 45, isOnce: true },
    { id: 'worm', plan: 742, name: '蟲丘' },
    { id: 'bridge', plan: 1011, name: '獨木橋' },
    { id: 'milestone', plan: 1280, name: '里程石' },
    { id: 'bees', plan: 1585, name: '蜂樹' },
    { id: 'wallow', plan: 1889, name: '野豬的泥塘' },
    { id: 'quiet', plan: 2214, name: '靜草坡' },
    { id: 'wolf', plan: 2498, name: '狼丘' },
    { id: 'kiln', plan: 2742, name: '林緣炭窯' },
    { id: 'fork', plan: 2985, name: '刻記號的岔林' },
    { id: 'horunka', plan: 3310, name: '霍倫卡' },
  ],
  spots: beside => ({
    gate: beside('gate', 0, 0),
    field: beside('field', 6, -30),
    'herd-meadow': beside('herd', 16, -11),
    worm: beside('worm', 0, -6),
    'log-bridge': beside('bridge', -9, 7),
    milestone: beside('milestone', 0, 6),
    'bee-tree': beside('bees', 0, 17),
    wallow: beside('wallow', 0, -16.5),
    copse: beside('wallow', 30, -95),
    'wall-foot': beside('gate', 9, -52), // 〈鐘不能敲〉那幾天，狼縮在城牆底下
    'field-copse': beside('field', 40, -118),
    // 狼丘在路的西側，傍晚狼背著落日
    'wolf-crest': beside('wolf', -26, -44),
    'wolf-den': beside('wolf', -6, -29), // 面向路的坡上，經過就看得到窩口
    'wood-edge': beside('kiln', -72, 24),
    kiln: beside('kiln', 0, -22),
    horunka: { x: -3150, y: 250, tx: 0, ty: 1 },
  }),
  wormPatches: [
    { stop: 'worm', forward: -26, right: -7, radius: 6.5 },
    { stop: 'worm', forward: -6, right: 8, radius: 7 },
    { stop: 'worm', forward: 12, right: -9, radius: 8 },
    { stop: 'worm', forward: 26, right: 5, radius: 5 },
    { stop: 'worm', forward: 40, right: -14, radius: 6 },
  ],
  // 岔林裡兩條會繞回主路的假路
  falseTrails: [
    { stop: 'fork', from: -14, to: 128, bulge: 62 },
    { stop: 'fork', from: 52, to: 196, bulge: -58 },
  ],
  // 右側高地腳下的泉眼 → 獨木橋 → 往西南
  stream: {
    stop: 'bridge',
    path: [[215, 24], [130, -14], [60, 9], [18], [-18], [-80, -16], [-190, 20], [-330, -30], [-520, 30], [-900], [-1500, -40]],
  },

  // 橫過路的緩坡。走在路上，往前只看得到下一個停點
  ridges: [
    { along: 350, height: 7, width: 58 },
    { along: 612, height: 8, width: 60 },
    { along: 890, height: 9, width: 58 },
    { along: 1140, height: 6, width: 50 },
    { along: 1432, height: 10, width: 62 },
    { along: 1735, height: 12.5, width: 64 },
    { along: 2062, height: 9, width: 60 },
    { along: 2372, height: 13, width: 58 },
    { along: 2632, height: 8, width: 56 },
  ],

  // 路右手邊的長崗，把迷宮塔擋在後面；只在里程石正對塔的方向開一道口。再加上狼丘
  createRelief({ pointOnRoad, STOP_AT, SPOTS, TOWER, PLAN_SCALE }) {
    const hill = LONG_HILL_AT.map(along => {
      const p = pointOnRoad(Math.max(0, along * PLAN_SCALE));
      const beforeGate = Math.min(0, along);
      return [p.x + p.ty * 270 + p.tx * beforeGate, p.y - p.tx * 270 + p.ty * beforeGate];
    });
    const milestone = pointOnRoad(STOP_AT.milestone);
    const away = Math.hypot(TOWER.x - milestone.x, TOWER.y - milestone.y);
    const toTower = { x: (TOWER.x - milestone.x) / away, y: (TOWER.y - milestone.y) / away };
    // 從里程石望向塔的那條線：ahead 是往塔的距離，aside 是偏離多少
    const sightline = (x, y) => {
      const ex = x - milestone.x;
      const ey = y - milestone.y;
      return { ahead: ex * toTower.x + ey * toTower.y, aside: ex * toTower.y - ey * toTower.x };
    };
    const crest = SPOTS['wolf-crest'];

    function longHill(x, y, city) {
      if (x < -3700 || x > -1200 || y < -2900 || y > 500) return 0;
      let distance = Infinity;
      for (let i = 0; i < hill.length - 1; i++) distance = Math.min(distance, distanceToSegment(x, y, hill[i], hill[i + 1]).distance);
      if (distance > 420) return 0;
      const { ahead, aside } = sightline(x, y);
      const gap = ahead > 0 ? Math.exp(-((aside / 84) ** 2)) : 0;
      const nearWolfHill = ellipseMask(x, y, crest.x, crest.y, 430);
      return 40 * Math.exp(-((distance / 118) ** 2)) * (1 - 0.97 * gap) * (1 - 0.12 * nearWolfHill) * smoothstep(1, 1.04, city);
    }
    return {
      heightAt: (x, y, city) => longHill(x, y, city) + ellipseMask(x, y, crest.x, crest.y, 84, 70) * 17,
      // 望塔的那條線上不長樹
      keepsClear(x, y) {
        const { ahead, aside } = sightline(x, y);
        return ahead > 0 && ahead < 2600 && Math.abs(aside) < 20 + ahead * 0.02;
      },
    };
  },

  // 這些地方四周不長樹
  clearings: [
    ['gate', 95], ['field', 46], ['herd-meadow', 17], ['bee-tree', 14], ['wallow', 19], ['kiln', 15],
    ['horunka', 57], ['log-bridge', 14], ['milestone', 12], ['wolf-crest', 46], ['wolf-den', 24],
  ],
  copses: [['copse', 24], ['field-copse', 26]], // 作息表裡動物會躲進去的樹叢
  quiet: { stop: 'quiet', forward: -10, radius: 170 }, // 風最大、什麼都沒有的一段

  field: { halfLength: 31, halfWidth: 21 }, // SPOTS.field 這塊田多大
  // 地表：spot 從 inner 公尺內全是，到 outer 沒有。reach 是要檢查多遠
  surfaces: {
    mud: [{ spot: 'wallow', inner: 6.5, outer: 12.5 }, { spot: 'log-bridge', inner: 3, outer: 9, strength: 0.8 }],
    bare: [ // 踩禿的地：門口、炭窯、村子最禿；野豬常走的地方只是草變稀
      { spot: 'gate', inner: 7, outer: 21, strength: 0.8 },
      { spot: 'kiln', inner: 8, outer: 15 },
      { spot: 'horunka', inner: 9, outer: 30, strength: 0.8 },
      { spot: 'herd-meadow', inner: 8, outer: 13, strength: 0.32 },
      { spot: 'wolf-crest', inner: 6, outer: 30, strength: 0.6 },
      { spot: 'wolf-den', inner: 4, outer: 10, strength: 0.95 },
      { spot: 'wallow', inner: 12, outer: 22, strength: 0.5 },
      { spot: 'milestone', inner: 1, outer: 4.5, strength: 0.7 },
    ],
  },
  hollows: [{ spot: 'wallow', depth: 1.05, inner: 3.5, outer: 13 }], // 往下凹的地方
  flats: [['field', 34], ['kiln', 14], ['horunka', 60]], // 整平的地方
  // 野豬踩出來的小路：[從哪個停點, 往前幾公尺, 到哪個停點, 往前幾公尺]
  animalPaths: [['field', 16, 'herd', -6], ['herd', 8, 'worm', -60]],
  animalsKeepToRoadAt: 'bridge', // 動物換地方時，過這裡一定走橋

  // 玩家安全的地方，和倒下後醒來的停點
  safeAreas: [['gate', 26], ['milestone', 16], ['kiln', 17], ['horunka', 54]],
  restStops: ['gate', 'milestone', 'kiln', 'horunka'],
  isInsideCity: false,
};
