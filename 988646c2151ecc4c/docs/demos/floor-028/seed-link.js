// 第 028 層嵌在 The Seed 的外殼頁裡時才載入（網址有 ?shell=，由外殼加上）；直接打開這一層完全不會執行。
// 登入、打字、對話與伺服器的每一個字都在外殼那一邊，這裡拿不到也不需要：只告訴外殼玩家走到誰旁邊、那個人的頭在畫面上的
// 哪裡，並聽外殼說誰在想、誰在說。接法見 docs/shared/seed-port/README.md。
// 時間也跟著伺服器：外殼只說現在是哪個時段（一個 id），這裡把塔鐘調到那個時段的代表時刻，天色與作息就跟著變。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { connectShell } from '../../shared/seed-port/scene-port.js';
import { clipToWalls, closeness, createGuide, createPocket, createTalkCamera, dragThrough, shortBriefing } from './seed-screen.js';

const NPC_KEYS = ['rin', 'helga', 'solvi', 'torg', 'gray'];  // 有人物卡的五位；代號與外殼的場景清單相同

// 時段 → [代表時刻, 名稱]；名稱與外殼的狀態列相同。傍晚用 17 點：冬天這時太陽剛下山，還有餘光
const PERIODS = { dawn: [6, '黎明'], morning: [9, '早晨'], day: [12, '白天'], noon: [12, '正午'], afternoon: [14.5, '午後'], dusk: [17, '黃昏'],
  evening: [17, '傍晚'], night: [23, '夜晚'], midnight: [0.5, '深夜'] };
const HOUR = 3600000;

const later = { on: null, said: new Map() };                  // start() 之前，外殼說的先記下：同一件事只留最後一次
let shell = null;
/** 這一頁一開始就接上外殼。場景還沒蓋好，外殼說的先收著，start() 接手時補上。game：不是 Boss 頁。沒有外殼就回傳 null。 */
export function connect({ game }) {
  const keep = (name) => (...args) => { if (later.on) later.on[name](...args); else later.said.set(name === 'onThinking' || name === 'onSpeaking' ? `${name}:${args[0]}` : name, [name, args]); };
  shell = connectShell({ npcs: game ? NPC_KEYS : [], anchor: (key) => later.on?.anchor(key) ?? null,
    ...Object.fromEntries(['onThinking', 'onSpeaking', 'onTalk', 'onPause', 'onPresent', 'onTime'].map((n) => [n, keep(n)])) });
  return shell;
}

/**
 * main.js 給的：npcs、camera、voice、block（暫停操作）、clock（塔鐘；null：不跟世界時間）、game（畫面要用的，見 seed-screen.js；
 * null：Boss 頁，畫面照舊）。回傳 onNpc（每幀）、takeE（按 E 時先問這裡）、tick（每幀）與 timeLabel，以及 begin、talkCamera、clip、
 * lower、frame；沒有外殼就是 null。
 */
