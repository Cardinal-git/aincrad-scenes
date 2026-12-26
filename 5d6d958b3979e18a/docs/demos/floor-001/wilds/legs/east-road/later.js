// 霍倫卡到美黛，頭目倒下以後。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { around, atDoorOf } from '../../places/medai-plan.js';

const beside = (spot, right, forward, facing = 0) => ({ ...offsetFrom(spot, right, forward), heading: Math.atan2(spot.ty, spot.tx) + facing });
const { ring } = SPOTS;

export const LATER = {
  lines: { rack: '架子旁邊拉了一條線，掛滿布條。每一條寫著一種味道。' },
  people: {
    olga: {
      lines: {
        first: '你說什麼？轉過來。……喔，恭喜啊。',
        then: ['多煮的那一份，昨天有兩個人搶。我今天多煮兩份。', '有人從上面回來，說那邊也有河。我問要等多久，他說不用等。……那還叫什麼河。'],
      },
    },
    simon: {
      lines: {
        first: '等一下再走。先聞聞這把，告訴我像什麼。我寫下來。',
        then: ['一條布，一個人說的。有人說像下雨前，有人說像他家的樓梯。', '我最喜歡樓梯那條。我不知道他家的樓梯是什麼味道，可是我知道他想回去。', '牠們還是討厭這個味道。這個不用問，看就知道。'],
      },
    },
    bertha: {
      lines: {
        first: '坐。柴自己加。……輕一點，那邊有人在算。',
        then: ['來了一個學看火的。先把石圈量了一遍，說不圓。我說它本來就不圓。', '他加柴會先數。加完再數一次。火倒是沒有熄過。', '四十年了。接手的人，大概也會說四十年。'],
      },
    },
    makabe: {
      plan: [
        { from: 5, at: beside(ring, 0.4, -3.52, 0), pose: 'sit' },
        { from: 9, at: pointWithHeading(STOP_AT.blank - 90, 2.6), pose: 'tie' },
        { from: 13, at: beside(ring, 0.4, -3.52, 0), pose: 'eat' },
        { from: 15, at: beside(ring, 1.9, -1.9, 2.2), pose: 'tend' },
        { from: 23, at: null },
      ],
      lines: {
        first: '柴要放三根。……四根也可以。她說都可以。',
        then: ['路我量完了。三千五百三十七。兩次加起來除以二，最不準，也最像。', '她從來不數。可是每次剛好夠燒到天亮。我在學這個。', '知道自己守著一個東西，就不太會夢到別的。'],
        evening: ['羊認得火。牠們好像也開始認得我了。……大概是我坐在旁邊。'],
      },
    },
    jorg: {
      lines: {
        first: '今天你坐著就好。繩子有人拉了。',
        then: ['牌子還在。拿下來做什麼？字又沒有錯。', '第四根墩子又打了一次。還是沉。下個月再打。', '以前是人不夠。現在人夠了，換河不肯。'],
        night: ['三盞都亮著。現在有時候是四盞。'],
      },
    },
    lotte: {
      lines: {
        first: '魚明天就好。……你從霍倫卡來的？',
        then: ['手消了。第一條自己打的繩子，我只打了一個結。打得很鬆。', '她看得懂。她一定笑了。', '我想等這批魚曬好，自己拿去給她。走路就會到。'],
      },
    },
    souma: {
      plan: [
        { from: 7, at: around(3.05, 43.3), pose: 'scrub' },
        { from: 12, at: atDoorOf('inn', 0.78, 1.7), pose: 'eat' },
        { from: 13, at: around(3.05, 43.3), pose: 'scrub' },
        { from: 20, at: null },
      ],
      lines: {
        first: '啊，小心，剛刷過，很滑。',
        then: ['長凳？我不坐了。坐著的時候，一直在看水。', '還是有人在凳子上放麵包。我分給釣魚的那個小孩。', '有人問我要不要一起上去。我說我這艘還沒刷完。……這次是真的還沒刷完。'],
        night: ['晚上不看那邊了。想睡。'],
      },
    },
  },
  hasThings: true, // 見 later-things.js
};

function pointWithHeading(along, right) {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + Math.PI };
}
