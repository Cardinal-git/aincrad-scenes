// 把壓縮過的頂點和三角形解開。格式是公開規格 EXT_meshopt_compression（Khronos），這裡照規格用一般 JavaScript 寫，
// 不用 WebAssembly：參觀版的頁面不准執行 WebAssembly，舊一點的 iPhone 也一樣。
const VERTEX_BLOCK_BYTES = 0x2000;
const GROUP = 16;

function decodeVertices(into, count, stride, from) {
  if (from[0] !== 0xa0) throw new Error('人物檔的格式不對');
  const block = Math.min(256, Math.floor(VERTEX_BLOCK_BYTES / stride) & ~15);
  const deltas = new Uint8Array(block * stride);
  const last = from.slice(from.length - stride); // 第一個頂點的底，放在檔尾
  let at = 1;
  // 每 16 個一組，用 2 或 4 位元放得下就放；放不下的寫滿格記號，真的值接在後面
  const readGroup = (bits, to) => {
    const full = (1 << bits) - 1;
    const perByte = 8 / bits;
    const packed = at;
    at += GROUP / perByte;
    for (let i = 0; i < GROUP; i++) {
      const value = (from[packed + Math.floor(i / perByte)] >> (8 - bits - (i % perByte) * bits)) & full;
      deltas[to + i] = value === full ? from[at++] : value;
    }
  };
  for (let base = 0; base < count; base += block) {
    const here = Math.min(count - base, block);
    const groups = Math.ceil(here / GROUP);
    for (let byte = 0; byte < stride; byte++) {
      const modes = at;
      at += Math.ceil(groups / 4);
      for (let g = 0; g < groups; g++) {
        const mode = (from[modes + (g >> 2)] >> ((g & 3) << 1)) & 3;
        const to = byte * block + g * GROUP;
        if (mode === 0) deltas.fill(0, to, to + GROUP);
        else if (mode === 3) {
          deltas.set(from.subarray(at, at + GROUP), to);
          at += GROUP;
        } else readGroup(mode * 2, to);
      }
    }
    for (let i = 0; i < here; i++) {
      for (let byte = 0; byte < stride; byte++) {
        const delta = deltas[byte * block + i];
        last[byte] += (delta >>> 1) ^ -(delta & 1);
        into[(base + i) * stride + byte] = last[byte];
      }
    }
  }
}

const smallOrBig = (into, stride) =>
  stride === 2 ? new Uint16Array(into.buffer, into.byteOffset) : new Uint32Array(into.buffer, into.byteOffset);
const zigzag = value => (value >>> 1) ^ -(value & 1);

// 三角形：每個用一個位元組記「共用哪條邊、第三點是新的還是見過的」
function decodeTriangles(into, count, stride, from) {
  if (from[0] !== 0xe1) throw new Error('人物檔的格式不對');
  const out = smallOrBig(into, stride);
  const edges = new Uint32Array(32); // 16 條最近用過的邊
  const seen = new Uint32Array(16);
  let edgeAt = 0;
  let seenAt = 0;
  let next = 0;
  let last = 0;
  const triangles = count / 3;
  let at = 1 + triangles;
  const table = from.length - 16;
  const readLeb = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = from[at++];
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
    }
  };
  const readFar = () => (last = (last + zigzag(readLeb())) >>> 0);
  const keepEdge = (a, b) => {
    edges[edgeAt * 2] = a;
    edges[edgeAt * 2 + 1] = b;
    edgeAt = (edgeAt + 1) & 15;
  };
  const keep = v => {
    seen[seenAt] = v;
    seenAt = (seenAt + 1) & 15;
  };
  for (let t = 0; t < triangles; t++) {
    const code = from[1 + t];
    const edge = code >> 4;
    const third = code & 15;
    let a;
    let b;
    let c;
    if (edge < 15) {
      const e = (edgeAt - 1 - edge) & 15;
      a = edges[e * 2];
      b = edges[e * 2 + 1];
      if (third === 0) keep((c = next++));
      else if (third < 13) c = seen[(seenAt - 1 - third) & 15];
      else keep((c = third === 15 ? readFar() : (last = (last + (third === 13 ? -1 : 1)) >>> 0)));
      keepEdge(c, b);
      keepEdge(a, c);
    } else {
      const extra = third < 14 ? from[table + third] : from[at++];
      if (third >= 14 && extra === 0) next = 0;
      const second = extra >> 4;
      const final = extra & 15;
      a = third === 15 ? null : next++;
      b = second === 0 ? next++ : second < 15 ? seen[(seenAt - second) & 15] : null;
      c = final === 0 ? next++ : final < 15 ? seen[(seenAt - final) & 15] : null;
      a ??= readFar();
      b ??= readFar();
      c ??= readFar();
      keep(a);
      if (second === 0 || second === 15) keep(b);
      if (final === 0 || final === 15) keep(c);
      keepEdge(b, a);
      keepEdge(c, b);
      keepEdge(a, c);
    }
    out.set([a, b, c], t * 3);
  }
}

