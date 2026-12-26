// 往美黛路上和對岸的人。跟 floors/floor-001/areas/w02-east-road/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { HOP_SPOT, around, atDoorOf } from '../../places/medai-plan.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { DOCK_BENCH, EAST_DOCK, WEST_DOCK } from './ferry-plan.js';

const beside = (spot, right, forward, facing = 0) => ({
  x: spot.x + right * spot.ty + forward * spot.tx,
  y: spot.y - right * spot.tx + forward * spot.ty,
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const onRoad = (along, right, facing = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + facing };
};
const LEFT = Math.PI / 2;
const { rack, ring, blank } = SPOTS;

export const RESIDENTS = [
  {
    id: 'simon', name: '賽門', look: 'simon', opens: true,
    plan: [
      { from: 5.5, at: beside(rack, 1.35, -2.2, LEFT), pose: 'sniff' },
      { from: 11, at: beside(rack, -2.0, 1.4, -LEFT), pose: 'tie' },
      { from: 15, at: beside(rack, 4.5, 2.4, 2.6), pose: 'tend' },
      { from: 18.5, at: beside(rack, 1.35, -2.2, LEFT), pose: 'sniff' },
      { from: 21.5, at: null },
    ],
    lines: {
      first: '往林子去？提一個煙籠再走。牠們討厭這個味道，大家都這樣說。',
      then: [
        '我聞不到。三年了。所以這一把，你幫我聞聞看。',
        '牠們沒有眼睛，我沒有鼻子。在林子裡碰到，誰也不知道誰在。',
        '開花的那種不會追人。我看過一次。看了一整個下午。',
      ],
      rain: ['下雨天煙走得低。牠們會離遠一點，你不用擔心。'],
      evening: ['天黑以後牠們不走動。根會收起來。'],
      after: { smell: '像剛切開的梨，還有一點鐵。……對，就是這一把。謝謝你。', 'pear-bloom': '你坐在那裡看？……牠有沒有轉過來？' },
    },
  },
  {
    id: 'bertha', name: '蓓莎', look: 'bertha',
    plan: [
      { from: 4.5, at: beside(ring, 1.1, 0.9, 2.5), pose: 'tend' },
      { from: 7, at: beside(ring, -11, 8, 1.2), pose: 'crook' },
      { from: 12, at: beside(ring, -3.42, 1.2, -LEFT), pose: 'eat' },
      { from: 13.5, at: beside(ring, -11, 8, 1.2), pose: 'crook' },
      { from: 18, at: beside(ring, 1.1, 0.9, 2.5), pose: 'tend' },
      { from: 20, at: beside(ring, -3.42, 1.2, -LEFT), pose: 'sit' },
      { from: 23.5, at: beside(ring, -2.2, 0.2, -LEFT), pose: 'sleep' },
    ],
    lines: {
      first: '坐。柴自己加。',
      then: [
        '四十年了。我接手的時候，前一個人說的也是四十年。',
        '羊認得這個火。霧大的日子，看不見我，看得見火。',
        '下面渡口那個火盆空了一陣子。約爾格嘴硬，不肯上來要。',
      ],
      night: ['火小了羊會叫。我就醒了。不用鬧鐘。'],
      rain: ['下雨的時候蓋半邊就好。全蓋上，會悶死。'],
      after: { ember: '下面有光了。我看到了。……他有沒有說謝謝？沒有？那就對了。', wood: '柴放得好。留了縫。' },
    },
  },
  {
    id: 'makabe', name: '真壁', look: 'makabe', opens: true,
    plan: [
      { from: 6.5, at: beside(blank, -1.7, 2.0, 2.4), pose: 'tie' },
      { from: 10, at: onRoad(STOP_AT.blank - 90, 2.6, Math.PI), pose: 'tie' },
      { from: 13, at: beside(blank, -1.5, 1.2, 1.2), pose: 'sit', onGround: true },
      { from: 14.5, at: onRoad(STOP_AT.blank + 60, 2.6, 0), pose: 'tie' },
      { from: 18.5, at: beside(ring, 0.4, -3.52, 0), pose: 'eat' },
      { from: 21, at: null },
    ],
    lines: {
      first: '別踩繩子。……抱歉，數到兩千四百一十八了，不能斷。',
      then: [
        '那塊石頭什麼都沒寫。所以我自己量。',
        '第一次量是三千五百三十，第二次是三千五百四十五。路又沒有長大。',
        '知道這裡有多長，就比較不像在別人的夢裡。',
      ],
      evening: ['蓓莎說不用量，走到火這裡就是一半。她也沒說錯。'],
      after: { 'road-rope': '兩端都有人拉著，差了不到一步。原來之前是繩子在偷懶。' },
    },
  },
  {
    id: 'jorg', name: '約爾格', look: 'jorg', opens: true,
    plan: [
      { from: 6, at: { ...beside(WEST_DOCK, 2.9, -1.4, 0.5) }, pose: 'stand' },
      { from: 12, at: DOCK_BENCH, pose: 'eat' },
      { from: 13, at: { ...beside(WEST_DOCK, 2.9, -1.4, 0.5) }, pose: 'tie' },
      { from: 18, at: beside(EAST_DOCK, 2.6, 2.4, Math.PI), pose: 'stand' },
      { from: 21, at: null },
    ],
    lines: {
      first: '繩子在左邊。慢慢拉，它自己會走。',
      rumour: ['月底有一夜，從水上看得見一棵樹的樹頂。平常那個方向什麼都沒有。'],
      then: [
        '以前這一帶是我游得最好。所以牌子是我寫的。',
        '橋？墩子打了三根。第四根的時候，人不夠了。燈還是要點的，不然船會撞上去。',
        '游過去只要一下子。衣服濕的坐一整天，那才長。',
      ],
      night: ['三盞都亮著，就是大家都過去了。'],
      after: { ember: '哪來的火？……蓓莎的？哼。那個老太婆。（他把手伸過去，烤了很久。）', ferry: '你拉得不錯。第一次都會拉太急。' },
    },
  },
  {
    id: 'lotte', name: '洛特', look: 'lotte',
    plan: [
      { from: 5.5, at: atDoorOf('smokehouse', 0.72, 1.2), pose: 'scale' },
      { from: 12, at: null },
      { from: 13.5, at: atDoorOf('smokehouse', 0.72, 1.2), pose: 'scale' },
      { from: 17.5, at: around(2.72, 11.6), pose: 'stand' },
      { from: 20, at: null },
    ],
    lines: {
      first: '魚還要兩天。……你從霍倫卡來的？',
      then: [
        '手腫了。刀還拿得住，繩子不行。',
        '上個月寄過去的，一個結也沒有打。她一定以為我生氣了。',
        '姊姊她，還是坐在門廊上等人嗎？',
      ],
      after: {
        knot: '打鬆一點。……對，就是那樣。那個結不是平安。',
        cord: '她把每一種都打在上面了。（她一格一格摸過去，摸到最後那個，停住了。）',
      },
    },
  },
  {
    id: 'nora', name: '諾拉', look: 'nora', opens: true,
    plan: [
      { from: 6, at: atDoorOf('nets', 0.78, 0.8), pose: 'mend' },
      { from: 12, at: atDoorOf('inn', 0.78, -1.7), pose: 'eat' },
      { from: 13, at: atDoorOf('nets', 0.78, 0.8), pose: 'mend' },
      { from: 17, at: around(1.30, 11.2), pose: 'tie' },
      { from: 19.5, at: null },
    ],
    lines: {
      first: '你看這個洞。不是魚咬的喔。',
      then: [
        '有人把網扯破，又把亮亮的東西放回來。昨天是一顆扣子，前天是一支湯匙。',
        '像在付錢。你不覺得嗎？',
        '沼地那邊扔的網才會這樣。湖裡的不會。',
      ],
      evening: ['晚上把網收起來。……留一張不收好了。'],
      after: { button: '你看到了？牠長什麼樣子？……你不用說。我想先自己猜。', net: '有人幫忙拉著，一下子就好了！剩下那個小洞我故意不補。給牠留的。' },
    },
  },
  {
    id: 'souma', name: '相馬', look: 'souma',
    plan: [
      { from: 8, at: DOCK_BENCH, pose: 'sit' },
      { from: 12, at: atDoorOf('inn', 0.78, 1.7), pose: 'eat' },
      { from: 13, at: around(3.05, 43.3), pose: 'scrub' },
      { from: 17, at: DOCK_BENCH, pose: 'sit' },
      { from: 22, at: null },
    ],
    lines: {
      first: '……啊，沒事。只是坐一下。',
      then: [
        '劍掉在沼地裡了。我回頭看的時候，水已經平了。',
        '大家都說再買一把。這裡的劍哪有差別。……是我第一天拿到的那一把。',
        '現在幫忙刷船。船不會問我劍呢。',
      ],
      night: ['晚上那邊有時候會亮一下。大概是看錯了。'],
      after: { 'sword-back': '……這是我的。（他把劍推進鞘裡，喀的一聲，剛剛好。）短兩指。我就說，就是這一把。', beside: '謝謝你坐在這裡。什麼都沒問。', tag: '她把長度寫在牌子上了？……那就先掛著。掛著就好。' },
    },
  },
  {
    id: 'henny', name: '海妮', look: 'henny', opens: true,
    plan: [
      { from: 7, at: atDoorOf('shop', 1.0, -0.6), pose: 'sweep' },
      { from: 9, at: atDoorOf('shop', 0.55, 0.9), pose: 'lean' },
      { from: 13, at: null },
      { from: 14.5, at: atDoorOf('shop', 0.55, 0.9), pose: 'lean' },
      { from: 19.5, at: null },
    ],
    lines: {
      first: '買東西在裡面，找東西在外面。牆上那排都沒人領。',
      then: [
        '一只左手的手套，等了兩年。我不丟。丟了，右手那只怎麼辦。',
        '諾拉每天早上拿一樣過來。扣子、湯匙、一截鍊子。',
        '那排掛鉤最右邊是空的。留給還沒找到的。',
      ],
      after: { tag: '長度我記下了。哪天有人撈起來，比一比就知道。' },
    },
  },
  {
    id: 'fritz',
    name: '弗里茨',
    look: 'fritz',
    plan: [
      { from: 8.5, at: beside(HOP_SPOT, 0, -1.5), pose: 'hop' },
      { from: 12, at: null },
      { from: 14, at: beside(HOP_SPOT, 0, -1.5), pose: 'hop' },
      { from: 18.5, at: null },
    ],
    lines: {
      first: '一、三、二、五，再回四！啊，你害我數錯了。',
      then: ['沼地那邊也有一個，好大的。大人說不行去。', '姊姊說順序一樣。我才沒有說。', '四要跳得輕輕的。'],
      after: { stones: '你真的去跳了？！大人也可以跳喔？' },
    },
  },
  {
    id: 'pia',
    name: '琵雅',
    look: 'pia',
    plan: [
      { from: 8.5, at: beside(HOP_SPOT, 1.5, -0.6, LEFT + 0.5), pose: 'stand' },
      { from: 12, at: null },
      { from: 14, at: { ...around(1.05, 15.6), heading: -2.2 }, pose: 'sit', onGround: true },
      { from: 18.5, at: null },
    ],
    lines: {
      first: '換我了換我了。……你也要排隊。',
      then: ['諾拉姊姊以前跳最快。現在她只會補網。', '弗里茨說他看過狗頭人。他看到的是一隻狗。', '那個坐在長椅上的哥哥，我分他半塊餅，他說謝謝說了兩次。'],
    },
  },
  {
    id: 'olga',
    name: '歐嘉',
    look: 'olga',
    plan: [
      { from: 5.5, at: atDoorOf('inn', 1.5, 0.6), pose: 'sweep' },
      { from: 10, at: atDoorOf('inn', 1.0, -1.9), pose: 'sit' },
      { from: 17, at: atDoorOf('inn', 1.7, 0.7), pose: 'lamp' },
      { from: 20, at: atDoorOf('inn', 1.0, -1.9), pose: 'sit' },
    ],
    lines: {
      first: '轉過來說，我看得到。……喔，要住？門沒有閂，進來。',
      then: ['鍋裡多的那一份，是給最後到的人。今天可能是你。', '以前過河要等。現在不用等了，名字沒有改。改了，我會叫不習慣。', '沼那邊夜裡有聲音？那我睡得比你們都好。'],
      evening: ['約爾格的燈晃兩下，就是有人過河了。我先把火撥大。'],
      night: ['還沒到齊。……沒有在等誰。我在等敲門那一下。'],
    },
  },
];
