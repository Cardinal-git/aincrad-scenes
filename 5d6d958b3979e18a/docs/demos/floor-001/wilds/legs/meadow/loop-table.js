// 出門二十分鐘那一圈裡，課程、炭車、羅夫護窗板的數字與句子。句子是層主的 WORDS.md 第 3～5 節，數字她之後會調，改這裡就好。
// 怎麼跑：play/lessons.js、coal-cart.js、hatch.js。
import { STOP_AT, ROAD_LENGTH } from '../../terrain/land.js';

// 三堂課。id 也是記住「學過了」的代號
//   boars     站在哪：沿路第幾公尺、右邊幾公尺（負的是左邊）、turn 身體跟路差幾弧度
//   isMeek    挨打不還手
//             站路的哪一邊照路怎麼彎挑的：手機直拿沿路走，遠遠就在畫面裡。換邊或搬動要用直拿重走一次
//   第三課那兩頭左右並排，從路上看過去才是兩頭，不會前後疊成一頭
//   line、again、done   一句話、沒做到時下一次說的、做到了（doneBare：沒登入的人拿不到皮，不提皮）；keys、touch 放在句尾的括號裡，看用什麼玩
export const LESSONS = [
  { id: 'swing', boars: [{ along: 70, right: 7.5, turn: 0.3 }], isMeek: true, line: '牠在吃草，沒看到你。靠近，揮一劍。', keys: '左鍵', touch: '攻擊', done: '打倒了。皮留著，霍倫卡有人要看。', doneBare: '打倒了。' },
  { id: 'dodge', boars: [{ along: 170, right: -9, turn: 2.6 }], line: '牠在刨地，要衝了。等牠動，再往旁邊閃。', again: '再看一次牠的腳。', keys: '空白鍵', touch: '閃避', done: '牠停不下來。現在打。' },
  { id: 'sweep', boars: [{ along: 320, right: 7.2, turn: 0.5 }, { along: 320.5, right: 9, turn: 2.7 }], line: '兩頭站在一起。用水平斬，一劍掃過去。', keys: '1', touch: '水平斬', done: '一劍兩頭。劍技越用越熟。' },
];
export const LESSON = {
  seen: 30, // 離牠這麼近，那句話就出現。手機直拿的畫面很窄，再走近，路邊的牠就在畫面外了
  leaves: 38, // 走開這麼遠才收，邊打邊退不會一閃一閃
  paws: 20, // 這麼近的刨地才說「要衝了」
  together: 2.8, // 兩頭離這麼近算站在一起
  repeats: 2, // 沒閃到，「再看一次」最多說幾次
  says: 4, // 做到了的那句留幾秒
  clear: 36, // 還沒上完的時候，四處走動的不放在這麼近的地方
};

// 炭車：隨時都在，火堆對面（火堆在路的右邊，terrain/campfires.js）
export const CART = {
  waitsAt: STOP_AT.milestone + 9,
  right: -3,
  reach: 2.9,
  hails: 6, // 走這麼近，他先開口
  gone: 14, // 沒坐就走這麼遠，他說「那你走」
  dark: 4, // 暗著聽輪子和馬蹄幾秒
  arrivesAt: ROAD_LENGTH - 55, // 停在霍倫卡的柵欄外面
  rolls: 7, // 亮起來以後還往前走幾公尺才停
  speed: 1.9, // 公尺／秒
};
export const RUDI = {
  hail: '去霍倫卡？後面空的。會黑，先說好。',
  board: '坐穩。煤球不喜歡人家站起來。',
  atNight: '夜裡也走。走慢一點，煤球在看路。',
  walkedIt: '你走過的吧？那你睡，我不說風景了。', // 走完過整條路的人，第一次坐
  leaves: '那你走。前面風景好，我天天看。',
  arrivals: ['到了。你睡著了。狼在丘上看了我們一路，你一眼都沒看到。', '到了。這次你撐到泥塘。'],
  later: ['到了。今天沒有掉東西，掉了我也不知道。', '到了。煤球認得你了，牠剛剛慢了一點。', '到了。你說夢話，說的是「往旁邊」。'],
};

// 羅夫不在門口的時候（中午、夜裡）窗上了護窗板，敲了開一條縫
export const HATCH = { side: -1.95, reach: 1.9, leaves: 7, says: '……說。' };

// 第一次給羅夫看皮，他做的那一下，從頭算起第幾秒：接過去、開始翻面、翻好了、摸完放下
export const LOOKS_AT_HIDE = { takes: 0.9, turns: 1.9, turned: 2.8, ends: 7 };
