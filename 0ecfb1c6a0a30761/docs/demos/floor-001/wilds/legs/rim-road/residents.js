// 外緣環路這一段的人。跟 floors/floor-001/areas/w10-rim-road/ 的人物卡同一份作息。
import { HAT_FENCE, MASON_WALL, NEST_WALL, TREE, atEdge, beside } from './plan.js';
import { SPOTS } from '../../terrain/land.js';

// 他爬到離邊緣最近的地方：趴著，背後拉著一條繩子
export const REACHES_AT = atEdge(SPOTS.cliff, 2.6, -9);

export const RESIDENTS = [
  {
    id: 'bardo',
    name: '巴多',
    look: 'bardo',
    opens: true,
    plan: [
      { from: 6.5, at: beside(MASON_WALL, 1.4, 1.2, Math.PI), pose: 'lay' },
      { from: 11.8, at: beside(MASON_WALL, 7.4, 4.4, 0), pose: 'eat', brings: 'block' },
      { from: 13, at: beside(MASON_WALL, -2.4, 1.2, Math.PI), pose: 'hammer' },
      { from: 16.6, at: beside(NEST_WALL, 0, 9, Math.PI), pose: 'sit', brings: 'stool' },
      { from: 18.8, at: null },
    ],
    lines: {
      first: '小聲一點，十一號剛搬進來。',
      then: [
        '城裡叫我把洞補起來。我一天補一個，再開一個。帳面上是對的。',
        '門牌是給我自己看的。牠們認得，我不認得。',
        '七號吵了三年。今年換了對象，安靜了，我反而睡不好。',
        '牆本來是擋東西的。擋了一輩子，總要有一面是讓人住的。',
      ],
      rain: ['下雨天全部在家。你聽，整面牆都在講話。'],
      evening: ['我坐一下。數一數回來幾隻。你也可以數，不用告訴我幾隻。'],
      after: {
        nest: '你看了三號？牠有沒有罵你？……沒有？那牠喜歡你。',
        'hat-back': '高梨那邊的帽子又多了？風大的日子，我這裡也會飛過來一兩頂。我都掛在二十號，那間沒人住。',
      },
    },
  },
  {
    id: 'takanashi',
    name: '高梨',
    look: 'takanashi',
    opens: true,
    reach: 3.2,
    plan: [
      { from: 7, at: beside(HAT_FENCE, 2.2, -1.0, 0), pose: 'tie' },
      { from: 9.5, at: { ...beside(TREE, 0.5, 1.3, 0) }, pose: 'tie' },
      { from: 10.4, at: { ...REACHES_AT }, pose: 'tend' },
      { from: 12, at: { ...beside(HAT_FENCE, -2.6, -2.6, Math.PI) }, pose: 'eat', brings: 'stump' },
      { from: 13.4, at: { ...REACHES_AT }, pose: 'tend' },
      { from: 15.6, at: beside(HAT_FENCE, -1.4, -1.0, 0), pose: 'tie' },
      { from: 18.2, at: null },
    ],
    lines: {
      first: '再過去二十步就沒有了。我怕高，所以我量過。二十步，不是十九。',
      then: [
        '帽子掉下去，風會把它吹回來。不是馬上。有時候隔三天。',
        '收帽子的人要怕高。不怕的人會走太近，然後就變成要收他了。',
        '繩子綁在腰上，那一頭綁在樁上。我每次都檢查兩遍。第三遍是檢查我有沒有檢查。',
        '來拿帽子的人，十個有九個拿錯。沒關係，第十個會來拿那九頂。',
        '我沒有看過外面。我都是閉著眼睛去的。……是什麼樣子？',
      ],
      rain: ['下雨不收。濕的帽子會變重，我也是。'],
      after: {
        'held-rope': '你剛剛有拉緊，我感覺得到。我今天多爬了半步。',
        'leaf-back': '你丟下去的？對，它會回來。不過會落在你後面，不會落在你手上。',
        'donkey-hat': '那頂有兩個洞的，掛了兩個月了。我以為是洗壞的。',
        bolt: '你敲了？難怪。剛剛欄杆上的帽子全部抖了一下。',
      },
    },
  },
];
