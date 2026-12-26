// 手機與平板的拇指操作：浮動搖桿、弧線上的動作鈕、一個固定位置的情境鈕，其他空白處轉鏡頭。用法見 README.md。
// 只在用手指的裝置上建立（onFinger）；滑鼠與鍵盤照樓層原本的寫法，這裡完全不碰。
// AI-assisted；human_reviewed: false

import { place, push, seats, trail } from './layout.js';

export { place, push, seats, STICK } from './layout.js';

/** 主要用手指操作的裝置。有觸控螢幕的筆電不算：那是桌機。 */
export const FINGER = '(hover: none) and (pointer: coarse)';
export const onFinger = () => globalThis.matchMedia?.(FINGER).matches === true;

const KEY = 'aincrad.touch.v1';                                // 全塔共用：左右對調、會不會用搖桿了
const TAP = 8;                                                 // 空白處移動超過這麼多才算轉鏡頭（px）：快點時手指會抖
const OUT = 12;                                                // 從鈕上滑出去這麼多，就改成轉鏡頭（px）
const LATE_S = 0.35;                                           // 早按這麼久也算：上一個動作一收就接著出
const HINT_S = 2.5;                                            // 站著不動多久才示意怎麼走：會走的人看不到

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function remember(storage) {
  const read = () => { try { const x = JSON.parse(storage?.getItem(KEY) ?? '{}'); if (x && typeof x === 'object') return { left: x.left === true, moved: x.moved === true }; } catch { /* 存不了、壞掉：這一次用預設的 */ } return null; };
  // 寫之前重讀：只改這一次動到的那一項，不把另一個分頁剛記的蓋回去
  return { left: false, moved: false, ...read(), keep(next) { Object.assign(this, next); try { storage?.setItem(KEY, JSON.stringify({ left: this.left, moved: this.moved, ...read(), ...next })); } catch { /* 存不了 */ } } };
}
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/**
 * canvas：3D 畫面。main、acts：動作鈕（README「動作」）。move({x, y, push, run, on})、look(dx, dy)：推搖桿、轉鏡頭。
 * can()：現在能不能操作（false 就全部放開、收起來）；shows()：鈕要不要看得到（false 時仍可走路、轉鏡頭）。
 * stick()：左半邊是不是搖桿（false：整個畫面都拿來轉鏡頭，例如鳥瞰）。
 * at()：旁邊有什麼可以做的，[{ key, text, note, off, go() }]，最重要的在前。safe()：瀏海與底部橫條，沒有就用頁面自己的。
 * words：畫面上的字。回傳的物件見最下面。
 */
