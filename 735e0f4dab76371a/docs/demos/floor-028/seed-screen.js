// 第 028 層在 The Seed 的外殼裡時，畫面上的四件事（seed-link.js 才會載入；直接打開這一層時不載入，一切照原作）：
//   createPocket      原作的介面平常都收著，由外殼的選單叫出來，一次一塊；戰鬥時血量與技能自己出現
//   createTalkCamera  談話時鏡頭轉到看得見對方臉和上半身的地方，不進牆裡，也不被別人擋住
//   clipToWalls       平常走動時鏡頭不退進牆或樓梯裡
//   createGuide       還沒跟誰說過話時，說最近的人在哪個方向、多遠
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import * as THREE from '../../../vendor/three/build/three.module.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// ───────────────────────────────── 牆：main.js 的 world.boxes（沒有高度）。有 off 鍵的是家具與門，擋人但不擋視線

const holds = (b, x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;

/** 從 (ax,az) 往 (bx,bz) 走，碰到方塊的比例 0～1；碰不到是 1。 */
function meets(b, ax, az, bx, bz) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[ax, bx - ax, b.x0, b.x1], [az, bz - az, b.z0, b.z1]]) {
    if (Math.abs(d) < 1e-6) { if (a <= lo || a >= hi) return 1; continue; }
    const [p, q] = d > 0 ? [(lo - a) / d, (hi - a) / d] : [(hi - a) / d, (lo - a) / d];
    t0 = Math.max(t0, p); t1 = Math.min(t1, q);
    if (t0 >= t1) return 1;
  }
  return t0;
}

/** 鏡頭想去的地方 `to`（會被改）：從玩家頭部 (x, y, z) 看過去，牆在前面就停在牆前。 */
export function clipToWalls(boxes, x, y, z, to) {
  const far = Math.hypot(to.x - x, to.z - z);
  if (far < 0.3) return;
  let k = 1;
  for (const b of boxes) if (!('off' in b) && !holds(b, x, z)) k = Math.min(k, meets(b, x, z, to.x, to.z));
  if (k >= 1) return;
  k = Math.max(0.16, k - 0.2 / far);
  to.set(x + (to.x - x) * k, y + (to.y - y) * k, z + (to.z - z) * k);
}

/** 鏡頭離玩家的頭有多近：0（2.4 公尺以上）～1（1.2 公尺以內）。剛進門時背後就是牆，會被擠到這麼近。 */
export const closeness = (camera, player, y) => Math.max(0, Math.min(1, (2.4 - Math.hypot(camera.position.x - player.x, camera.position.y - y, camera.position.z - player.z)) / 1.2));

// ───────────────────────────────── 談話鏡頭

const DEG = Math.PI / 180;
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * game：main.js 給的 { player, boxes, npcs, groundAt, dark }。begin(npc) 開始、end() 結束；update(dt) 每幀，正在用時回傳 true。
 * 位置在對方四周挑：斜斜地從玩家那一側看過去，臉朝著鏡頭、視線上沒有牆、玩家和別人都不在中間。都不行就從玩家眼睛的位置看。
 */
