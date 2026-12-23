// 第 028 層在 The Seed 的外殼裡時，托爾格旁邊的「訂製」：原作只有 F 鍵，手機按不到。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

/**
 * torg：npcs.js 的那個人。game：{ player, groundAt(x, z), inInn(x, z), craft: { near(), open() } }（near 是 main.js 的 nearTorg）。
 * free()：玩家有空（沒在說話、沒有面板、沒在打）。顯示和點擊問的是同一件事。回傳每幀要叫的函式。
 */
export function createCraftKey({ player, groundAt, inInn, craft }, torg, free) {
  function can() {
    if (!torg || torg.mv.hidden || !free() || !craft.near()) return false;
    const { x, y, z } = torg.n.group.position;
    return Math.abs(y - groundAt(player.x, player.z)) < 2.5 && inInn(x, z) === inInn(player.x, player.z);      // 同一樓層（和原作交談的條件一樣）、沒有隔著旅店的牆
  }
  const key = Object.assign(document.createElement('button'), { type: 'button', id: 'seedCraft', hidden: true });
  if (!matchMedia('(hover: none) and (pointer: coarse)').matches) key.append(Object.assign(document.createElement('kbd'), { textContent: 'F' }));
  key.append('訂製');
  key.onclick = () => { key.blur(); if (can()) craft.open(); };
  document.body.append(key);
  return () => { const off = !can(); if (key.hidden !== off) key.hidden = off; };
}
