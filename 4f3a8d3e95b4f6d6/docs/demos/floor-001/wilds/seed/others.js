// 別的玩家：把附近的人畫出來。外殼要玩家分享位置時才載入（host.js）；直接打開這一層不會用到。
// 只知道「p7 在哪、面向哪、在做什麼、外觀 0～7」，不知道是誰。他們只是畫面：不擋路、不擋鏡頭、不進打鬥和任務。
// 身體是居民的衣櫥拼的（meet-looks.js），揮劍借旅人那一套（people/sword-arm.js）。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { NOWHERE, ROOM, isBetween, isFree, shareTriangles, standApart, waveTarget } from '../../../../shared/other-players/rules.js';
import { createSigns } from '../../../../shared/other-players/signs.js';
import { groundUnder } from '../beasts/footing.js';
import { MOVES, SHINES_AT } from '../fight/moves.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { LOOKS } from '../people/looks.js';
import { Person } from '../people/person.js';
import { POSES } from '../people/poses.js';
import { SwordArm, swingAt } from '../people/sword-arm.js';
import { NO_SWORD, SWORDS, swordNamed } from '../people/swords.js';
import { WEAPONS } from '../people/weapons.js';
import { floorHeight } from '../places/floors.js';
import { seatNear } from '../places/seats.js';
import { coarserIndex } from '../view/far-figures.js';
import { fadeableMaterial } from '../view/fade.js';
import { MEET_LOOKS, nameOf } from './meet-looks.js';
import { ACTS } from './whereabouts.js';

Object.assign(LOOKS, MEET_LOOKS);
// 跟居民說話：手跟著話動
POSES.converse = t => ({
  sway: 1,
  ArmUpperR: [-0.28 + 0.1 * Math.sin(t * 1.9), 0, -0.2],
  ArmLowerR: [-1.05 + 0.22 * Math.sin(t * 2.7), 0, 0],
  head: [0.05 * Math.sin(t * 2.3), 0.08 * Math.sin(t * 0.9), 0],
});

const SIMPLE = [38, 15]; // 從頭到腳分成幾格：走遠的、只剩人形的
const FAR = { desktop: [26, 48], laptop: [12, 26], phone: [9, 22] }; // 這麼遠以內用完整的、簡單的
const LOOKS_EVERY = 12; // 每隔幾格畫面重新分一次面數
const FOLLOWS = 14; // 畫面上的位置多快跟上：把一段一段的直線磨圓
const TELEPORTS = 3.5; // 差這麼遠就不是走過去的
const STEPS_ASIDE = 1.2; // 讓開、走回來時每秒幾公尺
const STILL = 0.3;
const SETTLES = 0.6; // 自己站定這麼久，旁邊疊著的人才讓開
const TOO_CLOSE = 0.55; // 疊在自己身上、貼到鏡頭前的不畫
const LENS = 1.7;
const FIGHT_ROOM = 3.4; // 自己在打的時候，面前這麼近的人變淡，才看得到野豬
const FAINT = 0.3;
const PUTS_AWAY = 5; // 停手幾秒後把劍收起來
const WAVES_FOR = 2.2;
const COMBO = ['basic', 'basic', 'basic', 1, 'basic', 'basic', 0]; // 伺服器只說「在打」，招式自己排
const SHOWS_BLOWS = 24;
const BLOW_ROOM = 5; // 離鏡頭這麼近的劍光會蓋掉半個畫面
const SIGNS_WITHIN = 55;
const TALL = 1.98; // 記號浮在多高，乘上身高；坐在地上、椅子上時低這麼多
const LOWER = { ground: 0.78, bench: 0.38 };
const GROUND = { isGround: true };
const ON_SEAT = 0.3; // 離椅子這麼近，就是坐在上面

