// 即時打鬥：揮劍、三招劍技、閃避、挨打。全部在這一頁裡算，不問伺服器，沒登入、斷線也能打。
// 手感和規則照第 28 層的 main.js（@clktease，MIT）：普通攻擊不打斷上一招，劍技能接在尾巴；出招時轉向前方最近的一隻；
// 閃避會取消揮劍，前 0.28 秒打不到；普通攻擊挨打會斷，劍技不會。這裡多的：快按記著、連揮左右交替。
import { FEEL, advanceStep, stepAt } from './feel.js';
import { groundHeight } from '../terrain/land.js';
import { clamp, distance, easeFactor, wrapAngle } from '../lib/math.js';
import { swingAt } from '../people/sword-arm.js';
import { CHAINS_AT, DODGE, FULL_LIFE, LANDS_AT, MOVES, SHINES_AT, SKILLS, SLOWS_TO, damageOf, dodgeSpeed, isInArc, nearestAhead } from './moves.js';
import { foesIn, hardOnesIn } from './foes.js';
import { isLeftAlone } from '../play/life-table.js';

const LATE = 0.35; // 早按這麼多秒也算：上一招一收就接著出。和 touch-controls 一樣
const FIGHTS_FOR = 8; // 最後一次出招、打到、挨打之後幾秒把劍收回去
const FACING = 9; // 這麼近有野豬，鏡頭就退到肩後，牠刨地才看得到
const BUSY_FOR = 4;
const NEAR_FOE = 22; // 這麼近有野豬，畫面上就有劍技那一排

