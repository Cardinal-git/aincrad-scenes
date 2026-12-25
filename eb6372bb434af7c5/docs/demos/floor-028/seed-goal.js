// 第 028 層在 The Seed 的外殼裡時，畫面上那一句「現在要做什麼」：資料全部來自原本的任務追蹤（quests.js），這裡只挑出一條。
//   剛有進展的那一條先做完；沒有的話，照 quests.js 的順序，第一條還沒完成的。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { QUESTS } from './quests.js';

/** quests：createQuests() 給的。track()：進度可能變了（引導收著的時候也要叫）。now(W)：W 是 main.js 每幀給 quests.js 的世界狀態。 */
export function createGoal(quests, { touch = false } = {}) {
  const seen = QUESTS.map((q) => quests.step(q.id));           // 上次看到每一條在第幾步
  let last = null;                                             // 最近有進展的是哪一條
  let held = { of: '', key: null };                            // 有好幾個地點的步驟：quests.js 每次都說最近的那一個，走著走著就換掉。選了就留著，到過了才換下一個。of：哪一步、到過哪些；key：選了哪一個
  function track() { QUESTS.forEach((q, i) => { const n = quests.step(q.id); if (n !== seen[i]) { seen[i] = n; last = q.id; } }); }
  return {
    track,
    /** 跟這幾位之中的誰說過話沒有（任務記著的）。 */
    met: (keys) => keys.some((k) => quests.met(k)),
    /** 正在說哪一條、選了哪個地點：畫面中斷時一起記。 */
    get keeps() { return { last, ...held }; },
    /** 接回來。那一條已經做完、那個地點已經到過（now 會看），就當作沒有。 */
    recall({ last: id = null, of = '', key = null } = {}) { if (QUESTS.some((q) => q.id === id) && quests.active(id)) last = id; held = { of: String(of), key }; },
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
      let to = s.at?.(W, st) ?? null;
      if (s.multi) {
        const at = (k) => W.landmarks[k].pos, left = s.multi.filter((k) => !st.flags[k]), of = `${q.id}:${s.multi.filter((k) => st.flags[k])}`;
        if (held.of !== of || !left.includes(held.key)) held = { of, key: left.find((k) => to && at(k)[0] === to[0] && at(k)[1] === to[1]) ?? null };
        if (held.key !== null) to = at(held.key);
      }
      return { text, to };
    }
  };
}
