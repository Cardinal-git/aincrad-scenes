// 第 028 層「黑岩關」的執行時貼圖（canvas 繪製，資料夾裡沒有任何圖片檔）：
// 黑岩砌石、木瓦屋頂、直條木板牆、卵石廣場、暖光窗格、左右兩半的布告欄、店招。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { canvasTexture } from './paint.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rnd = mulberry(1028);
const memo = {};
const once = (key, fn) => memo[key] || (memo[key] = fn());
function wrapXY(c, w, h, fn) { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { c.save(); c.translate(ox, oy); fn(); c.restore(); } }
const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC","Noto Sans TC",sans-serif';

/** 黑岩砌石：八層錯縫石塊（灰度約 0.5，給 paintRock 的三平面投影當岩紋），灰漿縫、倒角高光與缺角。 */
export const ashlarTexture = () => once('ashlar', () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#3c3a38'; c.fillRect(0, 0, w, h);
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = rnd() * 200;
    const y = r * rh;
    const start = x;
    while (x < start + w) {
      const bw = 150 + rnd() * 150;
      // 石色：中性灰、偏暖的砂岩、偏冷的青石三種交錯（參考第 41 層冷暖交錯的石牆）
      const g = 118 + rnd() * 46, kind = rnd(), tint = kind < 0.3 ? 14 + rnd() * 10 : kind < 0.55 ? -10 - rnd() * 6 : (rnd() - 0.5) * 8;
      const x0 = x + 3, y0 = y + 3, ww = bw - 6, hh = rh - 6;
      wrapXY(c, w, h, () => {
        c.fillStyle = `rgb(${g + tint | 0},${g + tint * 0.35 | 0},${g - tint * 0.9 + 4 | 0})`;
        c.beginPath();
        const ch = () => 2 + rnd() * 7;
        c.moveTo(x0 + ch(), y0); c.lineTo(x0 + ww - ch(), y0); c.lineTo(x0 + ww, y0 + ch()); c.lineTo(x0 + ww, y0 + hh - ch());
        c.lineTo(x0 + ww - ch(), y0 + hh); c.lineTo(x0 + ch(), y0 + hh); c.lineTo(x0, y0 + hh - ch()); c.lineTo(x0, y0 + ch()); c.closePath(); c.fill();
        // 石面鑿痕與斑點
        for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '20,20,22' : '210,205,195'},${rnd() * 0.12})`; c.fillRect(x0 + rnd() * ww, y0 + rnd() * hh, 2 + rnd() * 10, 1 + rnd() * 3); }
        // 上緣亮、下緣暗（倒角）
        c.fillStyle = 'rgba(255,250,240,0.16)'; c.fillRect(x0 + 3, y0, ww - 6, 3);
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x0 + 3, y0 + hh - 4, ww - 6, 4);
        c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x0 + ww - 3, y0 + 3, 3, hh - 6);
        if (rnd() < 0.25) { c.strokeStyle = 'rgba(20,18,16,0.55)'; c.lineWidth = 1.2; c.beginPath(); let px = x0 + rnd() * ww, py = y0; c.moveTo(px, py); for (let s = 0; s < 5; s++) { px += (rnd() - 0.5) * 18; py += hh / 5; c.lineTo(px, py); } c.stroke(); }
      });
      x += bw;
    }
  }
}, { srgb: false }));

/** 木瓦屋頂：錯縫木瓦片、每排下緣陰影、零星苔點與換過的新瓦。 */
export const shingleTexture = () => once('shingle', () => canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#2b2622'; c.fillRect(0, 0, w, h);
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * 14 - 20;
    while (x < w + 10) {
      const sw = 22 + rnd() * 18;
      const fresh = rnd() < 0.06;
      // 雪松木瓦：多數是曬過的紅褐色，夾雜褪成銀灰的舊瓦與剛換上的淺色新瓦
      const silver = rnd() < 0.22;
      const base = fresh ? [168, 120, 80] : silver ? [112 + rnd() * 20, 106 + rnd() * 18, 100 + rnd() * 14] : [128 + rnd() * 34, 66 + rnd() * 20, 46 + rnd() * 14];
      wrapXY(c, w, h, () => {
        const g = c.createLinearGradient(0, r * rh, 0, r * rh + rh + 6);
        g.addColorStop(0, `rgb(${base[0] * 0.7 | 0},${base[1] * 0.7 | 0},${base[2] * 0.7 | 0})`);
        g.addColorStop(1, `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`);
        c.fillStyle = g;
        c.beginPath(); c.moveTo(x + 1, r * rh); c.lineTo(x + sw - 1, r * rh); c.lineTo(x + sw - 2, r * rh + rh + 4); c.quadraticCurveTo(x + sw / 2, r * rh + rh + 7, x + 2, r * rh + rh + 4); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1;
        for (let k = 0; k < 3; k++) { const gx = x + 4 + rnd() * (sw - 8); c.beginPath(); c.moveTo(gx, r * rh + 2); c.lineTo(gx + (rnd() - 0.5) * 3, r * rh + rh); c.stroke(); }
        if (rnd() < 0.18) { c.fillStyle = `rgba(${90 + rnd() * 30},${110 + rnd() * 30},50,0.55)`; c.beginPath(); c.arc(x + rnd() * sw, r * rh + rh * (0.5 + rnd() * 0.5), 2 + rnd() * 5, 0, 7); c.fill(); }
      });
      x += sw;
    }
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, r * rh + rh + 3, w, 3);
  }
}));

/** 直條木板牆：深淺不一的木板、板縫、釘頭、下緣受潮。 */
export const plankTexture = () => once('plank', () => canvasTexture(256, 512, (c, w, h) => {
  c.fillStyle = '#211a14'; c.fillRect(0, 0, w, h);
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 30 + rnd() * 22);
    const v = 0.75 + rnd() * 0.4;
    c.fillStyle = `rgb(${110 * v | 0},${86 * v | 0},${64 * v | 0})`; c.fillRect(x + 1.5, 0, bw - 3, h);
    for (let k = 0; k < 18; k++) { c.strokeStyle = `rgba(${rnd() < 0.5 ? '40,28,18' : '170,150,120'},${0.15 + rnd() * 0.25})`; c.lineWidth = 0.6 + rnd(); const gx = x + 3 + rnd() * (bw - 6); c.beginPath(); c.moveTo(gx, 0); for (let y = 0; y <= h; y += 32) c.lineTo(gx + Math.sin(y * 0.02 + k) * 1.5, y); c.stroke(); }
    for (const ny of [40, 296]) { c.fillStyle = '#2a2420'; c.beginPath(); c.arc(x + bw / 2, ny, 2.5, 0, 7); c.fill(); }
    if (rnd() < 0.5) { c.fillStyle = 'rgba(30,22,15,0.7)'; c.beginPath(); c.ellipse(x + bw / 2, rnd() * h, 3, 6, 0, 0, 7); c.fill(); }
    x += bw;
  }
  const g = c.createLinearGradient(0, h, 0, h * 0.75); g.addColorStop(0, 'rgba(20,16,12,0.55)'); g.addColorStop(1, 'rgba(20,16,12,0)');
  c.fillStyle = g; c.fillRect(0, h * 0.75, w, h * 0.25);
}));

/** 廣場卵石：抖動格點上的圓石，每顆有立體漸層，縫隙是泥土。 */
export const cobbleTexture = () => once('cobble', () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#3e372d'; c.fillRect(0, 0, w, h);
  const n = 14, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = (i + 0.5 + (rnd() - 0.5) * 0.3 + (j % 2) * 0.5) * s, cy = (j + 0.5 + (rnd() - 0.5) * 0.25) * s;
    const rx = s * (0.4 + rnd() * 0.12), ry = s * (0.33 + rnd() * 0.12), rot = rnd() * 3;
    const v = 78 + rnd() * 34, tint = 4 + (rnd() - 0.5) * 14;
    wrapXY(c, w, h, () => {
      const g = c.createRadialGradient(cx - rx * 0.3, cy - ry * 0.35, 1, cx, cy, rx * 1.1);
      g.addColorStop(0, `rgb(${v + 16 + tint | 0},${v + 14 | 0},${v + 10 - tint | 0})`);
      g.addColorStop(0.75, `rgb(${v + tint | 0},${v - 2 | 0},${v - 8 - tint | 0})`);
      g.addColorStop(1, `rgb(${v * 0.62 | 0},${v * 0.58 | 0},${v * 0.54 | 0})`);
      c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, rx, ry, rot, 0, 7); c.fill();
    });
  }
  for (let k = 0; k < 220; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,52,28' : '20,16,12'},${rnd() * 0.3})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, 7); c.fill(); }
}));

/** 窗：木框、十字窗櫺、暖光（中心亮、四角暗）、半拉的布簾剪影。 */
export const windowTexture = () => once('window', () => canvasTexture(128, 160, (c, w, h) => {
  const g = c.createRadialGradient(w * 0.5, h * 0.55, 6, w * 0.5, h * 0.5, w * 0.8);
  g.addColorStop(0, '#ffd89a'); g.addColorStop(0.55, '#e39a4a'); g.addColorStop(1, '#5a2e14');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(80,30,20,0.55)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(34, 0); c.quadraticCurveTo(26, 80, 38, h); c.lineTo(0, h); c.closePath(); c.fill();
  c.fillStyle = '#2a1d14';
  c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8); c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h);
  c.fillRect(w / 2 - 4, 0, 8, h); c.fillRect(0, h / 3 - 3, w, 6); c.fillRect(0, h * 2 / 3 - 3, w, 6);
  for (let k = 0; k < 30; k++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.06})`; c.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 10, 2); }
}, { repeat: false }));

