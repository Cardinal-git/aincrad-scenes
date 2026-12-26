// 西林：霍倫卡西邊的老林子。路走到一半就沒有了，剩下的跟著氣味走。
// right 為正在路的右側（北側）。
export const MAP = {
  road: [[-3198, 270], [-3300, 330], [-3440, 350], [-3570, 440], [-3690, 560], [-3830, 610], [-3960, 720], [-4046, 834]],
  winding: 16, // 路左右彎多少公尺
  isOldWood: true,
  roadFades: { stop: 'lost', over: 70 }, // 從這裡開始，路面慢慢看不見
  planLength: 1070,
  grasses: [0.3, 0.6, 0.4], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 0, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -4420, y: -80, width: 1500, height: 1300, cell: 4 },
  stops: [
    { id: 'west', plan: 0, name: '霍倫卡西口' },
    { id: 'bucket', plan: 235, name: '垂著水桶的樹' },
    { id: 'lost', plan: 470, name: '路沒有了' },
    { id: 'nursery', plan: 720, name: '圍著矮籬的苗圃' },
    { id: 'old', plan: 1046, name: '最老的那一株' },
  ],
  spots: beside => ({
    horunka: { x: -3150, y: 250, tx: 0, ty: 1 },
    treehouse: beside('bucket', 0, 7.5),
    fork: beside('lost', 0, 0),
    nursery: beside('nursery', 0, -13),
    old: beside('old', 19, 0),
    oldside: beside('old', 9, 4.5),
  }),
  trees: [{ spot: 'treehouse', kind: 'oak', scale: 2.1 }],
  // 三條看起來一樣的小路；對的那一條有淡淡的花粉飄出來
  falseTrails: [
    { stop: 'lost', from: 0, to: 150, bulge: 58 },
    { stop: 'lost', from: 22, to: 190, bulge: -52 },
  ],
  ridges: [
    { along: 130, height: 4, width: 46, reach: 160 },
    { along: 360, height: 6, width: 52, reach: 180 },
    { along: 610, height: 7, width: 56, reach: 180 },
    { along: 900, height: 5, width: 50, reach: 180 },
  ],
  createRelief({ SPOTS }) {
    const { old } = SPOTS;
    // 最老的那一株站在一個淺淺的碗底
    return { heightAt: (x, y) => -5.5 * Math.exp(-((x - old.x) ** 2 + (y - old.y) ** 2) / 34 ** 2) };
  },
  clearings: [['horunka', 57], ['nursery', 15], ['old', 21], ['fork', 5]],
  copses: [],
  quiet: null,
  field: null,
  surfaces: {
    mud: [],
    bare: [
      { spot: 'horunka', inner: 9, outer: 30, strength: 0.8 },
      { spot: 'treehouse', inner: 1, outer: 4, strength: 0.5 },
      { spot: 'nursery', inner: 5, outer: 10, strength: 0.7 },
      { spot: 'old', inner: 6, outer: 13, strength: 0.6 },
    ],
  },
  hollows: [],
  flats: [['horunka', 60], ['nursery', 12]],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [['horunka', 56], ['treehouse', 9], ['nursery', 13]],
  restStops: ['west', 'bucket', 'nursery'],
  isInsideCity: false,
};