export function createTalkCamera({ camera, scene, player, boxes, npcs, groundAt, dark, adopt = () => {} }) {
  const lamp = new THREE.PointLight(0xffe2c0, 0, 5, 1.3);      // 暗的地方照亮對方的臉；一直都在（燈數不變，不用重編材質），平常不亮
  scene.add(lamp); adopt(lamp);
  const cut = el('div', { id: 'seedCut' });                    // 中間隔著牆：暗下去、切過去、再亮起來
  document.body.append(cut);
  const LEAN = 0.09, LEAN_S = 14;                              // 等回答時慢慢靠近的比例與秒數；回答來了就回原位
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let who = null, shot = null, seen = '', fresh = false, dark_ = 0, lean = 0;
  const from = camera.position.clone(), aim = camera.quaternion.clone(), spot = new THREE.Vector3();

  /** 畫面多高、多寬：對方的頭頂與腰要落在畫面的哪裡（0 是上緣），以及左右放哪裡（−1～1）。 */
  function frame() {                                           // 下面是外殼的字；畫面不變矮，臉要在字的上面。手機跳出鍵盤時這個框才會變矮
    if (innerHeight <= 480) return innerHeight > 260 ? { top: 0.05, waist: 0.72, side: 0 } : { top: 0.13, waist: 1.35, side: 0 };       // 橫放又在打字：只剩一條，留給臉
    return innerWidth <= 700 ? { top: 0.17, waist: 0.53, side: 0 } : { top: 0.11, waist: 0.65, side: 0 };
  }
  function pick() {
    const g = who.n.group, h = 1.75 * g.scale.y, x = g.position.x, z = g.position.z, y = g.position.y;
    const { top, waist, side } = frame();
    const tall = (0.47 * h) / (waist - top);                   // 畫面高度在對方那裡有幾公尺
    const D = Math.max(0.95, tall / (2 * Math.tan(camera.fov * DEG / 2)));
    const toPlayer = Math.atan2(player.x - x, player.z - z);
    const faces = who.turnable || who.mv.goal?.mode !== 'work' ? toPlayer : g.rotation.y;     // 手上有活的人只轉頭
    const others = [[player.x, player.z], ...npcs.list.filter((n) => n !== who && !n.mv.hidden && Math.abs(n.n.group.position.y - y) < 2).map((n) => [n.n.group.position.x, n.n.group.position.z])];
    const around = boxes.filter((b) => !b.off && holds(b, x, z, 6));
    let best = null;
    const weigh = (cx, cz, d, off) => {
      let cost = Math.abs(Math.abs(off) - 38) / 50 + Math.abs(turn(Math.atan2(cx - x, cz - z) - faces)) / 1.1 + (D - d) / D;
      for (const b of around) {
        if (holds(b, cx, cz, 0.12) && !(('off' in b) && meets(b, player.x, player.z, x, z) < 1)) return Infinity;     // 隔在兩人中間的家具（吧台、桌子）都是矮的
        if (!('off' in b) && !holds(b, x, z) && meets(b, x, z, cx, cz) < 1) return Infinity;
      }
      for (const [ox, oz] of others) {
        const t = Math.max(0, Math.min(1.15, ((ox - x) * (cx - x) + (oz - z) * (cz - z)) / (d * d)));
        const gap = Math.hypot(ox - (x + (cx - x) * t), oz - (z + (cz - z) * t));
        if (gap < 0.5 && t > 0.05) cost += 4 * (1 - gap / 0.5) + 2;
      }
      return cost;
    };
    for (const d of [D, D * 0.82, D * 1.15]) for (const off of [38, -38, 55, -55, 24, -24, 75, -75, 100, -100, 130, -130, 160]) {
      const a = toPlayer + off * DEG, cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d, cost = weigh(cx, cz, d, off);
      if (cost < (best?.cost ?? Infinity)) best = { cost, x: cx, z: cz, d };
    }
    if (!best || best.cost > 5) {                              // 玩家站得到的地方一定不在牆裡
      const d = Math.max(0.6, Math.hypot(player.x - x, player.z - z)), nx = (player.z - z) / d, nz = -(player.x - x) / d;
      best = { x: player.x + nx * 0.25, z: player.z + nz * 0.25, d };
    }
    const see = 2 * best.d * Math.tan(camera.fov * DEG / 2), crown = y + 1.03 * h;
    let mid = crown - (0.5 - top) * see;                       // 畫面中央在對方身上的高度
    const cy = Math.max(mid, y + 0.86 * h, groundAt(best.x, best.z) + 0.5);
    const rx = (z - best.z) / best.d, rz = -(x - best.x) / best.d, shift = side * see * camera.aspect / 2;    // 往鏡頭的左邊看，人就在右邊
    camera.position.set(best.x, cy, best.z);
    camera.up.set(0, 1, 0);
    for (let i = 0; i < 4; i++) {                              // 靠得近時俯角會把頭往上推：看頭頂落在哪，再校正
      camera.lookAt(x + rx * shift, mid, z + rz * shift);
      camera.updateMatrixWorld();
      mid += (top - (1 - spot.set(x, crown, z).project(camera).y) / 2) * see * 0.9;
    }
    const out = { at: camera.position.clone(), to: camera.quaternion.clone(), face: spot.set(x, y + 0.9 * h, z).clone() };
    camera.position.copy(from); camera.quaternion.copy(aim);
    return out;
  }
  return {
    begin(npc) { who = npc; shot = null; fresh = true; lean = 0; },
    end() { who = null; lamp.intensity = 0; dark_ = 0; cut.classList.remove('on'); },
    get on() { return who !== null; },
    /** waits：對方正在等伺服器回應。 */
    update(dt, waits = false) {
      if (!who) return false;
      const now = [innerWidth, innerHeight, Math.round(camera.aspect * 20), Math.round(player.x * 4), Math.round(player.z * 4)].join();
      if (!shot || now !== seen) { from.copy(camera.position); aim.copy(camera.quaternion); shot = pick(); seen = now; }
      if (fresh) {
        fresh = false;
        const wall = boxes.some((b) => !('off' in b) && meets(b, camera.position.x, camera.position.z, shot.at.x, shot.at.z) < 1);
        if (still) { camera.position.copy(shot.at); camera.quaternion.copy(shot.to); }
        else if (wall || camera.position.distanceTo(shot.at) > 9) { dark_ = 0.12; cut.classList.add('on'); }
      }
      if (dark_ > 0) {
        dark_ -= dt;
        if (dark_ > 0) return true;
        cut.classList.remove('on'); camera.position.copy(shot.at); camera.quaternion.copy(shot.to);
      }
      lean = waits && !still ? Math.min(1, lean + dt / LEAN_S) : Math.max(0, lean - dt * 1.5);
      spot.copy(shot.at).lerp(shot.face, LEAN * lean * (2 - lean));
      const k = Math.min(1, dt * 7);
      camera.position.lerp(spot, k);
      camera.quaternion.slerp(shot.to, k);
      lamp.position.copy(shot.at); lamp.position.y += 0.35;
      lamp.intensity += (2.6 * dark() - lamp.intensity) * Math.min(1, dt * 4);
      return true;
    }
  };
}

