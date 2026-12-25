// 第 028 層在 The Seed 的外殼裡時，載入與每一格的負擔（main.js 只在網址有 ?shell= 時載入這支；直接打開這一層時一切照舊）：
//   step            分段蓋場景：一段蓋完讓畫面動一下、報進度，並把剛蓋好的東西先送去編著色器
//   bodies          人物的身體用離線算好的（tools/bake-npcs.mjs），不在手機上現算
//   thinGrass 等    草與地面切成一塊一塊，只畫看得到的；手機上遠處的草葉用簡單的形狀
//   createLamps     手機：場景裡十幾盞點光源，每格只有最有影響的幾盞真的算
// 畫面的樣子不改：顏色、材質、草的位置與數量、燈的亮度都是原作的。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import * as THREE from '../../../vendor/three/build/three.module.js';
import { unpack } from './npc-bodies.js';
import { USE_TRIPO, loadGlb } from './tripo-models.js';

export const PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const box = document.getElementById('loading');
const nextFrame = () => new Promise((ok) => { const t = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(ok, 0); }); });

let told = () => {};
/** fn(0～1)：外殼的進門畫面也要知道進度。 */
export const onStep = (fn) => { told = fn; };
/** 進度 0～1；讓瀏覽器畫一次。 */
export async function step(k) {
  told(k);
  box.style.setProperty('--done', `${Math.round(k * 100)}%`);
  await nextFrame();
}

// ───────────────────────────────── 著色器

/**
 * 蓋好的東西先送去編：連結著色器的工作排進瀏覽器的 GPU 行程，主執行緒繼續蓋下一塊。燈的數量、霧、環境光是著色器的一部分，
 * 所以要在這些都定下來之後才開始送：fixed（手機，見 createLamps）是一塊一塊送，否則全部蓋好才送。target：場景實際畫進去的那種畫布（共用後製），直接畫在螢幕上時是 null。
 */
export function createWarmup({ renderer, scene, camera, post, fixed }) {
  const target = post ? new THREE.WebGLRenderTarget(2, 2, { samples: 4 }) : null, gl = renderer.getContext();
  const sent = new WeakSet();
  return {
    send(last = false) {
      if ((!fixed && !last) || gl.isContextLost()) return;       // （切到別的 App 時系統可能收回 WebGL：不等，拿回來之後 three 會自己重編）
      const before = renderer.getRenderTarget(), tone = renderer.toneMapping;
      if (post) renderer.toneMapping = THREE.NoToneMapping;     // 後製在算圖時會關掉它
      renderer.setRenderTarget(target);
      if (!fixed) renderer.compile(scene, camera);
      else for (const o of [...scene.children]) if (!sent.has(o) && o.name !== 'AincradSky') { sent.add(o); renderer.compile(o, camera, scene); }      // （共用天空自己會排）
      renderer.setRenderTarget(before); renderer.toneMapping = tone;
      gl.flush();
    },
    /** 等到排進去的都編完（不擋主執行緒），最多等 most 毫秒。 */
    async done(most = 15000) {
      const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); gl.flush();
      while (s && !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t0 < most) await new Promise((ok) => setTimeout(ok, 30));
      if (s) gl.deleteSync(s);
      target?.dispose();
    }
  };
}

// ───────────────────────────────── 層主的模型（tripo-models.js）

const MODELS = ['blood-wolf-rigged', 'alpha-wolf-rigged', 'red-deer-rigged', 'notice-board', 'guild-counter', 'fang-monument'];
/** 這些模型在蓋場景時就開始下載，到了才換上去。先等它們到，換好的樣子才趕得上一起編著色器；一個下載失敗不影響別的（那裡會沿用原本的樣子）。 */
export const models = async () => { if (USE_TRIPO) await Promise.allSettled(MODELS.map((n) => loadGlb(`./models/${n}.glb`))); await nextFrame(); };

// ───────────────────────────────── 人物的身體