/** 布告欄（左右兩半）：左＝鐵爪聯隊整齊的招募告示（紅色爪印徽記、表格）；右＝獨行者手寫的碎石路線、警告與補丁似的各色紙條。 */
export const noticeBoardTexture = () => once('notice', () => canvasTexture(1024, 448, (c, w, h) => {
  // 軟木底
  c.fillStyle = '#5b4632'; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 2500; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '30,20,12' : '150,120,90'},${rnd() * 0.25})`; c.fillRect(rnd() * w, rnd() * h, 2, 2); }
  const pin = (x, y, col = '#b8b2a6') => { c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.arc(x + 2, y + 2, 5, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); };
  const claw = (x, y, s, col) => { c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = s * 0.16; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x - s * 0.35 + k * s * 0.35, y - s * 0.5); c.quadraticCurveTo(x - s * 0.2 + k * s * 0.35, y, x - s * 0.3 + k * s * 0.35, y + s * 0.5); c.stroke(); } };
  // ---- 左半：聯隊告示（對齊的格子、同一種紙、同一個徽記）----
  c.font = `bold 26px ${FONT}`; c.textAlign = 'center';
  const L = [['鐵爪聯隊', '輪獵隊招募'], ['狼之原', '輪班表'], ['利齒', '統一收購'], ['隊形訓練', '圓陣・楔陣'], ['第二班', '缺盾手 2'], ['封原通告', '夜間禁行']];
  L.forEach(([a, b], i) => {
    const col = i % 3, row = (i / 3) | 0;
    const x = 30 + col * 158, y = 26 + row * 206, pw = 140, ph = 186;
    c.save(); c.translate(x + pw / 2, y + ph / 2); c.rotate((rnd() - 0.5) * 0.02); c.translate(-pw / 2, -ph / 2);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(5, 6, pw, ph);
    c.fillStyle = '#e2d6bb'; c.fillRect(0, 0, pw, ph);
    c.fillStyle = '#7d1c16'; c.fillRect(0, 0, pw, 14);
    claw(pw / 2, 52, 46, '#8e231b');
    c.fillStyle = '#2b211a'; c.font = `bold 21px ${FONT}`; c.fillText(a, pw / 2, 104); c.font = `17px ${FONT}`; c.fillText(b, pw / 2, 128);
    c.strokeStyle = 'rgba(40,30,20,0.55)'; c.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(16, 146 + k * 12); c.lineTo(pw - 16, 146 + k * 12); c.stroke(); }
    c.restore();
    pin(x + 70, y + 8, '#9a2a20');
  });
  // ---- 中線 ----
  c.fillStyle = '#2b2017'; c.fillRect(w / 2 - 9, 0, 18, h);
  // ---- 右半：獨行者紙條（大小、顏色、角度都不一樣）----
  const papers = ['#d8cfb4', '#c9bf9a', '#bfc6b4', '#d6c4a8', '#e0d8c6', '#b9ad8c', '#cdbb94'];
  const notes = [['碎石不會說謊', ''], ['北線', '溪→斷柱'], ['西坡', '下風繞'], ['小心', '拱門北側'], ['暴雨前', '回城'], ['東線', '已確認'], ['人狼斥候', '樹線埋伏'], ['湖線', '水能洗味'], ['', '']];
  for (let i = 0; i < 17; i++) {
    const pw = 70 + rnd() * 80, ph = 70 + rnd() * 90;
    const x = w / 2 + 18 + rnd() * (w / 2 - 36 - pw), y = 10 + rnd() * (h - 20 - ph);
    c.save(); c.translate(x + pw / 2, y + ph / 2); c.rotate((rnd() - 0.5) * 0.25); c.translate(-pw / 2, -ph / 2);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(4, 5, pw, ph);
    c.fillStyle = papers[i % papers.length]; c.fillRect(0, 0, pw, ph);
    if (i % 3 === 0) {
      // 手繪路線圖：碎石路虛線、溪、X 記號
      c.strokeStyle = '#5d6a78'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, ph * 0.7); c.quadraticCurveTo(pw * 0.5, ph * 0.5, pw - 4, ph * 0.75); c.stroke();
      c.strokeStyle = '#3b3029'; c.setLineDash([5, 4]); c.lineWidth = 2.5; c.beginPath(); c.moveTo(pw * 0.2, ph - 6); c.lineTo(pw * 0.35, ph * 0.45); c.lineTo(pw * 0.7, ph * 0.3); c.lineTo(pw * 0.8, 8); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#8e231b'; c.lineWidth = 3; const xx = pw * 0.62, yy = ph * 0.55; c.beginPath(); c.moveTo(xx - 6, yy - 6); c.lineTo(xx + 6, yy + 6); c.moveTo(xx + 6, yy - 6); c.lineTo(xx - 6, yy + 6); c.stroke();
    } else {
      const [a, b] = notes[i % notes.length];
      c.fillStyle = '#2e2620'; c.textAlign = 'left'; c.font = `${15 + (i % 3) * 2}px ${FONT}`;
      if (a) c.fillText(a, 8, 26); if (b) c.fillText(b, 8, 48);
      c.strokeStyle = 'rgba(40,30,25,0.6)'; c.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(8, 62 + k * 11); for (let s = 8; s < pw - 8; s += 8) c.lineTo(s, 62 + k * 11 + (rnd() - 0.5) * 2); c.stroke(); }
    }
    c.restore();
    pin(x + pw / 2, y + 6, ['#c8b36a', '#6b8fa8', '#b8b2a6'][i % 3]);
  }
  // 邊框陰影
  const g = c.createLinearGradient(0, 0, 0, 30); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, 30);
}, { repeat: false }));

/** 店招：木板上漆的圖示＋字（狼燈亭、鍛冶、道具、公會）。 */
export const signTexture = (kind) => once('sign-' + kind, () => canvasTexture(256, 128, (c, w, h) => {
  c.fillStyle = '#4a3624'; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 40; k++) { c.strokeStyle = `rgba(${rnd() < 0.5 ? '25,16,10' : '140,110,80'},${0.2 + rnd() * 0.3})`; c.lineWidth = 1; const y = rnd() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 3, w * 0.6, y - 3, w, y + 1); c.stroke(); }
  c.strokeStyle = '#2a1d12'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
  c.fillStyle = '#d9c9a2'; c.strokeStyle = '#d9c9a2'; c.lineWidth = 5; c.lineCap = 'round';
  const icon = { inn: () => { c.strokeRect(34, 36, 36, 50); c.beginPath(); c.moveTo(30, 36); c.lineTo(52, 20); c.lineTo(74, 36); c.stroke(); c.fillStyle = '#f0b450'; c.fillRect(42, 48, 20, 28); },
    smith: () => { c.fillRect(26, 58, 58, 14); c.fillRect(44, 72, 22, 18); c.beginPath(); c.moveTo(26, 58); c.lineTo(14, 62); c.lineTo(26, 66); c.fill(); c.fillRect(56, 24, 8, 30); c.fillRect(46, 20, 28, 10); },
    shop: () => { c.beginPath(); c.moveTo(52, 20); c.lineTo(76, 54); c.lineTo(52, 98); c.lineTo(28, 54); c.closePath(); c.fillStyle = '#7fd6a8'; c.fill(); c.stroke(); },
    guild: () => { for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(34 + k * 16, 24); c.quadraticCurveTo(44 + k * 16, 60, 38 + k * 16, 98); c.stroke(); } },
    hq: () => { c.fillStyle = '#7d1c16'; c.fillRect(26, 18, 54, 84); c.strokeStyle = '#b8bcc0'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(36 + k * 14, 30); c.quadraticCurveTo(44 + k * 14, 60, 39 + k * 14, 90); c.stroke(); } },
    armor: () => { c.beginPath(); c.moveTo(30, 26); c.lineTo(74, 26); c.lineTo(70, 70); c.lineTo(52, 98); c.lineTo(34, 70); c.closePath(); c.stroke(); c.fillRect(48, 36, 8, 46); },
    food: () => { c.beginPath(); c.arc(52, 70, 26, 0, Math.PI); c.stroke(); c.fillStyle = '#e07a3a'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(38 + k * 14, 62); c.quadraticCurveTo(30 + k * 14, 40, 42 + k * 14, 22); c.quadraticCurveTo(48 + k * 14, 44, 38 + k * 14, 62); c.fill(); } },
    bread: () => { c.beginPath(); c.ellipse(52, 64, 30, 18, 0, 0, 7); c.fillStyle = '#c88a48'; c.fill(); c.stroke(); for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(44 + k * 12, 54); c.lineTo(54 + k * 12, 72); c.stroke(); } },
    herb: () => { c.beginPath(); c.moveTo(52, 100); c.lineTo(52, 30); c.stroke(); c.fillStyle = '#7fbf6a'; for (const [y, s] of [[40, -1], [56, 1], [72, -1], [44, 1], [64, -1]]) { c.beginPath(); c.ellipse(52 + s * 14, y, 13, 6, s * 0.5, 0, 7); c.fill(); } },
    tailor: () => { c.beginPath(); c.arc(40, 80, 10, 0, 7); c.arc(66, 80, 10, 0, 7); c.stroke(); c.beginPath(); c.moveTo(44, 72); c.lineTo(70, 22); c.moveTo(62, 72); c.lineTo(36, 22); c.stroke(); },
    tannery: () => { c.beginPath(); c.moveTo(30, 30); c.lineTo(74, 30); c.lineTo(80, 60); c.lineTo(70, 96); c.lineTo(52, 86); c.lineTo(34, 96); c.lineTo(24, 60); c.closePath(); c.fillStyle = '#8a6a4a'; c.fill(); c.stroke(); },
    carpenter: () => { c.fillRect(28, 30, 14, 60); c.fillRect(28, 30, 44, 12); c.beginPath(); c.moveTo(60, 60); c.lineTo(86, 96); c.stroke(); },
    stable: () => { c.beginPath(); c.arc(52, 62, 28, Math.PI * 0.15, Math.PI * 0.85, true); c.lineWidth = 9; c.stroke(); c.lineWidth = 5; },
    bath: () => { c.fillRect(26, 70, 54, 8); for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(36 + k * 16, 64); c.bezierCurveTo(28 + k * 16, 50, 44 + k * 16, 40, 36 + k * 16, 24); c.stroke(); } },
    store: () => { c.strokeRect(28, 34, 48, 56); c.beginPath(); c.moveTo(28, 34); c.lineTo(76, 90); c.moveTo(76, 34); c.lineTo(28, 90); c.stroke(); } }[kind];
  icon && icon();
  c.fillStyle = '#e8dcbc'; c.font = `bold 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const label = { inn: '狼燈亭', smith: '鍛冶場', shop: '道具屋', guild: '聯絡所', hq: '鐵爪本部', armor: '黑鋼甲冑', food: '炭火亭', bread: '麵包坊', herb: '藥草舖', tailor: '裁縫屋', tannery: '鞣皮坊', carpenter: '木工坊', stable: '馬廄', bath: '浴場', store: '倉庫' }[kind];
  if (label.length > 3) c.font = `bold 32px ${FONT}`;
  c.fillText(label, 162, 66);
}, { repeat: false }));

