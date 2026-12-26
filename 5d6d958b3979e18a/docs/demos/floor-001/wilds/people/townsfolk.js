// 讓居民照作息走動、做事、說話。誰在哪由時刻算出來；只有走近時才真的動。
// 招呼的規矩：一次只有一個人先開口，說完轉回去做事；同一個人一天只主動一次；玩家不理就算了。
import { Raycaster, Vector3 } from '../../../../../vendor/three/build/three.module.js';
import { distance, easeFactor, smoothstep, wrapAngle } from '../lib/math.js';
import { groundUnder } from '../beasts/footing.js';
import { doorsNear, floorHeight, nearestDoor } from '../places/floors.js';
import { seatNear } from '../places/seats.js';
import { ROAD_LENGTH, nearestOnRoad, pointOnRoad } from '../terrain/land.js';
import { createObstacles, searchDetour } from './detour.js';
import { Overhead } from './overhead.js';
import { HELD_IN, Person } from './person.js';
import { SEATED } from './sitting.js';

const WALK_PACE = 1.35;
const KEEPS_DOING = ['sit', 'lean', 'peek', 'ring', 'sew', 'eat', 'hop', 'write', 'jot']; // 說話時手上不停
const NOTICES_WITHIN = 7; // 轉頭看一眼
const SPEAKS_WITHIN = 4.6;
export const TALKS_WITHIN = 2.7;
const FIRST_LOOK = 3; // 剛進來，先讓人看一眼四周，才有人開口
const QUIET_BETWEEN = 7; // 兩個人先後開口至少隔幾秒
const SPEECH_SECONDS = 5;
const STEP_AWAY = 0.44; // 站在座位前面這麼遠，轉過身再坐下
const BACK_DEPTH = 0.15; // 身體中間到背
const THINKS_FOR = 3; // 找路一格畫面最多花幾毫秒，所有人加起來
const BEHIND = 12; // 鏡頭背後、比這個遠，就看不到
const DOOR_WITHIN = 110; // 回家、出門走的那扇門，最遠找到這裡
const UNSEEN_PACE = 6.5; // 沒人看到的時候走快一點，才趕得上時刻
const SHELTER_WITHIN = 48; // 下雨時走多遠去躲
const UNDER_EAVES = [1.0, -1.0, 1.75, -1.75]; // 躲在門的哪一邊，不擋著門
const BUSY_IN_RAIN = ['ring', 'drive', 'sleep', 'haul']; // 敲鐘、駕車、拉船的人走不開
const WALKS_OFF = 90; // 附近沒有門的人，下班後沿著路走掉：一次走這麼遠
const ONTO_LINE = 0.12; // 走到轉彎點多近，才朝下一點走
const HOME = { at: null, pose: 'stand' }; // 在屋裡
const RISES_FOR = 0.7; // 站起來要多久

export const staysPut = pose => KEEPS_DOING.includes(pose) || SEATED.has(pose); // 坐著、靠著的人只轉頭

export function placeNow(plan, hour) {
  const sorted = [...plan].sort((a, b) => a.from - b.from);
  return sorted.findLast(entry => hour >= entry.from) ?? sorted.at(-1);
}

