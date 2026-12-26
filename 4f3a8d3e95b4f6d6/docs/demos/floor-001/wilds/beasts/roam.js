// 四處走動的野獸：整片地照 roam-table.js 的密度各有一群，加上保底，不管玩家怎麼走都遇得到。
// 地面切成格子，每一格一群；放什麼、站哪裡由格子編號決定，沒有存檔（和 strays.js 一樣）。只養玩家附近的幾隻。
// 保底：走了 floor 公尺都沒看到，就在前面 45～65 公尺的地方補一群。
import { TAU, distance, hash, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, WORM_PATCHES, distanceToRoad, groundHeight, nearestOnRoad, pointOnRoad, surfaceAt } from '../terrain/land.js';
import { FIRES } from '../terrain/campfires.js';
import { trunksNear } from '../terrain/planting.js';
import { isBuiltOn } from '../places/floors.js';
import { LEG_ID, MAP } from '../legs/current.js';
import { BoarHerds } from './boars.js';
import { LoneKobolds } from './lone-kobolds.js';
import { LoneWeeds } from './lone-weeds.js';
import { LoneWolves } from './lone-wolves.js';
import { ALONE_BEFORE, ALONE_NEAR, EMPTY_AT_NIGHT, HELPS_WITHIN, OFTEN, PHONE_TROOP, QUIET, ROAM, STAND_INS, TROOPS } from './roam-table.js';

const SEEN = 40; // 這麼近就算看到
const MET = 25; // 這麼近就算遇到
const AHEAD = [46, 66]; // 補在前面多遠
const ASIDE = [3, 15]; // 離他要走的那條線多遠；在路上走的人，從能站的最近的地方往外算
const AGAIN = 3; // 補了還沒看到，隔幾秒再看一次
const FARTHEST = 80; // 補的那一群最遠就這麼遠，再遠等於沒補
const CLOSEST = 45; // 不在人面前冒出來
const PASSED = 60; // 走過頭這麼遠就收回來
const TINY = 175; // 看著牠的時候，遠到這樣才收
const FRAMED = 35; // 走到離牠這麼遠的時候，牠要在畫面裡
const EN_ROUTE = 0.4; // 前面這個角度裡已經有一隻：等著遇到牠，不再補
const RISES = 2.2; // 出現的時候先伏著，這麼多秒才站起來
const WANDERS = 5;
const ROADSIDE = 3.4; // 離路中間這麼近算走在路上：會追人的追到這裡就停
const PEACE = 10; // 打完一隻、倒下之後，這麼多秒別隻不過來
const BACK_IN = 360; // 打倒的那一格，過這麼多秒才再有
const ROOM = { spot: 26, gate: 34, people: 25, tree: 1.4, house: 6, quiet: 70, stop: 60 };
const STEEP = 2.6; // 6 公尺內高低差這麼多就太陡
// most：同時最多幾隻，本來就住在那裡的也算在內；spare：留幾個給保底；bodies：每一種備幾個身體，那一段只有一種就備滿；reach：多遠的格子就先站好
const CROWD = {
  desktop: { most: 9, spare: 3, bodies: 6, reach: 130, troop: 3 },
  laptop: { most: 8, spare: 3, bodies: 5, reach: 120, troop: 3 },
  phone: { most: 6, spare: 2, bodies: 4, reach: 95, troop: PHONE_TROOP },
};
const SPREAD = [2.4, 4.6]; // 同一群的，離第一隻多遠
const RETREATS = 14; // 不加入的退開這麼遠
const FINE = 9; // 補的時候找落腳處的小格
const TURNS = [0, 0.3, -0.3, 0.65, -0.65, 1, -1]; // 正前方沒有地方就往兩邊找；放在背後等於沒放
const AROUND = [...TURNS, 1.6, -1.6, 2.3, -2.3, Math.PI]; // 等太久了（頂在地圖角落）：四面都找
const LATE = 14; // 該補了又過這麼多秒
// 玩家按著前進卻被擋住（地圖邊界、籬笆、河）的時候
const PROGRESS = 1.5; // 每 2 秒走不到這麼遠，就是被擋住了
const STUCK = 2.5; // 被擋住這麼多秒
const STALLED = 4; // 按著前進，這麼多秒沒有更靠近的那一隻，不算在前面等著
const PATIENCE = 65; // 畫面上最多這麼多秒沒有小三角，也補
const SHOWN = 42; // 頭上有小三角的距離，和 fight/foes.js 的 MARK_WITHIN 一樣
const COMES_TO = [30, 24, 36]; // 補在走得到的那一邊，牠再走到離人這麼遠的地方
const SIDES = [0, 0.3, -0.3, 0.6, -0.6, 0.85, -0.85, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.7, -2.7, Math.PI]; // 先找看得到的方向
const STEP = 0.6; // 沿著直線每隔這麼遠看一次走不走得過去；比欄杆的身位窄
const isNight = hour => hour >= 18.7 || hour < 5.5;

