// 讀 models/npc-bodies.bin（tools/bake-npcs.mjs 產生，格式也在那裡）：檔案 → 每個網格的頂點與索引。只有外殼裡會用到（seed-lite.js）。
// 檔案是下載來的，每一筆都先驗過才用：總和、各欄的範圍、長度剛好用完、索引都指得到頂點。有一點不對就丟例外，由呼叫的人整批改成現算。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

export const VERSION = 3;
const MOST = 400000;                                           // 一個網格最多幾個頂點（現在最大的不到 1 萬）
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);

/** FNV-1a，32 位元。 */
export function sum(bytes) { let h = 2166136261; for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return h >>> 0; }

const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const wrong = (what) => { throw new Error(`npc-bodies.bin：${what}`); };

/** ArrayBuffer → Map(指紋 → { position, normal, color, kind, index })。 */
export function unpack(buf) {
  if (buf.byteLength < 10) wrong('太短');
  const view = new DataView(buf), n = view.getUint32(0, true);
  if (!whole(n, 2, buf.byteLength - 8)) wrong('標頭長度');
  if (view.getUint32(4, true) !== sum(new Uint8Array(buf, 8))) wrong('內容和總和不符');       // 標頭與資料都算在內
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), data = new Uint8Array(buf, 8 + n);
  if (head?.v !== VERSION || !Array.isArray(head.meshes) || !head.meshes.length) wrong(`版本 ${head?.v}`);
  let at = 0;
  const out = new Map();
  for (const m of head.meshes) {
    if (typeof m?.key !== 'string' || out.has(m.key) || m.at !== at || !whole(m.n, 1, data.length - at) || !whole(m.v, 3, MOST) || !whole(m.i, 3, MOST * 6) || m.i % 3
      || !Array.isArray(m.min) || m.min.length !== 3 || !m.min.every((x) => Number.isFinite(x) && Math.abs(x) < 4) || !(m.ext > 0 && m.ext < 4)) wrong(`第 ${out.size} 筆`);
    out.set(m.key, one(data.subarray(at, at + m.n), m));
    at += m.n;
  }
  if (at !== data.length) wrong('長度');
  return out;
}

function one(b, { v, i: count, min, ext }) {
  const need = v * 15;                                         // 位置 9、法線 2、顏色 3、材質 1；後面是索引
  if (b.length < need + count) wrong('網格不完整');
  const position = new Float32Array(v * 3), normal = new Float32Array(v * 3), color = new Float32Array(v * 3), kind = new Float32Array(v), index = v > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let p = 0;
  for (let a = 0, k = 0; a < 3; a++) for (let i = 0, last = 0; i < v; i++, k++) {
    const d = b[p + k] | b[p + v * 3 + k] << 8 | b[p + v * 6 + k] << 16;
    last += (d >>> 1) ^ -(d & 1);
    if (last < 0 || last > 65535) wrong('位置');
    position[i * 3 + a] = min[a] + last / 65535 * ext;
  }
  p += v * 9;
  for (let i = 0, x = 0, y = 0; i < v; i++) {
    x = (x + b[p + i]) & 255; y = (y + b[p + v + i]) & 255;
    let X = (x - 128) / 127, Y = (y - 128) / 127; const Z = 1 - Math.abs(X) - Math.abs(Y), t = Math.max(-Z, 0);
    X += X >= 0 ? -t : t; Y += Y >= 0 ? -t : t;
    const l = Math.hypot(X, Y, Z) || 1; normal[i * 3] = X / l; normal[i * 3 + 1] = Y / l; normal[i * 3 + 2] = Z / l;
  }
  p += v * 2;
  for (let a = 0; a < 3; a++, p += v) for (let i = 0, c = 0; i < v; i++) { c = (c + b[p + i]) & 255; color[i * 3 + a] = LINEAR[c]; }
  for (let i = 0; i < v; i++) kind[i] = b[p + i];
  p += v;
  for (let i = 0, top = 0; i < count; i++) {
    let d = 0, s = 0, c;
    do { if (p >= b.length || s > 28) wrong('索引'); c = b[p++]; d |= (c & 127) << s; s += 7; } while (c & 128);
    const k = top - d;
    if (k < 0 || k >= v) wrong('索引');
    index[i] = k; if (d === 0) top++;
  }
  if (p !== b.length) wrong('多出來的資料');
  return { position, normal, color, kind, index };
}