const ray = new Raycaster(undefined, undefined, 0, 3.6);
// 從一點往某個方向，碰到的直立面；碰不到是 null
function hitWall(x, y, height, facing, meshes) {
  ray.set(new Vector3(x, height, -y), new Vector3(-Math.cos(facing), 0, Math.sin(facing)));
  const [hit] = ray.intersectObjects(meshes, false);
  return hit && Math.abs(hit.face.normal.y) < 0.5 ? hit : null;
}
// 回傳站哪裡、面朝哪、整個人往後斜多少。牆腳常常凸出來，腳要讓開，背才靠得到牆
function findWallBehind({ x, y, heading }, floor, meshes) {
  for (const aside of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
    const facing = heading + aside;
    for (const up of [1.15, 0.92, 0.72, 0.5]) {
      // 起點往前退一點：原本就站太裡面的人也找得到牆
      const hit = hitWall(x + Math.cos(facing) * 0.8, y + Math.sin(facing) * 0.8, floor + up, facing, meshes);
      if (!hit) continue;
      const { x: nx, z: nz } = hit.face.normal;
      const out = Math.atan2(-nz, nx);
      const at = away => ({ x: hit.point.x + Math.cos(out) * away, y: -hit.point.z + Math.sin(out) * away });
      const start = at(1.4);
      const foot = [0.12, 0.35].map(low => hitWall(start.x, start.y, floor + low, out, meshes)?.distance ?? 9);
      const plinth = Math.max(0, 1.4 - Math.min(...foot));
      const away = Math.max(BACK_DEPTH + 0.1, plinth + 0.13);
      const spot = at(away);
      // 牆腳要是一塊站得上去的石台，就站在石台上
      ray.set(new Vector3(spot.x, floor + 0.9, -spot.y), new Vector3(0, -1, 0));
      const [ledge] = ray.intersectObjects(meshes, false);
      const height = ledge && ledge.point.y > floor + 0.05 && ledge.point.y < floor + 0.4 ? { height: ledge.point.y } : {};
      return { ...spot, ...height, heading: out, slant: Math.asin(Math.min(0.3, (away - BACK_DEPTH) / up)) };
    }
  }
  return null;
}

// 下雨時可以站的地方：附近幾扇門的兩旁，屋簷底下
const eavesNear = at =>
  doorsNear(at, SHELTER_WITHIN)
    .slice(0, 4)
    .flatMap(door => {
      const out = door.heading + Math.PI;
      return UNDER_EAVES.map(side => ({
        x: door.x + Math.cos(out) * 0.12 - Math.sin(out) * side,
        y: door.y + Math.sin(out) * 0.12 + Math.cos(out) * side,
        heading: out,
      }));
    });

class Resident {
  constructor(info) {
    Object.assign(this, {
      info,
      x: 0,
      y: 0,
      heading: 0,
      speed: 0,
      isHome: true,
      isSettled: true,
      entry: null, // 現在照作息的哪一條在過
      body: null,
      met: 0,
      spokeOn: null,
      attends: 0,
      slant: 0,
    });
  }
}

export class Townsfolk {
  // say(名字, 話, 幾秒)：把話放到畫面上
  constructor({ scene, quality, residents, say, season = {} }) {
    Object.assign(this, { scene, quality, say });
    // 好天氣的那一天，有些人不做平常的事
    const today = season.isFine ? residents.map(info => (info.fine?.plan ? { ...info, plan: info.fine.plan } : info)) : residents;
    this.people = today.map(info => new Resident(info));
    this.deeds = new Set(); // 玩家做過的小事
    this.known = new Set(); // 說過話的人（jost），和已經對他提過的事（lotte_cord）；走到別段路、重新整理都帶著
    this.silence = FIRST_LOOK;
    this.day = 0;
    this.nearest = null;
    this.obstacles = null;
  }

  // 換地方走路時要繞開的東西：房子、桌子、欄杆、水
  goAround(options) {
    this.obstacles = createObstacles(options);
  }

  // 從網址接回來：認識的人不會再當成第一次見面
  recall(names) {
    for (const name of names) this.known.add(name);
    for (const person of this.people) if (this.known.has(person.info.id)) person.met = 1;
  }

  // 每個人坐在哪：行程只寫大概的位置，真正的座位跟家具要。同一個時段一個座位只給一個人。
  // 找不到就坐在地上；unseated 記下來，檢查時一個都不能有（行程寫 onGround 的是本來就要坐地上）
  findSeats() {
    const taken = []; // { id, from, to }
    this.unseated = [];
    for (const { info } of this.people) {
      const plan = [...info.plan].sort((a, b) => a.from - b.from);
      plan.forEach((entry, i) => {
        if (!entry.at || !SEATED.has(entry.pose) || entry.onGround || entry.at.sits || entry.pose === 'drive') return;
        const [from, to] = [entry.from, plan[i + 1]?.from ?? plan[0].from + 24];
        const isTaken = seat => taken.some(one => one.id === seat && one.from < to && from < one.to && one.who !== info.id);
        const seat = seatNear(entry.at, { isTaken });
        if (seat) {
          taken.push({ id: seat.id, from, to, who: info.id });
          entry.seat = seat;
        } else this.unseated.push(`${info.name} ${entry.from}`);
      });
    }
  }

