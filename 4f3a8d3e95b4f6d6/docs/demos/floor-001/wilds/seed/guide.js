// 這段路通往哪裡、在哪個方向、還有多遠。外殼說得出小地圖要放哪裡時，由 small-hud.js 畫；舊的外殼就畫在上方那一行。
// 外殼的選單可以收起它。
// 只說這段路的兩頭；中間有些地方要走到才知道，不先講出來。
//
// 名字、箭頭、公尺數、小地圖的菱形、畫面裡的浮標，說的都是同一個地方：目的地真正的位置。怎麼走只由小地圖的紅線說。
// 目的地決定了就不動。不走路、直直切過彎道是正常的玩法：離玩家最近的那段路會一跳幾百公尺，所以不能拿它來決定要去哪裡。
import { distance, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, STOPS, nearestOnRoad, pointOnRoad } from '../terrain/land.js';

const THERE = 15; // 走到了
const BESIDE = 45; // 沒走到正中間，從旁邊這麼近的地方經過……
const PASSED = 10; // ……又走遠了幾公尺，也算到了
const TURNS_BACK = 60; // 實際往回走了這麼多公尺，才當作要回去
const LINGERS = 120; // 到了以後在附近逛，不算回頭
const HEADS_STRAIGHT = 0.95; // 走一公尺，直線近了這麼多：正對著目的地走
const COMES_NEARER = 0.3; // 「往回走」的那一段，平均走一公尺直線也近了這麼多：還在接近目的地……
const MAKES_SURE = 90; // ……就看滿這麼多公尺再換……
const KEEPS_BESIDE = 4; // ……這中間離路的遠近變了這麼多公尺，是斜斜切過路，不是沿著路回頭
const LEAP = 12; // 四分之一秒走不了這麼遠：醒來、被送到別處，不算走的
const EVERY = 0.25; // 秒
const ON_ROAD = 10; // 離路這麼近，紅線就從腳邊接起
const FOLLOWS = 25; // 在路旁邊這麼近走，也算沿著路
const REACHES = 70; // 離路這麼遠，紅線就不畫了
const OFF_ROAD_COSTS = 1.5; // 離路走一公尺，抵路上幾公尺：接到前面一點的路，不叫人先退回去
const PATH_AHEAD = 170; // 小地圖上，路線畫到前面這麼遠
const PATH_STEP = 8;
const DETOUR = 200; // 沿路走會離目的地愈來愈遠，遠到這麼多：這段路是繞著走的