// 這一段路第 along 公尺現在照哪一列。夜裡有不一樣的就換上；不放是 null
export function rowAt(rows, along, hour) {
  const row = rows.find(({ from, to }) => along >= from && along <= to);
  if (!row) return null;
  if (!isNight(hour) || row.night === undefined) return row;
  return row.night && { ...row, ...row.night };
}

// 這一列會放哪幾種，替身換好的
const kindsOf = row => [...new Set(Object.keys(row.foes).map(kind => STAND_INS[kind] ?? kind))];
// 這一段路要備哪幾種身體、各幾個
export function bodiesFor(rows, { most, bodies }) {
  const kinds = [...new Set(rows.flatMap(row => [...kindsOf(row), ...(row.night?.foes ? kindsOf(row.night) : [])]))];
  return Object.fromEntries(['boar', 'old', 'wolf', 'kobold', 'weed'].map(kind => [kind, !kinds.includes(kind) ? 0 : kinds.length === 1 ? most : bodies]));
}

// 這一群是什麼、會不會過來。dice、nerve：0～1
export function pickFoe({ foes, bold }, dice, nerve) {
  const all = Object.entries(foes).map(([kind, share]) => [STAND_INS[kind] ?? kind, share]);
  const total = all.reduce((sum, [, share]) => sum + share, 0);
  const others = all.reduce((sum, [kind, share]) => sum + (kind === 'boar' ? 0 : share), 0);
  let left = dice * total;
  const [kind] = all.find(([, share]) => (left -= share) < 0) ?? all.at(-1);
  return { kind, isBold: kind !== 'boar' && nerve * others < bold };
}

export class Roam {
  // pools：{ boar, old, wolf, kobold, weed }，備好的身體；isSafeAt(點)、isNearPeople(點, 公尺)、isSeen(點)：鏡頭正朝著那邊，算寬一點，不在人眼前冒出來用的；isShown(點)：畫面上真的看得到；halfView()：畫面左右各多寬，手機直拿窄很多；appears(野獸)：在人看得到的地方出現
  constructor({ rows, crowd, pools, canStandAt, isSafeAt = () => false, isNearPeople = () => false, isSeen = () => false, isShown = isSeen, halfView = () => 0.67, appears = () => {}, leg = LEG_ID }) {
    Object.assign(this, { rows, crowd, pools, canStandAt, isSafeAt, isNearPeople, isSeen, isShown, halfView, appears });
    for (const [pool, beasts] of Object.entries(pools)) for (const beast of beasts) beast.pool = pool;
    this.beasts = Object.values(pools).flat();
    this.troops = 0;
    this.quiet = (QUIET[leg] ?? []).map(one => (Array.isArray(one) ? one : [STOP_AT[one] - ROOM.stop, STOP_AT[one] + ROOM.stop]));
    this.empty = EMPTY_AT_NIGHT[leg] ?? [];
    this.alone = ALONE_NEAR[leg] ?? null;
    this.aloneBefore = STOP_AT[ALONE_BEFORE[leg]] ?? -Infinity;
    this.beaten = new Map(); // 哪一格的第幾隻打倒過 → { until 幾秒的時候再有, x, y 在哪裡倒的位置 }
    this.isKept = null; // (點) => 這裡有別的用處，四處走動的讓開（上課的野豬）
    this.fallenLocals = () => []; // 本來就住在這裡、倒下還沒回來的
    this.clock = this.peace = this.wait = this.count = 0;
    this.unseen = 0; // 幾公尺沒看到了
    this.unmet = 0; // 幾秒沒遇到了
    this.stuck = 0; // 按著前進卻沒有動，幾秒了
    this.unshown = 0; // 按著前進，畫面上幾秒沒有小三角了
    this.trail = this.way = null;
    this.isFresh = true; // 剛到這裡：近一點的也可以直接站好
    for (const beast of this.beasts) beast.mayCome = player => this.#mayCome(beast, player);
  }

  reset() {
    for (const beast of this.beasts) this.#putAway(beast);
    this.trail = this.way = null;
    this.isFresh = true;
  }

