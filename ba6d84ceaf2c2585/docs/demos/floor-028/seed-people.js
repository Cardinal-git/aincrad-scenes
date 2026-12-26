// 第 028 層在 The Seed 裡：把其他玩家畫出來。外殼要玩家分享位置時才載入（seed-link.js）；直接打開這一層不會執行。
// 只拿得到「p7 在哪、面向哪、在做什麼、外觀 0～7」，不知道是誰。他們只是畫面：沒有碰撞，不影響狼、嗅跡、任務，也擋不住說話。
// 身體沿用玩家自己的模型（貼圖共用、面數簡化），染成不同的外套，再穿上攻略隊友那幾件裝備（ally-gear.js），八種一看就分得出來。
// 怎麼錯開、誰在跟誰揮手、頭上的記號：docs/shared/other-players/，和第 1 層同一套。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import * as THREE from '../../../vendor/three/build/three.module.js';
import { buildAutoSkinnedHumanoid } from '../floor-001/glb-rig-loader.js';
import { NOWHERE, ROOM, apart, isBetween, isFree, standApart, waveTarget, wrap } from '../../shared/other-players/rules.js';
import { createSigns } from '../../shared/other-players/signs.js';
import { SITS, WAVES } from '../../shared/seed-port/scene-people.js';
import { dressAlly, recolorAlly } from './ally-gear.js';
import { CHOSEN } from './scent-rules.js';

const H = 1.74;                                                // 身高
const CELLS = { fine: [0.014, 0.04], low: [0.022, 0.055] };    // 簡化時幾公尺內的頂點併成一個：[近, 遠]
const NEAR = { fine: 24, low: 13 }, FAR = 45;                  // 幾公尺內用近的；更遠隔一格才換姿勢
const CLOSE = 0.6, LENS = 1.9, BLOW_ROOM = 5;                  // 疊在自己身上、貼到鏡頭前的人不畫；離鏡頭這麼近的劍光會蓋掉畫面
const STILL = 0.3, SETTLES_S = 0.6, ASIDE = 1.2;               // 站著；自己站定幾秒後旁邊疊著的人才讓開；讓開時每秒幾公尺
const FIGHT_ROOM = 3.4;                                        // 自己在打的時候，擋在面前的人不畫，才看得到狼
const WAVE_S = 2.2, SHOWS = 24, AWAY_S = 5, TALKS = 4, FIGHTS = 3, SAT = 0.72;                 // SAT：坐下時矮多少
const COMBO = ['basic', 'basic', 1, 'basic', 'basic', 0];      // 伺服器只說「在打」，招式自己排
const TINT = { basic: '#cfe9ff', 0: '#63edff', 1: '#ffbb55' };
// 外觀 0～7：外套染什麼顏色、穿什麼、多高。短名寫在 SEED.md，改了要一起改
const LOOKS = [
  { color: 0xb0383a, mix: 0.85, gamma: 0.5, gear: { pauldrons: 'light' } },
  { color: 0xe6e2d6, mix: 0.9, gamma: 0.4, tall: 0.95, gear: { scarf: 0xa8323a } },
  { color: 0x3f6cb4, mix: 0.9, gamma: 0.5, tall: 1.05, gear: { shield: 'round', shieldColors: { face: 0x34465c, trim: 0x8c6a34 }, pauldrons: 'heavy' } },
  { color: 0x3f8a5a, mix: 0.9, gamma: 0.5, tall: 0.96, gear: { hood: 0x2c6a48 } },
  { color: 0x33363e, mix: 0.6, gamma: 0.9, gear: { cuirass: true, plate: 0x8a9098 } },
  { color: 0xd9772b, mix: 0.9, gamma: 0.5, tall: 0.94, gear: { sash: 0x6b5634, scarf: 0xece6d6 } },
  { color: 0x7a4fae, mix: 0.9, gamma: 0.5, tall: 0.97, gear: { hood: 0x5b3f86, pauldrons: 'right' } },
  { color: 0xd2a63a, mix: 0.9, gamma: 0.5, tall: 1.03, gear: { pelt: true, sash: 0x4a3424 } }
];
const BONES = ['hips', 'spine', 'head', 'leftArm', 'leftForeArm', 'rightArm', 'rightForeArm', 'leftUpperLeg', 'leftLowerLeg', 'rightUpperLeg', 'rightLowerLeg'];       // 順序同 rig-loader.js 的 skinIndex