/** 鐵爪聯隊垂旗：暗紅底、鐵灰三道爪、下緣燕尾。 */
export const guildBannerTexture = () => once('guildBanner', () => canvasTexture(128, 256, (c, w, h) => {
  c.fillStyle = '#5e1712'; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 600; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,200,180'},${rnd() * 0.07})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 6 + rnd() * 16); }
  c.fillStyle = '#a3863a'; c.fillRect(0, 0, w, 10); c.fillRect(8, 0, 4, h); c.fillRect(w - 12, 0, 4, h);
  c.strokeStyle = '#b8bcc0'; c.lineWidth = 11; c.lineCap = 'round';
  for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(36 + k * 28, 50); c.quadraticCurveTo(52 + k * 28, 110, 42 + k * 28, 170); c.stroke(); }
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, h - 40); c.lineTo(w, h); c.closePath(); c.fill();
  c.globalCompositeOperation = 'source-over';
}, { repeat: false }));

/** 陣形圖（葛雷桌上的布）：圓陣、楔陣、箭頭。 */
export const formationTexture = () => once('formation', () => canvasTexture(256, 160, (c, w, h) => {
  c.fillStyle = '#c9b994'; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 400; k++) { c.fillStyle = `rgba(80,60,40,${rnd() * 0.08})`; c.fillRect(rnd() * w, rnd() * h, 4, 1); }
  c.strokeStyle = '#3a2c22'; c.lineWidth = 2.5;
  c.beginPath(); c.arc(70, 80, 42, 0, 7); c.stroke();
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; c.fillStyle = '#7d1c16'; c.beginPath(); c.arc(70 + Math.cos(a) * 42, 80 + Math.sin(a) * 42, 6, 0, 7); c.fill(); }
  c.fillStyle = '#3a2c22'; c.beginPath(); c.arc(70, 80, 6, 0, 7); c.fill();
  for (let k = 0; k < 5; k++) { c.fillStyle = '#7d1c16'; c.beginPath(); c.arc(170 + Math.abs(k - 2) * 18, 40 + k * 20, 6, 0, 7); c.fill(); }
  c.beginPath(); c.moveTo(130, 140); c.lineTo(230, 140); c.lineTo(220, 132); c.moveTo(230, 140); c.lineTo(220, 148); c.stroke();
}, { repeat: false }));

