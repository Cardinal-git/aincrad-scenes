// 西林，頭目倒下以後。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS } from '../../terrain/land.js';

const { treehouse } = SPOTS;
const under = (right, forward, facing) => ({ ...offsetFrom(treehouse, right, forward), heading: Math.atan2(treehouse.ty, treehouse.tx) + facing });
const LEFT = Math.PI / 2;

export const LATER = {
  lines: { bucket: '水桶還垂著。樹下站著一個人，手扶著樹。' },
  people: {
    uno: {
      plan: [
        { from: 6.5, at: under(-2.2, 1.5, LEFT), pose: 'stand' },
        { from: 11, at: under(-1.6, 2.0, LEFT + 0.3), pose: 'stand' },
        { from: 14, at: under(-2.2, 1.5, LEFT), pose: 'stand' },
        { from: 21, at: null },
      ],
      lines: {
        first: '別笑。……三步。我離開樹三步了。',
        then: ['下禮拜就是上禮拜。我真的下來了。', '腳底下的感覺很奇怪。地會讓一點點，樹不會。', '水桶現在是我放給別人的。昨天有人在裡面放了一塊麵包，我就知道以前那些是誰放的。', '四步的話，手就碰不到樹了。我在想。'],
        rain: ['下雨的時候樹下也聽得到鼓掌。原來在下面聽，比較大聲。'],
        night: ['牠們今天晚上也回去了。二十三株。從下面數，要數兩次。'],
      },
    },
    tilda: {
      lines: {
        first: '腳抬高。後面還有一株。……對，現在是六株。',
        then: ['多的那一株是路過的。路過三個星期了。', '小五長到我腰這麼高，還是會絆倒。長高和會走路，是兩件事。', '有人從上面帶了一包種子回來給我。我不知道會長出什麼。先種了再說。'],
      },
    },
  },
};
