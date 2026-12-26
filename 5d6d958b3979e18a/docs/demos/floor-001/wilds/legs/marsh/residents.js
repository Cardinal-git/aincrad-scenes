// 沼堤和谷口村的人。跟 floors/floor-001/areas/w04-marsh/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { offsetFrom } from '../../lib/offset.js';
import { CELLAR, SPRING, atDoorOf } from '../../places/valley-plan.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { DAMP_SPOT, EARTH_HEAP, HATCH, RIDGE } from './plan.js';

const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const onRoad = (along, right, facing = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + facing };
};
// 屋脊上，從中間往一頭走 forward 公尺
const onRidge = (forward, facing) => ({
  x: RIDGE.x + forward * Math.sin(RIDGE.turn),
  y: RIDGE.y - forward * Math.cos(RIDGE.turn),
  height: RIDGE.height + 0.13,
  heading: Math.atan2(-Math.cos(RIDGE.turn), Math.sin(RIDGE.turn)) + facing,
});
const LEFT = Math.PI / 2;
// 坐在屋脊上，腳踩著斜斜的屋頂
const onRidgeTop = (forward, facing) => {
  const at = onRidge(forward, facing);
  return { ...at, height: at.height - 0.42, sits: { height: at.height, footing: at.height - 0.34 } };
};
const { corral, pasture } = SPOTS;
// 奧圖跟在牛後面走；位置由 deeds.js 每格更新
export const HERDSMAN = { x: corral.x, y: corral.y, heading: 0 };

