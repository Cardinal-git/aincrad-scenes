// 路上走過去的人：多半是沒帶行李就來的客人，也有挑東西、趕路的居民。
// 他們有自己要去的方向，不等玩家、不發任務。跟他說話，他會停一下，回一句，再走。
// 位置只在玩家前後幾百公尺算；從看不到的地方走進來，也走到看不到的地方才離開。
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, SPOTS, STOPS, nearestOnRoad, pointOnRoad } from '../terrain/land.js';

const APPEARS = [170, 270]; // 在玩家前後多遠開始走
const LEAVES = 380; // 走到這麼遠就不算了
const RESTS = [6, 48]; // 一個人走掉以後，隔幾秒才有下一個：路上有熱鬧的時候，也有沒有人的時候
const AT_END = 5;
const LOOKS_EVERY = 3; // 事先查路：幾公尺一格
const STEPS_ASIDE = 0.95;
const NODS_WITHIN = 5.5; // 迎面來的人，這麼近就互看一眼
const CHATS = 0.5; // 遇到的時候，有幾成會停下來說兩句
const LOOKS_ROUND = 0.42; // 經過有名字的地方，有幾成會停下來看
const HEARD_WITHIN = 13; // 玩家離多近聽得到別人說話

const GUEST = '擦身而過的人';
// 誰、怎麼走、會說什麼。holds：邊走手上拿著什麼（people/held.js 的姿勢）
export const PASSERS = [
  { id: 'passer-1', look: 'guest-a', name: GUEST, pace: 1.35, lines: ['前面安全嗎？……謝謝。我只是問問。', '我今天只打算走到看得見煙的地方。'] },
  { id: 'passer-2', look: 'carrier', name: '提籃子的人', pace: 1.05, holds: 'basket', lines: ['橡實。磨成粉，摻一半麥子，吃得飽。', '這條路走了三十年，最近才要跟人說借過。'] },
  { id: 'passer-3', look: 'guest-b', name: GUEST, pace: 1.2, lines: ['別跟我說話，我在數步……啊，忘記數到哪了。', '沒關係。從一開始數，也是在走。'] },
  { id: 'passer-4', look: 'goodwife', name: '抱著布的人', pace: 1.1, holds: 'hug', lines: ['看不到路，你站哪邊？……好，那我走這邊。', '賣不掉就抱回來。布又不會壞。'] },
  { id: 'passer-5', look: 'guest-c', name: GUEST, pace: 1.5, lines: ['（他點了一下頭，手一直放在劍柄上。）', '第一天我用跑的。現在知道了，跑也是一樣的路。'] },
  { id: 'passer-6', look: 'guest-d', name: GUEST, pace: 1.25, lines: ['你也覺得這裡的風聞起來是真的嗎？', '我昨天走到有狼的地方就回來了。今天再走一次。'] },
  { id: 'passer-7', look: 'guest-e', name: GUEST, pace: 1.0, lines: ['我慢，你先走。', '以前每天走去車站，十二分鐘。這條路比較長，可是沒有人催。'] },
  { id: 'passer-8', look: 'guest-b', name: GUEST, pace: 1.3, lines: ['我們說好，看得到村子就回頭。她在前面，你有看到嗎？', '她走得快。沒關係，路只有一條。'] },
  { id: 'passer-9', look: 'carrier', name: '扛東西的人', pace: 1.15, lines: ['空著手走回去，才是最累的。', '你們客人的背真直。都沒有扛過東西吧。'] },
  { id: 'passer-10', look: 'guest-c', name: GUEST, pace: 1.4, lines: ['劍很重。我說的不是重量。', '……你先請。'] },
];

