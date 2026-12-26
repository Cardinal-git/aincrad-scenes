// 聲音紀錄：網址有 ?soundlog 才載入。聲音斷掉時，看那一刻頁面在做什麼。
// 只留最近十分鐘，按角落的「複製聲音紀錄」才拿得到，不會送去任何地方。不記帳號、名字、對話，也不記網址。
const KEPT_MS = 600000;
const LINES = 4000;
const LOOK_MS = 200;
const STATUS_MS = 10000;
const SAVE_MS = 1000; // 換頁的那一刻才存就太晚了
const KEY = 'sound-log'; // 換區是換一頁：先放 sessionStorage，下一頁接著寫。關掉分頁就沒有
const BLOCK = 0.005; // 秒。一塊這麼長，量一次音量
const SILENT = -60; // dB。再小就當作沒聲音；風聲最小的時候約 -52
const SILENT_AT_LEAST = 0.02;
const DROPS_BY = 10; // 底聲忽然少這麼多 dB
const LONG_FRAME_MS = 100;
const CLOCK_SLIPS_MS = 60;

const decibels = level => Math.max(-120, 20 * Math.log10(level));
const quantile = (sorted, share) => sorted[Math.floor((sorted.length - 1) * share)];

// 一段一段餵波形，找出沒聲音的起訖、底聲忽然變小。at：這一段最後一個取樣是第幾秒；say(第幾秒, 字)
export function createListener(rate, say) {
  const size = Math.round(rate * BLOCK);
  let from = null, lowest = 0, isSaid = false; // 正在安靜：從哪裡開始
  let recent = [], usual = null, isLow = false; // 每段的底聲
  let all = [];
  return {
    hear(samples, at) {
      const levels = [];
      for (let start = samples.length % size; start < samples.length; start += size) {
        let sum = 0;
        for (let i = start; i < start + size; i++) sum += samples[i] * samples[i];
        const level = Number.isFinite(sum) ? decibels(Math.sqrt(sum / size)) : NaN;
        const time = at - (samples.length - start) / rate;
        if (Number.isNaN(level)) say(time, '波形壞了（NaN）');
        levels.push(level);
        if (level < SILENT) {
          from ??= time;
          lowest = Math.min(lowest, level);
          if (!isSaid && time - from >= SILENT_AT_LEAST) {
            isSaid = true;
            say(from, '沒聲音 開始');
          }
        } else if (from !== null) {
          if (isSaid) say(time, `沒聲音 結束，${Math.round((time - from) * 1000)} 毫秒，最低 ${Math.round(lowest)} dB`);
          from = null;
          lowest = 0;
          isSaid = false;
        }
      }
      if (levels.length < 10) return;
      all.push(...levels);
      const floor = quantile(levels.sort((a, b) => a - b), 0.2);
      if (recent.length === 15) {
        if (!isLow && floor < (usual = quantile([...recent].sort((a, b) => a - b), 0.3)) - DROPS_BY) {
          isLow = true;
          say(at, `底聲變小 ${Math.round(usual)} → ${Math.round(floor)} dB`);
        } else if (isLow && floor > usual - DROPS_BY / 2) {
          isLow = false;
          say(at, `底聲回來 ${Math.round(floor)} dB`);
        }
      }
      if (isLow) return; // 小聲的時候不改「平常」
      recent.push(floor);
      if (recent.length > 15) recent.shift();
    },
    // 上次問到現在：底、中間、最大
    report() {
      const sorted = all.sort((a, b) => a - b);
      all = [];
      return sorted.length ? `音量 ${[0.1, 0.5, 1].map(share => Math.round(quantile(sorted, share))).join('/')} dB` : '沒有音量';
    },
  };
}

const pad = (value, length = 2) => String(value).padStart(length, '0');
const clock = ms => {
  const at = new Date(ms);
  return `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}.${pad(at.getMilliseconds(), 3)}`;
};

export function createLines(kept = []) {
  let lines = kept, count = 0;
  return {
    say(text, ms = Date.now()) {
      count++;
      lines.push([Math.round(ms), text]);
    },
    get count() {
      return count;
    },
    get all() {
      lines.sort((a, b) => a[0] - b[0]);
      const since = Date.now() - KEPT_MS;
      lines = lines.filter(([ms]) => ms >= since).slice(-LINES);
      return lines;
    },
    toString() {
      return this.all.map(([ms, text]) => `${clock(ms)} ${text}`).join('\n');
    },
  };
}

