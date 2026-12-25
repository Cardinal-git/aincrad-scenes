// 西林裡的人。跟 floors/floor-001/areas/w03-west-wood/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { DECK_HEIGHT } from './plan.js';

const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const { nursery, treehouse } = SPOTS;
const LEFT = Math.PI / 2;
const deck = (right, forward, facing, lift = 0.07) => ({
  ...beside(treehouse, right, forward, facing),
  height: groundHeight(treehouse.x, treehouse.y) + DECK_HEIGHT + lift,
});
// 坐在平台邊，腳垂在外面
const deckEdge = (right, forward, facing) => {
  const at = deck(right, forward, facing);
  return { ...at, sits: { height: at.height, footing: at.height - DECK_HEIGHT } };
};
const onRoad = (along, right, facing = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + facing };
};

// 蒂爾達早上帶著小株散步：在這兩點之間來回，走到了就換另一頭（deeds.js）
export const STROLL = {
  at: onRoad(STOP_AT.nursery - 34, 1.4, Math.PI),
  ends: [onRoad(STOP_AT.nursery - 34, 1.4, Math.PI), onRoad(STOP_AT.nursery + 18, 1.4, 0)],
};

// 小屋的門前，面朝屋裡
const HUT = { ...nursery, ...beside(nursery, -5.2, -2.6) };
const hutTurn = Math.atan2(nursery.ty, nursery.tx) - Math.PI / 2 + 0.5;
const HUT_DOOR = {
  x: HUT.x + 0.45 * Math.cos(hutTurn) + 1.95 * Math.sin(hutTurn),
  y: HUT.y + 0.45 * Math.sin(hutTurn) - 1.95 * Math.cos(hutTurn),
  heading: hutTurn + Math.PI / 2,
};

export const RESIDENTS = [
  {
    id: 'uno',
    name: '宇野',
    look: 'uno',
    opens: true,
    reach: 5.2,
    plan: [
      { from: 6.5, at: deckEdge(-1.95, 0.5, LEFT), pose: 'sit' }, // 腳垂在平台外面
      { from: 11, at: deck(-1.2, 1.3, 2.2), pose: 'crook' },
      { from: 14, at: deckEdge(-1.95, 0.5, LEFT), pose: 'sit' },
      { from: 21, at: deck(0.7, 1.3, -LEFT, 0.1), pose: 'sleep' },
    ],
    lines: {
      first: '別上來！……啊，抱歉。我是說，梯子收起來了。水桶可以用。',
      then: [
        '我第一天跑到這裡，爬上來，就沒有再下去過。',
        '從上面看，牠們走的路是一圈一圈的。最後都會繞到同一個地方。',
        '野豬、狼、草，全都不會爬樹。我查過。……我用看的查的。',
        '地上？下禮拜吧。',
      ],
      rain: ['下雨的時候這裡最好。你聽，整座林子都在鼓掌。'],
      night: ['牠們今天晚上也回去了。二十一株。……二十二。'],
      after: {
        bucket: '這個……是熱的？（上面安靜了很久。水桶慢慢升上去。）',
        ring: '你去看了？牠們真的圍成一圈？我就說吧。我就說吧！',
      },
    },
  },
  {
    id: 'tilda',
    name: '蒂爾達',
    look: 'tilda',
    door: HUT_DOOR,
    plan: [
      { from: 5.5, at: beside(nursery, 1.0, -0.2, 0), pose: 'tend' },
      { from: 9, at: STROLL.at, pose: 'stand' },
      { from: 11.5, at: beside(nursery, 4.12, 2.6, LEFT), pose: 'eat' },
      { from: 13, at: beside(nursery, 1.4, -3.75, Math.PI), pose: 'lay' },
      { from: 16, at: beside(nursery, 2.2, 1.6, -LEFT), pose: 'hoe' },
      { from: 19, at: null },
    ],
    lines: {
      first: '腳抬高。那是小三，牠昨天才會走。',
      then: [
        '牠們不認人，認圍裙。所以我這件從來沒有洗過。',
        '長大了就叫牠們走。走掉的第二天，又會有一株回來站在籬笆外面。我不看牠。',
        '會開花的那種，種子只有一顆。你知道那要等幾年嗎？我也不知道。',
        '村子裡的人說牠們是害草。那是因為沒有餵過。',
      ],
      evening: ['進屋了進屋了。小門是給你們走的，不是給我。'],
      rain: ['下雨不用澆。你看牠們，嘴巴張那麼大。'],
      after: {
        seedbed: '你澆得慢，很好。澆太快，牠們會打嗝。',
        apron: '借你一角。記得還。……不還也行，反正我這件還很大。',
        ring: '你坐到天黑了？……那牠認得你了。以後你來，牠不會轉過來。那就是認得的意思。',
      },
    },
  },
];
