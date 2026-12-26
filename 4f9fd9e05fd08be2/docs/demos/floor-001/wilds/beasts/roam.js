// 四處走動的野獸：整片地照 roam-table.js 的密度各有一群，加上保底，不管玩家怎麼走都遇得到。
// 地面切成格子，每一格一群；放什麼、站哪裡由格子編號決定，沒有存檔（和 strays.js 一樣）。只養玩家附近的幾隻。
// 保底：走了 floor 公尺都沒看到，就在前面 45～65 公尺的地方補一群。
import { TAU, distance, hash, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, WORM_PATCHES, distanceToRoad, groundHeight, nearestOnRoad, pointOnRoad, surfaceAt } from '../terrain/land.js';
import { trunksNear } from '../terrain/planting.js';
import { isBuiltOn } from '../places/floors.js';
import { LEG_ID, MAP } from '../legs/current.js';
import { BoarHerds } from './boars.js';
import { LoneWolves } from './lone-wolves.js';
import { EMPTY_AT_NIGHT, OFTEN, QUIET, ROAM, STAND_INS } from './roam-table.js';

const SEEN = 40; // 這麼近就算看到
const MET = 25; // 這麼近就算遇到
const AHEAD = [46, 66]; // 補在前面多遠
const ASIDE = [3, 15]; // 離他要走的那條線多遠；在路上走的人，從能站的最近的地方往外算
const AGAIN = 3; // 補了還沒看到，隔幾秒再看一次
const CLOSEST = 45; // 不在人面前冒出來
const PASSED = 60; // 走過頭這麼遠就收回來
const TINY = 175; // 看著牠的時候，遠到這樣才收
const EN_ROUTE = 0.4; // 前面這個角度裡已經有一隻：等著遇到牠，不再補
const RISES = 2.2; // 出現的時候先伏著，這麼多秒才站起來
const WANDERS = 5;
const ROADSIDE = 3.4; // 離路中間這麼近算走在路上：會追人的追到這裡就停
const PEACE = 10; // 打完一隻、倒下之後，這麼多秒別隻不過來
const BACK_IN = 360; // 打倒的那一格，過這麼多秒才再有
const ROOM = { spot: 26, gate: 34, people: 25, tree: 1.4, house: 6, quiet: 70, stop: 60 };
const STEEP = 2.6; // 6 公尺內高低差這麼多就太陡
// most：同時最多幾隻；bodies：每一種備幾個身體，那一段只有一種就備滿；reach：多遠的格子就先站好
const CROWD = {
  desktop: { most: 6, bodies: 4, reach: 130 },
  laptop: { most: 5, bodies: 3, reach: 120 },
  phone: { most: 4, bodies: 3, reach: 95 },
};
const FINE = 9; // 補的時候找落腳處的小格
const TURNS = [0, 0.3, -0.3, 0.65, -0.65, 1, -1]; // 正前方沒有地方就往兩邊找；放在背後等於沒放
const AROUND = [...TURNS, 1.6, -1.6, 2.3, -2.3, Math.PI]; // 等太久了（頂在地圖角落）：四面都找
const LATE = 14; // 該補了又過這麼多秒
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
  return Object.fromEntries(['boar', 'old', 'wolf'].map(kind => [kind, !kinds.includes(kind) ? 0 : kinds.length === 1 ? most : bodies]));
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
  // pools：{ boar, old, wolf }，備好的身體；isSafeAt(點)、isNearPeople(點, 公尺)、isSeen(點)：鏡頭正朝著那邊；appears(野獸)：在人看得到的地方出現
  constructor({ rows, crowd, pools, canStandAt, isSafeAt = () => false, isNearPeople = () => false, isSeen = () => false, appears = () => {}, leg = LEG_ID }) {
    Object.assign(this, { rows, crowd, pools, canStandAt, isSafeAt, isNearPeople, isSeen, appears });
    this.beasts = Object.values(pools).flat();
    this.quiet = (QUIET[leg] ?? []).map(one => (Array.isArray(one) ? one : [STOP_AT[one] - ROOM.stop, STOP_AT[one] + ROOM.stop]));
    this.empty = EMPTY_AT_NIGHT[leg] ?? [];
    this.beaten = new Map(); // 哪一格打倒過 → 幾秒的時候再有
    this.clock = this.peace = this.wait = this.count = 0;
    this.unseen = 0; // 幾公尺沒看到了
    this.unmet = 0; // 幾秒沒遇到了
    this.trail = this.way = null;
    this.isFresh = true; // 剛到這裡：近一點的也可以直接站好
    for (const beast of this.beasts) beast.mayCome = player => this.#mayCome(beast, player);
  }

  reset() {
    for (const beast of this.beasts) this.#putAway(beast);
    this.trail = this.way = null;
    this.isFresh = true;
  }

  get out() {
    return this.beasts.filter(beast => beast.isOut);
  }

  // foes：這一段打得到的全部，本來就在那裡的也算看到
  update(dt, player, { foes, hour }) {
    this.clock += dt;
    this.peace = player.isDown ? PEACE : Math.max(0, this.peace - dt);
    const moved = this.#follow(player);
    for (const beast of this.out) {
      if (beast.isGone) this.#fell(beast);
      else if (this.#isOver(beast, player)) this.#putAway(beast);
    }
    const here = rowAt(this.rows, player.along, hour);
    // 本來就住在這裡的也佔名額：畫面上的總數照各檔的上限
    const locals = foes.filter(foe => !foe.roams && !foe.isGone && distance(foe, player) < this.crowd.reach).length;
    if (this.isFresh || (this.wait -= dt) <= 0) this.#settle(player, hour, here, locals);
    const nearest = Math.min(Infinity, ...foes.map(foe => (foe.isGone ? Infinity : distance(foe, player))));
    if (nearest < SEEN) this.unseen = 0;
    if (nearest < MET) this.unmet = 0;
    if (!here || player.isSafe || !(player.speed > 1)) return;
    if (nearest >= SEEN) this.unseen += moved;
    if (nearest >= MET && player.offRoad > here.offRoad) this.unmet += dt;
    this.#makeSure(dt, player, hour, here);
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

  #isOver(beast, player) {
    const away = distance(beast, player);
    if (away > TINY) return true;
    if (this.isSeen(beast)) return false; // 不在人眼前憑空消失
    return away > this.crowd.reach + 20 || (away > PASSED && !beast.isAngry && this.#offCourse(beast, player) > 2);
  }

  #fell(beast) {
    if (beast.cell) this.beaten.set(beast.cell, this.clock + BACK_IN);
    this.peace = PEACE;
    this.#putAway(beast);
  }

  #putAway(beast) {
    Object.assign(beast, { isOut: false, awake: false, anger: 0, isStruck: false, home: null });
    beast.body.mesh.visible = false;
  }

  #putOut(spot, row, { kind, isBold }, player, cell = null) {
    // 那一種的身體用完了，就換這一列有的另一種；表上沒有的不拿來湊
    const beast = [kind, ...kindsOf(row)].flatMap(one => this.pools[one] ?? []).find(one => !one.isOut);
    if (!beast) return false;
    beast.calmDown();
    Object.assign(beast, {
      isOut: true, isGone: false, awake: false, life: beast.fullLife, anger: 0, isStruck: false, sinceHit: Infinity, hasJustFallen: false,
      isBold: isBold && beast.kind !== 'boar', rises: this.isFresh ? 0 : RISES, cell,
      home: { x: spot.x, y: spot.y, within: WANDERS, seed: spot.seed }, x: spot.x, y: spot.y, heading: hash(spot.seed, 5, 644) * TAU,
    });
    if (!this.isFresh && this.isSeen(spot) && distance(spot, player) < 90) this.appears(beast);
    return true;
  }

  // 照密度，每一格一群：近的先站好
  #settle(player, hour, here, locals) {
    this.wait = 0.5;
    const { reach, most } = this.crowd;
    const room = most - 1 - this.out.length - locals; // 留一個給保底
    if (here && room > 0) {
      const { gap } = OFTEN[here.often];
      const span = Math.ceil(reach / gap);
      const [ci, cj] = [Math.floor(player.x / gap), Math.floor(player.y / gap)];
      const found = [];
      for (let i = ci - span; i <= ci + span; i++)
        for (let j = cj - span; j <= cj + span; j++) {
          const cell = `${gap}:${i}:${j}`;
          if (this.beaten.get(cell) > this.clock || this.out.some(beast => beast.cell === cell)) continue;
          const seed = (Math.imul(i, 7919) ^ j) & 0xffffff;
          const spot = { x: (i + 0.12 + 0.76 * hash(seed, 1, 645)) * gap, y: (j + 0.12 + 0.76 * hash(seed, 2, 645)) * gap, seed: seed & 0xffff };
          const away = distance(spot, player);
          const isTooClose = this.isFresh ? away < MET : away < CLOSEST || (away < reach - 35 && this.isSeen(spot));
          const isBehind = away > PASSED - 8 && this.#offCourse(spot, player) > 1.9; // 走過頭的，剛收回來的那些
          if (away < reach && !isTooClose && !isBehind) found.push({ spot, away, cell, seed });
        }
      found.sort((a, b) => a.away - b.away);
      let left = room;
      for (const { spot, cell, seed } of found) {
        if (left <= 0) break;
        const row = this.#rowFor(spot, hour);
        if (row && this.isOpen(spot, hour) && this.#putOut(spot, row, pickFoe(row, hash(seed, 3, 646), hash(seed, 4, 646)), player, cell)) left--;
      }
    }
    this.isFresh = false;
  }

  #makeSure(dt, player, hour, here) {
    this.again = (this.again ?? 0) - dt;
    const { floor, near } = OFTEN[here.often];
    const isUnmet = this.unmet > near;
    const isDue = this.unseen > floor - 40 || isUnmet;
    this.late = isDue ? (this.late ?? 0) + dt : 0;
    if (!isDue || this.again > 0 || this.way === null) return;
    // 前面已經有一隻：讓他遇到
    if (this.out.some(one => distance(one, player) < AHEAD[1] + 15 && this.#offCourse(one, player) < EN_ROUTE && !(isUnmet && distance(one, player) * Math.sin(this.#offCourse(one, player)) > MET - 4))) return;
    if (this.out.length >= this.crowd.most) {
      const [worst] = this.out.filter(one => !one.isAngry && !this.isSeen(one) && distance(one, player) > CLOSEST).sort((a, b) => this.#offCourse(b, player) - this.#offCourse(a, player));
      if (!worst) return;
      this.#putAway(worst);
    }
    const spot = this.#findSpot(player, hour, here);
    this.again = spot ? AGAIN : 0.5;
    if (spot) this.#putOut(spot, this.#rowFor(spot, hour), pickFoe(this.#rowFor(spot, hour), hash(++this.count, Math.floor(hour * 2), 647), hash(this.count, Math.floor(hour * 2), 648)), player);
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

  #findSpot(player, hour, here) {
    for (const turn of this.late > LATE ? AROUND : TURNS)
      for (let far = AHEAD[0]; far <= AHEAD[1]; far += FINE) {
        const line = this.#where(player, far, turn);
        const least = line.isRoad ? here.offRoad : ASIDE[0];
        const most = line.isRoad ? here.offRoad + ASIDE[1] - 3 : ASIDE[1];
        const reach = Math.ceil((most + FINE) / FINE);
        const [ci, cj] = [Math.floor(line.x / FINE), Math.floor(line.y / FINE)];
        const wide = 2 * reach + 1;
        const first = Math.floor(hash(this.count, 7, 649) * wide * wide); // 不要每次都在同一邊
        for (let n = 0; n < wide * wide; n++) {
          const k = (first + n) % (wide * wide);
          const spot = spotIn(ci - reach + (k % wide), cj - reach + Math.floor(k / wide), hour);
          if (!spot) continue;
          const off = Math.abs((spot.x - line.x) * line.ty - (spot.y - line.y) * line.tx);
          if (off < least || off > most || distance(spot, player) < CLOSEST) continue;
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
    if (this.isSafeAt(at) || !this.canStandAt(x, y)) return false;
    if (isNight(hour) && this.empty.some(([id, radius]) => distance(SPOTS[id], at) < radius)) return false;
    if (isBuiltOn(x, y, ROOM.house) || surfaceAt(x, y, 'field') > 0.05) return false;
    for (const [id, spot] of Object.entries(SPOTS)) if (distance(spot, at) < (id === 'gate' ? ROOM.gate : ROOM.spot)) return false;
    if (WORM_PATCHES.some(patch => distance(patch, at) < patch.radius + 6)) return false;
    if (MAP.safeAreas.some(([id, radius]) => radius < 1000 && distance(SPOTS[id], at) < radius + 12)) return false;
    if (trunksNear(x, y).some(trunk => distance(trunk, at) < trunk.radius + ROOM.tree)) return false;
    const heights = [groundHeight(x + 3, y), groundHeight(x - 3, y), groundHeight(x, y + 3), groundHeight(x, y - 3)];
    if (Math.max(...heights) - Math.min(...heights) > STEEP) return false;
    return !this.isNearPeople(at, ROOM.people);
  }

  // 現在可不可以過來撞人：走在路上的、坐著的、在安全的地方的都不行；一次只來一隻
  #mayCome(beast, player) {
    if (player.isSafe || player.isDown || player.seat || this.peace > 0) return false;
    if (player.offRoad < ROADSIDE && !rowAt(this.rows, player.along, this.hour ?? 12)?.onRoad) return false;
    return !this.beasts.some(other => other !== beast && other.isOut && !other.isGone && other.isAngry);
  }
}

// 找落腳處用的小格：六成的格子有，每半個遊戲小時換一批
export function spotIn(i, j, hour) {
  const seed = (Math.imul(i, 7919) ^ j) & 0xffffff;
  const shift = Math.floor(hour * 2);
  if (hash(seed, shift, 631) > 0.6) return null;
  return { x: (i + hash(seed, shift, 632)) * FINE, y: (j + hash(seed, shift, 633)) * FINE, seed: (seed & 0xffff) + shift };
}

// 給這一段路的動物總管（legs/<哪一段>/fauna.js 做的）加上四處走動的。表上是 null 就原封不動
export function withRoamers(fauna, shared, leg = LEG_ID, rows = ROAM[leg]) {
  if (!rows) return fauna;
  const isOwn = !fauna.herds; // 這一段本來沒有野豬
  const crowd = CROWD[shared.quality.name];
  const herds = (fauna.herds ??= new BoarHerds(shared));
  const bodies = bodiesFor(rows, crowd);
  const wolves = new LoneWolves(shared, bodies.wolf, leg);
  const pools = { boar: herds.addRoamers(bodies.boar, shared.scene), old: herds.addRoamers(bodies.old, shared.scene, { isOld: true }), wolf: wolves.wolves };
  const roam = new Roam({ rows, crowd, pools, leg, ...shared });
  const update = fauna.update.bind(fauna);
  const before = Object.getOwnPropertyDescriptor(fauna, 'isThreatening');
  const wasThreatening = () => (before?.get ? before.get.call(fauna) : Boolean(before?.value));
  Object.defineProperty(fauna, 'isThreatening', { get: () => wasThreatening() || herds.anyAngry || wolves.isChasing, configurable: true, enumerable: true });
  let clock = 0;
  return Object.assign(fauna, {
    roam,
    loners: wolves,
    update(dt, player, now) {
      if (now.snap) roam.reset();
      roam.hour = now.hour;
      roam.update(dt, player, { foes: [...herds.targets, ...wolves.targets, ...(fauna.pack?.targets ?? [])], hour: now.hour });
      clock += dt;
      if (isOwn) herds.update(dt, {}, player, clock, now.snap);
      wolves.update(dt, player, clock);
      update(dt, player, now);
    },
  });
}
