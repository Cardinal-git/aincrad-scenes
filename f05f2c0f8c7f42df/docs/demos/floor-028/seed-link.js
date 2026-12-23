// 第 028 層嵌在 The Seed 的外殼頁裡時才載入（網址有 ?shell=，由外殼加上）；直接打開這一層完全不會執行。
// 登入、打字、對話與伺服器的每一個字都在外殼那一邊，這裡拿不到也不需要：只告訴外殼玩家走到誰旁邊、載入到哪裡，並聽外殼說
// 現在跟誰說話、誰在想。說話時外殼的字疊在畫面下方，這裡把鏡頭轉過去、讓那個人留在原地。接法見 docs/shared/seed-port/README.md。
// 時間也跟著伺服器：外殼只說現在是哪個時段（一個 id），這裡把塔鐘調到那個時段的代表時刻，天色與作息就跟著變。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { connectShell } from '../../shared/seed-port/scene-port.js';
import { clipToWalls, closeness, createPocket, createTalkCamera, dragThrough } from './seed-screen.js';
import { createCraftKey } from './seed-craft.js';
import { createGuide } from './seed-guide.js';
import { createActs } from './seed-acts.js';
import { createGoal } from './seed-goal.js';

const NPC_KEYS = ['rin', 'helga', 'solvi', 'torg', 'gray'];  // 有人物卡的五位；代號與外殼的場景清單相同

// 時段 → [代表時刻, 名稱]；名稱與外殼的狀態列相同。傍晚用 17 點：冬天這時太陽剛下山，還有餘光
const PERIODS = { dawn: [6, '黎明'], morning: [9, '早晨'], day: [12, '白天'], noon: [12, '正午'], afternoon: [14.5, '午後'], dusk: [17, '黃昏'],
  evening: [17, '傍晚'], night: [23, '夜晚'], midnight: [0.5, '深夜'] };
const HOUR = 3600000;

const later = {};                                            // start() 之前先收著：外殼一接上就會說
let shell = null;

/** 一開始載入就接上外殼：進門畫面要知道載入到哪裡。說話的人與鏡頭等蓋好才有（start）。game：不是 Boss 頁。 */
export function connect({ game }) {
  const keep = (name) => (...args) => { if (later.on) later.on[name](...args); else (later.said ??= new Map()).set(name === 'onThinking' || name === 'onSpeaking' ? name + args[0] : name, [name, args]); };
  let k = null, built = false, waiting = 0;                    // 載入到哪裡；蓋好了沒有；main.js 正在等幾樣東西
  shell = connectShell({ npcs: game ? NPC_KEYS : [], progress: game, acts: game, onOpen: game ? keep('onOpen') : null, onGuide: game ? keep('onGuide') : null, steps: game,
    ...Object.fromEntries(['onThinking', 'onSpeaking', 'onTalk', 'onPresent', 'onTime', 'onPause'].map((n) => [n, keep(n)])) });
  if (shell && game) {
    // 蓋不起來（沒有 WebGL、檔案沒下載到）就告訴外殼，玩家才有路可走。不是每個錯誤都要緊：main.js 還在等人物檔、
    // 角色模型這些有期限的東西，就表示它活著；其他時候，三秒內還有進度就不算
    const bad = () => { const at = k; setTimeout(() => { if (!built && !waiting && k === at) shell.failed(); }, 3000); };
    for (const type of ['error', 'unhandledrejection']) addEventListener(type, () => { if (!built && !waiting) bad(); });
  }
  return shell && { ...shell, progress(done) { k = done; built = done >= 1; shell.progress(done); },
    /** 等這樣東西的時候出的錯不算蓋不起來。 */
    async during(promise) { waiting += 1; try { return await promise; } finally { waiting -= 1; } } };
}

/**
 * main.js 給的：npcs、camera、voice、block（暫停操作）、still（放開正在按、正在拖的）、clock（塔鐘；null：不跟世界時間）、game（畫面要用的，見 seed-screen.js；
 * null：Boss 頁，畫面照舊）。沒有外殼就回傳 null。
 */
