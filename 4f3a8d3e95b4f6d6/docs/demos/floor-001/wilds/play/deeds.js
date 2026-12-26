// 走到某個地方、某個時候，可以順手做的小事。做不做都沒有損失，也不列成清單。
// 這裡是共用的部分：跟人說話、做一件要花幾秒的事、走到另一段路。
// 每一段自己的小事寫在 legs/<哪一段>/deeds.js：繼承這個類別，覆寫 findOffer 和 onFrame。
import { seatNear } from '../places/seats.js';
import { distance } from '../lib/math.js';
import { isBuiltOn, isOnDeck } from '../places/floors.js';
import { distanceToRoad } from '../terrain/land.js';
import { NO_SWORD, swordNamed } from '../people/swords.js';
import { fireNear } from '../terrain/campfires.js';
import { MENDS } from './life-table.js';

const HEARD_WITHIN = 14;
const GATE_HALF_WIDTH = 4.5;
const GATE_DEPTH = 6; // 走進門洞這麼深，就算進去了
const FIRE_WITHIN = 3.6; // 離火這麼近，可以坐下
const FIRE_AHEAD = 9; // 火就在這麼近：不說「坐下休息」，再走幾步坐火堆旁才會全滿
const SITS_FROM = 1.7; // 坐在地上的話，離火這麼遠

export class Deeds {
  // exits：這段路通往哪裡，{ spot, reach, text, go() }；isAt(玩家)：離 spot 遠一點、但被擋住的地方也算到了
  constructor({ townsfolk, say, sound, quality, exits = [] }) {
    Object.assign(this, { townsfolk, say, sound, quality, exits });
    this.offer = null; // { text, act }：畫面上那顆按鈕
    this.busy = null; // { pose, seconds, then }
    this.wayside = null; // 路邊小東西的小事，由 main.js 接上
    this.hasFoeNear = () => false; // 怪就在旁邊：不提坐下休息，按鍵還是坐得下。由 main.js 接上
    this.canSit = () => true; // 現在能不能坐下：正在打、站在水裡、橋上都不行。由 main.js 接上
    this.onSit = this.onFire = this.onLeaveFire = () => {}; // 坐下了；坐到、離開火堆旁（是哪一堆）
    this.now = {};
    this.queue = []; // 等一下才發生的事：{ after, run }
  }

  // 過 after 秒再做
  later(after, run) {
    this.queue.push({ after, run });
  }

