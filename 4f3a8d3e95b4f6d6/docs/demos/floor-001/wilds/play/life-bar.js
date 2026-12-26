// 血條上看得出來的三件事，不寫字：正在回（光掃過去、十字一閃一閃）、現在回得到哪裡（一道刻痕，刻痕之後是斜線）、
// 藥水還會回多少（淡的一段）。兩條血條共用：單獨打開的 hud.js、外殼裡的 seed/small-hud.js。
const STEP = 0.5; // 幾 % 才改一次樣式

// marks 放進血條最前面；show(寫 data-mends 的那個元素, 玩家)
export function createLifeMarks() {
  const [soon, most] = ['soon', 'most'].map(name => Object.assign(document.createElement('em'), { className: name }));
  const was = {};
  const put = (name, value, write) => {
    if (was[name] !== value) write((was[name] = value));
  };
  const round = value => Math.round(value / STEP) * STEP;
  const show = (frame, { life, heals, mending, isMending }) => {
    const cap = mending?.most ?? 100;
    put('soon', heals.length ? round(Math.min(100, heals.reduce((sum, { left }) => sum + left, life))) : 0, value => (soon.style.width = `${value}%`));
    put('most', cap, value => {
      most.style.left = `${value}%`;
      most.hidden = value >= 100;
    });
    // on 正在回；full 回到上限了，要坐下、到火堆或喝藥水才會再多
    put('mends', isMending ? 'on' : life >= cap && life < 100 ? 'full' : '', value => (frame.dataset.mends = value));
  };
  return { marks: [most, soon], show };
}
