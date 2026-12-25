// 第 028 層在 The Seed 的外殼裡時，畫面上那一句「現在要做什麼」：資料全部來自原本的任務追蹤（quests.js），這裡只挑出一條。
//   剛有進展的那一條先做完；沒有的話，照 quests.js 的順序，第一條還沒完成的。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { QUESTS } from './quests.js';

/** quests：createQuests() 給的。track()：進度可能變了（引導收著的時候也要叫）。now(W)：W 是 main.js 每幀給 quests.js 的世界狀態。 */
export function createGoal(quests, { touch = false } = {}) {
  const seen = QUESTS.map((q) => quests.step(q.id));           // 上次看到每一條在第幾步
  let last = null;                                             // 最近有進展的是哪一條
  function track() { QUESTS.forEach((q, i) => { const n = quests.step(q.id); if (n !== seen[i]) { seen[i] = n; last = q.id; } }); }
  return {
    track,
    /** { text, to }：to 是要去的地方 [x, z]，沒有固定地點（收集、擊倒）是 null。done：全部做完了，沒有下一步。 */
    now(W) {
      track();
      const q = QUESTS.find((x) => x.id === last && quests.active(x.id)) ?? QUESTS.find((x) => quests.active(x.id));
      if (!q) return { text: '已完成', to: null, done: true };
      let s = q.steps[quests.step(q.id)];
      if (q.id === 'blade' && s === q.steps.at(-1) && !W.matsReady && !W.crafted) s = q.steps.at(-2);        // 湊齊過又不夠了（存進寄物箱、換掉了）：說缺什麼，不叫人白跑
      const st = s.multi ? quests.serialize() : null;
      let text = typeof s.text === 'function' ? s.text(W) : s.text;
      if (s.multi) text += `（${s.multi.filter((k) => st.flags[k]).length}/${s.multi.length}）`;
      if (s.count) text += `（${quests.count(q.id)}/${s.count}）`;
      if (touch) text = text.replace('（E）', '').replace('按 F ', '點「訂製」');            // 手機沒有這些鍵，畫面上有鈕可以點
      return { text, to: s.at?.(W, st) ?? null };
    }
  };
}
