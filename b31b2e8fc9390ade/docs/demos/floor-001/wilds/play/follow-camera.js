// 跟在玩家背後的鏡頭。需要時可以輕輕把視線帶向某處，玩家一動滑鼠就放手。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, easeFactor, lerp, smoothstep, wrapAngle } from '../lib/math.js';
import { CameraClearance } from './camera-clearance.js';
import { fadeableMaterial } from '../view/fade.js';
import { groundHeight } from '../terrain/land.js';

const LOWEST_TILT = -0.35;
const HIGHEST_TILT = 1.1;
const SHOULDER = 0.42; // 玩家稍微偏左，看得到前面的路
// 拔著劍或野獸就在旁邊：退到肩後，面前的野獸才不會被自己的背擋住。遠近照第 28 層；side 是繞到旁邊幾弧度
const FIGHT = { away: 1.32, shoulder: 1.5, tilt: 0.27, side: 0.2 };
const COMES_IN = 4.2; // 開場的鏡頭幾秒繞到背後
const LET_PLAYER_LEAD = 1.6; // 玩家轉過鏡頭之後，這麼多秒內不去帶它

export class FollowCamera {
  constructor(camera, { distance }) {
    this.camera = camera;
    this.distance = distance;
    this.arm = distance;
    this.hold = 0;
    this.side = this.sideGoal = this.rest = 0;
    this.lift = 0;
    this.isFighting = false; // 拔著劍，由 fight/fight.js 說
    this.fighting = 0;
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
  }

  // 開場先從遠處看一眼整個地方，走進去以後才繞到玩家背後。shot：鏡頭和看向哪裡，{ x, y, height, target: { x, y, height } }
  openWith(shot, player) {
    const dx = shot.x - player.x;
    const dy = shot.y - player.y;
    this.opening = { ...shot, away: Math.hypot(dx, dy), turn: wrapAngle(Math.atan2(dy, dx) - (this.yaw + Math.PI)), done: 0 };
  }

  turn({ yaw, tilt }) {
    this.isTurned = Math.abs(yaw) + Math.abs(tilt) > 0.0005;
    this.yaw += yaw;
    this.tilt = clamp(this.tilt + tilt, LOWEST_TILT, HIGHEST_TILT);
  }

  faceToward(target, from) {
    this.yaw = Math.atan2(target.y - from.y, target.x - from.x);
  }

  update(dt, player, secondsSinceTurn) {
    this.#easeZoom(dt);
    if (this.fixed) {
      this.#fadePlayer(player, 1);
      this.camera.position.copy(this.fixed.position);
      this.camera.lookAt(this.fixed.target);
      return;
    }
    this.#easeGlance(dt, player, secondsSinceTurn > LET_PLAYER_LEAD);
    this.#rideAlong(dt, player, secondsSinceTurn > LET_PLAYER_LEAD);
    this.height += (player.height - this.height) * easeFactor(dt, 9);
    this.#follow(dt, player);
    if (this.opening) this.#comeIn(dt, player);
  }

  // 坐在車上：鏡頭跟著車轉彎；玩家自己轉頭看，放手之後才慢慢轉回前面
  #rideAlong(dt, player, mayLead) {
    if (!player.seat?.moves) {
      this.rideHeading = null;
      return;
    }
    const { heading } = player.seat;
    if (this.rideHeading !== null) this.yaw += wrapAngle(heading - this.rideHeading);
    this.rideHeading = heading;
    if (mayLead) this.yaw += wrapAngle(heading - this.yaw) * easeFactor(dt, 0.7);
  }

  #easeZoom(dt) {
    const wanted = this.focus?.zoom ?? 1;
    this.zoom += (wanted - this.zoom) * easeFactor(dt, 0.8);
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
    this.fighting += ((this.isFighting ? 1 : 0) - this.fighting) * easeFactor(dt, 2.4);
    if (this.fighting < 0.001) this.fighting = 0;
    const whole = this.distance * lerp(1, FIGHT.away, this.fighting);
    const shoulderAway = lerp(SHOULDER, FIGHT.shoulder * Math.min(1, camera.aspect), this.fighting); // 直拿的手機窄，偏太多人會出畫面
    const beside = FIGHT.side * this.fighting;
    const tilt = Math.min(HIGHEST_TILT, this.tilt + this.glance.tilt + FIGHT.tilt * this.fighting);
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
    const wanted = 0.68 * (1 - smoothstep(1.6, 4.5, straight));
    this.lift += (wanted - this.lift) * easeFactor(dt, wanted > this.lift ? 10 : 3);
    let limit = this.lift > 0.01 ? probe(this.lift) : straight;
    // 放開轉向、站穩後只挑一次側位。視線仍落在原來的路上，不轉動行走方向。
    if (speed > .18 || this.isTurned) {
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
    this.side += (this.sideGoal - this.side) * easeFactor(dt, 5);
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
    aim.set(player.x + forwardY * shoulder, this.height + 1.55, -(player.y - forwardX * shoulder));
    this.#fadePlayer(player, smoothstep(0.48, 1.19, distance));
    camera.position.set(
      aim.x - Math.cos(yaw + this.side + beside) * flat * distance,
      aim.y + (Math.sin(tilt) + this.lift / whole) * distance,
      aim.z + Math.sin(yaw + this.side + beside) * flat * distance,
    );
    const floor = groundHeight(camera.position.x, -camera.position.z) + 0.4;
    camera.position.y = Math.max(camera.position.y, floor);
    camera.lookAt(aim.x + forwardX * 2, aim.y + 0.25 - Math.sin(tilt) * 1.2, aim.z - forwardY * 2);
  }
}
