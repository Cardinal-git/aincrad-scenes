// 〈鐘不能敲〉：地底有東西順著水脈出來了，每次整點的鐘一響，牠就離開溪往北找過去。
// 這裡只有資料：五個階段裡，動物在哪、人在做什麼、說什麼、牌子上寫什麼。文字版的事件是同一份內容。
// 平常不會發生。網址加 ?bell=1～5 可以提早看某一個階段。
import { inField } from './field-fence.js';
import { ENTRANCE_ANGLE, FENCE_RADIUS, POND, SHOPS, atDoorOf } from '../../places/horunka-plan.js';
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';

export const STAGES = { signs: 1, trouble: 2, aid: 3, answer: 4, after: 5 };

// 牠走的路：從溪裡出來，貼著路的東側往北，到狼丘的岩石就鑽不過去。沿路第幾公尺、右邊幾公尺
export const RUN = { from: STOP_AT.bridge + 6, to: STOP_AT.wolf - 34, right: 5.4 };
const TOWER_CHIMES = [9, 20]; // 塔鐘幾點到幾點會響

// 一個小時裡牠在哪：鐘響後動身，找一陣子，再退回溪裡。回傳 0（溪）～1（狼丘），和正往哪邊
export function whereIsIt(hour, isSilenced = false) {
  const whole = Math.floor(hour);
  const minutes = hour - whole;
  if (isSilenced || whole < TOWER_CHIMES[0] || whole > TOWER_CHIMES[1]) return { share: 0, going: 0 };
  if (minutes < 0.03) return { share: 0, going: 0 }; // 先聽完
  if (minutes < 0.39) return { share: (minutes - 0.03) / 0.36, going: 1 };
  if (minutes < 0.46) return { share: 1, going: 0 };
  if (minutes < 0.84) return { share: 1 - (minutes - 0.46) / 0.38, going: -1 };
  return { share: 0, going: 0 };
}

// 請援那天以後，有刀痕的樹每一棵掛一盞。九棵樹的位置見 roadside.js 的 createMarkedTrees
export const TREE_LAMPS = Array.from({ length: 9 }, (_, i) => pointOnRoad(STOP_AT.fork - 20 + i * 27, (i % 2 ? 1 : -1) * 2.42));

// 岩石：站在上面，牠聽不到
export const isOnRock = ({ x, y }) => {
  const near = (spot, within) => Math.hypot(spot.x - x, spot.y - y) < within;
  return near(SPOTS.milestone, 3.4) || near(SPOTS['wolf-den'], 15) || near(SPOTS['wolf-crest'], 34);
};

// ---- 動物

const allDay = (at, doing, say) => ({ plan: [{ from: 0, at, doing, say }], rain: [] });
const ANIMALS = {
  [STAGES.signs]: {
    boars: allDay('field-copse', 'sleep', '野豬沒有去喝水。五頭擠在樹叢裡，一整天沒有出來。'),
    sow: allDay('copse', 'sleep', '母豬把三隻小豬擋在身後。'),
    wolves: allDay('wall-foot', 'cower', '四隻狼縮在城牆底下。有人走過，牠們也不抬頭。'),
    worms: allDay('worm', 'under', '蟲丘好幾天沒有新土了。'),
  },
};
for (const stage of [STAGES.trouble, STAGES.aid, STAGES.answer]) ANIMALS[stage] = ANIMALS[STAGES.signs];

// ---- 人

const byRoad = (along, right) => {
  const p = pointOnRoad(along, right);
  const side = Math.sign(right) || 1;
  return { x: p.x, y: p.y, heading: Math.atan2(p.tx * side, -p.ty * side) };
};
const { horunka, kiln } = SPOTS;
const inVillage = (angle, away, facesOut = false) => ({
  x: horunka.x + Math.cos(angle) * away,
  y: horunka.y + Math.sin(angle) * away,
  heading: angle + (facesOut ? 0 : Math.PI),
});
const byKiln = (right, forward) => {
  const at = offsetFrom(kiln, right, forward);
  return { ...at, heading: Math.atan2(kiln.y - at.y, kiln.x - at.x) };
};
const inPlot = (along, across, heading = 0) => ({
  ...inField({ along, across }),
  heading: Math.atan2(SPOTS.field.ty, SPOTS.field.tx) + heading,
});
const ENTRANCE = ENTRANCE_ANGLE + 0.06;
const always = (at, pose, extra = {}) => [{ from: 0, at, pose, ...extra }];
const isHome = [{ from: 0, at: null }];
const pondside = () => {
  const back = Math.atan2(horunka.y - POND.y, horunka.x - POND.x) + 0.5;
  return { x: POND.x + Math.cos(back) * (POND.radius + 0.9), y: POND.y + Math.sin(back) * (POND.radius + 0.9), heading: back + Math.PI };
};

