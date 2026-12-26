// 路上的三堂課：揮、閃、水平斬。一次只有一句話，不停下遊戲，做到了說一句，就不再出現。
// 第一次遇到對的情況才教：有一頭在吃草、有一頭在刨地、兩頭站在一起。路上固定站著的那四頭保證遇得到，先跑去打別的也算。
// 站在哪、說什麼：legs/meadow/loop-table.js。
import { distance } from '../lib/math.js';

const isBoar = foe => foe.kind === 'boar' || foe.alike === 'boar';

export class Lessons {
  // table：LESSONS；range：LESSON；learned：play/learned.js；isTouch：用手指玩
  // keepsLoot()：打倒了拿不拿得到東西；沒登入的人拿不到
  constructor({ table, range, herds, roam, fight, hud, learned, isTouch, keepsLoot = () => false }) {
    Object.assign(this, { table, range, fight, hud, learned, keepsLoot });
    this.lessons = table.map(({ id, isMeek = false, line, again, keys, touch, done, doneBare = done }) => {
      const boars = herds.boars.filter(({ home }) => home?.lesson === id);
      boars.forEach((boar, i) => (boar.mate = boars[i + 1] ?? (i ? boars[0] : null)));
      return { id, isMeek, boars, text: `${line}（${isTouch ? touch : keys}）`, again, done, doneBare };
    });
    [this.swing, this.dodge, this.sweep] = this.lessons;
    this.near = null; // 正在教哪一課
    this.targets = []; // 那句話說的是哪幾頭：都在畫面外的話，邊上有箭頭指過去（play/edge-arrow.js）
    this.pawing = null; // 正在刨地、要衝過來的那一頭：{ foe, rushed 衝了沒有, dodged 閃了沒有 }
    this.missed = 0; // 沒閃到幾次了
    fight.onHit = (key, hits) => {
      if (hits.some(foe => foe.isGone)) this.#pass(this.swing);
      if (key === 0 && hits.length > 1) this.#pass(this.sweep);
    };
    if (roam) roam.isKept = at => this.isRunning && this.lessons.some(({ boars }) => boars.some(({ home }) => distance(home, at) < range.clear));
    this.arrange();
  }

  isDone({ id }) {
    return this.learned.hasLesson(id);
  }

  // 正在教劍技：鈕要跟那句話一起出現，不等走近
  get isTeachingSkills() {
    return this.near === this.sweep;
  }

  // 還有課沒上完。外殼還沒說學過沒有的時候也算，那幾個位置先空著
  get isRunning() {
    return !this.learned.isKnown || this.lessons.some(one => !this.isDone(one));
  }

  #pass(lesson) {
    if (!this.learned.isKnown || this.isDone(lesson)) return;
    this.learned.addLesson(lesson.id);
    this.hud.teach(this.keepsLoot() ? lesson.done : lesson.doneBare, this.range.says);
  }

  // 牠們站不站在那裡、還不還手。正在打的、還在人面前的不改，不會憑空消失、打到一半變兇
  arrange() {
    const { isKnown } = this.learned;
    this.lessons.forEach((lesson, i) => {
      const isOn = isKnown && !this.isDone(lesson);
      for (const boar of lesson.boars) {
        if (boar.awake && !boar.isGone && (boar.life < boar.fullLife || boar.isSeenNear)) continue;
        boar.home.stands = isOn;
        boar.isMeek = isOn && lesson.isMeek;
        boar.isAway = !isOn && i > 0; // 第一頭本來就在
      }
    });
  }

  update(player, isBusy) {
    const { range, learned, fight } = this;
    for (const { boars } of this.lessons) for (const boar of boars) boar.isSeenNear = distance(boar, player) < range.clear;
    this.arrange();
    this.#watchRush(player);
    this.targets = [];
    const text = learned.isKnown && !isBusy ? this.#lineFor(player) : null;
    if (this.near === this.sweep || player.along > this.table.at(-1).boars[0].along) learned.isKnown && learned.addLesson('skills'); // 三顆鈕：教到的時候，或已經走過頭
    fight.knowsSkills = !learned.isKnown || this.isDone(this.sweep) || learned.hasLesson('skills');
    fight.isLearning = Boolean(this.near) || !fight.knowsSkills;
    this.hud.keep(text);
  }

  // 現在該說哪一句，沒有是 null。刨地的先說：那個等不得
  #lineFor(player) {
    const { swing, dodge, sweep, pawing, missed, range } = this;
    if (pawing && !this.isDone(dodge) && missed <= range.repeats) {
      this.near = dodge;
      this.targets = [pawing.foe];
      return missed ? dodge.again : dodge.text;
    }
    const withinOf = lesson => (this.near === lesson ? range.leaves : range.seen);
    const nearer = (a, b) => distance(a, player) - distance(b, player);
    const around = lesson => this.fight.foes.filter(foe => isBoar(foe) && !foe.isGone && distance(foe, player) < withinOf(lesson)).sort(nearer);
    if (!this.isDone(swing)) {
      this.targets = around(swing).slice(0, 1);
      this.near = this.targets.length ? swing : null;
    } else if (!this.isDone(sweep)) {
      const all = around(sweep);
      const [one] = all.filter(foe => all.some(other => other !== foe && distance(foe, other) < range.together));
      this.targets = one ? [one, all.find(other => other !== one && distance(one, other) < range.together)] : [];
      this.near = one ? sweep : null;
    } else this.near = null;
    return this.near?.text ?? null;
  }

  // 從刨地看到衝完：衝的時候閃了、這一趟沒撞到，就是學會了
  #watchRush(player) {
    const { fight, range } = this;
    if (this.isDone(this.dodge)) this.pawing = null;
    else this.pawing ??= this.#findPawing(player);
    const { pawing } = this;
    if (!pawing) return;
    const { foe } = pawing;
    const isRushing = foe.isComing && foe.chargesIn === null;
    if (isRushing) {
      pawing.rushed = true;
      pawing.dodged ||= Boolean(fight.slide);
    }
    if (foe.isComing && !foe.isGone && distance(foe, player) < range.paws + 6) return;
    this.pawing = null;
    if (!pawing.rushed || foe.isGone) return;
    if (pawing.dodged && !foe.isHalted) this.#pass(this.dodge); // isHalted：真的撞傷了。閃著擦過去的不算
    else this.missed++;
  }

  #findPawing(player) {
    const foe = this.fight.foes.find(one => isBoar(one) && one.isComing && one.chargesIn !== null && distance(one, player) < this.range.paws);
    return foe ? { foe, rushed: false, dodged: false } : null;
  }
}
