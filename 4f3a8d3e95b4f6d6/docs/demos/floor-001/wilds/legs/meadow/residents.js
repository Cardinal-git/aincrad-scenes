// 誰、幾點、在哪、手上在做什麼、會說什麼。跟 floors/floor-001/ 的人物卡是同一批人、同一份作息。
// plan：from 是幾點開始；at 是地點；pose 見 poses.js；at 為 null 表示人在屋裡，看不到。
// opens：第一次見面會不會自己先開口（說完就轉回去做事）；不會的，要玩家搭話或幫忙才說。hails：隔幾公尺就先喊人
// lines：first 第一次、then 之後照順序、rain／night 那種時候才說、after 某件事做過以後。
import { inField } from './field-fence.js';
import { ENTRANCE_ANGLE, FENCE_RADIUS, POND, SHOPS, atDoorOf } from '../../places/horunka-plan.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { FIRES } from '../../terrain/campfires.js';
import { HINO } from '../../play/rest-words.js';

// 路邊：第幾公尺、右邊幾公尺，臉朝路
function byRoad(along, right) {
  const p = pointOnRoad(along, right);
  const side = Math.sign(right) || 1;
  return { x: p.x, y: p.y, heading: Math.atan2(p.tx * side, -p.ty * side) };
}
// 菜田裡
const inPlot = (along, across, heading = 0) => {
  const { tx, ty } = SPOTS.field;
  return { ...inField({ along, across }), heading: Math.atan2(ty, tx) + heading };
};
// 炭窯旁邊，臉朝火
const byKiln = (right, forward) => {
  const { x, y, tx, ty } = SPOTS.kiln;
  const at = { x: x + right * ty + forward * tx, y: y - right * tx + forward * ty };
  return { ...at, heading: Math.atan2(y - at.y, x - at.x) };
};
// 里程石旁的火堆邊，臉朝火；柴堆就在腳邊
const byFire = (right, forward) => {
  const [{ x, y, tx, ty }] = FIRES;
  const at = { x: x + right * ty + forward * tx, y: y - right * tx + forward * ty };
  return { ...at, heading: Math.atan2(y - at.y, x - at.x) };
};
const { horunka } = SPOTS;
// 從村子中央往某個方向幾公尺，臉朝中央或朝外
const inVillage = (angle, away, facesOut = false) => ({
  x: horunka.x + Math.cos(angle) * away,
  y: horunka.y + Math.sin(angle) * away,
  heading: angle + (facesOut ? 0 : Math.PI),
});
const ENTRANCE = ENTRANCE_ANGLE + 0.06;
const pondside = turn => {
  const back = Math.atan2(horunka.y - POND.y, horunka.x - POND.x) + turn;
  return { x: POND.x + Math.cos(back) * (POND.radius + 0.9), y: POND.y + Math.sin(back) * (POND.radius + 0.9), heading: back + Math.PI };
};