export class Others {
  // people：scene-people.js 的 createPeople()，外殼說的話都進那裡
  constructor({ people, player, stage, townsfolk, fight, safe }) {
    const { quality } = townsfolk;
    Object.assign(this, { people, player, stage, quality, fight, scene: stage.scene });
    this.most = quality.people.others;
    this.all = new Map(); // 代號 → 他現在的樣子
    this.spare = new Map(Object.keys(MEET_LOOKS).map(look => [look, []])); // 每種長相用過、現在沒人用的身體
    this.outfits = new Map();
    this.signs = createSigns({ scene: this.scene, most: this.most, safe });
    this.turn = this.rested = this.made = 0;
    this.mine = null; // 自己正在揮手：對著誰、還有幾秒
    this.box = new THREE.Frustum();
    this.matrix = new THREE.Matrix4();
    this.ball = new THREE.Sphere();
  }

  // ---- 身體。一格最多做一件費時的事，走路才不會頓

  // 一種長相配一把劍：形狀共用，只有腰上那一段的顏色不同
  #outfitOf(look, whole, sword) {
    const key = `${look} ${sword}`;
    if (this.outfits.has(key)) return this.outfits.get(key);
    const { position, uv } = whole.attributes;
    const [from, to] = whole.userData.sword ?? [0, 0];
    let mouth = -Infinity;
    for (let i = from; i < to; i++) mouth = Math.max(mouth, position.getY(whole.index.getX(i)));
    const isHilt = i => position.getY(whole.index.getX(i)) > mouth - 0.17; // 柄那一截在鞘口上面
    const color = this.#dye(whole, sword, [from, to], isHilt);
    // 三角形裡劍的那些，照 drops 說的拿掉
    const without = drops => {
      const kept = [...whole.index.array];
      for (let i = to - 3; i >= from; i -= 3) if (drops(i)) kept.splice(i, 3);
      return kept;
    };
    const share = index => {
      const made = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(whole.attributes)) made.setAttribute(name, name === 'color' ? color : attribute);
      made.setIndex(index);
      made.boundingSphere = whole.boundingSphere;
      return made;
    };
    const sortOf = cells => i => (cells === SIMPLE[0] ? [Math.floor(uv.getX(i) * 7), Math.floor(uv.getY(i) * 7), Math.round((color.getX(i) + 2 * color.getY(i) + 4 * color.getZ(i)) * 3)].join() : Math.round((color.getX(i) + 2 * color.getY(i) + 4 * color.getZ(i)) * 1.5));
    const finest = share(sword === NO_SWORD ? without(() => true) : whole.index);
    const shapes = [finest, ...SIMPLE.map(cells => share(coarserIndex(position, finest.index, cells, sortOf(cells))))];
    // 拔出來的時候，腰上只剩劍鞘
    const drawn = sword === NO_SWORD ? finest : share(without(i => isHilt(i) && isHilt(i + 1) && isHilt(i + 2)));
    const outfit = { shapes, drawn, costs: shapes.map(shape => shape.index.count / 3) };
    this.outfits.set(key, outfit);
    return outfit;
  }

  // 鞘照那一把的顏色；講究的鞘，下面三分之一包金屬，披風底下露出來的就是這一段
  #dye({ attributes: { color, position }, index }, sword, [from, to], isHilt) {
    if (sword === NO_SWORD || sword === 'starter') return color; // 衣櫥裡原本的樣子就是起始的那把
    const { colour, mouth, rich } = WEAPONS[SWORDS[sword]].sheath;
    const [fittings, leather] = [mouth ?? colour, colour].map(hex => new THREE.Color(hex));
    const heights = Array.from({ length: to - from }, (_, i) => position.getY(index.getX(from + i)));
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    const isTip = i => rich && position.getY(index.getX(i)) < low + (high - low) * 0.28;
    const dyed = color.clone();
    for (let i = from; i < to; i++) {
      const { r, g, b } = isHilt(i) || isTip(i) ? fittings : leather;
      dyed.setXYZ(index.getX(i), r, g, b);
    }
    return dyed;
  }

  #makeBody(look) {
    const person = new Person(look, { detail: this.quality.people.detail, seed: this.made++ * 0.37, name: 'other' });
    const { mesh, body } = person;
    const { material, fade } = fadeableMaterial(mesh.material);
    mesh.material = material;
    mesh.visible = false;
    mesh.receiveShadow = Boolean(this.quality.shadows);
    mesh.userData.keepsShape = true; // 遠近的細節這裡自己管（view/far-figures.js 不碰）
    const { list, restWorld, bones } = body;
    const arm = new SwordArm({
      mesh,
      rig: Object.fromEntries(list.map(bone => [bone.name, bone])),
      limbs: { sockets: bones, rest: new Map(list.map((bone, i) => [bone.name, { turn: restWorld[i] }])) },
    });
    this.scene.add(mesh);
    return { person, mesh, fade, arm, look, whole: mesh.geometry };
  }

  // 第一個人出現之前，著色器先在背景編好
  async #compile(made) {
    this.isCompiling = true;
    made.person.getReady(['sword']);
    await Promise.all([made.mesh, ...this.signs.things].map(thing => this.stage.compileOne(thing))).catch(() => {});
    this.isReady = true;
  }

  #bodyFor(one) {
    const spare = this.spare.get(one.look).pop();
    if (spare) return spare;
    if (this.hasWorked) return null;
    this.hasWorked = true;
    const made = this.#makeBody(one.look);
    if (!this.isCompiling) this.#compile(made);
    return made;
  }

  // 換劍馬上看得到。外殼沒說的就是起始的那把
  #arm({ made, look, p }) {
    const sword = p.hand === NO_SWORD ? NO_SWORD : swordNamed(p.hand);
    if (made.sword === sword) return;
    if (!this.outfits.has(`${look} ${sword}`)) {
      if (made.outfit && this.hasWorked) return; // 這一格已經做過費時的事：下一格再換
      this.hasWorked = true;
    }
    Object.assign(made, { sword, outfit: this.#outfitOf(look, made.whole, sword) });
    if (sword !== NO_SWORD) made.person.wield(sword);
  }

  #putAway(one) {
    this.all.delete(one.who);
    one.swing = null; // 他的劍光也收掉
    if (!one.made) return;
    one.made.mesh.visible = false;
    one.made.person.hold(null);
    this.spare.get(one.look).push(one.made);
  }

  clear() {
    this.people.clear();
    for (const one of [...this.all.values()]) this.#putAway(one);
    this.signs.clear();
  }

  // ---- 每一格，在鏡頭擺好之後。isHidden：正在跟居民說話，畫面留給那個人

  // pointed：外殼的清單選到的人，一定畫、亮起來
  update(dt, { isHidden, pointed = null }) {
    const { player, stage } = this;
    const { camera } = stage;
    this.hasWorked = false;
    this.rested = player.speed < STILL ? this.rested + dt : 0;
    const here = this.people.now().map(p => ({ p, x: p.x, y: -p.z })).map(at => ({ ...at, away: distance(at, player) }));
    const isPointed = ({ p }) => p.who === pointed;
    here.sort((a, b) => isPointed(b) - isPointed(a) || a.away - b.away).splice(this.most);
    const names = new Set(here.map(({ p }) => p.who));
    for (const one of [...this.all.values()]) if (!names.has(one.who)) this.#putAway(one);
    for (const { p, x, y, away } of here) {
      if (!this.all.has(p.who)) this.all.set(p.who, { who: p.who, look: nameOf(p.look), turn: hash(Number(p.who.slice(1)) || 0, 3) * TAU, aside: { ...NOWHERE }, slot: NOWHERE, speed: 0, seat: null, sat: 0, seen: 0, tier: null, owed: 0, drawnFor: 0, ready: 0, beat: 0 });
      const one = this.all.get(p.who);
      Object.assign(one, { p, away, at: { x, y, heading: p.heading } });
      if (!one.made) one.made = this.#bodyFor(one);
      if (one.made) this.#arm(one);
    }
    const near = here.map(({ p }) => this.all.get(p.who));
    this.#standApart(near);
    for (const one of near) this.#move(one, dt);
    for (const one of near) this.#sit(one, dt);
    this.#wave(dt, near);
    camera.updateMatrixWorld();
    this.box.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = { x: camera.position.x, y: -camera.position.z, height: camera.position.y };
    near.forEach((one, i) => this.#look(one, i, dt, eye, isHidden));
    if (this.turn++ % LOOKS_EVERY === 0) this.#shareTriangles(near);
    near.forEach((one, i) => this.#pose(one, i, dt));
    this.signs.update(dt, near.filter(one => one.made && ((one.seen > 0.05 && one.away < SIGNS_WITHIN) || (isPointed(one) && !isHidden))).map(one => ({
      x: one.x,
      y: one.height + (TALL - one.sat) * one.made.mesh.scale.y,
      z: -one.y,
      shown: isPointed(one) ? one.p.fresh : one.seen * one.p.fresh,
      does: one.wavesFor > 0 ? 'wave' : one.p.act === ACTS.talk ? 'talk' : null,
      atMe: one.hailsMe && one.wavesFor > 0,
      mine: this.mine?.to === one,
      lit: isPointed(one),
    })), camera);
  }

  // 同一點站了好幾個人：各讓開一點。先來的不動；自己走過去穿過他們也不動，站定了才讓
  #standApart(near) {
    const { player } = this;
    const me = this.rested > SETTLES ? [player] : [];
    const taken = [];
    for (const one of [...near].sort((a, b) => (a.who < b.who ? -1 : 1))) {
      const { at, p } = one;
      if (p.speed > STILL) {
        Object.assign(one, { slot: NOWHERE, from: null });
        continue;
      }
      const stands = () => ({ x: at.x + one.slot.x, y: at.y + one.slot.y });
      const isNew = !one.from || distance(one.from, at) > 0.4;
      if (isNew || (!isFree(stands(), [...taken, ...me], ROOM * 0.8) && performance.now() > (one.nextTry ?? 0))) {
        one.slot = standApart(at, [...taken, player], (x, y) => player.canStandAt(x, y) && Math.abs(floorHeight(x, y) - p.y) < 0.6, one.turn);
        Object.assign(one, { from: { ...at }, nextTry: performance.now() + 500 });
      }
      taken.push(stands());
    }
  }

  #move(one, dt) {
    const { p, at, aside, slot } = one;
    const isNew = one.x === undefined;
    const [dx, dy] = [slot.x - aside.x, slot.y - aside.y];
    const left = Math.hypot(dx, dy);
    const step = isNew ? 1 : Math.min(1, (STEPS_ASIDE * dt) / (left || 1));
    aside.x += dx * step;
    aside.y += dy * step;
    const goal = { x: at.x + aside.x, y: at.y + aside.y };
    const isElsewhere = isNew || distance(goal, one) > TELEPORTS;
    if (isElsewhere) Object.assign(one, goal, { heading: p.heading, speed: 0 });
    const ease = easeFactor(dt, FOLLOWS);
    const [mx, my] = [(goal.x - one.x) * ease, (goal.y - one.y) * ease];
    one.x += mx;
    one.y += my;
    one.speed = isElsewhere || !dt ? 0 : Math.hypot(mx, my) / dt; // 腳步照畫面上真的移動了多少，才不會滑
    // 讓開的那一兩步面向走的方向，站定再轉回來；揮手時面向對方
    const wants = one.facing ? Math.atan2(one.facing.y - one.y, one.facing.x - one.x) : left > 0.25 && p.speed < STILL ? Math.atan2(dy, dx) : p.heading;
    const turn = wrapAngle(wants - one.heading);
    one.heading = wrapAngle(one.heading + clamp(turn * easeFactor(dt, 11), -9 * dt, 9 * dt));
    one.bank = turn;
    const ground = floorHeight(one.x, one.y);
    one.height = Math.abs(p.y - ground) < 0.7 ? ground : p.y; // 坡上兩點之間貼著地；橋上、樓上照他說的
  }

  // 坐著：旁邊有椅子就坐椅子，沒有就坐地上
  #sit(one, dt) {
    if (!one.p.sits) one.seat = null;
    else if (!one.seat) {
      const bench = seatNear(one, { within: ON_SEAT });
      one.seat = bench && Math.abs(bench.height - one.height - 0.45) < 0.3 ? { up: bench.height - one.height } : GROUND;
    }
    one.sat += ((one.seat ? (one.seat === GROUND ? LOWER.ground : LOWER.bench) : 0) - one.sat) * easeFactor(dt, 6);
  }

  // 揮手。自己站著就轉向最近的一位，回傳給 host.js；別人揮手時看他是對著誰
  waveMine(isStanding) {
    const near = [...this.all.values()].filter(({ seen }) => seen > 0.3);
    const to = isStanding ? near.sort((a, b) => a.away - b.away)[0] ?? null : null;
    this.mine = { left: WAVES_FOR, to };
    return to;
  }

  #wave(dt, near) {
    const { player } = this;
    if (this.mine && ((this.mine.left -= dt) <= 0 || (this.mine.to && !this.all.has(this.mine.to.who)))) this.mine = null;
    const me = { x: player.x, y: player.y };
    const spots = new Map([[me, player], ...near.map(one => [one.at, one])]);
    for (const one of near) {
      const isWaving = one.p.act === ACTS.wave;
      if (isWaving && !one.wasWaving) Object.assign(one, { wavesFor: WAVES_FOR, hails: null, drawnFor: 0, swing: null });
      one.wasWaving = isWaving;
      one.wavesFor = Math.max(0, (one.wavesFor ?? 0) - dt);
      const stands = one.wavesFor > 0 && one.p.speed < STILL;
      if (!stands) one.hails = null;
      else one.hails ??= spots.get(waveTarget(one.at, [...spots.keys()], one.seat ? () => one.at.heading : undefined)) ?? null; // 坐著的人不轉身，看不出面向誰：當作是對最近的一位
      one.facing = one.seat ? null : one.hails;
      one.hailsMe = one.hails === player;
    }
  }

  // 看不看得到他：走遠、擋住自己、貼到鏡頭前、正在打的時候站在面前
  #look(one, rank, dt, eye, isHidden) {
    const { player, fight } = this;
    const away = distance(one, player);
    const front = Math.abs(wrapAngle(Math.atan2(one.y - player.y, one.x - player.x) - player.heading));
    one.fromLens = Math.hypot(one.x - eye.x, one.y - eye.y, one.height + 1.2 - eye.height);
    const wants =
      isHidden || !this.isReady || one.tier === null || away < TOO_CLOSE || one.fromLens < LENS || isBetween(eye, player, one) ? 0
        : fight.isBusy && away < FIGHT_ROOM && front < 1.4 ? FAINT : 1;
    one.seen += (wants - one.seen) * easeFactor(dt, wants < one.seen ? 14 : 5);
    if (Math.abs(wants - one.seen) < 0.02) one.seen = wants;
  }

  // 分面數：整個畫面不超過這一檔的上限（view/quality.js 的 trianglesUpTo），近的先給
  #shareTriangles(near) {
    const { quality, stage } = this;
    const ours = near.reduce((sum, one) => sum + (one.drew ?? 0), 0);
    const room = (quality.trianglesUpTo ?? Infinity) - stage.stats().triangles + ours;
    const casts = quality.people.castShadows ? Math.min(3, quality.people.castShadows) : 0;
    const has = near.filter(({ made }) => made);
    const asks = has.map((one, i) => {
      const finest = FAR[quality.name].findIndex(far => one.away < far * (one.tier === 0 ? 1.12 : 1));
      return { costs: one.made.outfit.costs.map(cost => cost * (i < casts ? 2 : 1)), finest: finest < 0 ? 2 : finest };
    });
    shareTriangles(asks, room).forEach((tier, i) => {
      Object.assign(has[i], { tier, casts: i < casts });
    });
  }

  #pose(one, rank, dt) {
    const { made, p } = one;
    one.drew = 0;
    if (!made) return;
    const { person, mesh, fade, arm, outfit } = made;
    const seen = one.seen * p.fresh;
    one.owed += dt;
    mesh.visible = seen > 0.02;
    fade.value = seen;
    this.#strike(one, dt);
    if (!mesh.visible) return;
    mesh.position.set(one.x, one.height, -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    mesh.castShadow = Boolean(one.casts) && seen > 0.6;
    this.ball.set(mesh.position, 2.4);
    const isOnScreen = this.box.intersectsSphere(this.ball);
    if (isOnScreen) one.drew = outfit.costs[one.tier ?? 2] * (mesh.castShadow ? 2 : 1);
    // 背後的人不擺姿勢；遠的隔幾格擺一次，欠的時間一起補
    const isOut = one.drawnFor > 0 && !(one.wavesFor > 0) && !one.seat && p.act !== ACTS.talk;
    mesh.geometry = one.tier === 0 && isOut ? outfit.drawn : outfit.shapes[one.tier ?? 2];
    const [close, far] = FAR[this.quality.name];
    const every = one.away < close || one.swing?.isLit ? 1 : one.away < far ? 2 : 3; // 有劍光的每格都擺：劍光照劍尖走過的地方畫，隔幾格就畫不出來
    if ((!isOnScreen && !mesh.castShadow) || (this.turn + rank) % every) return;
    const owed = Math.min(0.1, one.owed);
    one.owed = 0;
    const running = clamp((one.speed - 0.4) / 1.2, 0, 1);
    const { swing } = one;
    one.ready += ((isOut ? 1 - running : 0) - one.ready) * easeFactor(owed, 10);
    const pose = one.wavesFor > 0 ? (one.seat ? 'sitgreet' : 'greet') : one.seat ? 'sit' : swing ? (swing.key === 2 ? 'chop' : swing.mirrored ? 'lungeback' : 'lunge') : isOut ? 'guard' : p.act === ACTS.talk ? 'converse' : 'stand';
    person.hold(isOut && seen > 0.5 && made.sword !== NO_SWORD ? 'sword' : null);
    const watches = !one.speed && distance(one, this.player) < 5 ? wrapAngle(Math.atan2(this.player.y - one.y, this.player.x - one.x) - one.heading) : 0;
    person.glance = { yaw: Math.abs(watches) < 1.4 && !isOut && p.act !== ACTS.talk ? watches * 0.8 : 0, tilt: 0 }; // 走近了會看一眼
    person.update(owed, one.speed, pose, { bank: one.bank * Math.min(1, one.speed / 5), groundUnder: one.away < 20 ? groundUnder(mesh, floorHeight) : null, seat: one.seat && (one.seat.isGround ? one.seat : { up: one.seat.up / mesh.scale.y }) });
    if (isOut || one.ready > 0.01) arm.apply({ ready: one.ready, swing: swing && swingAt(swing.key, swing.share, swing) });
  }

  // 伺服器說「在打」的時候一直揮，說停了就把這一招揮完，過一會收劍
  #strike(one, dt) {
    const strikes = one.p.act === ACTS.fight;
    one.drawnFor = strikes ? PUTS_AWAY : Math.max(0, one.drawnFor - dt);
    if (!one.swing) {
      if (!strikes) return;
      const key = COMBO[one.beat++ % COMBO.length];
      const isBack = key === 'basic' && one.beat % 2 === 0;
      one.swing = { key, about: MOVES[key], share: 0, roll: MOVES[key].roll, mirrored: isBack, chained: isBack, chains: true };
    }
    const { swing } = one;
    const about = MOVES[swing.key];
    const before = swing.share;
    swing.share += dt / about.lasts;
    swing.chains = strikes;
    if (before < SHINES_AT && swing.share >= SHINES_AT && one.away < SHOWS_BLOWS && one.fromLens > BLOW_ROOM && one.seen > 0.5) this.#shine(one, about, swing);
    if (swing.share >= 1) one.swing = null;
  }

  // 劍光。一池只有三片，留一片以上給自己
  #shine(one, about, swing) {
    const { effects, sound } = this.fight;
    if (effects.slashes.filter(({ mesh }) => !mesh.visible).length > 1) {
      effects.slash({ move: swing, tint: about.tint, wielder: { figure: one.made.person, move: () => one.swing } }); // 跟著他的劍尖
      swing.isLit = true;
    }
    sound.at('swish', one, 0.9);
  }

  // 檢查用：現在畫了誰、在哪
  get drawn() {
    return [...this.all.values()].map(({ who, look, seat, x, y, at, heading, speed, seen, tier, away, p, hailsMe, wavesFor, made, swing }) => ({ who, look, seat, x, y, at, heading, speed, seen, tier, away, act: p.act, hailsMe, wavesFor, isUp: Boolean(made?.mesh.visible), phase: made?.person.body.phase, swing: swing?.key ?? null }));
  }
}