  // 離 at 這麼近、打倒過的：可以再有了（坐在火堆旁）。站好的規矩照舊，不會在人眼前冒出來
  callBack(at, within) {
    for (const [key, spot] of this.beaten) if (distance(spot, at) < within) this.beaten.delete(key);
    for (const foe of this.fallenLocals()) if (distance(foe.home ?? foe, at) < within) foe.backIn = 0;
  }

  get out() {
    return this.beasts.filter(beast => beast.isOut);
  }

  // foes：這一段打得到的全部，本來就在那裡的也算看到
  update(dt, player, { foes, hour }) {
    this.clock += dt;
    this.peace = player.isDown ? PEACE : Math.max(0, this.peace - dt);
    const moved = this.#follow(player);
    this.#spreadWord(foes, player);
    for (const beast of this.out) {
      if (beast.comesTo && beast.awake && !(beast.rises > 0)) Object.assign(beast, { home: { ...beast.home, ...beast.comesTo, turn: undefined }, comesTo: null }); // 站起來了，自己走過來
      if (beast.isGone) this.#fell(beast);
      else if (this.#isOver(beast, player, hour)) this.#putAway(beast);
    }
    const here = rowAt(this.rows, player.along, hour);
    // 本來就住在這裡的也佔名額：畫面上的總數照各檔的上限
    const locals = foes.filter(foe => !foe.roams && !foe.isGone && distance(foe, player) < this.crowd.reach).length;
    this.room = this.crowd.most - locals - this.out.length;
    if (this.isFresh || (this.wait -= dt) <= 0) this.#settle(player, hour, here);
    const nearest = Math.min(Infinity, ...foes.map(foe => (foe.isGone ? Infinity : distance(foe, player))));
    if (nearest < SEEN) this.unseen = 0;
    if (nearest < MET) this.unmet = 0;
    // 被擋住的時候速度會歸零（play/player.js），所以看有沒有按著移動；站著看風景、開選單、說話都不算
    const isPressing = player.wantsToMove ?? player.speed > 1;
    this.#watchProgress(dt, player, isPressing);
    if (!here || player.isSafe || !isPressing) return;
    this.unshown = this.#showsOne(dt, player, foes) ? 0 : this.unshown + dt;
    if (this.stuck > STUCK) return void this.#helpStuck(dt, player, hour, here, foes);
    if (!(player.speed > 1)) return;
    if (nearest >= SEEN) this.unseen += moved;
    if (nearest >= MET && player.offRoad > here.offRoad) this.unmet += dt;
    this.#makeSure(dt, player, hour, here);
  }

  // 有一隻挨打、或先過來了：同一群的加入，不加入的（青野豬、草）抬頭退開。草原本來那一群青野豬也一樣
  #spreadWord(foes, player) {
    for (const foe of [...foes, ...this.out.filter(({ isGone }) => isGone)]) {
      const isHit = foe.isStruck && foe.life !== foe.heardLife;
      foe.heardLife = foe.life;
      const comes = !foe.isStruck && foe.isAngry && foe.roams;
      if ((!isHit && !comes) || foe.home?.stands) continue; // 上課用的那幾頭站定不動，不算一群
      const troop = TROOPS[foe.pool ?? (foe.kind === 'boar' ? 'boar' : '')];
      if (!troop) continue; // 狼群、巡邏隊自己有一套
      for (const mate of foes) {
        if (mate === foe || mate.isGone || mate.isAngry || mate.home?.stands || mate.kind !== foe.kind || distance(mate, foe) > HELPS_WITHIN) continue;
        if (foe.troop !== mate.troop) continue;
        if (troop.joins) {
          mate.isBold = true;
          if (isHit) Object.assign(mate, { anger: mate.angryFor, isStruck: true, heardLife: mate.life });
        } else if (isHit) this.#backOff(mate, player);
      }
    }
  }