/** 同一格裡的頂點併成一個，塌成線的三角形拿掉。頂點資料共用，只多一份索引。 */
export function coarse(geometry, cell) {
  const p = geometry.attributes.position, index = geometry.index, n = index ? index.count : p.count, first = new Map(), rep = new Uint32Array(p.count), out = [];
  for (let i = 0; i < p.count; i++) {
    const key = (Math.round(p.getX(i) / cell) + 512) * 1048576 + (Math.round(p.getY(i) / cell) + 512) * 1024 + Math.round(p.getZ(i) / cell) + 512;
    if (!first.has(key)) first.set(key, i);
    rep[i] = first.get(key);
  }
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => rep[index ? index.getX(i + k) : i + k]);
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
  g.setIndex(out); g.boundingSphere = geometry.boundingSphere; g.boundingBox = geometry.boundingBox;
  return g;
}

/** 走到哪、做什麼，換成外殼要的樣子；別人不該看到的時候是 null。 */
export function mine({ player, view, cam }, talking, strikes, sits) {
  if (!player.active || view.mode !== 'walk') return null;
  const act = talking ? TALKS : strikes ? FIGHTS : player.speed > 0.4 ? (player.speed > 3.8 ? 2 : 1) : sits ? SITS : 0;
  return { x: player.x, y: player.group.position.y, z: player.z, heading: player.heading, act, view: cam.yaw + Math.PI };        // view：鏡頭朝哪裡，只給外殼寫「左前方」用
}

/** 盤腿坐在地上。k：坐下去幾成（0～1）。自己的角色也用這一支。 */
export function sitPose(bones, k) {
  const to = (o, x, y, z) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
  bones.hips.position.y -= SAT * k;
  to(bones.leftUpperLeg, -1.45, 0.75, 0.2); to(bones.rightUpperLeg, -1.45, -0.75, -0.2);
  to(bones.leftLowerLeg, 2.2, 0, 0); to(bones.rightLowerLeg, 2.2, 0, 0);
  to(bones.leftArm, -0.3, 0, -0.12); to(bones.rightArm, -0.3, 0, 0.12);
  to(bones.leftForeArm, -0.75, 0, -0.1); to(bones.rightForeArm, -0.75, 0, 0.1);
  to(bones.spine, 0.08, 0, 0);
}

/** 揮手的右臂。since：揮了幾秒，兩秒左右一次。自己的角色也用這一支。 */
export function wavePose({ rightArm, rightForeArm, spine }, since) {
  const k = Math.min(1, since / 0.25, Math.max(0, (WAVE_S - since) / 0.3)), to = (o, axis, v) => { o.rotation[axis] += (v - o.rotation[axis]) * k; };
  to(rightArm, 'x', -2.75); to(rightArm, 'y', 0); to(rightArm, 'z', -0.42);
  to(rightForeArm, 'x', -0.2); to(rightForeArm, 'z', 0.42 * Math.sin(since * 9));
  to(spine, 'z', 0.04);
}

const bearing = (a, b) => Math.atan2(b.x - a.x, b.y - a.y);   // 這一層的方向：0 朝 +z。平面座標的 y 就是場景的 z

/**
 * game：seed-link.js 拿到的那份。people：scene-people.js 的 createPeople()，外殼說的話都進那裡。low：流暢檔與手機，少畫幾個人，也不畫影子。safe()：瀏海。
 */
