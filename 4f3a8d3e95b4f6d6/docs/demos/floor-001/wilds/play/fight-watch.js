// 打鬥鏡頭看得到、按得到的部分：畫面邊緣的光、換一隻、開關。看誰、怎麼轉在 fight-eye.js。
const KEEPS = 'wilds-fight-eye'; // 外殼的框裡只到離開場景為止
const SHOWN = 0.02;

function readChoice() {
  try {
    return localStorage.getItem(KEEPS);
  } catch {
    return null;
  }
}

export class FightWatch {
  // canPlay()：現在能不能打；say(字)：沒在說別的才說；isLearning()：正在上課，先不說別的
  constructor({ eye, player, canvas, isTouch, canPlay, say, isLearning = () => false }) {
    Object.assign(this, { eye, player, isTouch, say, isLearning });
    const choice = readChoice();
    eye.isOn = choice ? choice === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches; // 容易暈的人先關著
    this.lights = document.createElement('div');
    this.lights.id = 'peril';
    this.lights.setAttribute('aria-hidden', 'true');
    this.sides = Object.keys(eye.threats).map(side => {
      const node = document.createElement('i');
      node.className = side;
      this.lights.append(node);
      return { side, node, shown: 0 };
    });
    document.body.append(this.lights);
    const next = () => canPlay() && this.next();
    addEventListener('keydown', event => {
      if (event.code === 'KeyR' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) next();
    });
    canvas.addEventListener('mousedown', event => {
      if (event.button !== 1) return;
      event.preventDefault(); // 不要變成自動捲動
      next();
    });
    this.offer = { key: 'next-foe', text: '換一隻', go: next };
  }

  next() {
    if (this.eye.next(this.player)) this.hasSwitched = true;
  }

  get canSwitch() {
    return this.eye.isOn && this.eye.foes.length > 1;
  }

  // 手機右手那一邊的鈕；沒有第二隻就沒有
  get pill() {
    return this.canSwitch ? this.offer : null;
  }

  set isOn(isOn) {
    this.eye.isOn = isOn;
    try {
      localStorage.setItem(KEEPS, isOn ? 'on' : 'off');
    } catch {
      // 不能存就只管這一次
    }
  }
  get isOn() {
    return this.eye.isOn;
  }

  update() {
    for (const light of this.sides) {
      const share = Math.round(this.eye.threats[light.side] / SHOWN) * SHOWN;
      if (share === light.shown) continue;
      light.shown = share;
      light.node.style.opacity = share;
    }
    // 驚嘆號留給手機和還沒打過幾隻的人
    const reads = !this.isTouch && this.eye.knowsThem;
    if (reads !== this.reads) document.body.classList.toggle('reads-beasts', (this.reads = reads));
    if (!this.isTouch && this.canSwitch && !this.hasSwitched && !this.hasSaid && !this.isLearning()) {
      this.hasSaid = true;
      this.say('按 R 看另一隻。');
    }
  }
}
