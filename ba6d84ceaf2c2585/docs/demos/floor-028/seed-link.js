// 第 028 層嵌在 The Seed 的外殼頁裡時才載入（網址有 ?shell=，由外殼加上）；直接打開這一層完全不會執行。
// 登入、打字、對話與伺服器的每一個字都在外殼那一邊，這裡拿不到也不需要：只告訴外殼玩家走到誰旁邊、載入到哪裡，並聽外殼說
// 現在跟誰說話、誰在想。說話時外殼的字疊在畫面下方，這裡把鏡頭轉過去、讓那個人留在原地。接法見 docs/shared/seed-port/README.md。
// 時段與天氣也跟著伺服器（seed-world.js）：天色、作息、黑旗與雨就跟著變。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { unlockOnTap } from '../../shared/phone/sound.js';
import { createPeople } from '../../shared/seed-port/scene-people.js';
import { connectShell } from '../../shared/seed-port/scene-port.js';
import { closeness, createPocket, createTalkCamera, dragThrough } from './seed-screen.js';
import { clipToWalls } from './seed-walls.js';
import { createShopKey } from './seed-craft.js';
import { createGuide } from './seed-guide.js';
import { createActs } from './seed-acts.js';
import { spotOf } from './seed-spots.js';
import { createGoal } from './seed-goal.js';
import { createHud } from './seed-hud.js';
import { createDay, createSky, unseen, worldStep } from './seed-world.js';
import { keepHere, loadHere } from './save-store.js';
import { LOW } from './quality.js';

const NPC_KEYS = ['rin', 'helga', 'solvi', 'torg', 'gray'];  // 有人物卡的五位；代號與外殼的場景清單相同

const later = {};                                            // start() 之前先收著：外殼一接上就會說
let shell = null, pointed = null;                            // pointed：外殼的清單選到哪一位玩家
const people = createPeople();                               // 其他玩家在哪：外殼說的都進這裡，畫的部分（seed-people.js）要用才載入
const FINGERS = matchMedia('(hover: none) and (pointer: coarse)').matches;      // 用拇指玩：Boss 頁也要知道瀏海在哪裡

/** 畫面中斷了：記下站在哪裡與任務，玩家按「重新載入」後從那裡接下去。自己恢復了就丟掉；還沒開始走，上一次記的還在就留著。 */
function dark(on) {
  later.dark = on; if (!on) later.on?.go();
  const at = later.on?.here() ?? null;
  if (at === null) return on && loadHere() !== null;
  return keepHere(on ? at : null) && on && (at.fight ? 'fight' : true);
}

/** 一開始載入就接上外殼：進門畫面要知道載入到哪裡。說話的人與鏡頭等蓋好才有（start）。game：不是 Boss 頁。 */
export function connect({ game }) {
  const keep = (name) => (...args) => { if (later.on) later.on[name](...args); else (later.said ??= new Map()).set(name === 'onThinking' || name === 'onSpeaking' ? name + args[0] : name, [name, args]); };
  let k = null, built = false, waiting = 0;                    // 載入到哪裡；蓋好了沒有；main.js 正在等幾樣東西
  shell = connectShell({ npcs: game ? NPC_KEYS : [], progress: game, acts: game, onOpen: game ? keep('onOpen') : null, onGuide: game ? keep('onGuide') : null, onHud: game || FINGERS ? keep('onHud') : null, steps: game, thumbs: FINGERS,
    onPeople: game ? (message) => people.hear(message) : null, onWave: game ? () => later.on?.onWave() : null, onSit: game ? (on) => later.on?.onSit(on) : null, onPoint: game ? (who) => { pointed = who; } : null,
    onDark: dark,
    ...Object.fromEntries(['onThinking', 'onSpeaking', 'onTalk', 'onPresent', 'onTime', 'onPause', 'onInput', 'onAudio'].map((n) => [n, keep(n)])) });
  if (shell) {
    // 蓋不起來（沒有 WebGL、檔案沒下載到）就告訴外殼，玩家才有路可走。不是每個錯誤都要緊：main.js 還在等人物檔、
    // 角色模型這些有期限的東西，就表示它活著；其他時候，三秒內還有進度就不算
    const there = () => built || (!game && Boolean(later.on));       // Boss 頁不報進度：接上（start）就算蓋好了
    const bad = () => { const at = k; setTimeout(() => { if (!there() && !waiting && k === at) shell.failed(); }, 3000); };
    for (const type of ['error', 'unhandledrejection']) addEventListener(type, () => { if (!there() && !waiting) bad(); });
  }
  return shell && { ...shell, progress(done) { k = done; built = done >= 1; shell.progress(done); },
    /** 等這樣東西的時候出的錯不算蓋不起來。 */
    async during(promise) { waiting += 1; try { return await promise; } finally { waiting -= 1; } } };
}

