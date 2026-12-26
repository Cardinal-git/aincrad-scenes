// 森丘險徑：從霍倫卡北口上山，穿過沒有屋頂的遺跡，走到最後一棵樹。right 為正在路的右側（東側）。
export const MAP = {
  road: [
    [-3144, 306],
    [-3112, 420],
    [-3000, 620],
    [-2870, 840],
    [-2650, 1010],
    [-2470, 1220],
    [-2400, 1480],
    [-2250, 1710],
    [-2080, 1960],
    [-1880, 2170],
    [-1650, 2330],
  ],
  winding: 20,
  isFootpath: true, // 窄窄的一條，沒有車轍
  planLength: 2600,
  grasses: [0.6, 0.5, 0.4], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 0, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -3380, y: 60, width: 2000, height: 2520, cell: 4 },
  roadside: ['cairn', 'trunk', 'shrine', 'camp', 'game', 'stile', 'pole'], // 空的地方放哪幾種小東西，見 places/roadside.js
  stops: [
    { id: 'north', plan: 0, name: '霍倫卡北口' },
    { id: 'wall', plan: 455, name: '會說話的牆' },
    { id: 'steps', plan: 850, name: '往上的石階' },
    { id: 'hall', plan: 1200, name: '沒有屋頂的大廳' },
    { id: 'table', plan: 1425, name: '平平的石頭' },
    { id: 'lookout', plan: 1660, name: '兩塊瞭望的石頭' },
    { id: 'saddle', plan: 2010, name: '看得到兩邊的地方' },
    { id: 'hut', plan: 2300, name: '留柴的小屋' },
    { id: 'edge', plan: 2584, name: '樹停下來的地方' },
  ],
  spots: beside => ({
    horunka: { x: -3150, y: 250, tx: 0, ty: 1 },
    sticks: beside('north', 14, 3.4),
    steps: beside('steps', 0, 0),
    wall: beside('wall', 0, -9),
    hall: beside('hall', 6, -21),
    halltree: beside('hall', 12, -27),
    table: beside('table', 0, 12),
    lookout: beside('lookout', -12, -10), // 近的那一塊
    lookout2: beside('lookout', 32, 12), // 遠的那一塊
    saddle: beside('saddle', 0, 0),
    hut: beside('hut', 0, -14),
    last: beside('edge', -4, 7),
  }),
  trees: [
    { spot: 'halltree', kind: 'oak', scale: 2.0 }, // 從屋子中間長出來的那一棵
    { spot: 'last', kind: 'oak', scale: 1.5 }, // 最後一棵
  ],
  stream: null,
  waterWarning: '',
  ridges: [
    { along: 455, height: 11, width: 74 },
    { along: 860, height: 6, width: 56 },
    { along: 1200, height: 6, width: 62 },
    { along: 1660, height: 7, width: 58 },
    { along: 2010, height: 14, width: 92 },
  ],
  createRelief: () => ({ heightAt: () => 0 }),
  clearings: [
    ['horunka', 57],
    ['wall', 17],
    ['hall', 21],
    ['table', 13],
    ['lookout', 19],
    ['lookout2', 19],
    ['saddle', 42],
    ['hut', 15],
    ['last', 26],
  ],
  copses: [],
  quiet: null,
  field: null,
  dryland: { x: -800, y: 2400, rx: 800, ry: 640 }, // 荒野：草幾乎不長，地是裂的
  surfaces: {
    mud: [],
    bare: [
      { spot: 'horunka', inner: 9, outer: 30, strength: 0.8 },
      { spot: 'steps', inner: 2, outer: 9, strength: 0.6 },
      { spot: 'wall', inner: 3, outer: 13, strength: 0.7 },
      { spot: 'hall', inner: 8, outer: 18, strength: 0.75 },
      { spot: 'table', inner: 3, outer: 9, strength: 0.75 },
      { spot: 'hut', inner: 5, outer: 13, strength: 0.8 },
    ],
  },
  hollows: [],
  flats: [
    ['horunka', 60],
    ['wall', 13],
    ['hall', 18],
    ['table', 9],
    ['hut', 12],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['horunka', 58],
    ['wall', 18],
    ['hut', 26],
  ],
  restStops: ['north', 'wall', 'hut', 'edge'],
  isInsideCity: false,
};