// 兩個人遇到時說的兩句。guest 是沒帶行李的客人，local 是住在這裡的人；先說的是前面那一位
const TALKS = [
  { from: 'guest', to: 'guest', lines: ['前面有水嗎？', '有。聽得到的時候，就快到了。'] },
  { from: 'guest', to: 'guest', lines: ['你也是一個人？', '現在是兩個。'] },
  { from: 'guest', to: 'guest', lines: ['今天第幾天了？', '我數到昨天。'] },
  { from: 'guest', to: 'guest', lines: ['這是你掉的嗎？……不是啊。', '我的還在。謝謝你問。'] },
  { from: 'guest', to: 'local', lines: ['請問，這條路走得回城裡嗎？', '每一條都走得回去。看你急不急。'] },
  { from: 'local', to: 'guest', lines: ['吃過了沒？', '……很久沒有人這樣問我了。'] },
  { from: 'local', to: 'guest', lines: ['鞋帶。', '啊，謝謝。'] },
  { from: 'local', to: 'local', lines: ['你家那隻羊，又在我家屋頂。', '牠自己會下來。'] },
  { from: 'local', to: 'local', lines: ['今天的風是乾的。', '那就今天曬。'] },
];
const sortOf = ({ look }) => (look.startsWith('guest') ? 'guest' : 'local');
const pick = ([low, high], share) => low + (high - low) * share;
// 一天裡什麼時候路上人多：清晨、傍晚少，半夜幾乎沒有
export function crowdAt(hour, isRaining = false) {
  const share = hour < 5 || hour >= 22 ? 0 : hour < 6.5 ? 0.6 : hour < 18.5 ? 1 : hour < 20 ? 0.5 : 0.2;
  return share * (isRaining ? 0.35 : 1);
}

export class Passers {
  // most：這一段路同時最多幾個（map.js 的 passers）；room()：這一格畫面還畫得下幾面
  constructor({ townsfolk, quality, most = 0, isFootpath = false, isOpen, room = () => Infinity }) {
    Object.assign(this, { isFootpath, isOpen, room });
    this.cost = quality.people.player === 'high' ? 30000 : 6500; // 一個人幾面，連影子
    this.most = Math.round(most * quality.people.passers);
    this.people = PASSERS.map(({ id }) => townsfolk.people.find(({ info }) => info.id === id)).filter(Boolean);
    this.walks = this.people.map((person, i) => ({ person, who: PASSERS[i], state: null, waits: 0 }));
    this.turn = 0;
    this.promised = 0;
    this.townsfolk = townsfolk;
    this.settling = 0; // 剛換地方，還有幾格可以反悔
    this.said = 0; // 輪到哪一段對話
    this.reply = null; // 等一下才回的那一句
    this.places = STOPS.filter(({ name }) => name).map(({ id, along }) => ({ along, spot: SPOTS[id] }));
    this.stretches = most ? this.#openStretches() : [];
  }

