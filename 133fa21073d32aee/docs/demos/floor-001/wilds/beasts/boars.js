// 野豬群：照作息表過日子，看見玩家才有反應。
// 心情：calm 平常、watch 看著你、threat 刨地、charge 衝撞、spent 衝完喘氣、flee 小豬逃跑。
import { clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { stopAtWall } from '../lib/walls.js';
import { BoarBody } from './boar-body.js';
import { createFurMaterial } from './fur.js';
import { groundUnder, raiseDust, standOnGround, throwSoil } from './footing.js';
import { groupCentre, pointOnTrail, trailBetween } from './trails.js';

const FEET_MATTER_WITHIN = 30; // 這麼近才逐隻腳貼地
const WATCH_WITHIN = 9;
const THREATEN_WITHIN = 2.4;
const CHARGE_IF_WITHIN = 6.5;
const CHARGE_SPEED = 6.8;
const CHARGE_SECONDS = 1.55;
const PAWING_SECONDS = 1.9;
const HIT_WITHIN = 1.0;
const HIT_DAMAGE = 14;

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

class Boar {
  constructor(body, { groupId, index, young }) {
    Object.assign(this, { body, groupId, index, young });
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    this.speed = 0;
    this.pose = 'stand';
    this.mood = 'calm';
    this.moodSeconds = 0;
    this.awake = false; // 玩家走近才開始自己動
    this.walking = false;
    this.pendingTime = 0;
  }

  setMood(mood, seconds) {
    this.mood = mood;
    this.moodSeconds = seconds;
  }
}

export class BoarHerds {
  // placeInHerd(群, 第幾頭, 時鐘, 玩家)：這一頭該站哪、面向哪、擺什麼姿勢；walls：衝撞時會被擋住的欄杆
  constructor({ scene, quality, groups, placeInHerd, walls = [], puffs, sound, hurtPlayer }) {
    Object.assign(this, { quality, placeInHerd, walls, puffs, sound, hurtPlayer });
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
    this.mother = this.boars.find(boar => boar.groupId === 'sow' && boar.index === 0);
  }

  get anyAngry() {
    return this.boars.some(boar => boar.mood === 'charge' || boar.mood === 'threat');
  }

  sleepAll() {
    for (const boar of this.boars) boar.awake = false;
  }

  update(dt, groupsById, player, clock, snap) {
    const within = this.quality.beasts.simulateWithin;
    for (const boar of this.boars) {
      const group = groupsById[boar.groupId];
      const isFar = distance(groupCentre(group), player) > within + 30 && distance(boar, player) > within;
      const goal = this.#goalOf(boar, group, clock, player);
      if (!boar.awake || isFar) this.#putInPlace(boar, group, goal, !isFar);
      else this.#live(boar, group, goal, player, dt, clock);
    }
    this.#show(player, within, dt);
    for (const [groupId, coat] of Object.entries(this.coats)) {
      const target = mudFor(groupsById[groupId]);
      coat.setMud(coat.mud.value + (target - coat.mud.value) * (snap ? 1 : easeFactor(dt, 0.4)));
    }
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
    const guardsYoung = boar === this.mother
      && this.boars.some(other => other.young && other.awake && distance(other, player) < 4.5);
    const tooClose = near < THREATEN_WITHIN * loudness;

    if (boar.mood === 'calm' && group.doing !== 'sleep') {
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
    if (boar.mood === 'threat' && near < CHARGE_IF_WITHIN && !player.isSafe) {
      boar.setMood('charge', CHARGE_SECONDS);
      boar.chargeHeading = headingTo(boar, player); // 只直直衝，往旁邊讓就躲得開
      boar.hasHit = false;
      this.sound.at('charge', boar);
    } else if (boar.mood === 'charge') {
      boar.setMood('spent', 2.4);
    } else if (boar.mood === 'watch' && near < WATCH_WITHIN * loudness) {
      boar.moodSeconds = 1.2;
    } else {
      boar.mood = 'calm';
    }
  }

  #threaten(boar) {
    boar.setMood('threat', PAWING_SECONDS);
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
        if (Math.random() < dt * 5) raiseDust(this.puffs, boar, 2, 0.12);
        return { pose: 'threat', heading: toPlayer, turnRate: 3.4, speed: 0 };
      case 'charge':
        if (near < HIT_WITHIN && !boar.hasHit) {
          boar.hasHit = true;
          this.hurtPlayer(HIT_DAMAGE, boar, '野豬');
        }
        if (Math.random() < dt * 22) raiseDust(this.puffs, boar, 1, 0.25);
        return { pose: 'charge', heading: boar.chargeHeading, turnRate: 9, speed: CHARGE_SPEED };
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
    if (!charging) return;
    for (const wall of this.walls) if (stopAtWall(boar, before, wall, SHOULDER)) boar.speed *= 0.5;
  }

  #keepApart(boar, player, near, dt) {
    if (!boar.young && boar.pose !== 'lie') {
      for (const other of this.boars) {
        if (other === boar || !other.awake || other.young) continue;
        const gap = distance(boar, other);
        if (gap > ELBOW_ROOM || gap < 0.01) continue;
        boar.x += ((boar.x - other.x) / gap) * dt * 0.8;
        boar.y += ((boar.y - other.y) / gap) * dt * 0.8;
      }
    }
    const bodyRadius = boar.young ? 0.28 : 0.42;
    if (near < bodyRadius + 0.35 && near > 0.01 && boar.mood !== 'charge') {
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
      .map(boar => ({ boar, away: boar.awake ? distance(boar, player) : Infinity }))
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
