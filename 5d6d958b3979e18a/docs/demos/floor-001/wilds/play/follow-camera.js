// 跟在玩家背後的鏡頭。需要時可以輕輕把視線帶向某處，玩家一動滑鼠就放手。打鬥時看著誰、擺在哪，見 fight-eye.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, easeFactor, lerp, smoothstep, wrapAngle } from '../lib/math.js';
import { CameraClearance } from './camera-clearance.js';
import { EYE, FightEye, LOOKS_AHEAD, awayFor, farShareOf, shapeOf, zoomFor } from './fight-eye.js';
import { fadeableMaterial } from '../view/fade.js';
import { groundHeight } from '../terrain/land.js';

const LOWEST_TILT = -0.35;
const HIGHEST_TILT = 1.1;
const SHOULDER = 0.42; // 玩家稍微偏左，看得到前面的路
const COMES_IN = 4.2; // 開場的鏡頭幾秒繞到背後
const HIP = { turn: 2.05, away: 2.1, eye: 1.2, at: 0.86, comes: 0.7, stays: 2.6, goes: 0.8 }; // 看腰上的劍：左後方、離幾公尺、鏡頭和看的那一點多高；過去、停、回來各幾秒
const LET_PLAYER_LEAD = 1.6; // 玩家轉過鏡頭之後，這麼多秒內不去帶它

export class FollowCamera {
  constructor(camera, { distance }) {
    this.camera = camera;
    this.distance = distance;
    this.arm = distance;
    this.hold = 0;
    this.side = this.sideGoal = this.rest = 0;
    this.lift = 0;
    this.eye = new FightEye();
    this.away = EYE.wide.away;
    this.fighting = 0; // 擺成打鬥的樣子，幾成
    this.nod = { share: 0, angle: 0 }; // 上下看著牠
    this.lastX = this.lastY = Infinity;
    this.clearance = new CameraClearance();
    this.fades = [];
    this.yaw = 0;
    this.tilt = 0.14;
    this.height = 0;
    this.fixed = null; // 檢查用：固定機位
    this.focus = null; // { x, y, height, zoom }
    this.zoom = 1;
    this.glance = { yaw: 0, tilt: 0 }; // 被帶過去看的角度。只轉鏡頭，走路的方向不變
    this.aim = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.far = new THREE.Vector3();
    this.rideHeading = null;
    this.opening = null; // 開場的遠景，見 openWith
    this.hip = null; // 看腰上的劍看到第幾秒，見 showHip
    this.hipTurn = new THREE.Matrix4();
    this.quaternion = new THREE.Quaternion();
  }

  // 開場先從遠處看一眼整個地方，走進去以後才繞到玩家背後。shot：鏡頭和看向哪裡，{ x, y, height, target: { x, y, height } }
  openWith(shot, player) {
    const dx = shot.x - player.x;
    const dy = shot.y - player.y;
    this.opening = { ...shot, away: Math.hypot(dx, dy), turn: wrapAngle(Math.atan2(dy, dx) - (this.yaw + Math.PI)), done: 0 };
  }

  turn({ yaw, tilt }) {
    this.isTurned = Math.abs(yaw) + Math.abs(tilt) > 0.0005;
    this.byHand = Math.abs(yaw) + Math.abs(tilt);
    this.yaw += yaw;
    this.tilt = clamp(this.tilt + tilt, LOWEST_TILT, HIGHEST_TILT);
  }

  // 換了地方：直接朝那邊。按著不放的方向也從新的鏡頭重新算
  face(yaw) {
    this.yaw = yaw;
    this.eye.letGo();
  }

  faceToward(target, from) {
    this.face(Math.atan2(target.y - from.y, target.x - from.x));
  }