  // 路上連續走得過去的幾段：渡口、水、圍住的地方會斷開
  #openStretches() {
    const found = [];
    let from = null;
    for (let along = 2; along < ROAD_LENGTH - 2; along += LOOKS_EVERY) {
      const isClear = this.isOpen(pointOnRoad(along));
      if (isClear) from ??= along;
      if ((!isClear || along + LOOKS_EVERY >= ROAD_LENGTH - 2) && from !== null) {
        if (along - from > 60) found.push([from, along - LOOKS_EVERY]);
        from = null;
      }
    }
    return found;
  }

  update(dt, player, { hour, isRaining, snap }) {
    if (!this.most) return;
    const here = nearestOnRoad(player.x, player.y).along;
    const wanted = Math.round(this.most * crowdAt(hour, isRaining));
    this.promised = Math.max(0, snap ? 0 : this.promised - dt * this.cost);
    this.#answer(dt, player);
    this.#meet(player);
    if (snap) this.settling = 4;
    else if (this.settling-- > 0 && this.room() < 0) this.#thinOut(here); // 放了人才知道這裡畫不下：趁還沒看清楚，超出多少就請走幾個
    let walking = this.walks.filter(({ state }) => state).length;
    if (snap) {
      // 每次換地方，先出場的不要老是同樣幾個
      const first = Math.floor(hash(this.turn++, 11, 1801) * this.walks.length);
      this.walks = [...this.walks.slice(first), ...this.walks.slice(0, first)];
    }
    for (const walk of this.walks) {
      if (snap) this.#leave(walk, 0);
      if (walk.state) {
        this.#walk(walk, player, here, dt);
        continue;
      }
      walk.waits -= dt;
      if (snap) walking = this.walks.filter(({ state }) => state).length;
      if (snap && walking >= Math.ceil(wanted / 2)) walk.waits = 2 + 6 * hash(this.turn++, 9, 1801); // 剛換地方，還不知道這裡有多重：先放一半，其他的從遠處走來
      if (walk.waits > 0 || walking >= wanted) continue;
      if (!this.#set(walk, here, snap)) continue;
      walking++;
      this.#walk(walk, player, here, 0); // 這一格就要有位置，不然會被當成要從門裡走出來
    }
  }

  #thinOut(here) {
    const farFirst = this.walks.filter(({ state }) => state).sort((a, b) => Math.abs(b.state.along - here) - Math.abs(a.state.along - here));
    for (const walk of farFirst.slice(0, Math.ceil(-this.room() / this.cost))) this.#leave(walk, 8);
  }

  // 換了地方或時刻的那一格，路上本來就該有人：不必等他們從遠處走過來
  #set(walk, here, isInstant) {
    const i = this.turn++;
    const dice = salt => hash(i, salt, 1801);
    const side = dice(1) < 0.76 ? 1 : -1; // 多半在前面
    const along = here + side * (isInstant ? pick([16, 170], dice(2)) : pick(APPEARS, dice(2)));
    const stretch = this.stretches.find(([from, to]) => along > from + AT_END && along < to - AT_END);
    const isTaken = this.walks.some(({ state }) => state && Math.abs(state.along - along) < 5);
    if (!stretch || isTaken || this.room() - this.promised < this.cost) {
      walk.waits = 4 + 8 * dice(3);
      return false;
    }
    // 迎面走來的多；同方向的走得比玩家慢，追得上
    const isToward = dice(4) < 0.66;
    this.promised += this.cost; // 同一格放進來好幾個，面數還沒反映在上一格的數字裡
    walk.state = { along, stretch, way: (isToward ? -1 : 1) * side, lane: null, aside: 0, pace: walk.who.pace * (0.92 + 0.16 * dice(5)), speed: walk.who.pace, heading: null };
    walk.state.seen = new Set(); // 看過的地方、打過招呼的人
    walk.state.rests = 0; // 還要停幾秒
    walk.state.keep = this.isFootpath ? 0.3 : 0.9 + 0.7 * dice(6);
    return true;
  }

  #leave(walk, waits) {
    walk.state = null;
    walk.waits = waits;
    walk.person.errand = { at: null, pose: 'stand' };
    walk.person.looksAt = null;
  }

  // 迎面遇到：互看一眼；有時候停下來說兩句
  #meet(player) {
    const out = this.walks.filter(({ state }) => state);
    for (const [i, a] of out.entries())
      for (const b of out.slice(i + 1)) {
        const [one, two] = [a.state, b.state];
        const gap = Math.abs(one.along - two.along);
        if (one.way === two.way || gap > NODS_WITHIN || one.seen.has(b.who.id)) continue;
        one.seen.add(b.who.id);
        two.seen.add(a.who.id);
        const dice = hash(this.turn, a.who.id.length + 13 * this.said, 1811);
        const isClosing = (two.along - one.along) * one.way > 0;
        Object.assign(one, { greets: 2.2, whom: b.person });
        Object.assign(two, { greets: 2.2, whom: a.person });
        if (!isClosing || dice > CHATS || a.person.attends > 0 || b.person.attends > 0) continue;
        const words = [[a, b], [b, a]].flatMap(([from, to]) => TALKS.filter(talk => talk.from === sortOf(from.who) && talk.to === sortOf(to.who)).map(({ lines }) => ({ from, to, lines })));
        const { from, to, lines } = words[this.said++ % words.length];
        for (const { state } of [a, b]) Object.assign(state, { greets: 8, rests: 7.5, waitsUntilClose: true });
        if (distance(player, a.person) < HEARD_WITHIN && this.townsfolk.silence <= 0) {
          this.townsfolk.overhear(from.person, lines[0]);
          this.reply = { after: 3.4, who: to.person, line: lines[1] };
        }
      }
  }

  #answer(dt, player) {
    if (!this.reply) return;
    this.reply.after -= dt;
    if (this.reply.after > 0) return;
    const { who, line } = this.reply;
    this.reply = null;
    if (this.townsfolk.silence > 0) return; // 剛有別的話要人看完：這一句就算了
    if (!who.isHome && distance(player, who) < HEARD_WITHIN * 1.5) this.townsfolk.overhear(who, line);
  }

  // 旁邊已經有人停著：不擠在同一個地方看
  #isCrowded({ state, who }) {
    return this.walks.some(other => other.state && other.who !== who && Math.abs(other.state.along - state.along) < 3.2);
  }

  // 前面有人走得慢，或停著說話：慢下來，或從旁邊過去
  #inFront({ state, who }) {
    return this.walks.find(other => {
      if (!other.state || other.who === who) return false;
      const gap = (other.state.along - state.along) * state.way;
      return gap > 0 && gap < 2.4 && Math.abs((other.state.lane ?? 0) - (state.lane ?? 0)) < 0.75;
    });
  }

  #walk(walk, player, here, dt) {
    const { state, person, who } = walk;
    const away = Math.abs(state.along - here);
    const isAtEnd = state.way > 0 ? state.along > state.stretch[1] - AT_END : state.along < state.stretch[0] + AT_END;
    const isLegEnd = state.along < 12 || state.along > ROAD_LENGTH - 12;
    if (away > LEAVES || (isAtEnd && (isLegEnd || away > 60))) {
      this.#leave(walk, pick(RESTS, hash(this.turn, 7, 1801)));
      return;
    }
    if (isAtEnd) state.way *= -1; // 前面過不去，看一看，往回走
    const listens = person.attends > 0;
    state.greets = Math.max(0, (state.greets ?? 0) - dt);
    person.looksAt = state.greets > 0 && !state.whom.isHome ? state.whom : null;
    const place = this.places.find(({ along }) => Math.abs(along - state.along) < 0.8 && !state.seen.has(along));
    if (place) {
      state.seen.add(place.along);
      if (hash(this.turn, Math.round(place.along), who.id.length + who.pace) < LOOKS_ROUND && !this.#isCrowded(walk)) Object.assign(state, { rests: 5 + 6 * hash(place.along, this.turn, 1812), sees: place.spot });
    }
    // 說話要走到對方旁邊才停
    if (state.waitsUntilClose && !state.stood && state.greets <= 0) Object.assign(state, { rests: 0, waitsUntilClose: false }); // 錯過了
    const isTalking = state.rests > 0 && state.waitsUntilClose;
    const isStill = state.rests > 0 && (!isTalking || distance(person, state.whom) < 2.3 || state.stood);
    if (isStill) {
      state.stood = true;
      state.rests -= dt;
      if (state.rests <= 0) Object.assign(state, { stood: false, waitsUntilClose: false, sees: null });
    }
    const blocker = isStill ? null : this.#inFront(walk);
    const gap = (player.x - person.x) * Math.cos(state.heading ?? 0) + (player.y - person.y) * Math.sin(state.heading ?? 0); // 玩家在他前面幾公尺
    const isNear = !person.isHome && distance(player, person) < 5 && gap > 0.2;
    const wants = listens || isStill ? 0 : blocker && blocker.state.way === state.way ? Math.min(state.pace, blocker.state.speed < 0.4 ? 0.5 : blocker.state.speed * (Math.abs(blocker.state.along - state.along) < 1.7 ? 0.6 : 1)) : state.pace;
    state.speed += (wants - state.speed) * easeFactor(dt, listens || isStill ? 7 : 2.5);
    state.along += state.way * state.speed * dt;
    // 各走右邊；快碰到就再讓開半步
    const wantsAside = isNear && Math.abs(this.#rightOf(player, state) - state.way * state.keep) < 1.1 ? STEPS_ASIDE : blocker ? 0.85 : 0;
    state.aside += (wantsAside - state.aside) * easeFactor(dt, 3);
    let lane = state.way * ((isTalking ? Math.min(state.keep, 0.6) : state.keep) + state.aside); // 要說話就靠過去
    for (let k = 0; k < 5 && !this.isOpen(pointOnRoad(state.along + state.way * 0.8, lane)); k++) lane -= state.way * 0.45;
    state.lane = state.lane === null ? lane : state.lane + clamp(lane - state.lane, -0.7 * dt, 0.7 * dt);
    const p = pointOnRoad(state.along, state.lane);
    const faces = listens ? player : isStill && isTalking ? state.whom : isStill && state.sees && distance(state.sees, p) > 3 ? state.sees : null;
    const ahead = faces ? Math.atan2(faces.y - p.y, faces.x - p.x) : Math.atan2(p.ty * state.way, p.tx * state.way);
    state.heading = state.heading === null ? ahead : wrapAngle(state.heading + clamp(wrapAngle(ahead - state.heading), -4 * dt, 4 * dt));
    person.errand = { at: { x: p.x, y: p.y, heading: state.heading % TAU }, pose: who.holds ?? 'stand', speed: state.speed };
  }

  #rightOf(player, { along }) {
    const p = pointOnRoad(along);
    return (player.x - p.x) * p.ty - (player.y - p.y) * p.tx;
  }
}

// 交給 Townsfolk 的人：平常不在，位置由上面給
export const passerInfos = () =>
  PASSERS.map(({ id, look, name, lines: [first, ...then] }) => ({
    id,
    name,
    look,
    isPasser: true,
    plan: [{ from: 0, at: null, pose: 'stand' }],
    lines: { first, then: [...then, first] },
  }));
