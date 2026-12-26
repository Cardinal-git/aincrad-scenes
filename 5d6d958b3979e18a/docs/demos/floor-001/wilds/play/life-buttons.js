// 藥水和坐下的鍵與鈕。鍵盤：4 或 H 喝藥水，X 坐下、站起來。
// 手機：藥水在右手那一圈鈕的左上角；坐下在「設定」下面。鍵盤滑鼠：藥水在劍技那一排的右邊。
import { POTION } from './life-table.js';

const SIZE = 52; // 手機上藥水那顆多大
const DRINKS = new Set(['Digit4', 'Numpad4', 'KeyH']);
const TICKS = 20;
const BOTTLE = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 5h8v4h-1.5v6.2c5 1.8 8.5 6.3 8.5 11.3C31 32.7 26.2 36 20 36S9 32.7 9 26.5c0-5 3.5-9.5 8.5-11.3V9H16Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 25c3-2 5 1.5 8 .6s5-2.4 8-.6c.4 5.5-3.4 8.4-8 8.4S11.6 30.5 12 25Z" fill="#ff6f61"/></svg>';
const SITS = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="8" r="3.6" fill="currentColor"/><path d="M17 15v9.5l-7 5.5h10M18 24.5l11 1.5-6 5M18 17l6 5"/></svg>';

const make = (id, label, inside) => {
  const button = document.createElement('button');
  Object.assign(button, { id, type: 'button', hidden: true, innerHTML: inside });
  button.setAttribute('aria-label', label);
  return button;
};

export class LifeButtons {
  // thumbs：手機的拇指操作（play/thumbs.js），沒有就是鍵盤滑鼠；canPlay()：現在能不能走
  constructor({ potion, deeds, thumbs, canPlay }) {
    Object.assign(this, { potion, deeds, thumbs, was: {} });
    this.bottle = make('potion', '喝藥水', `${BOTTLE}<b></b>${thumbs ? '' : '<kbd>4 H</kbd>'}`);
    this.count = this.bottle.querySelector('b');
    document.body.append(this.bottle);
    this.#listen(this.bottle, () => this.drink());
    if (thumbs) {
      this.chair = make('sit', '坐下', SITS);
      document.querySelector('#dial').append(this.chair);
      this.#listen(this.chair, () => deeds.toggleSit());
    }
    addEventListener('keydown', event => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !canPlay()) return;
      if (event.target.closest?.('a, input, dialog')) return;
      if (DRINKS.has(event.code)) this.drink();
      else if (event.code === 'KeyX') deeds.toggleSit();
    });
  }

  #listen(button, act) {
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      act();
    });
    button.addEventListener('click', event => event.detail === 0 && act());
  }

  drink() {
    if (this.potion.drink()) return;
    this.bottle.classList.remove('no'); // 還不行：晃一下
    void this.bottle.offsetWidth;
    this.bottle.classList.add('no');
  }

  // 亮一下：可以喝了
  call() {
    this.bottle.classList.remove('calls');
    void this.bottle.offsetWidth;
    this.bottle.classList.add('calls');
  }

  #put(name, value, write) {
    if (this.was[name] !== value) write((this.was[name] = value));
  }

  // showsBottle、showsChair：現在用不用得到
  update({ showsBottle, showsChair }) {
    const { potion, bottle, chair } = this;
    this.#put('bottle', showsBottle, on => (bottle.hidden = !on));
    if (chair) {
      this.#put('chair', showsChair, on => (chair.hidden = !on));
      this.#put('sits', this.deeds.isResting, on => {
        chair.setAttribute('aria-pressed', on);
        chair.setAttribute('aria-label', on ? '站起來' : '坐下');
      });
    }
    if (!showsBottle) return;
    const { left, of, lit, off, waits } = potion.state;
    const share = lit ? potion.time / POTION.drinks : 1 - left / of;
    this.#put('left', potion.left, count => (this.count.textContent = count));
    this.#put('share', Math.round(share * TICKS) / TICKS, value => bottle.style.setProperty('--ready', `${value * 100}%`));
    this.#put('rests', left > 0 || lit, on => bottle.classList.toggle('rests', on));
    this.#put('lit', lit, on => bottle.classList.toggle('lit', on));
    this.#put('off', off, on => bottle.classList.toggle('off', on));
    this.#put('waits', waits && !(left > 0), on => {
      bottle.classList.toggle('waits', on);
      bottle.setAttribute('aria-busy', on);
    });
    const layout = this.thumbs?.pad.layout;
    if (layout) this.#put('layout', layout, ({ main, arc }) => this.#place(main, arc));
  }

  // 一圈鈕的左上角剛好空著
  #place(main, arc) {
    const ring = Math.hypot(arc[0].x - main.x, arc[0].y - main.y);
    const side = Math.sign(arc[0].x - main.x) || -1;
    Object.assign(this.bottle.style, { left: `${main.x + side * ring * 0.98 - SIZE / 2}px`, top: `${main.y - ring * 0.98 - SIZE / 2}px` });
  }
}
