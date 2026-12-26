// 第 028 層在 The Seed 的外殼裡時，載入與每一格的負擔（main.js 只在網址有 ?shell= 時載入這支；直接打開這一層時一切照舊）：
//   step            分段蓋場景：一段蓋完讓畫面動一下、報進度，並把剛蓋好的東西先送去編著色器
//   bodies          人物的身體用離線算好的（tools/bake-npcs.mjs），不在手機上現算
//   thinGrass 等    草與地面切成一塊一塊，只畫看得到的；手機上遠處的草葉用簡單的形狀
//   createLamps     手機：場景裡十幾盞點光源，每格只有最有影響的幾盞真的算
//   thrift          手機：看不到的、小到看不見的不畫，沒有動的不重算位置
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
    /** 開場以後才出現的東西（其他玩家）：在背景編，編好才完成。 */
    one(o) {
      const tone = renderer.toneMapping;
      if (post) renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(target);
      const done = renderer.compileAsync(o, camera, scene);
      renderer.setRenderTarget(null); renderer.toneMapping = tone;
      return done.finally(() => target?.dispose());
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

const CELL = 30, FAR_GRASS = 120;                               // 公尺。手機：再遠的草葉不到一個畫素寬，不畫，看到的是地面的顏色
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
 * 回傳 (鏡頭位置, 是不是鳥瞰) => void，每格叫一次。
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
  return ({ x, z }, above = false) => { for (const { part, cx, cz } of parts) { const d = Math.max(0, Math.hypot(cx - x, cz - z) - CELL * 0.7); part.geometry = levels.find(([to]) => d < to)[1]; if (PHONE) part.visible = above || d < FAR_GRASS; } };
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

// ───────────────────────────────── 看不到的不畫、沒有動的不算

/** 手機的陰影：範圍（公尺）與貼圖邊長，和這一層的「流暢」相同（quality.js）。桌機是 45 與 2048。 */
export const SHADE = { range: 32, map: 1024 };
const SPECK = 3, MOTE = 0.12;                                  // 畫面上不到 3 個畫素的不畫；半徑不到 12 公分的不投影（陰影一格約 6 公分）
const COUNTERS = 30;                                           // 公尺：公會大廳裡的櫃檯，這麼遠就隔著牆

const CLUSTER = 64, WATCH = 40;                                // 一塊多大（公尺）；每格抽查幾個
/** 自己寫的著色器可能用到物件自己的座標，合起來就不一樣了；岩石與風化（paint.js 的 paintRock、weatherStone）用的是世界座標，可以。它們的法線沒有照不等比的縮放修正，所以只收等比的。 */
const ROCK = /^w?rock-/;
const even = ({ elements: e }) => { const [x, y, z] = [0, 4, 8].map((i) => Math.hypot(e[i], e[i + 1], e[i + 2])); return Math.abs(y / x - 1) < 1e-3 && Math.abs(z / x - 1) < 1e-3; };
/**
 * 不會動、同一種材質的合成一塊，一次畫完：柱子、圍欄、木箱原本一個一個交給顯示卡。頂點搬到世界座標，畫出來的一樣。
 * 只收直接放在場景上的：這一層會動的（門、寄物箱蓋、鐘、風標、採集點、動物、人）都掛在自己的群組底下，合進去的話，
 * 門打開了，舊的門板和影子還留著。萬一有漏的，原本的還在場景裡（移到鏡頭不看的圖層），每格抽查幾個：動了、藏起來了、換了樣子，
 * 就從那一塊拿掉，改回自己畫。回傳每格要叫一次的抽查。
 */
export function join(scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map(), at = new THREE.Vector3(), turned = new THREE.Matrix3(), all = [];
  const shown = (o) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === scene) return true; } return false; };
  scene.traverse((o) => {
    const { geometry: g, material: m } = o;
    if (o.parent !== scene || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.frustumCulled || o.renderOrder !== 0 || o.children.length || !o.layers.isEnabled(0) || !shown(o)) return;
    if (!m.isMeshStandardMaterial || m.transparent || Object.hasOwn(o, 'onBeforeRender') || o.customDepthMaterial) return;
    if (Object.hasOwn(m, 'onBeforeCompile') && !(ROCK.test(m.customProgramCacheKey()) && even(o.matrixWorld))) return;
    if (!g.isBufferGeometry || g.isInstancedBufferGeometry || Object.keys(g.morphAttributes).length || g.drawRange.count !== Infinity || o.matrixWorld.determinant() <= 0) return;
    const names = Object.keys(g.attributes).sort(); if (names.some((n) => !['position', 'normal', 'uv', 'color'].includes(n)) || !g.attributes.normal || g.attributes.position.count > 6000) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    at.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const key = [m.uuid, o.castShadow, o.receiveShadow, names.map((n) => n + g.attributes[n].itemSize), Math.floor(at.x / CLUSTER), Math.floor(at.z / CLUSTER)].join();
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sizes = Object.entries(list[0].geometry.attributes).map(([n, a]) => [n, a.itemSize]), many = (fn) => list.reduce((s, o) => s + fn(o.geometry), 0);
    const V = many((g) => g.attributes.position.count), I = many((g) => (g.index ?? g.attributes.position).count), out = {}, index = new Uint32Array(I), part = new THREE.BufferGeometry();
    for (const [n, k] of sizes) out[n] = new Float32Array(V * k);
    let v = 0, i = 0;
    const mesh = new THREE.Mesh(part, list[0].material);
    for (const o of list) {
      const { geometry: g, matrixWorld: W } = o, count = g.attributes.position.count, from = i;
      turned.getNormalMatrix(W);
      for (const [n, k] of sizes) {
        const a = g.attributes[n];
        for (let j = 0; j < count; j++) {
          if (n === 'position') at.fromBufferAttribute(a, j).applyMatrix4(W).toArray(out[n], (v + j) * 3);
          else if (n === 'normal') at.fromBufferAttribute(a, j).applyNormalMatrix(turned).toArray(out[n], (v + j) * 3);
          else for (let c = 0; c < k; c++) out[n][(v + j) * k + c] = a.getComponent(j, c);
        }
      }
      if (g.index) for (let j = 0; j < g.index.count; j++) index[i++] = v + g.index.getX(j); else for (let j = 0; j < count; j++) index[i++] = v + j;
      all.push({ o, part, from, count: i - from, W: W.clone(), g, m: o.material, looks: g.attributes.position.version, cast: o.castShadow });
      v += count; o.layers.set(AWAY);
    }
    for (const [n, k] of sizes) part.setAttribute(n, new THREE.BufferAttribute(out[n], k));
    part.setIndex(new THREE.BufferAttribute(index, 1));
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.matrixAutoUpdate = false; mesh.name = 'joined'; scene.add(mesh);
  }
  let next = 0;
  return () => {
    for (let n = Math.min(WATCH, all.length); n > 0; n--) {
      next = (next + 1) % all.length;
      const one = all[next], { o, part, from, count } = one;
      if (shown(o) && o.material === one.m && o.geometry === one.g && o.castShadow === one.cast && one.g.attributes.position.version === one.looks && o.matrixWorld.equals(one.W)) continue;
      part.index.array.fill(part.index.array[from], from, from + count); part.index.addUpdateRange(from, count); part.index.needsUpdate = true;      // 縮成一點：什麼都不畫
      o.layers.set(0); all[next] = all.at(-1); all.pop(); if (!all.length) return;
    }
  };
}