// 沒寫 plan 的，照平常的作息
const PEOPLE = {
  [STAGES.signs]: {
    emil: { lines: ['牌子今天多了一行。寫的人說，他找了一早上。', '出城的話，慢慢走。……沒什麼。就是慢慢走。'] },
    otsuki: { lines: ['昨晚沒來。前天也沒來。', '欄杆三天沒倒了。我、我不知道要做什麼。'] },
    hanno: { lines: ['一條都沒翻。……不對勁。', '你聽。連蟲都不叫，就只有蜂。'] },
    udo: { lines: ['狼沒叫。', '煙是青的。別的都不對。'] },
    gret: { lines: ['我都是聽到塔鐘才去打水。這兩天水剛打滿，桶裡就自己晃起來。……井太舊了吧。', '水又灑了！我又沒動它！'] },
    marthe: { lines: ['湯鍋自己會響。鐘敲完，過一下，鍋蓋就跳兩下。'] },
    finn: { lines: ['冊子上沒寫這個。我、我翻了三遍。'] },
    ilse: { lines: ['水窪一圈一圈的。沒有風啊。'] },
    serizawa: { lines: ['採藥的時候，地在抖。很輕，像有人在樓下走路。'] },
  },
  [STAGES.trouble]: {
    emil: {
      plan: always(byRoad(4.5, 3.6), 'stand'),
      lines: ['門關一半就好。今天出去的，還有三個。', '要出去也行。用走的，不要跑。聽到土裡有聲音，就站上石頭。'],
    },
    otsuki: { plan: always(byRoad(-1, 5.2), 'sit', { onGround: true }), lines: ['我第一個跑的。……背著漢諾跑的，他比看起來輕。', '跑我最會。可是牠好像就是在聽誰在跑。'] },
    hanno: { plan: always(byRoad(-1.6, 6.8), 'sit', { onGround: true }), lines: ['我說我自己會走。', '菜可以再種。車子翻了，人跑回來了。那就好。'] },
    udo: { plan: always(byKiln(4.0, 1.5), 'tend'), lines: ['火沒了，來的就不只牠。', '……我不走。'] },
    gret: { lines: ['每次報時一完，地就動。一次都沒有晚。', '塔鐘是自己響的，又不是我敲的！……真的是它在叫牠？'] },
    marthe: { lines: ['炭車翻在橋頭。人沒事，手擦破一點。', '門廊今天有十一雙靴子。沒有一雙敢出門。'] },
    finn: { plan: isHome },
    ilse: { lines: ['貨車過不來，就吃豆子。以前冬天都這樣。'] },
    serizawa: { plan: always(atDoorOf(SHOPS.inn, 1.0, 1.5), 'sit'), lines: ['擦傷而已。他抖得比較厲害。', '蜂照常飛。只有踩在地上的，才跑光了。'] },
    bern: { plan: always(inVillage(ENTRANCE - 0.05, FENCE_RADIUS - 1.5, true), 'stand'), lines: ['回來一個，我數一個。'] },
  },
  [STAGES.aid]: {
    emil: {
      plan: always(byRoad(4.5, 3.6), 'stand'),
      lines: ['回來一個，對一個名字，移一顆石子。', '還有兩個。……燈我不會熄。'],
    },
    otsuki: { plan: always(byRoad(-1, 5.2), 'sit', { onGround: true }), lines: ['外緣環路繞得過去。窄是窄，牠鑽不到那裡。'] },
    hanno: { plan: always(byRoad(-1.6, 6.8), 'sit', { onGround: true }), lines: ['慢慢走，牠就不理你。跟野豬一樣。'] },
    udo: { plan: always(byKiln(4.0, 1.5), 'tend'), lines: ['林子裡掛了燈。跟著燈走。', '毯子？……鋪在路上。腳步就沒了。'] },
    gret: {
      plan: always(inVillage(ENTRANCE + 0.5, 2.6), 'tie'),
      lines: ['塔鐘包好了。少響幾次不會死人。', '回家鐘我本來不肯停的。天黑還在林子裡的人，靠那三下回家。……現在有燈，好吧。'],
    },
    marthe: { lines: ['每一棵有刀痕的樹都掛了一盞。昨天在林子裡的四個，都是跟著燈回來的。'] },
    finn: { lines: ['冊子最後一頁是空的。我寫上去了：先慢，再聽，再走。'] },
    ilse: { lines: ['沒有鐘，豆子煮太爛了。'] },
    serizawa: { plan: always(atDoorOf(SHOPS.inn, 1.0, 1.5), 'sit'), lines: ['報時的時候，別的村子都有聲音。只有這裡缺一角。'] },
    bern: { plan: always(inVillage(ENTRANCE - 0.05, FENCE_RADIUS - 1.5, true), 'stand'), lines: ['丘上有光。上面來的人到了。'] },
  },
  [STAGES.answer]: {
    emil: { plan: always(byRoad(4.5, 3.6), 'stand'), lines: ['還有一個。', '那三下要是敲得太快，牠就只會跑。要慢。慢到你自己都受不了。'] },
    otsuki: { plan: always(byRoad(-1, 5.2), 'sit', { onGround: true }), lines: ['今天我不跑。'] },
    hanno: { plan: always(byRoad(-1.6, 6.8), 'sit', { onGround: true }), lines: ['噓。'] },
    udo: { plan: always(byKiln(4.0, 1.5), 'tend'), lines: ['……丘上的燈熄了，就是可以了。'] },
    gret: {
      plan: always(inVillage(ENTRANCE + 0.5, 2.6), 'stand'),
      lines: ['不是誰都敢敲得那麼慢。', '丘上的燈一熄，就敲三下。敲完一下，數到你覺得太久了，再敲下一下。'],
    },
    marthe: { lines: ['大家都坐著，沒有人說話。鍋蓋也沒有響。'] },
    finn: { lines: ['（他用嘴型說：慢。）'] },
    ilse: { plan: isHome },
    serizawa: { plan: always(atDoorOf(SHOPS.inn, 1.0, 1.5), 'sit'), lines: ['（她把手指放在嘴唇上。）'] },
    bern: { plan: always(inVillage(ENTRANCE - 0.05, FENCE_RADIUS - 1.5, true), 'stand'), lines: ['都在了。'] },
  },
  [STAGES.after]: {
    emil: { lines: ['那天出去的，都回來了。三個都是。', '門？開著。一直都開著。'] },
    otsuki: { lines: ['第一個回來看菜的是我。一條都沒少。……牠們怎麼還不來。'] },
    hanno: { lines: ['他背著我跑。你別跟他說我講過。', '昨晚翻了兩條。好。'] },
    udo: { lines: ['……多燒了一車。給村裡。'] },
    gret: { lines: ['那三下，不是誰都敢敲得那麼慢。', '塔鐘最近悶悶的。我上過油了啊。'] },
    marthe: { lines: ['靴子都有人穿走了。門廊空空的，看了真好。'] },
    finn: { lines: ['聽說牠沒有眼睛！聽說的！我、我在屋裡掃地。'] },
    ilse: { plan: [{ from: 5, at: pondside(), pose: 'tend' }, { from: 11, at: atDoorOf(5, 1.6, 1.2), pose: 'tie' }, { from: 18, at: null }], lines: ['水窪平平的。多好看。'] },
    serizawa: { lines: ['橋頭多了一排新板子。走過去，聲音不一樣。'] },
    bern: { lines: ['九年裡，第一次數到最後一個。'] },
  },
};

