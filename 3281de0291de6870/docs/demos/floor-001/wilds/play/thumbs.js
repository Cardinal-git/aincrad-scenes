// 手機和平板：左手按在哪裡，搖桿就在哪裡，推到底是跑；順手的事在右手拇指的地方；其他空白處轉鏡頭。
// 做法和第 28 層是同一套，見 docs/shared/touch-controls/README.md。這裡只把它接上這一層。
import { STICK, createTouchControls } from '../../../../shared/touch-controls/touch-controls.js';

// 攻擊鈕的位置先留著，現在沒有東西可以打，wilds.css 用 .tc-acts 那一行藏起來。
// 要用的時候：act 做得到才回傳 true，state 回傳 { left, of }（還要幾秒、總共幾秒），再拿掉那一行；劍技和閃避放進 acts
const ATTACK = { label: '攻擊', act: () => false };

export class Thumbs {
  // canPlay()：現在能不能走。safe()：瀏海與底部橫條；null 就用頁面自己量的
  constructor({ controls, canPlay, safe }) {
    this.offers = [];
    this.pad = createTouchControls({
      canvas: document.querySelector('#view'),
      root: document.querySelector('#thumbs'),
      main: ATTACK,
      move: ({ x, y, push, run }) => {
        // 走的那一段拉滿：快到「跑」之前就是平常的速度
        const share = push > 0 ? Math.min(1, run ? 1 : push / STICK.run) / push : 0;
        controls.push({ x: x * share, y: y * share, runs: run });
      },
      look: (dx, dy) => controls.look(dx, dy),
      can: canPlay,
      at: () => this.offers,
      safe,
      words: { group: '戰鬥', near: '順手的事' },
    });
    this.#tellSides();
  }

  // offers：現在可以做的事，{ key, text, go }；沒有的是 null
  update(dt, offers) {
    this.offers = offers;
    this.pad.frame(dt);
  }

  letGo() {
    this.pad.letGo();
  }

  // 左右對調：右手走路、左手做事。直接打開時記在這個瀏覽器；在外殼裡由外殼記
  get isSwapped() {
    return this.pad.left;
  }
  set isSwapped(isOn) {
    this.pad.left = isOn;
    this.#tellSides();
  }

  // 進場說明裡的「左半邊」「右半邊」
  #tellSides() {
    const sides = this.isSwapped ? ['右', '左'] : ['左', '右'];
    document.querySelector('#walk-side').textContent = sides[0];
    document.querySelector('#look-side').textContent = sides[1];
  }
}