/**
 * main.js 給的：here（畫面中斷時要記的）、npcs、camera、voice、block（暫停操作）、still（放開正在按、正在拖的）、hush（外殼要安靜）、clock（塔鐘；null：不跟世界的時段與天氣）、leadS（雨前幾秒升黑旗）、game（畫面要用的，見 seed-screen.js；
 * null：Boss 頁，畫面照舊）、thumbs（用拇指玩：touch.js 的鈕接手「跟誰說話」）、swap（外殼記得的左右對調，照它換）。沒有外殼就回傳 null。
 */
export function start({ here, npcs, camera, voice, block, still = () => {}, hush = () => {}, clock = null, leadS = 90, game = null, thumbs = () => false, swap = () => {} }) {
  if (!shell) return null;
  const cast = new Map(npcs.list.filter((n) => NPC_KEYS.includes(n.key)).map((n) => [n.key, n]));
  const { body } = document;
  let paused = false, told = false, begun = null;              // 外殼要玩家先看別的；外殼說過話了；接著要做的事
  const go = () => { if (begun && told && !paused && !later.dark) { const fn = begun; begun = null; fn(); } };      // 畫面已經斷了：晚到的「可以走了」不算，也不能把剛記下的位置丟掉
  const day = clock && createDay({ clock, arrange: () => npcs.arrange(entered ? unseen : () => true) }), sky = clock && game && createSky(leadS);
  let entered = false;                                         // 場景開始走了：聲音要解鎖，大家不能在眼前憑空換位置。從進門畫面進來、從 Boss 頁回來都一樣（主場景看 weather，Boss 頁沒有天氣，看 tick）
  let swapped = null;                                          // 左右對調：框裡不能存，外殼記著；舊的外殼不說，就是 null
  let safe = null;                                             // 瀏海與底部橫條：框裡問不到，外殼說的
  let near = null, with_ = null;                               // 站在誰旁邊；外殼裡正在跟誰說話
  let theirs = new Set(), busy = false;                        // 外殼接手的人（可能只有五位中的幾位，其他人說原本的台詞）；現在不能談話
  const quiet = new Set();                                     // 這些人現在說的是外殼的話（在想、想好了還沒聽、正在說）：原本的招呼不出聲
  const waits = new Map(), STAY_S = 600;                       // 他們留在原地等玩家回來，最多這麼久（秒）
  const acts = createActs();
  const talk = game && createTalkCamera({ camera, npcs, ...game });
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const pocket = game && createPocket(game, (what) => { if (what === 'quests') shell.did('quests'); });
  /** 有面板蓋在上面（選單、地圖、卡片另外會暫停操作）：教學、指引都先收著。 */
  const covered = () => Boolean(pocket?.opened) || Boolean(document.getElementById('bossBrief')?.classList.contains('show'));
  const guide = game && createGuide({ npcs, ...game }, cast, createGoal(game.quests, { touch }), covered);
  // 其他玩家：外殼要玩家分享位置時才載入。沒載到就過一陣子再試
  let crowd = null, asking = false, retry = 0, waved = null, struck = 0, sits = false, sat = 0;      // waved：自己正在揮手 { since, to }；sits：坐在地上，sat：坐下去幾成；struck：剛出過招（連揮的空檔不算停手）
  function others(dt) {
    if (sits && (!shell.sharing || with_ !== null || game.fighting() || !maySit())) sits = false;      // 走動、打鬥、說話就站起來
    sat += ((sits ? 1 : 0) - sat) * Math.min(1, dt * 6);
    if (!shell.sharing) { if (crowd?.all.size) crowd.all.clear(); return; }
    if (!crowd) {
      if (asking || (retry -= dt) > 0) return;
      asking = true;
      import('./seed-people.js').then((m) => { crowd = { ...m, all: m.createCrowd({ ...game, okAt }, people, { low: LOW || touch, safe: () => safe }) }; }).catch((err) => { retry = 8; console.warn('[f028] seed-people 載入失敗，看不到其他玩家', err); }).finally(() => { asking = false; });
      return;
    }
    struck = game.striking() ? 0.5 : struck - dt;
    const covered = with_ === null && game.paused();             // 大地圖、背包、商店開著，或外殼要玩家先看別的：不在場，也不畫別人
    shell.me(covered ? null : crowd.mine(game, with_ !== null, struck > 0, sits));
    crowd.all.frame(dt, camera, covered || with_ !== null || game.view.mode !== 'walk', pointed);
    if (game.striking() || game.dodging()) waved = null;          // 出招、閃避一開始就不再轉身，第一刀才不會砍歪
    if (waved && (waved.since += dt) > 2.2) waved = null;
    const { player: p } = game, to = waved?.to;
    if (!to) return;
    if (p.speed > 0.4 || game.fighting()) { waved.to = null; return; }
    const turn = Math.atan2(to.x - p.x, to.y - p.z) - p.heading;
    p.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9);
  }
  /** 自己站著沒動，也沒在閃、沒被震倒：坐得下。 */
  const maySit = () => game.player.active && game.player.speed < 0.4 && !(game.player.stun > 0) && game.view.mode === 'walk';
  /** 這裡站不站得住人：錯開時不站進牆、樹、桌子裡。 */
  const okAt = (x, z) => !game.boxes.some((b) => !b.off && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) && !game.colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  let hud = null;                                              // 舊的外殼不說要放哪裡：不建立，照舊只有上方那一行
  const shopKey = game && createShopKey(game, [{ npc: cast.get('torg'), label: '訂製', ...game.craft },
    ...[['otto', '點餐'], ['vera', '換防具']].map(([key, label]) => ({ npc: npcs.list.find((n) => n.key === key), label, near: () => game.counter.near(key), open: () => game.counter.open(key) }))],
  () => with_ === null && game.free() && !covered() && !body.classList.contains('fight'));
  if (game) dragThrough(game.canvas, ['npcTalk', 'npcPrompt', 'actPrompt', 'gatherPrompt']);
  // 不用滑鼠轉視角：Z 往左、C 往右。沒有的話，只用鍵盤的人只能朝固定的方向走（外殼的指南照場景清單的 lookKeys 寫）
  const turning = new Set(), TURN = { KeyZ: 1, KeyC: -1 }, TURN_S = 1.9;
  if (game) {
    addEventListener('keydown', (e) => { if (Object.hasOwn(TURN, e.code) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches?.('input, textarea')) turning.add(e.code); });
    addEventListener('keyup', (e) => { turning.delete(e.code); });
    addEventListener('blur', () => { turning.clear(); });
  }
  const letGo = () => { turning.clear(); still(); };              // 按住、拖住的都放開，轉視角的鍵也是

  /** 走近時的招呼：小字，沒有名牌，她也不轉身。真正的回答在外殼的對話裡，兩種不會弄混。 */
  const aside = document.createElement('p');
  aside.id = 'seedAside'; aside.hidden = true;
  body.append(aside);
  let asideOf = null;
  function murmur() {
    const key = near !== null && with_ === null && !quiet.has(near) && document.getElementById('actPrompt').hidden && !body.classList.contains('fight') ? near : null;
    if (key === asideOf) return;
    asideOf = key;
    aside.hidden = key === null;
    if (key === null) return;                                  // 只有字：出聲的是對話裡真的回答
    const text = npcs.murmur(cast.get(key));
    aside.textContent = /[「（]/.test(text) ? text : `「${text}」`;
  }
  // 沒有人教過怎麼走之前：一行提示，走一步就消失。外殼會教（onGuide）的話就不用
  const hint = document.createElement('div');
  hint.id = 'seedHint'; hint.hidden = true;
  if (touch) hint.textContent = '在左半邊往上拖曳';
  else for (const [k, t] of [['W', '前進'], ['E', '說話']]) { const s = document.createElement('span'), b = document.createElement('kbd'); b.textContent = k; s.append(b, t); hint.append(s); }
  body.append(hint);
  let hinted = null, taught = false;                           // 出現提示時站的地方；外殼會教
  let stood = null, rest = 0;                                  // 上次說「走過了」時站的地方；再過多久才再說

  const on = {
    /** 等回應時做的事（seed-acts.js；npcs.js 每幀呼叫 npc.think）。 */
    onThinking(key, yes, act) { acts.set(cast.get(key), yes ? act ?? 'think' : null); },
    onSpeaking(key, yes) { if (yes) quiet.add(key); else quiet.delete(key); if (yes) voice.stop(); },
    onTalk({ open, npc }) {
      const who = open ? cast.get(npc) ?? null : null;
      body.classList.toggle('seed-talk', open);
      if (who === with_) return;
      with_ = who;
      if (who) { letGo(); pocket?.close(); npcs.hold(who); talk?.begin(who); } else { npcs.hold(null); talk?.end(); }
    },
    onOpen(what) { pocket?.open(what); },
    /** 玩家要不要看指引（外殼的選單）。 */
    onGuide(yes) { taught = true; hinted = null; hint.hidden = true; guide?.show(yes); },
    /** 走路時要看到哪幾樣、放在哪裡（seed-hud.js）。 */
    onHud(what) { safe = what.safe ?? null; if (typeof what.swap === 'boolean' && what.swap !== swapped) swap(swapped = what.swap); if (!game) return; guide.hand(); hud ??= createHud(game, { camera, guide, free: () => game.free() && !covered() && with_ === null }); hud.tell(what); },
    /** 畫面中斷時要記的（main.js）；還沒開始走就沒有。 */
    here: () => (entered ? { ...here(), aim: guide?.keeps } : null),
    /** 畫面斷了又好了：剛才擋著沒開場的，現在可以開。 */
    go: () => go(),
    /** 玩家按了揮手：站著就轉向最近的一位；正在走、打鬥、說話時不轉。 */
    onWave() {
      if (!crowd || with_ !== null || !game.player.active) return;
      const still = game.player.speed < 0.4 && !sits && !game.fighting() && !game.striking() && !game.dodging();
      if (!game.fighting()) game.sheathe();
      waved = { since: 0, to: crowd.all.wave(still) };
    },
    /** 外殼的鈕或 X：坐在地上、站起來。 */
    onSit(on) { if (on && (!crowd || with_ !== null || game.fighting() || !maySit())) return; if (on) game.sheathe(); sits = on; },
    onPause(yes) { paused = yes; block(yes); go(); },
    /** 玩家現在能不能操作這一層。外殼的選單、對話開著時按鍵本來就進不來；要放開的是已經按住、拖住的，不然會一直走。 */
    onInput(active) { if (!active) letGo(); },
    onAudio({ muted }) { hush(muted); },
    onPresent(list) {                                          // 不能談話、還在門口時外殼說的是空的：不是真的沒有人
      if (list.length || !(busy || paused)) theirs = new Set(list);
      told = true; setTimeout(go, 0);                          // 外殼接上後說的第一件事（要先看別的，在這之前就說了）
    },
    /** 世界換了時段或天氣。 */
    onTime(phase, weather) { day?.hear(phase); sky?.hear(weather); }
  };
  later.on = on;
  const at = game && loadHere();                               // 畫面中斷過：先站回去，還開著的對話才找得到旁邊的人
  if (at) { Object.assign(game.player, { x: at.x, z: at.z }); if (at.aim) guide.recall(at.aim); }
  for (const [name, args] of later.said?.values() ?? []) on[name](...args);
  later.said = null;

  return {
    /** 樓層的開場：外殼的進門畫面開了才輪到它；外殼一直沒有回話就不等了。說明卡不出現，直接站在路上。 */
    begin(fn) {
      if (game) {                                              // 一開始就面向城門：能談話的人都在裡面
        const { player, cam, town: { gate } } = game;
        player.heading = Math.atan2(gate[0] - player.x, gate[1] - player.z); cam.yaw = player.heading + Math.PI;
        if (at) game.comeBack(at);
      }
      begun = () => { if (!game) { fn(); return; } keepHere(null); game.begin(); if (!taught) { hinted = [game.player.x, game.player.z]; hint.hidden = false; } };
      go(); setTimeout(() => { told = true; go(); }, 5000);
    },
    /** 正在談話：鏡頭歸這裡管，回傳 true。 */
    talkCamera(dt) { return Boolean(talk?.on) && talk.update(dt, acts.busy(with_)); },
    /** 說話時玩家不能動：狼不靠過來，也不會受傷。 */
    get talking() { return with_ !== null; },
    clip(y, to) { if (game) clipToWalls(game.boxes, game.player.x, y, game.player.z, to); },
    /** 手機：角色在畫面上高一點，腳下留給提示。 */
    lower: () => (pocket?.on ? 0.75 : 0),
    get pocket() { return Boolean(pocket?.on); },
    /** 鏡頭貼近時往前看，0～1。 */
    close: (y) => (game ? closeness(camera, game.player, y) : 0),
    /** main.js 擺好玩家的姿勢之後：坐著就換掉腿，正在揮手就換掉右臂。 */
    pose(bones) { if (!crowd) return; if (sat > 0.01) crowd.sitPose(bones, sat); if (waved) crowd.wavePose(bones, waved.since); },
    /** 測試用。 */
    get crowd() { return crowd?.all ?? null; },
    frame(dt) {
      guide?.update(dt); pocket?.frame(dt); hud?.frame(dt);
      if (!game) return;
      others(dt);
      const { player: p } = game;
      if (with_ === null && game.free()) for (const code of turning) game.cam.yaw += TURN[code] * TURN_S * dt;
      p.group.visible = with_ === null && (game.view.mode === 'bird' || closeness(camera, p, p.group.position.y + 1.5) < 0.75);      // 太近時不畫自己；說話時鏡頭在兩人中間，也不畫
      for (const [key, npc] of cast) shell.at(key, spotOf(npc, game.inInn));       // 他們在哪、在做什麼：只有代號，變了才送
      for (const [key, npc] of cast) { const s = quiet.has(key) ? (waits.get(key) ?? 0) + dt : 0; waits.set(key, s); npc.stay = s > 0 && s < STAY_S; }
      if (hinted && Math.hypot(p.x - hinted[0], p.z - hinted[1]) > 0.6) { hinted = null; hint.hidden = true; }
      stood ??= [p.x, p.z]; rest -= dt;
      if (rest <= 0 && Math.hypot(p.x - stood[0], p.z - stood[1]) > 0.6) { stood = null; rest = 1; shell.did('walk'); }      // 教學可以重看，所以每次走都說，一秒最多一次
      shopKey();
      murmur();
    },
    /** 開始跟誰說話：外殼裡的五位，或這一層自己的人。 */
    talked() { guide?.met(); shell.did('talk'); },
    /** 每幀由 main.js 的 onUI 呼叫：best 是旁邊的人，talking 是正在說原本台詞的人（或 null）。這個人的提示與對話歸外殼時回傳 true。外殼沒有接手的，照原本的台詞。 */
    onNpc(best, talking) {
      const walking = !game || game.free();
      busy = Boolean(game) && (!walking || covered()) && with_ === null; shell.busy(busy);
      const key = best && cast.has(best.key) && theirs.has(best.key) && walking && !body.classList.contains('act-first') ? best.key : null;
      if (key !== near) { near = key; body.classList.toggle('seed-near', key !== null); }
      shell.near(thumbs() ? null : near);                      // 用拇指時由這一層的鈕說：外殼的在畫面正中間，兩手拿著碰不到
      const who = talking ?? best;
      return Boolean(who && cast.has(who.key) && (who === with_ || theirs.has(who.key)));
    },
    get beside() { return near !== null; },
    /** 旁邊是五位之一，現在能跟他說話：叫什麼、是不是正在想（thinking）、有一句還沒聽（owed）。 */
    get hail() { const n = near !== null && with_ === null ? cast.get(near) : null; return n ? { name: n.info.name, state: !quiet.has(near) ? '' : acts.busy(n) ? 'thinking' : 'owed' } : null; },
    get safe() { return safe; },
    get swapped() { return swapped; },
    /** 玩家在設定裡換了左右：請外殼記著。 */
    keepSwap(yes) { swapped = yes; shell.swapped(yes); },
    /** 按 E：旁邊是五位之一，就由外殼打開對話（true）；其他情況交給原本的「下一句」。有一塊開著時，先收起它。 */
    takeE() { if (near !== null && pocket?.opened) { pocket.close(); return true; } return near !== null && shell.meet(near); },
    /** 每幀：塔鐘往新的時段走。 */
    tick(dt) { if (!game && !paused && !entered && !later.dark) { entered = true; keepHere(null); } day?.tick(dt); },
    timeLabel: () => day?.label() ?? '…',
    /** 這一格真的過了多久：天色與天氣用。 */
    step: worldStep,
    /** 場景在走的每一幀：世界現在的天氣，null 是照這一層自己的時程。shown 見 seed-world.js 的 createSky。 */
    weather(dt, shown) {
      if (!entered) { entered = true; if (game) unlockOnTap(game.sound); }
      return sky?.now(dt, shown) ?? null;
    },
    /** 玩家在這裡有東西會隨著離頁不見：外殼在他離開前提醒一次。 */
    carries(yes) { shell.carries(yes); }
  };
}
