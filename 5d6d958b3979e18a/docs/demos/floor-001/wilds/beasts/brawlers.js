// 狗頭人、會走路的草、草原蜂各有哪幾招、多痛、多少血。數字照世界包 beta-20261226g 的戰鬥檔（層主寫的），改那邊就要改這裡。
// 傷害：戰鬥檔裡玩家的血是 615，這裡是 100
import { LEG_ID } from '../legs/current.js';

const FULL = 615;
const hurts = points => Math.round((points / FULL) * 1000) / 10;

// 舉過頭砸下來（大）、短打（小）。砸完手會麻，露出破綻。how：撐住的時候擺什麼樣子（people/poses.js），大招小招各一個
const club = (big, small, how) => [
  { id: 'jab', often: 2, tells: 0.6, swings: 0.16, stuck: 0.5, reach: 2.2, arc: 45, damage: hurts(small), poses: ['club', 'clubdown'], braced: how, begins: 'growl' },
  { id: 'smash', often: 1, tells: 1.2, swings: 0.18, stuck: 1.3, reach: 2.5, arc: 38, damage: hurts(big), poses: ['clubup', 'clubdown'], braced: `${how}up`, begins: 'growl', sound: 'hit' },
];
const KOBOLD = { kind: 'kobold', surface: 'metal', tall: 1.5, waits: 'club', hurts: 'hopback', lies: 'squat', keeps: 2 };
const KOBOLDS = {
  'hill-trail': { ...KOBOLD, name: '遺跡的狗頭人', life: 280, nerve: 'ruins-kobold', holdsWith: 'huh', attacks: club(172, 88, 'clubgrip') },
  'tower-road': { ...KOBOLD, name: '巡邏的狗頭人', life: 300, nerve: 'patrol-kobold', holdsWith: 'clack', stepsIn: true, attacks: club(185, 95, 'clubstep') },
  marsh: { ...KOBOLD, name: '沼地狗頭人', life: 260, nerve: 'marsh-kobold', attacks: club(168, 95, 'clubtake') },
};
export const koboldOf = (leg = LEG_ID) => KOBOLDS[leg] ?? KOBOLDS['hill-trail'];
// 沼地手上是空的那隻：甩繩圈，遠遠就丟過來。只有正前面
export const hookKobold = () => ({
  ...KOBOLDS.marsh,
  holdsWith: 'whirr',
  waits: 'empty',
  keeps: 4.5,
  attacks: [{ id: 'hook', often: 1, tells: 1.4, swings: 0.3, stuck: 1.4, reach: 7, arc: 13, damage: hurts(168), poses: ['twirl', 'throw'], braced: 'twirlfast', begins: 'whirl' }],
});

// 姿勢是 walker-body.js 的 mood。袋子鼓起來是噴酸水（大，只噴正前面），藤抬起來是抽（小）
export const WEED = {
  kind: 'weed',
  surface: 'shell',
  name: '會走路的草',
  life: 210,
  tall: 1.7,
  waits: 'chase',
  hurts: 'recoil',
  lies: 'rest',
  keeps: 1.9,
  holdsWith: 'gurgle',
  attacks: [
    { id: 'vine', often: 2, tells: 0.7, swings: 0.2, stuck: 0.5, reach: 2.4, arc: 45, damage: hurts(72), poses: ['calm', 'chase'], braced: 'grip', begins: 'rustle', sound: 'lash' },
    { id: 'spit', often: 1, tells: 1.4, swings: 0.35, stuck: 1.2, reach: 5, arc: 22, damage: hurts(140), poses: ['alert', 'chase', 'recoil'], braced: 'grip', begins: 'hiss', sound: 'splash' },
  ],
};

// 停在半空，身體彎起來是螫（大），直的是咬（小）。數字照層主的戰鬥檔 plains-wasp
export const WASP = {
  kind: 'wasp',
  surface: 'shell',
  name: '草原蜂',
  life: 110,
  tall: 0.3,
  waits: 'hover',
  hurts: 'hover',
  lies: 'hover',
  keeps: 2.3,
  angryFor: 14,
  attacks: [
    { id: 'bite', often: 2, tells: 0.6, swings: 0.3, stuck: 0.5, reach: 2.6, arc: 30, damage: hurts(55), poses: ['hover', 'dart'], leaps: 8, touch: 1 },
    { id: 'sting', often: 1, tells: 0.95, swings: 0.34, stuck: 0.9, reach: 2.8, arc: 26, damage: hurts(110), poses: ['bend', 'dart'], leaps: 8, touch: 1, begins: 'angry' },
  ],
};