// ───────────────────────────────── 指引：最近的人在哪

/** game：{ player, cam, npcs, town: { x0, x1, z0, gate }, inInn(x, z) }。cast：可以談話的人。 */
export function createGuide({ player, cam, npcs, town, inInn, idle }, cast) {
  const arrow = el('i', { textContent: '➤' }), text = el('span'), box = el('div', { id: 'seedGuide', hidden: true }, arrow, text);
  box.setAttribute('role', 'status');
  document.body.append(box);
  let done = false, wait = 0, way = null;
  const outside = () => player.z < town.z0 + 1;
  function plan() {
    const [gx, gz] = town.gate, [sx, sz] = outside() ? [gx, gz] : [player.x, player.z];
    const near = [...cast.values()].filter((n) => !n.mv.hidden).map((n) => [Math.hypot(n.n.group.position.x - sx, n.n.group.position.z - sz) - (n === way?.npc ? 6 : 0), n]).sort((a, b) => a[0] - b[0])[0];
    if (!near) return null;
    const npc = near[1], { x, z } = npc.n.group.position;
    const path = [...(outside() ? [[gx, gz]] : []), ...npcs.nav.path(sx, sz, x, z)];
    return { npc, path, inn: inInn(x, z) && !inInn(player.x, player.z) };
  }
  return {
    /** 跟五位之一說過一次話就知道怎麼做了（別人只有原本的台詞，打不了字）。 */
    met() { done = true; box.hidden = true; },
    update(dt) {
      if (done) return;
      wait -= dt;
      if (wait <= 0 || !way) { wait = 0.7; way = plan(); }
      const path = way?.path ?? [];
      while (path.length > 1 && Math.hypot(path[0][0] - player.x, path[0][1] - player.z) < 1.6) path.shift();
      let far = 0, [px, pz] = [player.x, player.z];
      for (const [x, z] of path) { far += Math.hypot(x - px, z - pz); [px, pz] = [x, z]; }
      box.hidden = !path.length || !idle() || (far < 3.4 && !way.inn);                // （人在旅店裡、玩家在門外：再近也還沒到）
      if (box.hidden) return;
      const a = turn(Math.atan2(path[0][0] - player.x, path[0][1] - player.z) - cam.yaw - Math.PI);           // 相對於鏡頭的前方，往左是正
      arrow.style.transform = `rotate(${Math.round(-90 - a / DEG)}deg)`;
      box.dataset.turn = (a / DEG).toFixed(0);
      const said = `${outside() ? '進城找' : way.inn ? '旅店內・' : ''}${way.npc.info.name}　${Math.round(far)} 公尺`;
      if (text.textContent !== said) text.textContent = said;
    }
  };
}

