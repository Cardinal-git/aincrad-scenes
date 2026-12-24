// 第 028 層在 The Seed 的外殼裡時，店主旁邊的鈕：托爾格「訂製」、奧托「點餐」、薇拉「換防具」。原作只有 F 鍵，手機按不到。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

/**
 * keepers：[{ npc, label, near(), open() }]，npc 是 npcs.js 的那個人。game：{ player, groundAt(x, z), inInn(x, z) }。
 * free()：玩家有空（沒在說話、沒有面板、沒在打）。顯示和點擊問的是同一件事。回傳每幀要叫的函式。
 */
export function createShopKey({ player, groundAt, inInn }, keepers, free) {
  const { body } = document, touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  /** 有鍵盤、旁邊是原本的提示時，那一行就寫著 F，不用再放一顆。 */
  const wanted = () => touch || body.classList.contains('seed-near');
  function can({ npc, near }) {
    if (!npc || npc.mv.hidden || !free() || !near()) return false;
    const { x, y, z } = npc.n.group.position;
    return Math.abs(y - groundAt(player.x, player.z)) < 2.5 && inInn(x, z) === inInn(player.x, player.z);      // 同一樓層（和原作交談的條件一樣）、沒有隔著旅店的牆
  }
  const key = Object.assign(document.createElement('button'), { type: 'button', id: 'seedCraft', hidden: true }), word = document.createElement('span');
  if (!touch) key.append(Object.assign(document.createElement('kbd'), { textContent: 'F' }));
  key.append(word);
  key.onclick = () => { key.blur(); if (now && can(now)) now.open(); };
  body.append(key);
  let now = null, bottom = '';
  /** 外殼的「跟誰說話」在的時候排在它右邊（seed-link.css）；旁邊是原本的提示或台詞時，疊在它上面。 */
  function place() {
    const under = body.classList.contains('seed-near') ? [] : ['npcTalk', 'npcPrompt', 'actPrompt'].map((id) => document.getElementById(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect().top).filter((top) => top > 0);
    const next = under.length ? `${Math.round(innerHeight - Math.min(...under) + 10)}px` : '';
    if (next !== bottom) { bottom = next; key.style.bottom = next; key.classList.toggle('over', next !== ''); }
  }
  return () => {
    const who = wanted() ? keepers.find(can) ?? null : null;
    if (who !== now) { now = who; key.hidden = who === null; if (who) word.textContent = who.label; }
    if (who) place();
  };
}