const BODIES_MS = 30000;                                       // 下載最多等這麼久
/** 讀 models/npc-bodies.bin，回傳 (指紋) => BufferGeometry | null。讀不到、太久、內容不對，都回傳 null：整批照原本現算。 */
export async function bodies(url = new URL('./models/npc-bodies.bin', import.meta.url).href, most = BODIES_MS) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(most) });
    if (!r.ok) throw new Error(String(r.status));
    const all = unpack(await r.arrayBuffer()), made = new Map();
    return (key) => {
      if (!made.has(key)) made.set(key, all.has(key) ? body(all.get(key)) : null);
      return made.get(key);
    };
  } catch (err) { console.warn('[f028] 讀不到烘好的人物，改為現場計算', err); return null; }
}
function body({ position, normal, color, kind, index }) {
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['aKind', kind, 1]]) g.setAttribute(name, new THREE.BufferAttribute(a, n));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

// ───────────────────────────────── 草與地面

const CELL = 30;                                               // 公尺
/** 一叢草葉（world.js 的三片葉）少幾段的樣子：外形、寬度、彎度照原本的公式。 */
function blades(segs) {
  const BH = 0.72, out = [];
  for (let b = 0; b < 3; b++) {
    const a = b * Math.PI / 3 + 0.3, ca = Math.cos(a), sa = Math.sin(a), ox = (b - 1) * 0.07, oz = ((b * 7) % 3 - 1) * 0.06;
    const P = (w, y, bend) => [ox + ca * w - sa * bend, y, oz + sa * w + ca * bend];
    for (let s = 0; s < segs; s++) {
      const k0 = s / segs, k1 = (s + 1) / segs, w0 = 0.055 * (1 - k0), w1 = 0.055 * (1 - k1), b0 = k0 ** 2 * 0.16, b1 = k1 ** 2 * 0.16;
      const p00 = P(-w0, k0 * BH, b0), p01 = P(w0, k0 * BH, b0), p10 = P(-w1, k1 * BH, b1), p11 = P(w1, k1 * BH, b1);
      out.push(...p00, ...p01, ...p10); if (w1 > 0) out.push(...p01, ...p11, ...p10);
    }
  }
  const g = new THREE.BufferGeometry(), n = new Float32Array(out.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}
/**
 * 一大片草 → 一格一格，看不到的格子不畫。每一株的位置、大小、顏色都不變。手機：18 公尺外兩段、45 公尺外一段（一片一個三角形）。
 * 回傳 (鏡頭位置) => void，每格叫一次。
 */
export function thinGrass(scene, im) {
  const near = im.geometry, levels = PHONE ? [[18, near], [45, blades(2)], [Infinity, blades(1)]] : [[Infinity, near]];
  const cells = new Map(), M = im.instanceMatrix.array, C = im.instanceColor.array;
  for (let i = 0; i < im.count; i++) { const k = `${Math.floor(M[i * 16 + 12] / CELL)},${Math.floor(M[i * 16 + 14] / CELL)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  const parts = [];
  for (const [key, list] of cells) {
    const part = new THREE.InstancedMesh(near, im.material, 0);
    const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3); let lo = Infinity, hi = -Infinity;
    list.forEach((i, k) => { m.set(M.subarray(i * 16, i * 16 + 16), k * 16); c.set(C.subarray(i * 3, i * 3 + 3), k * 3); lo = Math.min(lo, M[i * 16 + 13]); hi = Math.max(hi, M[i * 16 + 13]); });
    part.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16); part.instanceColor = new THREE.InstancedBufferAttribute(c, 3); part.count = list.length;
    const [cx, cz] = key.split(',').map((x) => (Number(x) + 0.5) * CELL);
    part.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (lo + hi) / 2 + 0.5, cz), Math.hypot(CELL / 2 * Math.SQRT2, (hi - lo) / 2 + 1.5));      // 風吹會往旁邊倒：多留一點
    part.receiveShadow = im.receiveShadow; part.matrixAutoUpdate = false; scene.add(part); parts.push({ part, cx, cz });
  }
  scene.remove(im); im.dispose();
  return ({ x, z }) => { for (const { part, cx, cz } of parts) { const d = Math.max(0, Math.hypot(cx - x, cz - z) - CELL * 0.7); part.geometry = levels.find(([to]) => d < to)[1]; } };
}
/** 一整塊地面 → 一格一格（同一份頂點，各自的索引），看不到的不畫。 */
export function cutGround(scene, ground, size = 45) {
  const g = ground.geometry, P = g.attributes.position, I = g.index.array, cells = new Map();
  for (let i = 0; i < I.length; i += 3) { const k = `${Math.floor(P.getX(I[i]) / size)},${Math.floor(P.getZ(I[i]) / size)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(I[i], I[i + 1], I[i + 2]); }
  const at = new THREE.Vector3(), all = new THREE.Box3();
  for (const list of cells.values()) {
    const part = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) part.setAttribute(name, a);
    part.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1));
    all.makeEmpty(); for (const i of list) all.expandByPoint(at.fromBufferAttribute(P, i));
    part.boundingBox = all.clone(); part.boundingSphere = all.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, ground.material);
    m.castShadow = ground.castShadow; m.receiveShadow = ground.receiveShadow; m.position.copy(ground.position); m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m);
  }
  scene.remove(ground);
}

