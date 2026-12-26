// 走路時畫面左上角：小地圖、在哪一段路、接下來去哪裡、血量，和目的地上方的菱形。
// 外殼說要哪幾樣、放在哪裡（它知道選單鈕、瀏海與教學在哪），這裡照著畫；說話時外殼會說「現在不要」。
// 樣子照第 28 層的 seed-hud.js（@clktease 的樓層）。舊的外殼不說這件事，就照舊只有上方那一行（guide.js）。
import { LEGS, LEG_ID } from '../legs/current.js';
import { shownLife } from '../fight/moves.js';
import { createLifeMarks } from '../play/life-bar.js';
import { distance } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { huntersIn } from './hunters.js';
import { SmallMap } from './small-map.js';

const FADES_AFTER = 1.4; // 補滿之後再留幾秒才淡出
const HALF = 50;
const LOW = 25;
const MARKED_WITHIN = 140; // 離目的地這麼近，菱形才浮在上面
const MARK_HEIGHT = 3.4;
const NOWHERE = []; // 沒有路線。每次都是同一個，地圖才知道沒有變

// 血條現在要不要看得到。isLite：精簡時剩一半以下才出現
export const needsLife = (life, isLite) => life < 100 && (!isLite || life <= HALF);

const make = (tag, props = {}, ...kids) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...kids);
  return element;
};
// 變了才寫：量版面、改樣式都要錢
const was = new Map();
function put(element, name, value, write = () => (element[name] = value)) {
  const before = was.get(element) ?? was.set(element, {}).get(element);
  if (before[name] === value) return;
  before[name] = value;
  write();
}