export class Fight {
  // canAct()：現在能不能動手；hasSword()：身上有沒有劍；noSword()：沒有的時候說一聲
  constructor({ player, fauna, effects, sound, view, canAct, hasSword, noSword }) {
    Object.assign(this, { player, fauna, effects, sound, view, canAct, hasSword, noSword });
    this.rests = { basic: 0, 0: 0, 1: 0, 2: 0, dodge: 0 }; // 還要幾秒才能再出
    this.move = null; // 正在出的那一招
    this.slide = null; // 正在閃避
    this.wants = null; // 早按的那一下
    this.quietFor = Infinity;
    this.untouchable = 0;
    this.ready = 0;
    this.shake = 0;
    this.mirrored = false;
    this.done = new Set(); // 做過哪幾樣了
    this.foes = []; // 這一格打得倒的有誰。每格開頭看一次，別處都用這一份
    this.numbers = {}; // 種類 → { hp, strike, through }：身上的武器和護具打起來怎麼樣，伺服器算的（seed/host.js）
    this.onBeaten = null; // 打倒一隻的時候
    this.onHit = null; // 打中之後：(哪一招, 打中誰)
    this.knowsSkills = true; // 三招劍技能不能用。還沒上到那一課的人先沒有（play/lessons.js）
    this.isLearning = false; // 還有課沒上完：一次只教一件事，別的提示先收著
    this.isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // ---- 按下去

  // 鍵盤、滑鼠用：現在不行就記著一下。手機的鈕自己會記（touch-controls）
  press(what) {
    if (!this.do(what)) this.wants = { what, seconds: LATE };
  }

  // 真的做了才回傳 true
  do(what) {
    if (what !== 'dodge') return (what === 'basic' || this.knowsSkills) && !(this.stopFor > 0 && this.beat === 0) && this.#swing(what);
    // 停頓時也先答應，恢復的第一格就閃，不然牠先撞到
    // 方向常常和閃避同一刻按下：先答應，等 update 讀到這一格的方向才滑出去
    if (!this.#mayDodge) return false;
    this.wantsDodge = true;
    return true;
  }

  #swing(key) {
    const { player, move } = this;
    const about = MOVES[key];
    if (!this.canAct() || this.rests[key] > 0 || this.slide || this.wantsDodge || this.player.isDrinking || (this.hurtFor > 0.15)) return false;
    if (move && (key === 'basic' || move.share < CHAINS_AT)) return false;
    if (!this.hasSword()) {
      this.noSword();
      return true;
    }
    const target = nearestAhead(player, this.#reachable(), about) ?? this.#inView(about);
    if (target) player.heading = Math.atan2(target.y - player.y, target.x - player.x);
    const follows = Boolean(move) || this.sinceSwing < 0.16;
    this.mirrored = key === 'basic' && follows && this.lastKey === 'basic' ? !this.mirrored : false;
    this.lastKey = key;
    this.done.add(key);
    this.move = { key, about, low: Boolean(target && target.tall < 1.5), share: 0, mirrored: this.mirrored, chained: follows && this.mirrored };
    if (target && isInArc(player, target, about)) {
      const { max, reach } = FEEL.approach;
      const far = Math.min(max, distance(player, target) - reach);
      if (far > 1e-6) this.move.step = {
        // 預按和按住連砍會在 #advance 之後起手。當格就要有完整腳位，踏入尚未施力。
        ...FEEL.approach, ...stepAt(0), force: 0, target, time: 0, seconds: about.lasts * LANDS_AT, distance: far,
        x: Math.cos(player.heading), y: Math.sin(player.heading), ahead: 1, left: 0, walked: 0,
      };
    }
    this.rests[key] = about.rest;
    this.quietFor = 0;
    if (key !== 'basic') this.sound.at('skill', player, key);
    return true;
  }

  // 身體前方沒有：站著不動的人，朝鏡頭看的方向找。退開兩步喝完藥水，身體是背對著牠的
  #inView(about) {
    const { player: { x, y }, yaw, intent: { forward = 0, right = 0 } = {} } = this;
    return yaw === undefined || Math.hypot(forward, right) >= 0.08 ? null : nearestAhead({ x, y, heading: yaw }, this.#reachable(), about);
  }

  get #mayDodge() {
    return this.canAct() && !this.slide && !(this.rests.dodge > 0);
  }

  // 往正在按的方向滑步；沒按就往後跳
  #dodge() {
    const { player } = this;
    this.wantsDodge = false;
    if (!this.#mayDodge) return;
    const { forward = 0, right = 0 } = this.intent ?? {};
    const isBack = Math.hypot(forward, right) < 0.08;
    const way = isBack ? player.heading + Math.PI : this.yaw + Math.atan2(-right, forward);
    if (!isBack) player.heading = wrapAngle(way);
    Object.assign(this, { move: null, slide: { share: 0, way, isBack }, untouchable: DODGE.untouchable });
    this.rests.dodge = DODGE.rest;
    this.done.add('dodge');
    this.effects.burst({ x: player.x, y: player.y, height: player.height + 0.15 }, 10, { color: '#b9ad9a', speed: 2.2, life: 0.4, size: 0.45, up: 0.6 });
    this.sound.at('dodge', player);
  }

  // ---- 每一格，在 player.update 之前

  update(dt, intent, yaw) {
    Object.assign(this, { beat: dt, intent, yaw, foes: foesIn(this.fauna) });
    for (const key of Object.keys(this.rests)) this.rests[key] = Math.max(0, this.rests[key] - dt);
    this.untouchable = Math.max(0, this.untouchable - dt);
    this.hurtFor = Math.max(0, (this.hurtFor ?? 0) - dt);
    this.quietFor += dt;
    this.sinceBlow = (this.sinceBlow ?? Infinity) + dt;
    this.sinceSwing = this.move ? 0 : (this.sinceSwing ?? Infinity) + dt;
    if (this.player.isDown || this.player.seat) this.stop();
    if (this.wantsDodge) this.#dodge(); // 比記著的那一招先：不然招才出來就被閃避取消，白白冷卻
    if (!this.canAct()) this.held = false; // 說起話來、選單開了：放開的那一下可能收不到
    this.#advance(dt);
    // 先試，再算過期：閃避收完的那一格，慢的手機也來得及接
    if (this.wants && (this.do(this.wants.what) || (this.wants.seconds -= dt) < 0)) this.wants = null;
    if (this.held) this.do('basic');
    this.#stand(dt);
  }

  #advance(dt) {
    const { move, slide } = this;
    if (slide) {
      slide.share += dt / DODGE.lasts;
      if (slide.share >= 1) this.slide = null;
    }
    if (!move) return;
    const before = move.share;
    move.share += dt / move.about.lasts;
    if (move.step && before < LANDS_AT) this.#approach(move.step, dt);
    if (before < SHINES_AT && move.share >= SHINES_AT) this.#shine(move);
    if (before < LANDS_AT && move.share >= LANDS_AT) {
      move.over = move.share - LANDS_AT;
      this.#land(move);
    }
    if (move.share >= 1) this.move = null;
  }

  #approach(step, dt) {
    if (step.cancelled) return;
    const { player, intent, yaw } = this;
    const { forward = 0, right = 0 } = intent;
    const angle = yaw - player.heading;
    const backs = forward < 0 || forward * Math.cos(angle) + right * Math.sin(angle) < -.08;
    if (backs || step.target.isGone || (player.hit && player.hit.time + dt < player.hit.seconds) || !this.canAct() || !player.stepIn) {
      step.cancelled = true;
      return;
    }
    const by = advanceStep(step, dt);
    step.force *= Math.sin(step.shift * Math.PI);
    const far = player.stepIn(step, by, this.#reachable());
    step.walked += far;
    if (far < by) step.cancelled = true;
  }