// ───────────────────────────────── 點光源

const LAMPS = 4, AWAY = 31;                                    // AWAY：鏡頭不看的圖層。原本的燈還在，亮滅照舊，只是不直接拿去算
/**
 * 每個畫素都要把場景裡的每一盞燈算一遍，連照不到的也算。改成固定四盞「代表」，每格換成對玩家附近影響最大的那幾盞的樣子。
 * 盞數不變，著色器就不用重編。adopt(燈)：之後才加的也收進來。代表燈標了 userData.stand：整批關燈的地方（進洞）要略過它們。
 */
export function createLamps(scene) {
  const all = new Set(), at = new THREE.Vector3(), used = Array.from({ length: LAMPS }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.userData.stand = true; scene.add(l); return { l, of: null, k: 0 }; });
  const mine = new Set(used.map((u) => u.l));
  const adopt = (o) => { if (o.isPointLight && !mine.has(o)) { all.add(o); o.layers.set(AWAY); } };
  const lit = (o) => { if (!(o.intensity > 0.01)) return false; for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };
  return {
    adopt,
    gather() { scene.traverse(adopt); },
    update(x, y, z, dt) {
      const rank = [];
      for (const o of all) { if (!lit(o)) continue; at.setFromMatrixPosition(o.matrixWorld); const d = Math.hypot(at.x - x, at.y - y, at.z - z), r = o.distance || 30; rank.push([o.intensity * Math.min(1, (r / Math.max(d, 1)) ** 2) * (d > r + 45 ? 0 : 1), o]); }
      const want = new Set(rank.filter(([s]) => s > 0.02).sort((a, b) => b[0] - a[0]).slice(0, LAMPS).map(([, o]) => o));
      for (const u of used) if (u.of && want.has(u.of)) want.delete(u.of); else if (u.of) u.out = true;
      for (const u of used) {
        if (u.of && !u.out) u.k = Math.min(1, u.k + dt * 4); else if (u.of) { u.k -= dt * 6; if (u.k <= 0) { u.of = null; u.k = 0; } }       // 換人時淡出、淡入，不會一下子跳
        if (!u.of) { u.out = false; const [next] = want; if (next) { want.delete(next); u.of = next; } }
        const { l, of } = u;
        if (!of) { l.intensity = 0; continue; }
        l.position.setFromMatrixPosition(of.matrixWorld); l.color.copy(of.color); l.distance = of.distance; l.decay = of.decay; l.intensity = lit(of) ? of.intensity * u.k : 0; u.out = false;
      }
    }
  };
}
