// 外城的河這一段的人。跟 floors/floor-001/areas/w11-river-road/ 的人物卡同一份作息。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS } from '../../terrain/land.js';
import { BRIDGE, CATCH_POST, CRANE, DESK, EGG_STALL, PIER, ROPEWALK, atDoorOf, behindStall, besideRoad, from } from './plan.js';

const { board, scribe } = SPOTS;
const facingBoard = (forward, out) => from(board, -out, forward, -Math.PI / 2); // 面對石板站著
const onRope = (along, facing) => {
  const p = besideRoad(ROPEWALK.from + along, ROPEWALK.right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + (facing * Math.PI) / 2 };
};
const VEGETABLES = -9.8; // 椎名的攤子在橋上哪裡，見 plan.js 的 ON_BRIDGE
const BASKETS = -15.5;
const POTTERY = -4.1;

export const RESIDENTS = [
  {
    id: 'dorothea',
    name: '多蘿',
    look: 'dorothea',
    opens: true,
    plan: [
      { from: 6.2, at: facingBoard(0.6, 0.75), pose: 'polish' },
      { from: 8.4, at: from(scribe, -0.02, 0, Math.PI / 2), pose: 'write' },
      { from: 12, at: from(scribe, -0.02, 0, Math.PI / 2), pose: 'eat' },
      { from: 12.9, at: from(scribe, -0.02, 0, Math.PI / 2), pose: 'write' },
      { from: 17.6, at: facingBoard(-0.6, 0.75), pose: 'polish' },
      { from: 20.2, at: null },
    ],
    fine: { lines: ['今天的價錢，我寫到一半就停了。沒有人來問。大家都在外面坐著。'] },
    lines: {
      first: '要問價錢嗎？板子上寫的是今天的。昨天的我擦掉了。',
      rumour: ['這兩天有人來寫字條，找一棵樹。說葉子前端是圓的，不是尖的，月底開一次花。我照寫。'],
      then: [
        '價錢談好了，睡一覺起來又不一樣。不是誰改的。大家都這麼說，所以我就每天寫。',
        '不識字的人來，我唸給他聽。唸完他會說：「那昨天呢？」每個人都問昨天。',
        '舊的紙我壓在橋上那張矮桌。拿去折東西吧，反正也不算數了。',
        '最下面那一行？……那一行不用擦。',
      ],
      evening: ['我擦板子的時候，大家會安靜一下。好像今天真的結束了。'],
      rain: ['下雨粉筆會糊。糊掉的那一行，今天就不賣。'],
      after: {
        'egg-line': '你看到了。半夜它會自己不見，早上我再寫回去。一顆一柯爾。他只記得這個價錢。',
        'egg-coin': '籃子旁邊多了兩枚。……我沒看到是誰放的。我也沒問。',
        'boat-back': '這是哪一天的？……喔。那一天我只來得及寫這一行。',
      },
    },
  },
  {
    id: 'edmund',
    name: '埃德蒙',
    look: 'edmund',
    opens: true,
    plan: [
      { from: 7.6, at: from(EGG_STALL, 1.9, 2.5, Math.PI), pose: 'stand' },
      { from: 8.6, at: from(BRIDGE, -4.55, -1.0, Math.PI / 2), pose: 'brace' },
      { from: 10.4, at: atDoorOf('old-man', 0.95, 0.98), pose: 'eat' },
      { from: 13, at: atDoorOf('old-man', 0.95, 0.98), pose: 'sit' },
      { from: 19.4, at: null },
    ],
    fine: { lines: ['今天蛋沒有煮太老。……你看，連她都沒說話。'] },
    lines: {
      first: '早。蛋還是一柯爾，對吧？我就知道。什麼都在變，就它沒變。',
      then: [
        '一顆就好。兩個人吃，一人一半。',
        '她嫌我煮太老。所以我早一點撈起來。……今天這顆剛好。',
        '板子上的字我看不清楚了。最下面那行我看得到，寫得比較大。',
        '你坐那一把？可以啊。坐一下就好。',
      ],
      rain: ['下雨蛋殼比較滑。要兩隻手拿。'],
      after: {
        'half-egg': '好吃吧？要趁熱。她都說我講話的時候蛋就冷了。',
      },
    },
  },
  {
    id: 'shiina',
    name: '椎名',
    look: 'shiina',
    opens: true,
    plan: [
      { from: 6.8, at: behindStall(VEGETABLES), pose: 'lay' },
      { from: 9, at: behindStall(VEGETABLES), pose: 'stand' },
      { from: 12.4, at: behindStall(VEGETABLES, 2.55), pose: 'eat', brings: 'block' },
      { from: 13.2, at: behindStall(VEGETABLES), pose: 'stand' },
      { from: 17.2, at: behindStall(VEGETABLES), pose: 'sweep' },
      { from: 18.8, at: null },
    ],
    lines: {
      first: '高麗菜，西邊那塊田種的，昨天晚上還在土裡。有一顆被野豬咬過，那顆算你便宜。',
      then: [
        '我以前沒有賣過東西。第一天我把每個客人都道歉了一遍。',
        '隔壁賣籃子的今天沒開張。所以我買了一個。我已經有九個了。',
        '不知道賣多少的時候，我就看客人的鞋子。鞋子破的，就說是最後一顆。',
        '橋上的風會把價錢吹走。真的，紙的那種。',
      ],
      evening: ['剩三顆。一顆給門口的布魯諾，一顆給多蘿。最後一顆我自己吃，不能每天都說不餓。'],
      after: {
        cabbage: '搬過來了？謝謝。你看，它自己滾到那麼遠，表示想走走。',
      },
    },
  },
  {
    id: 'moritz',
    name: '莫里茨',
    look: 'moritz',
    opens: true,
    plan: [
      { from: 7.2, at: behindStall(BASKETS, 2.0), pose: 'mend', brings: 'stool' },
      { from: 12, at: behindStall(BASKETS, 2.0), pose: 'eat', brings: 'stool' },
      { from: 12.8, at: behindStall(BASKETS, 2.0), pose: 'mend', brings: 'stool' },
      { from: 18.2, at: null },
    ],
    lines: {
      first: '看看就好，不用買。……真的要買？那這個不行，這個提把還沒想好。',
      then: [
        '沒有人買的時候，我就把它拆掉，再編一次。同一把草，我編過六個不一樣的籃子。',
        '隔壁那位小姐已經有九個了。她以為我沒數。',
        '最好的那個我每天擺在最旁邊，靠她那一邊。她每次都拿最靠近的。',
        '籃子編好了，要自己先裝一次東西。裝得住，才能給別人。',
      ],
      rain: ['草濕了比較聽話。下雨天編的籃子，脾氣比較好。'],
      after: {
        cabbage: '你撿高麗菜的時候我在數。滾了十一圈。跟上次那顆一樣。',
      },
    },
  },
  {
    id: 'ursa',
    name: '烏爾莎',
    look: 'ursa',
    opens: true,
    plan: [
      { from: 7.6, at: behindStall(POTTERY), pose: 'polish' },
      { from: 12.2, at: behindStall(POTTERY, 2.5), pose: 'eat', brings: 'block' },
      { from: 13, at: behindStall(POTTERY), pose: 'polish' },
      { from: 18.5, at: null },
    ],
    lines: {
      first: '買鍋子不要用看的。敲一下，它會告訴你它好不好。',
      then: [
        '啞的那個不是壞掉，是裡面有一條看不到的縫。煮湯會漏，種花剛好。',
        '啞的不賣。誰家窗臺空著，我就放一個過去，隔天去看有沒有人種東西。',
        '我先生燒的。他耳朵不好，所以每一窯都要我來聽。',
        '最大的那個敲起來像廣場的鐘。早上我敲一下，隔壁就知道要開市了。',
      ],
      after: {
        pots: '你聽到了？第五個。你要不要拿回去種東西？……不拿也可以，它不急。',
      },
    },
  },
  {
    id: 'gustav',
    name: '古斯塔',
    look: 'gustav',
    opens: true,
    plan: [
      { from: 5.6, at: from(PIER, -1.05, PIER.from + 0.9, Math.PI), pose: 'ring' },
      { from: 6.1, at: from(DESK, 0, -0.5, 0), pose: 'write' },
      { from: 11.9, at: from(DESK, 1.9, 0.4, 0), pose: 'eat', brings: 'block' },
      { from: 13, at: from(PIER, -1.05, PIER.from + 0.9, Math.PI), pose: 'ring' },
      { from: 13.4, at: from(DESK, 0, -0.5, 0), pose: 'write' },
      { from: 18, at: from(CATCH_POST, 1.1, -2.2, Math.PI / 2), pose: 'haul' },
      { from: 20, at: null },
    ],
    fine: { lines: ['今天早上的鐘，我晚敲了半刻。沒有人說。我寫進帳本了：半刻。'] },
    lines: {
      first: '你早到了。早到很好。我不問你從哪裡來，我只問你幾點來。',
      then: [
        '船要綁兩條繩子。綁一條的那艘，上個月往南去了。南邊沒有碼頭。',
        '工錢日結。欠到明天的錢，明天會變成別的數字。',
        '我有一本帳，記掉進天空的東西。不是為了要回來。總要有人記得它們本來是誰的。',
        '傍晚我去最後一條繩子那邊，把今天的收回來。收得回來的，不算掉。',
      ],
      rain: ['水漲了。今天船不動，人也不要動。'],
      after: {
        hook: '鉤到了？打轉轉了三天。我每天記一次：「還在。」今天可以劃掉了。',
        ledger: '你看完了。第十七頁那行不是我寫的，我沒有擦。',
        'boat-back': '紙的也算。我寫：紙船，一艘。後面寫：回來了。',
      },
    },
  },
  {
    id: 'akutsu',
    name: '阿久津',
    look: 'akutsu',
    opens: true,
    plan: [
      { from: 6.1, at: from(CRANE, 2.6, -2.4, 0), pose: 'haul' },
      { from: 9.4, at: from(PIER, 0.5, PIER.from + 2.4, 0), pose: 'lay' },
      { from: 11.9, at: from(DESK, -2.6, 0.6, 0), pose: 'eat', brings: 'block' },
      { from: 13.4, at: onRope(20, 1), pose: 'haul' },
      { from: 15, at: onRope(56, 1), pose: 'haul' },
      { from: 16.6, at: onRope(94, 1), pose: 'haul' },
      { from: 18, at: from(PIER, 0.2, PIER.to - 0.35, 0), pose: 'sit', onGround: true },
      { from: 20.4, at: null },
    ],
    fine: {
      plan: [
        { from: 6.1, at: from(CRANE, 2.6, -2.4, 0), pose: 'haul' },
        { from: 9, at: from(PIER, 0.1, PIER.from + 4.6, 0.3), pose: 'sleep' },
        { from: 18, at: from(PIER, 0.2, PIER.to - 0.35, 0), pose: 'sit', onGround: true },
        { from: 20.4, at: null },
      ],
      lines: ['（他躺在碼頭上，手還握著繩子。繩子是鬆的。）'],
    },
    lines: {
      first: '小心頭！……沒事，繩子還在。你有空的話，不要站在箱子下面說話。',
      then: [
        '早上搬貨往前走，下午絞繩子倒著走。一天下來，剛好在原地。',
        '錢我存在一個罐子裡，想買一艘船。大家都笑，說這條河一頭是沼，一頭是天空，要開去哪裡。',
        '我不是要開去哪裡。我是想要一個東西，每天去了，會回來。',
        '倒著走不會跌倒。看著已經走過的地方就好。',
      ],
      evening: ['這時候坐在這裡，腳底下的水全部往天空去。看久了，會想抓著木頭。'],
      after: {
        ropewalk: '你也倒著走了一段？那條繩子裡面有你的一截。以後綁船，會綁到你。',
        hook: '那只箱子裡面是什麼？……空的。空的你也撈起來了。',
      },
    },
  },
];
