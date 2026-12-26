// 說話時的鏡頭：對方的臉在外殼的字上方，肩膀以上看得清楚。
// 平常的跟隨鏡頭照樣在底下算，這裡只把結果往「看著對方」的位置帶過去；說完再帶回來，所以不會跳。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, easeFactor, smoothstep, wrapAngle } from '../lib/math.js';
import { staysPut } from '../people/townsfolk.js';
import { trunksNear } from '../terrain/planting.js';
import { floorHeight } from '../places/floors.js';
import { gather, isBlocked } from './nearby.js';

const COMES_IN = 0.8; // 秒
const GOES_OUT = 0.6;
const SHOWS = 0.86; // 頭頂到腰，公尺
const CROWN = 0.2; // 頭骨到頭頂
const OFFSETS = [38, -38, 24, -24, 55, -55, 75, -75, 100, -100, 12, -12]; // 從玩家那一側往旁邊偏幾度，先試前面的
const DEGREE = Math.PI / 180;
const RISES = [0, 0.4, 0.75]; // 桌子、櫃檯擋住時，鏡頭抬高多少
const CLEARS = 0.45; // 離另一個人的身體至少這麼遠
const CHEST = 0.34; // 臉往下到胸口
const SIDE = 0.13; // 臉往旁邊
const GATHERS = 3.6; // 收集對方身邊幾公尺內的東西
const MOVED = 0.6;
const SPENDS = 1.5; // 走近時一格最多花幾毫秒收集
const LEANS_IN = 0.08; // 等回答時慢慢靠近幾成
const LEANS_FOR = 14;
const DRIFTS = 3.5; // 換機位時多快靠過去
const WIDEST = 4.6; // 他有東西要給人看（person.shows）的時候，最多退到看得見幾公尺高
const ELBOWS = 0.45; // 他和那樣東西，兩邊各留多少
const LOOKS_DOWN = 0.4; // 那樣東西放在桌上：鏡頭抬高，是距離的幾成，才看得到桌面
const PEEKS = [-14, -8, -20]; // 他從窗縫往外看（person.peeks）：窗板往他的左手邊開，只能從另一邊看進去
const STOOPS = 0.06; // 臉的高度差這麼多，就重新對

export class TalkCamera {
  constructor({ camera, meshes, townsfolk, player }) {
    Object.assign(this, { camera, meshes, townsfolk, player });
    this.share = 0; // 0 是平常的鏡頭，1 是完全看著對方
    this.lean = 0;
    this.person = null;
    this.isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shot = new THREE.Vector3(); // 現在的機位；慢慢往 goal 靠
    this.turn = new THREE.Quaternion();
    this.goal = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
    this.face = new THREE.Vector3();
    this.spare = { at: new THREE.Vector3(), way: new THREE.Vector3(), matrix: new THREE.Matrix4() };
    this.around = null; // { person, x, y, search, triangles }：對方身邊的東西，見 nearby.js
  }

  // clear：畫面從上往下，到哪裡以下會被字蓋住（0～1）
  begin(person, clear) {
    const isNew = person !== this.person;
    this.person = person;
    this.clear = clear ?? 0.7;
    if (isNew) this.lean = 0;
    this.aimed = null;
  }

  end() {
    this.person = null;
  }

  // 走近的時候先收集他身邊的東西，開口時才不會頓
  prepare(person) {
    if (!person?.body) return;
    this.#lookAround(person);
    const until = performance.now() + SPENDS;
    while (this.around.search && performance.now() < until) this.#step();
  }