// 上面來的三個人：站在狼丘的岩石上等。不報名字，也不聊天
const crest = SPOTS['wolf-crest'];
const onCrest = (right, forward) => {
  const at = offsetFrom(crest, right, forward);
  const { x, y } = pointOnRoad(RUN.to, RUN.right);
  return { ...at, heading: Math.atan2(y - at.y, x - at.x) };
};
const FROM_ABOVE = [
  { id: 'above-1', name: '提燈的人', look: 'makabe', at: onCrest(9, -3), pose: 'lamp', first: '站上來。這塊是岩石，牠鑽不進來。' },
  { id: 'above-2', name: '拿斧的人', look: 'walle', at: onCrest(6.5, 1.4), pose: 'stand', first: '我們打得動牠。可是牠不出來，就打不到。' },
  { id: 'above-3', name: '蹲著的人', look: 'nora', at: onCrest(10.5, 1.2), pose: 'crouch', first: '（她把手掌貼在石頭上，搖搖頭：還沒來。）' },
].map(({ first, at, pose, ...who }) => ({ ...who, plan: always(at, pose), lines: { first, then: [first] } }));

// 那一天的居民：換掉作息和說的話，其他沿用
export function residentsOn(stage, residents) {
  const changes = PEOPLE[stage];
  if (!changes) return residents;
  const changed = residents.map(info => {
    const change = changes[info.id];
    if (!change) return info;
    const [first, ...then] = change.lines ?? [];
    const lines = change.lines ? { first, then: then.length ? then : [first] } : info.lines;
    return { ...info, plan: change.plan ?? info.plan, lines, fine: undefined, opens: info.opens || stage === STAGES.trouble };
  });
  return stage === STAGES.aid || stage === STAGES.answer ? [...changed, ...FROM_ABOVE] : changed;
}

