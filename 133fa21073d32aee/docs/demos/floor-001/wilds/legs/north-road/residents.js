// 北大路上的人。跟 floors/floor-001/areas/w05-north-road/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';

const onRoad = (along, right, facing = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + facing };
};
const LEFT = Math.PI / 2;
const { board, gate } = SPOTS;
// 海因坐在車上或蹲在輪子旁邊；位置由 deeds.js 每格更新
export const DRIVER = { x: 0, y: 0, heading: 0 };

export const RESIDENTS = [
  {
    id: 'miura', name: '三浦', look: 'miura', opens: true,
    plan: [
      { from: 7, at: { ...offsetFrom(board, -1.4, 0.6), heading: Math.atan2(board.ty, board.tx) + LEFT }, pose: 'greet' },
      { from: 12, at: { ...offsetFrom(board, 0.4, 2.2), heading: Math.atan2(board.ty, board.tx) + LEFT }, pose: 'eat' },
      { from: 13, at: { ...offsetFrom(board, -1.4, 0.6), heading: Math.atan2(board.ty, board.tx) + LEFT }, pose: 'greet' },
      { from: 19.5, at: null },
    ],
    lines: {
      first: '再來兩個！穩穩打！……喔，你一個人？那就再來一個！',
      then: [
        '我湊成過十一隊。走的時候每一隊都說，下次換你。',
        '人數剛好的時候，我都會突然肚子痛。',
        '出去走路沒事，跑起來就有事。狼追跑的。我聽回來的人說的。',
        '那邊有個大嗓門的攤子，賣我喉糖。她說我是她最好的客人。',
      ],
      evening: ['今天湊了兩隊。明天再來。……明天說不定剛好缺一個。'],
      after: {
        fourth: '第四隊？四個都在？一個都沒少？……（他把炭筆放下。手上全是黑的。）那一道，我可以不用再描了。',
        asked: '……我？（他往城門外走了三步，停下來，看著自己的腳。）三步。昨天是兩步。',
        signs: '那些牌子我知道！回來的人都在講第三塊。我還沒看過第一塊。',
      },
    },
  },
  {
    id: 'hein', name: '海因', look: 'hein', opens: true, reach: 3.6,
    plan: [
      { from: 6.8, at: DRIVER, pose: 'drive', isDriven: true },
      { from: 9.3, at: DRIVER, pose: 'hammer', isDriven: true },
      { from: 10.6, at: DRIVER, pose: 'drive', isDriven: true },
      { from: 11.8, at: onRoad(STOP_AT.party + 24, -3.4, 1.4), pose: 'eat', onGround: true },
      { from: 13.6, at: DRIVER, pose: 'drive', isDriven: true },
      { from: 17, at: null },
    ],
    lines: {
      first: '要搭車就跳上來，後面有位子。不快。快的你自己跑。',
      then: [
        '魚乾不急。急的話我就不會賣魚乾。',
        '輪子每天都在那個坡掉一次。我修它，它掉下來，我們兩個處得很好。',
        '跑過去的人，十個有九個會在前面坐下來喘。我慢慢走過去，跟他們說早安。',
        '牌子？什麼牌子。……你看到第幾塊了？',
      ],
      after: {
        wheel: '你扶得比上次那個人穩。上次那個人一直問要多久。',
        signs: '六塊都看完了？（他咳了一聲。）字是醜了一點。',
        flower: '還在？……我每天早上看一眼，沒有踩到就好。',
        'hat-back': '牠戴著帽子，還是走一樣慢。所以不是在找帽子。我放心了。',
      },
    },
  },
  {
    id: 'bruno', name: '布魯諾', look: 'bruno',
    plan: [
      { from: 6, at: { ...offsetFrom(gate, 5.6, 7.4), heading: Math.atan2(gate.ty, gate.tx) - 0.4 }, pose: 'stand' },
      { from: 13, at: { ...onRoad(6, 11.4, 0), heading: Math.PI }, pose: 'lean' },
      { from: 18, at: { ...offsetFrom(gate, 5.6, 7.4), heading: Math.atan2(gate.ty, gate.tx) - 0.4 }, pose: 'stand' },
      { from: 23, at: null },
    ],
    lines: {
      first: '跑出去的，三十一個。跑回來的，十九個。',
      then: [
        '走出去的，全部都走回來了。我只負責數。',
        '沒有跑回來的，不一定是不好。有人在美黛喝湯，忘了。',
        '那個喊人的，他站的地方離門檻四十二步。上星期是四十步。',
      ],
      night: ['門不關。關了，他們會跑更快。'],
      after: { 'wolf-walk': '牠陪你走了一段？……那算兩個走回來的。' },
    },
  },
];