  #backOff(mate, player) {
    if (mate.kind !== 'boar' || mate.mood === 'flee') return;
    mate.setMood('flee', 2.6);
    if (!mate.roams) return; // 那一群等一下會照作息走回去
    const way = Math.atan2(mate.y - player.y, mate.x - player.x);
    const to = { x: mate.x + Math.cos(way) * RETREATS, y: mate.y + Math.sin(way) * RETREATS };
    if (this.canStandAt(to.x, to.y)) mate.home = { ...mate.home, ...to, turn: undefined };
  }

  // 有沒有真的在前進，和離每一隻有沒有越來越近
  #watchProgress(dt, player, isPressing) {
    if (!isPressing) {
      Object.assign(this, { stuck: 0, since: 0, mark: null });
      return;
    }
    this.mark ??= { x: player.x, y: player.y };
    this.since = (this.since ?? 0) + dt;
    if (distance(this.mark, player) > PROGRESS) Object.assign(this, { mark: { x: player.x, y: player.y }, since: 0, stuck: 0 });
    else if (this.since > 2) this.stuck += dt;
    for (const beast of this.out) {
      const away = distance(beast, player);
      if (away < (beast.closest ?? Infinity) - 1) Object.assign(beast, { closest: away, stalled: 0 });
      else beast.stalled = (beast.stalled ?? 0) + dt;
    }
  }

  // 畫面上有沒有小三角。被擋住的時候只算走得到的那幾隻，隔著河的不算（每半秒看一次就好）
  #showsOne(dt, player, foes) {
    const shown = foes.filter(foe => !foe.isGone && distance(foe, player) < SHOWN && this.isShown(foe));
    if (this.stuck <= STUCK || !shown.length) return shown.length > 0;
    this.lookIn = (this.lookIn ?? 0) - dt;
    if (this.lookIn <= 0) Object.assign(this, { lookIn: 0.5, hasClear: shown.some(foe => this.#isClear(player, foe)) });
    return this.hasClear;
  }

  // 走過去會不會被擋住：邊界、籬笆、水、房子
  #isClear(from, to) {
    const long = distance(from, to);
    for (let d = STEP; d <= long; d += STEP) if (!this.canStandAt(from.x + ((to.x - from.x) * d) / long, from.y + ((to.y - from.y) * d) / long)) return false;
    return true;
  }

  // 人頂著邊界或籬笆：前面的走不到，等於沒有。在走得到的那一邊、一樣 45 公尺外放一群，牠們自己走近到看得到小三角的地方
  #helpStuck(dt, player, hour, here, foes) {
    this.again = (this.again ?? 0) - dt;
    if (this.unshown < OFTEN[here.often].near / 2 || this.again > 0) return;
    this.again = AGAIN;
    if (foes.some(foe => !foe.isGone && distance(foe, player) < SHOWN && this.#isClear(player, foe))) return; // 附近已經有走得到的，只是在鏡頭外：轉身就看得到
    if (this.room < 1) {
      const [worst] = this.out.filter(one => !one.isAngry && !this.isSeen(one) && distance(one, player) > CLOSEST).sort((a, b) => distance(b, player) - distance(a, player));
      if (!worst) return;
      this.#putAway(worst);
      this.room++;
    }
    const found = this.#findReachable(player, hour);
    if (!found) return;
    const { spot, to } = found;
    const row = this.#rowFor(spot, hour);
    const shift = Math.floor(hour * 2);
    const put = this.#putTroop(spot, row, pickFoe(row, hash(++this.count, shift, 647), hash(this.count, shift, 648)), player, { hour, room: this.room, to });
    if (put) this.again = 12; // 走過來要幾秒
  }

  #findReachable(player, hour) {
    const facing = player.heading ?? this.way ?? 0;
    const at = (from, way, far) => ({ x: from.x + Math.cos(way) * far, y: from.y + Math.sin(way) * far });
    const fits = spot => this.#rowFor(spot, hour) && this.isOpen(spot, hour);
    for (const side of SIDES)
      for (const near of COMES_TO) {
        const to = at(player, facing + side, near);
        if (!fits(to) || !this.#isClear(player, to)) continue;
        for (const turn of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8])
          for (let far = AHEAD[0]; far <= AHEAD[1]; far += FINE) {
            const spot = { ...at(player, facing + side + turn, far), seed: ((++this.count * 131) & 0xffff) + 1 };
            if (fits(spot) && this.#isClear(to, spot)) return { spot, to };
          }
      }
    return null;
  }

  // 這幾公尺實際往哪邊走，不是臉朝哪邊。回傳這一格走了幾公尺
  #follow(player) {
    const moved = this.before ? distance(this.before, player) : 0;
    this.before = { x: player.x, y: player.y };
    this.trail ??= this.before;
    if (moved > 15) {
      this.reset(); // 瞬間換了地方
      return 0;
    }
    if (distance(this.trail, player) > 6) {
      this.way = Math.atan2(player.y - this.trail.y, player.x - this.trail.x);
      this.trail = this.before;
    }
    return moved;
  }

  // 離正要去的方向偏多少
  #offCourse(beast, player) {
    return this.way === null ? 0 : Math.abs(wrapAngle(Math.atan2(beast.y - player.y, beast.x - player.x) - this.way));
  }

  // 時段過了的（西林入夜的草）：離開視線再收
  #isStale(beast, hour) {
    const row = rowAt(this.rows, nearestOnRoad(beast.home.x, beast.home.y).along, hour);
    return !row || !kindsOf(row).includes(beast.pool);
  }

  #isOver(beast, player, hour) {
    const away = distance(beast, player);
    if (away > TINY) return true;
    if (this.isSeen(beast)) return false; // 不在人眼前憑空消失
    if (!beast.isAngry && away > ROOM.people && this.#isStale(beast, hour)) return true;
    return away > this.crowd.reach + 20 || (away > PASSED && !beast.isAngry && !beast.comes && this.#offCourse(beast, player) > 2);
  }

  #fell(beast) {
    if (beast.key) this.beaten.set(beast.key, { until: this.clock + BACK_IN, x: beast.home.x, y: beast.home.y });
    this.peace = PEACE;
    this.#putAway(beast);
  }

  #putAway(beast) {
    beast.calmDown(); // 出招到一半的，不能一直佔著位子
    Object.assign(beast, { isOut: false, awake: false, anger: 0, isStruck: false, home: null });
    beast.body.mesh.visible = false;
  }

  // 這裡一隻就好
  #isAloneAt(spot) {
    return (this.alone && distance(SPOTS[this.alone[0]], spot) < this.alone[1]) || nearestOnRoad(spot.x, spot.y).along < this.aloneBefore;
  }

  // 放一群。回傳放了幾隻。to：站好以後一起走到那附近
  #putTroop(spot, row, { kind, isBold }, player, { hour, cell = null, room, to = null }) {
    const [least, most] = row.size ?? TROOPS[kind].size;
    const wanted = this.#isAloneAt(spot) ? 1 : least + Math.floor(hash(spot.seed, 6, 651) * (most - least + 1));
    const count = Math.min(wanted, this.crowd.troop, room);
    const troop = ++this.troops;
    let put = 0;
    let first = null;
    for (let k = 0, tries = 0; put < count && tries < 9; k++, tries++) {
      const angle = hash(spot.seed, k, 652) * TAU;
      const off = SPREAD[0] + hash(spot.seed, k, 653) * (SPREAD[1] - SPREAD[0]);
      const at = k ? { x: spot.x + Math.cos(angle) * off, y: spot.y + Math.sin(angle) * off, seed: spot.seed + k * 131 } : spot;
      const key = cell && `${cell}#${put}`;
      if (key && this.beaten.get(key)?.until > this.clock) {
        put++; // 這一隻倒了還沒回來：位子空著
        continue;
      }
      const under = k ? this.#rowFor(at, hour) : row;
      if (k && (!under || this.#isAloneAt(at) || !kindsOf(under).includes(kind) || !this.isOpen(at, hour) || (!this.isFresh && distance(at, player) < CLOSEST))) continue;
      const beast = this.#putOut(at, row, { kind, isBold }, player, { key, cell, troop, isMate: Boolean(first) });
      if (!beast) break;
      first ??= beast;
      kind = first.pool;
      put++;
      if (!to) continue;
      const beside = { x: to.x + at.x - spot.x, y: to.y + at.y - spot.y };
      Object.assign(beast, { comesTo: this.canStandAt(beside.x, beside.y) ? beside : to, comes: true }); // comes：正走過來，不當成走過頭的收掉
    }
    this.room -= put;
    return put;
  }

  #putOut(spot, row, { kind, isBold }, player, { key, cell, troop, isMate }) {
    // 那一種的身體用完了，第一隻就換這一列有的另一種；同伴不換，寧可少一隻：混在一起的不會輪流出招
    const bodies = (isMate ? [kind] : [kind, ...kindsOf(row)]).flatMap(one => this.pools[one] ?? []);
    let beast = bodies.find(one => !one.isOut);
    if (!beast && !cell) {
      // 保底的時候身體都站在遠處：把看不到的、最遠的那一隻調過來，不然會以為補了，其實沒有
      [beast] = bodies.filter(one => one.troop !== troop && !one.isAngry && !one.comes && !this.isSeen(one) && distance(one, player) > CLOSEST).sort((a, b) => distance(b, player) - distance(a, player));
      if (beast) this.#putAway(beast);
    }
    if (!beast) return null;
    beast.calmDown();
    Object.assign(beast, {
      isOut: true, isGone: false, awake: false, life: beast.fullLife, heardLife: beast.fullLife, anger: 0, isStruck: false, isResting: false, sinceHit: Infinity, hasJustFallen: false, closest: Infinity, stalled: 0, comesTo: null, comes: false,
      isBold: isBold && beast.kind !== 'boar', rises: this.isFresh ? 0 : RISES, cell, key, troop,
      home: { x: spot.x, y: spot.y, within: WANDERS, seed: spot.seed, does: row.does }, x: spot.x, y: spot.y, heading: hash(spot.seed, 5, 644) * TAU,
    });
    if (!this.isFresh && this.isSeen(spot) && distance(spot, player) < 90) this.appears(beast);
    return beast;
  }

  // 照密度，每一格一群：近的先站好
  #settle(player, hour, here) {
    this.wait = 0.5;
    const { reach, spare } = this.crowd;
    if (here && this.room > spare) {
      const { gap } = OFTEN[here.often];
      const span = Math.ceil(reach / gap);
      const [ci, cj] = [Math.floor(player.x / gap), Math.floor(player.y / gap)];
      const found = [];
      for (let i = ci - span; i <= ci + span; i++)
        for (let j = cj - span; j <= cj + span; j++) {
          const cell = `${gap}:${i}:${j}`;
          if (this.out.some(beast => beast.cell === cell)) continue;
          const seed = (Math.imul(i, 7919) ^ j) & 0xffffff;
          const spot = { x: (i + 0.12 + 0.76 * hash(seed, 1, 645)) * gap, y: (j + 0.12 + 0.76 * hash(seed, 2, 645)) * gap, seed: seed & 0xffff };
          const away = distance(spot, player);
          const isTooClose = this.isFresh ? away < MET + SPREAD[1] : away < CLOSEST || (away < reach - 35 && this.isSeen(spot));
          const isBehind = away > PASSED - 8 && this.#offCourse(spot, player) > 1.9; // 走過頭的，剛收回來的那些
          if (away < reach && !isTooClose && !isBehind) found.push({ spot, away, cell, seed });
        }
      found.sort((a, b) => a.away - b.away);
      for (const { spot, cell, seed } of found) {
        if (this.room <= spare) break;
        const row = this.#rowFor(spot, hour);
        if (row && this.isOpen(spot, hour)) this.#putTroop(spot, row, pickFoe(row, hash(seed, 3, 646), hash(seed, 4, 646)), player, { hour, cell, room: this.room - spare });
      }
    }
    this.isFresh = false;
  }

  #makeSure(dt, player, hour, here) {
    this.again = (this.again ?? 0) - dt;
    const { floor, near } = OFTEN[here.often];
    const isUnmet = this.unmet > near;
    const isUnshown = this.unshown > Math.min(near + 15, PATIENCE);
    const isDue = this.unseen > floor - 40 || isUnmet || isUnshown; // 林子裡一直被樹絆住的人，公尺數累積得慢
    this.late = isDue ? (this.late ?? 0) + dt : 0;
    if (!isDue || this.again > 0 || this.way === null) return;
    // 前面已經有一隻：讓他遇到。會從旁邊太遠的地方、從畫面外擦過去的不算；走在路上的人，牠們本來就站得離路遠一點
    const framed = Math.max(FRAMED * Math.sin(this.halfView()), player.offRoad < 5 ? here.offRoad + 4 : 0);
    const widest = Math.min(isUnmet ? MET - 4 : Infinity, isUnshown ? framed : Infinity);
    const isComingUp = one => !(one.stalled > STALLED) && distance(one, player) < AHEAD[1] + 15 && this.#offCourse(one, player) < EN_ROUTE && distance(one, player) * Math.sin(this.#offCourse(one, player)) <= widest;
    if (this.out.some(isComingUp)) return;
    if (this.room < 1) {
      const [worst] = this.out.filter(one => !one.isAngry && !this.isSeen(one) && distance(one, player) > CLOSEST).sort((a, b) => this.#offCourse(b, player) - this.#offCourse(a, player));
      if (!worst) return;
      this.#putAway(worst);
      this.room++;
    }
    const spot = this.#findSpot(player, hour, here, Math.min(ASIDE[1], framed));
    this.again = spot ? AGAIN : 0.5;
    if (!spot) return;
    const row = this.#rowFor(spot, hour);
    const shift = Math.floor(hour * 2);
    this.#putTroop(spot, row, pickFoe(row, hash(++this.count, shift, 647), hash(this.count, shift, 648)), player, { hour, room: this.room });
  }

  // 往前 far 公尺會走到哪：沿著路走的人照著路彎，其他的人直直走
  #where(player, far, turn) {
    if (player.offRoad < 5 && !turn) {
      const here = pointOnRoad(player.along);
      const facing = Math.cos(this.way) * here.tx + Math.sin(this.way) * here.ty;
      const along = player.along + far * Math.sign(facing);
      if (Math.abs(facing) > 0.8 && along > 0 && along < ROAD_LENGTH) return { ...pointOnRoad(along), isRoad: true };
    }
    const way = this.way + turn;
    return { x: player.x + Math.cos(way) * far, y: player.y + Math.sin(way) * far, tx: Math.cos(way), ty: Math.sin(way) };
  }

  // widest：離他要走的那條線最多幾公尺
  #findSpot(player, hour, here, widest) {
    for (const turn of this.late > LATE ? AROUND : TURNS)
      for (let far = AHEAD[0]; far <= AHEAD[1]; far += FINE) {
        const line = this.#where(player, far, turn);
        const least = line.isRoad ? here.offRoad : ASIDE[0];
        const most = line.isRoad ? here.offRoad + ASIDE[1] - 3 : widest;
        const reach = Math.ceil((most + FINE) / FINE);
        const [ci, cj] = [Math.floor(line.x / FINE), Math.floor(line.y / FINE)];
        const wide = 2 * reach + 1;
        const first = Math.floor(hash(this.count, 7, 649) * wide * wide); // 不要每次都在同一邊
        for (let n = 0; n < wide * wide; n++) {
          const k = (first + n) % (wide * wide);
          const spot = spotIn(ci - reach + (k % wide), cj - reach + Math.floor(k / wide), hour);
          if (!spot) continue;
          const off = Math.abs((spot.x - line.x) * line.ty - (spot.y - line.y) * line.tx);
          const ahead = (spot.x - player.x) * Math.cos(this.way + turn) + (spot.y - player.y) * Math.sin(this.way + turn);
          const away = distance(spot, player);
          if (off < least || off > most || away < CLOSEST || away > FARTHEST || ahead < CLOSEST / 2) continue;
          if (this.#rowFor(spot, hour) && this.isOpen(spot, hour)) return spot;
        }
      }
    return null;
  }

  // 這個地方現在照表上哪一列；離路太近、安靜的地方都不放
  #rowFor(spot, hour) {
    const { along, distance: off } = nearestOnRoad(spot.x, spot.y);
    const row = rowAt(this.rows, along, hour);
    if (!row || off < row.offRoad) return null;
    if (off < ROOM.quiet && this.quiet.some(([from, to]) => along >= from && along <= to)) return null;
    return row;
  }

  // 牠可不可以站在這裡
  isOpen(at, hour = 12) {
    const { x, y } = at;
    if (this.isSafeAt(at) || !this.canStandAt(x, y) || this.isKept?.(at)) return false;
    if (isNight(hour) && this.empty.some(([id, radius]) => distance(SPOTS[id], at) < radius)) return false;
    if (isBuiltOn(x, y, ROOM.house) || surfaceAt(x, y, 'field') > 0.05) return false;
    for (const [id, spot] of Object.entries(SPOTS)) if (distance(spot, at) < (id === 'gate' ? ROOM.gate : ROOM.spot)) return false;
    if (FIRES.some(fire => distance(fire, at) < ROOM.spot)) return false;
    if (WORM_PATCHES.some(patch => distance(patch, at) < patch.radius + 6)) return false;
    if (MAP.safeAreas.some(([id, radius]) => radius < 1000 && distance(SPOTS[id], at) < radius + 12)) return false;
    if (trunksNear(x, y).some(trunk => distance(trunk, at) < trunk.radius + ROOM.tree)) return false;
    const heights = [groundHeight(x + 3, y), groundHeight(x - 3, y), groundHeight(x, y + 3), groundHeight(x, y - 3)];
    if (Math.max(...heights) - Math.min(...heights) > STEEP) return false;
    return !this.isNearPeople(at, ROOM.people);
  }

  // 現在可不可以過來撞人：走在路上的、坐著的、在安全的地方的都不行；一次只來一群
  #mayCome(beast, player) {
    if (player.isSafe || player.isDown || player.seat || this.peace > 0) return false;
    if (player.offRoad < ROADSIDE && !rowAt(this.rows, player.along, this.hour ?? 12)?.onRoad) return false;
    return !this.beasts.some(other => other !== beast && other.isOut && !other.isGone && other.isAngry && other.troop !== beast.troop);
  }
}

