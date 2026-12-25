// 兩個場景共用同一組技能與快捷鍵。練習選擇和欄位配置分開儲存。
export const lessons = [
  ['Horizontal','水平斬',0,1450,'標準','#63edff'],
  ['Slant','斜斬',-38,1150,'輕快','#ffbb55'],
  ['Vertical','垂直斬',-90,1750,'舒緩','#b7a0ff']
];
const storage = 'f001.palette.v1';
const allowed = [...'123456789ZXCVBNRTYUGHLP'];
const slots = [0,1,2];
const keys = ['1','2','3'];
try {
  const data = JSON.parse(localStorage.getItem(storage));
  const valid = (items,test) => Array.isArray(items) && items.length===3 && items.every(test);
  const assigned=Array.isArray(data?.slots) ? data.slots.filter(id=>id!==null) : [];
  if (valid(data?.slots,id=>id===null || slots.includes(id)) && new Set(assigned).size===assigned.length)
    slots.splice(0,3,...data.slots);
  if (valid(data?.keys,k=>allowed.includes(k)) && new Set(data.keys).size===3)
    keys.splice(0,3,...data.keys);
} catch {}

let redraw;
function save() {
  redraw?.();
  try { localStorage.setItem(storage,JSON.stringify({slots,keys})); return true; }
  catch { return false; }
}
export function readSlot(code) {
  const pos = keys.indexOf(code.replace(/^(Digit|Key|Numpad)/,''));
  return slots[pos] ?? null;
}
function label(id) { return lessons[id]?.[1] || '空欄'; }
export function slotSummary() {
  return slots.map((id,i)=>`${keys[i]} ${label(id)}`).join('　');
}
function glyph(id) {
  if (id===null) return '+';
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <g transform="rotate(${lessons[id][2]} 20 20)" fill="currentColor">
      <path d="M2 23 Q16 10 38 20 Q22 16 2 23Z"/>
      <path d="M6 25 Q22 21 35 21 Q17 25 6 25Z" opacity=".72"/>
      <path d="M28 9 29 14 34 15 29 16 28 21 27 16 22 15 27 14Z" fill="white"/>
    </g></svg>`;
}

export function mountBar(activate,manage) {
  const bar = document.createElement('div');
  bar.id='skill-bar';
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','技能快捷欄');
  document.getElementById('hud-layer').append(bar);
  redraw = () => {
    bar.innerHTML = slots.map((id,i)=>`<button data-slot="${i}" style="--accent:${lessons[id]?.[5] || '#ccc'}"
      aria-label="${keys[i]}　${label(id)}" aria-keyshortcuts="${keys[i]}" title="${label(id)}　[${keys[i]}]${manage?' · 右鍵管理':''}" ${id===null && !manage?'disabled':''}>
      ${glyph(id)}<kbd>${keys[i]}</kbd><span>${label(id)}</span></button>`).join('');
  };
  redraw();
  let held;
  function cancel() {
    clearTimeout(held?.timer);
    held?.b.classList.remove('holding');
    held=null;
  }
  function press(b) {
    const id=slots[b.dataset.slot];
    if (id===null) manage?.(null);
    else activate(id);
  }
  bar.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button:enabled');
    if (!b || e.button!==0 || held) return;
    e.preventDefault();
    if (!manage || e.pointerType==='mouse') return press(b);
    b.setPointerCapture(e.pointerId);
    held={b, pointer:e.pointerId, x:e.clientX, y:e.clientY, start:e.timeStamp,
      timer:setTimeout(()=>b.classList.add('holding'),440)};
  });
  bar.addEventListener('pointermove',e=>{
    if (held?.pointer===e.pointerId && Math.hypot(e.clientX-held.x,e.clientY-held.y)>14) cancel();
  });
  bar.addEventListener('pointerup',e=>{
    if (held?.pointer!==e.pointerId) return;
    const {b,start}=held;
    cancel();
    // 在手指離開後才開啟對話框，避免鬆開時誤觸新顯示的背景。
    if (e.timeStamp-start>=440 || slots[b.dataset.slot]===null) {
      setTimeout(()=>manage(slots[b.dataset.slot]),35);
    } else press(b);
  });
  for (const type of ['lostpointercapture','pointercancel']) bar.addEventListener(type,e=>{
    if (held?.pointer===e.pointerId) cancel();
  });
  window.addEventListener('blur',cancel);
  bar.addEventListener('contextmenu',e=>{
    e.preventDefault();
    const b=e.target.closest('button');
    if (b && !held && e.pointerType!=='touch') manage?.(slots[b.dataset.slot]);
  });
  bar.addEventListener('click',e=>{
    const b=e.target.closest('button:enabled');
    if (b && e.detail===0) press(b);
  });
}
export function highlight(id) {
  const bar = document.getElementById('skill-bar');
  if (!bar) return;
  for (const b of bar.children) b.classList.toggle('lit', id!=null && slots[b.dataset.slot]===id);
}

export function bindEditor(root, current, question, reset) {
  const panel = root.querySelector('#slot-editor');
  const status = root.querySelector('#assignment');
  const name = () => label(current());
  function render(message='') {
    panel.innerHTML = slots.map((id,i)=>`<div>
      <button data-bind="${i}" aria-pressed="${id===current()}" title="登錄或解除">${label(id)}</button>
      <select aria-label="欄位 ${i+1} 快捷鍵" data-remap="${i}">${allowed.map(k=>`<option ${keys[i]===k?'selected':''}>${k}</option>`).join('')}</select>
    </div>`).join('');
    status.textContent = message || '點欄位登錄或交換，點已選欄位解除。下拉可改鍵。';
    const index=slots.indexOf(current());
    root.querySelector('#binding').textContent=index<0 ? '未登錄' : `已登錄　[ ${keys[index]} ]`;
  }
  function commit() {
    render(save() ? '已更新快捷欄，城鎮與守層挑戰共用。' : '儲存空間不可用，僅在本頁生效。');
  }
  function bind(i) {
    const id=current(), other=slots.indexOf(id), clear=other===i;
    const swap=other>=0 && !clear && slots[i]!==null;
    reset();
    question(clear ? `解除${name()}？` : `登錄${name()}至 [${keys[i]}]？`,
      clear ? '仍可隨時重新登錄。' : swap ? `${label(slots[i])}將移至 [${keys[other]}]。` :
      slots[i]===null ? '使用此快捷鍵或點按畫面圖示即可發動。' : `會替換此欄的${label(slots[i])}。`,
      ()=>{
        if (other>=0) slots[other]=slots[i];
        slots[i]=clear ? null : id;
        commit();
      });
  }
  panel.onclick=e=>{
    const b=e.target.closest('[data-bind]');
    if (b) bind(Number(b.dataset.bind));
  };
  panel.onchange=e=>{
    const i=Number(e.target.dataset.remap), next=e.target.value;
    if (!allowed.includes(next)) return;
    const other=keys.indexOf(next);
    if (other>=0) keys[other]=keys[i];
    keys[i]=next;
    commit();
  };
  root.querySelectorAll('[data-lesson]').forEach((b,i)=>{
    b.draggable=true;
    b.ondragstart=e=>{ b.click(); e.dataTransfer.setData('text/plain',String(i)); };
  });
  panel.ondragover=e=>e.preventDefault();
  panel.ondrop=e=>{
    e.preventDefault();
    const b=e.target.closest('[data-bind]');
    if (b && e.dataTransfer.getData('text/plain')===String(current()) && slots[b.dataset.bind]!==current()) bind(Number(b.dataset.bind));
  };
  render();
  return render;
}