export class SmallHud {
  constructor({ player, townsfolk, fauna, stage, exits, guide }) {
    Object.assign(this, { player, townsfolk, fauna, stage, exits, guide });
    const canvas = make('canvas', { id: 'seed-map' });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '小地圖');
    this.canvas = canvas;
    this.place = make('p', { className: 'place', textContent: `第 1 層　${LEGS[LEG_ID]}` });
    this.text = make('span', { className: 'said' });
    this.arrow = make('i');
    this.far = make('b');
    this.way = make('span', { className: 'way' }, this.arrow, this.far);
    this.way.setAttribute('aria-hidden', 'true');
    this.goal = make('p', { className: 'goal' }, this.text, this.way);
    this.fill = make('i');
    this.lifeMarks = createLifeMarks();
    this.number = make('b');
    this.life = make('p', { className: 'life' }, make('span', { className: 'sign', textContent: '＋' }), make('span', { className: 'bar' }, ...this.lifeMarks.marks, this.fill), this.number);
    this.words = make('div', { id: 'seed-words' }, this.place, this.goal, this.life);
    this.box = make('div', { id: 'seed-hud', hidden: true }, canvas, this.words);
    this.mark = make('div', { id: 'seed-mark' });
    this.mark.setAttribute('aria-hidden', 'true');
    this.mark.append(diamond());
    document.body.append(this.mark, this.box);
    this.map = new SmallMap(canvas, stage.places);
    this.fullFor = 0;
    this.told = null;
    document.fonts?.load('16px "Seed Hud"', '北').then(() => this.map.again(), () => {});
  }

  // 外殼說的：{ lite, map: { x, y, size } 或 null, words: { x, y, w, h } 或 null, goal, life, safe, said }。said：外殼在上方說的那一句，下緣在幾 px；沒在說、舊的外殼都沒有
  tell(told) {
    this.told = told;
    const { map, words, safe, said = 0 } = told;
    document.body.classList.add('has-hud'); // 上方那一行、下面的血條從此不出現
    const { style } = document.body;
    for (const side of ['top', 'right', 'bottom', 'left']) style.setProperty(`--safe-${side}`, `${safe?.[side] ?? 0}px`);
    // 地名排在那一句下面。那一句先收掉時，地名還在畫面上就留在原地，不往上跳
    if (said || !document.querySelector?.('#where')?.classList.contains('on')) style.setProperty('--said-end', `${said}px`);
    if (!words) return;
    Object.assign(this.words.style, { left: `${words.x}px`, top: `${words.y}px`, maxWidth: `${words.w}px` });
    this.words.classList.toggle('narrow', words.w < 230);
    if (map) Object.assign(this.canvas.style, { left: `${map.x}px`, top: `${map.y}px`, width: `${map.size}px`, height: `${map.size}px` });
    style.setProperty('--hud-end', `${Math.max(words.y + words.h, map ? map.y + map.size : 0)}px`);
  }

  // isCovered：說話、暫停、看作者頁的時候收起來。present：可以打字說話的人（代號）
  update(dt, { yaw, isCovered, present }) {
    const { told, player, guide } = this;
    if (!told) return;
    const isShown = Boolean(told.words) && !isCovered;
    put(this.box, 'hidden', !isShown);
    if (!isShown) {
      put(this.mark, 'isOn', false, () => this.mark.classList.remove('on'));
      return;
    }
    const aim = told.goal ? guide.now : null;
    put(this.canvas, 'hidden', !told.map);
    if (told.map) {
      this.map.update(dt, {
        size: told.map.size,
        player,
        yaw,
        goal: aim?.spot ?? null,
        path: aim?.path ?? NOWHERE,
        people: this.townsfolk.people.filter(person => present.has(person.info.id) && !person.isHome && !person.isOff),
        exits: this.exits.map(({ spot }) => spot),
        hunters: player.isDown ? [] : huntersIn(this.fauna),
        night: this.stage.atmosphere.light.night,
      });
    }
    put(this.place, 'hidden', !told.goal && !told.map);
    put(this.goal, 'hidden', !aim);
    if (aim) {
      put(this.text, 'textContent', aim.name);
      put(this.far, 'textContent', aim.far);
      put(this.way, 'hidden', !aim.far);
      put(this.arrow, 'turn', aim.turn, () => (this.arrow.style.transform = `rotate(${aim.turn}deg)`));
    }
    this.#showLife(dt);
    this.#showMark(aim);
  }

  #showLife(dt) {
    const { life, told, player } = this;
    const needs = needsLife(player.life, told.lite);
    this.fullFor = needs ? 0 : this.fullFor + dt;
    const isOn = told.life && (needs || (life.classList.contains('on') && this.fullFor < FADES_AFTER));
    put(life, 'isOn', isOn, () => {
      life.classList.toggle('on', isOn);
      this.words.classList.toggle('hurt', isOn);
    });
    if (!isOn) return;
    this.lifeMarks.show(life, player);
    const share = Math.max(0, Math.min(1, player.life / 100)).toFixed(3);
    put(this.fill, 'share', share, () => (this.fill.style.transform = `scaleX(${share})`));
    put(this.number, 'textContent', String(shownLife(player.life)));
    const level = player.life <= LOW ? 'low' : player.life <= HALF ? 'half' : '';
    put(life, 'level', level, () => {
      life.dataset.level = level;
      life.firstChild.textContent = level === 'low' ? '！' : '＋';
    });
  }

  // 目的地已經不遠的時候，在它上方浮一個菱形。和小地圖、箭頭指的是同一個地方
  #showMark(aim) {
    const { mark, player, stage } = this;
    const spot = aim?.spot;
    let at = null;
    if (spot && distance(spot, player) < MARKED_WITHIN) {
      const { camera } = stage;
      this.point ??= camera.position.clone();
      const point = this.point.set(spot.x, groundHeight(spot.x, spot.y) + MARK_HEIGHT, -spot.y).project(camera);
      const [x, y] = [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
      const { x: left, y: top, w, h } = this.told.words;
      const isUnderWords = x < left + w && y < top + h;
      if (point.z < 1 && x > 20 && x < innerWidth - 20 && y > 40 && y < innerHeight - 40 && !isUnderWords) at = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    if (at) mark.style.transform = at;
    put(mark, 'isOn', Boolean(at), () => mark.classList.toggle('on', Boolean(at)));
  }
}

function diamond() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-14 -17 28 34');
  for (const d of ['M0-13 10 0 0 13-10 0Z', 'M0-13 10 0 0 13-10 0Z', 'M0-4.5 3.5 0 0 4.5-3.5 0Z']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