  // 人這一格怎麼站：轉不轉身、走多快、手怎麼擺。player.js 照著做
  #stand(dt) {
    const { player, move, slide } = this;
    const isOut = this.isDrawn;
    if (isOut !== this.wasOut) {
      this.wasOut = isOut;
      player.figure.drawSword(isOut);
      this.sound.at('draw', player);
    }
    this.view.isFighting = isOut || this.nearest < FACING;
    const running = clamp((player.speed - 0.4) / 1.2, 0, 1);
    this.ready += ((isOut && !slide ? 1 - running : 0) - this.ready) * easeFactor(dt, 10);
    // 跨過命中點的那一格，劍正好在刀口；收招時補回跨過的那一點。
    const over = move?.over ?? 0;
    const poseAt = move && move.share - over * (1 - move.share) / (1 - LANDS_AT - over);
    const swing = move && swingAt(move.key, poseAt, { low: move.low, roll: move.about.roll, mirrored: move.mirrored, chained: move.chained, chains: this.held || this.wants?.what === 'basic' });
    player.stance =
      isOut || slide
        ? {
            isFixed: Boolean(move),
            step: move?.step && !move.step.cancelled && move.step.time < move.step.seconds ? move.step : null,
            pace: move ? SLOWS_TO : 1,
            slide: slide && { x: Math.cos(slide.way) * dodgeSpeed(slide.share), y: Math.sin(slide.way) * dodgeSpeed(slide.share) },
            holds: isOut ? 'sword' : null,
            arm: { swing, ready: this.ready, holds: isOut },
          }
        : null;
  }

  // 站著的時候身體擺什麼姿勢（people/poses.js）；沒在打是 null
  get pose() {
    if (this.slide) return this.slide.isBack ? 'hopback' : 'dodge';
    if (this.move) return this.move.key === 2 ? 'chop' : this.move.mirrored ? 'lungeback' : 'lunge';
    return this.isDrawn ? 'guard' : null;
  }

  get isDrawn() {
    return this.quietFor < FIGHTS_FOR && !this.player.isDown && this.hasSword();
  }

  // 先把劍收起來（跟人揮手的時候）
  sheathe() {
    this.quietFor = Infinity;
  }

  // 最近的野豬離幾公尺
  get nearest() {
    let near = Infinity;
    for (const foe of this.foes) if (!foe.isGone) near = Math.min(near, distance(foe, this.player));
    return near;
  }

  // 現在用得到劍技那一排
  get isOn() {
    return this.isDrawn || this.nearest < NEAR_FOE;
  }

  // 正在跟誰打：剛打到、剛挨打，或有野豬正衝著人來。對空氣揮幾下不算
  get isBusy() {
    return this.sinceBlow < BUSY_FOR || this.foes.some(foe => foe.isComing && distance(foe, this.player) < NEAR_FOE);
  }

  // 這一格的時間走多少：打中的瞬間人和野獸一起停一下
  timeFor(dt) {
    if (!(this.stopFor > 0)) return dt;
    const held = Math.min(dt, this.stopFor);
    this.stopFor -= held;
    return dt - held;
  }

  // 切走、失焦：早按的、停頓時先答應的閃避都不算了，回來才不會自己動
  forget() {
    Object.assign(this, { wants: null, wantsDodge: false, held: false });
  }

  stop() {
    Object.assign(this, { move: null, slide: null, wants: null, wantsDodge: false, held: false });
  }

  #reachable() {
    return [...this.foes.filter(foe => !foe.isGone), ...hardOnesIn(this.fauna)];
  }

  #shine(move) {
    const { player } = this;
    const { key, mirrored, about } = move;
    this.effects.slash({ move, tint: about.tint, mirrored });
    this.sound.at('swish', player, key === 'basic' ? 1 : 0.8);
  }

  // 打到的那一刻
  #land({ key, about, mirrored, step }) {
    const { player, effects, sound } = this;
    let weight = key === 'basic' ? (mirrored ? 'back' : 'basic') : 'skill';
    // 腳真的往前走，判定不因此變長。自己按方向走的那段照算。
    const origin = step ? { x: player.x - step.x * step.walked, y: player.y - step.y * step.walked, heading: player.heading } : player;
    const hits = this.foes.filter(foe => !foe.isGone && isInArc(origin, foe, about));
    for (const foe of hits) {
      const damage = damageOf(about, (this.numbers[foe.kind] ?? this.numbers[foe.alike])?.strike);
      const reach = Math.min(FEEL.spark.reach, distance(player, foe) / 3);
      const way = Math.atan2(player.y - foe.y, player.x - foe.x);
      const at = { x: foe.x + Math.cos(way) * reach, y: foe.y + Math.sin(way) * reach, height: foe.height + foe.tall * FEEL.spark.lift };
      const isDead = foe.strike(damage, player, { ...about, mirrored });
      effects.number({ x: foe.x, y: foe.y, height: foe.height + foe.tall + 0.85 }, String(damage), key === 'basic' ? '' : 'big');
      effects.burst(at, 10, { blade: this.move, color: about.tint, speed: 3, life: 0.45, size: 0.7, up: 1.5 });
      sound.at('cut', foe, { surface: foe.surface ?? 'fur', weight: isDead ? 'last' : weight });
      if (!isDead) continue;
      weight = 'last';
      this.onBeaten?.(foe);
      effects.shatter(foe, { at, skill: about.skill, side: mirrored ? -1 : 1, pause: FEEL.stops.last, release: () => sound.at('shatter', foe) });
    }
    if (hits.length) this.onHit?.(key, hits);
    const [hard] = hits.length ? [] : hardOnesIn(this.fauna).filter(beast => isInArc(origin, beast, about));
    if (hard) this.#bounce(hard, weight);
    if (!hits.length && !hard) return;
    if (hits.length) player.truceFor = 0; // 自己先動手，就不算休息了
    this.quietFor = this.sinceBlow = 0;
    this.#pause(weight);
  }

  #pause(weight) {
    this.stopFor = Math.max(this.stopFor ?? 0, FEEL.stops[weight]);
    if (FEEL.shake[weight]) {
      this.shake = FEEL.shake[weight] * Math.PI / 180;
      this.shakeTime = 0;
    }
  }

  // 打不動：叮一聲、火花、人被震退一步
  #bounce(beast, weight) {
    const { player, effects } = this;
    const away = Math.hypot(player.x - beast.x, player.y - beast.y) || 1;
    player.push.x += ((player.x - beast.x) / away) * FEEL.parry;
    player.push.y += ((player.y - beast.y) / away) * FEEL.parry;
    const at = { x: (player.x + 2 * beast.x) / 3, y: (player.y + 2 * beast.y) / 3, height: groundHeight(beast.x, beast.y) + 0.8 };
    effects.burst(at, 14, { blade: this.move, color: '#ffe2a0', speed: 3.4, life: 0.35, size: 0.5, up: 1.8 });
    effects.number({ ...at, height: at.height + 0.7 }, '打不動', 'word');
    this.sound.at('clang', beast, { surface: beast.surface ?? 'metal', weight });
  }

  // ---- 挨打。main.js 的 hurtPlayer 先問這裡。真的打到才回傳 true
  takes(damage, from, attacker) {
    const { player, effects } = this;
    if (player.isSafe || isLeftAlone(player)) return false;
    const above = tall => ({ x: player.x, y: player.y, height: player.height + tall });
    if (this.untouchable > 0) {
      if (this.slide && !this.slide.isSaid) effects.number(above(2.2), '閃開', 'word');
      if (this.slide) this.slide.isSaid = true;
      return false;
    }
    damage *= ((this.numbers[from.kind] ?? this.numbers[from.alike])?.through ?? 100) / 100; // 護具擋掉的
    player.hurt(damage, from, attacker);
    effects.number(above(1.8), String(Math.round((damage / 100) * FULL_LIFE)), 'hurt');
    this.quietFor = Math.min(this.quietFor, FIGHTS_FOR - 5);
    this.hurtFor = 0.45;
    this.#pause('hurt');
    this.sinceBlow = 0;
    if (this.move?.key === 'basic') this.move = null;
    return true;
  }

  // ---- 鏡頭擺好之後
  show(dt, camera, isReady) {
    if (this.shake > 0) {
      const t = this.shakeTime / FEEL.shake.seconds;
      if (t >= 1) this.shake = 0;
      else if (!this.isStill) camera.rotateX(this.shake * (1 - t) ** 2 * Math.cos(t * Math.PI * 2 * FEEL.shake.cycles));
      this.shakeTime += dt;
    }
    camera.updateMatrixWorld();
    this.effects.update(this.beat ?? dt, { realTime: dt, stopFor: this.stopFor, move: this.move, camera, foes: this.foes, player: this.player, isReady });
  }

  // 每一顆鈕現在的樣子：還要幾秒、總共幾秒、是不是正在出
  stateOf(what) {
    return { left: this.rests[what], of: what === 'dodge' ? DODGE.rest : MOVES[what].rest, lit: what === 'dodge' ? Boolean(this.slide) : this.move?.key === what };
  }
}

export { MOVES, SKILLS };
