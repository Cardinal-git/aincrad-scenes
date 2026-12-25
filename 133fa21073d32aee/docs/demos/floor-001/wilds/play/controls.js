// 鍵盤、滑鼠、觸控。只回答「玩家想往哪走、想不想跑、轉了多少鏡頭」。
const STICK_REACH = 46;
const STICK_TRAVEL = 34;
const MOVE_KEYS = /^(Key[WASDC]|Arrow|Shift)/;

export class Controls {
  // isBlocked()：有對話框開著，不要動；onWake()：玩家碰了畫面
  constructor({ canvas, stick, dashButton, actButton, onAct, isTouch, onFirstInput, onMute, onWake, isBlocked }) {
    this.keys = new Set();
    this.stick = { x: 0, y: 0, pointer: null, originX: 0, originY: 0 };
    this.drag = { pointer: null, x: 0, y: 0 };
    this.turn = { yaw: 0, tilt: 0 };
    this.secondsSinceTurn = Infinity;
    this.dashing = false;
    this.knob = stick.querySelector('i');
    this.isTouch = isTouch;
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
    const toggleDash = () => {
      this.dashing = !this.dashing;
      dashButton.setAttribute('aria-pressed', this.dashing);
    };
    // 一手按著走路時，第二根手指不會產生 click，所以聽 pointerdown；鍵盤按的 click 沒有座標
    dashButton.addEventListener('pointerdown', event => {
      event.preventDefault();
      toggleDash();
    });
    dashButton.addEventListener('click', event => {
      if (event.detail === 0) toggleDash();
    });
  }

  // 放開所有按著的東西：視窗失去焦點、切走分頁
  letGo() {
    this.keys.clear();
    this.#release({ pointerId: this.stick.pointer });
    this.#release({ pointerId: this.drag.pointer });
  }

  // forward、right 在 -1～1
  read() {
    const pressed = (...codes) => (codes.some(code => this.keys.has(code)) ? 1 : 0);
    return {
      forward: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + this.stick.y,
      right: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') + this.stick.x,
      runs: this.dashing || pressed('ShiftLeft', 'ShiftRight') === 1,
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
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // 手指已經離開了
    }
    this.#wake();
    const usesStick = this.isTouch && event.clientX < innerWidth * 0.45 && this.stick.pointer === null;
    if (usesStick) Object.assign(this.stick, { pointer: event.pointerId, originX: event.clientX, originY: event.clientY });
    else this.drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  }

  #slide(event) {
    if (event.pointerType === 'mouse' && event.buttons === 0) { // 在視窗外放開了
      this.#release(event);
      return;
    }
    if (event.pointerId === this.stick.pointer) {
      const x = (event.clientX - this.stick.originX) / STICK_REACH;
      const y = (event.clientY - this.stick.originY) / STICK_REACH;
      const length = Math.max(1, Math.hypot(x, y));
      this.stick.x = x / length;
      this.stick.y = -y / length;
      this.knob.style.transform = `translate(${this.stick.x * STICK_TRAVEL}px, ${-this.stick.y * STICK_TRAVEL}px)`;
    } else if (event.pointerId === this.drag.pointer) {
      this.turn.yaw -= (event.clientX - this.drag.x) * 0.0052;
      this.turn.tilt += (event.clientY - this.drag.y) * 0.0042;
      this.drag.x = event.clientX;
      this.drag.y = event.clientY;
    }
  }

  #release(event) {
    if (event.pointerId === null) return;
    if (event.pointerId === this.stick.pointer) {
      Object.assign(this.stick, { x: 0, y: 0, pointer: null });
      this.knob.style.transform = '';
    }
    if (event.pointerId === this.drag.pointer) this.drag.pointer = null;
  }
}