export const farText = metres => (metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} 公尺` : `${(metres / 1000).toFixed(1)} 公里`);

// 路的一頭：名字、真正的位置
class End {
  constructor(stop, sign) {
    Object.assign(this, { sign, name: stop.name, along: stop.along, spot: pointOnRoad(stop.along) });
    this.winds = this.#windsAround();
  }

  // 沿著路走過去，直線距離會不會先變大很多。只有外緣環路是這樣：直線要穿過整座城
  #windsAround() {
    let [nearest, most] = [Infinity, 0];
    for (let gone = 0; gone <= ROAD_LENGTH; gone += 20) {
      const away = distance(pointOnRoad(this.sign > 0 ? gone : ROAD_LENGTH - gone), this.spot);
      nearest = Math.min(nearest, away);
      most = Math.max(most, away - nearest);
    }
    return most > DETOUR;
  }
}

// 要往哪一頭走。決定了就不變，真的往回走才換。
// heads：一開始往哪裡，「end」尾端、「start」起點；後面加「-there」是已經到了，再加「-幾公尺」是那時說的公尺數（繞著走的路才有）。
// 斷畫、重新整理時照原樣記在網址裡，回來接著說同一件事
export class Direction {
  // entry：從哪裡進來就往哪裡；heads 沒有、或看不懂（網址是人改得到的）時用它
  constructor(player, heads, entry = 'end') {
    const [, side, there, left] = [heads, entry, 'end'].map(said => /^(start|end)(-there)?(?:-(\d{1,5}))?$/.exec(said ?? '')).find(Boolean);
    const [start, end] = [new End(STOPS[0], -1), new End(STOPS.at(-1), 1)];
    [this.to, this.from] = side === 'start' ? [start, end] : [end, start];
    this.#begin(player, Boolean(there));
    if (left && this.to.winds) this.left = Math.max(this.was.to, Math.min(ROAD_LENGTH, Number(left)));
  }

  get heads() {
    return `${this.to.sign > 0 ? 'end' : 'start'}${this.isThere ? '-there' : ''}${this.to.winds ? `-${Math.round(this.left)}` : ''}`;
  }

  #begin(player, isThere = false) {
    this.isThere = isThere;
    this.was = this.#look(player);
    this.#forgetBack(this.was);
    this.closest = this.was.to;
    this.left = this.#remaining(this.was);
  }

  // back：往回走了幾公尺，再往前走就扣回來。since：從哪裡開始往回走的：那時離目的地多遠，之後一共走了幾公尺，離路最近、最遠各多少
  #forgetBack(now) {
    this.back = 0;
    this.since = { to: now.to, walked: 0, closest: now.offRoad, farthest: now.offRoad };
  }

  #look(player) {
    const { x, y, along, offRoad } = player;
    return { x, y, along, offRoad, to: distance(this.to.spot, player), from: distance(this.from.spot, player) };
  }

  // 還有多遠：平常是直線距離。繞著走的路用沿路的距離
  #remaining({ to, along }) {
    return this.to.winds ? Math.max(to, Math.abs(this.to.along - along)) : to;
  }

  update(player) {
    const { was } = this;
    const now = this.#look(player);
    const moved = distance(now, was);
    if (!moved) return this;
    this.was = now;
    this.closest = Math.min(this.closest, now.to);
    if (now.to < THERE || (this.closest < BESIDE && now.to > this.closest + PASSED)) this.isThere = true;
    if (moved > LEAP) {
      this.left = this.#remaining(now);
      return this;
    }
    const nearer = was.to - now.to; // 直線近了多少
    const along = (now.along - was.along) * this.to.sign;
    // 切過彎時，離人最近的路會一下跳很遠，那種不算沿著路走
    const follows = was.offRoad < FOLLOWS && now.offRoad < FOLLOWS && Math.abs(along) < moved * 1.5 + 1;
    let ahead; // 這一步往前走了幾公尺；往回是負的
    if (nearer > moved * HEADS_STRAIGHT) ahead = follows && along < 0 ? 0 : moved;
    else if (follows) ahead = along;
    else ahead = nearer >= 0 ? nearer : -Math.min(-nearer, Math.max(0, was.from - now.from));
    const { since } = this;
    since.walked += moved;
    since.closest = Math.min(since.closest, now.offRoad);
    since.farthest = Math.max(since.farthest, now.offRoad);
    this.back = Math.min(MAKES_SURE, this.back - ahead);
    const isNearing = since.to - now.to > since.walked * COMES_NEARER;
    if (this.back <= 0 || (isNearing && this.back >= TURNS_BACK && since.farthest - since.closest > KEEPS_BESIDE)) this.#forgetBack(now);
    if (ahead < 0 && this.back >= (isNearing ? MAKES_SURE : TURNS_BACK) && !(this.isThere && now.to < LINGERS)) {
      [this.to, this.from] = [this.from, this.to];
      this.#begin(player);
    } else this.left = this.#countDown(now, was, ahead, follows);
    return this;
  }

  // 說出來的公尺數。繞著走的路：抄近路就少一截；沿路的距離比剛才說的還遠時（剛切過彎），照走了多少慢慢減，不往上跳
  #countDown(now, was, ahead, follows) {
    const whole = this.#remaining(now);
    if (!this.to.winds || whole <= this.left) return whole;
    return Math.max(now.to, follows || ahead <= 0 ? this.left - ahead : this.left * (now.to / was.to));
  }
}

export class Guide {
  // heads、entry：往哪一頭走，見 Direction
  constructor({ player, exits, done, heads, entry }) {
    Object.assign(this, { player, exits, done });
    this.isWanted = false;
    this.wait = 0;
    this.direction = new Direction(player, heads, entry);
    this.road = []; // 每隔幾公尺一點，離開路時找從哪裡接回去
    for (let along = 0; along <= ROAD_LENGTH; along += PATH_STEP) this.road.push(pointOnRoad(along));
    this.line = document.createElement('p');
    this.line.id = 'guide';
    this.line.hidden = true;
    this.arrow = document.createElement('i');
    this.arrow.setAttribute('aria-hidden', 'true');
    this.text = document.createElement('span');
    this.line.append(this.arrow, this.text);
    document.body.append(this.line);
  }

  // 現在該說什麼：名字、多遠、真正的位置、怎麼走。沒有就是 null
  #aim() {
    const { player } = this;
    const { to, isThere, left } = this.direction;
    if (!isThere) return to.name ? { name: to.name.startsWith('回到') ? to.name : `到${to.name}`, far: farText(left), spot: to.spot, path: this.#pathTo(to.along) } : null;
    // 走到尾端了：接著往下一段路的出口。沒有出口、或人已經站在那裡，就不說
    const onward = to.sign > 0 && this.exits.find(exit => exit.isOnward?.(this.done, player));
    if (!onward || distance(onward.spot, player) < onward.reach) return null;
    return { name: onward.text, far: farText(distance(onward.spot, player)), spot: onward.spot, path: this.#pathTo(nearestOnRoad(onward.spot.x, onward.spot.y).along) };
  }

  // 紅線：從玩家接上路，沿路往目的地。目的地不在路上，就走到離它最近的路口為止。人沒動就還是原來那一條，地圖不必重畫
  #pathTo(last) {
    const { player, drawn } = this;
    if (drawn?.last === last && drawn.x === player.x && drawn.y === player.y) return drawn.path;
    const path = this.#follow(last);
    this.drawn = { last, x: player.x, y: player.y, path };
    return path;
  }

  #follow(last) {
    const { player } = this;
    const from = player.offRoad < ON_ROAD ? player.along : this.#joinsAt(last);
    if (from === null) return [];
    const sign = Math.sign(last - from) || 1;
    const path = [];
    for (let ahead = player.offRoad < ON_ROAD ? PATH_STEP : 0; ahead <= PATH_AHEAD; ahead += PATH_STEP) {
      const at = from + sign * Math.min(ahead, Math.abs(last - from));
      path.push(pointOnRoad(at));
      if (at === last) break;
    }
    return path;
  }

  // 離開路的人從哪裡接回去：附近的路裡，走過去再沿路走最省的那一點。附近沒有路就是 null
  #joinsAt(last) {
    const { player, road } = this;
    let best = null;
    let least = Infinity;
    for (let i = 0; i < road.length; i++) {
      const away = distance(road[i], player);
      const cost = away * OFF_ROAD_COSTS + Math.abs(last - i * PATH_STEP);
      if (away < REACHES && cost < least) [best, least] = [i * PATH_STEP, cost];
    }
    return best;
  }

  // 給小地圖：現在要去哪裡。不想看，或沒有就是 null
  get now() {
    return this.isWanted && this.aim ? { ...this.aim, turn: this.turn } : null;
  }

  // isCovered：說話、暫停、看作者頁的時候收起來。收著的時候照樣看人往哪裡走，再打開才不會說錯
  update(dt, yaw, isCovered) {
    this.wait -= dt;
    const isDue = this.wait <= 0;
    if (isDue) {
      this.direction.update(this.player);
      this.wait = EVERY;
    }
    if (!this.isWanted || isCovered) {
      if (!this.line.hidden) this.line.hidden = true;
      this.isHidden = true;
      return;
    }
    if (isDue || this.isHidden) {
      this.isHidden = false;
      this.aim = this.#aim();
      this.line.hidden = !this.aim;
      const text = this.aim && [this.aim.name, this.aim.far].filter(Boolean).join('　');
      if (text && this.text.textContent !== text) this.text.textContent = text;
    }
    if (!this.aim) return;
    const { spot } = this.aim;
    const turn = Math.round((-wrapAngle(Math.atan2(spot.y - this.player.y, spot.x - this.player.x) - yaw) * 180) / Math.PI / 5) * 5;
    if (turn === this.turn) return;
    this.turn = turn;
    this.arrow.style.transform = `rotate(${turn}deg)`;
  }
}