/** 轉移門內面：漩渦光（additive）。 */
export function portalMaterial(uTime) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
        float sw = sin(a * 5.0 + r * 9.0 - uTime * 1.6) * 0.5 + 0.5;
        float ring = smoothstep(1.0, 0.86, r) * (0.35 + 0.65 * smoothstep(0.2, 1.0, r));
        float core = exp(-r * r * 3.0) * 0.5;
        vec3 col = mix(vec3(0.25, 0.55, 1.0), vec3(0.75, 0.95, 1.0), sw);
        gl_FragColor = vec4(col * (ring * (0.18 + 0.32 * sw) + core * 0.6) * 0.75, 1.0);
      }`
  });
}

/** 煙團：白色柔邊、內部有絮狀雜訊（精靈用，顏色由材質決定）。 */
export const puffTexture = () => once('puff', () => canvasTexture(128, 128, (c, w) => {
  for (let k = 0; k < 14; k++) {
    const x = 64 + (rnd() - 0.5) * 50, y = 64 + (rnd() - 0.5) * 50, r = 18 + rnd() * 26;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  }
  c.globalCompositeOperation = 'destination-in';
  const m = c.createRadialGradient(64, 64, 10, 64, 64, 62); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = m; c.fillRect(0, 0, w, w);
}, { repeat: false }));