  update(dt, player, secondsSinceTurn) {
    this.#easeZoom(dt);
    if (this.fixed) {
      this.#fadePlayer(player, 1);
      this.camera.position.copy(this.fixed.position);
      this.camera.lookAt(this.fixed.target);
      return;
    }
    this.#watchFoe(dt, player);
    this.#easeGlance(dt, player, secondsSinceTurn > LET_PLAYER_LEAD);
    this.#rideAlong(dt, player, secondsSinceTurn > LET_PLAYER_LEAD);
    // 坐在地上、倒在地上：看低一點；倒下時人往鏡頭這邊躺，再退後一些
    this.sat = lerp(this.sat ?? 0, player.seat?.onGround ? 1 : 0, easeFactor(dt, 3));
    this.laid = lerp(this.laid ?? 0, player.isDown ? 1 : 0, easeFactor(dt, 5));
    this.height += (player.height - this.height) * easeFactor(dt, 9);
    this.#follow(dt, player);
    if (this.opening) this.#comeIn(dt, player);
    if (this.hip !== null) this.#lookAtHip(dt, player);
  }

  // 看一眼腰上的劍。玩家一走、一轉頭就放手
  showHip() {
    this.hip = 0;
  }

  #lookAtHip(dt, player) {
    const { camera } = this;
    const back = HIP.comes + HIP.stays;
    if ((player.speed > 0.4 || this.isTurned) && this.hip < back) this.hip = Math.max(back, back + HIP.goes * (1 - this.hip / HIP.comes)); // 還沒到位的，從現在的地方回去
    this.hip += dt;
    const share = smoothstep(0, HIP.comes, this.hip) * (1 - smoothstep(back, back + HIP.goes, this.hip));
    if (this.hip >= back + HIP.goes) {
      this.hip = null;
      return;
    }
    const way = player.heading + HIP.turn;
    const [dx, dy] = [Math.cos(way) * HIP.away, Math.sin(way) * HIP.away];
    const free = Math.min(1, this.clearance.probe(player, this.height + HIP.at, dx, dy, HIP.eye - HIP.at, HIP.away) / HIP.away); // 後面有牆就站近一點
    this.look.set(player.x + dx * free, this.height + lerp(HIP.at, HIP.eye, free), -(player.y + dy * free));
    this.far.set(player.x, this.height + HIP.at, -player.y);
    this.hipTurn.lookAt(this.look, this.far, camera.up);
    camera.position.lerp(this.look, share);
    camera.quaternion.slerp(this.quaternion.setFromRotationMatrix(this.hipTurn), share);
  }

  // 畫面左右、上下各看得到幾弧度
  get #sees() {
    const high = Math.tan(((this.camera.fov / 2) * Math.PI) / 180) / this.camera.zoom;
    return { wide: Math.atan(high * this.camera.aspect), high: Math.atan(high) };
  }

  // 打鬥的時候自己轉過去看著牠。battle 由 main.js 每一格給：{ foes, fight, mayPlay }
  #watchFoe(dt, player) {
    const { eye, battle } = this;
    const rig = EYE[shapeOf(this.camera.aspect)];
    const { target } = eye;
    this.farShare = target ? farShareOf(rig, Math.hypot(target.x - player.x, target.y - player.y)) : 0;
    const near = target ? awayFor(rig, target, eye.foes.length) : rig.away; // 大的站遠一點看
    const away = lerp(near, Math.max(near, this.distance), this.farShare);
    this.away += (away - this.away) * easeFactor(dt, away < this.away ? EYE.inPace : EYE.backPace);
    this.rig = { ...rig, away: this.away };
    eye.turned(this.byHand ?? 0, dt, this.isHeld);
    this.byHand = 0;
    if (!battle) return;
    this.yaw += eye.update(dt, { player, yaw: this.yaw, half: this.#sees.wide, rig: this.rig, ...battle });
    if (eye.isLeading) this.tilt += (this.rig.tilt - this.tilt) * easeFactor(dt, EYE.comesIn);
    this.isFighting = eye.isOn ? Boolean(eye.target) || battle.fight.isDrawn : battle.fight.isDrawn;
  }

  // 走路的方向照哪裡算
  steer(dt, intent, player) {
    return this.eye.steer(dt, intent, player, this.yaw);
  }

  // 坐在車上：鏡頭跟著車轉彎；玩家自己轉頭看，放手之後才慢慢轉回前面
  #rideAlong(dt, player, mayLead) {
    if (!player.seat?.moves) {
      this.rideHeading = null;
      return;
    }
    const heading = player.seat.looks ?? player.seat.heading; // looks：坐著的時候鏡頭要朝哪裡，和人不一樣的才寫
    if (this.rideHeading !== null) this.yaw += wrapAngle(heading - this.rideHeading);
    this.rideHeading = heading;
    if (mayLead) this.yaw += wrapAngle(heading - this.yaw) * easeFactor(dt, 0.7);
  }

  #easeZoom(dt) {
    const { target, isLeading } = this.eye;
    let wanted = this.focus?.zoom ?? 1;
    let pace = 0.8;
    if (target && this.fighting > 0.05) {
      const away = Math.hypot(target.x - this.camera.position.x, -target.y - this.camera.position.z);
      wanted = !this.eye.isOn ? 1 : !isLeading ? this.zoom : zoomFor(target, away, 2 * Math.tan((this.camera.fov * Math.PI) / 360), this.rig, this.farShare); // 玩家自己在轉：先不動
      pace = EYE.zoomPace;
      if (Math.abs(this.eye.pace) > EYE.widens.over) [wanted, pace] = [EYE.widens.to, EYE.widens.pace];
    }
    this.zoom += (wanted - this.zoom) * easeFactor(dt, pace);
    if (Math.abs(this.camera.zoom - this.zoom) < 0.0005) return;
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
  }

  #easeGlance(dt, player, mayLead) {
    const { focus, glance } = this;
    let yaw = 0;
    let tilt = 0;
    if (focus && mayLead) {
      const dx = focus.x - player.x;
      const dy = focus.y - player.y;
      const upward = Math.atan2(focus.height - (player.height + 1.6), Math.hypot(dx, dy));
      yaw = clamp(wrapAngle(Math.atan2(dy, dx) - this.yaw), -1.2, 1.2);
      tilt = clamp(-upward * 0.7, LOWEST_TILT, HIGHEST_TILT) - this.tilt;
    }
    glance.yaw += (yaw - glance.yaw) * easeFactor(dt, 1.1);
    glance.tilt += (tilt - glance.tilt) * easeFactor(dt, 1.1);
  }

  // 玩家的材質換成能淡出的。開場編著色器之前先叫，不然會編兩次
  prepareFade(player) {
    player.figure.mesh.traverse(node => {
      if (!node.isMesh) return;
      const { material, fade } = fadeableMaterial(node.material);
      node.material = material;
      this.fades.push(fade);
    });
  }

  #fadePlayer(player, share) {
    if (!this.fades.length) this.prepareFade(player);
    for (const fade of this.fades) fade.value = share;
    if (!share) player.figure.mesh.visible = false;
  }

  // 從遠景繞到背後：先降下來靠近，再轉身。已經開始走或轉頭的人不用等
  #comeIn(dt, player) {
    const { opening, camera, isWaiting } = this;
    if (!isWaiting) opening.done += (dt / COMES_IN) * (player.speed > 0.4 || this.isTurned ? 2.6 : 1);
    if (opening.done >= 1) {
      this.opening = null;
      return;
    }
    const share = 1 - smoothstep(0, 0.85, opening.done);
    const turning = 1 - smoothstep(0.3, 1, opening.done);
    const near = { x: camera.position.x - player.x, y: -camera.position.z - player.y };
    const reach = lerp(Math.hypot(near.x, near.y), opening.away, share ** 1.3);
    const angle = Math.atan2(near.y, near.x) + opening.turn * turning;
    const height = lerp(camera.position.y, opening.height, share ** 1.4);
    camera.getWorldDirection(this.look).multiplyScalar(6).add(camera.position); // 平常看著的那一點
    camera.position.set(player.x + Math.cos(angle) * reach, height, -(player.y + Math.sin(angle) * reach));
    const { target } = opening;
    this.look.lerp(this.far.set(target.x, target.height, -target.y), turning);
    camera.lookAt(this.look);
  }

  #follow(dt, player) {
    const { camera, aim } = this;
    const yaw = this.yaw + this.glance.yaw;
    this.fighting += ((this.isFighting ? 1 : 0) - this.fighting) * easeFactor(dt, EYE.comesIn);
    if (this.fighting < 0.001) this.fighting = 0;
    const { rig = EYE.wide } = this;
    const whole = lerp(this.distance, rig.away, this.fighting) + 1.7 * this.laid;
    const shoulderAway = lerp(SHOULDER, rig.shoulder, this.fighting);
    const beside = rig.beside * this.fighting;
    const tilt = Math.min(HIGHEST_TILT, this.tilt + this.glance.tilt + 0.16 * this.laid);
    const forwardX = Math.cos(yaw);
    const forwardY = Math.sin(yaw);
    const flat = Math.cos(tilt);
    const reach = flat * whole;
    const dx = forwardY * shoulderAway - forwardX * reach;
    const dy = -forwardX * shoulderAway - forwardY * reach;
    // 只預看實際走出的方向。傳送、頂牆、原地轉身不外推。
    const vx = (player.x - this.lastX) / dt,
      vy = (player.y - this.lastY) / dt;
    this.lastX = player.x;
    this.lastY = player.y;
    const speed = Math.hypot(vx, vy);
    const running = speed > 3 && speed < 8;
    const probe = (rise, ahead = 0, side = 0) =>
      this.clearance.probe(
        player,
        this.height + 1.55,
        side ? forwardY * shoulderAway - Math.cos(yaw + side) * reach : dx,
        side ? -forwardX * shoulderAway - Math.sin(yaw + side) * reach : dy,
        Math.sin(tilt) * whole + rise,
        whole,
        ahead ? vx * ahead : 0,
        ahead ? vy * ahead : 0,
      );
    const straight = probe(0);
    const wanted = 0.68 * (1 - smoothstep(1.6, 4.5, (straight * this.distance) / whole)); // 打鬥時本來就站得近，不是被擋住
    this.lift += (wanted - this.lift) * easeFactor(dt, wanted > this.lift ? 10 : 3);
    let limit = this.lift > 0.01 ? probe(this.lift) : straight;
    // 放開轉向、站穩後只挑一次側位。視線仍落在原來的路上，不轉動行走方向。
    if (this.eye.isLeading) this.#findRoom(dt, angle => probe(this.lift, 0, angle + beside));
    else if (speed > .18 || this.isTurned) {
      this.sideGoal = this.rest = 0;
    } else {
      const was = this.rest;
      this.rest += dt;
      if (was < .16 && this.rest >= .16 && limit < 3) {
        let best = limit + .6;
        for (const angle of [-.24, .24, -.42, .42, -.6, .6]) {
          const room = probe(this.lift, 0, angle);
          if (room > best) {
            best = room;
            this.sideGoal = angle;
          }
          if (best > whole - .15) break;
        }
      }
    }
    this.side += (this.sideGoal - this.side) * easeFactor(dt, this.eye.isLeading ? EYE.sidePace : 5);
    if (Math.abs(this.side) < .001 && !this.sideGoal) this.side = 0;
    if (this.side || beside) limit = probe(this.lift, 0, this.side + beside);
    // 預測只提早煞車，不能比真的撞樹收得更近。短空隙中先不要伸回去。
    const anticipate = running && !this.clearance.houses.length;
    if (anticipate) limit = Math.min(limit, Math.max(2.85, probe(this.lift, 0.3) + 0.48));
    if (speed < .6 && limit > this.arm + .12) this.hold = Math.min(this.hold, .12);
    if (limit <= this.arm) {
      this.arm = Math.max(limit, this.arm - 14 * dt);
      this.hold = anticipate ? 2.45 : 0.32;
    } else if (this.hold > 0) this.hold -= dt;
    else this.arm += (limit - this.arm) * easeFactor(dt, anticipate ? 0.85 : 2.7);
    const distance = this.arm;
    const shoulder = (shoulderAway * distance) / whole;
    aim.set(player.x + forwardY * shoulder, this.height + 1.55 - 0.45 * this.sat - 0.6 * this.laid, -(player.y - forwardX * shoulder));
    this.#fadePlayer(player, smoothstep(0.48, 1.19, distance));
    camera.position.set(
      aim.x - Math.cos(yaw + this.side + beside) * flat * distance,
      aim.y + (Math.sin(tilt) + this.lift / whole) * distance,
      aim.z + Math.sin(yaw + this.side + beside) * flat * distance,
    );
    const floor = groundHeight(camera.position.x, -camera.position.z) + 0.4;
    camera.position.y = Math.max(camera.position.y, floor);
    this.look.set(aim.x + forwardX * LOOKS_AHEAD, aim.y + 0.25 - Math.sin(tilt) * 1.2, aim.z - forwardY * LOOKS_AHEAD);
    this.#nodAtFoe(dt, player);
    camera.lookAt(this.look);
  }

  // 貼著牆打：鏡頭退不開就繞到旁邊。roomAt(繞幾弧度)：那個角度退得了多遠
  #findRoom(dt, roomAt) {
    this.rest = 0;
    this.pickIn = (this.pickIn ?? 0) - dt;
    if (this.pickIn > 0) return;
    this.pickIn = EYE.picksEvery;
    const straight = roomAt(0);
    if (straight > EYE.opens) this.sideGoal = 0;
    if (straight > EYE.cramped) return;
    const now = roomAt(this.sideGoal);
    if (now > EYE.cramped) return;
    let best = now + 0.3; // 好一點點就不換，不然會來回晃
    for (const angle of EYE.sides) {
      const room = Math.min(EYE.opens, roomAt(angle));
      if (room <= best) continue;
      best = room;
      this.sideGoal = angle;
      if (room > EYE.cramped) break;
    }
  }

  // 上下也看著牠：牠的身子在畫面中間偏上。自己的腰快出畫面、快被搖桿蓋住時，先往下看
  #nodAtFoe(dt, player) {
    const { camera, look, nod, eye, rig } = this;
    nod.share += ((eye.isLeading ? this.fighting : 0) - nod.share) * easeFactor(dt, EYE.nods * 0.6);
    if (eye.target) {
      const high = Math.tan(this.#sees.high);
      const angleTo = ({ x, y }, height) => Math.atan2(height - camera.position.y, Math.hypot(x - camera.position.x, -y - camera.position.z));
      const foe = angleTo(eye.target, eye.target.height + eye.target.tall * 0.5);
      const waist = angleTo(player, this.height + rig.self.height) - Math.atan(high * rig.self.low); // 再往上看，腰就出去了
      const crown = angleTo(player, this.height + EYE.crown) - Math.atan(high * 0.94); // 再往下看，頭就出去了
      const sky = rig.sky ? -Math.atan(high * (1 - 2 * rig.sky)) : -Infinity; // 再往下看，就看不到地平線了
      const wanted = Math.min(waist, Math.max(foe - Math.atan(high * rig.foeAt[1]), crown, sky));
      nod.angle = nod.share < 0.02 ? wanted : nod.angle + (wanted - nod.angle) * easeFactor(dt, EYE.nods);
    }
    if (nod.share < 0.002) return;
    const flat = Math.hypot(look.x - camera.position.x, look.z - camera.position.z);
    const plain = Math.atan2(look.y - camera.position.y, flat);
    look.y = camera.position.y + Math.tan(clamp(lerp(plain, nod.angle, nod.share), -0.75, 0.5)) * flat;
  }
}