  #runQueue(dt) {
    for (const thing of this.queue) thing.after -= dt;
    const due = this.queue.filter(({ after }) => after <= 0);
    this.queue = this.queue.filter(({ after }) => after > 0);
    for (const { run } of due) run();
  }

  // 做過的事。居民之後會提起
  get done() {
    return this.townsfolk.deeds;
  }

  get pose() {
    return this.busy?.pose ?? 'stand';
  }

  // 玩家手上或附近的燈在哪；沒有就是 null
  get lampAt() {
    return null;
  }

  // 手上提著、走不遠的東西：{ id, name }。重新整理還在手上；走去別段路就先放下
  get burden() {
    return null;
  }

  update(dt, player, now) {
    this.now = now;
    if (!this.player) {
      this.player = player;
      if (!this.hasSword) this.#dress(); // 從別段路空著手走過來
    }
    if (this.busy) {
      this.busy.seconds -= dt;
      if (this.busy.seconds <= 0 || player.speed > 1 || (player.seat && player.wantsToMove)) {
        const { then } = this.busy;
        const isFinished = this.busy.seconds <= 0;
        player.seat = null;
        this.busy = null;
        if (isFinished) then();
      }
    }
    this.#rest(player);
    this.#runQueue(dt);
    this.onFrame(dt, player, now);
    this.#walkThroughGate(player);
    this.offer = this.busy
      ? null
      : (this.findOffer(player, now) ??
        this.#offerFire(player) ??
        this.#offerTalk() ??
        this.#offerExit(player) ??
        this.wayside?.offer(player, this) ??
        this.#offerSeat(player) ??
        this.#offerNap(player) ??
        this.#offerRest(player) ??
        null);
  }

  onFrame() {}

  // 玩家身上有沒有劍。自己的賣掉了，跟架子借的（legs/marsh/deeds.js）也算。沒有的時候記在 done 裡，走到別段路也還是沒有
  get hasSword() {
    return !this.done.has('no-sword') && (this.wields !== NO_SWORD || this.done.has('borrowed'));
  }

  // 是哪一把（people/swords.js），外殼說了才知道；一說就換
  wield(code) {
    if (code === this.wields) return;
    const isNew = Boolean(this.wields) && Boolean(code) && code !== NO_SWORD; // 本來就知道拿著什麼，現在換了
    this.wields = code;
    if (code !== NO_SWORD) this.player.figure.wield(swordNamed(code));
    if (isNew) this.onNewSword?.(code);
    this.#dress();
  }

  setSword(isWorn) {
    if (isWorn) this.done.delete('no-sword');
    else this.done.add('no-sword');
    this.#dress();
  }

  #dress() {
    this.player.figure.wearSword(this.hasSword);
  }

  findOffer() {
    return null;
  }

  act() {
    this.offer?.act();
  }

  // about：剛做完的那件事，讓他說到它
  talk(about) {
    this.townsfolk.talkToNearest(this.now, about);
  }

  // 由旁邊的人說；他現在不在（回家了、去做別的事），就用旁白
  sayBy(id, line, otherwise, seconds = 5) {
    const person = this.townsfolk.people.find(({ info }) => info.id === id);
    const isHere = !person.isHome && distance(person, this.player) < HEARD_WITHIN;
    if (isHere) this.say(person.info.name, line, seconds);
    else if (otherwise) this.say('', otherwise, seconds);
  }

  // 做一件要花幾秒的事；中途走開就不算。seat：大概坐在哪裡、面向哪 { x, y, heading }；
  // 真正的座位跟旁邊的家具要，沒有椅子就坐在地上
  doFor(pose, seconds, then, seat = null) {
    this.busy = { pose, seconds, then };
    this.player.seat = seat && !seat.sits ? this.#sitDown(seat) : seat;
  }

  #sitDown(spot) {
    const isTaken = ({ x, y }) => this.townsfolk.people.some(person => !person.isHome && distance(person, { x, y }) < 0.4);
    const seat = spot.onGround || spot.lift ? null : seatNear(spot, { isTaken });
    if (seat) return { x: seat.x, y: seat.y, heading: seat.heading, sits: { height: seat.height } };
    return spot.lift ? spot : { ...spot, onGround: true };
  }

  // ---- 坐下休息：地上、長凳、火堆旁。一推搖桿就起來（上面的 update）

  get isResting() {
    return Boolean(this.busy?.rests);
  }

  // seat：坐哪裡；沒說就坐在原地。真的坐下了才回傳 true
  sit(seat = null) {
    const { player } = this;
    if (!player || player.seat || this.busy || player.isDown || player.wantsToMove || !this.canSit()) return false;
    this.doFor('sit', Infinity, () => {}, seat ?? { x: player.x, y: player.y, heading: player.heading, onGround: true });
    this.busy.rests = true;
    this.offer = null;
    this.onSit();
    return true;
  }

  stand() {
    if (this.isResting) this.busy = this.player.seat = null;
  }

  toggleSit() {
    if (this.isResting) this.stand();
    else this.sit();
  }

  #rest(player) {
    if (this.isResting && (player.isDown || (player.secondsSinceHurt < 0.3 && !(player.truceFor > 0)))) this.stand(); // 有東西打過來。剛從地上坐起來的不算
    const fire = this.isResting ? player.fire : null;
    if (fire && fire !== this.fire) this.onFire(fire);
    if (!fire && this.fire) this.onLeaveFire(this.fire);
    this.fire = fire;
  }

  // 圓木空著就坐圓木，不然坐在火旁邊的地上，面向火
  #offerFire(player) {
    const fire = player.speed < 0.6 ? fireNear(player, FIRE_WITHIN) : null;
    if (!fire || !this.canSit()) return null;
    return {
      text: '坐在火堆旁',
      act: () => {
        const isTaken = ({ x, y }) => this.townsfolk.people.some(person => !person.isHome && distance(person, { x, y }) < 0.55);
        const log = seatNear({ x: player.x, y: player.y, heading: Math.atan2(fire.y - player.y, fire.x - player.x) }, { within: 2.2, isTaken }); // 兩邊都能坐的，臉朝火
        if (log && distance(log, fire) < 3 + (fire.wide ?? 0)) return this.sit({ x: log.x, y: log.y, heading: log.heading });
        const away = distance(player, fire) || 1;
        const at = { x: fire.x + ((player.x - fire.x) / away) * SITS_FROM, y: fire.y + ((player.y - fire.y) / away) * SITS_FROM };
        return this.sit({ ...at, heading: Math.atan2(fire.y - at.y, fire.x - at.x), onGround: true });
      },
    };
  }

  // 血少了，在野外站著：可以坐下。不用等人記得有這個鍵
  #offerRest(player) {
    if (player.speed > 0.4 || player.inTown || player.isDown || player.isDrinking || player.life >= MENDS.ground.most || player.seat || !this.canSit() || this.hasFoeNear() || fireNear(player, FIRE_AHEAD)) return null;
    return { text: '坐下休息', rests: true, act: () => this.sit() };
  }

  // 空著的長凳、椅子都可以坐。別的事排在前面
  #offerSeat(player) {
    if (player.speed > 0.4) return null;
    const isTaken = ({ x, y }) => this.townsfolk.people.some(person => !person.isHome && distance(person, { x, y }) < 0.55);
    const seat = seatNear({ x: player.x, y: player.y }, { within: 1.2, isTaken });
    return seat && { text: '坐一下', act: () => this.sit({ x: seat.x, y: seat.y, heading: seat.heading }) };
  }

  // 好天氣的那一天，在安全的草地上可以躺下來
  #offerNap(player) {
    const { season, hour, isRaining } = this.now;
    if (!season?.isFine || isRaining || hour < 8.5 || hour > 16.5 || !player.isSafe || this.done.has('nap')) return null;
    if (
      player.speed > 0.4 ||
      distanceToRoad(player.x, player.y) < 3.4 ||
      isBuiltOn(player.x, player.y, 1) ||
      isOnDeck(player.x, player.y)
    )
      return null;
    return {
      text: '躺下來',
      act: () => {
        this.say('', '風剛好。草也剛好。', 4.5);
        this.doFor('nap', 18, () => {
          this.done.add('nap');
          this.say('', '醒來的時候，身上多了一條毯子。', 6);
        });
      },
    };
  }

  #offerTalk() {
    const { nearest } = this.townsfolk;
    return nearest && !nearest.info.keepsFire && { text: `跟${nearest.info.name}說話`, act: () => this.talk(), person: nearest };
  }

  // 背對著城門站在門口：他是要出去的，不必問他要不要進去
  #looksAwayFrom(spot, player) {
    const inward = Math.atan2(-spot.ty, -spot.tx);
    return Math.cos(player.heading - inward) < 0 && this.#depthIn(spot, player) < 1.5;
  }
  // 走進門洞幾公尺了；不在門洞裡是負的
  #depthIn(spot, player) {
    const [dx, dy] = [player.x - spot.x, player.y - spot.y];
    return Math.abs(dx * spot.ty - dy * spot.tx) < GATE_HALF_WIDTH ? -(dx * spot.tx + dy * spot.ty) : -1;
  }
  // 走進城門就是進城，不必按
  #walkThroughGate(player) {
    const exit = this.exits.find(({ isGate, spot }) => isGate && this.#depthIn(spot, player) > GATE_DEPTH && this.#depthIn(spot, player) < GATE_DEPTH + 30);
    if (!exit) this.isInGate = false; // 還有話沒聽完，走不成的，退出來再進去一次就好
    if (!exit || this.isInGate || !(player.speed > 0.4) || player.seat || this.busy) return;
    this.isInGate = true;
    exit.go();
  }

  #offerExit(player) {
    const exit = this.exits.find(({ spot, reach, isAt, isGate }) => (distance(player, spot) < reach && !(isGate && this.#looksAwayFrom(spot, player))) || isAt?.(player));
    return exit && { text: this.burden ? `放下${this.burden.name}，${exit.text}` : exit.text, act: () => exit.go() };
  }
}
