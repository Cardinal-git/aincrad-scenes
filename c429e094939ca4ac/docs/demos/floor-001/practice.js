import { lessons as patterns, bindEditor } from './palette.js?v=2';
const storeKey = 'f001.practice.v1';
const get = id => document.getElementById(id);

export function createPractice(play, motion, question, demo) {
  let refresh;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storeKey)); } catch {}
  const best = patterns.map((_,i)=>Number.isInteger(saved?.best?.[i]) ? Math.min(100,Math.max(0,saved.best[i])) : 0);
  let choice = [0,1,2].includes(saved?.choice) ? saved.choice : 0;
  let started = 0, frame = 0;
  function save() {
    try { localStorage.setItem(storeKey,JSON.stringify({choice,best})); } catch {}
  }
  function stop() {
    cancelAnimationFrame(frame);
    started = frame = 0;
  }
  function markup() {
    return `<section id="practice" aria-label="初始技能練習">
      <div class="lesson-tabs">${patterns.map(([name,zh],i)=>
      `<button data-lesson="${i}" aria-pressed="${i===choice}">${zh}<small>${name}</small></button>`).join('')}</div>
      <div class="lesson-view" style="--tint:${patterns[choice][5]}">
        <svg class="sigil" viewBox="0 0 152 152" aria-hidden="true">
          <defs><linearGradient id="trace"><stop stop-color="currentColor" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs>
          <g fill="none" stroke="currentColor">
            <circle cx="76" cy="76" r="68" opacity=".3"/>
            <circle cx="76" cy="76" r="61" stroke-dasharray="1 7" stroke-width="4" opacity=".55"/>
            <path d="M76 4v13m0 118v13M4 76h13m118 0h13" stroke-width="2"/>
            <circle cx="76" cy="76" r="49" opacity=".4"/>
            <path d="M76 36 116 76 76 116 36 76Z" opacity=".22"/>
            <circle id="pulse" cx="76" cy="76" r="49" opacity=".9" stroke-width="2"/>
            <g id="glyph" transform="rotate(${patterns[choice][2]} 76 76)" stroke="url(#trace)">
              <path d="M16 82 Q74 58 136 75 Q64 67 16 82Z" fill="url(#trace)"/>
              <path d="M16 82Q74 98 136 75" opacity=".8"/>
            </g>
          </g>
        </svg>
        <div><small id="tempo">${tempo()}</small><h3 id="lesson-name">${patterns[choice][0]}</h3>
        <div id="binding"></div><div id="lesson-best">${record()}</div><div id="result" role="status">準備就緒</div></div>
      </div>
      <div id="slot-editor"></div>
      <p id="assignment" role="status"></p>
      <div class="lesson-actions"><button id="demo">場景試演</button><button id="beat">開始同步練習</button></div>
      <p>${motion() ? '光環與內圈重合時，再按一次。' : '看見「現在」時，再按一次。'}可點按或按空白鍵。</p>
    </section>`;
  }
  function record() { return best[choice] ? `最佳同步　${best[choice]}%` : '尚無紀錄'; }
  function tempo() { return `${patterns[choice][4]}　/　${(patterns[choice][3]/1000).toFixed(2)} s`; }
  function select(index) {
    stop();
    choice = index;
    save();
    get('practice').querySelectorAll('[data-lesson]').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===choice)));
    get('lesson-name').textContent = patterns[index][0];
    get('tempo').textContent = tempo();
    get('practice').querySelector('.lesson-view').style.setProperty('--tint',patterns[index][5]);
    get('glyph').setAttribute('transform',`rotate(${patterns[choice][2]} 76 76)`);
    get('pulse').style.transform = '';
    get('practice').dataset.state = '';
    get('lesson-best').textContent = record();
    get('beat').textContent = '開始同步練習';
    refresh();
    get('result').textContent = '準備就緒';
    play('select');
  }
  function bind() {
    const root = get('practice');
    refresh=bindEditor(root,()=>choice,question,()=>select(choice));
    get('demo').onclick=()=>demo(choice);
    root.querySelectorAll('[data-lesson]').forEach((btn,i)=>btn.onclick=()=>select(i));
    const pulse = get('pulse'), button = get('beat'), result = get('result');
    let duration;
    function finish(error) {
      stop();
      const score = Math.max(0,Math.round(100 - Math.abs(error)/5));
      const ok = score >= 60;
      root.dataset.state = ok ? 'success' : '';
      pulse.style.transform = '';
      result.textContent = ok ? `同步　${score}%` : error<0 ? '稍早了' : '稍晚了';
      button.textContent = '再次練習';
      if (ok && score>best[choice]) {
        best[choice] = score;
        get('lesson-best').textContent = record();
        save();
      }
      play(ok ? 'discover':'back');
    }
    function tick(now) {
      const elapsed = Math.max(0,now-started);
      if (elapsed > duration + 200) return finish(elapsed-duration);
      if (motion()) pulse.style.transform = `scale(${1.6 - .6*elapsed/duration})`;
      if (elapsed >= duration-135 && root.dataset.state === 'waiting') {
        root.dataset.state = 'ready';
        result.textContent = '現在';
        play('select');
      }
      frame = requestAnimationFrame(tick);
    }
    button.onclick = event => {
      if (started) return finish(event.timeStamp-started-duration);
      duration = patterns[choice][3];
      started = performance.now();
      root.dataset.state = 'waiting';
      result.textContent = '等待訊號';
      button.textContent = '同步';
      play('open');
      tick(started);
    };
  }
  return { markup,bind,stop,select };
}
