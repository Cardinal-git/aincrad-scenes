// 路邊的小東西（places/roadside.js）可以順手做的小事。不說是誰留下的，做了也沒有東西拿。
// 同一種東西在不同的路段會再遇到，所以每一種有幾句輪著說；下到一半的那盤石子，是同一盤，一站一站接著下。
import { distance } from '../lib/math.js';

const REACH = 2.5;

const LITTLE_THINGS = {
  cairn: {
    text: '放一顆石頭上去',
    pose: 'lay',
    seconds: 2.4,
    says: ['晃了一下，站住了。', '最上面那顆還是溫的。', '你挑了一顆小的。大的留給手比較穩的人。'],
  },
  cart: {
    text: '推一下',
    pose: 'brace',
    seconds: 2,
    says: ['剩一個輪子，只會原地轉。車底下有一窩小鳥，全部轉過來看你。', '車板上刻著一行：「明天修。」刻得很深，看起來刻了很多天。'],
  },
  scarecrow: {
    text: '跟它打招呼',
    pose: 'greet',
    seconds: 2,
    says: ['它的手被風吹起來一下。應該是風。', '外套口袋裡有一張紙，寫著：「借穿，天冷還你。」'],
  },
  hay: {
    text: '靠一下',
    pose: 'sit',
    seconds: 5,
    says: ['有太陽的味道。背後有什麼東西很小聲地打了一個噴嚏。', '再多坐一會兒就會睡著。你站起來。'],
  },
  stile: {
    text: '站上去看一看',
    pose: 'stand',
    seconds: 2.6,
    says: [
      '高了三步，看到的東西多了一倍。',
      '牆的另外一邊，跟這一邊一模一樣。還是跨過來看了，比較放心。',
      '石頭踏腳的地方，凹成一隻腳的形狀。比你的小一點。',
    ],
  },
  doorway: {
    text: '敲門',
    pose: 'knock',
    seconds: 1.8,
    sound: 'knock',
    says: ['沒有人應。當然。你還是繞了一圈才走。', '「請進。」是你自己說的。', '門框上量著一個小孩的身高，一年一條線，到第七條。'],
  },
  camp: {
    text: '摸一下灰',
    pose: 'tend',
    seconds: 2.6,
    says: [
      '涼的。木頭燒得很乾淨，是會生火的人。',
      '底下還有一點點溫。往前走，說不定追得上。',
      '灰裡面有一顆烤過頭的芋頭。有人忘了，或是留給你的。',
    ],
  },
  shrine: {
    text: '把燈芯撥直',
    pose: 'tend',
    seconds: 2.4,
    says: ['火抖了一下，亮了一點。', '燈油是滿的。今天早上有人來過。', '裡面放著一小塊糖，螞蟻排成一排，正在搬。你沒有打擾牠們。'],
  },
  trunk: {
    text: '數年輪',
    pose: 'tend',
    seconds: 4,
    says: [
      '數到一百一十幾，數亂了，重來。又亂了。',
      '有一年的那一圈特別寬。那一年大概下了很多雨。',
      '鋸到一半的地方，流出來的樹脂還是軟的。它還沒有發現自己倒了。',
    ],
  },
  game: {
    text: '下一步',
    pose: 'lay',
    seconds: 2,
    // 同一盤：走過幾個，就說到第幾句
    isOneStory: true,
    says: [
      '黑的多一顆。你把黑的往前推了一格。',
      '這一盤也下到一半。你推過的那一顆還在，白的已經走了。……是同一盤嗎？你又走了一步。',
      '白的這一步走得很妙。盤子旁邊放著一片葉子，底下壓著一顆很圓的石頭，看起來是認輸的意思。',
    ],
  },
  chair: {
    text: '坐一下',
    pose: 'sit',
    seconds: 6,
    says: [
      '椅子背對著路。坐下來才知道，好看的在另外一邊。',
      '椅腳下面墊了一片木頭，不會晃。有人每天坐。',
      '坐著看，什麼事都沒有發生。這樣剛好。',
    ],
  },
  spring: {
    text: '喝一口水',
    pose: 'scrub',
    seconds: 2.6,
    says: ['冰的，有一點石頭的味道。杯子的繩子打了一個很漂亮的結。', '喝完把杯子翻過來放。本來就是翻過來放的。'],
  },
  hives: {
    text: '把耳朵湊近聽',
    pose: 'tend',
    seconds: 3,
    says: ['裡面嗡嗡的，像很多人在同一間屋子裡小聲討論。', '第三箱最吵。第四箱好像在等第三箱講完。'],
  },
  reeds: {
    text: '把倒下的那一束扶起來',
    pose: 'brace',
    seconds: 2.2,
    says: ['站好了，跟其他的靠在一起。', '底下有一隻青蛙，牠覺得那是牠的屋頂。你又把它放回去一點。'],
  },
  boat: {
    text: '敲一敲船底',
    pose: 'tend',
    seconds: 2,
    sound: 'knock',
    says: ['空空的。裡面有東西敲了回來，兩下。', '洞補過三次，三種木頭。'],
  },
  pole: {
    text: '把鬆掉的布條綁緊',
    pose: 'tie',
    seconds: 2.4,
    says: [
      '風把它拉得直直的，指著你來的方向。',
      '最舊的那一條已經沒有顏色了，還是綁得最緊。',
      '其中一條上面有字，被太陽曬得只剩最後一個：「了」。',
    ],
  },
};

export class Wayside {
  // spots：places/roadside.js 放在哪裡、哪一種
  constructor(spots = []) {
    const met = {}; // 同一段路遇到第二個，說另外一句
    this.spots = spots
      .filter(({ kind }) => LITTLE_THINGS[kind])
      .map(spot => ({ ...spot, nth: (met[spot.kind] = (met[spot.kind] ?? spots.length % 3) + 1) }));
    this.seen = new Set(); // 這一趟在這一段做過的
  }

  // deeds：附近有就回傳一件事，沒有是 null
  offer(player, deeds) {
    const spot = this.spots.find(one => !this.seen.has(one) && distance(one, player) < REACH + (one.radius ?? 0));
    if (!spot) return null;
    const { text, pose, seconds, says, sound, isOneStory } = LITTLE_THINGS[spot.kind];
    const told = isOneStory ? says.filter((_, i) => deeds.done.has(`${spot.kind}${i}`)).length : spot.nth;
    if (isOneStory && told >= says.length) return null;
    return {
      text,
      act: () => {
        if (sound) deeds.later(pose === 'knock' ? 0.35 : 0, () => deeds.sound.at(sound, spot)); // 手抬起來才敲得到
        const seat = pose === 'sit' ? { x: spot.x, y: spot.y, heading: spot.faces } : null;
        deeds.doFor(
          pose,
          seconds,
          () => {
            this.seen.add(spot);
            if (isOneStory) deeds.done.add(`${spot.kind}${told}`);
            deeds.say('', says[told % says.length], 5.5);
          },
          seat,
        );
      },
    };
  }
}
export const WAYSIDE_KINDS = Object.keys(LITTLE_THINGS);
