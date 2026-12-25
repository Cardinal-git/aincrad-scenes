// 這段路通往哪裡、還有多遠、怎麼走。外殼說得出小地圖要放哪裡時，由 small-hud.js 畫；舊的外殼就畫在上方那一行。
// 外殼的選單可以收起它。
// 只說這段路的兩頭；中間有些地方要走到才知道，不先講出來。
import { distance, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, STOPS, pointOnRoad } from '../terrain/land.js';

const THERE = 45; // 走到頭了
const LOOKS_AHEAD = 24;
const OFF_ROAD = 24; // 離路這麼遠，先指回路上
const TURNS_BACK = 60; // 往回走這麼遠，就當作要回去
const EVERY = 0.25; // 秒
const PATH_AHEAD = 170; // 小地圖上，路線畫到前面這麼遠
const PATH_STEP = 8;

export const farText = metres => (metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} 公尺` : `${(metres / 1000).toFixed(1)} 公里`);

// 往哪一頭走：1 是路的尾端，-1 是起點
export class Direction {
  constructor(along, sign = 1) {
    Object.assign(this, { sign, furthest: along });
  }

  update(along) {
    if ((along - this.furthest) * this.sign > 0) this.furthest = along;
    else if ((this.furthest - along) * this.sign > TURNS_BACK) Object.assign(this, { sign: -this.sign, furthest: along });
    return this.sign;
  }
}

export class Guide {
  constructor({ player, exits, done, comesFromEnd }) {
    Object.assign(this, { player, exits, done });
    this.isWanted = false;
    this.wait = 0;
    this.direction = new Direction(player.along, comesFromEnd ? -1 : 1);
    this.line = document.createElement('p');
    this.line.id = 'guide';
    this.line.hidden = true;
    this.arrow = document.createElement('i');
    this.arrow.setAttribute('aria-hidden', 'true');
    this.text = document.createElement('span');
    this.line.append(this.arrow, this.text);
    document.body.append(this.line);
  }

  // 現在該說什麼、指哪裡；沒有就是 null
  #aim() {
    const { player } = this;
    const sign = this.direction.update(player.along);
    const end = sign > 0 ? STOPS.at(-1) : STOPS[0];
    const left = sign > 0 ? ROAD_LENGTH - player.along : player.along;
    if (left > THERE) {
      if (!end.name) return null;
      const at = player.offRoad > OFF_ROAD ? player.along : Math.min(ROAD_LENGTH, Math.max(0, player.along + sign * LOOKS_AHEAD));
      return { name: `到${end.name}`, far: farText(left), spot: pointOnRoad(at), path: this.#pathAlong(sign, sign > 0 ? ROAD_LENGTH : 0) };
    }
    const onward = this.exits.find(exit => exit.isOnward?.(this.done, player));
    if (sign < 0 || !onward || distance(onward.spot, player) < onward.reach) return null;
    return { name: onward.text, far: farText(distance(onward.spot, player)), spot: onward.spot, path: [onward.spot], exit: onward.spot };
  }

  // 沿著路往前的幾個點；離開路的人先走回路上
  #pathAlong(sign, last) {
    const path = [];
    const { along } = this.player;
    for (let ahead = this.player.offRoad > PATH_STEP ? 0 : PATH_STEP; ahead <= PATH_AHEAD; ahead += PATH_STEP) {
      const at = along + sign * ahead;
      path.push(pointOnRoad(sign > 0 ? Math.min(last, at) : Math.max(last, at)));
      if (sign > 0 ? at >= last : at <= last) break;
    }
    return path;
  }

  // 給小地圖：現在要去哪裡。不想看，或沒有就是 null
  get now() {
    return this.isWanted && this.aim ? { ...this.aim, turn: this.turn } : null;
  }

  // isCovered：說話、暫停、看作者頁的時候收起來
  update(dt, yaw, isCovered) {
    this.wait -= dt;
    if (!this.isWanted || isCovered) {
      if (!this.line.hidden) this.line.hidden = true;
      this.wait = 0;
      return;
    }
    if (this.wait <= 0) {
      this.wait = EVERY;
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