// ───────────────────────────────── 原作的介面

/** 外殼選單的代號 → 這一層的哪一塊。map 是大地圖，skills、bag、settings 是原本的選單。 */
const BLOCKS = { quests: 'quests', weather: 'gauge', places: 'places' };

/** game：{ view, setView, menu, map, fighting }。回傳 open(代號)、close()、frame(dt)、on（是不是手機）。 */
export function createPocket({ view, setView, menu, map, fighting }) {
  const { body } = document;
  const touch = matchMedia('(hover: none) and (pointer: coarse)');
  body.classList.add('pocket');
  let block = null, calm = 99;
  const x = el('button', { type: 'button', id: 'pocketX', hidden: true, textContent: '關閉' });
  body.append(x);
  function show(next) {
    if (view.mode === 'bird' && next !== 'places') setView('walk');              // 收起「地點」就回到角色
    block = next;
    if (next) body.dataset.block = next; else delete body.dataset.block;
    x.hidden = next === null;
  }
  const close = () => { if (block !== null) show(null); };
  x.onclick = close;
  function open(what) {
    if (what === 'map') { close(); map(true); } else if (BLOCKS[what]) { show(BLOCKS[what]); if (what === 'places') setView('bird'); } else if (['skills', 'bag', 'settings'].includes(what)) { close(); menu.show(what); }
  }
  addEventListener('keydown', (e) => {                          // 原作的 L 是展開任務欄；這裡任務欄平常收著
    if (e.target.matches?.('input, textarea')) return;
    if (e.code === 'KeyL' && !e.repeat) { e.stopImmediatePropagation(); if (block === 'quests') close(); else open('quests'); }
    if (e.key === 'Escape' && block !== null) { e.stopImmediatePropagation(); close(); }
  }, true);
  return {
    get on() { return touch.matches; },
    open, close,
    frame(dt) {
      if (block === 'places' && view.mode !== 'bird') close();                    // 用原本的「步行」或 O 回來了
      else if (block === null && view.mode === 'bird') show('places');
      calm = fighting() ? 0 : calm + dt; body.classList.toggle('fight', calm < 3);
    }
  };
}

/** 提示與招呼的框點一下照舊；手指從那裡開始拖，就當成是在畫面上拖（走路、轉方向），不會被框擋住。 */
export function dragThrough(canvas, ids) {
  for (const id of ids) {
    const box = document.getElementById(id);
    let down = null;
    box?.addEventListener('pointerdown', (e) => { down = e.pointerType === 'touch' ? e : null; });
    box?.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.pointerId || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 8) return;
      const { pointerId, clientX, clientY } = down;
      down = null;
      const on = { pointerId, pointerType: 'touch', button: 0, buttons: 1, bubbles: true };
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...on, clientX, clientY }));       // 之後的移動由畫布接手（setPointerCapture）
      canvas.dispatchEvent(new PointerEvent('pointermove', { ...on, clientX: e.clientX, clientY: e.clientY }));
    });
  }
}
