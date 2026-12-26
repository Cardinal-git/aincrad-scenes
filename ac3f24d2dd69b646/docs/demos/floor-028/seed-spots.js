// 第 028 層在外殼裡時，五位 NPC 現在在哪、在做什麼：只有代號（seed-link.js 才會載入）。敘事者照同一個位置寫，字和畫面才對得上。
// 代號對應的句子寫在外殼的場景清單（scenes.json 的 spots），這裡不送任何文字；代號和句子的對照表在 SEED.md。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

// 作息的站（npcs.js 的 buildSchedules）→ 代號
const STOPS = {
  rin: { work: 'board', gate: 'gate', plazaW: 'plaza' },
  helga: { work: 'counter', lamp: 'lamp' },
  solvi: { work: 'tower', gate: 'gate', plazaN: 'plaza' },
  torg: { work: 'anvil', plazaE: 'plaza' },
  gray: { work: 'desk', gate: 'gate', plazaS: 'plaza', office: 'office' }
};
const INN = { drink: 'table', warm: 'fire', stand: 'door' };   // 在狼燈亭一樓，看那裡在做什麼

/** 這個人現在的代號。走在路上是 'way'，在旅店裡走動是 'inside'；進了家門看不到、認不得的站是 null。inInn(x, z)：在旅店裡。 */
export function spotOf(npc, inInn = () => false) {
  const { goal, arrived, hidden } = npc.mv, at = npc.n.group.position;
  if (!goal || hidden) return null;
  if (!arrived) return inInn(at.x, at.z) ? 'inside' : 'way';
  const to = goal.key === 'inn' ? INN : STOPS[npc.key], by = goal.key === 'inn' ? goal.mode : goal.key;
  return to && Object.hasOwn(to, by) ? to[by] : null;
}