export function createTouchControls({ canvas, root = document.body, main, acts = [], move, look, can = () => true, stick: walks = () => true, shows = () => true, at = () => [], safe = null,
  words = {}, storage = browserStorage(), changed = () => {}, now = () => performance.now() }) {
  const text = { group: '動作', near: '旁邊', hint: '拖曳移動', ...words }, mine = remember(storage), over = new AbortController();
  const on = (target, type, fn, more = {}) => target.addEventListener(type, fn, { signal: over.signal, ...more });

  // ── 畫面上的東西
  const knob = el('i'), stick = el('div', { className: 'tc-stick' }, knob), hint = el('div', { className: 'tc-hint', hidden: true }, el('i'), el('span', { textContent: text.hint }));
  for (const e of [stick, hint]) e.setAttribute('aria-hidden', 'true');
  const group = el('div', { className: 'tc-acts' }), beside = el('div', { className: 'tc-near' }), probe = el('div', { className: 'tc-safe' });
  group.setAttribute('role', 'group'); group.setAttribute('aria-label', text.group); beside.setAttribute('role', 'group'); beside.setAttribute('aria-label', text.near); beside.setAttribute('aria-live', 'polite');
  const box = el('div', { className: 'tc', hidden: true }, hint, stick, group, beside, probe);
  function button(def, name) {
    const left = el('b'), word = el('span'), node = el('button', { type: 'button', className: `tc-b ${name}` }, el('i', { className: 'tc-icon' }), left, word);
    const b = { def, node, left, word, icon: node.firstChild, was: {}, wants: 0, held: null, no: 0 };
    b.dress = () => { const d = def.look?.() ?? def; node.setAttribute('aria-label', d.label); word.textContent = d.text ?? d.label; node.classList.toggle('long', word.textContent.length > 6); b.icon.innerHTML = d.icon ?? ''; node.style.setProperty('--tc-accent', d.accent ?? ''); };
    b.dress(); group.append(node);
    return b;
  }
  const buttons = [button(main, 'main'), ...acts.map((a) => button(a, 'act'))], byNode = new Map(buttons.map((b) => [b.node, b]));
  const pills = [0, 1].map(() => { const word = el('span'), note = el('small'), node = el('button', { type: 'button', className: 'tc-pill', hidden: true }, word, note); beside.append(node); return { node, word, note, item: null, was: '' }; });
  root.append(box);

  // ── 版面
  let L = null, laid = '', w = 0, h = 0;
  const put = (e, { x, y, size }) => Object.assign(e.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
  function edges() {
    const c = getComputedStyle(probe), px = (v) => parseFloat(v) || 0;
    return { top: px(c.paddingTop), right: px(c.paddingRight), bottom: px(c.paddingBottom), left: px(c.paddingLeft) };
  }
  /** 畫面大小、瀏海或左右對調變了才重排。 */
  function lay(force = false) {
    const said = safe?.() ?? null;
    if (!force && w === innerWidth && h === innerHeight && !said) return;
    const s = said ?? edges(), key = [innerWidth, innerHeight, s.top, s.right, s.bottom, s.left, mine.left].join();
    if (key === laid) return;
    const turned = laid !== '' && (w > h) !== (innerWidth > innerHeight);
    laid = key; w = innerWidth; h = innerHeight;
    L = place({ w, h, safe: s, acts: acts.length, left: mine.left });
    if (turned) letGo();
    put(buttons[0].node, L.main); L.arc.forEach((p, i) => put(buttons[i + 1].node, p));
    pills.forEach((p, i) => { const { side, bottom, height, most } = L.pills[i]; Object.assign(p.node.style, { bottom: `${bottom}px`, minHeight: `${height}px`, maxWidth: `${most}px`, left: mine.left ? `${side}px` : 'auto', right: mine.left ? 'auto' : `${side}px` }); });
    Object.assign(hint.style, { left: `${L.rest.x}px`, top: `${L.rest.y}px` });
    box.dataset.kind = L.kind; box.classList.toggle('left', mine.left); box.style.setProperty('--tc-reach', `${L.reach}px`);
    changed(L);
  }

  // ── 手指。每一根各做各的事：stick 走路、look 轉鏡頭、act 按著動作鈕、pill 按著情境鈕
  const fingers = new Map(), role = (r) => [...fingers.values()].find((f) => f.role === r);
  let running = false, usable = false, seen = false, still = 0;
  const say = (x, y, much, run, held) => move({ x, y, push: much, run, on: held });
  function steer(f) {
    f.at = trail(f.at, f.x, f.y, L.reach);
    const p = push(f.at, f.x, f.y, { reach: L.reach, w, h, running });
    running = p.run;
    stick.style.transform = `translate(${f.at.x}px,${f.at.y}px)`;
    knob.style.transform = `translate(${p.x * L.reach}px,${-p.y * L.reach}px)`;
    stick.classList.toggle('run', p.run);
    if (p.push > 0 && !mine.moved) mine.keep({ moved: true });
    if (p.push > 0) hint.hidden = true;
    say(p.x, p.y, p.push, p.run, true);
  }
  function free(id, done) {
    const f = fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    if (f.role === 'stick') { running = false; stick.classList.remove('on', 'run'); say(0, 0, 0, false, false); }
    if (f.b) { f.b.held = null; f.b.node.classList.remove('down'); }
    if (f.pill) { f.pill.node.classList.remove('down'); if (done && f.role === 'pill' && !f.pill.node.hidden && f.pill.item === f.item) f.item.go(); }
  }
  function letGo() { for (const id of [...fingers.keys()]) free(id, false); for (const b of buttons) b.wants = 0; }
  const inside = (node, f, more) => { const r = node.getBoundingClientRect(); return f.x >= r.left - more && f.x <= r.right + more && f.y >= r.top - more && f.y <= r.bottom + more; };
  /** 上一根手指離開時沒有說（系統手勢搶走）：新的一輪觸控從頭開始。 */
  const fresh = (e) => { if (e.isPrimary && e.pointerType === 'touch') for (const [id] of fingers) if (id !== e.pointerId) free(id, false); };
  const track = (e, more) => { const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, turning: false, ...more }; free(e.pointerId, false); fingers.set(e.pointerId, f); return f; };

  on(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !usable) return;
    fresh(e); lay();
    const inZone = e.clientX >= L.zone[0] && e.clientX < L.zone[1];
    if (inZone && walks() && !role('stick')) {
      const f = track(e, { role: 'stick', at: { x: e.clientX, y: e.clientY } });
      try { canvas.setPointerCapture?.(e.pointerId); } catch { /* 手指已經離開了 */ }      // 之後不管這根手指怎麼不見的，都會說一聲（lostpointercapture）
      stick.classList.add('on'); steer(f);
    } else if (!role('look')) track(e, { role: 'look' });
  });
  /** 按下去就出招，不等放開。被拒絕（還在上一招）就記著，一能出就出。 */
  function hit(b) {
    b.wants = 0;
    if (b.def.act()) return;
    const left = b.def.state?.()?.left ?? 0;
    if (left > LATE_S) b.no = 0.25; else b.wants = LATE_S;      // 還要等很久：晃一下說「還不行」，不記著
  }
  let touched = -Infinity;
  on(group, 'pointerdown', (e) => {
    const b = byNode.get(e.target.closest?.('.tc-b'));
    if (!b || e.button !== 0 || !usable) return;
    e.preventDefault(); fresh(e); touched = now();
    if (b.held !== null) return;
    track(e, { role: 'act', b }); b.held = e.pointerId; b.node.classList.add('down'); hit(b);
  });
  on(beside, 'pointerdown', (e) => {
    const p = pills.find((x) => x.node === e.target.closest?.('.tc-pill'));
    if (!p?.item || p.item.off || e.button !== 0 || !usable) return;
    e.preventDefault(); fresh(e); touched = now();
    if ([...fingers.values()].some((f) => f.pill === p)) return;      // 已經有手指按著：第二根不算，不然放開時會做兩次
    track(e, { role: 'pill', pill: p, item: p.item }); p.node.classList.add('down');
  });
  // 報讀與鍵盤按的沒有手指，只有 click
  on(group, 'click', (e) => { const b = byNode.get(e.target.closest?.('.tc-b')); if (b && usable && now() - touched > 700) hit(b); });
  on(beside, 'click', (e) => { const p = pills.find((x) => x.node === e.target.closest?.('.tc-pill')); if (p?.item && !p.item.off && usable && now() - touched > 700) p.item.go(); });
  on(window, 'pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    if (f.role === 'stick') { steer(f); return; }
    if (f.turning) { look(dx, dy); return; }
    if (f.role === 'look') f.turning = Math.hypot(f.x - f.x0, f.y - f.y0) > TAP;
    // 從鈕上滑出去：改成轉鏡頭。動作鈕按下時已經出招了，沒有東西可以取消；手指沒放，`repeat` 的鈕（攻擊）會繼續做，
    // 是刻意的：邊打邊轉，才追得上繞著跑的對手。放開就停。情境鈕放開才算，滑出去就是不要了
    else if (!inside((f.b ?? f.pill).node, f, OUT) && !role('look')) { f.turning = true; if (f.pill) { f.pill.node.classList.remove('down'); f.pill = null; } f.role = 'look'; }
  });
  on(window, 'pointerup', (e) => { const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; } free(e.pointerId, Boolean(f?.pill) && inside(f.pill.node, f, OUT)); });
  on(window, 'pointercancel', (e) => free(e.pointerId, false));
  on(canvas, 'lostpointercapture', (e) => free(e.pointerId, false));      // 有時只說這一句，沒有 pointerup 也沒有 pointercancel：不放開的話會一直跑。平常它跟在 pointerup 後面，那時已經放開了
  on(window, 'blur', letGo); on(document, 'visibilitychange', () => { if (document.hidden) letGo(); });
  // iOS：連點會選字、放大，按住會跳選單，只靠樣式擋不乾淨。這些鈕只聽 pointer 事件，觸控的預設動作可以不要
  for (const type of ['touchstart', 'touchend']) on(box, type, (e) => { if (e.cancelable) e.preventDefault(); if (!document.hasFocus()) window.focus(); }, { passive: false });
  on(box, 'contextmenu', (e) => e.preventDefault());

  // ── 每一幀
  const set = (b, k, v, write) => { if (b.was[k] !== v) { b.was[k] = v; write(v); } };
  function draw(b, dt) {
    const s = b.def.state?.() ?? {}, left = Math.max(0, s.left ?? 0), part = left > 0 && s.of ? Math.min(1, left / s.of) : 0;
    set(b, 'part', Math.round(part * 60), () => b.node.style.setProperty('--tc-left', part.toFixed(3)));
    set(b, 'left', left > 0.95 ? String(Math.ceil(left)) : left > 0 && s.of > 0.95 ? left.toFixed(1) : '', (v) => { b.left.textContent = v; });
    set(b, 'cool', left > 0 && s.of > 0.95, (v) => b.node.classList.toggle('cool', v));       // 不到一秒的（普通攻擊）不畫：每一下都閃，看不清楚
    set(b, 'off', Boolean(s.off), (v) => { b.node.classList.toggle('off', v); b.node.setAttribute('aria-disabled', String(v)); });
    set(b, 'lit', Boolean(s.lit), (v) => b.node.classList.toggle('lit', v));
    set(b, 'cost', s.part == null ? null : Math.round(Math.min(1, Math.max(0, s.part)) * 60), (v) => { b.node.classList.toggle('cost', v !== null); if (v !== null) b.node.style.setProperty('--tc-part', (v / 60).toFixed(3)); });
    b.no = Math.max(0, b.no - dt); set(b, 'no', b.no > 0, (v) => b.node.classList.toggle('no', v));
    if (b.wants > 0 || (b.held !== null && b.def.repeat)) b.wants = b.def.act() ? 0 : Math.max(0, b.wants - dt);      // 記著的那一下，放開手指之後還在
  }
  let sat = [null, null];
  function drawNear() {
    const list = at().filter((x) => x?.text), by = new Map(list.map((x) => [x.key, x]));
    sat = seats(sat, list.map((x) => x.key));
    pills.forEach((p, i) => {
      const item = by.get(sat[i]) ?? null, said = item ? `${item.key}|${item.text}|${item.note ?? ''}|${Boolean(item.off)}` : '';
      if (item && p.item && item.key === p.item.key) p.item = Object.assign(p.item, item); else p.item = item && { ...item };
      if (said === p.was) return;
      p.was = said; p.node.hidden = !item;
      if (!item) return;
      p.word.textContent = item.text; p.note.textContent = item.note ?? ''; p.node.classList.toggle('off', Boolean(item.off)); p.node.setAttribute('aria-disabled', String(Boolean(item.off)));
    });
  }
  function frame(dt) {
    const next = can();
    if (next !== usable) { usable = next; still = 0; if (!next) letGo(); }
    const show = usable && shows();
    if (show !== seen) { seen = show; group.hidden = beside.hidden = !show; }
    if (box.hidden === usable) box.hidden = !usable;
    if (!usable) { hint.hidden = true; return; }
    lay();
    if (role('stick') && !walks()) letGo();
    still = role('stick') || !show ? 0 : still + dt;
    const teach = !mine.moved && still > HINT_S; if (hint.hidden === teach) hint.hidden = !teach;
    if (!show) return;
    for (const b of buttons) draw(b, dt);
    drawNear();
  }
  lay(true);
  return {
    el: box, frame, letGo,
    get layout() { return L; },
    /** 手指現在在做事：走路或轉鏡頭。 */
    get busy() { return fingers.size > 0; },
    /** 有手指正拖著鏡頭，還沒放開（停著不動也算）。從攻擊鈕滑出去邊打邊轉的不算。 */
    get turning() { return [...fingers.values()].some((f) => f.turning && !f.b); },
    get left() { return mine.left; },
    /** 左右對調（左手攻擊）；記在這個瀏覽器。 */
    set left(yes) { if (mine.left !== Boolean(yes)) { letGo(); mine.keep({ left: Boolean(yes) }); lay(true); } },
    /** 鈕的名字、圖示或顏色換了（換招、換語言）。 */
    dress() { for (const b of buttons) b.dress(); },
    destroy() { letGo(); over.abort(); box.remove(); },
  };
}
