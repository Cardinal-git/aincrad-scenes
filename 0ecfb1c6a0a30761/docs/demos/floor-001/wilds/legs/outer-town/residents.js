// 外城西半的人：幾點在哪、手上在做什麼、會說什麼。跟 floors/floor-001/areas/w00-outer-town/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { ROAD_LENGTH, SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { PLOT } from './plot.js';
import { atDoorOf } from './plan.js';

const around = (spot, right, forward, facing = 0) => ({
  x: spot.x + right * spot.ty + forward * spot.tx,
  y: spot.y - right * spot.tx + forward * spot.ty,
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const onRoad = (along, right, facing = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + facing };
};
const inPlot = (along, across, facing = 0) => ({
  ...PLOT.inField({ along, across }),
  heading: Math.atan2(SPOTS.field.ty, SPOTS.field.tx) + facing,
});
const { crates, hut, mason, hopscotch } = SPOTS;
const LEFT = Math.PI / 2;

export const RESIDENTS = [
  {
    id: 'pip',
    name: '皮普',
    look: 'pip',
    opens: true,
    plan: [
      { from: 6, at: around(crates, 0.7, -2.8), pose: 'scrub' },
      { from: 12, at: atDoorOf('soup', 0.95, 1.8), pose: 'eat' },
      { from: 13, at: around(crates, 0.7, -2.8), pose: 'scrub' },
      { from: 19, at: null },
    ],
    lines: {
      first: '嘿，別踩水。……啦、啦啦，啦——',
      then: [
        '牆那邊每天都有人奏樂。我聽久了就會了。',
        '這些箱子裝麵包上去，空的回來。空的比較重，你不信？',
        '（他又哼起來，慢了半拍。）',
      ],
      rain: ['下雨天箱子自己會洗。'],
      after: { tune: '你說那邊高上去？……我試過了，還是我的順口。', soup: '老闆今天多給你一勺了吧。' },
    },
  },
  {
    id: 'tobias',
    name: '托比亞斯',
    look: 'tobias',
    staysDry: false,
    plan: [
      { from: 5.5, at: atDoorOf('soup', 0.48, -1.95), pose: 'stir' },
      { from: 14.5, at: atDoorOf('soup', 0.8, -0.9), pose: 'lean' },
      { from: 17, at: atDoorOf('soup', 0.48, -1.95), pose: 'stir' },
      { from: 22, at: null },
    ],
    lines: {
      first: '坐。碗自己拿。',
      then: ['少什麼？不知道。喝得下去就好。', '以前桌上有一罐，大家傳來傳去。破了。', '鍋子別碰。'],
      evening: ['剩最後半鍋。'],
      after: { salt: '……好久沒有人伸手去拿別人面前的東西了。' },
    },
  },
  {
    id: 'kashiwagi',
    name: '柏木',
    look: 'kashiwagi',
    plan: [
      { from: 7, at: atDoorOf('soup', 1.98, 1.0, true), pose: 'eat' },
      { from: 15, at: onRoad(STOP_AT.well - 20, 3.0, 2.4), pose: 'stand' },
      { from: 17.5, at: atDoorOf('soup', 1.98, 1.0, true), pose: 'eat' },
      { from: 21.5, at: null },
    ],
    lines: {
      first: '別急著問。先喝完。',
      then: [
        '今天猜是芹菜。老闆說不是。他自己也不知道是什麼。',
        '那邊的班表上，早就沒有我的名字了。這裡明天有。',
        '桌子中間那一圈印子，你看到了嗎？以前放過什麼。',
      ],
      after: { salt: '原來不是少了一味。是少了一個人把它遞過來。' },
    },
  },
  {
    id: 'mira',
    name: '蜜拉',
    look: 'mira',
    opens: true,
    plan: [
      { from: 7, at: onRoad(STOP_AT.alley + 62, 3.2, -2.2), pose: 'hug' },
      { from: 15, at: around(hopscotch, 1.4, -2.2, LEFT), pose: 'stand' },
      { from: 18, at: null },
    ],
    fine: { lines: ['今天跑腿不收錢。……可是我今天也不跑。'] },
    lines: {
      first: '往城門？跟著車輪印走就對了。岔路那邊是死巷。',
      then: ['最後一格不能踩重。奶奶說的。', '一、三、二、五，再回四。', '水井的水早上最冰。'],
      after: { hop: '你跳錯了啦！是三，不是二。' },
    },
  },
  {
    id: 'lulu',
    name: '露露',
    look: 'lulu',
    plan: [
      { from: 9, at: around(hopscotch, 0, -1.4), pose: 'hop' },
      { from: 12, at: null },
      { from: 14, at: around(hopscotch, 0, -1.4), pose: 'hop' },
      { from: 18, at: null },
    ],
    lines: { first: '一、三、二、五，再回四！', then: ['為什麼是這個順序？就是這個順序啊。', '換你！'], after: { hop: '再一次！' } },
  },
  {
    id: 'mizuno',
    name: '水野',
    look: 'mizuno',
    plan: [
      { from: 8, at: atDoorOf('tailor', 0.8, 1.1), pose: 'sew' },
      { from: 12.5, at: atDoorOf('soup', 0.72, 0.3), pose: 'eat' },
      { from: 13.5, at: atDoorOf('tailor', 0.8, 1.1), pose: 'sew' },
      { from: 19.5, at: null },
    ],
    lines: {
      first: '你外套右邊的線頭鬆了。……不好意思，職業病。',
      then: [
        '店裡賣的數值比較高，我知道。可是這一件不會磨脖子。',
        '這裡的人都沒帶行李來，所以我每件都多縫一個口袋。',
        '看得出是誰穿的衣服，才算做完。',
      ],
      after: { pocket: '空的也沒關係。口袋是拿來等東西的。' },
    },
  },
  {
    id: 'kaspar',
    name: '卡斯帕',
    look: 'kaspar',
    plan: [
      { from: 7, at: atDoorOf('leather', 0.85, -1.5), pose: 'hammer' },
      { from: 13, at: atDoorOf('leather', 0.95, 1.2), pose: 'tie' },
      { from: 18.5, at: null },
    ],
    lines: {
      first: '背帶。往樓上走的用左邊那幾條。',
      then: ['最邊上那條不賣。', '一條好背帶，要讓人忘了自己背著東西。', '量肩膀。站直。'],
      after: { strap: '他說隔天來拿。那天鐘響得特別久。' },
    },
  },
  {
    id: 'oka',
    name: '岡',
    look: 'seo',
    plan: [
      { from: 8, at: around(SPOTS.washing, 0.2, 0.2), pose: 'scrub' },
      { from: 11, at: null },
      { from: 13, at: inPlot(6, 24, 0.3), pose: 'hoe' },
      { from: 18, at: atDoorOf('farmhouse', 3.85, 1.5), pose: 'eat' },
      { from: 20, at: null },
    ],
    lines: { first: '六個人的衣服。猜拳輸的洗。', then: ['我三天都出剪刀。', '等回去以後……啊，算了，先洗完。'] },
  },
  {
    id: 'walle',
    name: '瓦勒',
    look: 'walle',
    plan: [
      { from: 6.5, at: around(mason, 0.4, -2.0, -2.2), pose: 'lay' },
      { from: 11, at: around(mason, 2.4, 1.3, 0), pose: 'sit', brings: 'block' },
      { from: 15, at: onRoad(STOP_AT.wall - 6, 2.7, 2.6), pose: 'stand' },
      { from: 18, at: null },
    ],
    lines: {
      first: '今天的還沒放。你手有空？',
      then: ['一天一塊。急什麼。', '石頭後來拿去鋪路了。路比較有用，我知道。', '你剛才踩的那塊，左邊缺一角的，是我鑿的。'],
      after: { stone: '嗯。那一塊以後就是你放的了。我記得住。' },
    },
  },
  {
    id: 'ozaki',
    name: '尾崎',
    look: 'ozaki',
    plan: [
      { from: 6, at: inPlot(-8, -10.5, 0.4), pose: 'stand' },
      { from: 9, at: atDoorOf('farmhouse', 2.75, 2.7, true), pose: 'stand' },
      { from: 13, at: inPlot(-10, 12, 0.2), pose: 'hoe' },
      { from: 18, at: atDoorOf('farmhouse', 3.85, 0.35), pose: 'eat' },
      { from: 20, at: null },
    ],
    lines: {
      first: '昨晚十一棵。前天九棵。……抱歉，習慣了，什麼都要記。',
      then: [
        '都在白石頭外面。裡面一棵也沒少過。',
        '每天翻的地方不一樣，可是都離那棵橡樹不遠。',
        '租約寫到明年秋天。簽的時候手有點抖。',
      ],
      after: { acorns: '……零。寫零的時候，粉筆差點斷掉。' },
    },
  },
  {
    id: 'tashiro',
    name: '田代',
    look: 'tashiro',
    plan: [
      { from: 7, at: inPlot(9, 16, 0.2), pose: 'hoe' },
      { from: 12, at: null },
      { from: 13.5, at: inPlot(-14, 20, 0.1), pose: 'hoe' },
      { from: 18, at: atDoorOf('farmhouse', 5.38, 0.35, true), pose: 'eat' },
      { from: 20, at: null },
    ],
    lines: {
      first: '腰好痛！不過這是我種的，這是我種的，那也是我種的。',
      then: ['下個月要種蘿蔔。', '我以前連盆栽都養死。'],
      after: { acorns: '哇，一棵都沒少。那我們今天做什麼？' },
    },
  },
  {
    id: 'mayu',
    name: '真由',
    look: 'mayu',
    plan: [
      { from: 7, at: atDoorOf('farmhouse', 1.2, -1.2), pose: 'sweep' },
      { from: 11.5, at: null },
      { from: 16.5, at: atDoorOf('farmhouse', 4.2, -1.5, true), pose: 'carry' },
      { from: 18, at: atDoorOf('farmhouse', 5.42, 1.5, true), pose: 'eat' },
      { from: 20, at: null },
    ],
    lines: { first: '椅子不要嫌。六把都是別人不要的。', then: ['第七把？……想坐就坐啊。', '湊白天在睡，小聲一點。'] },
  },
  {
    id: 'minato',
    name: '湊',
    look: 'minato',
    plan: [
      { from: 5.5, at: null },
      { from: 16.5, at: around(hut, -0.4, 1.9, LEFT), pose: 'sit', brings: 'stump' },
      { from: 20, at: inPlot(-6, -10.8, LEFT), pose: 'stand' },
      { from: 1, at: around(hut, -0.4, 1.9, LEFT), pose: 'sit' },
    ],
    lines: {
      first: '……噓。先聽。',
      then: ['牠們沒有在找菜。你看鼻子朝哪邊。', '燈不要點。點了，就只看得到燈。', '睡不著的人，剛好守夜。'],
      night: ['來了。從牆那邊。一、二……四頭。', '橡樹是牠們先認識的。我們只是把田畫到它旁邊。'],
      after: { acorns: '今天牠們停在牆那邊。吃得好大聲。' },
    },
  },
  {
    id: 'jost',
    name: '約斯特',
    staysOut: true, // 下雨也守著車
    look: 'jost',
    opens: true,
    plan: [
      { from: 7, at: onRoad(26.5, 4.3, LEFT), pose: 'tie' },
      { from: 12, at: atDoorOf('soup', 1.98, 0.1, true), pose: 'eat' },
      { from: 13, at: onRoad(26.5, 4.3, LEFT), pose: 'tie' },
      { from: 19, at: null },
    ],
    fine: { lines: ['今天我不拉韁繩。讓馬自己決定要去哪。牠決定不去。'] },
    lines: {
      first: '走路去城門要一刻多鐘，坐車打個盹就到！不過走路看得到我家的羊。',
      then: ['豆子又上屋頂了。你往工坊街走，抬頭看看。', '那隻羊每次都比我先聽見。', '上次講到哪？喔，梯子。'],
      after: { wheat: '牠看你了？牠從來不看我。' },
    },
  },
  {
    id: 'emil',
    name: '埃米爾',
    look: 'emil',
    plan: [
      { from: 12.9, at: { ...onRoad(ROAD_LENGTH - 3, -6.4), heading: -LEFT }, pose: 'lean' },
      { from: 17, at: null },
      { from: 21.9, at: { ...onRoad(ROAD_LENGTH - 3, -6.4), heading: -LEFT }, pose: 'lean' },
      { from: 5.4, at: null },
    ],
    lines: {
      first: '外面的牌子看一眼再走。',
      then: ['碗在門外。左邊那個。', '牆那邊？瓦勒說還要四百年。'],
      night: ['今天出去的，還有三個。'],
    },
  },
];
