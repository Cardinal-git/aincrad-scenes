// 荒野這一段的人。跟 floors/floor-001/areas/w09-barrens/ 的人物卡同一份作息。
import { offsetFrom } from '../../lib/offset.js';
import { ROAD_LENGTH, SPOTS, pointOnRoad } from '../../terrain/land.js';
import { CARRIER, startOf } from '../hill-trail/carrier-plan.js';
import { BOAT, JETTY, JETTY_TOP, onJetty } from './plan.js';

const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
const LEFT = Math.PI / 2;
// 坐在尾端，腳垂在外面
const FISHES_AT = {
  ...onJetty(JETTY.long - 0.35, 0.3),
  height: JETTY_TOP - 0.44,
  sits: { height: JETTY_TOP + 0.01, footing: JETTY_TOP - 1.4 },
};

const setsOut = pointOnRoad(startOf(6.5) * ROAD_LENGTH, -1.15);
const SETS_OUT = { x: setsOut.x, y: setsOut.y, heading: Math.atan2(-setsOut.ty, -setsOut.tx) };

export const RESIDENTS = [
  {
    id: 'nilo',
    name: '尼洛',
    look: 'nilo',
    opens: true,
    reach: 3.4,
    plan: [
      { from: 5.5, at: beside(BOAT, 2.15, 0.6, LEFT), pose: 'scrub' },
      { from: 9, at: beside(BOAT, 2.42, -2.12), pose: 'stir' },
      { from: 11.5, at: { ...onJetty(6.2, -0.2, -LEFT) }, pose: 'eat', brings: 'stool' },
      { from: 13, at: FISHES_AT, pose: 'mend' },
      { from: 18.5, at: { ...onJetty(JETTY.long - 5, 0.35, -LEFT) }, pose: 'tie' },
      { from: 20.5, at: null },
    ],
    lines: {
      first: '踩中間，邊上那幾片我還沒換。……有沒有釣到？今天沒有。',
      then: [
        '水只是出去了。出去的東西會回來。',
        '我爺爺在的時候就出去了。他說三天。他數東西一向不準。',
        '船底每個月上一次焦油。乾的時候才好上。你看，剛剛好。',
        '魚會先回來。牠們比較急。所以我先釣。',
        '不急。急的人都去塔那邊了。',
      ],
      rain: ['下雨不算。下雨是上面來的，我等的是下面來的。'],
      evening: ['晚上我點一盞燈在桅杆上。總要讓它認得路。'],
      after: {
        'under-water': '往南？……對，它往南走。（他站起來，把繩子又放長了一截。）那就是還在。',
        mosaic: '你在上面看過那張圖？藍的那一塊。……有幾塊磚？我爺爺說四十一塊，我一直沒有上去數。',
        push: '你推了牠一把？草就是這樣長的。長到碼頭這裡，就差不多了。',
      },
    },
  },
  {
    id: 'vera',
    name: '薇拉',
    look: 'vera',
    opens: true,
    reach: 3.2,
    plan: [
      { from: 5.4, at: beside(SPOTS.sticks, -0.2, 1.75, Math.PI), pose: 'tie' },
      { from: 6.42, at: SETS_OUT, pose: 'stand' }, // 先走到路上，再出發
      { from: 6.5, at: CARRIER, pose: 'stand' },
      { from: 8.9, at: null },
      { from: 16.6, at: CARRIER, pose: 'stand' },
      { from: 18.6, at: beside(SPOTS.sticks, -0.4, 2.9, Math.PI), pose: 'sit', brings: 'stump' },
      { from: 20, at: null },
    ],
    lines: {
      first: '用完了？插桶裡。桶裡插不下，靠旁邊。',
      then: [
        '走到這邊的人都說，枴杖真好用，然後就不要了。',
        '我數過，一天來二十幾支，我背十二支。所以永遠搬不完。這樣很好，明天也有事做。',
        '那個老的問我水回來沒有。我每天跟他說還沒。他每天說，喔。',
        '白天走，看腳下。晚上走，看那盞燈。他說是點給水看的，都是我在用。',
      ],
      after: {
        'stick-home': '你要帶一支回去？……沒有人這樣。（她替你挑了一支，握的地方磨得最亮。）這支認得路。',
      },
    },
  },
];