  #lookAround(person) {
    const { around } = this;
    if (around?.person === person && Math.hypot(around.x - person.x, around.y - person.y) < MOVED) return;
    const { position } = person.body.mesh;
    const centre = new THREE.Vector3(position.x, position.y + 1.2, position.z);
    this.around = { person, x: person.x, y: person.y, search: gather(this.meshes, centre, GATHERS), triangles: null };
  }

  #step() {
    const { around } = this;
    const { done, value } = around.search.next();
    if (done) Object.assign(around, { search: null, triangles: value });
  }

  get isClose() {
    return this.share > 0.4;
  }

  // 在平常的鏡頭算完之後叫。isWaiting：對方在想
  update(dt, isWaiting) {
    const { camera, person, spare } = this;
    const wanted = person ? 1 : 0;
    if (this.isStill) this.share = wanted;
    else this.share = clamp(this.share + (person ? dt / COMES_IN : -dt / GOES_OUT), 0, 1);
    if (this.share === 0) return;
    if (person) this.#aim();
    const drift = this.isStill ? 1 : easeFactor(dt, DRIFTS);
    this.shot.lerp(this.goal.at, drift);
    this.turn.slerp(this.goal.turn, drift);
    this.lean = isWaiting && !this.isStill ? Math.min(1, this.lean + dt / LEANS_FOR) : Math.max(0, this.lean - dt);
    spare.at.copy(this.shot).lerp(this.face, LEANS_IN * this.lean * (2 - this.lean));
    const share = smoothstep(0, 1, this.share);
    camera.position.lerp(spare.at, share);
    camera.quaternion.slerp(this.turn, share);
  }

  // 畫面的形狀變了、對方挪動了、彎著腰的人站直了，才重新挑位置
  #aim() {
    const { camera, person, player, spare, goal } = this;
    const key = [camera.aspect.toFixed(2), this.clear, person.x.toFixed(1), person.y.toFixed(1), player.x.toFixed(1), player.y.toFixed(1), Boolean(person.shows)].join();
    const head = person.body.body.boneNamed('J_Bip_C_Head');
    head.updateWorldMatrix(true, false);
    head.getWorldPosition(spare.at);
    if (key === this.aimed && Math.abs(spare.at.y - this.face.y) < STOOPS) return;
    const isFirst = this.aimed === null;
    this.aimed = key;
    this.face.copy(spare.at);
    const top = this.clear * 0.13;
    const waist = this.clear * 0.97;
    // 他放在旁邊給人看的東西 { x, y }：人和東西一起框進來
    const beside = person.shows ? { x: person.shows.x - this.face.x, z: -person.shows.y - this.face.z } : { x: 0, z: 0 };
    const wide = person.shows ? (Math.hypot(beside.x, beside.z) + 2 * ELBOWS) / camera.aspect : 0;
    const sees = Math.min(WIDEST, Math.max(clamp(SHOWS / (waist - top), 1.15, 2.6), wide)); // 畫面從上到下看得到幾公尺
    const away = sees / 2 / Math.tan((camera.fov / 2) * DEGREE);
    const middle = this.face.y + CROWN - (0.5 - top) * sees; // 畫面正中央的高度
    const at = this.#findPlace(away, middle);
    // 平著移過去，不是轉過去：臉還是同一個角度
    at.x += beside.x / 2;
    at.z += beside.z / 2;
    if (person.shows) at.y += away * LOOKS_DOWN;
    goal.at.copy(at);
    // 畫面中央落在 middle：人才會剛好在字上面
    spare.way.set(this.face.x + beside.x / 2, middle, this.face.z + beside.z / 2);
    goal.turn.setFromRotationMatrix(spare.matrix.lookAt(at, spare.way, camera.up));
    if (!isFirst) return;
    this.shot.copy(at);
    this.turn.copy(goal.turn);
  }

  #findPlace(away, middle) {
    const { person, player, face } = this;
    const toPlayer = Math.atan2(player.y - person.y, player.x - person.x);
    const bodies = [player, ...this.townsfolk.people.filter(one => one !== person && !one.isHome && one.body?.mesh.visible)];
    this.#lookAround(person);
    while (this.around.search) this.#step();
    const facing = staysPut(person.pose) ? person.heading : toPlayer; // 站著的人這時才正要轉過來
    const looksDown = this.player.height + 1.5 < face.y - 1; // 他在樹上、屋頂上
    const tries = [];
    for (const [rank, offset] of (person.peeks ? PEEKS : OFFSETS).entries()) {
      const angle = (person.peeks ? person.heading : toPlayer) + offset * DEGREE;
      const way = { x: Math.cos(angle), y: Math.sin(angle) };
      const turned = Math.abs(wrapAngle(angle - facing)); // 坐著、手上有活的人不轉身：盡量別拍到後腦勺
      const crowd = bodies.filter(one => this.#standsBetween(one, way, away)).length;
      const cost = rank * 0.12 + (looksDown ? 0 : 1.4 * Math.max(0, turned - 0.9)) + crowd * 2;
      for (const [step, rise] of RISES.entries()) for (const share of [1, 0.8]) tries.push({ way, rise, share, cost: cost + step * 0.3 + (share < 1 ? 0.4 : 0) });
    }
    tries.sort((a, b) => a.cost - b.cost);
    let best = { cost: Infinity, at: null };
    for (const { way, rise, share, cost } of tries) {
      if (cost >= best.cost) break; // 後面的只會更差
      const at = new THREE.Vector3(face.x + way.x * away * share, Math.max(middle, face.y - 0.35) + rise, face.z - way.y * away * share);
      const total = cost + this.#hidden(at, way, rise);
      if (total < best.cost) best = { cost: total, at };
    }
    // 哪裡都看不到臉：從玩家眼睛的位置看
    return best.at ?? new THREE.Vector3(player.x, player.height + 1.55, -player.y);
  }

  #standsBetween(one, way, away) {
    const dx = one.x - this.person.x;
    const dy = one.y - this.person.y;
    const along = dx * way.x + dy * way.y;
    return along > 0.1 && along < away + 0.4 && Math.abs(dx * way.y - dy * way.x) < CLEARS;
  }

  // 從 at 看過去擋住多少：0 是都看得到，看不到臉是 Infinity
  #hidden(at, way, rise) {
    const { face, spare, around } = this;
    if (at.y < floorHeight(at.x, -at.z) + 0.35) return Infinity;
    const reach = spare.way.copy(at).sub(face).length();
    spare.way.divideScalar(reach);
    for (const trunk of trunksNear(at.x, -at.z)) {
      const along = clamp((trunk.x - face.x) * spare.way.x + (-trunk.y - face.z) * spare.way.z, 0, reach);
      if (Math.hypot(trunk.x - face.x - spare.way.x * along, -trunk.y - face.z - spare.way.z * along) < trunk.radius + 0.2) return Infinity;
    }
    // 鏡頭後面再多看一點，免得貼著牆
    const back = { x: at.x + spare.way.x * 0.3, y: at.y, z: at.z + spare.way.z * 0.3 };
    const isHidden = (aside, down, to = at) =>
      isBlocked(around.triangles, { x: face.x + way.y * aside, y: face.y - down, z: face.z + way.x * aside }, to, 0.22);
    if (isHidden(0, 0, back)) return Infinity;
    // 胸口被桌子擋住的時候，從上面一點看比較好：至少看得到桌上
    return (isHidden(SIDE, 0) + isHidden(-SIDE, 0)) * 1.2 + isHidden(0, CHEST) * (1 - rise);
  }
}
