// 玩家：走路、碰撞、過橋、受傷、回血。回多快、倒下會怎樣的數字在 life-table.js。外形與動作見 people/。
import { MAP, onLeg } from '../legs/current.js';
import { stopAtWall } from '../lib/walls.js';
import { FEEL, advanceStep, reactionOf, stepAt } from '../fight/feel.js';
import { TAU, clamp, easeFactor, lerp, smoothstep, wrapAngle, distance } from '../lib/math.js';
import {
  ROAD_LENGTH,
  SPOTS,
  STOPS,
  distanceToStream,
  groundHeight,
  insideBox,
  isInLake,
  nearestOnRoad,
  pointOnRoad,
  surfaceAt,
  WADES_TO,
  waterDepth,
} from '../terrain/land.js';
import { HELD_IN, Person, blanketFor } from '../people/person.js';
import { groundUnder } from '../beasts/footing.js';
import { floorHeight, isInWalls, isOnDeck, deckSurface } from '../places/floors.js';
import { trunksNear } from '../terrain/planting.js';
import { fireNear } from '../terrain/campfires.js';
import { FALL, FIRES, POTION, TOWNS, isLeftAlone } from './life-table.js';
import { mend, mendingFor } from './mending.js';

export const STROLL_SPEED = 1.7; // 慢慢走：輕推搖桿，或按住 C
export const WALK_SPEED = 2.55; // 平常前進是快步走
export const RUN_SPEED = 6.2; // 按住 Shift，或搖桿推到底
const BODY_RADIUS = 0.3;
const RAIL = 0.07;
const CARRIED = ['basket', 'uncork', 'drink']; // 這些姿勢邊走邊拿著

const NEARBY = 3; // 站不住的時候，先在這麼近的地方找
const MAP_EDGE = 160; // 地圖邊緣留這麼寬，才看不到盡頭
let SAFE_AREAS;
onLeg(() => {
  SAFE_AREAS = MAP.safeAreas.map(([id, radius]) => ({ spot: SPOTS[id], radius, isTown: TOWNS.includes(id) }));
});

// 走不過去的水；站在橋板、船上不算
export const isWater = (x, y) => !isOnDeck(x, y) && (distanceToStream(x, y) < 3.1 || isInLake(x, y) || waterDepth(x, y) > WADES_TO);

export class Player {
  // solids、walls：擋路的圓和直線；people：居民，也擋路；whyBlocked(x, y)：這裡不能去的原因，可以去就是 null；isDangerous(x, y)：安全範圍裡的例外；
  // onBlocked、onHurt、onFall：要讓畫面知道的事。onFall(停點, 是誰)：停點是 null 就在原地坐起來
  // isFighting()、hasCompany()（旁邊有別的玩家也坐著）、fallsHard()（倒一次就要送回哪個停點，不送是 null）、sees(點)（鏡頭正朝著那邊）
  constructor(options) {
    Object.assign(this, options);
    this.x = 0;
    this.y = 0;
    this.height = 0;
    this.heading = 0;
    this.brace = 0;
    this.speed = 0;
    this.wantsToMove = false; // 正在推搖桿或按著方向鍵
    this.lean = 0;
    this.life = 100;
    this.isDown = false;
    this.isAway = false; // 還在開場畫面，沒走進來；由 main.js 決定
    this.wakesAt = null; // 倒下以後送回哪個停點；null 是原地坐起來
    this.fellAt = -Infinity; // 上一次倒下，秒
    this.truceFor = 0; // 剛坐起來：還有幾秒誰都不過來
    this.heals = []; // 藥水正在回的，一瓶一筆：{ left, rate }，和 life 同一個單位
    this.isRested = false; // 在旅店住過，世界說的
    this.isDrinking = false; // 由 potion.js 決定
    this.isSafe = true;
    this.isHidden = false;
    this.along = 0; // 路上第幾公尺
    this.offRoad = 0;
    this.push = { x: 0, y: 0 };
    this.secondsSinceHurt = Infinity;
    this.metWalls = new Set(); // 哪幾種擋法說過了
    this.lastDry = null; // 最後一次站在乾地上的位置
    this.seat = null; // 坐著的時候在哪；由 deeds.js 決定
    this.pose = 'stand'; // 站著時手上在做什麼，由 deeds.js 決定
    this.lastStep = 0;
    this.stance = null; // 打鬥時怎麼站、怎麼走，由 fight/fight.js 決定
    this.figure = new Person('traveller', { detail: this.quality.people.player, name: 'player' });
    this.figure.mesh.castShadow = this.figure.mesh.receiveShadow = Boolean(this.quality.shadows);
    this.figure.mesh.frustumCulled = false;
    this.scene.add(this.figure.mesh);
  }

