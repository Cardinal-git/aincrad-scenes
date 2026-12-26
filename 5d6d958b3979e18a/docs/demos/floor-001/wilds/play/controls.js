// 鍵盤、滑鼠、觸控。只回答「玩家想往哪走、想不想跑、轉了多少鏡頭」。
// 手指的部分在 thumbs.js，它把結果交給 push 和 look。
const DRAGS = 6; // 像素。移了這麼多才是在轉鏡頭，和 fight/buttons.js 一樣
const MOVE_KEYS = /^(Key[WASDC]|Arrow|Shift)/;

export class Controls {
  // isBlocked()：有對話框開著，不要動；onWake()：玩家碰了畫面
  constructor({ canvas, actButton, onAct, onFirstInput, onMute, onWake, isBlocked }) {
    this.keys = new Set();
    this.stick = { x: 0, y: 0, runs: false };
    this.thumbs = null; // 用手指玩的裝置才有，由 main.js 接上
    this.drag = { pointer: null, x: 0, y: 0 };
    this.turn = { yaw: 0, tilt: 0 };
    this.secondsSinceTurn = Infinity;
    this.onFirstInput = onFirstInput;

    addEventListener('keydown', event => {
      onWake();
      if (isBlocked() || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === 'KeyM' && !event.repeat) onMute();
      if (event.code === 'KeyE' && !event.repeat) onAct();
      if (!MOVE_KEYS.test(event.code)) return;
      this.keys.add(event.code);
      if (event.code.startsWith('Arrow')) event.preventDefault();
      this.#wake();
    });
    addEventListener('keyup', event => {
      this.keys.delete(event.code);
      if (event.key === 'Meta') this.keys.clear(); // macOS 按著 Cmd 時收不到別的鍵放開
    });
    addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => this.letGo());
    // 觸控的 pointerdown 不算「玩家動了手」，瀏覽器不肯開聲音；放開的那一下才算
    for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(kind, onWake);
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    canvas.addEventListener('pointerdown', event => this.#press(canvas, event));
    canvas.addEventListener('pointermove', event => this.#slide(event));
    canvas.addEventListener('pointerup', event => this.#release(event));
    canvas.addEventListener('pointercancel', event => this.#release(event));
    canvas.addEventListener('lostpointercapture', event => this.#release(event));
    actButton.addEventListener('pointerdown', event => {
      event.preventDefault();
      onAct();
    });
    actButton.addEventListener('click', event => {
      if (event.detail === 0) onAct();
    });
  }

  // 拇指的搖桿：y 往前是正的，長度 0～1
  push(stick) {
    this.stick = stick;
  }

  // 轉鏡頭：手指或滑鼠移了幾個像素
  look(dx, dy) {
    this.turn.yaw -= dx * 0.0052;
    this.turn.tilt += dy * 0.0042;
  }

  // 正拖著鏡頭，還沒放開（停著不動也算）。只是按著攻擊的不算
  get isHoldingView() {
    return this.drag.isTurning || Boolean(this.thumbs?.isTurning);
  }

  // 放開所有按著的東西：視窗失去焦點、切走分頁
  letGo() {
    this.keys.clear();
    this.thumbs?.letGo();
    this.#release({ pointerId: this.drag.pointer });
  }

  // forward、right 在 -1～1
  read() {
    const pressed = (...codes) => (codes.some(code => this.keys.has(code)) ? 1 : 0);
    return {
      forward: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + this.stick.y,
      right: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') + this.stick.x,
      runs: this.stick.runs || pressed('ShiftLeft', 'ShiftRight') === 1,
      strolls: pressed('KeyC') === 1,
    };
  }

  // 取走這一格累積的鏡頭轉動
  takeTurn(dt) {
    const { yaw, tilt } = this.turn;
    this.turn = { yaw: 0, tilt: 0 };
    this.secondsSinceTurn = yaw || tilt || this.drag.pointer !== null ? 0 : this.secondsSinceTurn + dt;
    return { yaw, tilt };
  }

  #wake() {
    this.onFirstInput?.();
    this.onFirstInput = null;
  }

  #press(canvas, event) {
    if (event.button !== 0) return;
    this.#wake();
    if (this.thumbs && event.pointerType !== 'mouse') return;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // 手指已經離開了
    }
    this.drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, fromX: event.clientX, fromY: event.clientY, isTurning: false };
  }

  #slide(event) {
    if (event.pointerType === 'mouse' && event.buttons === 0) { // 在視窗外放開了
      this.#release(event);
      return;
    }
    if (event.pointerId !== this.drag.pointer) return;
    if (Math.hypot(event.clientX - this.drag.fromX, event.clientY - this.drag.fromY) > DRAGS) this.drag.isTurning = true;
    this.look(event.clientX - this.drag.x, event.clientY - this.drag.y);
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
  }

  #release(event) {
    if (event.pointerId === null) return;
    if (event.pointerId === this.drag.pointer) Object.assign(this.drag, { pointer: null, isTurning: false });
  }
}