// 那一天的動物。沒寫的（蜂）照常：牠們腳不踩地
export function animalsOn(stage, table) {
  const changes = ANIMALS[stage];
  if (!changes) return table;
  return { ...table, groups: table.groups.map(group => ({ ...group, ...changes[group.id] })) };
}

// ---- 牌子和旁白

export const SIGN_LINE = {
  [STAGES.signs]: '今天沒有野豬腳印。',
  [STAGES.trouble]: '今天沒有野豬腳印。', // 還是前一天那句：沒有人出來換
  [STAGES.aid]: '慢慢走。聽到土裡有聲音，站上石頭。',
  [STAGES.answer]: '慢慢走。聽到土裡有聲音，站上石頭。',
  [STAGES.after]: '等過去了。',
};
export const PLACE_LINES_ON = {
  [STAGES.signs]: {
    field: '菜田整整齊齊，一條都沒翻。看久了，反而不習慣。',
    herd: '草地上沒有野豬。草長得比平常高。',
    worm: '蟲丘好幾天沒有新土。踩上去是硬的。',
    bridge: '溪水有點濁。過了橋，路邊的土裂了一條細線，往北去。',
    bees: '只有蜂照常來回。',
  },
  [STAGES.trouble]: {
    field: '欄杆旁邊掉了一頂草帽。',
    bridge: '炭車翻在橋頭，炭散了一地。輪子還是溫的。',
    milestone: '石頭站得住。土裡的聲音，從石頭旁邊繞過去。',
    bees: '蜂在頭上飛，沒有一隻慌張。',
    wolf: '拱起來的土到這裡就停了。前面全是岩石。',
  },
  [STAGES.aid]: {
    bridge: '炭車還在。有人用繩子把它綁住，免得滑進溪裡。',
    wolf: '丘頂有一盞燈。',
    fork: '有刀痕的樹，每一棵都掛著燈。',
    horunka: '整點了。遠遠的，城裡和美黛都在響。這裡沒有聲音。',
  },
  [STAGES.answer]: {
    wolf: '丘頂的燈還亮著。三個人都沒有說話。',
    horunka: '村子很安靜。鐘架下站著一個人。',
  },
  [STAGES.after]: {
    bridge: '橋頭多了一排新的板子，顏色比較淺。',
    herd: '野豬回來了，擠在原來的地方，好像沒走開過。',
    horunka: '鐘響了。跟城裡那座比起來，好像悶了一點點。',
  },
};
