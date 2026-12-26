// 打鬥的按鍵和鈕。鍵盤、滑鼠和第 28 層同一套：左鍵攻擊、空白鍵閃避、1 2 3 或 Q E F 是三招、右鍵是第一招、側鍵是第二、三招。
// E、F 旁邊有人或有事可做時先做那件事，也和第 28 層一樣。拖曳是轉鏡頭：動了就不算攻擊。
// 出處：按鍵照第 28 層的 main.js，劍與閃避的圖照它的 touch.js（@clktease，MIT）；三招的名字、顏色和圖照第 1 層主城的 palette.js（@waterdolphinkiller，MIT）。
import { MOVES, SKILLS } from './moves.js';

const MOVED = 6; // 像素。移了這麼多就是在轉鏡頭
const CLICK = 300; // 毫秒
const KEYS = { Space: 'dodge', Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2, KeyQ: 0, KeyF: 2 };
const SIDE_BUTTONS = { 3: 1, 4: 2 };

const svg = (path, more = '') =>
  `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${more}<path d="${path}"/></svg>`;
const SWORD = svg('M11 23 17 29M8 32 14 26M7 33l2 2', '<path d="M14 26 13 21 30 5 35 5 35 10 19 27Z" fill="currentColor" fill-opacity=".3"/>');
const STEP = svg('M20 9 31 20 20 31M10 9 21 20 10 31M3 14h4M2 20h7M3 26h4');
const glyph = roll =>
  `<svg viewBox="0 0 40 40" aria-hidden="true"><g transform="rotate(${roll} 20 20)" fill="currentColor"><path d="M2 23 Q16 10 38 20 Q22 16 2 23Z"/><path d="M6 25 Q22 21 35 21 Q17 25 6 25Z" opacity=".72"/><path d="M28 9 29 14 34 15 29 16 28 21 27 16 22 15 27 14Z" fill="white"/></g></svg>`;

// 冷卻的圈每變一次，瀏覽器就要重畫那顆鈕，手機上比一格的打鬥還貴。所以分成十六格走，
// 普通攻擊（不到半秒，本來就不畫圈）只說可不可以按
const TICKS = 16;
const inTicks = ({ left, of, lit }) => ({ left: Math.ceil((left / of) * TICKS) * (of / TICKS), of, lit });

// 用手指玩：交給 play/thumbs.js
export const touchButtons = fight => ({
  main: { label: '攻擊', icon: SWORD, repeat: true, act: () => fight.do('basic'), state: () => ({}) },
  acts: [
    { label: '閃避', icon: STEP, act: () => fight.do('dodge'), state: () => inTicks(fight.stateOf('dodge')) },
    ...SKILLS.map(id => ({ label: MOVES[id].name, icon: glyph(MOVES[id].roll), accent: MOVES[id].tint, act: () => fight.do(id), state: () => inTicks(fight.stateOf(id)) })),
  ],
});

// 鍵盤和滑鼠，加上下面那一排
export class SkillRow {
  constructor({ fight, canvas, isBlocked }) {
    this.fight = fight;
    this.row = document.querySelector('#skills');
    this.hint = document.createElement('p'); // 攻擊和閃避沒有鈕，沒做過的人要有人說一聲
    this.hint.textContent = '左鍵攻擊　空白鍵閃避';
    this.row.append(this.hint);
    this.buttons = SKILLS.map(id => this.#makeButton(id));
    const press = what => !isBlocked() && fight.press(what);
    addEventListener('keydown', event => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !Object.hasOwn(KEYS, event.code)) return;
      if (event.target.closest?.('button, a, input, dialog')) return; // 焦點在鈕上：按的是那顆鈕
      if (event.code === 'Space') event.preventDefault();
      press(KEYS[event.code]);
    });
    this.#listenToMouse(canvas, press, isBlocked);
    addEventListener('blur', () => fight.forget());
    document.addEventListener('visibilitychange', () => fight.forget());
  }

  #makeButton(id) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.setProperty('--accent', MOVES[id].tint);
    button.setAttribute('aria-label', MOVES[id].name);
    button.innerHTML = `${glyph(MOVES[id].roll)}<kbd>${id + 1} ${'QEF'[id]}</kbd><span>${MOVES[id].name}</span>`;
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      this.fight.press(id);
    });
    button.addEventListener('click', event => event.detail === 0 && this.fight.press(id));
    this.row.append(button);
    return button;
  }

  // 點一下打一下；野豬在旁邊時，按著不動會連續揮，之後再拖就是邊打邊轉
  #listenToMouse(canvas, press, isBlocked) {
    const { fight } = this;
    let down = null;
    const let_go = () => {
      clearTimeout(down?.timer);
      down = null;
      fight.held = false;
    };
    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || isBlocked()) return;
      down = { x: event.clientX, y: event.clientY, at: event.timeStamp, timer: setTimeout(() => (fight.held = fight.isOn), CLICK) };
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) let_go(); // 在別的地方放開了，沒有人告訴我們
      if (!down || fight.held || Math.hypot(event.clientX - down.x, event.clientY - down.y) < MOVED) return;
      let_go();
    });
    canvas.addEventListener('pointerup', event => {
      const isClick = down && event.button === 0 && event.timeStamp - down.at < CLICK;
      if (event.button === 0) let_go();
      if (isClick) press('basic');
    });
    for (const kind of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(kind, let_go);
    addEventListener('blur', let_go);
    document.addEventListener('visibilitychange', let_go);
    addEventListener('mouseup', event => event.button === 0 && let_go());
    // 右鍵和側鍵要聽 mouse 事件：按著左鍵轉鏡頭時再按別的鍵，不會有 pointerdown
    let right = null;
    canvas.addEventListener('mousedown', event => {
      if (event.button === 2) right = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      if (!Object.hasOwn(SIDE_BUTTONS, event.button)) return;
      event.preventDefault();
      press(SIDE_BUTTONS[event.button]);
    });
    addEventListener('mouseup', event => {
      if (Object.hasOwn(SIDE_BUTTONS, event.button)) event.preventDefault(); // 不讓側鍵變成上一頁、下一頁
      if (event.button !== 2 || !right) return;
      const isClick = Math.hypot(event.clientX - right.x, event.clientY - right.y) < MOVED && event.timeStamp - right.at < CLICK;
      right = null;
      if (isClick) press(0);
    });
  }

  update(isShown) {
    if (this.row.hidden === isShown) this.row.hidden = !isShown;
    if (!isShown) return;
    const { knowsSkills, isLearning, done } = this.fight;
    const knows = isLearning || (done.has('basic') && done.has('dodge'));
    if (this.hint.hidden !== knows) this.hint.hidden = knows;
    this.buttons.forEach((button, id) => {
      if (button.hidden === knowsSkills) button.hidden = !knowsSkills;
      const { left, of, lit } = this.fight.stateOf(id);
      const share = Math.round((1 - left / of) * TICKS) / TICKS;
      if (button.share !== share) button.style.setProperty('--ready', `${(button.share = share) * 100}%`);
      if (button.isLit !== lit) button.classList.toggle('lit', (button.isLit = lit));
      if (button.isResting !== left > 0) button.classList.toggle('rests', (button.isResting = left > 0));
    });
  }
}