// 找落腳處用的小格：六成的格子有，每半個遊戲小時換一批
export function spotIn(i, j, hour) {
  const seed = (Math.imul(i, 7919) ^ j) & 0xffffff;
  const shift = Math.floor(hour * 2);
  if (hash(seed, shift, 631) > 0.6) return null;
  return { x: (i + hash(seed, shift, 632)) * FINE, y: (j + hash(seed, shift, 633)) * FINE, seed: (seed & 0xffff) + shift };
}

// 畫面上最多畫幾隻由這裡一起挑：豬群、狼群、巡邏隊、四處走動的，只留最近的那幾隻（view/quality.js 的 beasts.visible）
export function showNearest(beasts, player, limit) {
  const shown = beasts.filter(({ body }) => body?.mesh.visible);
  if (shown.length <= limit) return;
  shown.sort((a, b) => distance(a, player) - distance(b, player));
  for (const beast of shown.slice(limit)) {
    beast.body.mesh.visible = false;
    for (const eye of beast.eyes ?? []) eye.visible = false;
  }
}

// 給這一段路的動物總管（legs/<哪一段>/fauna.js 做的）加上四處走動的。表上是 null 就原封不動
export function withRoamers(fauna, shared, leg = LEG_ID, rows = ROAM[leg]) {
  if (!rows) return fauna;
  const isOwn = !fauna.herds; // 這一段本來沒有野豬
  const crowd = CROWD[shared.quality.name];
  const herds = (fauna.herds ??= new BoarHerds(shared));
  const bodies = bodiesFor(rows, crowd);
  const wolves = new LoneWolves(shared, bodies.wolf, leg);
  const kobolds = new LoneKobolds(shared, bodies.kobold, leg);
  const weeds = new LoneWeeds(shared, bodies.weed);
  const loners = [wolves, kobolds, weeds];
  // 本來就住在那裡、打得倒的：巡邏隊、沼地三隻、固定那幾株草、草原蜂。各自報 targets
  const locals = [...(fauna.patrols ?? []), fauna.kobolds, fauna.walkers, fauna.swarm].filter(one => one && 'targets' in one);
  const pools = { boar: herds.addRoamers(bodies.boar, shared.scene), old: herds.addRoamers(bodies.old, shared.scene, { isOld: true }), wolf: wolves.wolves, kobold: kobolds.wolves, weed: weeds.wolves };
  const roam = new Roam({ rows, crowd, pools, leg, ...shared });
  const update = fauna.update.bind(fauna);
  const before = Object.getOwnPropertyDescriptor(fauna, 'isThreatening');
  const wasThreatening = () => (before?.get ? before.get.call(fauna) : Boolean(before?.value));
  Object.defineProperty(fauna, 'isThreatening', { get: () => wasThreatening() || herds.anyAngry || loners.some(({ isChasing }) => isChasing), configurable: true, enumerable: true });
  const everyone = () => [...herds.boars, ...loners.flatMap(({ wolves: all }) => all), ...(fauna.pack?.wolves ?? []), ...(fauna.patrols ?? []).flatMap(({ all }) => all), ...(fauna.kobolds?.all ?? []), ...(fauna.walkers?.plants ?? [])];
  roam.fallenLocals = () => everyone().filter(foe => !foe.roams && foe.isGone);
  let clock = 0;
  return Object.assign(fauna, {
    roam,
    loners: {
      get targets() {
        return [...loners, ...locals].flatMap(({ targets }) => targets);
      },
    },
    // now.snap：剛進場、換了天氣或時刻。已經在場上的照舊，只有人瞬間換了地方才重來（roam.js 自己看得出來）
    update(dt, player, now) {
      roam.hour = now.hour;
      roam.update(dt, player, { foes: [...herds.targets, ...fauna.loners.targets, ...(fauna.pack?.targets ?? [])], hour: now.hour });
      clock += dt;
      if (isOwn) herds.update(dt, {}, player, clock, now.snap);
      wolves.update(dt, player, clock);
      kobolds.update(dt, player, clock);
      weeds.live(dt, player, clock, { hour: now.hour, hasSmoke: fauna.hasSmoke, smellsLikeThem: fauna.hasApron });
      update(dt, player, now);
      showNearest(everyone(), player, shared.quality.beasts.visible);
    },
  });
}
