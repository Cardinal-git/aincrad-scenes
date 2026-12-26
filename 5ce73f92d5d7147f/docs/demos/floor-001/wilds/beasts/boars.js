// 野豬群：照作息表過日子，看見玩家才有反應。
// 心情：calm 平常、watch 看著你、threat 刨地、charge 衝撞、spent 衝完喘氣、flee 小豬逃跑；被劍打到：hurt 縮一下、down 倒在地上。
import { clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { FEEL } from '../fight/feel.js';
import { stopAtWall } from '../lib/walls.js';
import { BoarBody } from './boar-body.js';
import { Foe } from './foe.js';
import { createFurMaterial } from './fur.js';
import { groundUnder, raiseDust, standOnGround, throwSoil } from './footing.js';
import { strayPlace } from './strays.js';
import { groupCentre, pointOnTrail, trailBetween } from './trails.js';

const FEET_MATTER_WITHIN = 30; // 這麼近才逐隻腳貼地
const WATCH_WITHIN = 9;
const THREATEN_WITHIN = 2.4;
const CHARGE_IF_WITHIN = 6.5;
const CHARGE_SPEED = 6.8;
const CHARGE_SECONDS = 1.55;
const PAWING_SECONDS = 1.9;
const BOLD_PAWING = 2.2; // 刨得比青野豬久，讓人來得及看到、讓開
const HIT_WITHIN = 1.0;
const HIT_DAMAGE = 14;
// 被打過就會一直追著衝，直到走遠或過了這麼多秒。還手的節奏照第 28 層的 animals.js（@clktease）
const LIFE = 160;
const ANGRY_FOR = 22;
const ANGRY_WITHIN = 26;
const ANGRY_PAWING = 0.9;
const ANGRY_CHARGE_WITHIN = 13;
const FLINCHES = 0.35;
const LIES_FOR = 1.5; // 被垂直斬打倒
// 老野豬：同一個模型放大兩成、毛色深。只有牠會自己過來。血和傷害照 F001_WILD_FOES.md 第 4 節
const OLD = { kind: 'old-boar', name: '老野豬', life: 210, damage: 17, bigger: 1.2, shade: 0.5, alike: 'boar' };
const BOLD_WITHIN = 12; // 這麼近就刨地。哪幾頭會，見 roam-table.js
const COMES_BACK = 240; // 秒。打倒之後，過這麼久、玩家也不在旁邊，才會再出現

// 模型大小 1 時身長約 1.8 公尺。成豬約 1.4～1.5 公尺，帶崽的母豬約 1.7
const sizeOf = (index, { isSow, young }) => {
  if (young) return 1.12 + 0.1 * index;
  return isSow ? 0.94 : 0.77 + 0.04 * hash(index, 5);
};
const SNOUT_REACH = 0.85; // 鼻子在身體前面多遠
const ELBOW_ROOM = 0.75;
const SHOULDER = 0.45; // 衝撞時離欄杆多近會停住

// 在哪裡待過，身上沾多少泥
const MUD_AT = { wallow: 1, field: 0.62, 'log-bridge': 0.3 };
const mudFor = group => MUD_AT[group.at] ?? (group.doing === 'travel' ? 0.7 : 0.06);

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

class Boar extends Foe {
  constructor(body, { groupId, index, young }) {
    super({ kind: 'boar', name: '野豬', life: LIFE, tall: 0.9, comesBack: COMES_BACK, angryFor: ANGRY_FOR });
    Object.assign(this, { body, groupId, index, young });
    this.pose = 'stand';
    this.mood = 'calm';
    this.moodSeconds = 0;
    this.walking = false; // awake：玩家走近才開始自己動
    this.pendingTime = 0;
  }

  // 正衝著人來
  get isComing() {
    return this.mood === 'threat' || this.mood === 'charge';
  }

  // 刨地：快要衝了。幾秒後衝，沒有就是 null
  get chargesIn() {
    return this.mood === 'threat' ? this.moodSeconds : null;
  }

  flinch({ floors }) {
    if (floors) this.setMood('down', LIES_FOR);
    else if (this.mood !== 'charge' && this.mood !== 'down') this.setMood('hurt', FLINCHES); // 衝起來了，停不住
  }

  calmDown() {
    this.setMood('calm', 0);
  }

  setMood(mood, seconds) {
    this.mood = mood;
    this.moodSeconds = seconds;
  }
}

export class BoarHerds {
  // placeInHerd(群, 第幾頭, 時鐘, 玩家)：這一頭該站哪、面向哪、擺什麼姿勢；walls：衝撞時會被擋住的欄杆
  // strays：不跟群的，見 strays.js；canStandAt(x, y)：牠們走得到的地方
  constructor({ scene, quality, groups = [], placeInHerd, strays = [], canStandAt = () => true, walls = [], puffs, sound, hurtPlayer }) {
    Object.assign(this, { quality, placeInHerd, canStandAt, walls, puffs, sound, hurtPlayer });
    this.coats = {};
    this.boars = [];
    const low = quality.name === 'phone';
    for (const group of groups) {
      this.coats[group.id] = createFurMaterial();
      const isSow = group.id === 'sow';
      const count = low ? Math.min(group.count, isSow ? 2 : 4) : group.count;
      for (let index = 0; index < count; index++) {
        const young = isSow && index > 0;
        const size = sizeOf(index, { isSow, young });
        const seed = hash(index, 9, group.id.length);
        const body = new BoarBody({ simple: quality.name !== 'desktop', material: this.coats[group.id].material, young, size, seed });
        body.mesh.visible = false;
        scene.add(body.mesh);
        this.boars.push(new Boar(body, { groupId: group.id, index, young }));
      }
    }
    if (strays.length) this.coats.stray = createFurMaterial();
    strays.forEach((home, index) => {
      const body = new BoarBody({ simple: quality.name !== 'desktop', material: this.coats.stray.material, size: sizeOf(index, {}), seed: hash(index, 9, 5) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      this.boars.push(Object.assign(new Boar(body, { groupId: 'stray', index, young: false }), { home, comesBack: home.comesBack ?? COMES_BACK }));
    });
    this.mother = this.boars.find(boar => boar.groupId === 'sow' && boar.index === 0);
  }

  // 四處走動的 count 頭：先備好身體，站哪由 roam.js 決定。還沒輪到的不在場上
  addRoamers(count, scene, { isOld = false } = {}) {
    const coat = isOld ? 'old' : 'stray';
    this.coats[coat] ??= createFurMaterial();
    if (isOld) this.coats.old.material.color?.setScalar(OLD.shade);
    const added = Array.from({ length: count }, (_, i) => {
      const index = i + 2;
      const body = new BoarBody({ simple: this.quality.name !== 'desktop', material: this.coats[coat].material, size: sizeOf(index, {}) * (isOld ? OLD.bigger : 1), seed: hash(index, 9, 6) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      const boar = Object.assign(new Boar(body, { groupId: 'stray', index, young: false }), { roams: true, isOut: false, home: null });
      if (isOld) Object.assign(boar, { kind: OLD.kind, name: OLD.name, life: OLD.life, fullLife: OLD.life, ownLife: OLD.life, damage: OLD.damage, alike: OLD.alike, tall: 1.1 });
      return boar;
    });
    this.boars.push(...added);
    return added;
  }

  get anyAngry() {
    return this.boars.some(boar => boar.mood === 'charge' || boar.mood === 'threat');
  }

  // 劍打得到的。帶崽的母豬和小豬不算：她只會趕人，不會被打倒
  get targets() {
    return this.boars.filter(boar => boar.awake && !boar.isGone && boar.groupId !== 'sow');
  }

  get family() {
    return this.boars.filter(boar => boar.awake && boar.groupId === 'sow');
  }

  sleepAll() {
    for (const boar of this.boars) boar.awake = false;
  }

  update(dt, groupsById, player, clock, snap) {
    const within = this.quality.beasts.simulateWithin;
    for (const boar of this.boars) {
      if (boar.roams && !boar.isOut) continue;
      if (boar.stayAway(dt, player)) continue;
      if (boar.rises > 0) boar.rises -= dt;
      const group = boar.home ? { doing: !boar.roams && groupsById.boars?.doing === 'sleep' ? 'sleep' : 'stray' } : groupsById[boar.groupId];
      const isFar = distance(boar.home ?? groupCentre(group), player) > within + 30 && distance(boar, player) > within;
      const goal = boar.home ? this.#strayGoal(boar, group, clock) : this.#goalOf(boar, group, clock, player);
      if (!boar.awake || isFar) this.#putInPlace(boar, group, goal, !isFar);
      else this.#live(boar, group, goal, player, dt, clock);
    }
    this.#show(player, within, dt);
    for (const [groupId, coat] of Object.entries(this.coats)) {
      const target = mudFor(groupsById[groupId] ?? {});
      coat.setMud(coat.mud.value + (target - coat.mud.value) * (snap ? 1 : easeFactor(dt, 0.4)));
    }
  }

  #strayGoal(boar, group, clock) {
    if (boar.rises > 0) return { x: boar.home.x, y: boar.home.y, heading: boar.home.seed, pose: 'sit' }; // 剛輪到牠：從草裡站起來
    const place = strayPlace(boar.home, group.doing === 'sleep' ? 0 : clock, this.canStandAt);
    return group.doing === 'sleep' ? { ...place, pose: 'lie' } : place;
  }

  #goalOf(boar, group, clock, player) {
    if (group.doing !== 'travel') return this.placeInHerd(group, boar.index, clock, player);
    const trail = trailBetween(group.from, group.at);
    const p = pointOnTrail(trail, group.progress * trail.length - boar.index * 2.1 + 3); // 排成一列
    return {
      x: p.x + Math.sin(boar.index * 2) * 0.8,
      y: p.y + Math.cos(boar.index * 2) * 0.8,
      heading: p.heading,
      pose: 'stand',
      moving: true,
    };
  }

  #putInPlace(boar, group, goal, awake) {
    boar.awake = awake;
    boar.x = goal.x;
    boar.y = goal.y;
    boar.heading = goal.heading;
    boar.speed = group.doing === 'travel' ? 2 : 0;
    boar.pose = goal.pose;
    boar.mood = 'calm';
  }

  #live(boar, group, goal, player, dt, clock) {
    const near = distance(boar, player);
    // 跑步聽得最遠，站著不動幾乎不驚動牠
    const loudness = player.speed > 5.5 ? 1.75 : player.speed > 1 ? 1 : 0.55;
    // 正趕著歸隊，顧不得盯著人看
    const isHurrying = Boolean(goal.hurries) && distance(boar, goal) > 1.5 && boar.mood === 'calm';
    if (!isHurrying) this.#feel(boar, group, player, near, loudness, dt, clock);
    const intent = this.#decide(boar, goal, player, near, dt);
    this.#move(boar, intent, dt);
    this.#keepApart(boar, player, near, dt);
    this.#makeMess(boar, near, dt);
  }

  // 依距離與聲音換心情
  #feel(boar, group, player, near, loudness, dt, clock) {
    boar.moodSeconds -= dt;
    boar.anger = player.isSafe || near > ANGRY_WITHIN ? 0 : Math.max(0, boar.anger - dt);
    const guardsYoung = boar === this.mother
      && this.boars.some(other => other.young && other.awake && distance(other, player) < 4.5);
    if (!boar.anger) boar.isStruck = false;
    const mayCome = boar.isBold && !(boar.rises > 0) && boar.mayCome(player);
    if (boar.isBold && boar.anger && !boar.isStruck && !mayCome) {
      boar.anger = 0; // 人回到路上了：停下來
      if (boar.mood === 'threat' || boar.mood === 'charge') boar.setMood('spent', 1.2);
    }
    const comesOver = mayCome && near < BOLD_WITHIN;
    const tooClose = comesOver || (boar === this.mother && near < THREATEN_WITHIN * loudness); // 青野豬不惹牠就不理人
    if (comesOver && !boar.anger && (boar.mood === 'calm' || boar.mood === 'watch')) {
      this.#threaten(boar, BOLD_PAWING);
      boar.anger = boar.angryFor; // 之後和被打過一樣
    }

    if (boar.anger && near < ANGRY_CHARGE_WITHIN && (boar.mood === 'calm' || boar.mood === 'watch')) this.#threaten(boar);
    else if (boar.mood === 'calm' && group.doing !== 'sleep') {
      if (boar.young) {
        if (near < 6 * loudness) {
          boar.setMood('flee', 2.5);
          this.sound.at('squeal', boar);
        }
      } else if (tooClose || (guardsYoung && near < 8)) {
        this.#threaten(boar);
      } else if (near < WATCH_WITHIN * loudness && boar.pose !== 'lie') {
        boar.setMood('watch', 1.6 + hash(boar.index, Math.floor(clock)) * 1.4);
      }
    } else if (boar.mood === 'watch' && (tooClose || (guardsYoung && near < 7))) {
      this.#threaten(boar);
    }

    if (boar.moodSeconds > 0) return;
    if (boar.mood === 'threat' && near < (boar.anger ? ANGRY_CHARGE_WITHIN : CHARGE_IF_WITHIN) && !player.isSafe) {
      boar.setMood('charge', CHARGE_SECONDS);
      boar.chargeHeading = headingTo(boar, player); // 只直直衝，往旁邊讓就躲得開
      boar.hasHit = boar.isHalted = false;
      this.sound.at('charge', boar);
    } else if (boar.mood === 'charge') {
      boar.setMood('spent', boar.anger ? 1.4 : 2.4);
    } else if (boar.anger && near < ANGRY_CHARGE_WITHIN) {
      this.#threaten(boar); // 縮一下、喘完、爬起來：再來一次
    } else if (boar.anger && boar.mood !== 'watch') {
      boar.setMood('watch', 1.5); // 跑遠了，衝不到：看著，不追；走回來牠還記得
    } else if (boar.mood === 'watch' && near < WATCH_WITHIN * loudness) {
      boar.moodSeconds = 1.2;
    } else {
      boar.mood = 'calm';
    }
  }

  #threaten(boar, seconds = boar.anger ? ANGRY_PAWING : PAWING_SECONDS) {
    boar.setMood('threat', seconds);
    this.sound.at('snort', boar);
  }

  // 這一刻想面向哪、走多快、擺什麼姿勢
  #decide(boar, goal, player, near, dt) {
    const toPlayer = headingTo(boar, player);
    switch (boar.mood) {
      case 'watch': {
        const glance = clamp(wrapAngle(toPlayer - boar.heading), -0.7, 0.7) * 0.5;
        return { pose: 'look', heading: boar.heading + glance, turnRate: 1.2, speed: 0 };
      }
      case 'threat':
        if (Math.random() < dt * 14) raiseDust(this.puffs, boar, 2, 0.3, FEEL.dust); // 遠看、小畫面也要看得出來
        return { pose: 'threat', heading: toPlayer, turnRate: 3.4, speed: 0 };
      case 'charge':
        if (near < HIT_WITHIN && !boar.hasHit) {
          boar.hasHit = true;
          if (this.hurtPlayer(boar.damage ?? HIT_DAMAGE, boar, boar.name)) this.#stopAt(player, boar, near);
        }
        if (boar.isHalted) return { pose: 'stand', heading: boar.heading, turnRate: 0, speed: 0 };
        if (Math.random() < dt * 22) raiseDust(this.puffs, boar, 1, 0.25, FEEL.dust);
        return { pose: 'charge', heading: boar.chargeHeading, turnRate: 9, speed: CHARGE_SPEED };
      case 'hurt':
        return { pose: 'threat', heading: boar.heading, turnRate: 1, speed: 0 };
      case 'down':
        return { pose: 'lie', heading: boar.heading, turnRate: 0, speed: 0 };
      case 'spent':
        return { pose: 'stand', heading: boar.heading, turnRate: 2.6, speed: 0 };
      case 'flee': {
        const canReachMother = this.mother?.awake && distance(boar, this.mother) > 1.2 && distance(this.mother, player) > 2;
        const heading = canReachMother ? headingTo(boar, this.mother) : toPlayer + Math.PI;
        return { pose: 'stand', heading, turnRate: 7, speed: 4.2 };
      }
      default:
        return this.#goAboutTheDay(boar, goal);
    }
  }

  // 真的撞到人：停住、彈開。只有樣子停了，這一次衝撞還是衝到原本的時間才喘氣；閃掉的照樣衝過去
  #stopAt(player, boar, near) {
    boar.isHalted = true;
    this.sound.at('halt', boar);
    boar.rebound(player, HIT_WITHIN - near);
  }

  #goAboutTheDay(boar, goal) {
    const away = distance(boar, goal);
    boar.walking = away > (boar.walking ? 0.22 : 0.9);
    if (!boar.walking) return { pose: goal.pose, heading: goal.heading, turnRate: 1.5, speed: 0 };
    let speed = away > 14 ? 3.2 : away > 4 ? 1.7 : 0.8;
    if (goal.hurries && away > 1.5) speed = 3.2;
    if (goal.moving) speed = Math.min(3.4, 0.6 + away * 0.9);
    if (boar.young) speed *= 1.25;
    return { pose: 'stand', heading: headingTo(boar, goal), turnRate: 2.6, speed };
  }

  #move(boar, intent, dt) {
    const charging = boar.mood === 'charge';
    const maxTurn = intent.turnRate * dt;
    boar.pose = intent.pose;
    boar.heading = wrapAngle(boar.heading + clamp(wrapAngle(intent.heading - boar.heading), -maxTurn, maxTurn));
    boar.speed += (intent.speed - boar.speed) * easeFactor(dt, charging ? 7 : 3.5);
    if (boar.pose === 'lie' || boar.pose === 'sit') boar.speed *= 0.8;
    const facing = charging ? 1 : Math.max(0.15, Math.cos(wrapAngle(intent.heading - boar.heading)));
    const before = { x: boar.x, y: boar.y };
    boar.x += Math.cos(boar.heading) * boar.speed * facing * dt;
    boar.y += Math.sin(boar.heading) * boar.speed * facing * dt;
    const isPushed = boar.slideBack(dt);
    if (!charging && !isPushed) return;
    for (const wall of this.walls) if (stopAtWall(boar, before, wall, SHOULDER)) boar.speed *= 0.5;
  }

  #keepApart(boar, player, near, dt) {
    if (!boar.young && boar.pose !== 'lie') {
      for (const other of this.boars) {
        if (other === boar || !other.awake || other.young || other.isGone) continue;
        const gap = distance(boar, other);
        if (gap > ELBOW_ROOM || gap < 0.01) continue;
        boar.x += ((boar.x - other.x) / gap) * dt * 0.8;
        boar.y += ((boar.y - other.y) / gap) * dt * 0.8;
      }
    }
    const bodyRadius = boar.young ? 0.28 : 0.42;
    if (near < bodyRadius + 0.35 && near > 0.01 && (boar.mood !== 'charge' || boar.isHalted)) {
      player.nudge(((player.x - boar.x) / near) * 0.05, ((player.y - boar.y) / near) * 0.05);
    }
  }

  #makeMess(boar, near, dt) {
    const snout = { x: boar.x + Math.cos(boar.heading) * SNOUT_REACH, y: boar.y + Math.sin(boar.heading) * SNOUT_REACH };
    if (boar.body.push > 0.75 && Math.random() < dt * 26) throwSoil(this.puffs, snout, 2);
    if (boar.pose === 'lie' && Math.random() < dt * 4) throwSoil(this.puffs, boar, 1);
    if (!boar.young && near < 45 && Math.random() < dt * 0.1) this.sound.at(boar.pose === 'root' ? 'root' : 'grunt', boar);
  }

  // 只畫最近的幾頭
  #show(player, within, dt) {
    const { visible } = this.quality.beasts;
    const shadowWithin = this.quality.shadows?.radius ?? 0;
    const byDistance = this.boars
      .map(boar => ({ boar, away: boar.awake && !boar.isGone ? distance(boar, player) : Infinity }))
      .sort((a, b) => a.away - b.away);
    byDistance.forEach(({ boar, away }, rank) => {
      const { body } = boar;
      const shown = rank < visible && away < within;
      body.mesh.visible = shown;
      if (!shown) return;
      body.mesh.castShadow = away < shadowWithin;
      standOnGround(body.mesh, boar);
      boar.pendingTime += dt; // 遠的不必每一格都算動作
      if (away < 60 || boar.pendingTime > 0.05) {
        body.update(boar.pendingTime, boar.speed, boar.pose, away < FEET_MATTER_WITHIN ? groundUnder(body.mesh) : null);
        boar.pendingTime = 0;
      }
    });
  }
}