export function createCrowd({ scene, player, groundAt, okAt, slash, swish, fighting, compile }, people, { low = false, safe } = {}) {
  const most = low ? 8 : 20, shades = low ? 0 : 6, kind = low ? 'low' : 'fine', all = new Map(), spare = LOOKS.map(() => []), dressed = new Map();
  const signs = createSigns({ scene, most, safe });
  let from = null, tick = 0, rested = 0, own = null, ready = false, compiling = false;

  /** 玩家自己的模型載入後才有得借。 */
  function borrow() {
    if (from) return from;
    const skins = [], blade = [];
    player.rig?.group.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    if (!skins.length) return null;
    const sword = player.sword?.group;
    sword?.updateWorldMatrix(true, true);
    sword?.traverse((o) => { if (o.isMesh && o.visible) blade.push({ geometry: coarse(o.geometry, 0.02), material: o.material, matrix: new THREE.Matrix4().copy(sword.matrixWorld).invert().multiply(o.matrixWorld) }); });
    return from = { skins: skins.map((s) => ({ shapes: CELLS[kind].map((c) => coarse(s.geometry, c)), material: s.material })), blade, size: sword?.scale.clone() };
  }
  function skeleton() {
    const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, H, 0.5));
    return buildAutoSkinnedHumanoid(new THREE.Group(), box, new THREE.Vector3(1, H, 1), new THREE.Vector3(0, H / 2, 0), H);      // 只要骨架與姿勢，沒有網格
  }
  /** 這一種外觀的布料與裝備。裝備原本是十幾個小網格，合成一個跟著骨頭動的，每個人只多畫一次。 */
  function outfit(look) {
    if (dressed.has(look)) return dressed.get(look);
    const { color, mix, gamma, gear } = LOOKS[look], stand = new THREE.Group(), materials = borrow().skins.map((s) => { const m = Array.isArray(s.material) ? s.material.map((x) => x.clone()) : s.material.clone(); stand.add(new THREE.Mesh(s.shapes[1], m)); return m; });
    for (const m of materials.flat()) { m.onBeforeCompile = () => {}; m.userData = {}; }
    recolorAlly({ group: stand }, { color, mix, gamma });
    const rig = skeleton();
    dressAlly(rig, H, gear);
    rig.group.updateMatrixWorld(true);
    const back = new THREE.Matrix4().copy(rig.group.matrixWorld).invert(), at = new THREE.Vector3(), turn = new THREE.Matrix3(), m4 = new THREE.Matrix4(), out = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [] };
    BONES.forEach((name, b) => rig.bones[name].traverse((o) => {
      if (!o.isMesh || owner(o, rig.bones) !== rig.bones[name]) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, { position: p, normal: n } = g.attributes, c = o.material.color;
      m4.multiplyMatrices(back, o.matrixWorld); turn.getNormalMatrix(m4);
      for (let i = 0; i < p.count; i++) {
        out.position.push(...at.fromBufferAttribute(p, i).applyMatrix4(m4)); out.normal.push(...at.fromBufferAttribute(n, i).applyMatrix3(turn).normalize());
        out.color.push(c.r, c.g, c.b); out.skinIndex.push(b, 0, 0, 0); out.skinWeight.push(1, 0, 0, 0);
      }
    }));
    let worn = null;
    if (out.position.length) {
      worn = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['skinWeight', 4]]) worn.setAttribute(name, new THREE.Float32BufferAttribute(out[name], size));
      worn.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4));
      worn.computeBoundingSphere();
    }
    const made = { materials, worn };
    dressed.set(look, made);
    return made;
  }
  const owner = (o, bones) => { for (let p = o.parent; p; p = p.parent) if (BONES.some((n) => bones[n] === p)) return p; return null; };
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide });

  function build(look) {
    const { skins: src, blade, size } = borrow(), { materials, worn } = outfit(look), rig = skeleton(), group = new THREE.Group(), bones = new THREE.Skeleton(BONES.map((b) => rig.bones[b]));
    group.add(rig.group); group.scale.setScalar(LOOKS[look].tall ?? 1);
    const put = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.receiveShadow = true; s.frustumCulled = false; s.bind(bones); rig.group.add(s); return s; };
    const skins = src.map((s, i) => put(s.shapes[0], materials[i])), gear = worn && put(worn, cloth);
    // 背上與手裡的位置同 main.js
    const back = new THREE.Group(), hand = new THREE.Group(), sword = new THREE.Group();
    back.position.set(-0.2, 0.34, -0.055); back.rotation.set(0.06, 0.08, -2.62); rig.backSocket.add(back);
    hand.position.set(0.01, -0.02, 0.02); hand.rotation.set(Math.PI * 0.44, 0, 0.1); rig.rightHandSocket.add(hand);
    if (size) sword.scale.copy(size);
    for (const b of blade) { const m = new THREE.Mesh(b.geometry, b.material); b.matrix.decompose(m.position, m.quaternion, m.scale); sword.add(m); }
    back.add(sword);
    group.visible = false; group.name = 'seed-person';
    scene.add(group);
    return { group, rig, skins, gear, back, hand, sword, phase: Math.random() * 6 };
  }
  /** 一格最多做一個新的身體，著色器在背景編好才出現，走路才不會頓。 */
  let worked = false;
  function bodyFor(look) {
    const old = spare[look].pop();
    if (old || worked || !borrow()) return old ?? null;
    worked = true;
    const b = build(look);
    if (!compiling) { compiling = true; Promise.all([b.group, ...signs.things].map((o) => compile(o))).catch(() => {}).then(() => { ready = true; }); }
    return b;
  }
  function draw(one, out) {                                    // 劍在手上還是背上
    const { sword, hand, back } = one.b;
    if (one.out === out) return;
    one.out = out; (out ? hand : back).add(sword); sword.position.set(0, out ? -0.14 : 0, 0);
  }
  function putAway(one) { all.delete(one.who); if (!one.b) return; draw(one, false); one.b.group.visible = false; spare[one.look].push(one.b); }

  /** 同一點站了好幾個人：畫面上各讓開一點。自己穿過他們時不動，站定了才讓。 */
  function spread(near) {
    const me = { x: player.x, y: player.z }, taken = [], now = performance.now();
    for (const one of [...near].sort((a, b) => (a.who < b.who ? -1 : 1))) {
      if (one.p.speed > STILL) { one.slot = NOWHERE; one.since = null; continue; }
      const spot = () => ({ x: one.at.x + one.slot.x, y: one.at.y + one.slot.y });
      if (!one.since || apart(one.since, one.at) > 0.4 || (now > one.next && !isFree(spot(), rested > SETTLES_S ? [...taken, me] : taken, ROOM * 0.8))) {
        one.slot = standApart(one.at, [...taken, me], (x, y) => okAt(x, y) && Math.abs(groundAt(x, y) - one.p.y) < 0.6, one.turn);
        one.since = { ...one.at }; one.next = now + 500;
      }
      taken.push(spot());
    }
  }

  function move(one, dt) {
    const { p, at, aside, slot } = one, fresh = one.x === undefined, dx = slot.x - aside.x, dy = slot.y - aside.y, left = Math.hypot(dx, dy), k = fresh ? 1 : Math.min(1, ASIDE * dt / (left || 1));
    aside.x += dx * k; aside.y += dy * k;
    const goal = { x: at.x + aside.x, y: at.y + aside.y }, gone = fresh || apart(goal, one) > 3.5;
    if (gone) Object.assign(one, goal, { heading: p.heading });
    const ease = 1 - Math.exp(-14 * dt), mx = (goal.x - one.x) * ease, my = (goal.y - one.y) * ease;
    one.x += mx; one.y += my;
    one.speed = gone || !dt ? 0 : Math.hypot(mx, my) / dt;     // 腳步照畫面上真的走了多少，才不會滑
    const want = one.facing ? bearing(one, one.facing) : left > 0.25 && p.speed < STILL ? Math.atan2(dx, dy) : p.heading, turn = wrap(want - one.heading);
    one.heading = wrap(one.heading + Math.max(-9 * dt, Math.min(9 * dt, turn * (1 - Math.exp(-11 * dt)))));
    one.bank = turn;
    const ground = groundAt(one.x, one.y);
    one.h = Math.abs(p.y - ground) < 0.7 ? ground : p.y;       // 坡上兩點之間貼著地；樓上、塔上照他說的
  }

  function waves(dt, near) {
    const me = { x: player.x, y: player.z };
    if (own && ((own.left -= dt) <= 0 || (own.to && !all.has(own.to.who)))) own = null;
    for (const one of near) {
      const on = one.p.act === WAVES;
      if (on && !one.waved) { one.waving = 0; one.facing = null; one.drawn = 0; one.blow = null; } else if (one.waving !== null && (one.waving += dt) > WAVE_S) one.waving = null;
      one.waved = on;
      if (one.waving === null || one.p.speed > STILL) { one.facing = null; one.atMe = false; continue; }
      if (!one.facing) { const to = waveTarget(one.at, [me, ...near.map((o) => o.at)], one.p.sits ? () => one.at.heading : bearing); one.facing = to === me ? me : near.find((o) => o.at === to) ?? null; one.atMe = Boolean(to) && to === me; } else if (one.atMe) one.facing = me;
      if (one.p.sits) one.facing = null;                      // 坐著的人不轉身，看不出面向誰：當作是對最近的一位
    }
  }

  /** 說「在打」的時候一直揮，說停了就把這一招揮完，過一會收劍。 */
  function strike(one, dt) {
    const on = one.p.act === FIGHTS;
    one.drawn = on ? AWAY_S : Math.max(0, one.drawn - dt);
    if (!one.blow) { if (!on) return; const key = COMBO[one.beat++ % COMBO.length]; one.blow = { key, def: CHOSEN.skills[key], t: 0 }; }
    const { blow } = one, was = blow.t / blow.def.dur;
    blow.t += dt;
    if (was < 0.18 && blow.t / blow.def.dur >= 0.18 && one.seen && one.lens > BLOW_ROOM && one.d < SHOWS) {
      slash({ x: one.x, y: one.h + 1.15, z: one.y, heading: one.heading, roll: -blow.def.roll, arcDeg: blow.def.arcDeg, range: blow.def.range, dur: blow.def.dur * 0.75, tint: TINT[blow.key], others: true });
      if (one.d < 14) swish();
    }
    if (blow.t >= blow.def.dur) one.blow = null;
  }
  return {
    /** 自己揮手：站著就挑最近的一位，回傳他在哪（seed-link.js 轉過去）。 */
    wave(standing) { const to = standing ? [...all.values()].filter((o) => o.seen).sort((a, b) => a.d - b.d)[0] ?? null : null; own = { left: WAVE_S, to }; return to; },
    /** 每幀一次。hide：正在跟人說話，畫面留給那個人；或整頁的面板開著、暫停了。那時別人的招式與劍光也停。pointed：外殼的清單選到的人，一定畫、亮起來。 */
    frame(dt, camera, hide, pointed = null) {
      tick += 1; worked = false; rested = player.speed < STILL ? rested + dt : 0;
      const eye = { x: camera.position.x, y: camera.position.z }, me = { x: player.x, y: player.z };
      const here = people.now().map((p) => ({ p, d: Math.hypot(p.x - player.x, p.z - player.z) })).sort((a, b) => (b.p.who === pointed) - (a.p.who === pointed) || a.d - b.d).slice(0, most), names = new Set(here.map(({ p }) => p.who));
      for (const one of [...all.values()]) if (!names.has(one.who)) putAway(one);
      const near = here.map(({ p, d }) => {
        let one = all.get(p.who);
        if (!one) all.set(p.who, one = { who: p.who, look: (p.look % 8 + 8) % 8, turn: (Number(p.who.slice(1)) || 0) * 2.4, aside: { x: 0, y: 0 }, slot: NOWHERE, drawn: 0, sat: 0, beat: 0, blow: null, waving: null, since: null, next: 0, b: null });
        one.p = p; one.d = d; one.at = { x: p.x, y: p.z, heading: p.heading };
        one.b ??= bodyFor(one.look);
        return one;
      });
      spread(near);
      for (const one of near) move(one, dt);
      waves(dt, near);
      const busy = fighting();
      near.forEach((one, i) => {
        const { p, b, d } = one;
        one.lens = Math.hypot(one.x - eye.x, one.h + 1.3 - camera.position.y, one.y - eye.y);
        const front = busy && d < FIGHT_ROOM && Math.abs(wrap(bearing(me, one) - player.heading)) < 0.7;       // 正在打的時候，站在面前的人會蓋住狼
        one.seen = Boolean(b) && ready && !hide && p.fresh > 0.45 && apart(one, me) > CLOSE && one.lens > LENS && !front && !isBetween(eye, me, one);
        if (hide) one.blow = null; else strike(one, dt);
        if (!b) return;
        b.group.visible = one.seen;
        if (!one.seen) return;
        b.phase += dt * one.speed * 2.05;
        b.group.position.set(one.x, one.h, one.y);
        b.group.rotation.y = one.heading;
        const close = d < NEAR[kind];
        b.skins.forEach((m, k) => { m.geometry = from.skins[k].shapes[close ? 0 : 1]; m.castShadow = i < shades; });
        if (b.gear) { b.gear.castShadow = i < shades; b.gear.visible = d < 50; }
        one.sat += ((p.sits ? 1 : 0) - one.sat) * Math.min(1, dt * 6);
        const armed = one.drawn > 0 && one.waving === null && !p.sits && p.act !== TALKS;
        draw(one, armed);
        b.sword.visible = d < 40;
        if (d > FAR && (tick + i) % 2) return;
        b.rig.updatePose({ speed: Math.min(1, one.speed / 6.4), walkPhase: b.phase, time: performance.now() / 1000 + i, combatReady: armed, turnBank: Math.max(-1, Math.min(1, one.bank)) * 0.5,
          attackType: one.blow ? (one.blow.key === 'basic' ? 'attack' : 'skill') : 'none', attackProg: one.blow ? Math.min(1, one.blow.t / one.blow.def.dur) : 0 });
        if (one.sat > 0.01) sitPose(b.rig.bones, one.sat);
        if (one.waving !== null) wavePose(b.rig.bones, one.waving);
        else if (p.act === TALKS) { const t = performance.now() / 1000 + i; b.rig.bones.rightArm.rotation.x = -0.35 + 0.12 * Math.sin(t * 1.9); b.rig.bones.rightForeArm.rotation.x = -1 + 0.25 * Math.sin(t * 2.7); }
      });
      camera.updateMatrixWorld();
      signs.update(dt, near.filter((o) => (o.seen && o.d < 55) || (o.who === pointed && o.b && !hide)).map((o) => ({ x: o.x, y: o.h + (2.02 - SAT * o.sat) * (LOOKS[o.look].tall ?? 1), z: o.y, shown: o.p.fresh, does: o.waving !== null ? 'wave' : o.p.act === TALKS ? 'talk' : null, atMe: o.atMe === true && o.waving !== null, mine: own?.to === o, lit: o.who === pointed })), camera);
    },
    clear() { people.clear(); for (const one of [...all.values()]) putAway(one); signs.clear(); },
    get size() { return all.size; },
    /** 測試用：現在畫了誰、在哪。 */
    get drawn() { return [...all.values()].map((o) => ({ who: o.who, look: o.look, x: o.x, z: o.y, y: o.h, at: o.at, heading: o.heading, speed: o.speed, seen: o.seen, d: o.d, act: o.p.act, atMe: o.atMe, waving: o.waving, sits: o.p.sits, armed: Boolean(o.out), triangles: o.b ? o.b.skins.reduce((n, m) => n + m.geometry.index.count / 3, 0) + (o.b.gear ? o.b.gear.geometry.attributes.position.count / 3 : 0) : 0 })); }
  };
}
