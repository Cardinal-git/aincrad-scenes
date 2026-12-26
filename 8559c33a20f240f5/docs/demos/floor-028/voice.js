// 第 028 層 NPC 說話的聲音：用瀏覽器內建的 Web Speech API（speechSynthesis）唸出「」裡的台詞，
// 優先挑台灣華語（zh-TW）的語音，其次其他中文；每人各有音高與語速。括號裡的動作描述不唸。
// 電腦沒有中文語音時改成一串短促的「嗶嗶」說話音（像動物森友會那種），音高依角色不同。
// localOnly（在 The Seed 的外殼裡）：只用這台裝置上的語音。遠端語音會把台詞送到線上合成；沒有本機的就用說話音，和外殼自己的規則一樣。
// iPhone、iPad 與安卓的語音都標成本機，不受影響；少掉的是電腦版 Chrome 的「Google 國語」、Edge 的 Online 那些。
// 開關：畫面上的「語音」鈕或 V 鍵（預設開）；M 靜音時也不出聲。設定存在 f028-voice-v1。
// AI-assisted（Claude），human_curator: @clktease。

import { LANG, SPEECH_LANG, t } from './i18n.js';

const KEY = 'f028-voice-v1';
const PREFER = [/Hanhan|HsiaoChen|曉臻/i, /Yating|HsiaoYu|曉雨/i, /Zhiwei|YunJhe|雲哲/i, /Google.*(國語|臺灣|台灣)/i];

/** 只留「」裡說出口的話；沒有引號就整句（去掉括號）。 */
export function spokenText(text) {
  if (LANG === 'en') {
    // 英文台詞用 "…" 與 (…)
    const q = [...String(text).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    const s = q.length ? q.join(' ') : String(text).replace(/\([^)]*\)/g, '');
    return s.replace(/[—–]+/g, ', ').replace(/\s+/g, ' ').trim();
  }
  const q = [...String(text).matchAll(/「([^」]*)」/g)].map((m) => m[1]);
  const s = q.length ? q.join(LANG === 'ja' ? '、' : '，') : String(text).replace(/（[^）]*）/g, '');
  return s.replace(/[—–]+/g, '，').replace(/\s+/g, ' ').trim();
}

export function createVoice({ isMuted, tone, localOnly = false }) {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  let enabled = true;
  try { const v = localStorage.getItem(KEY); if (v === '0') enabled = false; } catch { /* 無痕 */ }
  let voices = [], zh = [];
  const load = () => {
    if (!synth) return;
    voices = synth.getVoices();
    zh = voices.filter((v) => SPEECH_LANG.test(v.lang) && (!localOnly || v.localService === true));
    zh.sort((a, b) => score(b) - score(a));
  };
  const score = (v) => (LANG === 'en' ? (/en[-_]US/i.test(v.lang) ? 100 : /en[-_]GB/i.test(v.lang) ? 80 : 30) + (v.localService ? 5 : 0) : LANG === 'ja' ? (v.localService ? 5 : 0) : 0) + (LANG !== 'zh' ? 0 : (/zh[-_]TW|cmn[-_]Hant[-_]TW/i.test(v.lang) ? 100 : /zh[-_]HK/i.test(v.lang) ? 40 : 30) + (PREFER.findIndex((r) => r.test(v.name)) >= 0 ? 20 - PREFER.findIndex((r) => r.test(v.name)) : 0) + (v.localService ? 5 : 0));
  if (synth) { load(); synth.addEventListener?.('voiceschanged', load); }

  // 女聲／男聲：有兩種以上中文語音時，女性角色挑女聲（名字判斷），男性角色挑男聲
  const FEMALE = /Hanhan|Yating|HsiaoChen|HsiaoYu|Huihui|Xiaoxiao|Tracy|曉|女|Zira|Jenny|Aria|Hazel|Susan|Samantha|Libby|Sonia|Female|Haruka|Ayumi|Nanami|Sayaka|Kyoko/i,
    MALE = /Zhiwei|Kangkang|Yunyang|YunJhe|Danny|雲|男|David|Mark|Guy|George|Ryan|Daniel|Male|Ichiro|Keita|Otoya/i;
  const pickVoice = (female) => {
    if (!zh.length) return null;
    const tw = LANG === 'zh' ? zh.filter((v) => /TW|Hant/i.test(v.lang)) : [];
    const pool = tw.length ? tw : zh;
    return pool.find((v) => (female ? FEMALE : MALE).test(v.name) && !(female ? MALE : FEMALE).test(v.name)) || pool[0];
  };

  function blip(text, cfg) {
    // 每兩個字一個音節、最多 14 個；音高在角色基準附近亂跳，結尾往下收
    const n = Math.max(2, Math.min(14, Math.round(spokenText(text).length / 2)));
    const base = cfg.blip || 300;
    for (let i = 0; i < n; i++) {
      const f = base * (0.9 + 0.25 * Math.random()) * (i === n - 1 ? 0.82 : 1);
      tone({ freq: f, type: 'triangle', dur: 0.06, gain: 0.05, delay: i * 0.085, glide: [[f * (0.88 + 0.24 * Math.random()), 0.06]], filter: 2400 });
    }
  }
  function stop() {
    if (synth) synth.cancel();
  }
  /** 唸一句台詞；cfg：{ pitch, rate, blip, female } */
  function say(text, cfg = {}) {
    stop();
    if (!enabled || isMuted()) return 'off';
    const words = spokenText(t(text));
    if (!words) return 'none';
    const v = (cfg.prefer && zh.find((x) => new RegExp(cfg.prefer, 'i').test(x.name))) || pickVoice(cfg.female);
    if (!synth || !v) { blip(text, cfg); return 'blip'; }
    const u = new SpeechSynthesisUtterance(words);
    u.voice = v; u.lang = v.lang; u.pitch = cfg.pitch ?? 1; u.rate = cfg.rate ?? 1; u.volume = 0.9;
    synth.speak(u);
    return v.name;
  }
  return {
    say, stop,
    get enabled() { return enabled; },
    toggle() { enabled = !enabled; try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch { /* 無痕 */ } if (!enabled) stop(); return enabled; },
    list: () => voices.map((v) => `${v.name}｜${v.lang}${v.localService ? '' : '（線上）'}`),
    get chosen() { return zh.length ? [pickVoice(true)?.name, pickVoice(false)?.name] : null; }
  };
}