export const RESIDENTS = [
  {
    id: 'ruben',
    name: '魯本',
    look: 'ruben',
    opens: true,
    plan: [
      { from: 5.5, at: onRoad(STOP_AT.sluice + 17, 2.2, -LEFT), pose: 'stand' },
      { from: 7.5, at: { ...offsetFrom(DAMP_SPOT, 1.1, -0.4), heading: Math.atan2(DAMP_SPOT.ty, DAMP_SPOT.tx) + LEFT }, pose: 'lay' },
      { from: 11.5, at: beside(SPOTS.patch, 2.85, 5.5, LEFT), pose: 'eat' },
      { from: 13, at: { ...offsetFrom(EARTH_HEAP, -1.9, 1.1), heading: Math.atan2(EARTH_HEAP.ty, EARTH_HEAP.tx) - LEFT }, pose: 'hoe' },
      { from: 16.5, at: { ...offsetFrom(DAMP_SPOT, 1.1, -0.4), heading: Math.atan2(DAMP_SPOT.ty, DAMP_SPOT.tx) + LEFT }, pose: 'lay' },
      { from: 19, at: null },
    ],
    lines: {
      first: '走中間。邊上的土今天還沒乾。',
      then: [
        '昨天補的，今天又下去一指。明天再補一指。扯平。',
        '這道堤我爺爺砌的。他說撐一百年。今年剛好第一百零三年。',
        '走過的人都說謝謝。沒走過的人不知道有這條堤。那也是謝謝。',
        '近路？有人走。回來的時候腰上比較輕。',
      ],
      rain: ['下雨不能停。你不走快一點，會濕。'],
      after: { dyke: '你倒的那一籃，我看了，沒有塌。（他在木尺上多刻了一道，刻在別的地方。）', sluice: '是你轉的？今天水比較聽話。' },
    },
  },
  {
    id: 'gudrun',
    name: '古德倫',
    look: 'gudrun',
    hatch: onRidge(HATCH - 0.72, 0),
    opens: true,
    reach: 10.5,
    plan: [
      { from: 6.5, at: onRidge(-2.6, 0), pose: 'sweep' },
      { from: 10.5, at: onRidge(1.6, Math.PI), pose: 'sweep' },
      { from: 12, at: onRidgeTop(-0.6, LEFT), pose: 'eat' },
      { from: 13.5, at: onRidge(-2.6, 0), pose: 'sweep' },
      { from: 17, at: onRidgeTop(-0.6, LEFT), pose: 'sit' },
      { from: 19.2, at: null },
    ],
    lines: {
      first: '腳踩木板，不要踩我家的菜園！……底下是菜園。以前。',
      then: [
        '屋頂還在，就要掃。沒有屋頂的房子，那才叫沒有房子。',
        '廚房在你右手邊，下去兩個人深。桌子我沒有搬走，搬走了吃飯要吃在哪裡？',
        '那邊那間大的是跳舞的地方。風標還會轉。晚上轉得特別好。',
        '水慢慢來的，一年一階。我們每年開一次會，每年都說再看看。',
      ],
      evening: ['你看，水平的時候，窗戶全部亮著。……那是天上的光。我知道是天上的光。'],
      rain: ['下雨省事，它自己洗。'],
      after: { tile: '這片是東邊那排的！（她翻過來看，後面有一個小孩的手印。）它跑出去玩了三年。' },
    },
  },
  {
    id: 'otto',
    name: '奧圖',
    look: 'otto',
    opens: true,
    plan: [
      { from: 5.5, at: beside(corral, 5.6, 1.5, 2.6), pose: 'crook' },
      { from: 6.6, at: HERDSMAN, pose: 'crook' },
      { from: 7.9, at: beside(pasture, -15, -8, 0.6), pose: 'crook' },
      { from: 12, at: beside(pasture, -15, -8, 0.6), pose: 'eat', onGround: true },
      { from: 13, at: beside(pasture, -15, -8, 0.6), pose: 'crook' },
      { from: 16.6, at: HERDSMAN, pose: 'crook' },
      { from: 17.9, at: beside(corral, 5.6, 1.5, 2.6), pose: 'tie' },
      { from: 20, at: null },
    ],
    fine: { lines: ['伯爵夫人躺下來了，後面全部跟著躺。今天到不了。沒關係，今天哪裡都可以是到了。'] },
    lines: {
      first: '牛先走。人等一下不會少一塊肉，牛等一下會少一桶奶。',
      rumour: ['伯爵夫人每年這時候，走到同一棵樹下就停下來，趕不動。那棵樹又沒有葉子給她吃。'],
      then: [
        '最前面那隻叫伯爵夫人。不是我帶牠們，是她帶我們。',
        '上個月有人趕路，從中間跑過去。兩天擠不出奶。兩天！',
        '托爾巴納啊，翻過那個口就是。我沒去過，牛不想去。',
        '牠們的鈴聲我分得出來。少一個音，我就回頭找。',
      ],
      after: { 'cows-first': '你剛才等了。伯爵夫人看了你一眼，那是好的意思。' },
    },
  },
  {
    id: 'britta',
    name: '布麗塔',
    look: 'britta',
    plan: [
      { from: 5, at: atDoorOf('dairy', 0.55, 1.5), pose: 'churn' },
      { from: 9.5, at: { x: SPRING.x - 1.2, y: SPRING.y - 1.95, heading: LEFT }, pose: 'tend' },
      { from: 11.5, at: null },
      { from: 13.5, at: atDoorOf('dairy', 0.6, -1.6), pose: 'lay' },
      { from: 17, at: { x: SPRING.x - 1.2, y: SPRING.y - 1.95, heading: LEFT }, pose: 'tend' },
      { from: 19, at: null },
    ],
    lines: {
      first: '手借我一下。（她把手貼上來，冰得嚇人。）好了，謝謝，暖了。',
      then: [
        '奶油怕熱，我不怕冷。所以我們處得很好。',
        '攪到聲音變了就停。不能說是幾下，要聽。',
        '往南走的那罐，貼著一片葉子。聽說城裡有個做麵包的，從來不知道別人拿它來抹什麼。',
        '模子上的花是我外婆刻的。她刻的是牛，刻壞了，就說是花。',
      ],
      after: { butter: '聽到了嗎？剛剛那一下。沉下去的那個聲音。……你會了。' },
    },
  },
  {
    id: 'kurata',
    name: '倉田',
    look: 'kurata',
    plan: [
      { from: 6.5, at: { x: SPRING.x + 1.4, y: SPRING.y + 2.0, heading: -LEFT }, pose: 'tend' },
      { from: 9.5, at: atDoorOf('dairy', 0.55, 1.5), pose: 'churn' },
      { from: 12, at: atDoorOf('inn', 0.78, -1.8), pose: 'eat' },
      { from: 13.5, at: beside(CELLAR, 2.2, 1.6, 2.2), pose: 'lay' },
      { from: 17.5, at: atDoorOf('inn', 0.78, 1.8), pose: 'sit' },
      { from: 22, at: null },
    ],
    lines: {
      first: '啊，你是從沼地那邊過來的？……路上有沒有看到一個瀏海很長的？',
      then: [
        '我們走太快了。回頭的時候，他已經不在後面。',
        '我傳了訊息：「谷口村的牛奶很好喝。」我寫了二十分鐘，最後只寫得出這個。',
        '宮和知世先去托爾巴納了。我說我想學做奶油。……其實是想等。',
        '這個乳酪窖蓋到一半就停了。因為貓搬進來，沒有人敢再敲。',
      ],
      after: {
        told: '他還在那張長椅？……他沒有把我刪掉？（他站起來，又坐下，又站起來。）',
        'sword-back': '劍找到了？你找到的？！……不要跟他說我哭了。',
        cats: '七隻對吧？……你也數過？我每次數都多一隻。',
      },
    },
  },
  {
    id: 'kurt',
    name: '柯特',
    look: 'kurt',
    plan: [
      { from: 6.7, at: atDoorOf('inn', 1.0, -1.8), pose: 'sit' },
      { from: 9.5, at: atDoorOf('inn', 1.0, 1.7), pose: 'sew' },
      { from: 15, at: atDoorOf('inn', 1.4, -1.7), pose: 'sweep' },
      { from: 19, at: atDoorOf('inn', 1.4, -1.7), pose: 'stand' },
      { from: 23, at: atDoorOf('inn', 1.0, -1.8), pose: 'sit' },
    ],
    lines: {
      first: '早。……幾點了？（他想了一下。）湯在鍋裡，碗在架上，你自己來。',
      then: ['叫你起床的是牛。我也是牠叫的。', '姑姑每天四點起來。我試過一個月。有一次成功，因為前一天沒有睡。', '客人把我的那一碗也盛好了。我很不好意思，喝了兩碗。'],
      evening: ['現在我醒了。你要不要聽這間旅店的事？很長。'],
      night: ['睡不著？坐。這個時候我最會聊天。'],
    },
  },
];
