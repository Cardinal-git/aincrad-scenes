// 第 028 層任務追蹤【本計畫原創】：五條小任務都用現有內容串起來（旅店、布告板、風旗塔、三個地標、托爾格的逆鬃、北邊登山口）。
// 每一步是「事件」（跟誰說話、讀布告板、在床上睡一晚）或「條件」（走到哪裡、素材湊齊、劍打好了），每幀檢查一次。
// 畫面上的小追蹤框（L 開關、淨景 H 時隱藏）＋小地圖上的黃色記號；進度跟著狼燈亭的床一起記錄（f028-save-v1 的 quest 欄位）。
// AI-assisted（Claude），human_curator: @clktease。

const near = (W, p, r) => !!p && Math.hypot(W.px - p[0], W.pz - p[1]) < r;
const pt = (v) => (v ? [v.x, v.z] : null);

/** W（每幀由 main.js 提供）：px, pz, npc(key)→{x,z}|null, inn{bed,board}, landmarks, trailhead, matsReady, matText, crafted */
export const QUESTS = [
  { id: 'inn', title: '在狼燈亭落腳', steps: [
    { text: '到狼燈亭跟老闆赫爾嘉打聲招呼', ev: 'talk:helga', at: (W) => W.npc('helga') },
    { text: '在旅店角落的床上睡一晚（記錄進度）', ev: 'rest', at: (W) => pt(W.inn.bed) }
  ] },
  { id: 'storm', title: '讀懂天氣', steps: [
    { text: '看旅店布告板上的暴風雨預報', ev: 'board', at: (W) => pt(W.inn.board) },
    { text: '到風旗塔問索爾維風向', ev: 'talk:solvi', at: (W) => W.npc('solvi') }
  ] },
  { id: 'scout', title: '踏查狼之原', steps: [
    { text: '走到三個地標', multi: ['waystone', 'hunters', 'den'], r: 9,
      at: (W, st) => { let b = null, bd = 1e9; for (const k of ['waystone', 'hunters', 'den']) { if (st.flags[k]) continue; const p = W.landmarks[k].pos, d = Math.hypot(W.px - p[0], W.pz - p[1]); if (d < bd) { bd = d; b = p; } } return b; } }
  ] },
  { id: 'blade', title: '訂製「逆鬃」', steps: [
    { text: '到黑岩鍛冶場找托爾格', ev: 'talk:torg', at: (W) => W.npc('torg') },
    { text: (W) => `收集素材：${W.matText}`, check: (W) => W.matsReady || W.crafted, at: () => null },
    { text: '回鍛冶場，按 F 請托爾格打造逆鬃', check: (W) => W.crafted, at: (W) => W.npc('torg') }
  ] },
  { id: 'bounty', title: '鐵爪聯隊的討伐令', steps: [
    { text: '到轉移門廣場正南的鐵爪聯隊本部，看一樓的討伐公告板', ev: 'hqboard', at: (W) => pt(W.hq?.board) },
    { text: '到櫃台向接待員米拉登記', ev: 'talk:mira', at: (W) => W.npc('mira') },
    { text: '擊倒血狼', ev: 'kill', count: 3, at: () => null },
    { text: '回本部向米拉回報', ev: 'talk:mira', at: (W) => W.npc('mira') }
  ] },
  { id: 'den', title: '狼王舊巢', steps: [
    { text: '穿過東邊的針葉人狼森林，沿林間小徑找到盡頭的洞口', check: (W) => W.atCaveMouth, at: (W) => W.caveMouth },
    { text: '進洞（E），到最深處的舊巢石室找調查隊留下的東西', ev: 'cavenote', at: (W) => W.caveNote },
    { text: '回聯隊本部，把手記的事告訴葛雷', ev: 'talk:gray', at: (W) => W.npc('gray') }
  ] },
  { id: 'watch', title: '第一守望者', steps: [
    { text: '城門外碎石路西側的石像——讀台座上的銘牌', ev: 'statue', at: (W) => W.poi?.statue },
    { text: '爬上西北溪邊那座半倒的瞭望塔，從塔頂看看整片狼之原', check: (W) => W.onTowerTop, at: (W) => W.poi?.towerFoot }
  ] },
  { id: 'post', title: '旅商驛站', steps: [
    { text: '到碎石路北段東側的旅商驛站，跟佩爾打招呼', ev: 'talk:pell', at: (W) => W.poi?.pell },
    { text: '跟佩爾換一次東西', ev: 'trade', at: (W) => W.poi?.pell }
  ] },
  { id: 'lamb', title: '走失的小羊', req: 'watch', steps: [
    { text: '到西南的牧羊人小屋找歐林', ev: 'talk:orin', at: (W) => W.poi?.orin },
    { text: '到西坡斷柱南邊找到走失的小羊（走近牠就會跟著你）', check: (W) => W.lambFollow, at: (W) => W.poi?.lamb },
    { text: '把小羊帶回羊圈（從小屋那側的門口進去）', check: (W) => W.lambHome, at: (W) => W.poi?.pen },
    { text: '回去跟歐林說一聲', ev: 'talk:orin', at: (W) => W.poi?.orin }
  ] },
  { id: 'boss', title: '黑岩山道', req: 'scout', steps: [
    { text: '走到北邊崖壁缺口的登山口', check: (W) => W.atTrailhead, at: (W) => W.trailhead }
  ] }
];
const LM_NAME = { waystone: '指路石', hunters: '獵人營地', den: '狼穴' };

