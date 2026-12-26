// 谷口村到托爾巴納，頭目倒下以後。會場沒有人開會了，石階拿來曬麥子。
import { THEATRE, atDoorOf, seatAt } from '../../places/tolbana-plan.js';

// 坐在石階上
const onStep = (tier, share) => {
  const { x, y, heading } = seatAt(tier, share);
  return { x, y, heading };
};
const inside = (right, forward, heading) => ({ x: THEATRE.x + right, y: THEATRE.y + forward, heading });

export const LATER = {
  lines: {
    plaza: '半圓的石階一片金黃，曬滿了麥子。牌子還掛著：「開會中，請小聲。」',
    north: '提燈架掛得滿滿的，只空一個鉤子。',
  },
  people: {
    bettina: {
      lines: {
        first: '從塔上回來的人說，上面的房間大很多。我們三個人，第一次一起生氣。',
        then: ['有一整隊人要住同一間。我說很小。他們說剛好。', '窗戶扣兩道。今天的風是從上面下來的。'],
      },
    },
    anselm: {
      plan: [
        { from: 6, at: inside(0.4, 1.6, Math.PI), pose: 'sweep' },
        { from: 12, at: onStep(0, 0.36), pose: 'eat' },
        { from: 13, at: inside(0.4, -1.6, Math.PI), pose: 'sweep' },
        { from: 19, at: null },
      ],
      lines: {
        first: '大聲一點……不對，小聲一點。牌子上寫的。麥子在開會。',
        then: ['這個地方太陽剛好，風也剛好。以前拿來講話，可惜了。', '麥子不舉手，可是該乾的時候就乾了。', '他們要開會也行，坐旁邊。不要踩到第三階，那是最好的一批。'],
      },
    },
    rosalin: {
      lines: {
        first: '黑麵包，一柯爾。……今天的麥子曬在會場，有一點開會的味道。',
        then: ['第七袋還是照送。紅繩子用完了，換成藍的。收到的人回說，藍的也很好看。', '你從城裡來？那邊現在有麵包了吧。……有就好。我還是多磨一袋。', '話是風吹來的。最近吹來的，比較常是笑的。'],
      },
    },
    hedwig: {
      lines: {
        first: '站那邊，不要擋到風。……上面有兩只，看到了嗎？',
        then: ['低的那一只是米羅的。飛得很差。飛得很差也是在飛。', '兩條線會纏在一起。纏住了，我就叫他站著不要動，我繞過去。', '他問我，風有沒有不來的時候。我說有，那天我們補布。'],
      },
    },
    milo: {
      lines: {
        first: '你看！那個！低的那個是我的！……牠今天也說不要，可是牠在看。',
        then: ['海德薇說不要跟它贏。我沒有要贏，我只是不想輸。', '「不要」昨天自己走到北門那邊去了。站了一下，又走回來。', '樓上的大哥哥晚上有睡覺了。我聽得到他打呼。'],
      },
    },
    ada: {
      lines: {
        first: '要拿一盞嗎？今天掛得很滿，你可以挑。',
        then: ['二十四個鉤子，掛了二十三盞。我第一次數到這麼多。', '第十七個還是空的。那一盞的芯很長，我換的時候就想過了，可以亮很久。', '以前是拿走的人多。現在是來還的人多，還完會站著看一下。'],
        night: ['門柱上那一盞我還是點。滿了也點。'],
      },
    },
    itakura: {
      plan: [
        { from: 10, at: atDoorOf('inn-lark', 0.8, -2.2), pose: 'sit' },
        { from: 15, at: onStep(1, 0.62), pose: 'sit' },
        { from: 19.6, at: atDoorOf('inn-lark', 0.8, -2.2), pose: 'sit' },
        { from: 22, at: null },
      ],
      lines: {
        first: '開會中。議題是晚餐吃什麼。……你有沒有意見？',
        then: ['我問「有沒有問題」，每個人都舉手。每一個。', '四頁都講完了。第四頁寫的是「大家辛苦了」。以前每次都講不到那裡。', '樓頂上有什麼，現在有人看過了。我把「待確認」劃掉，旁邊的字寫得有點歪。'],
      },
    },
    chise: {
      plan: [
        { from: 8, at: atDoorOf('store', 0.95, 0.6), pose: 'stand' },
        { from: 15, at: onStep(1, 0.4), pose: 'sit' },
        { from: 19.6, at: atDoorOf('inn-well', 0.8, 2.0), pose: 'sit' },
        { from: 22.5, at: null },
      ],
      lines: {
        first: '你從南邊上來的？有沒有看到兩個走很慢的？……沒關係，他們昨天才走。',
        then: ['前面那兩個位子坐了人。瀏海還是那麼長。', '他說對不起，我也說對不起，宮把麵包切成四塊。然後就沒有人再說了。', '現在走路，是他走最前面。他決定多快。'],
      },
    },
    miya: {
      plan: [
        { from: 9, at: atDoorOf('smith', 1.6, -1.2), pose: 'lean' },
        { from: 15, at: onStep(1, 0.46), pose: 'sit' },
        { from: 19.6, at: null },
      ],
      lines: { first: '……嗯。（他往旁邊挪了一格。這次是兩格。）', then: ['四個麵包。剛好。', '硬的那兩個，我收著。不是要吃。', '我鞋子脫了。'] },
    },
    kuga: {
      lines: {
        first: '坐啊，還有位子。……換了大一點的桌子。',
        then: ['現在是五個人的桌子。多一個位子，誰來誰坐。', '北門那個喊人的來過，坐了一下午。他說下次換他請。', '第四碗沒有涼。今天的剛好。', '我晚上不練走路了。白天走就好。'],
      },
    },
  },
  hasThings: true, // 見 later-things.js
};