export function start({ npcs, camera, voice, block, clock = null, game = null }) {
  if (!shell) return null;
  // 沒有人可以說話的頁（Boss 頁）也要接上：外殼才知道這一頁好好的
  const cast = new Map(npcs.list.filter((n) => NPC_KEYS.includes(n.key)).map((n) => [n.key, n]));
  const body = document.body;
  let paused = false, told = false, begun = null;             // 外殼要玩家先看別的；外殼說過話了；接著要做的事
  const go = () => { if (begun && told && !paused) { const fn = begun; begun = null; fn(); } };
  let period = null, ahead = 0;                                // 現在的時段；塔鐘還要往前走多少毫秒
  const on = {
    /** 頭頂在畫面上的比例位置；看不到人就是 null。頭頂略高於畫面上緣時算在上緣：人還在畫面裡，泡泡照樣要出現。 */
    anchor(key) {
      const { n, mv } = cast.get(key), p = n.group.position.clone();
      p.y += 2.02 * n.group.scale.y;
      const far = p.distanceTo(camera.position);
      p.project(camera);
      return mv.hidden || p.z > 1 || far > 30 || Math.abs(p.x) > 1 || p.y < -1 || p.y > 1.6 ? null : { x: (p.x + 1) / 2, y: Math.max(0, (1 - p.y) / 2) };
    },
    /** 等回應的姿勢（npcs.js 每幀呼叫 npc.think）。 */
    onThinking(key, on) {
      const npc = cast.get(key);
      if (on) body.classList.add('seed-said');                 // 開始說話了：原本的招呼收起來
      npc.think = on ? (t) => {
        if (npc.mv.goal?.mode === 'work' && npc.mv.arrived) return;               // 手上有活的人（打鐵、看圖）不擺姿勢
        const [L, R] = npc.n.arms;
        R.target.set(0.05, 1.4 + 0.006 * Math.sin(t * 2.2), 0.19); R.pole.set(1, -1, 0);   // 手抵著下巴
        L.target.set(0.1, 1.08, 0.2); L.pole.set(-1, -0.6, -0.2);                            // 另一手托著手肘
      } : null;
    },
    onSpeaking(key, on) { if (on) voice.stop(); },             // 外殼唸台詞時，這裡的招呼聲停下來
    onTalk(open) {                                             // 對話框在畫面下面打開，畫面變矮：介面讓出空間
      body.classList.toggle('seed-talk', open);
      if (open) pocket?.close();
      if (!open) body.classList.remove('seed-said');
    },
    onPause(on) { paused = on; block(on); go(); },
    onPresent() { told = true; setTimeout(go, 0); },          // 外殼接上後說的第一件事（要先看別的，在這之前就說了）
    /** 世界時間換了時段。第一次直接到位；之後天色在幾秒內走過去，人用走的。認不得的 id、玩家不在這一層（null）：維持原樣。 */
    onTime(id) {
      if (!clock || !Object.hasOwn(PERIODS, id ?? '') || id === period) return;
      const first = period === null;
      period = id;
      if (first) { clock.setHours(PERIODS[id][0]); npcs.arrange?.(); } else ahead = ((PERIODS[id][0] - clock.time.hours + 24) % 24) * HOUR;
    }
  };

  const talk = game && createTalkCamera({ camera, npcs, ...game });
  const guide = game && createGuide({ npcs, ...game }, cast);
  const pocket = game && createPocket(game);
  if (game) { shortBriefing(); dragThrough(game.canvas, ['npcTalk', 'npcPrompt', 'actPrompt', 'gatherPrompt']); }
  let near = null, with_ = null, still = false;
  later.on = on;
  for (const [name, args] of later.said.values()) on[name](...args);
  later.said.clear();
  return {
    /** 樓層的開場（說明卡）：外殼自己的說明看完之後才輪到它；外殼一直沒有回話就不等了。 */
    begin(fn) {
      if (game) {                                              // 一開始就面向城門：能談話的人都在裡面
        const { player, cam, town: { gate } } = game;
        player.heading = Math.atan2(gate[0] - player.x, gate[1] - player.z); cam.yaw = player.heading + Math.PI;
      }
      begun = fn; go(); setTimeout(() => { told = true; go(); }, 5000);
    },
    /** 正在談話：鏡頭歸這裡管，回傳 true。玩家一走動或轉視角就還給他。 */
    talkCamera(dt) {
      if (!talk?.on) return false;
      if (!game.moving()) still = true; else if (still) { talk.end(); return false; }       // （走著開口的，先停下來才算）
      return talk.update(dt);
    },
    clip(y, to) { if (game) clipToWalls(game.boxes, game.player.x, y, game.player.z, to); },
    /** 手機：角色在畫面上高一點，腳下留給提示。 */
    lower: () => (pocket?.on ? 0.75 : 0),
    get pocket() { return Boolean(pocket?.on); },
    /** 鏡頭貼近時往前看，0～1。 */
    close: (y) => (game ? closeness(camera, game.player, y) : 0),
    frame(dt) {
      guide?.update(dt); pocket?.frame(dt);
      if (game) { const { player: p } = game; p.group.visible = game.view.mode === 'bird' || closeness(camera, p, p.group.position.y + 1.5) < 0.75; }      // 太近時不畫自己，不然只看得到後腦
    },
    /** 每幀由 main.js 的 onUI 呼叫：talking 是正在對話的 NPC（或 null）。 */
    onNpc(talking) {
      shell.busy(body.classList.contains('bird') || body.classList.contains('clean'));   // 鳥瞰與淨景時不談話
      if (talking !== with_) { with_ = talking; if (talking) { still = false; talk?.begin(talking); if (cast.has(talking.key)) guide?.met(); pocket?.close(); } else talk?.end(); }
      const key = talking && cast.has(talking.key) ? talking.key : null;
      if (key === near) return;
      near = key;
      if (key) shell.meet(key); else shell.leave();
    },
    /** 按 E：正在跟五位之一說話而且外殼接得上，就把對話框叫回來（true）；其他情況交給原本的「下一句」。 */
    takeE() {
      if (near === null || !shell.meet(near)) return false;
      if (with_) { still = false; talk?.begin(with_); }
      return true;
    },
    /** 每幀：塔鐘往新的時段走，一秒兩小時。 */
    tick(dt) {
      if (ahead <= 0) return;
      const step = Math.min(ahead, dt * 2 * HOUR);
      ahead -= step;
      clock.setMs(clock.ms + step);
    },
    timeLabel: () => `世界時間 ${period ? PERIODS[period][1] : '…'}`
  };
}