/**
 * 手機上一格的時間大半花在「一樣一樣交給顯示卡」與「重算每樣東西的位置」，不是畫素。場景有三千多個物件，每格動的不到一半。
 * 1. 會動的模型（狼、鹿）原本不論在哪裡都畫，因為骨頭會把網格帶出靜止時的範圍：改給一個夠大的範圍，在畫面外就不畫。
 * 2. 小到不滿一兩個畫素的不畫，太小的不投影。
 * 3. 不會動、同一種材質的合成一塊（join）。
 * 4. 位置、轉向、大小和上一格完全相同，上一層也沒有動的，不重算；整組藏起來的不走訪，出現時再算。
 */
export function thrift({ scene, camera, renderer, sun }) {
  const around = new Map(), counters = [];
  scene.traverse((o) => {
    if (o.isSkinnedMesh && !o.frustumCulled) {
      if (!around.has(o.geometry)) { o.computeBoundingSphere(); around.set(o.geometry, o.boundingSphere); }
      o.boundingSphere = around.get(o.geometry).clone(); o.boundingSphere.radius *= 1.8; o.frustumCulled = true;
    }
    if (o.name === 'tripo-guildCounter') { counters.push(o); o.traverse((m) => { m.castShadow = false; }); }      // 在屋裡，太陽照不到
  });

  const look = join(scene), shade = sun.shadow.getFrustum(), ball = new THREE.Sphere(), eye = new THREE.Vector3();
  let speck = 0;                                               // 一公尺外多大才有 SPECK 那麼多畫素（半徑）
  THREE.Frustum.prototype.intersectsObject = function (o) {
    const own = o.boundingSphere !== undefined ? o : o.geometry;
    if (own.boundingSphere === null) own.computeBoundingSphere();
    ball.copy(own.boundingSphere).applyMatrix4(o.matrixWorld);
    if (this === shade ? ball.radius < MOTE : ball.radius < speck * eye.distanceTo(ball.center)) return false;
    return this.intersectsSphere(ball);
  };

  const P = THREE.Object3D.prototype, { updateWorldMatrix } = P;
  P.updateMatrixWorld = function (force) {
    if (!this.visible && this.parent !== null) { this.under = undefined; return; }
    if (this.matrixAutoUpdate) {
      const { position: p, quaternion: q, scale: s } = this, w = this.was ??= new Float64Array(10).fill(NaN);
      if (w[0] !== p.x || w[1] !== p.y || w[2] !== p.z || w[3] !== q.x || w[4] !== q.y || w[5] !== q.z || w[6] !== q.w || w[7] !== s.x || w[8] !== s.y || w[9] !== s.z) {
        w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q.x; w[4] = q.y; w[5] = q.z; w[6] = q.w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
        this.updateMatrix();
      }
    }
    if (this.matrixWorldNeedsUpdate || force || this.under !== this.parent) {
      if (this.matrixWorldAutoUpdate) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
      this.matrixWorldNeedsUpdate = false; this.under = this.parent; force = true;
    }
    for (const child of this.children) child.updateMatrixWorld(force);
  };
  P.updateWorldMatrix = function (up, down) { updateWorldMatrix.call(this, up, down); this.under = undefined; };      // 從別的地方先算過：下一次照常重算

  /** 每格畫之前叫一次。 */
  return () => {
    eye.copy(camera.position); speck = SPECK / 2 * 2 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height;
    look();
    for (const o of counters) o.visible = o.position.distanceTo(eye) < COUNTERS;
  };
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
