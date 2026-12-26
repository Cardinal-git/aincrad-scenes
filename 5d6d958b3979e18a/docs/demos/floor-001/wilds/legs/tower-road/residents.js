// 塔前這一段的人。跟 floors/floor-001/areas/w07-tower-road/ 的人物卡同一份作息。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS } from '../../terrain/land.js';
import { DOOR, FIRE, MAP_SHEET } from './plan.js';

const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const LEFT = Math.PI / 2;
const { camp, clappers, mender } = SPOTS;
const byFire = (right, forward) => {
  const at = offsetFrom(camp, right, forward);
  return { ...at, heading: Math.atan2(FIRE.y - at.y, FIRE.x - at.x) };
};

export const RESIDENTS = [
  {
    id: 'grau',
    name: '葛羅',
    look: 'grau',
    opens: true,
    plan: [
      { from: 6.5, at: beside(mender, 1.0, -1.5, -LEFT), pose: 'lay' },
      { from: 9.5, at: beside(clappers, 1.3, 4.5, LEFT), pose: 'ring' },
      { from: 11.5, at: beside(mender, -2.3, -2.2, -LEFT), pose: 'eat' },
      { from: 13, at: beside(mender, 1.0, 1.5, -LEFT), pose: 'hoe' },
      { from: 18, at: null },
    ],
    lines: {
      first: '小聲走。不是怕牠們，是木片響的時候要聽得到。',
      then: [
        '木片是我掛的。牠們經過會響。牠們也知道會響。所以牠們每次都從同一個地方經過。',
        '不是要趕誰。兩邊都知道對方在哪，就不會撞到。',
        '去塔裡的人只看前面。路是我鋪的，沒有人看過。沒看過就是鋪得好。',
        '這段路每個月往下沉一點。塔很重。',
      ],
      rain: ['下雨天牠們不出來。跟我一樣。'],
      after: { patrol: '你站著讓牠們過去了？……對，就是這樣。我花了三年才學會。', paving: '你放的那塊我踩過了，沒有晃。' },
    },
  },
  {
    id: 'shibata',
    name: '芝田',
    look: 'shibata',
    opens: true,
    plan: [
      {
        from: 7,
        at: { ...offsetFrom(MAP_SHEET, -1.3, 0.6), heading: Math.atan2(MAP_SHEET.ty, MAP_SHEET.tx) - LEFT },
        pose: 'practice',
      },
      { from: 12, at: byFire(-1.9, 0.4), pose: 'eat', brings: 'stump' },
      {
        from: 13,
        at: { ...offsetFrom(MAP_SHEET, -1.3, -0.7), heading: Math.atan2(MAP_SHEET.ty, MAP_SHEET.tx) - LEFT },
        pose: 'practice',
      },
      { from: 18.5, at: byFire(-1.9, 0.4), pose: 'sit' },
      { from: 23, at: null },
    ],
    lines: {
      first: '你剛出來？樓梯在左邊還是右邊？……啊，你是要進去。那，出來再告訴我。',
      then: [
        '我沒有進去過。地圖是問來的。一個人記一點，我全部畫上去。',
        '樓梯現在有十三座。有四座是往下的。我覺得有人在說夢話，可是我沒有擦掉。',
        '同一個房間，有人說有火把，有人說沒有。我兩種都畫。說不定他們在裡面的時間不一樣。',
        '畫錯了也沒關係。大家看了就會說「不是這樣」，然後多告訴我一點。',
      ],
      night: ['晚上問到的最準。累的人不會吹牛。'],
      after: {
        peek: '往前十幾步就沒光了？……等一下，十幾，是十三還是十五？（他已經蹲下去畫了。）',
        echo: '你去喊過那面岩壁？我第一個月的地圖，有一半是在那邊聽來的。',
      },
    },
  },
  {
    id: 'misato',
    name: '美里',
    look: 'chise',
    plan: [
      { from: 6, at: byFire(0.4, -2.1), pose: 'sew', brings: 'stump' },
      { from: 10, at: null },
      { from: 16, at: byFire(2.3, -1.2), pose: 'sleep' },
      { from: 19, at: byFire(0.4, -2.1), pose: 'eat' },
      { from: 22, at: null },
    ],
    lines: {
      first: '……剛出來。不要跟我講話，讓我先聽一下風。',
      then: ['裡面沒有風。你待久了就會發現，你在找風。', '兩個人進去，要兩個人出來。我們數到二就好，很簡單。'],
    },
  },
  {
    id: 'norma',
    name: '諾瑪',
    look: 'norma',
    plan: [
      { from: 5.5, at: { x: -3.2, y: DOOR.y - 7, heading: 1.9 }, pose: 'sweep' },
      { from: 11.5, at: { x: 3.6, y: DOOR.y - 5.6, heading: -1.5 }, pose: 'eat', brings: 'block' },
      { from: 13, at: { x: 2.4, y: DOOR.y - 5, heading: 1.2 }, pose: 'sweep' },
      { from: 18, at: { x: 4.8, y: DOOR.y - 7.6, heading: 0.9 }, pose: 'lamp' },
      { from: 21, at: null },
    ],
    lines: {
      first: '踩那邊，這邊剛掃過。……要進去？先看一下地上的鞋印。有進有出的，才走。',
      then: [
        '葉子都往裡面吹。掃了三十年，沒有看過一片吹出來。',
        '這個門不會自己關。他們都這樣說。……我墊著。不關的東西，墊著也不吃虧。',
        '以前門裡面沒有人。現在每天有人進去。我就掃早一點。',
        '出來的人第一件事是抬頭。不管白天還是晚上。',
      ],
      evening: ['天黑以後我在這裡舉一下燈。十分鐘。看得到的人就看得到。'],
      after: {
        wedge: '你踢緊的？我昨天也覺得它鬆了。……人老了，踢不動。',
        peek: '看到什麼？沒看到，那就對了。我也沒看到過。我看的是鞋印。',
      },
    },
  },
];