  // 靠著的人，背要碰到東西。從胸口往後找牆，找不到就往兩邊偏一點再找；背貼著那面牆，面朝外
  leanOn(meshes) {
    this.roofs = meshes; // 下雨時看頭上有沒有遮
    this.unsupported = [];
    for (const { info } of this.people) {
      for (const entry of info.plan) {
        if (entry.pose !== 'lean' || !entry.at) continue;
        const wall = findWallBehind(entry.at, entry.at.height ?? floorHeight(entry.at.x, entry.at.y), meshes);
        if (wall) entry.at = { ...entry.at, ...wall };
        else this.unsupported.push(`${info.name} ${entry.from}`);
      }
    }
  }

  // 頭上有沒有東西遮著
  #isCovered({ x, y, height }) {
    if (!this.overhead) {
      const spots = this.people.flatMap(({ info }) => info.plan.flatMap(({ at }) => (at ? [at, ...eavesNear(at)] : [])));
      this.overhead = new Overhead(this.roofs ?? [], spots);
    }
    const from = (height ?? floorHeight(x, y)) + 1.95;
    if (this.overhead.covers(x, y, from, from + 14)) return true;
    ray.set(new Vector3(x, from, -y), new Vector3(0, 1, 0));
    ray.far = 14;
    const isUnder = ray.intersectObjects(this.overhead.others, false).length > 0;
    ray.far = 3.6;
    return isUnder;
  }

  // 下雨了：站在外面的人，就近找一扇門，站到屋簷下。說過「下雨也不走」的人照做他的事，附近沒有房子的也是。
  // 第一次下雨才找，找過就記著
  #inRain(person, entry) {
    const { info } = person;
    if (entry.inRain !== undefined) return entry.inRain;
    entry.inRain = entry;
    if (info.lines?.rain || info.hatch || info.staysOut || BUSY_IN_RAIN.includes(entry.pose)) return entry;
    if (entry.at.height !== undefined || this.#isCovered(entry.at)) return entry;
    this.sheltered ??= new Map(); // 一個位置只給一個人
    for (const at of eavesNear(entry.at)) {
      const key = `${at.x.toFixed(1)},${at.y.toFixed(1)}`;
      if ((this.sheltered.get(key) ?? info.id) !== info.id) continue;
      if (!(this.obstacles?.isOpen(at) ?? true) || !this.#isCovered(at)) continue;
      this.sheltered.set(key, info.id);
      entry.inRain = { from: entry.from, at, pose: 'stand', isShelter: true };
      return entry.inRain;
    }
    return entry;
  }

  // 走近才做出身體，走遠了留著下次用
  #bodyOf(person) {
    person.body ??= new Person(person.info.look, { detail: this.quality.people.detail, seed: this.people.indexOf(person) * 0.37 });
    const { mesh } = person.body;
    if (!mesh.parent) {
      mesh.receiveShadow = Boolean(this.quality.shadows);
      this.scene.add(mesh);
    }
    return person.body;
  }

  // 開場時先把每個人都做好，走進村子才不會頓
  prepare() {
    for (const person of this.people) {
      const body = this.#bodyOf(person);
      if (!this.quality.people.handsEmpty) body.getReady(person.info.plan.map(({ pose }) => HELD_IN[pose]).filter(Boolean));
      body.mesh.visible = false;
    }
  }

  get solids() {
    return this.people.filter(person => !person.isHome).map(({ x, y }) => ({ x, y, radius: 0.3 }));
  }

  // yaw：鏡頭朝哪；沒給就當作四面都看得到
  update(dt, player, { hour, isRaining, night, snap, season, yaw = null }) {
    this.silence -= dt;
    this.thinksUntil = performance.now() + THINKS_FOR;
    const { shown, simulateWithin } = this.quality.people;
    const canSee = spot => {
      const away = distance(spot, player);
      if (away > simulateWithin) return false;
      return yaw === null || away < BEHIND || (spot.x - player.x) * Math.cos(yaw) + (spot.y - player.y) * Math.sin(yaw) > -0.1 * away;
    };
    const near = [];
    for (const person of this.people) {
      this.#follow(person, player, { hour, isRaining, snap, canSee });
      if (person.isHome) {
        if (person.body) person.body.mesh.visible = false;
        person.shownAt = null;
        continue;
      }
      if (snap) Object.assign(person, { shownAt: null, crossing: null });
      person.away = distance(person, player);
      if (person.away < simulateWithin) near.push(person);
      else {
        if (person.body) person.body.mesh.visible = false;
        person.shownAt = null;
        if (!person.isSettled) this.#move(person, player, dt);
      }
    }
    near.sort((a, b) => a.away - b.away);
    near.forEach((person, rank) => {
      const isShown = rank < shown;
      person.rank = rank;
      if (isShown) this.#live(person, player, dt);
      if (person.body) person.body.mesh.visible = isShown;
      if (isShown) return;
      person.shownAt = null;
      if (!person.isSettled) this.#move(person, player, dt);
    });
    this.nearest = near.find(person => !person.isOff && person.away < (person.info.reach ?? TALKS_WITHIN)) ?? null; // reach：隔得比較遠也能說話的人（在樹上）
    this.#letSomeoneSpeak(near, player, { night, isRaining, hour });
  }

  // 照作息，他現在該在哪、在做什麼。換地方的時候：
  // 人和目的地都沒有人看到，直接換過去；看得到，就等路找好再走，路還沒好先繼續做原本的事；走不過去就留著，等沒人看
  #follow(person, player, { hour, isRaining, snap: hasJustJumped, canSee }) {
    const { errand, info } = person;
    const snap = hasJustJumped || (errand ? person.isDue : person.hasJumped);
    person.isDue = false;
    if (!errand) Object.assign(person, { hasJumped: false, isComing: false });
    if (errand) {
      person.isOff = !errand.at;
      // at 是 null：這段時間他在別段路上
      if (errand.at && !info.isPasser && this.#walksOut(person, errand, snap, canSee)) return;
      if (errand.at && person.isHome && !snap && canSee(errand.at)) return; // 附近沒有門可以走出來：等沒人看再出現
      this.#place(person, errand);
      person.entry = null; // 做完別的事，再重新照作息
      person.hasJumped = snap; // 剛換過時刻：下一格發現沒有這件事了，也要直接就位
      return;
    }
    const wanted = placeNow(info.plan, hour);
    if (wanted.isDriven) {
      person.isOff = false;
      person.isDue = snap; // 駕車的時段，位置由那一段路的 deeds.js 給：這一格還沒給到，下一格才就位
      return;
    }
    const target = !wanted.at || (isRaining && info.staysDry) ? HOME : isRaining ? this.#inRain(person, wanted) : wanted;
    person.isOff = target === HOME;
    const isSeen = !person.isHome && person.body?.mesh.visible && canSee(person);
    person.isSeen = isSeen;
    const willBeSeen = Boolean(target.at) && canSee(target.at);
    if (snap || (!isSeen && !willBeSeen)) {
      if (person.entry !== target || !person.isSettled || target.at) this.#place(person, target);
      return;
    }
    if (person.entry === target) {
      if (!person.isLeaving || distance(person, person.goal) > 0.5) return;
      if (person.goal.isRoad && isSeen)
        person.entry = null; // 還看得到他：再往前走一段
      else this.#place(person, HOME); // 進門了
      return;
    }
    if (target === HOME && !isSeen) {
      this.#place(person, HOME);
      return;
    }
    // hatch：住在屋頂上的人，從閣樓的小門進出
    if (info.hatch && (target === HOME || person.isHome)) {
      if (person.isHome) this.#place(person, { at: info.hatch, pose: 'stand' });
      this.#head(person, target, target.at ?? info.hatch);
      this.#goStraight(person);
      return;
    }
    if (person.isHome) {
      const door = info.door ?? nearestDoor(target.at, DOOR_WITHIN);
      if (!door) return; // 附近沒有門可以走出來：等沒人看再出現
      Object.assign(person, { x: door.x, y: door.y, heading: door.heading + Math.PI, speed: 0, isHome: false, isSettled: false });
      Object.assign(person, { seat: null, seatedOn: null, rising: 0, shownAt: null, crossing: null, way: null });
      this.#head(person, { at: { ...door, heading: door.heading + Math.PI }, pose: 'stand' });
    }
    // 上下車、上下屋頂：位置差不多，直接過去，#crossOver 會補中間那一段
    const isClimb = target.at && (target.at.height !== undefined || person.goal?.height !== undefined);
    if (isClimb) {
      const isClose = distance(person, target.at) < 7;
      if (isClose) {
        this.#head(person, target);
        this.#goStraight(person);
      }
      if (isClose || target.at.height !== undefined) return;
    }
    this.#lookForWay(person, target, player);
  }

  // 從家裡出來去駕車：有人看著，就從門口走過去再上車。回傳還在走沒有
  #walksOut(person, { at }, snap, canSee) {
    const door = person.isHome && !snap && canSee(at) ? nearestDoor(at, DOOR_WITHIN) : null;
    if (door) {
      Object.assign(person, { x: door.x, y: door.y, isHome: false, isComing: true, shownAt: null, crossing: null, way: null });
      this.#head(person, { at: { x: at.x, y: at.y, heading: at.heading }, pose: 'stand' });
    }
    if (!person.isComing) return false;
    person.isSeen = canSee(person);
    const isStuck = person.way && !person.way.search && !person.way.path;
    person.isComing = !snap && !isStuck && (person.isSeen || canSee(at)) && distance(person, at) > 3;
    return person.isComing;
  }

  // 找路。找到了才真的動身
  #lookForWay(person, target, player) {
    if (person.plannedFor !== target) {
      Object.assign(person, {
        plannedFor: target,
        planned: { goals: target.at ? [target.at] : this.#waysOut(person, player), search: null },
      });
    }
    const { planned } = person;
    if (!planned.search) {
      if (!planned.goals.length) return;
      planned.goal = planned.goals.shift();
      planned.spot = target.seat ? this.#inFrontOf(target.seat) : planned.goal;
      const from = { x: person.x, y: person.y };
      planned.search = this.obstacles ? searchDetour(from, planned.spot, this.obstacles) : [[planned.spot]].values();
    }
    while (performance.now() < this.thinksUntil) {
      const { done, value } = planned.search.next();
      const path = done ? value : Array.isArray(value) ? value : undefined;
      if (path === undefined) continue;
      planned.search = null;
      if (!path) return;
      this.#head(person, target, planned.goal);
      const { x, y } = person;
      person.way = { to: { x: planned.spot.x, y: planned.spot.y }, path, x, y, search: null };
      return;
    }
  }

  // 下班回家可以往哪走：自己的門、最近的門；都沒有就沿著路離開，先試離玩家遠的那一頭
  #waysOut(person, player) {
    const doors = person.info.door ? [person.info.door] : doorsNear(person, DOOR_WITHIN).slice(0, 3); // 最近的可能隔著水
    const { along } = nearestOnRoad(person.x, person.y);
    const away = [along - WALKS_OFF, along + WALKS_OFF]
      .map(at => Math.min(ROAD_LENGTH - 1, Math.max(1, at)))
      .filter(at => Math.abs(at - along) > 12)
      .map(at => ({ ...pointOnRoad(at, 1.2), heading: 0, isRoad: true }))
      .sort((a, b) => distance(b, player) - distance(a, player));
    return [...doors, ...away];
  }

  // 屋頂、船、車上：不找路，直直過去
  #goStraight(person) {
    const { x, y, seat, goal } = person;
    const to = seat ? this.#inFrontOf(seat) : { x: goal.x, y: goal.y };
    person.way = { to, path: [to], x, y, search: null };
  }

  // 開始過去：從座位上站起來，手上換成新的事
  #head(person, target, goal = target.at) {
    const { pose, seat = null, onGround = false } = target;
    if (person.seatedOn && person.seatedOn !== seat)
      Object.assign(person, { rising: RISES_FOR, leaving: person.seatedOn, seatedOn: null });
    Object.assign(person, {
      entry: target,
      plannedFor: null,
      planned: null,
      goal,
      seat,
      pose,
      isSettled: false,
      isLeaving: target === HOME,
    });
    person.sitsOnGround = onGround || (SEATED.has(pose) && !seat && !goal.sits && pose !== 'drive');
  }

  // 直接在那裡
  #place(person, target) {
    const { at, pose, seat = null, onGround = false } = target;
    Object.assign(person, { entry: target, plannedFor: null, planned: null, isHome: !at, isLeaving: false, isSettled: true });
    if (!at) return;
    const { x, y, heading } = seat ?? at;
    Object.assign(person, { x, y, heading, speed: target.speed ?? 0, seatedOn: seat, rising: 0, goal: at, seat, pose, way: null });
    person.sitsOnGround = onGround || (SEATED.has(pose) && !seat && !at.sits && pose !== 'drive');
  }

  #inFrontOf(one) {
    return { x: one.x + Math.cos(one.heading) * STEP_AWAY, y: one.y + Math.sin(one.heading) * STEP_AWAY };
  }

  #live(person, player, dt) {
    const body = this.#bodyOf(person);
    const { goal } = person;
    person.attends = Math.max(0, person.attends - dt);
    const isSettled = person.errand?.speed !== undefined || this.#move(person, player, dt); // 走過去的人，位置和快慢由 passers.js 給
    person.isSettled = isSettled;
    const { looksAt } = person; // 正在看別人，不看玩家
    const at = looksAt ?? player;
    const turn = wrapAngle(Math.atan2(at.y - person.y, at.x - person.x) - person.heading);
    const looks = (looksAt || person.away < NOTICES_WITHIN) && Math.abs(turn) < 1.7 && !['sleep', 'ring'].includes(person.pose);
    body.glance = { yaw: looks ? turn * 0.8 : 0, tilt: 0 };
    const { mesh } = body;
    const isCarried = goal.height !== undefined;
    mesh.position.set(person.x, goal.height ?? floorHeight(person.x, person.y), -person.y);
    const crossing = this.#crossOver(person, mesh.position, dt);
    const isBusy = isSettled && !crossing && !(person.attends > 0 && !staysPut(person.pose));
    person.slant += ((isBusy ? (goal.slant ?? 0) : 0) - person.slant) * easeFactor(dt, 4); // 靠著牆的人，整個人往後斜一點
    mesh.rotation.set(-person.slant, (crossing?.heading ?? person.heading) + Math.PI / 2, 0, 'YXZ');
    const pose = person.gesture ?? person.pose; // gesture：手上臨時做一件事，不換地方
    body.hold(isBusy && (person.gesture || !this.quality.people.handsEmpty) ? HELD_IN[pose] : null);
    body.update(dt, crossing?.speed ?? person.speed, isBusy ? pose : 'stand', {
      groundUnder: isCarried ? null : groundUnder(mesh, floorHeight),
      seat: isBusy ? this.#seatFor(person, mesh) : null,
    });
    const { shadowWithin, castShadows } = this.quality.people;
    mesh.castShadow = person.away < shadowWithin && person.rank < castShadows;
  }

  // 上車、下車、爬上屋頂：該在的位置一下子差很多，就花一點時間過去，不瞬移
  #crossOver(person, to, dt) {
    const from = (person.shownAt ??= to.clone());
    const gap = from.distanceTo(to);
    if (!person.crossing && gap > 0.35 && gap < 7)
      person.crossing = { from: from.clone(), gap, spent: 0, needs: Math.max(0.6, gap / 2.4) };
    const { crossing } = person;
    if (crossing) {
      crossing.spent += dt;
      const share = Math.min(1, crossing.spent / crossing.needs);
      const { x, z } = crossing.from;
      const isWalking = crossing.gap > 1.2;
      Object.assign(crossing, { speed: isWalking ? 2.2 : 0, heading: isWalking ? Math.atan2(z - to.z, to.x - x) : undefined });
      to.lerpVectors(crossing.from, to, share * share * (3 - 2 * share));
      if (share === 1) person.crossing = null;
    }
    from.copy(to);
    return crossing;
  }

  // 坐在多高的地方，換成身體自己的公尺
  #seatFor({ pose, goal, seatedOn, sitsOnGround }, mesh) {
    if (!SEATED.has(pose)) return null;
    if (sitsOnGround) return { isGround: true };
    const local = height => (height - mesh.position.y) / mesh.scale.y;
    if (seatedOn) return { up: local(seatedOn.height) };
    // 船、車、屋頂、樹上：座面和腳踩的地方由那個地方自己說
    const { height, footing } = goal.sits ?? { height: mesh.position.y + 0.45 };
    return { up: local(height), footing: footing === undefined ? undefined : local(footing) };
  }

  // 只在直路上借半步，迎面時各靠自己的右邊；跟在後面則先慢下來。
  #giveWay(person, course, left, dt) {
    const x = Math.cos(course), y = Math.sin(course);
    let turn = 0, pace = 1;
    for (const other of this.people) {
      if (other === person || other.isHome || !other.body?.mesh.visible || other.crossing) continue;
      const dx = other.x - person.x, dy = other.y - person.y;
      const ahead = dx * x + dy * y, side = dx * y - dy * x;
      if (ahead <= 0 || ahead > 2.4 || Math.abs(side) >= .84 || ahead >= left + .2) continue;
      const close = 1 - smoothstep(.2, .84, Math.abs(side));
      if (other.speed > .3 && Math.cos(other.heading - course) > .65) {
        pace = Math.min(pace, 1 - close * (1 - smoothstep(.65, 1.5, ahead)));
        continue;
      }
      const angle = (side > .12 ? 1 : -1) * close * .68 * (1 - smoothstep(1, 2.4, ahead));
      if (Math.abs(angle) > Math.abs(turn)) turn = angle;
    }
    person.yieldTurn = (person.yieldTurn ?? 0) + (turn - (person.yieldTurn ?? 0)) * easeFactor(dt, 9);
    if (Math.abs(person.yieldTurn) < .01) return { course, pace };
    const bearing = course + person.yieldTurn;
    const step = { x: person.x + Math.cos(bearing) * .46, y: person.y + Math.sin(bearing) * .46 };
    if (!this.obstacles.isOpen(step) || this.obstacles.wallBetween(person, step)) return { course, pace: pace * .65 };
    return { course: bearing, pace };
  }

  // 走過去、轉身、坐下；要離開座位就先站起來往前一步。回傳到位了沒有
  #move(person, player, dt) {
    const { goal, seat } = person;
    const slideTo = ({ x, y }, rate) => {
      person.x += (x - person.x) * easeFactor(dt, rate);
      person.y += (y - person.y) * easeFactor(dt, rate);
    };
    const turnTo = (heading, rate = 3.2) => {
      person.heading = wrapAngle(person.heading + wrapAngle(heading - person.heading) * easeFactor(dt, rate));
    };
    if (person.rising > 0) {
      person.rising -= dt;
      slideTo(this.#inFrontOf(person.leaving), 5);
      person.speed = 0;
      return false;
    }
    if (person.seatedOn) {
      slideTo(person.seatedOn, 5);
      turnTo(person.seatedOn.heading, 6);
      person.speed = 0;
      return true;
    }
    const spot = seat ? this.#inFrontOf(seat) : goal;
    const left = distance(person, spot);
    if (left > .08) {
      const next = this.#nextStep(person, spot);
      if (!next) {
        person.speed += (0 - person.speed) * easeFactor(dt, 6);
        return false;
      }
      if (!person.isSeen && this.obstacles) {
        const step = Math.min(UNSEEN_PACE * dt, distance(person, next));
        person.heading = Math.atan2(next.y - person.y, next.x - person.x);
        person.x += Math.cos(person.heading) * step;
        person.y += Math.sin(person.heading) * step;
        person.speed = WALK_PACE;
        return false;
      }
      // 照著算好的線走，身體慢慢轉過去；轉彎時先放慢，才不會側著滑，也不會切過屋角
      const direct = Math.atan2(next.y - person.y, next.x - person.x);
      const { course, pace: room } = this.obstacles && person.isSeen && distance(person, next) > .85
        ? this.#giveWay(person, direct, left, dt) : { course: direct, pace: 1 };
      turnTo(course, 5);
      const pace = room * Math.min(WALK_PACE, left * 2.25) * Math.max(0.15, Math.cos(wrapAngle(course - person.heading)));
      person.speed += (pace - person.speed) * easeFactor(dt, pace > person.speed ? 3.8 : 8);
      const step = Math.min(person.speed * dt, distance(person, next));
      person.x += Math.cos(course) * step;
      person.y += Math.sin(course) * step;
      return false;
    }
    // 最後一小段滑到正中央，轉到該面對的方向
    slideTo(spot, 4);
    person.speed += (0 - person.speed) * easeFactor(dt, 6);
    const heading = seat?.heading ?? goal.heading;
    const listens = person.attends > 0 && !staysPut(person.pose);
    turnTo(listens ? Math.atan2(player.y - person.y, player.x - person.x) : heading);
    if (seat && left < 0.12 && Math.abs(wrapAngle(heading - person.heading)) < 0.3) person.seatedOn = seat;
    return !seat;
  }

  // 繞過擋路的東西，下一步往哪走；還在想就是 null。目的地換了、或被帶到別的地方，才重新找路
  #nextStep(person, spot) {
    if (!this.obstacles) return spot;
    const { way } = person;
    const isSame =
      way && Math.hypot(way.to.x - spot.x, way.to.y - spot.y) < 0.2 && Math.hypot(way.x - person.x, way.y - person.y) < 1.5;
    if (!isSame)
      person.way = { to: { x: spot.x, y: spot.y }, search: searchDetour({ x: person.x, y: person.y }, spot, this.obstacles) };
    Object.assign(person.way, { x: person.x, y: person.y });
    while (person.way.search && performance.now() < this.thinksUntil) {
      const { done, value } = person.way.search.next();
      if (done) Object.assign(person.way, { path: value, search: null });
    }
    const { path } = person.way;
    if (!path) return null; // 還在想，或走不過去
    while (path.length > 1 && distance(person, path[0]) < ONTO_LINE) path.shift();
    return path.length > 1 ? path[0] : spot;
  }

  // 先開口的人：手上在忙、說的話馬上用得到、說完自己轉回去
  #letSomeoneSpeak(near, player, now) {
    if (this.silence > 0) return;
    const speaker = near.find(person => person.info.opens && person.met === 0 && person.away < (person.info.hails ?? SPEAKS_WITHIN));
    if (!speaker) return;
    this.#speak(speaker, this.#lineFor(speaker, now), 1.6);
  }

  // about：剛剛做完的那件事，優先說它
  #lineFor(person, { night, isRaining, hour, season }, about = null) {
    const { lines, id } = person.info;
    const after = lines.after ?? {};
    const isNews = deed => this.deeds.has(deed) && !this.known.has(`${id}_${deed}`);
    const deed = Object.hasOwn(after, about ?? '') ? about : person.met > 0 ? Object.keys(after).find(isNews) : null;
    if (deed) {
      this.known.add(`${id}_${deed}`);
      return after[deed];
    }
    if (person.met === 0) return lines.first;
    const special = (night > 0.6 && lines.night) || (isRaining && lines.rain) || (hour > 16.5 && hour < 19.5 && lines.evening) || [];
    const rumour = (season?.isRumour && lines.rumour) || []; // 一年只有兩週會說的那一句，見 play/season.js
    const fine = (season?.isFine && person.info.fine?.lines) || [];
    const choices = [...fine, ...rumour, ...special, ...lines.then];
    return choices[(person.met - 1) % choices.length];
  }

  #speak(person, line, attendsFor) {
    person.met++;
    if (!person.info.isPasser) this.known.add(person.info.id); // 擦身而過的人，下次還是不認識
    person.attends = attendsFor;
    this.silence = QUIET_BETWEEN;
    this.say(person.info.name, line, SPEECH_SECONDS);
  }

  // 旁邊的人彼此說話，剛好聽見
  overhear(person, line) {
    this.silence = 3.2;
    this.say(person.info.name, line, 3.2);
  }

  // 玩家主動搭話
  talkToNearest(now, about) {
    if (!this.nearest) return false;
    this.#speak(this.nearest, this.#lineFor(this.nearest, now, about), 6);
    return true;
  }
}
