// 野外哪裡放什麼、多密、會不會過來。層主的表（F001_WILDS.md，2026-12-26），改數字改這裡就好；怎麼走在 roam.js。
//
//   from、to   沿路第幾公尺到第幾公尺，離路多遠都算
//   often      多密，見下面的 OFTEN
//   offRoad    最近能站在離路幾公尺的地方
//   foes       放什麼，十群裡各幾群：boar 青野豬、old 老野豬、wolf 灰狼（北大路是北狼）、worm 土蠕蟲、grass 會走路的草、kobold 狗頭人
//   bold       十群裡幾群看到人會過來。青野豬永遠不會，所以是從其他的裡面挑
//   night      夜裡不一樣的地方；night: null 是夜裡不放
//   onRoad     true：走在路上也會被追。只有塔前的夜裡
export const OFTEN = {
  // gap：每隔幾公尺一群；floor：走這麼多公尺沒看到（40 公尺內），就在前面補一群
  // near：離開路走的人，這麼多秒沒有一隻近到 25 公尺內，也補一群。只在旁邊遠遠看到，用跑的人不會覺得遇到了
  多: { gap: 80, floor: 200, near: 40 },
  普通: { gap: 110, floor: 300, near: 52 },
  少: { gap: 160, floor: 500, near: 75 },
};

// 還打不倒的，先用打得倒的代替。哪一種做好了，就把那一個拿掉
export const STAND_INS = { grass: 'wolf', kobold: 'wolf', worm: 'boar' };

export const ROAM = {
  meadow: [
    { from: 0, to: 250, often: '多', offRoad: 10, foes: { boar: 10 }, bold: 0 },
    { from: 250, to: 1100, often: '多', offRoad: 10, foes: { boar: 7, old: 2, worm: 1 }, bold: 2 },
    { from: 1100, to: 2200, often: '普通', offRoad: 15, foes: { boar: 5, old: 3, wolf: 2 }, bold: 3 },
    { from: 2200, to: 3400, often: '普通', offRoad: 25, foes: { wolf: 6, grass: 4 }, bold: 5, night: { foes: { wolf: 10 } } },
  ],
  'north-road': [
    { from: 0, to: 600, often: '普通', offRoad: 12, foes: { boar: 7, old: 3 }, bold: 1 },
    { from: 600, to: 1700, often: '多', offRoad: 25, foes: { wolf: 8, old: 2 }, bold: 6 },
  ],
  'east-road': [
    { from: 0, to: 1560, often: '普通', offRoad: 12, foes: { grass: 8, wolf: 2 }, bold: 6, night: { foes: { wolf: 10 } } },
    { from: 1560, to: 2700, often: '普通', offRoad: 15, foes: { old: 6, wolf: 4 }, bold: 4 },
    { from: 2700, to: 3600, often: '少', offRoad: 70, foes: { boar: 10 }, bold: 0 },
  ],
  'west-wood': [{ from: 0, to: 1100, often: '少', offRoad: 8, foes: { grass: 10 }, bold: 7, night: null }], // 草做好以後 often 改成「多」
  marsh: [
    { from: 540, to: 1735, often: '少', offRoad: 15, foes: { worm: 10 }, bold: 10 },
    { from: 1735, to: 2900, often: '普通', offRoad: 15, foes: { old: 6, boar: 4 }, bold: 3 },
  ],
  'rim-road': [
    { from: 0, to: 1330, often: '少', offRoad: 12, foes: { boar: 10 }, bold: 0 },
    { from: 3500, to: 5100, often: '普通', offRoad: 15, foes: { boar: 5, wolf: 5 }, bold: 4 }, // 1,330～3,500 是懸崖邊，不放
  ],
  'hill-trail': [
    { from: 0, to: 850, often: '少', offRoad: 20, foes: { wolf: 10 }, bold: 5 },
    { from: 850, to: 2050, often: '普通', offRoad: 10, foes: { kobold: 10 }, bold: 7 },
  ],
  barrens: [{ from: 150, to: 2100, often: '少', offRoad: 20, foes: { worm: 10 }, bold: 10 }], // 獨狼只有原本那一隻
  'tower-road': [{ from: 120, to: 1800, often: '普通', offRoad: 15, foes: { kobold: 10 }, bold: 7, night: { often: '多', bold: 9, onRoad: true } }],
  // 故意沒有的
  'outer-town': null, // 在城牆裡；缺口外夜裡的四頭在 legs/outer-town/fauna.js
  'river-road': null,
  'valley-road': null,
};

// 安靜的地方：這些停點前後 60 公尺、路兩旁 70 公尺內不放。寫 [起, 迄] 的是沿路第幾公尺
export const QUIET = {
  meadow: ['milestone', 'quiet', 'kiln'],
  'north-road': [[300, 600]],
  'east-road': ['view', 'ring', 'hollow'],
  'hill-trail': ['wall', 'hall', 'table', [2052, 2660]],
  'tower-road': ['clappers', 'mender', 'camp'],
};
// 夜裡什麼都不放的圓：[地點, 公尺]
export const EMPTY_AT_NIGHT = { 'west-wood': [['old', 150]] };
