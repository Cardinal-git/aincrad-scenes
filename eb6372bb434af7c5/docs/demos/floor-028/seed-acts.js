// 第 028 層在外殼裡時，等伺服器回應的人做的事（seed-link.js 才會載入）。代號是外殼的場景清單與這裡約好的；不認得的當作沒有。
// 每一件：手、頭、身體在 npcs.js 擺好的站姿上再改。u 是 0→1→0：做到底再收回來。手上有活、不轉身的人只繼續做他的活。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

const ROUND = 5.3, BLEND = 0.4;                                // 一件做一趟的秒數；換動作、回到站姿的秒數
const ease = (x) => x * x * (3 - 2 * x);
const swing = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));

const ACTS = {
  think({ n }, u, t) {
    const [L, R] = n.arms;
    R.target.set(0.05, 1.4 + 0.006 * Math.sin(t * 2.2), 0.19); R.pole.set(1, -1, 0);           // 手抵著下巴
    L.target.set(0.1, 1.08, 0.2); L.pole.set(-1, -0.6, -0.2);                                    // 另一手托著手肘
  },
  notes({ n }, u) {
    const [L, R] = n.arms, f = Math.sin(Math.min(1, Math.max(0, (u - 0.35) / 0.3)) * Math.PI);
    L.target.set(-0.08, 1.08, 0.3); L.pole.set(-1, -0.6, -0.4);
    R.target.set(0.07 - 0.13 * f, 1.08 + 0.07 * f, 0.33); R.pole.set(1, -0.6, -0.4);
    n.look.wantYaw = -0.08 * f; n.look.wantPitch = 0.5;
  },
  board({ n }, u) {
    const [L, R] = n.arms, s = swing(u);
    L.target.set(-0.03, 0.98, 0.17); R.target.set(0.03, 0.98, 0.17); L.pole.set(-1, -0.5, -0.3); R.pole.set(1, -0.5, -0.3);
    n.look.wantYaw = 0.62 * s; n.look.wantPitch = -0.08 * s;
    return 0.55 * s;
  },
  gate({ n }, u) {
    const [L, R] = n.arms, s = swing(u);
    L.target.set(-0.05, 1, 0.2); L.pole.set(-1, -0.5, -0.3);
    R.target.set(0.03 + 0.09 * s, 0.98 + 0.62 * s, 0.17 + 0.02 * s); R.pole.set(1, -0.35 * s - 0.4 * (1 - s), -0.1);
    n.look.wantYaw = 0.05 * s; n.look.wantPitch = -0.1 * s;
    return 0.12 * s;
  }
};

export function createActs() {
  const doing = new Map();                                     // npc → { act, done, from, since, last, w, turned, now }
  const still = (npc) => npc.mv.goal?.mode === 'work' && npc.mv.arrived && !npc.turnable;
  function run(npc, t) {
    const d = doing.get(npc);
    if (!d) { npc.think = null; return; }
    d.since ??= t;
    const age = t - d.since, dt = Math.min(0.1, Math.max(0, t - (d.last ?? t)));
    d.last = t;
    d.w = Math.min(1, Math.max(0, d.w + (d.act ? dt : -dt) / BLEND));
    const g = npc.n.group;
    g.rotation.y -= d.turned; d.turned = 0;                    // npcs.js 讓他面向玩家；這裡只加上動作的那一點
    if (!d.act && d.w === 0) { doing.delete(npc); npc.think = null; return; }
    if (still(npc)) return;
    const { n } = npc, look = n.look, was = n.arms.map((a) => [a.target.clone(), a.pole.clone()]), eyes = [look.wantYaw, look.wantPitch];
    const x = (age % ROUND) / ROUND, u = x < 0.5 ? 2 * x : 2 - 2 * x, k = ease(d.w);
    const turn = ACTS[d.act ?? d.done](npc, u, t) ?? 0;
    // 剛換動作時從上一個樣子過來，手不會跳
    if (d.from && age < BLEND) { const m = ease(age / BLEND); n.arms.forEach((a, i) => { a.target.lerpVectors(d.from[i][0], a.target, m); a.pole.lerpVectors(d.from[i][1], a.pole, m); }); }
    n.arms.forEach((a, i) => { a.target.lerpVectors(was[i][0], a.target, k); a.pole.lerpVectors(was[i][1], a.pole, k); });
    look.wantYaw = eyes[0] + (look.wantYaw - eyes[0]) * k; look.wantPitch = eyes[1] + (look.wantPitch - eyes[1]) * k;
    d.turned = turn * k; g.rotation.y += d.turned;
    d.now = n.arms.map((a) => [a.target.clone(), a.pole.clone()]);
  }
  return {
    /** act：代號；null、不認得的：做完了，回到站姿。 */
    set(npc, code) {
      if (!npc) return;
      const act = typeof code === 'string' && Object.hasOwn(ACTS, code) ? code : null;
      const d = doing.get(npc);
      if (!act) { if (d) { d.done = d.act; d.act = null; } return; }
      if (d && d.act === act) return;
      doing.set(npc, { act, from: d?.now ?? null, since: null, last: d?.last, w: d?.w ?? 0, turned: d?.turned ?? 0 });
      npc.think = (t) => { try { run(npc, t); } catch (err) { doing.delete(npc); npc.think = null; console.warn('[f028] 等待的動作做不出來', err); } };      // 動作出錯也不能讓畫面停住
    },
    busy: (npc) => Boolean(npc && doing.get(npc)?.act)
  };
}