function decodeSequence(into, count, stride, from) {
  if (from[0] !== 0xd1) throw new Error('人物檔的格式不對');
  const out = smallOrBig(into, stride);
  const last = [0, 0];
  let at = 1;
  for (let i = 0; i < count; i++) {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = from[at++];
      value |= (byte & 127) << shift;
      if (byte < 128) break;
    }
    const which = value & 1;
    last[which] = (last[which] + zigzag(value >>> 1)) >>> 0;
    out[i] = last[which];
  }
}

// ---- 解開之後，有些數字還要還原
const FILTERS = {
  NONE() {},
  OCTAHEDRAL(into, count, stride) {
    const numbers = stride === 4 ? new Int8Array(into.buffer, into.byteOffset) : new Int16Array(into.buffer, into.byteOffset);
    const most = stride === 4 ? 127 : 32767;
    for (let i = 0; i < count * 4; i += 4) {
      const one = numbers[i + 2];
      let x = numbers[i] / one;
      let y = numbers[i + 1] / one;
      const z = 1 - Math.abs(x) - Math.abs(y);
      const back = Math.max(-z, 0);
      x -= x >= 0 ? back : -back;
      y -= y >= 0 ? back : -back;
      const k = most / Math.hypot(x, y, z);
      numbers[i] = Math.round(x * k);
      numbers[i + 1] = Math.round(y * k);
      numbers[i + 2] = Math.round(z * k);
    }
  },
  QUATERNION(into, count) {
    const numbers = new Int16Array(into.buffer, into.byteOffset);
    for (let i = 0; i < count * 4; i += 4) {
      const input = numbers[i + 3];
      const longest = input & 3;
      const s = Math.SQRT1_2 / (input | 3);
      const x = numbers[i] * s;
      const y = numbers[i + 1] * s;
      const z = numbers[i + 2] * s;
      const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      [x, y, z, w].forEach((value, k) => {
        numbers[i + ((longest + 1 + k) % 4)] = Math.round(value * 32767);
      });
    }
  },
  EXPONENTIAL(into, count, stride) {
    const raw = new Int32Array(into.buffer, into.byteOffset);
    const numbers = new Float32Array(into.buffer, into.byteOffset);
    for (let i = 0; i < (count * stride) / 4; i++) numbers[i] = 2 ** (raw[i] >> 24) * ((raw[i] << 8) >> 8);
  },
};
const DECODERS = { ATTRIBUTES: decodeVertices, TRIANGLES: decodeTriangles, INDICES: decodeSequence };

export function unpack(into, count, stride, from, mode, filter = 'NONE') {
  DECODERS[mode](into, count, stride, from);
  FILTERS[filter ?? 'NONE'](into, count, stride);
}
// GLTFLoader 認得的樣子
export const Unpacker = { supported: true, ready: Promise.resolve(), decodeGltfBuffer: unpack };