  placeOnRoad(along, right = 0, facesBack = false) {
    const p = pointOnRoad(along, right);
    this.seat = null;
    this.x = p.x;
    this.y = p.y;
    this.heading = Math.atan2(p.ty, p.tx) + (facesBack ? Math.PI : 0);
    this.speed = 0;
    this.#locate();
  }

  // 這一點站不站得了人：水、地圖邊界、不能進去的地方、房子和東西、欄杆，一起看。橋和踏石上可以
  canStandAt(x, y) {
    if (![x, y].every(Number.isFinite) || this.#whyNot(x, y) || this.#isInWater({ x, y })) return false;
    if ([...this.solids, ...trunksNear(x, y)].some(solid => Math.hypot(solid.x - x, solid.y - y) < solid.radius + BODY_RADIUS - 0.01))
      return false;
    return !this.walls.some(wall => {
      const along = (x - wall.x) * wall.tx + (y - wall.y) * wall.ty;
      return along > 0 && along < wall.length && Math.abs((y - wall.y) * wall.tx - (x - wall.x) * wall.ty) < BODY_RADIUS;
    });
  }

  // 開場擺人：重新整理的位置經過取整，也可能本來就在船上、椅子上，那裡不一定站得住。
  // 依序試：原地、旁邊幾公尺、沿著路往兩邊找。都不行回傳 false
  settleAt(x, y, heading) {
    const spot =
      [x, y].every(Number.isFinite) ? (this.#standNear(x, y) ?? this.#standOnRoadNear(x, y)) : null;
    if (!spot) return false;
    Object.assign(this, spot, { seat: null, speed: 0, height: 0 });
    if (Number.isFinite(heading)) this.heading = heading;
    this.lastDry = { ...spot };
    this.#locate();
    return true;
  }

  #standNear(x, y) {
    if (this.canStandAt(x, y)) return { x, y };
    for (let away = 0.15; away < NEARBY; away += 0.25)
      for (let turn = 0; turn < 24; turn++) {
        const at = { x: x + away * Math.cos((turn / 24) * TAU), y: y + away * Math.sin((turn / 24) * TAU) };
        if (this.canStandAt(at.x, at.y)) return at;
      }
    return null;
  }

  #standOnRoadNear(x, y) {
    const { along } = nearestOnRoad(x, y);
    for (let away = 0; away < ROAD_LENGTH; away += 0.5)
      for (const at of [along - away, along + away]) {
        if (at < 0 || at > ROAD_LENGTH) continue;
        const p = pointOnRoad(at);
        if (this.canStandAt(p.x, p.y)) return { x: p.x, y: p.y };
      }
    return null;
  }