export function start({ npcs, camera, voice, block, still = () => {}, clock = null, game = null }) {
  if (!shell) return null;
  const cast = new Map(npcs.list.filter((n) => NPC_KEYS.includes(n.key)).map((n) => [n.key, n]));
  const { body } = document;
  let paused = false, told = false, begun = null;              // 外殼要玩家先看別的；外殼說過話了；接著要做的事
  const go = () => { if (begun && told && !paused) { const fn = begun; begun = null; fn(); } };
  let period = null, ahead = 0;                                // 現在的時段；塔鐘還要往前走多少毫秒
  let near = null, with_ = null;                               // 站在誰旁邊；外殼裡正在跟誰說話
  const quiet = new Set();                                     // 這些人現在說的是外殼的話（在想、想好了還沒聽、正在說）：原本的招呼不出聲
  const waits = new Map(), STAY_S = 600;                       // 他們留在原地等玩家回來，最多這麼久（秒）
  const acts = createActs();
  const talk = game && createTalkCamera({ camera, npcs, ...game });
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const pocket = game && createPocket(game, (what) => { if (what === 'quests') shell.did('quests'); });
  /** 有面板蓋在上面（選單、地圖、卡片另外會暫停操作）：教學、指引都先收著。 */
  const covered = () => Boolean(pocket?.opened) || Boolean(document.getElementById('bossBrief')?.classList.contains('show'));
  const guide = game && createGuide({ npcs, ...game }, cast, createGoal(game.quests, { touch }), covered);
  const craftKey = game && createCraftKey(game, cast.get('torg'), () => with_ === null && game.free() && !covered() && !body.classList.contains('fight'));
  if (game) dragThrough(game.canvas, ['npcTalk', 'npcPrompt', 'actPrompt', 'gatherPrompt']);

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
      if (who) { still(); pocket?.close(); npcs.hold(who); talk?.begin(who); } else { npcs.hold(null); talk?.end(); }
    },
    onOpen(what) { pocket?.open(what); },
    /** 玩家要不要看指引（外殼的選單）。 */
    onGuide(yes) { taught = true; hinted = null; hint.hidden = true; guide?.show(yes); },
    onPause(yes) { paused = yes; block(yes); go(); },
    onPresent() { told = true; setTimeout(go, 0); },           // 外殼接上後說的第一件事（要先看別的，在這之前就說了）
    /** 世界時間換了時段。第一次直接到位；之後天色在幾秒內走過去，人用走的。認不得的 id、玩家不在這一層（null）：維持原樣。 */
    onTime(id) {
      if (!clock || !Object.hasOwn(PERIODS, id ?? '') || id === period) return;
      const first = period === null;
      period = id;
      if (first) { clock.setHours(PERIODS[id][0]); npcs.arrange?.(); } else ahead = ((PERIODS[id][0] - clock.time.hours + 24) % 24) * HOUR;
    }
  };
  later.on = on;
  for (const [name, args] of later.said?.values() ?? []) on[name](...args);
  later.said = null;

  return {
    /** 樓層的開場：外殼的進門畫面開了才輪到它；外殼一直沒有回話就不等了。說明卡不出現，直接站在路上。 */
    begin(fn) {
      if (game) {                                              // 一開始就面向城門：能談話的人都在裡面
        const { player, cam, town: { gate } } = game;
        player.heading = Math.atan2(gate[0] - player.x, gate[1] - player.z); cam.yaw = player.heading + Math.PI;
      }
      begun = () => { if (!game) { fn(); return; } game.begin(); if (!taught) { hinted = [game.player.x, game.player.z]; hint.hidden = false; } };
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
    frame(dt) {
      guide?.update(dt); pocket?.frame(dt);
      if (!game) return;
      const { player: p } = game;
      p.group.visible = with_ === null && (game.view.mode === 'bird' || closeness(camera, p, p.group.position.y + 1.5) < 0.75);      // 太近時不畫自己；說話時鏡頭在兩人中間，也不畫
      for (const [key, npc] of cast) { const s = quiet.has(key) ? (waits.get(key) ?? 0) + dt : 0; waits.set(key, s); npc.stay = s > 0 && s < STAY_S; }
      if (hinted && Math.hypot(p.x - hinted[0], p.z - hinted[1]) > 0.6) { hinted = null; hint.hidden = true; }
      stood ??= [p.x, p.z]; rest -= dt;
      if (rest <= 0 && Math.hypot(p.x - stood[0], p.z - stood[1]) > 0.6) { stood = null; rest = 1; shell.did('walk'); }      // 教學可以重看，所以每次走都說，一秒最多一次
      craftKey();
      murmur();
    },
    /** 開始跟誰說話：外殼裡的五位，或這一層自己的人。 */
    talked() { guide?.met(); shell.did('talk'); },
    /** 每幀由 main.js 的 onUI 呼叫：best 是旁邊的人，talking 是正在說原本台詞的人（或 null）。這個人的提示與對話歸外殼時回傳 true。 */
    onNpc(best, talking) {
      const walking = !game || game.free();
      shell.busy(Boolean(game) && (!walking || covered()) && with_ === null);
      const key = best && cast.has(best.key) && walking && !body.classList.contains('act-first') ? best.key : null;
      if (key !== near) { near = key; body.classList.toggle('seed-near', key !== null); }
      shell.near(near);
      const who = talking ?? best;
      return Boolean(who && cast.has(who.key));
    },
    get beside() { return near !== null; },
    /** 按 E：旁邊是五位之一，就由外殼打開對話（true）；其他情況交給原本的「下一句」。有一塊開著時，先收起它。 */
    takeE() { if (near !== null && pocket?.opened) { pocket.close(); return true; } return near !== null && shell.meet(near); },
    /** 每幀：塔鐘往新的時段走，一秒兩小時。 */
    tick(dt) {
      if (ahead <= 0) return;
      const step = Math.min(ahead, dt * 2 * HOUR);
      ahead -= step;
      clock.setMs(clock.ms + step);
    },
    timeLabel: () => (period ? PERIODS[period][1] : '…'),
    /** 玩家在這裡有東西會隨著離頁不見：外殼在他離開前提醒一次。 */
    carries(yes) { shell.carries(yes); }
  };
}
