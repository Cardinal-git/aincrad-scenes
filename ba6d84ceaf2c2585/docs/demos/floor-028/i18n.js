// 第 028 層的語言切換（繁體中文／English／日本語）。
// 原始碼裡的字串全部維持繁體中文；這個模組在執行期把畫面上的字翻過去：
//   1. t(s)：整句查表 → 規則句型 → 片段替換（長的先換），結果有快取。
//   2. MutationObserver 盯住 document.body，新出現或被改寫的文字節點與 title／aria-label／placeholder 屬性都會過 t()。
//      加了 data-i18n-skip 的子樹（數值來源表、語言按鈕）不翻。
//   3. Canvas 的 fillText／strokeText 也包一層：地圖標籤、招牌、告示板的貼圖一起翻；
//      譯文比原文寬太多時用 maxWidth 壓回原本的 1.5 倍以內，招牌不會爆框。
// 語言選擇：網址 ?lang=zh|en|ja（會記住）＞ localStorage f028-lang ＞ 預設 zh。字典在 i18n-en.js／i18n-ja.js，只載入用到的那一份。
// AI-assisted（Claude），human_curator: @clktease。

export const LANGS = ['zh', 'en', 'ja'];
export const LANG_NAME = { zh: '中文', en: 'English', ja: '日本語' };
const KEY = 'f028-lang';
const DICT_V = '20261225';

function pickLang() {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
    if (LANGS.includes(q)) { try { localStorage.setItem(KEY, q); } catch { /* 無痕 */ } return q; }
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (LANGS.includes(s)) return s;
  } catch { /* 沒有 location／localStorage（node 測試） */ }
  return 'zh';
}

export const LANG = pickLang();
const DICT = LANG === 'zh' ? null : await import(`./i18n-${LANG}.js?v=${DICT_V}`).then((m) => m.default).catch((err) => { console.warn('[f028] 語言字典載入失敗，維持中文', err); return null; });

const HAN = /[㐀-鿿豈-﫿]/;
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let FRAG = null;
if (DICT) {
  // 片段替換只用兩個字以上的鍵（單字如「北」「了」太容易誤傷），長的先比對
  const keys = Object.keys(DICT).filter((k) => [...k].length >= 2 && HAN.test(k)).sort((a, b) => b.length - a.length);
  FRAG = keys.length ? new RegExp(keys.map(esc).join('|'), 'g') : null;
}

const DIR = { en: { 北: 'north', 南: 'south', 東: 'east', 西: 'west', 東北: 'northeast', 東南: 'southeast', 西北: 'northwest', 西南: 'southwest' },
  ja: { 北: '北', 南: '南', 東: '東', 西: '西', 東北: '北東', 東南: '南東', 西北: '北西', 西南: '南西' } };
const dir = (d) => DIR[LANG]?.[d] ?? d;

// 句型：中文語序跟英日不同、或片段裡夾著單字方位的句子
const RULES = {
  en: [
    [/^跟(.+?)說話$/, (m) => `Talk to ${t(m[1])}`], [/^聽(.+?)說$/, (m) => `Hear ${t(m[1])} out`], [/^等(.+?)回答$/, (m) => `Waiting for ${t(m[1])}`],
    [/^（他指著塔頂的旗子）「風從(.+?)邊來，往(.+?)吹，風速 (\S+) m\/s。站在狼的下風，牠們就聞不到你。」$/,
      (m) => `(He points at the flag on the tower top.) "The wind comes from the ${dir(m[1])} and blows ${dir(m[2])}, ${m[3]} m/s. Stand downwind of a wolf and it can't smell you."`],
    [/^風旗塔更新風向預報：轉為(.+?)風（從(.+?)方吹來）$/, (m) => `The wind-flag tower updates its forecast: shifting to a ${dir(m[1])} wind (from the ${dir(m[2])})`]
  ],
  ja: [
    [/^跟(.+?)說話$/, (m) => `${t(m[1])}と話す`], [/^聽(.+?)說$/, (m) => `${t(m[1])}の話を聞く`], [/^等(.+?)回答$/, (m) => `${t(m[1])}の返事を待つ`],
    [/^（他指著塔頂的旗子）「風從(.+?)邊來，往(.+?)吹，風速 (\S+) m\/s。站在狼的下風，牠們就聞不到你。」$/,
      (m) => `（塔の上の旗を指す）「風は${dir(m[1])}から来て、${dir(m[2])}へ吹く、風速 ${m[3]} m/s。狼の風下に立てば、奴らはお前を嗅ぎつけられない。」`],
    [/^風旗塔更新風向預報：轉為(.+?)風（從(.+?)方吹來）$/, (m) => `風旗塔が風向き予報を更新：${dir(m[1])}の風に変わる（${dir(m[2])}から吹く）`]
  ]
};

