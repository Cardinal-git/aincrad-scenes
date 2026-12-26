// 谷道和托爾巴納的人。跟 floors/floor-001/areas/w06-tolbana/ 的人物卡同一份作息。
// 欄位的意思見 legs/meadow/residents.js 開頭。
import { offsetFrom } from '../../lib/offset.js';
import { BARE_MILL, GREAT_MILL, LAMP_RACK, THEATRE, atDoorOf, seatAt } from '../../places/tolbana-plan.js';
import { SPOTS } from '../../terrain/land.js';
import { HITCH, SEATS } from './plan.js';

const outside = (mill, out, side = 0, facesIn = false) => {
  const { x, y, facing, base } = mill;
  const away = base + out;
  return {
    x: x + Math.cos(facing) * away + Math.sin(facing) * side,
    y: y + Math.sin(facing) * away - Math.cos(facing) * side,
    heading: facing + (facesIn ? Math.PI : 0),
  };
};
const { pasture } = SPOTS;
const inTheatre = (tier, share) => {
  const { x, y, heading } = seatAt(tier, share);
  return { x, y, heading };
};
const rack = { x: LAMP_RACK.x - 1.25, y: LAMP_RACK.y, heading: 0 };
export const FOURTH_SEAT = SEATS[3];

export const RESIDENTS = [
  {
    id: 'anselm',
    name: '安塞姆',
    look: 'anselm',
    opens: true,
    plan: [
      { from: 5.5, at: outside(GREAT_MILL, 1.4, 1.6), pose: 'lay' },
      { from: 9, at: outside(GREAT_MILL, 1.2, -2.2, true), pose: 'stand' },
      { from: 12, at: outside(GREAT_MILL, 1.1, 0.9), pose: 'eat', brings: 'bench' },
      { from: 13, at: outside(GREAT_MILL, 1.4, 1.6), pose: 'lay' },
      { from: 18.5, at: outside(GREAT_MILL, 1.1, 0.9), pose: 'sit' },
      { from: 21, at: null },
    ],
    lines: {
      first: '大聲一點，我耳朵裡都是麵粉。……幾點？你摸摸牆，它剛剛才說過。',
      rumour: ['月底有一天，花粉會卡住磨盤，要停工。附近沒有人種花。我問過每一家。'],
      then: [
        '鐘是風敲的。風大的時候，一小時只有五十分鐘。沒有人抗議過。',
        '每一座都在磨麥子，只有這一座順便管時間。它比較大，比較會管。',
        '有一年三天沒有風。整個鎮睡過頭，也沒有誰遲到。',
        '那一座沒有葉片的？風太大那年蓋的。海德薇住在裡面。她說它今天也有轉。',
      ],
      night: ['夜裡它也轉。睡不著的人數那個，不數羊。'],
      after: {
        tremble: '摸到了吧？我爺爺說那是磨坊在打呼。我說不是，是它醒著。',
        kite: '你也去放了？……那今天全鎮的風，都有人用到了。',
      },
    },
  },
  {
    id: 'rosalin',
    name: '羅莎琳',
    look: 'rosalin',
    opens: true,
    plan: [
      { from: 5, at: atDoorOf('bakery', 1.15, 0.6), pose: 'carry' },
      { from: 9.5, at: atDoorOf('bakery', 1.35, 3.6, true), pose: 'tie' },
      { from: 11, at: atDoorOf('bakery', 1.0, -0.4), pose: 'stand' },
      { from: 16.5, at: atDoorOf('bakery', 1.35, 3.6, true), pose: 'lay' },
      { from: 18, at: atDoorOf('bakery', 0.8, 0.9), pose: 'eat', brings: 'stool' },
      { from: 20, at: null },
    ],
    lines: {
      first: '黑麵包，一柯爾。硬一點，嚼久一點，可以想比較久的事。',
      then: [
        '你從城裡來？那邊好可憐，聽說沒有麵包了。',
        '往南的麵粉本來是六袋。聽說那件事以後，我多磨一袋。綁紅繩子的那一袋。',
        '付錢？沒有人付。我也沒有跟誰說過。……我現在跟你說了。',
        '話是風吹來的。吹到這裡，有的字會掉。',
      ],
      after: {
        'city-bread': '……有？（她看著第七袋，看了很久，又把紅繩子綁緊一點。）那就當作他們今天比較餓。',
        'seventh-sack': '你綁的結比我的牢。那邊拆的人要罵你了。',
        bread: '沾泉水吃的？你是第二個。第一個那個人，吃著吃著就不說話了。',
        stones: '聽說有個人用跳的，把整片沼地跳平了。你路上有沒有看到？',
        'sword-back': '聽說渡口有個人等一把劍，等到身上長青苔。……沒有？只是坐著？',
        'wolf-walk': '聽說有人牽著一隻狼逛街。真的假的？',
        deer: '聽說林子裡的鹿會排隊舔人。',
        bucket: '西邊的林子裡，聽說樹會吃麵包。',
      },
    },
  },
  {
    id: 'hedwig',
    name: '海德薇',
    look: 'hedwig',
    plan: [
      { from: 7, at: outside(BARE_MILL, 5.2, 1.2), pose: 'ring' },
      { from: 12, at: outside(BARE_MILL, 1.0, 1.5), pose: 'eat', brings: 'bench' },
      { from: 13.5, at: outside(BARE_MILL, 5.2, 1.2), pose: 'ring' },
      { from: 18, at: outside(BARE_MILL, 1.0, 1.5), pose: 'mend' },
      { from: 21, at: null },
    ],
    lines: {
      first: '站那邊，不要擋到風。……好，現在你也有一點了。',
      then: [
        '人家的有葉片，我的沒有。那我就放一片上去。',
        '蓋到一半，風把葉片吹走了。我撿到一塊布，剩下的都在這條線上。',
        '別座在磨麥子，我這座在磨下午。',
        '它要往北，我就讓一點。它要往上，我再讓一點。拉太緊會斷，放太鬆會掉。跟孩子一樣。',
      ],
      evening: ['收下來補一補。明天風從哪邊來，它會告訴我。'],
      after: { kite: '你的手有力氣，但是你一直想贏它。下次讓一點。' },
    },
  },
  {
    id: 'milo',
    name: '米羅',
    look: 'milo',
    opens: true,
    plan: [
      { from: 6.5, at: { x: HITCH.x - 1.6, y: HITCH.y + 0.9, heading: -0.4 }, pose: 'scrub' },
      { from: 9, at: offsetWithHeading(pasture, 3, -2, 2.4), pose: 'stand' },
      { from: 12, at: atDoorOf('farmhouse', 0.9, 1.6), pose: 'eat', brings: 'stool' },
      { from: 13.5, at: { x: HITCH.x - 1.6, y: HITCH.y + 0.9, heading: -0.4 }, pose: 'scrub' },
      { from: 19, at: null },
    ],
    lines: {
      first: '牠叫「不要」。因為你叫牠做什麼，牠都說不要。',
      then: [
        '只有要回谷口村的時候牠會走。那邊的草比較甜。往塔那邊？不要。',
        '不收錢。牠又不是我叫牠去的。',
        '你不要拉繩子。你就坐著，假裝是牠帶你去的。',
        '樓上那個大哥哥晚上都不睡覺。他說是在練習走路。',
      ],
      after: { 'donkey-ride': '牠自己走回來的！鼻子上都是草。牠說玩得很開心。……我看得懂。', fourth: '大哥哥今天下午就把鞋子擦好了。擦了三次。' },
    },
  },
  {
    id: 'ada',
    name: '艾妲',
    look: 'ada',
    opens: true,
    plan: [
      { from: 4.5, at: rack, pose: 'lamp' },
      { from: 9, at: rack, pose: 'polish' },
      { from: 12, at: { x: rack.x - 0.4, y: rack.y - 2.6, heading: 1.4 }, pose: 'eat', brings: 'stump' },
      { from: 13, at: rack, pose: 'stand' },
      { from: 17.5, at: rack, pose: 'lamp' },
      { from: 23.5, at: null },
    ],
    lines: {
      first: '往塔去？拿一盞。不收錢，要還。鉤子空著的，就是還在裡面的人。',
      then: [
        '二十四個鉤子，今天空了七個。早上是九個。',
        '我不問名字。名字我會記住。記燈就好。',
        '有人還燈的時候，順便告訴我裡面在下雨。塔裡面會下雨？……他身上是濕的。',
        '第十七個鉤子，空很久了。那一盞的芯我換過新的，所以會亮比較久。',
      ],
      night: ['晚上我會多點一盞，掛在門柱上。給走回來的人，知道是這一邊。'],
      after: {
        'lamp-returned': '（她把燈掛回去，往左撥了一點，對齊。）好。六個。',
        wedge: '諾瑪還在掃？……那個門擋是我給她的。原本是我店裡的門擋。',
      },
    },
  },
  {
    id: 'itakura',
    name: '板倉',
    look: 'itakura',
    plan: [
      { from: 10, at: atDoorOf('inn-lark', 0.8, -2.2), pose: 'sit' },
      { from: 14, at: { x: THEATRE.x + 1.4, y: THEATRE.y, heading: Math.PI }, pose: 'practice' },
      { from: 17, at: { x: THEATRE.x + 1.4, y: THEATRE.y, heading: Math.PI }, pose: 'greet' },
      { from: 19.6, at: atDoorOf('inn-lark', 0.8, -2.2), pose: 'sit' },
      { from: 22, at: null },
    ],
    lines: {
      first: '今天的會是第十六次。前面十五次，都是決定下一次什麼時候開。',
      then: [
        '最後我都會問：「有沒有問題？」沒有人舉手。我知道每個人都有。我也有。',
        '我準備了四頁。講到第二頁，後面的人就開始看自己的鞋子。',
        '那塊牌子不是我寫的。我來的時候就有了。這裡以前也有人開會。',
        '樓頂上有什麼，沒有人看過。……我在紙上寫「待確認」。寫了十六次。',
      ],
      after: { hand: '你那個問題，後來大家去吃飯了。……是目前為止討論得最完整的一次。' },
    },
  },
  {
    id: 'chise',
    name: '知世',
    look: 'chise',
    plan: [
      { from: 8, at: atDoorOf('store', 0.95, 0.6), pose: 'stand' },
      { from: 12, at: { x: 562.6, y: 3040.2, heading: -0.9 }, pose: 'sit', brings: 'bench' },
      { from: 15, at: atDoorOf('inn-well', 0.8, 2.0), pose: 'sit' },
      { from: 17.2, at: inTheatre(4, 0.42), pose: 'sit' },
      { from: 19.6, at: atDoorOf('inn-well', 0.8, 2.0), pose: 'sit' },
      { from: 22.5, at: null },
    ],
    lines: {
      first: '你從南邊上來的？……有沒有看到一個在學做奶油的？很高，會把圍裙穿反。',
      then: [
        '我們每次都坐最後一排。前面留兩個位子。會來的，只是走比較慢。',
        '在霧裡，倉田說快點，我也說快點。喊最大聲的是我。',
        '宮每天都多買兩個麵包。硬掉了，他就自己吃。他說不可惜。',
      ],
      after: {
        told: '他知道了？相馬還在？……（她把圍巾拉到眼睛下面。）風好大。',
        'sword-back': '劍找到了？那他還有什麼理由不過來。……你幫我跟他說，麵包很硬。',
      },
    },
  },
  {
    id: 'miya',
    name: '宮',
    look: 'miya',
    plan: [
      { from: 9, at: atDoorOf('smith', 1.6, -1.2), pose: 'lean' },
      { from: 12, at: { x: 563.1, y: 3040.6, heading: -0.9 }, pose: 'sit' },
      { from: 15, at: atDoorOf('smith', 1.6, -1.2), pose: 'lean' },
      { from: 17.2, at: inTheatre(4, 0.5), pose: 'sit' },
      { from: 19.6, at: null },
    ],
    lines: {
      first: '……嗯。（他往旁邊挪了一格。）',
      then: ['兩個麵包，本來就是兩個人的。', '我不太會說話。知世會說。她說的我都同意。', '他們會來。我鞋子都沒有脫。'],
    },
  },
  {
    id: 'kuga',
    name: '久我',
    look: 'kuga',
    opens: true,
    plan: [
      { from: 8, at: SEATS[0], pose: 'eat' },
      { from: 9.5, at: atDoorOf('inn-gate', 1.0, 1.8), pose: 'practice' },
      { from: 12, at: SEATS[0], pose: 'eat' },
      { from: 13.5, at: atDoorOf('inn-gate', 1.0, 1.8), pose: 'practice' },
      { from: 17.2, at: inTheatre(1, 0.3), pose: 'sit' },
      { from: 19.6, at: SEATS[0], pose: 'eat' },
      { from: 22, at: null },
    ],
    lines: {
      first: '那個位子有人。……他還沒到而已。',
      then: [
        '我們從北門出來是四個。我們三個跑到一半就坐下來了。他沒有停。',
        '他跑最快。跑最快的人，回頭也要跑最遠。',
        '每次都點四碗。第四碗涼了，我們三個分。今天的比較鹹。',
        '北門那個喊人的說，下次換他。他每一隊都這樣說。我們有幫他留一句。',
      ],
      after: {
        fourth: '在鎮上？一直都在？（三個人同時站起來，又同時坐下。）……那，先幫他把湯熱一下。',
        counted: '你也被他喊過？他數到你的時候，手有沒有抖？',
      },
    },
  },
  {
    id: 'maho',
    name: '真帆',
    look: 'maho',
    plan: [
      { from: 8, at: SEATS[1], pose: 'eat' },
      { from: 9.5, at: atDoorOf('inn-gate', 1.4, 3.0), pose: 'practice' },
      { from: 12, at: SEATS[1], pose: 'eat' },
      { from: 13.5, at: { x: 566.2, y: 3024.6, heading: 2.2 }, pose: 'sew', brings: 'stool' },
      { from: 19.6, at: SEATS[1], pose: 'eat' },
      { from: 22, at: null },
    ],
    lines: {
      first: '先說好，第四碗我有吹涼過，不是放到涼的。',
      then: ['他鞋帶都不綁好就跑。我說過三次。', '我不生氣。我只是每天都把要罵他的話，再練一遍。'],
      after: { fourth: '（她深吸一口氣，張開嘴，又閉上。）……我忘了我要罵什麼。' },
    },
  },
  {
    id: 'odagiri',
    name: '小田切',
    look: 'odagiri',
    plan: [
      { from: 8, at: SEATS[2], pose: 'eat' },
      { from: 9.5, at: atDoorOf('inn-gate', 0.9, -0.6), pose: 'sit', brings: 'bench' },
      { from: 12, at: SEATS[2], pose: 'eat' },
      { from: 13.5, at: atDoorOf('inn-gate', 0.9, -0.6), pose: 'sit' },
      { from: 17.2, at: inTheatre(1, 0.38), pose: 'sit' },
      { from: 19.6, at: SEATS[2], pose: 'eat' },
      { from: 22, at: null },
    ],
    lines: {
      first: '我那天第一個坐下來的。先跟你承認。',
      then: ['我腿比較短。這是事實，不是藉口。', '他要是有回頭，會看到我們三個在揮手。揮了很久。'],
      after: { fourth: '他也看到我們了？看到了，不敢過來？……（他把第四張椅子拉出來一點。）' },
    },
  },
  {
    id: 'nishina',
    name: '仁科',
    look: 'nishina',
    plan: [
      { from: 7.5, at: { x: HITCH.x + 1.4, y: HITCH.y + 2.0, heading: -1.9 }, pose: 'sweep' },
      { from: 11.5, at: null },
      { from: 15, at: offsetWithHeading(pasture, -6, 4, Math.PI), pose: 'crook' },
      { from: 23.5, at: null },
    ],
    lines: {
      first: '我？我是……農家的客人。我在這裡住很久了。沒有，沒有在等誰。',
      then: [
        '那天我一直聽到腳步聲，以為他們在後面。跑到河邊才發現，是我自己的。',
        '回去找過。他們已經不在路上了。……第二天就看到了。在那張桌子。四碗。',
        '每天晚上我走到牧草地的邊邊。再過去就會被看到。',
        '這間房沒有掛招牌。知道的人才找得到。所以我很放心。……也不是放心。',
      ],
      after: { fourth: '四碗……是我的？不是多點的？（他低頭看鞋帶，蹲下來，綁好了。）' },
    },
  },
  {
    id: 'bettina',
    name: '貝蒂娜',
    look: 'bettina',
    plan: [
      { from: 6, at: atDoorOf('inn-well', 1.5, 0.3), pose: 'sweep' },
      { from: 10, at: atDoorOf('inn-well', 3.6, 0.2), pose: 'greet' },
      { from: 14, at: atDoorOf('inn-well', 1.0, 1.7), pose: 'sew' },
      { from: 20, at: atDoorOf('inn-well', 1.0, 1.7), pose: 'sit' },
    ],
    lines: {
      first: '要住？我這間最大。對面會說她那間最大，你笑一笑就好。',
      then: ['一間分成三間，爸爸說一樣大。我們吵了十二年。', '窗戶要扣兩道。這裡的風會自己開門。', '會場那邊的人，開完會一起來住。整棟樓都沒有聲音，我還以為沒有人。'],
      evening: ['姊姊跟妹妹先睡了。三家的鑰匙都在我這裡，住哪一家都找我。'],
      night: ['還有兩把鑰匙沒交出去。門我留著。'],
    },
  },
];

function offsetWithHeading(spot, right, forward, heading) {
  return { ...offsetFrom(spot, right, forward), heading };
}