function read() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) ?? [];
  } catch {
    return [];
  }
}

// 要在第一個 AudioContext 建立以前叫
export function startSoundLog() {
  const lines = createLines(read());
  const say = lines.say;
  const contexts = new Set();
  let watched = null;
  let was = null;
  let frames = 0, drawnAt = null, started = 0;

  let saved = 0;
  const save = () => {
    if (lines.count === saved) return;
    saved = lines.count;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(lines.all));
    } catch { /* 存不了：換頁以後從頭記 */ }
  };

  // ---- 聲音
  function follow(context) {
    const analyser = context.createAnalyser();
    analyser.fftSize = 32768;
    analyser.smoothingTimeConstant = 0;
    const one = { context, analyser, samples: new Float32Array(analyser.fftSize), heard: 0, seen: performance.now(), isRunning: false, slips: 0, underruns: 0, lost: 0, delay: null };
    one.listener = createListener(context.sampleRate, (second, text) => say(text, Date.now() - (context.currentTime - second) * 1000));
    contexts.add(one);
    say(`聲音建立 ${context.state}，${context.sampleRate} Hz，緩衝 ${Math.round(context.baseLatency * 1000)} 毫秒，聲道最多 ${context.destination.maxChannelCount}`);
    context.addEventListener('statechange', () => say(`聲音狀態 ${context.state}`));
    context.addEventListener('sinkchange', () => say('聲音換了輸出裝置'));
    return one;
  }
  const Real = window.AudioContext;
  if (Real) {
    window.AudioContext = class AudioContext extends Real {
      constructor(options) {
        super(options);
        this.soundLog = follow(this);
      }
      suspend() {
        say('頁面叫聲音停');
        return super.suspend();
      }
      resume() {
        if (this.state !== 'running') say(`頁面叫聲音繼續（原本 ${this.state}）`);
        return super.resume();
      }
    };
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (to, ...more) {
      const log = this.context.soundLog;
      if (log && to === this.context.destination) connect.call(this, log.analyser);
      return connect.call(this, to, ...more);
    };
    const { start } = AudioScheduledSourceNode.prototype;
    for (const Kind of [AudioScheduledSourceNode, AudioBufferSourceNode]) {
      const own = Object.hasOwn(Kind.prototype, 'start') ? Kind.prototype.start : start;
      Kind.prototype.start = function (...when) {
        started++;
        return own.apply(this, when);
      };
    }
  }
  function listen(one) {
    const { context, analyser, samples } = one;
    const now = performance.now();
    const passed = now - one.seen;
    const second = context.currentTime;
    const fresh = second - one.heard;
    one.seen = now;
    one.heard = second;
    if (context.state === 'closed') contexts.delete(one);
    const wasRunning = one.isRunning;
    one.isRunning = context.state === 'running';
    if (!one.isRunning || !wasRunning) return; // 剛接上的那一段不算
    // 聲音的時鐘比真的慢：那段時間沒有東西送出去。計時器自己晚到的不算
    one.slips = Math.max(0, one.slips + passed - fresh * 1000 - passed * 0.01);
    if (one.slips > CLOCK_SLIPS_MS && fresh > 0) {
      say(`聲音的時鐘停了約 ${Math.round(one.slips)} 毫秒`);
      one.slips = 0;
    }
    const count = Math.min(samples.length, Math.round(fresh * context.sampleRate));
    if (fresh * context.sampleRate > samples.length + 128) say(`有 ${Math.round(fresh * 1000 - (samples.length / context.sampleRate) * 1000)} 毫秒沒量到（頁面太忙）`);
    analyser.getFloatTimeDomainData(samples);
    one.listener.hear(samples.subarray(samples.length - count), second);
    const stats = context.playbackStats;
    if (stats && stats.underrunEvents !== one.underruns) {
      say(`來不及送 ${stats.underrunEvents - one.underruns} 次，共 ${((stats.underrunDuration - one.lost) * 1000).toFixed(1)} 毫秒`);
      one.underruns = stats.underrunEvents;
      one.lost = stats.underrunDuration;
    }
    const delay = Math.round((context.outputLatency ?? 0) * 1000);
    if (one.delay === null || Math.abs(delay - one.delay) > 40) {
      if (one.delay !== null) say(`輸出延遲 ${one.delay} → ${delay} 毫秒`);
      one.delay = delay;
    }
  }

  // 配樂用 <audio> 播的（第 28 層）
  const RealAudio = window.Audio;
  window.Audio = function Audio(...source) {
    const media = new RealAudio(...source);
    const name = String(source[0] ?? '').split('/').at(-1).split('?')[0];
    for (const kind of ['play', 'playing', 'pause', 'waiting', 'stalled', 'seeking', 'seeked', 'ended', 'error', 'emptied']) {
      media.addEventListener(kind, () => say(`配樂 ${name} ${kind}，${media.currentTime.toFixed(1)} 秒，音量 ${media.volume.toFixed(2)}`));
    }
    return media;
  };
  window.Audio.prototype = RealAudio.prototype;

  // ---- 頁面
  const isIn = () => (document.hasFocus() ? '有焦點' : '沒有焦點');
  document.addEventListener('visibilitychange', () => say(`分頁 ${document.visibilityState}`));
  for (const kind of ['focus', 'blur']) addEventListener(kind, () => say(`視窗 ${kind}`));
  for (const kind of ['freeze', 'resume']) document.addEventListener(kind, () => say(`瀏覽器 ${kind}`));
  addEventListener('beforeunload', () => {
    say('這一頁要換掉（換區或重新載入）');
    save();
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => say('輸出裝置有變動'));

  const look = () => {
    for (const one of [...contexts]) listen(one);
    if (watched === null) return;
    let state;
    try {
      state = watched.state();
    } catch {
      return; // 還沒蓋好
    }
    const read = value => ({ true: '有', false: '沒有' })[value] ?? value;
    if (was === null) say(`現在：${Object.entries(state).map(([name, value]) => `${name} ${read(value)}`).join('、')}`);
    else for (const [name, value] of Object.entries(state)) if (was[name] !== value) say(`${name}：${read(was[name])} → ${read(value)}`);
    was = state;
  };
  let asked = performance.now();
  const status = () => {
    const seconds = (performance.now() - asked) / 1000;
    asked = performance.now();
    let where = '';
    try {
      where = watched.where();
    } catch {
      where = '載入中';
    }
    const sound = [...contexts].map(({ context, listener, delay }) => `${context.state} ${listener.report()} 延遲 ${delay ?? '?'} 毫秒`).join('；') || '聲音還沒開';
    say(`－ ${where}｜每秒 ${Math.round(frames / seconds)} 張｜${sound}｜發聲 ${started}｜${isIn()}`);
    frames = started = 0;
  };
  setInterval(look, LOOK_MS);
  setInterval(status, STATUS_MS);
  setInterval(save, SAVE_MS);

  addButton(() => `聲音紀錄（最近十分鐘）\n${navigator.userAgent}\n${navigator.hardwareConcurrency} 核，視窗 ${innerWidth}×${innerHeight}，${new Date().toString()}\n\n${lines}`);
  say(`開場 ${document.title}`);

  return {
    // state()：變了才記的幾樣；where()：在哪裡、幾點，每十秒記一次
    watch: given => (watched = given),
    // 真的畫一張的時候叫
    drew(now = performance.now()) {
      frames++;
      if (drawnAt !== null && now - drawnAt > LONG_FRAME_MS && !document.hidden) say(`長格 ${Math.round(now - drawnAt)} 毫秒`);
      drawnAt = now;
    },
  };
}

function addButton(write) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'sound-log';
  button.tabIndex = -1; // 空白鍵是閃避，不要按到它
  button.textContent = '複製聲音紀錄';
  button.style.cssText = 'position:fixed;right:10px;top:38%;z-index:99;min-height:32px;padding:0 12px;border:1px solid #fff6;border-radius:16px;background:#0b1016cc;color:#fff;font:13px sans-serif;cursor:pointer;pointer-events:auto';
  const tell = text => {
    button.textContent = text;
    setTimeout(() => (button.textContent = '複製聲音紀錄'), 2500);
  };
  button.addEventListener('click', async () => {
    const text = write();
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;inset:10% 10% 60px;width:80%;height:70%;z-index:99';
    document.body.append(box);
    box.select();
    // 外殼的框裡不能用新的剪貼簿，舊的可以
    let isDone = document.execCommand('copy');
    if (!isDone) isDone = await navigator.clipboard?.writeText(text).then(() => true, () => false);
    button.blur();
    if (isDone) {
      box.remove();
      tell('複製好了');
      return;
    }
    tell('請自己全選複製'); // 留著那一格，點鈕以外的地方就收
    addEventListener('pointerdown', event => event.target !== box && box.remove(), { once: true });
  });
  document.body.append(button);
}