  #isInWater(at) {
    return isWater(at.x, at.y) && !this.#positionOnBridge(at).isOn;
  }

  // 踏入不沿牆滑；從站得住的最後一點接回平常的走路與位置同步。
  stepIn(step, by, foes) {
    const parts = Math.ceil(by / step.check);
    const start = { x: this.x, y: this.y };
    let walked = 0;
    for (let i = 1; i <= parts; i++) {
      const far = by * i / parts;
      const at = { x: start.x + step.x * far, y: start.y + step.y * far };
      if (!this.canStandAt(at.x, at.y) || isInWalls(at.x, at.y)) break;
      if (this.people.solids.some(s => distance(at, s) < s.radius + BODY_RADIUS)) break;
      if (this.walls.some(w => stopAtWall(at, start, w, BODY_RADIUS + RAIL))) break;
      if (foes.some(foe => distance(at, foe) < step.clearance)) break;
      walked = far;
    }
    this.nudge(step.x * walked, step.y * walked);
    return walked;
  }

  nudge(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  #whyNot(x, y) {
    return this.whyBlocked(x, y) ?? (insideBox(x, y, MAP_EDGE) ? null : '再過去還沒有路。');
  }

  // intent：{ forward, right, runs }；yaw：鏡頭朝哪
  update(dt, intent, yaw) {
    const before = { x: this.x, y: this.y };
    this.#steer(dt, intent, yaw);
    if (this.seat && (this.speed < 0.5 || this.seat.moves))
      Object.assign(this, { x: this.seat.x, y: this.seat.y, heading: this.seat.heading });
    else this.#pushOutOfSolids();
    this.#stopAtFences(before);
    // 兩個擋人的圓之間有時露出屋角。用已登記的屋身守住視線起點，舊位置在裡面仍能走出來。
    if (!this.seat && isInWalls(this.x, this.y) && !isInWalls(before.x, before.y)) Object.assign(this, before);
    this.#stayOnLand(before);
    this.#locate();
    this.#recover(dt);
    this.#lieDown(dt);
    this.#showFigure();
    this.figure.hold(this.stance?.holds ?? (this.speed < 1 || CARRIED.includes(this.pose) ? HELD_IN[this.pose] : null));
    // 泥地、涉水和撞牆都會吃掉一部分步幅；被推走或坐船不算自己走。
    const travel = Math.hypot(this.x - before.x, this.y - before.y);
    const pace = dt > 0 ? Math.min(this.speed, travel / dt) : 0;
    // 真的被擋住才縮肩。轉身、放鍵後的慣性、坐車和受擊都不算。
    const pressing = (intent.forward || intent.right) && !this.seat && !this.isDown &&
      this.secondsSinceHurt > .5 && Math.abs(this.lean) < .6 && this.speed > .6 && pace < .22;
    this.brace += ((pressing ? 1 : 0) - this.brace) * easeFactor(dt, pressing ? 10 : 6);
    this.figure.update(dt, pace, this.isDown ? 'fallen' : this.pose, {
      brace: this.brace,
      bank: this.lean * Math.min(1, this.speed / 5),
      groundUnder:
        this.lying > 0 || this.isOnBridge || this.seat?.lift || this.seat?.height ? null : groundUnder(this.figure.mesh, floorHeight),
      seat: this.#seatUnder(),
      arm: this.stance?.arm, hit: this.hit ?? this.stance?.step,
    });
    this.#step(pace);
  }

  // 坐在多高的地方，換成身體自己的公尺
  #seatUnder() {
    if (!this.seat || this.speed > 0.5) return null;
    if (this.seat.onGround) return { isGround: true };
    if (!this.seat.sits) return null;
    const { height, footing, isAstride } = this.seat.sits;
    const local = value => (value - this.figure.mesh.position.y) / this.figure.mesh.scale.y;
    return { up: local(height), footing: footing === undefined ? undefined : local(footing), isAstride };
  }

  #steer(dt, { forward, right, runs, strolls }, yaw) {
    const amount = Math.min(1, Math.hypot(forward, right));
    const wantsToMove = amount > 0.08 && !this.isDown;
    this.wantsToMove = wantsToMove;
    const topSpeed = runs ? RUN_SPEED : WALK_SPEED;
    // 搖桿推一半以下是走路，推到底才是平常的速度
    const eased = amount < 0.5 ? STROLL_SPEED * amount * 2 : lerp(STROLL_SPEED, topSpeed, amount * 2 - 1);
    const { isFixed = false, pace: slows = 1, slide = null } = this.stance ?? {};
    const wanted = wantsToMove ? (strolls ? STROLL_SPEED * amount : eased) * slows * (this.isDrinking ? POTION.slows : 1) : 0;
    this.speed += (wanted - this.speed) * easeFactor(dt, wanted > this.speed ? 2.8 : isFixed ? 10 : 6); // 起步先走一兩步才跑起來
    if (slide) this.speed = 0;
    let stride = 1;
    this.lean = 0;
    let way = this.heading;
    if (wantsToMove && isFixed) way = yaw + Math.atan2(-right, forward); // 揮劍時身體不轉，腳照走
    else if (wantsToMove && !slide) {
      const turn = wrapAngle(yaw + Math.atan2(-right, forward) - this.heading);
      // 掉頭先收步，身體轉回前進方向才重新放開；小幅修正方向不減速。
      const limit = dt * 9;
      this.heading += clamp(turn * easeFactor(dt, 12), -limit, limit);
      stride = 1 - 0.84 * smoothstep(0.45, 2.2, Math.abs(turn));
      this.lean = turn;
      way = this.heading;
    }
    const wading = smoothstep(0.05, WADES_TO, waterDepth(this.x, this.y));
    const pace = stride * this.speed * (1 - 0.32 * surfaceAt(this.x, this.y, 'mud')) * (1 - 0.42 * wading);
    this.x += (Math.cos(way) * pace + this.push.x + (slide?.x ?? 0)) * dt;
    this.y += (Math.sin(way) * pace + this.push.y + (slide?.y ?? 0)) * dt;
    const hit = this.hit;
    if (hit && (slide || this.isDown || this.seat || hit.time >= hit.seconds)) this.hit = null;
    if (this.hit) {
      const by = advanceStep(hit, dt);
      this.x += hit.x * by;
      this.y += hit.y * by;
      hit.left = hit.y * Math.cos(this.heading) - hit.x * Math.sin(this.heading);
      hit.ahead = hit.x * Math.cos(this.heading) + hit.y * Math.sin(this.heading);
    }
    this.push.x *= Math.exp(-dt * 5);
    this.push.y *= Math.exp(-dt * 5);
  }

  #pushOutOfSolids() {
    for (const solid of [...this.solids, ...this.people.solids, ...trunksNear(this.x, this.y)]) {
      const away = distance(this, solid);
      const reach = solid.radius + BODY_RADIUS;
      if (!(away < reach) || away < 0.001) continue; // 還沒有座標的（NaN）也跳過
      this.x = solid.x + ((this.x - solid.x) / away) * reach;
      this.y = solid.y + ((this.y - solid.y) / away) * reach;
    }
  }

  #stopAtFences(before) {
    let says = null; // 每種擋法自己說該怎麼走；沒說的（院子的矮牆）就安靜擋著
    for (const wall of this.walls) if (stopAtWall(this, before, wall, BODY_RADIUS + RAIL)) says ??= wall.says;
    if (!says || this.metWalls.has(says)) return;
    this.metWalls.add(says);
    this.onBlocked(says);
  }

  #positionOnBridge({ x, y } = this) {
    const { bridge } = this;
    if (!bridge) return { along: 0, isOn: false };
    const dx = x - bridge.x;
    const dy = y - bridge.y;
    const along = dx * bridge.tx + dy * bridge.ty;
    const across = dx * bridge.ty - dy * bridge.tx;
    const isOn = Math.abs(along) < bridge.halfLength && Math.abs(across) < bridge.halfWidth + 0.25;
    return { along, isOn };
  }

  #stayOnLand(before) {
    const { bridge } = this;
    const { along, isOn } = this.#positionOnBridge();
    this.isOnBridge = isOn;
    if (!isOn && !this.seat && isWater(this.x, this.y)) {
      // 退一步。退一步還在水裡（不管怎麼掉進去的），就回到最後一次站穩的地方；連那個都沒有，回到路上
      const { x, y } = this.#isInWater(before) ? (this.lastDry ?? this.#standOnRoadNear(this.x, this.y) ?? before) : before;
      Object.assign(this, { x, y });
      this.speed *= 0.5;
      this.onBlocked(MAP.waterWarning ?? '水太急。沿路找橋。');
    } else if (!this.seat) this.lastDry = { x: this.x, y: this.y };
    const blocked = this.#whyNot(this.x, this.y);
    if (blocked) {
      // 退一步還是在不能站的地方，就換到旁邊站得住的地方，不然會永遠卡著
      const isStuck = !this.seat && this.#whyNot(before.x, before.y);
      Object.assign(this, (isStuck && (this.#standNear(this.x, this.y) ?? this.#standOnRoadNear(this.x, this.y))) || before);
      this.speed = 0;
      this.onBlocked(blocked);
    }
    const ontoDeck = isOn ? smoothstep(bridge.halfLength, bridge.halfLength - 0.9, Math.abs(along)) : 0;
    const floor = floorHeight(this.x, this.y);
    // seat.height：跳在半空中，高度由外面給
    this.height = this.seat?.height ?? (isOn ? lerp(floor, bridge.height, ontoDeck) : floor) + (this.seat?.lift ?? 0);
  }

  #locate() {
    const nearest = nearestOnRoad(this.x, this.y);
    this.along = nearest.along;
    this.offRoad = nearest.distance;
    this.height ||= floorHeight(this.x, this.y);
    this.isSafe = this.isSafeAt(this);
    this.inTown = this.isSafe && SAFE_AREAS.some(({ spot, radius, isTown }) => isTown && distance(this, spot) < radius);
  }

  isSafeAt(at) {
    return SAFE_AREAS.some(({ spot, radius }) => distance(at, spot) < radius) && !this.isDangerous?.(at.x, at.y);
  }

  // 坐著休息：地上、長凳、圓木。坐船坐車不算
  get isResting() {
    return Boolean(this.seat) && !this.seat.moves && !this.isDown && this.speed < 0.5;
  }

  #recover(dt) {
    this.secondsSinceHurt += dt;
    if (!this.isAway) this.truceFor = Math.max(0, this.truceFor - dt);
    if (this.isDown) return;
    const sits = this.isResting;
    this.fire = sits ? fireNear(this, FIRES.sits) : null;
    this.mending = mendingFor({ sits, byFire: Boolean(this.fire), inTown: this.inTown, isRested: this.isRested, hasCompany: sits && Boolean(this.hasCompany?.()) });
    const before = this.life;
    for (const heal of this.heals) {
      const by = Math.min(heal.left, heal.rate * dt);
      this.life = Math.min(100, this.life + by);
      heal.left -= by;
    }
    if (this.heals.length) this.heals = this.life >= 100 ? [] : this.heals.filter(({ left }) => left > 1e-6);
    this.life = mend(this.life, dt, this.mending, { quiet: this.secondsSinceHurt, isFighting: Boolean(this.isFighting?.()) });
    this.isMending = this.life > before; // 血條照這個說「正在回」
  }

  // 閃避、挨打時跳的數字在 fight/fight.js 的 takes，它再叫這裡。受傷會被推開；倒下就在原地坐起來，太常倒才送回安全的地方
  hurt(damage, from, attacker) {
    if (this.isSafe || isLeftAlone(this)) return;
    const away = distance(this, from) || 1;
    const reaction = reactionOf(from);
    this.hit = { ...FEEL.hurt, ...reaction?.hurt, time: 0, x: (this.x - from.x) / away, y: (this.y - from.y) / away };
    // 野獸比人晚更新，這一格就要把姿勢擺好，不重走一次。
    const hit = this.hit;
    Object.assign(hit, stepAt(0), {
      left: hit.y * Math.cos(this.heading) - hit.x * Math.sin(this.heading),
      ahead: hit.x * Math.cos(this.heading) + hit.y * Math.sin(this.heading),
    });
    this.figure.update(0, this.speed, this.pose, { hit, arm: this.stance?.arm, groundUnder: groundUnder(this.figure.mesh, floorHeight) });
    this.life -= damage;
    this.secondsSinceHurt = 0;
    this.sound.at('hit', this, reaction?.sound);
    this.onHurt();
    if (this.life > 0) return;
    const now = Date.now() / 1000;
    const isAgain = now - this.fellAt < FALL.again;
    Object.assign(this, { life: 0, isDown: true, fellAt: now, heals: [], isRested: false });
    const sentTo = this.fallsHard?.(); // 倒一次就送回去的地方
    const nearest = STOPS.findLast(stop => MAP.restStops.includes(stop.id) && stop.along <= this.along + 5) ?? STOPS[0];
    this.wakesAt = sentTo ? STOPS.find(({ id }) => id === sentTo) : isAgain ? nearest : null;
    this.onFall(this.wakesAt, attacker);
  }

  // 剛在旅店住了一晚：馬上全滿
  rested() {
    if (!this.isDown) Object.assign(this, { life: 100, heals: [] });
  }

  // 在安全的地方醒來
  wakeUp(stop) {
    this.placeOnRoad(stop.along + 3);
    Object.assign(this, { life: 100, isDown: false, fellAt: -Infinity });
  }

  // 在原地坐起來
  sitUp() {
    Object.assign(this, { life: FALL.keeps, isDown: false, truceFor: FALL.peace, secondsSinceHurt: 0, seat: null, speed: 0 });
  }

  #step(pace) {
    if (this.figure.steps === this.lastStep) return;
    this.lastStep = this.figure.steps;
    if (pace > 0.6) this.sound.at('step', this, this.#surfaceUnderfoot());
  }

  #surfaceUnderfoot() {
    if (this.isOnBridge) return MAP.paving || MAP.marsh ? 'road' : 'wood';
    // 與水紋同一隻靴子，不拿兩腳中間的草脊當車轍。
    const side = this.figure.steps % 2 ? .12 : -.12;
    const x = this.x + side * Math.sin(this.heading), y = this.y - side * Math.cos(this.heading);
    if (isOnDeck(x, y)) return deckSurface(x, y);
    if (floorHeight(x, y) > groundHeight(x, y) + .1) return 'wood';
    if (waterDepth(x, y) > .06) return 'water';
    return this.footingSound(x, y);
  }

  // 躺在草地上：慢慢放平。睡了一陣子，有人來蓋了一條毯子
  #lieDown(dt) {
    const isNapping = this.pose === 'nap' && this.speed < 0.5;
    const step = this.isDown ? dt / 0.55 : isNapping ? dt / 1.4 : -dt / 0.9; // 倒下比躺下快
    this.lying = clamp((this.lying ?? 0) + step, 0, 1);
    this.asleepFor = isNapping ? (this.asleepFor ?? 0) + dt : 0;
    if (this.asleepFor > 8 && !this.blanket) {
      this.blanket = blanketFor('traveller');
      this.blanket.rotation.y = 0;
      this.scene.add(this.blanket);
    }
    if (!this.blanket) return;
    this.blanket.visible = this.asleepFor > 8 && !this.isHidden;
    const back = 0.62;
    this.blanket.position.set(this.x - Math.cos(this.heading) * back, this.height, -(this.y - Math.sin(this.heading) * back));
    this.blanket.rotation.y = this.heading + Math.PI / 2;
  }

  #showFigure() {
    const { mesh } = this.figure;
    const flat = smoothstep(0, 1, this.lying);
    mesh.visible = !this.isHidden;
    mesh.position.set(this.x, this.height + 0.13 * flat, -this.y);
    mesh.rotation.set((-Math.PI / 2) * flat, this.heading + Math.PI / 2, 0, 'YXZ');
  }
}