export function createQuests({ saved, onDone, onStep } = {}) {
  // st.s[id]：目前在第幾步（= steps.length 表示完成）；flags：多點步驟走過的地方；met：見過的 NPC
  const st = { s: {}, flags: {}, met: {} };
  if (saved && typeof saved === 'object') {
    for (const q of QUESTS) { const v = saved.s?.[q.id]; if (Number.isInteger(v)) st.s[q.id] = Math.max(0, Math.min(q.steps.length, v)); }
    Object.assign(st.flags, saved.flags || {}); Object.assign(st.met, saved.met || {});
  }
  const step = (id) => st.s[id] | 0;
  const done = (id) => { const q = QUESTS.find((x) => x.id === id); return !!q && step(id) >= q.steps.length; };
  const unlocked = (q) => !q.req || done(q.req);
  const active = (id) => { const q = QUESTS.find((x) => x.id === id); return !!q && unlocked(q) && !done(id); };
  let dirty = true;
  function advance(q) {
    st.s[q.id] = step(q.id) + 1; dirty = true;
    if (done(q.id)) onDone && onDone(q); else onStep && onStep(q, q.steps[step(q.id)]);
  }
  /** 事件：'talk:helga'、'board'、'rest'… */
  function emit(ev) {
    if (ev.startsWith('talk:')) st.met[ev.slice(5)] = true;
    for (const q of QUESTS) {
      if (!active(q.id)) continue;
      const s = q.steps[step(q.id)];
      if (s.ev !== ev) continue;
      if (s.count) {                                   // 計數步驟（擊倒 N 隻）：記在 flags
        const k = q.id + '#' + step(q.id), n = (st.flags[k] | 0) + 1;
        st.flags[k] = n; dirty = true;
        if (n < s.count) { onStep && onStep(q, { text: `${s.text}（${n}/${s.count}）` }); continue; }
      }
      advance(q);
    }
  }
  /** 每幀：條件步驟、多點步驟。 */
  function update(W) {
    for (const q of QUESTS) {
      if (!active(q.id)) continue;
      const s = q.steps[step(q.id)];
      if (s.multi) {
        for (const k of s.multi) if (!st.flags[k] && near(W, W.landmarks[k].pos, s.r)) { st.flags[k] = true; dirty = true; onStep && onStep(q, { text: `到過${LM_NAME[k]}（${s.multi.filter((m) => st.flags[m]).length}/${s.multi.length}）` }); }
        if (s.multi.every((k) => st.flags[k])) advance(q);
      } else if (s.check && s.check(W)) advance(q);
    }
  }
  function stepText(q, W) {
    const s = q.steps[step(q.id)];
    if (s.multi) return `${s.text}（${s.multi.filter((k) => st.flags[k]).length}/${s.multi.length}）：` + s.multi.map((k) => (st.flags[k] ? `<s>${LM_NAME[k]}</s>` : LM_NAME[k])).join('、');
    if (s.count) return `${s.text}（${st.flags[q.id + '#' + step(q.id)] | 0}/${s.count}）`;
    return typeof s.text === 'function' ? s.text(W) : s.text;
  }
  /** 追蹤框的 HTML（W 變了或進度變了才重畫，由呼叫端比字串）。 */
  function html(W) {
    const rows = [];
    for (const q of QUESTS) {
      if (!unlocked(q)) continue;
      if (done(q.id)) rows.push(`<li class="done"><b>${q.title}</b></li>`);
      else rows.push(`<li><b>${q.title}</b><span>${stepText(q, W)}</span></li>`);
    }
    const n = QUESTS.filter((q) => done(q.id)).length;
    return `<div class="qh">任務 <em>${n}/${QUESTS.length}</em><kbd>L</kbd></div><ul>${rows.join('')}</ul>`;
  }
  /** 小地圖記號：每條進行中任務目前那一步的位置。 */
  function markers(W) {
    const out = [];
    for (const q of QUESTS) { if (!active(q.id)) continue; const p = q.steps[step(q.id)].at(W, st); if (p) out.push(p); }
    return out;
  }
  return {
    emit, update, html, markers, step, done, active,
    met: (k) => !!st.met[k],
    /** 計數步驟目前的數字（討伐公告板顯示進度用）。 */
    count: (id) => st.flags[id + '#' + step(id)] | 0,
    serialize: () => JSON.parse(JSON.stringify(st)),
    get dirty() { const d = dirty; dirty = false; return d; }
  };
}