// 英文裡殘留的全形標點換成半形（片段拼接的句子常帶著中文的「、：（）」）
const enPunct = (s) => s.replace(/、/g, ', ').replace(/，/g, ', ').replace(/；/g, '; ').replace(/：/g, ': ').replace(/。/g, '. ')
  .replace(/（/g, ' (').replace(/）/g, ')').replace(/[「」『』]/g, '"').replace(/／/g, ' / ')
  .replace(/\( +/g, '(').replace(/ +\)/g, ')').replace(/ {2,}/g, ' ').replace(/ ([,.;:)])/g, '$1');

const cache = new Map();
// 已經翻好的字串：日文譯文也有漢字，不能再被當成中文翻一次（「風向き」會被當成「風向」+「き」無限長下去）
const done = new Set();
/** 把一段中文翻成目前的語言；中文模式或沒有漢字時原樣回傳。 */
export function t(s) {
  if (!DICT || typeof s !== 'string' || !HAN.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  if (done.has(s)) return s;
  const core = norm(s);
  let out;
  if (DICT[core] !== undefined) out = DICT[core];
  else {
    // 單字鍵＋數字（背包的「皮 0」「牙 2」）
    const one = core.match(/^(\S)(\s*[\d×+−-].*)$/);
    if (one && DICT[one[1]] !== undefined) out = DICT[one[1]] + one[2];
    else for (const [re, fn] of RULES[LANG] || []) { const m = core.match(re); if (m) { out = fn(m); break; } }
    if (out === undefined) {
      out = FRAG ? s.replace(FRAG, (k) => DICT[k]) : s;
      // 片段裡的單字素材＋數字（「皮 6・牙 3」）
      out = out.replace(/([\u3400-\u9fff])(?= ?\d)/g, (c) => DICT[c] ?? c);
    }
  }
  if (out !== s && out === DICT[core]) {
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    out = lead + out + trail;
  }
  if (LANG === 'en' && out !== s) out = enPunct(out);
  if (cache.size > 6000) { cache.clear(); done.clear(); }
  cache.set(s, out);
  if (out !== s) { done.add(out); cache.set(out, out); }
  return out;
}

/** 換語言：記住並重新載入（招牌貼圖與字典都在載入時決定）。 */
export function setLang(l) {
  if (!LANGS.includes(l)) return;
  try { localStorage.setItem(KEY, l); } catch { /* 無痕 */ }
  const u = new URL(location.href);
  u.searchParams.set('lang', l);
  location.replace(u.href);
}

/** 給語音用：目前語言的 BCP-47 前綴。 */
export const SPEECH_LANG = { zh: /^(zh|cmn|yue)/i, en: /^en/i, ja: /^ja/i }[LANG];

// ---------- 畫面 ----------
const ATTRS = ['title', 'aria-label', 'placeholder'];
const skip = (el) => !el || !!el.closest?.('[data-i18n-skip], script, style, textarea, code, pre.raw');

const FWP = /[、，；：。（）「」]/;
function doText(n) {
  const v = n.data;
  if (LANG === 'en' && !HAN.test(v) && FWP.test(v) && !skip(n.parentElement)) { const p = enPunct(v); if (p !== v) n.data = p; return; }
  if (!HAN.test(v) || skip(n.parentElement)) return;
  const tr = t(v);
  if (tr !== v) n.data = tr;
}
function doAttrs(el) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute?.(a);
    if (v && HAN.test(v)) { const tr = t(v); if (tr !== v) el.setAttribute(a, tr); }
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || skip(root)) return;
  doAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === 3) doText(n);
    else doAttrs(n);
  }
}

if (DICT && typeof document !== 'undefined') {
  document.documentElement.lang = LANG === 'en' ? 'en' : 'ja';
  document.title = t(document.title);
  const start = () => {
    walk(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doAttrs(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  // Canvas 文字：地圖標籤、招牌、告示板
  const C2D = globalThis.CanvasRenderingContext2D?.prototype;
  if (C2D) {
    for (const fn of ['fillText', 'strokeText']) {
      const orig = C2D[fn];
      C2D[fn] = function (text, x, y, maxWidth) {
        if (typeof text !== 'string' || !HAN.test(text)) return orig.apply(this, arguments);
        const tr = t(text);
        // 只壓離屏貼圖（招牌、告示板）；畫面上的地圖畫布不壓，標籤本來就有空間
        if (maxWidth === undefined && tr !== text && !this.canvas?.isConnected) {
          const w0 = this.measureText(text).width, w1 = this.measureText(tr).width;
          if (w1 > w0 * 1.5 && w0 > 0) return orig.call(this, tr, x, y, w0 * 1.5);
          return orig.call(this, tr, x, y);
        }
        return maxWidth === undefined ? orig.call(this, tr, x, y) : orig.call(this, tr, x, y, maxWidth);
      };
    }
  }
}