export const RESIDENTS = [
  {
    id: 'emil', name: '埃米爾', look: 'emil', opens: true, hails: 13, // 新人進場第一個招呼他的人
    plan: [
      { from: 5.5, at: byRoad(7.5, 5.4), pose: 'stand' },
      { from: 13, at: byRoad(4.5, 6.4), pose: 'lean' },
      { from: 15, at: byRoad(14, 1.8), pose: 'stand' }, // 參觀的人從下午進來：一抬頭就看到他
      { from: 17, at: byRoad(7.5, 5.4), pose: 'stand' },
      { from: 22, at: byRoad(4.5, 6.4), pose: 'lean' },
    ],
    fine: { lines: ['頭盔？在窗台上，兩個碗的中間。今天沒有人會撞到頭。'] },
    lines: {
      first: '第一次出城？石子放一顆在左邊的碗，回來自己移。沿路走到看見炊煙，就是村子。',
      then: ['路邊的野豬，不惹牠就不會撞人。', '門外那塊牌子？人家不想講。', '早點回來。'],
      night: ['今天出去的，還有三個。'],
      rain: ['下雨天，蟲丘那一段繞遠一點。'],
      after: { horunka: '走到村子了？那顆石子，換你自己移。' },
    },
  },
  {
    // 門外第一個能好好說話的人：也是新手，每天多走一點，把第一次記下來
    id: 'hayakawa', name: '早川', look: 'hayakawa', opens: true, hails: 7,
    plan: [
      { from: 6.5, at: byRoad(17, -3.9), pose: 'eat', brings: 'stump' },
      { from: 9.5, at: byRoad(17, -3.9), pose: 'jot', brings: 'stump' },
      { from: 18.2, at: byRoad(15.4, -3.4), pose: 'stand' },
      { from: 20, at: null },
    ],
    lines: {
      first: '第一次出城？我也才第四天。沿路走，左邊那塊田有人在扶欄杆，很好認。',
      then: ['我在記「第一次」。第一次聞到草，第一次被雞追。你今天有嗎？', '我出門前手都會抖一下。抖完就好了。', '今天的雲跟昨天不一樣。昨天的我也記了。', '明天要走到看得見野豬的地方。隔著欄杆看的不算。'],
      rain: ['第一次在這裡淋雨。……寫下來了，字有點糊。'],
      after: { rail: '那根欄杆立起來了，我從這裡看到的！那是你扶的？這個可以算你的第一次。', horunka: '你走到村子了？等一下，我拿筆。長什麼樣子？' },
    },
  },
  {
    id: 'otsuki', name: '大槻', look: 'otsuki', helpsWith: 'rail', opens: true, hails: 10,
    plan: [
      { from: 6, at: inPlot(5.2, 21.3, -Math.PI / 2), pose: 'brace' },
      { from: 13, at: inPlot(14.4, 21.2, -Math.PI / 2), pose: 'hammer' },
      { from: 18, at: inPlot(-20, 24.2, 0.9), pose: 'sit', brings: 'stump' },
      { from: 20, at: inPlot(-18.6, 24.9, -1.2), pose: 'stand' },
    ],
    lines: {
      first: '……喔。昨晚又來過，從田尾進來的。想看牠們的話，跟著蹄印走。',
      then: [
        '野豬你不惹牠，牠就不理你。我第一天跑了三百步，牠根本沒追。', '跑我最會。', '這一頭扶好，那一頭就倒。',
      ],
      night: ['牠們來了。不用點燈，聽就好。'],
      rain: ['今天全擠在泥塘，我可以睡一下。'],
      after: { rail: '謝了。這頭扶住，那頭就不會倒了，大概。', herd: '原來牠們白天也要上班。' },
    },
  },
  {
    id: 'hanno', name: '漢諾', look: 'hanno',
    plan: [
      { from: 5.5, at: inPlot(-16, -2, 0.4), pose: 'scrape' },
      { from: 12, at: inPlot(-6, 8, 2.1), pose: 'tend' },
      { from: 17, at: inPlot(-21.6, 25.4, -0.4), pose: 'tend' },
      { from: 21, at: inPlot(22, -3, 0), pose: 'sit', brings: 'stump' },
    ],
    lines: {
      first: '踩壟上，別踩溝。',
      then: ['田尾那段？木頭不夠。', '蜂不要趕。前年有人打掉一窩，那季的菜全是洞。', '沒帶行李的客人，沒有一個問種子的。'],
      night: ['吵死了，這些豬。……坐啊。'],
    },
  },
  {
    id: 'udo', name: '烏多', look: 'udo', helpsWith: 'lamp',
    plan: [
      { from: 5, at: byKiln(4.0, 1.5), pose: 'tend' },
      { from: 12, at: byKiln(-4.4, -5.6), pose: 'hammer' },
      { from: 16, at: byKiln(4.0, 1.5), pose: 'tend' },
      { from: 20, at: byKiln(4.9, 0.4), pose: 'sit' },
    ],
    fine: {
      plan: [{ from: 5, at: byKiln(4.9, 0.4), pose: 'sit' }],
      lines: ['……坐。今天坐遠一點。'],
    },
    lines: {
      first: '……煙是青的。剛好。',
      rumour: ['里程石過去那棵歪的，點不著。我試過。月底有一夜，它自己會亮。'],
      then: ['火沒了，林子裡的東西就會過來。', '岔林，有刀痕的那棵。天黑前。', '坐。'],
      night: ['三下。她敲完了。'],
      after: { lamp: '……嗯。' },
    },
  },
  {
    id: 'gret', name: '葛蕾特', look: 'gret', opens: true, helpsWith: 'boots',
    plan: [
      { from: 6, at: inVillage(ENTRANCE, FENCE_RADIUS - 3.5, true), pose: 'scrape' },
      { from: 13, at: inVillage(ENTRANCE + 2.6, 4.2), pose: 'tie' },
      { from: 16, at: inVillage(ENTRANCE, FENCE_RADIUS - 3.5, true), pose: 'scrape' },
      { from: 18.2, at: inVillage(ENTRANCE + 0.5, 2.6), pose: 'ring' },
      { from: 19.4, at: null },
    ],
    fine: {
      plan: [
        { from: 6, at: inVillage(ENTRANCE + 2.6, 4.2), pose: 'sleep' },
        { from: 18.2, at: inVillage(ENTRANCE + 0.5, 2.6), pose: 'ring' },
        { from: 19.4, at: null },
      ],
      lines: ['（她睡著了。塔鐘響了，她也沒醒。）'],
    },
    lines: {
      first: '左腳蟲丘，右腳泥塘。水桶在那邊！',
      then: ['旅店是瑪爾特的，湯好喝。', '有三道刀痕的樹，那一條才對。你走對了嘛。', '塔鐘自己會響，沒我的事。'],
      evening: ['天黑以前，一個都不能少。'],
      after: { boots: '今天鞋是乾的？我不習慣。', lamp: '燈是你掛的？難怪今天只敲了一輪。', 'boot-home': '兩隻我輪流穿。一天是我的，一天是別人的。' },
    },
  },
  {
    // 第一天走到里程石，天黑了，生了一堆火；隔天有人坐下來，就沒有熄掉。白天夜裡、下雨都在
    // 坐下時說的話在 play/rest-words.js，什麼時候說由 play/fireside.js 決定；所以不另外給「跟日野說話」
    id: 'hino', name: '日野', look: 'hino', opens: true, hails: 8, staysOut: true, keepsFire: true,
    plan: [{ from: 0, at: byFire(1.15, 1.2), pose: 'fireside', brings: 'stump' }],
    lines: { first: '坐吧。火是大家的，柴也是。', then: HINO.rounds },
  },
  {
    id: 'marthe', name: '瑪爾特', look: 'marthe',
    plan: [
      { from: 5.5, at: atDoorOf(SHOPS.inn, 1.55, 1.9), pose: 'tie' },
      { from: 11, at: null },
      { from: 14, at: atDoorOf(SHOPS.inn, 1.1, -1.9), pose: 'tie' },
      { from: 18, at: null },
      { from: 20.5, at: atDoorOf(SHOPS.inn, 1.0, 1.9), pose: 'sit' },
    ],
    lines: {
      first: '靴子放門廊就好。湯還熱的。',
      then: ['這個結是平安，兩個是忙。打鬆一點，是想妳。', '上個月的魚乾，繩子上一個結也沒有。大概是換了繩子。', '要不要添湯？'],
      night: ['還有兩雙靴子沒回來。我再坐一下。'],
      after: {
        knot: '（她把那個結翻過來看，又翻回去。）……這不是她打的。可是是她教的。',
        cord: '她收到了？手腫了啊……笨蛋，怎麼不早說。',
      },
    },
  },
  {
    // 送炭的車夫：把烏多的炭送進城，回程空車，夜裡也跑。坐在車上（coal-cart.js），什麼時候開口在 deeds.js
    id: 'rudi', name: '魯迪', look: 'rudi', staysOut: true,
    plan: [{ from: 0, at: { x: 0, y: 0, heading: 0 }, pose: 'drive', isDriven: true }],
    lines: { first: '去霍倫卡？後面空的。會黑，先說好。', then: ['前面風景好，我天天看。'] },
  },
  {
    id: 'rolf', name: '羅夫', look: 'rolf',
    plan: [
      { from: 7, at: atDoorOf(SHOPS.weapons, 1.3, -1.5), pose: 'whet' },
      { from: 12, at: null }, // 在屋裡的時候，敲護窗板他會應（hatch.js）
      { from: 15, at: atDoorOf(SHOPS.weapons, 1.3, -1.5), pose: 'whet' },
      { from: 18.5, at: null },
    ],
    lines: {
      first: '（他抬了一下眉毛，繼續磨手上的劍鞘。）',
      then: ['鏡子在裡面。慢慢看。', '拔劍會響，就是鞘大了。', '旁邊有椅子。'],
    },
  },
  {
    id: 'finn', name: '芬恩', look: 'finn', opens: true,
    plan: [
      { from: 7, at: atDoorOf(SHOPS.goods, 1.2, 1.8), pose: 'sweep' },
      { from: 13.5, at: byRoad(STOP_AT.fork - 60, 5), pose: 'practice' },
      { from: 16, at: atDoorOf(SHOPS.goods, 1.2, 1.8), pose: 'sweep' },
      { from: 20, at: null },
    ],
    lines: {
      first: '冊子不用錢，拿一本！放的人跑很快，沒留名字。',
      then: ['蜂樹要先聽見再看見……冊子上寫的。', '入夜以後狼窩是空的。冊、冊子寫的。', '這個泥？掃地弄的。'],
    },
  },
  {
    id: 'ilse', name: '伊爾莎', look: 'ilse',
    plan: [
      { from: 5, at: pondside(0.5), pose: 'tend' },
      { from: 8.5, at: atDoorOf(5, 1.6, 1.2), pose: 'tie' },
      { from: 15, at: atDoorOf(SHOPS.weapons, 1.1, 1.9), pose: 'tend' },
      { from: 18, at: null },
    ],
    lines: {
      first: '早啊，孩子。',
      then: ['鹿啊？不是天天來嗎。', '泥塘的泥用熱水。蟲丘的，等乾了再拍。', '羅夫的花，我順手澆的。'],
      after: { deer: '你也看到了？我就說，天天來。' },
    },
  },
  {
    id: 'serizawa', name: '芹澤', look: 'serizawa',
    plan: [
      { from: 6.5, at: byRoad(STOP_AT.quiet - 60, 9), pose: 'tend' },
      { from: 12.5, at: atDoorOf(SHOPS.inn, 0.8, -3.9), pose: 'tie' },
      { from: 17.5, at: atDoorOf(SHOPS.inn, 1.0, 1.5), pose: 'sit' },
      { from: 21, at: null },
    ],
    lines: {
      first: '止血草的背面有細毛。沒有毛的不要採。',
      then: ['在那邊我每天數藥片，沒看過藥長在哪裡。', '藥水難喝，是因為沒有去根。', '想回去嗎？想。……明年春天這裡要種薄荷。'],
      after: { vine: '斷口是平的。是牠自己放掉的，那就可以用。……你跟牠說謝謝了嗎？', smell: '你也聞了？他寫下來的那條，我偷看過。寫得比我的本子好。' },
    },
  },
  {
    id: 'bern', name: '伯恩', look: 'bern',
    plan: [
      { from: 6.5, at: null },
      { from: 18.5, at: inVillage(ENTRANCE - 0.05, FENCE_RADIUS - 1.5, true), pose: 'stand' },
      { from: 23, at: inVillage(ENTRANCE + 1.9, 30, true), pose: 'stand' },
      { from: 2, at: inVillage(ENTRANCE - 0.05, FENCE_RADIUS - 1.5, true), pose: 'stand' },
    ],
    lines: {
      first: '進來吧。夜路小心。',
      then: ['鹿？沒有。我守了九年。', '煙還在，就沒事。'],
      after: { deer: '……是什麼顏色？', cord: '往東走的那個，回來了。好。' },
    },
  },
];
