// 第 028 層「狼之原」機制原型：主程式（渲染、第三人稱操作、戰鬥、嗅跡／風向／暴風雨循環、HUD、聲景）。
// AI-assisted（Claude），human_curator: @clktease。
// 共用模組一律以相對路徑 import，不複製進本樓層資料夾（CONTRIBUTING.md 3D Demo 紅線第 4 條）。
import { LANG, LANG_NAME } from './i18n.js';
import { LOW, Q, bindBudget } from './quality.js';
import { createBudget } from '../floor-001/frame-budget.js?v=1';
import { createPace } from '../../shared/frame-pace/frame-pace.js';
import * as THREE from '../../../vendor/three/build/three.module.js';
import { RGBELoader } from '../../../vendor/three/examples/jsm/loaders/RGBELoader.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';
import { AincradSky, loadStarData, loadPreset, detectQuality } from '../../shared/sky/sky-render.js';
import { loadSmartGlb } from '../floor-001/glb-rig-loader.js';
import {
  DESIGN, CHOSEN, DIR_ZH, scentRate, stepScent, scentLevel, windFromVector, bearingOf,
  buildStormSchedule, stormPhaseAt, windAt, windForSlot, isUpwind, bleedScent, mulberry32,
  CRAFT, rollDrops, missingFor
} from './scent-rules.js';
import { loadCraft, saveCraft, craftStash, buildGatherPoints, decorateSword, stripHtml, craftPanelHtml } from './craft.js';
import { createNpcs } from './npcs.js';
import { Sculpt } from './npc-body.js';
import { createBossFight, BOSS_FLAGS } from './boss.js';
import { HALL, ENTRY, hallCollide, buildTrailhead } from './boss-hall.js';
import { buildWorld, heightAt, surfaceAt, waterLevelAt, MAP_HALF, CAMP, GOAL, ROAD, STREAM, MARKERS, OUTCROPS, TOWN, inTown, FOREST, TRAIL, KILN, POND, GLADE, CAVE, POIS, OLD_TREE, SHRINE, CABINS, forestK } from './world.js';
import { buildForest } from './forest.js';
import { createAnimals } from './animals.js';
import { buildCave } from './cave.js';
import { buildPOI, TRADES } from './poi.js';
import { buildForestFolk } from './forest-folk.js';
import { buildBridges } from './bridges.js';
import { createPacks } from './wolves.js';
import { createCombatFx } from './combat.js';
import { buildScenery, buildRain } from './scenery.js';
import { buildSky, buildBackdrop, buildProps, SUN_DIR } from './art.js';
import { createMenu } from './menu.js?v=20261225t';   // ?v＝改版時換掉，避免瀏覽器拿到舊的選單
import { createInn, loadSave } from './inn.js';
import { createHQ } from './hq.js';
import { createShops } from './shops.js';
import { dressAlly } from './ally-gear.js';
import { SHOP, gearCut } from './scent-rules.js';
import { commitTransfer, commitBarter, commitWear, loadHere, restSave, restMessage, wouldLose, STASH_FAIL } from './save-store.js';
import { buildGrassland, LANDMARKS } from './grassland.js';
import { createQuests } from './quests.js';
import { createVoice } from './voice.js';
// 技能清單／快捷欄：第 1 層共用模組（與 town-ui.js 相同 URL，才是同一份模組實例）
import { mountBar, lessons, readSlot, highlight } from '../floor-001/palette.js?v=1';

const SHARED = {
  linkStartLogin: '../../shared/link-start-login.js',
  pbrBase: '../floor-001/textures/pbr/',
  skyHdr: '../floor-001/textures/pbr/aincrad_sky_1k.hdr'
};
const QS = new URLSearchParams(location.search);
// boss.html 與 index.html 共用這支程式：Boss 頁（body[data-page=boss]）不建狼之原與黑岩關，只建狼王的大廳
const BOSS_PAGE = document.body.dataset.page === 'boss';
let SHELL = null;                                     // 外殼頁的來源；換頁時要帶著（inShell）。要真的在外殼的框裡，直接打開帶著 ?shell= 的網址不算（和 seed-boot.js 相同）
try { if (window.parent !== window) SHELL = new URL(QS.get('shell')).origin; } catch { /* 沒有外殼 */ }
if (SHELL === 'null') SHELL = null;
// 主要用手指操作（手機、平板）：左手浮動搖桿、右手技能鈕（touch.js）。有滑鼠的都不載入
const FINGERS = matchMedia('(hover: none) and (pointer: coarse)').matches && QS.get('record') !== 'tour';
const inShell = (url) => { const more = [SHELL && `shell=${encodeURIComponent(SHELL)}`, QS.has('soundlog') && 'soundlog='].filter(Boolean).join('&'); return more ? `${url}${url.includes('?') ? '&' : '?'}${more}` : url; };
if (SHELL) {                                          // 框裡沒有觀測塔可以回；這一層自己的頁帶著 shell，其他連結（授權、音樂目錄）只留文字，授權的網址寫出來
  document.body.classList.add('in-shell');
  document.getElementById('sao-seo-backlink')?.remove();
  for (const a of document.querySelectorAll('a[href]')) {
    const to = a.getAttribute('href');
    if (/^\.\/[\w-]+\.html/.test(to)) { a.setAttribute('href', inShell(to)); continue; }
    if (/^https:/.test(to) && a.closest('#info')) a.append(` ${to}`);
    a.removeAttribute('href');
  }
}
// 在外殼裡：分段蓋場景、人物用烘好的身體、草與地面切塊（seed-lite.js）。直接打開這一頁時是 null，下面照原本的順序一次蓋完
// 先接上外殼（seed-link.js 的 connect），再做任何要等的事：外殼在這一頁載入後 10 秒聽不到就當作壞了，蓋場景要比這久
let seedLink = null, shellPort = null;
const HERE = SHELL ? loadHere() : null;                // 畫面中斷時記下的（here）
if (HERE?.boss && !BOSS_PAGE) { gotoBoss(HERE.boss); await new Promise(() => {}); }      // 外殼重新載入的是主頁：還沒開始蓋就回 Boss 頁，那一場從頭打
if (SHELL && QS.get('record') !== 'tour') try { seedLink = await import('./seed-link.js'); shellPort = seedLink.connect({ game: !BOSS_PAGE }); } catch (err) {      // 這支下載失敗：照樣可以單機玩，外殼會說沒有接上
  console.warn('[f028] seed-link 載入失敗，維持單機模式', err); seedLink = null; document.body.classList.remove('pocket');
}
const soundLog = QS.has('soundlog') ? (await import('../../shared/sound-log/sound-log.js')).startSoundLog() : null;      // 查聲音為什麼斷。平常不載入
const lite = SHELL ? await import('./seed-lite.js') : null;
const during = (p) => (shellPort?.during ? shellPort.during(p) : p);      // 外殼裡：正在等一樣有期限的東西（seed-link.js）
if (lite && shellPort) lite.onStep((k) => shellPort.progress(Math.min(0.98, k)));
const TOUR_ON = QS.get('record') === 'tour';          // 導覽錄影模式（tour.js；平常不載入）
let tour = null;
if (TOUR_ON) document.body.classList.add('rec', ...(BOSS_PAGE ? [] : ['clean']));   // Boss 頁留著 Boss 血條與隊伍
// Boss 頁只放用得到的介面元素；找不到的 id 回傳一個不在畫面上的空元素（canvas，連 getContext 都能呼叫），寫入無害
const NO_EL = document.createElement('canvas');
const $ = (id) => document.getElementById(id) || NO_EL;

// ---------------- 渲染器、場景、相機 ----------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight, false);   // 畫布 CSS 由 style.css 撐滿視窗；渲染解析度（像素比）由下方第 1 層的 createBudget 管：自動／精細／流暢
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
const POCKET = !!lite?.PHONE && !BOSS_PAGE;                 // 外殼裡的手機：陰影小一點、省一點（seed-lite.js）
renderer.shadowMap.type = LOW || POCKET ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
const HALF_SHADOW = LOW || POCKET;                          // 外殼裡的手機也隔一格更新陰影
renderer.shadowMap.autoUpdate = !HALF_SHADOW;
let shadowTick = 0;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
// 北境高原的金色時段：背光方向是清透的天藍霧、迎著西斜的太陽偏暖杏色；霧色依視線與太陽的夾角在兩者之間，
// 並跟天穹地平線同色（指數霧，參考第 41 層），遠景自然溶進天空
const CLEAR_FOG = new THREE.Color(0x86a6d6), WARM_FOG = new THREE.Color(0xdcb48c), STORM_FOG = new THREE.Color(0x445462);
const FOG_CLEAR = 0.0031, FOG_HALL = 0.011, FOG_COLD = Math.sqrt(3) / 90;   // FOG_COLD：外殼裡的冷霧，看得到 90 公尺左右
const FOREST_FOG = new THREE.Color(0x3a4a3a), FOREST_SCENT = 1.5;
scene.fog = new THREE.FogExp2(CLEAR_FOG.clone(), FOG_CLEAR);
scene.background = CLEAR_FOG.clone();

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, Q.far);
const fitFov = () => { camera.fov = camera.aspect < 1 ? 76 : 60; };
fitFov(); camera.updateProjectionMatrix();
// 畫質（quality.js，沿用第 1 層三檔）：解析度交給第 1 層 frame-budget.js；流暢另外不跑後製、陰影 1024、視距 420 m 等
const budget = createBudget(renderer, (w, h) => { camera.aspect = w / h; fitFov(); camera.updateProjectionMatrix(); });
bindBudget(budget);
const pipeline = Q.post ? createAincradCinemaPipeline(renderer, camera) : null; // 不支援 WebGL2 時回傳 null → 直接 renderer.render
// 色調映射由共用管線的合成 pass 負責（它算圖時會關掉 renderer 的 toneMapping）；只有退回直接算圖時才用 ACES
if (!pipeline) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; }

const NOON = new THREE.Color(0xffd2a0), STORM_LIGHT = new THREE.Color(0xd9e0ff); // 金色時段暖光約 3600K / 暴風雨 7200K
const sun = new THREE.DirectionalLight(NOON.clone(), 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(POCKET ? lite.SHADE.map : Q.shadowMap, POCKET ? lite.SHADE.map : Q.shadowMap);
Object.assign(sun.shadow.camera, { left: -Q.shadowRange, right: Q.shadowRange, top: Q.shadowRange, bottom: -Q.shadowRange, near: 1, far: 220 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xc4dcff, 0x9a7d5a, 1.15);   // 天空清藍補光、地面暖褐反光（參考第 41 層 1.13）
scene.add(hemi);

let skyTex = null;
const skyHdr = new Promise((ok) => new RGBELoader().load(SHARED.skyHdr, (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  skyTex = hdr;
  scene.environment = hdr;
  scene.environmentIntensity = 0.4;
  ok();
}, undefined, (err) => { console.error(err); ok(); }));
// 外殼裡：燈的盞數與環境光先定下來，之後蓋好一塊就先送一塊去編著色器
const lamps = lite?.PHONE && !BOSS_PAGE ? lite.createLamps(scene) : null;
const warm = lite && !BOSS_PAGE ? lite.createWarmup({ renderer, scene, camera, post: !!pipeline, fixed: !!lamps }) : null;
const SKY_TIER = warm ? detectQuality(renderer) : 'auto';   // 天空的畫質要問顯示卡是哪一種。著色器排進去之後才問，會等到全部編完才有答案（第一次玩的手機要三、四秒），所以先問好
const built = async (k) => { lamps?.gather(); warm.send(); await lite.step(k); };
if (warm) await lite.step(0.12);

const uHallTime = { value: 0 };                      // 大廳與登山口火盆的時間（每幀更新）
// Boss 頁用的空殼：介面與 update 呼叫照常，但不產生任何網格
const NOOP = { update() {} };
const world = BOSS_PAGE
  ? { colliders: [], boxes: [], markers: [], strikePoints: [], town: null, update() {}, showStrikeWarning() {}, showBolt() {} }
  : buildWorld(scene, { pbrBase: SHARED.pbrBase, maxAniso: renderer.capabilities.getMaxAnisotropy() });
let sweepGrass = null;                                // 外殼裡：每格換遠近的草葉
if (warm) { sweepGrass = lite.thinGrass(scene, world.grass); lite.cutGround(scene, world.terrain); await during(Promise.race([skyHdr, new Promise((ok) => setTimeout(ok, 8000))])); await built(0.42); }
const scenery = BOSS_PAGE ? NOOP : buildScenery(scene, { colliders: world.colliders });
// 第四階段：東側「針葉人狼森林」的林相變化、地標，與森林／草原的動物
const uForestTime = { value: 0 };
const forest = BOSS_PAGE ? { snagTops: [], birches: [], update() {} } : buildForest(scene, { colliders: world.colliders, uTime: uForestTime });
if (warm) await built(0.52);
const animals = BOSS_PAGE ? { list: [], update() {}, inArc: () => [], targets: () => [], damage: () => 'hit' } : createAnimals(scene, {
  snagTops: forest.snagTops, birches: forest.birches,
  hooks: {
    hurtPlayer: (b) => {                              // 野豬衝撞：狼咬的 1.6 倍，往衝撞方向撞開
      if (P.iframe <= 0) { player.kbx += Math.sin(b.heading) * 9; player.kbz += Math.cos(b.heading) * 9; }
      hurtPlayer(Math.round(CHOSEN.wolfBite * 1.6), null, '野豬衝撞');
    },
    onBoarWarn: (b) => { if (S.simT - (S.boarWarnT || -99) > 20) { S.boarWarnT = S.simT; toast('野豬在刨地噴氣——退開，牠要衝過來了（空白鍵閃避）', 'danger'); } }
  }
});
// 天空：全塔共用天空（docs/shared/sky/，RFC #305）跟塔鐘走——現實時間（JST）、四季、真實月相、星空與流星。
// 星表載入前（或瀏覽器不支援 WebGL2 時）先用 art.js 的舊天穹墊底；接上後舊天穹隱藏。
// 開發預覽：?h=21 從今天 21:00 開始走、?date=2026-12-24 換日期、?skyq=low 指定天空畫質、?sky=legacy 改回舊天穹（效能對照）。
const legacySky = buildSky(scene);
const skyClock = new AincradClock();
if (QS.has('date')) { const [y, m, d] = QS.get('date').split('-').map(Number); if (y && m && d) skyClock.setDate(y, m, d); }
if (QS.has('h') && Number.isFinite(Number(QS.get('h')))) skyClock.setHours(Number(QS.get('h')));
if (!skyClock.following) skyClock.setSpeed(1);
// 在外殼裡，天色與 NPC 的作息跟伺服器的世界時間走（seed-link.js 收到後調這個鐘），和狀態列說的一樣；還沒收到之前先用中午。
// 直接打開這一頁、或網址指定了 ?h=／?date=，都照上面。
const WORLD_TIME = !!SHELL && !QS.has('h') && !QS.has('date');
if (WORLD_TIME) { skyClock.setHours(12); skyClock.setSpeed(0); }
let sky = null;
const SKY_BASE = { cov: 0.42, den: 0.9, exp: 1.0 };
if (renderer.capabilities.isWebGL2 && QS.get('sky') !== 'legacy') {
  Promise.all([loadStarData(), loadPreset('./floor-028.json')]).then(([, preset]) => {
    sky = new AincradSky({ renderer, scene, camera, preset, quality: QS.get('skyq') || SKY_TIER });
    Object.assign(SKY_BASE, { cov: sky.preset.clouds.coverage, den: sky.preset.clouds.density, exp: sky.preset.atmosphere.exposure });
    legacySky.dome.visible = false;
  }).catch((e) => console.warn('[f028] 共用天空載入失敗，沿用舊天穹', e));
}
if (warm) await built(0.58);
if (!BOSS_PAGE) buildBackdrop(scene);
const props = BOSS_PAGE ? NOOP : buildProps(scene, { colliders: world.colliders, stoneMat: world.stoneMat });
// 狼之原的灌木、岩堆、羽扇豆與四個小地標（獵人營地、翻倒的貨車、狼穴、指路石）
const grassland = BOSS_PAGE ? NOOP : buildGrassland(scene, { colliders: world.colliders });
// 黑岩山道登山口（北側崖壁缺口、碎石路盡頭）：走近按 E → Boss 說明卡 → 前往 boss.html
const trailhead = BOSS_PAGE ? null : buildTrailhead(scene, heightAt, { uTime: uHallTime });
if (trailhead) world.colliders.push(...trailhead.colliders);
// 黑岩關五位 NPC：走近出現提示，E 對話（再按 E 下一句），走開就結束
let npcShown = '';
const fKey = (words) => (SHELL && matchMedia('(hover: none) and (pointer: coarse)').matches ? '' : words);      // 外殼裡的手機沒有 F：旁邊有鈕（seed-craft.js）
let seed = null;   // The Seed 的外殼（seed-link.js）：嵌在外殼頁裡（網址有 ?shell=）才載入，否則一直是 null
const inInn = (x, z) => { const i = world.town.inn, [a, b] = i.toLocal(x, z); return Math.abs(a) < i.ix && Math.abs(b) < i.iz; };
if (warm) { await built(0.66); Sculpt.baked = await during(lite.bodies()); }
const npcs = BOSS_PAGE ? { list: [], update() {}, tryTalk: () => false, arrange() {}, hold() {} } : createNpcs(scene, {
  stay: !!SHELL,
  ...(SHELL ? { apart: (x, z) => inInn(x, z) !== inInn(player.x, player.z) } : {}),
  town: world.town, heightAt, colliders: world.colliders, boxes: world.boxes, bounds: TOWN,
  hooks: { onTalk: (npc) => { quests.emit('talk:' + npc.key); seed?.talked(); } },
  onUI: (near, talking, text) => {
    if (seed?.onNpc(near, talking)) {                // 外殼裡的五位：提示與對話都在外殼
      if (npcShown.startsWith('T')) voice.stop();
      if (npcShown) { npcShown = ''; $('npcPrompt').hidden = $('npcTalk').hidden = true; }
      return;
    }
    const key = talking ? 'T' + talking.key + talking.line : near ? 'P' + near.key : '';
    if (key === npcShown) return;
    // 說話的聲音：換到新的一句就唸；對話結束就停
    if (talking && key.startsWith('T')) voice.say(text, talking.info.voice); else if (npcShown.startsWith('T')) voice.stop();
    npcShown = key;
    const pr = document.getElementById('npcPrompt'), tk = document.getElementById('npcTalk');
    pr.hidden = !(near && !talking);
    if (near && !talking) pr.innerHTML = `<kbd>E</kbd> 交談・<b>${near.info.name}</b><span>${near.info.role}</span>${fKey(near.key === 'torg' ? '　<kbd>F</kbd> 訂製' : near.key === 'otto' ? '　<kbd>F</kbd> 點餐' : near.key === 'vera' ? '　<kbd>F</kbd> 換防具' : '')}`;
    tk.hidden = !talking;
    if (talking) tk.innerHTML = `<div class="who"><b>${talking.info.name}</b><span>${talking.info.role}</span></div><p>${text}</p><div class="hint">${fKey(talking.key === 'torg' ? '<kbd>F</kbd> 訂製「逆鬃」・' : talking.key === 'otto' ? '<kbd>F</kbd> 點餐・' : talking.key === 'vera' ? '<kbd>F</kbd> 換防具・' : '')}<kbd>E</kbd> 下一句・走開結束</div>`;
  }
});
// NPC 會走動：碰撞圓由 npcs.js 每幀更新位置（回家進門時半徑歸零）
for (const n of npcs.list) world.colliders.push(n.col);
// 素材與托爾格訂製劍「逆鬃」（floors/floor-028/items/；數值在 scent-rules.js 的 CRAFT）
const CR = loadCraft();
const WPN = CRAFT.weapon;
const armed = () => CR.crafted && CR.equipped;
const gathers = BOSS_PAGE ? [] : buildGatherPoints(scene, { heightAt, colliders: world.colliders, outcrops: OUTCROPS, rand: mulberry32(2828) });
const G = { near: null, act: null, t: 0, shown: '' };
// 第五階段：東北角的「狼王舊巢」洞穴（cave.js）。洞內是地圖外另一處空間，洞口按 E 進出；礦脈的兩三處鐵礦併進採集點
if (warm) await built(0.74);
const cave = BOSS_PAGE ? null : buildCave(scene, { colliders: world.colliders, uTime: uForestTime });
if (cave) gathers.push(...cave.gathers);
const inCave = () => !!cave?.inside;
/** 城牆外的安全帶（狼群不循跡、追到這裡就回巢）。 */
const inTownSafe = (x, z) => x > TOWN.x0 - CHOSEN.townSafeM && x < TOWN.x1 + CHOSEN.townSafeM && z > TOWN.z0 - CHOSEN.townSafeM;
// 第六階段：草原地標（poi.js）——第一守望者像、旅商驛站、半倒的瞭望塔、牧羊人小屋與走失的小羊
const bridgesBuilt = BOSS_PAGE ? null : buildBridges(scene, { colliders: world.colliders });   // 溪上的三座橋（bridges.js）
const poi = BOSS_PAGE ? null : buildPOI(scene, { colliders: world.colliders, boxes: world.boxes, uTime: uForestTime });
// 森林裡的小木屋與住民（forest-folk.js）：樵夫埃納爾、獵人希爾德、避雨小屋
const folk = BOSS_PAGE ? null : buildForestFolk(scene, { colliders: world.colliders, boxes: world.boxes });
const rain = BOSS_PAGE ? NOOP : buildRain(scene, world);
if (warm) await built(0.82);
let craftOpen = false;
// 旅店「狼燈亭」（B1）：門、床（休息＝存檔＋回滿 HP）、寄物箱、布告板；走近出現 #actPrompt，按 E 互動
const SAVE = BOSS_PAGE || QS.has('fresh') ? null : loadSave();
// 任務追蹤（quests.js）：進度跟著旅店的床一起記錄
const quests = createQuests({
  saved: (HERE ?? SAVE)?.quest,      // 外殼裡畫面中斷過：從中斷的那一刻接下去
  onDone: (q) => { toast(`✔ 任務完成：${q.title}`, 'good'); tone({ freq: 660, type: 'triangle', dur: 0.25, gain: 0.08 }); tone({ freq: 990, type: 'triangle', dur: 0.4, gain: 0.07, delay: 0.12 }); },
  onStep: (q, s) => { toast(`任務・${q.title}：${typeof s.text === 'function' ? '收集素材' : s.text}`); tone({ freq: 740, type: 'triangle', dur: 0.18, gain: 0.05 }); }
});
if (poi && (quests.done('lamb') || quests.step('lamb') >= 3)) poi.setLamb('home');
// NPC 說話的聲音（voice.js）：Web Speech API 的中文語音；沒有中文語音就用短促的說話音
const voice = createVoice({ localOnly: SHELL !== null, isMuted: () => audio.muted, tone: (o) => tone(o) });
function stormForecast() {
  if (S.stormPhase === 'storm') return '暴風雨中。鐘響過了，今晚誰都別出城。';
  if (S.stormPhase === 'warning') return '黑旗已升，鐘在響。還在城外的人，現在就回來。';
  if (S.world) return '黑旗升起、三聲鐘響，就回城。看旗子，不要看天。';      // 外殼：跟世界的天氣走，沒有預報
  const next = storms.find((s) => s.start > S.weatherT + 1);
  return next ? `下一場暴風雨約在 ${fmtClock((next.start - S.weatherT) / S.speed)} 後。黑旗升起、三聲鐘響，就回城。看旗子，不要看天。` : '近期無暴風雨。看旗子，不要看天。';
}
function matText() {
  const miss = missingFor(CR.inv);
  return Object.keys(CRAFT.recipe).map((k) => `${CRAFT.materials[k].short} ${Math.min(CR.inv[k] || 0, CRAFT.recipe[k])}/${CRAFT.recipe[k]}`).join('・') + (Object.keys(miss).length ? '' : '（齊了）');
}
function doorSfx(k) {
  if (k === 'open') { noiseBurst({ type: 'bandpass', freq: 1100, q: 4, dur: 0.55, gain: 0.05, to: 520 }); tone({ freq: 190, type: 'sawtooth', dur: 0.45, gain: 0.025, filter: 900, glide: [[130, 0.45]] }); }
  else { tone({ freq: 95, type: 'sine', dur: 0.32, gain: 0.16, glide: [[48, 0.28]] }); noiseBurst({ type: 'lowpass', freq: 520, dur: 0.22, gain: 0.1 }); }
}
const inn = BOSS_PAGE || !world.town?.inn ? null : createInn(world.town.inn, {
  mats: CRAFT.materials,
  getInv: () => CR.inv,
  stash: craftStash(),
  transfer: (dir, k, n) => {
    const r = commitTransfer(CR, craftStash(), dir, k, n);
    if (r.ok) refreshCraft(); else if (r.reason === 'write') toast(STASH_FAIL, 'warn');
    return r;
  },
  boardExtra: stormForecast,
  onOpen: (kind) => { S.blocked = true; keys.clear(); G.act = null; if (kind === 'board') quests.emit('board'); },
  onClose: () => { S.blocked = false; keys.clear(); },
  sfx: doorSfx
});
// 鐵爪聯隊本部（hq.js）：兩層樓、門、討伐公告板（任務「鐵爪聯隊的討伐令」）、二樓公會長辦公室的桌子／地圖／獎盃
const hq = BOSS_PAGE || !world.town?.hq ? null : createHQ(world.town.hq, {
  bounty: () => ({ step: quests.step('bounty'), kills: quests.count('bounty'), need: 3, done: quests.done('bounty') }),
  onOpen: (kind) => { S.blocked = true; keys.clear(); G.act = null; if (kind === 'board') quests.emit('hqboard'); },
  onClose: () => { S.blocked = false; keys.clear(); },
  sfx: doorSfx
});
// 黑岩關的店（shops.js，第三階段）：炭火亭點餐、黑鋼甲冑以物易物換防具、麵包坊與藥草舖的窗口
const BUFF = { mint: 0, salve: 0 };                       // 餐點效果的剩餘秒數（薄荷茶：嗅跡累積變慢；止血草膏：失血不加嗅跡）
const buffText = () => [BUFF.mint > 0 ? `薄荷茶 ${fmtClock(BUFF.mint)}` : '', BUFF.salve > 0 ? `止血草膏 ${fmtClock(BUFF.salve)}` : ''].filter(Boolean);
function eatMeal(id) {
  const m = SHOP.meals[id]; if (!m) return '';
  if (m.cost) {
    const inv = { ...CR.inv };
    for (const [k, n] of Object.entries(m.cost)) { if ((inv[k] || 0) < n) return '素材不夠。'; inv[k] -= n; }
    if (!saveCraft({ ...CR, inv })) { toast(STASH_FAIL, 'warn'); return '存檔寫入失敗，素材沒有扣。'; }
    Object.assign(CR.inv, inv); refreshCraft();
  }
  const y = heightAt(player.x, player.z), bits = [];
  if (m.heal && P.hp > 0) { const a = Math.min(P.maxHp - P.hp, Math.round(P.maxHp * m.heal)); P.hp += a; if (a > 0) fx.number(player.x, y + 2.1, player.z, '+' + a, 'heal'); bits.push(a > 0 ? `HP +${a}` : 'HP 本來就是滿的'); }
  if (m.scent) { S.scent = THREE.MathUtils.clamp(S.scent + m.scent, 0, DESIGN.scentMax); fx.number(player.x, y + 2.4, player.z, `嗅跡 ${m.scent > 0 ? '+' : '−'}${Math.abs(m.scent)}`, 'scent'); bits.push(`嗅跡 ${m.scent > 0 ? '+' : '−'}${Math.abs(m.scent)}`); }
  if (m.mult) { BUFF.mint = m.durS; bits.push(`${m.durS / 60} 分鐘內嗅跡累積變慢`); }
  if (m.noBleed) { BUFF.salve = m.durS; bits.push(`${m.durS / 60} 分鐘內失血不加嗅跡`); }
  tone({ freq: 520, type: 'triangle', dur: 0.12, gain: 0.05 }); tone({ freq: 780, type: 'triangle', dur: 0.16, gain: 0.04, delay: 0.08 });
  return `${m.name}：${bits.join('・') || '吃飽了'}。`;
}
// 防具穿在玩家模型的骨頭上（ally-gear.js，和守層戰的隊友同一套外掛件）；換穿時先拆掉上一次掛的
const PLAYER_H = 1.74;
function wearGear() {
  const res = player.rig; if (!res?.bones) return;
  const bones = Object.values(res.bones).filter(Boolean);
  for (const b of bones) for (const c of [...b.children]) if (c.userData.gear) { b.remove(c); c.traverse((m) => m.geometry?.dispose()); }
  const look = {};
  for (const k of CR.gear?.worn || []) Object.assign(look, SHOP.gear[k].look);
  if (!Object.keys(look).length) return;
  const before = new Map(bones.map((b) => [b, new Set(b.children)]));
  dressAlly(res, PLAYER_H, { ...look, ...(look.pauldrons ? { pauldrons: 'light' } : {}) });
  for (const b of bones) for (const c of b.children) if (!before.get(b).has(c)) c.userData.gear = true;
}
const shops = BOSS_PAGE || !world.town?.shops ? null : createShops(world.town, {
  mats: CRAFT.materials,
  getInv: () => CR.inv,
  gear: () => CR.gear || { owned: [], worn: [] },
  barter: (id) => {
    const r = commitBarter(CR, craftStash(), id);
    if (r.ok) { refreshCraft(); wearGear(); tone({ freq: 330, type: 'square', dur: 0.08, gain: 0.05 }); tone({ freq: 660, type: 'triangle', dur: 0.3, gain: 0.06, delay: 0.1 }); return `薇拉把${SHOP.gear[id].name}遞給你，幫你扣好了。「別讓狼咬在同一個地方兩次。」`; }
    if (r.reason === 'write') { toast(STASH_FAIL, 'warn'); return '存檔寫入失敗，素材沒有扣。可以再試一次。'; }
    return r.reason === 'short' ? '素材不夠。' : '';
  },
  wear: (id, on) => {
    const r = commitWear(CR, craftStash(), id, on);
    if (r.ok) { wearGear(); return `${on ? '穿上' : '脫下'}了${SHOP.gear[id].name}。`; }
    if (r.reason === 'write') toast(STASH_FAIL, 'warn');
    return '';
  },
  eat: eatMeal,
  buffs: buffText,
  onOpen: () => { S.blocked = true; keys.clear(); G.act = null; },
  onClose: () => { S.blocked = false; keys.clear(); },
  sfx: doorSfx
});
const roomPanel = () => inn?.panel || hq?.panel || shops?.panel || caveUI.note;
let innShown = '';
// ---- 洞穴：進出（淡出淡入）、手記 ----
const caveUI = { note: false, busy: false, shown: '' };
const caveFade = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .35s;z-index:40'; document.body.appendChild(d); return d; })();
function caveLights(on) {   // 洞內關掉地面上的點光（城裡的燈、炭窯），省下每個像素的光源迴圈。代表燈（seed-lite.js）留著：它們改去照洞裡的燈
  scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !o.userData.stand && !isCaveObj(o)) { if (!on) o.userData.caveOff = o.visible; o.visible = on ? (o.userData.caveOff ?? true) : false; } });
}
const isCaveObj = (o) => { for (let p = o; p; p = p.parent) if (p === cave.root) return true; return false; };
function caveGo(enter) {
  if (caveUI.busy) return;
  caveUI.busy = true; keys.clear(); G.act = null; caveFade.style.opacity = '1';
  setTimeout(() => {
    if (enter) {
      caveLights(false); cave.setInside(true);
      const e = cave.entryPoint; player.x = e.x; player.z = e.z; player.heading = e.heading;
      toast('狼王舊巢——洞裡比外面冷。手提燈點起來了（走回入口的天光按 E 出洞）');
    } else {
      cave.setInside(false); caveLights(true);
      player.x = cave.mouthOut.x - 1; player.z = cave.mouthOut.z; player.heading = -Math.PI / 2;
    }
    player.kbx = player.kbz = 0; P.atk = null; highlight(null);
    cam.yaw = player.heading + Math.PI; cam.pitch = 0.18;
    const py = heightAt(player.x, player.z);
    camera.position.set(player.x + Math.sin(cam.yaw) * 4, py + 2.6, player.z + Math.cos(cam.yaw) * 4);
    S.trail.length = 0;
    setTimeout(() => { caveFade.style.opacity = '0'; caveUI.busy = false; }, 120);
  }, 380);
}
function openCaveNote() {
  caveUI.note = true; S.blocked = true; keys.clear(); G.act = null;
  $('innCard').innerHTML = `<h2>調查隊的手記<span class="badge">狼王舊巢・最深處</span></h2>
    <p class="note">（皮背包旁攤開的幾頁紙，邊角被潮氣泡軟了。字很小、很工整。）</p>
    <p>第七次下來。從洞口數起，往下三十一步到岔路；左邊有水聲，右邊的牆會發藍光——是黑岩鋼。</p>
    <p>巢是空的，至少空了兩年。乾草爛成黑泥，骨頭被老鼠啃過，沒有新的毛。</p>
    <p>可是東牆上那四道爪痕是新的。比我的手掌還寬，深到看得見石頭裡面的顏色。</p>
    <p>不是普通的狼。牠回來過，在這裡站了一會兒，然後又走了。</p>
    <p><b>朔牙回來過。</b>牠還記得這裡。</p>
    <p class="note" style="text-align:right">——鐵爪聯隊・斥候（簽名被水暈開了）</p>
    <div class="inn-row"><button id="innClose">合上手記（E）</button></div>`;
  $('innPanel').classList.add('show');
  $('innClose').onclick = () => closeCaveNote();
  quests.emit('cavenote');
}
function closeCaveNote() { if (!caveUI.note) return; caveUI.note = false; S.blocked = false; $('innPanel').classList.remove('show'); }
// ---- 草原地標：銘牌、佩爾的以物易物、歐林 ----
function openCard(html) {
  caveUI.note = true; S.blocked = true; keys.clear(); G.act = null;
  $('innCard').innerHTML = html + '<div class="inn-row"><button id="innClose">離開（E）</button></div>';
  $('innPanel').classList.add('show');
  $('innClose').onclick = () => closeCaveNote();
}
const matName = (o) => Object.entries(o).map(([k, n]) => `${CRAFT.materials[k].name} ×${n}`).join('、');
function pellCard(msg = '') {
  const first = !quests.met('pell');
  openCard(`<h2>旅商佩爾<span class="badge">旅商驛站・以物易物</span></h2>
    <p class="note">${first ? '「旅商佩爾，從第二十層一路做生意上來。不收 Col——狼皮、狼牙、樹脂、鐵，以物易物，公道。」' : '「又見面了。看看今天要換什麼？」'}</p>
    ${TRADES.map((t) => { const ok = Object.entries(t.give).every(([k, n]) => (CR.inv[k] || 0) >= n); return `<div class="inn-row trade-row"><span>${matName(t.give)} → <b>${matName(t.get)}</b><br><small>${t.note}</small></span><button data-trade="${t.id}" ${ok ? '' : 'disabled'}>交換</button></div>`; }).join('')}
    <p class="note">背包：${Object.keys(CRAFT.materials).map((k) => `${CRAFT.materials[k].name} ${CR.inv[k] || 0}`).join('・')}</p>
    ${msg ? `<p><b>${msg}</b></p>` : ''}`);
  quests.emit('talk:pell'); seed?.talked();
  document.querySelectorAll('[data-trade]').forEach((b) => { b.onclick = () => pellCard(doTrade(b.dataset.trade)); });
}
function doTrade(id) {
  const t = TRADES.find((x) => x.id === id); if (!t) return '';
  const inv = { ...CR.inv };
  for (const [k, n] of Object.entries(t.give)) { if ((inv[k] || 0) < n) return '素材不夠。'; inv[k] -= n; }
  for (const [k, n] of Object.entries(t.get)) inv[k] = (inv[k] || 0) + n;
  if (!saveCraft({ ...CR, inv })) { toast(STASH_FAIL, 'warn'); return '存檔寫入失敗，沒有交換。'; }
  Object.assign(CR.inv, inv); refreshCraft();
  tone({ freq: 620, type: 'triangle', dur: 0.12, gain: 0.05 }); tone({ freq: 930, type: 'triangle', dur: 0.16, gain: 0.04, delay: 0.08 });
  quests.emit('trade');
  return `換到了：${matName(t.get)}。「成交。」`;
}
function statueCard() {
  openCard(`<h2>第一守望者・哈爾瓦德<span class="badge">台座銘牌</span></h2>
    <p>第 28 層開放後的第十一天，狼群第一次出巢。</p>
    <p>哈爾瓦德在這裡的石堆上點了一盞燈，守了三夜，讓城外的人循著燈光回到黑岩關。</p>
    <p>第三夜過後，燈還亮著，他沒有回來。</p>
    <p>他的同伴們成立了「守望隊」——也就是後來的鐵爪聯隊。聯隊徽章上的鐵爪，是那盞燈的提把。</p>
    <p class="note" style="text-align:center"><b>燈不熄，人會回來。</b></p>
    <p class="note">（台座前有新換的蠟燭，花圈還沒乾。）</p>`);
  quests.emit('statue');
}
function orinCard() {
  const st = quests.step('lamb'), done = quests.done('lamb');
  let say;
  if (!quests.done('watch') && !done && st === 0) say = '「旅人？……城門外那尊石像看過了嗎？在這片原野上走，先認識守望者。」';
  else if (st === 0) say = '「我叫歐林，羊是我的命。昨晚狼群在西邊嚎，最小的那隻嚇得跑出圈——應該躲在西坡斷柱的南邊。牠認得人，你走近牠就會跟你走。拜託了。」';
  else if (st === 1) say = '「西坡斷柱南邊。小心西側窪地那群狼，別讓牠們聞到你。」';
  else if (st === 2) say = '「帶牠從靠小屋那側的門進圈，其他羊會照顧牠。」';
  else if (st === 3) say = '「回來了！……好孩子。」（他蹲下摸了摸小羊）「上個月咬死我兩頭羊的狼，皮我留著——拿去，你比我用得上。」';
  else say = '「羊都在。天黑前我會數一次，每天都數。」';
  const reward = st === 3;
  openCard(`<h2>牧羊人歐林<span class="badge">牧羊人小屋</span></h2><p>${say}</p>`);
  quests.emit('talk:orin'); seed?.talked();
  if (reward) gainMats({ hide: 2 }, player.x, heightAt(player.x, player.z), player.z);
}
const FOLK = {
  einar: { name: '樵夫埃納爾', badge: '樵夫小屋', voice: { pitch: 0.8, rate: 0.95, blip: 200 },
    first: '「喲，迷路了？」（他把斧頭插回墩上）「我是埃納爾，砍這片林子的。炭窯那邊燒的木頭，都是我砍的。」',
    night: '「晚上別在林子裡亂走。燈籠我會點到天亮，看到亮光就往這邊來。」',
    storm: '「暴風雨？往東那間避雨小屋去，門不鎖。狼也怕雷，這種時候反而安靜。」',
    lines: ['「我只砍枯的、倒的，還有擋路的。活的樹記得狼走過的路，砍了牠們就換路，換了路我就不知道牠們從哪來。」',
      '「松鼠會把松果藏在我的柴堆裡。我不趕牠們——冬天柴堆底下最熱鬧。」',
      '「黑旗升起的時候，林子裡聽不到鐘。我看松鴉——牠們一飛走，我就收工。」',
      '「往東那間空屋是避雨小屋，誰都可以進去。門不鎖，柴自己添。」'] },
  hilde: { name: '獵人希爾德', badge: '獵人小屋', voice: { pitch: 1.1, rate: 1.0, blip: 360, female: true },
    first: '「噓——」（她示意你放低聲音）「兔子剛從那邊過去。我是希爾德，在這裡打獵。放心，我不獵狼。」',
    night: '「夜裡貓頭鷹比我更會打獵。你也早點回城吧。」',
    storm: '「下這種雨，獵物都躲起來了，我也是。等雨停——雨停那一刻狼會出巢，到時候別在林子裡。」',
    lines: ['「狼皮我不碰，那是鐵爪聯隊的生意。我只打野豬和兔子，皮給薇拉，肉給奧托。」',
      '「走路要讓風吹在臉上。風從背後來，林子裡每一隻耳朵都知道你來了。」',
      '「洞口那邊的狼腳印，最近又多了。大的那個……我不追。」',
      '「白樺樹下多半有松鼠。牠們吵起來，就是有東西靠近——有時候是你，有時候不是。」'] }
};
const folkTalk = { einar: -1, hilde: -1 };
function folkCard(k) {
  const f = FOLK[k];
  let say;
  if (folkTalk[k] < 0) say = f.first;
  else if (S.stormPhase === 'storm') say = f.storm;
  else if (DAY.night > 0.6 && folkTalk[k] % 2 === 0) say = f.night;
  else say = f.lines[folkTalk[k] % f.lines.length];
  folkTalk[k]++;
  openCard(`<h2>${f.name}<span class="badge">${f.badge}</span></h2><p>${say}</p>`);
  voice.say(say, f.voice); seed?.talked();
}
function poiAct() {
  if (!player.active || P.hp <= 0 || inCave()) return false;
  const fk = folk?.nearest(player.x, player.z);
  if (fk) { folkCard(fk); return true; }
  if (!poi) return false;
  const k = poi.nearest(player.x, player.z);
  if (k === 'statue') { statueCard(); return true; }
  if (k === 'pell') { pellCard(); return true; }
  if (k === 'orin') { orinCard(); return true; }
  return false;
}
const POI_PROMPT = { einar: '<kbd>E</kbd> 說話・<b>樵夫埃納爾</b>', hilde: '<kbd>E</kbd> 說話・<b>獵人希爾德</b>', statue: '<kbd>E</kbd> 讀銘牌・<b>第一守望者</b>', pell: '<kbd>E</kbd> 交易・<b>旅商佩爾</b><span>以物易物</span>', orin: '<kbd>E</kbd> 說話・<b>牧羊人歐林</b>' };
function caveAct() {
  if (poiAct()) return true;
  if (!cave || !player.active || P.hp <= 0 || caveUI.busy) return false;
  if (!inCave() && cave.nearMouth(player.x, player.z)) { caveGo(true); return true; }
  if (cave.nearExit(player.x, player.z)) { caveGo(false); return true; }
  if (cave.nearNote(player.x, player.z)) { openCaveNote(); return true; }
  return false;
}
function updateCavePrompt() {
  if (!cave) return;
  const free = player.active && view.mode === 'walk' && !roomPanel() && !S.blocked && !caveUI.busy;
  const pk = free && !inCave() ? (folk?.nearest(player.x, player.z) || poi?.nearest(player.x, player.z) || null) : null;
  const k = !free ? '' : pk ? 'poi' + pk : !inCave() && cave.nearMouth(player.x, player.z) ? 'in' : cave.nearExit(player.x, player.z) ? 'out' : cave.nearNote(player.x, player.z) ? 'note' : '';
  if (k === caveUI.shown) return;
  if (!k && !caveUI.shown) return;
  caveUI.shown = k;
  const el = $('actPrompt');
  if (!k) { el.hidden = true; innShown = null; return; }
  el.hidden = false; innShown = 'cave' + k;
  el.innerHTML = pk ? POI_PROMPT[pk] : k === 'in' ? '<kbd>E</kbd> 進洞・<b>狼王舊巢</b><span>往下約三十步到岔路</span>' : k === 'out' ? '<kbd>E</kbd> 出洞・回到森林' : '<kbd>E</kbd> 讀調查隊的手記';
}
function innAct() {
  if (caveAct()) return true;
  if (!inn || !player.active || P.hp <= 0) return false;
  const hk = hq?.nearest(player.x, player.z);
  if (hk) { if (hk === 'door') hq.toggleDoor(player.x, player.z); else hq.open(hk); innShown = null; return true; }
  const sk = shops?.nearest(player.x, player.z);
  if (sk) { shops.act(sk, player.x, player.z); innShown = null; return true; }
  const k = inn.nearest(player.x, player.z);
  if (!k) return false;
  if (k === 'door') inn.toggleDoor(player.x, player.z);
  else if (k === 'bed') innRest();
  else inn.open(k);
  innShown = null;
  return true;
}
/** 外殼：門、布告板這些 E 做得到的事，是不是比旁邊的人近。提示寫哪個，E 就做哪個（原作一律先做這些，提示卻只寫人）。 */
function actCloser() {
  const hk = hq?.nearest(player.x, player.z), sk = !hk && shops?.nearest(player.x, player.z), k = !hk && !sk && inn?.nearest(player.x, player.z);
  const p = hk ? world.town.hq.points[hk].p : sk ? sk.s.points[sk.key].p : k ? world.town.inn.points[k].p : null;
  if (!p) return false;
  const y = heightAt(player.x, player.z);
  const near = Math.min(...npcs.list.filter((n) => !n.mv.hidden && Math.abs(n.n.group.position.y - y) < 2.5 && inInn(n.n.group.position.x, n.n.group.position.z) === inInn(player.x, player.z)).map((n) => Math.hypot(n.n.group.position.x - player.x, n.n.group.position.z - player.z)));
  return Math.hypot(p.x - player.x, p.z - player.z) < near;
}
const talkFirst = () => !!SHELL && (!$('npcPrompt').hidden || !$('npcTalk').hidden || !!seed?.beside) && !actCloser();
function updateInnPrompt() {
  if (caveUI.shown) return;                        // 洞口／洞內的提示優先
  const free = player.active && view.mode === 'walk' && !roomPanel() && !S.blocked;
  const hk = free && hq ? hq.nearest(player.x, player.z) : null;
  const sk = !hk && free && shops ? shops.nearest(player.x, player.z) : null;
  const k = !hk && !sk && free ? inn.nearest(player.x, player.z) : null;
  const act = !!SHELL && !seed?.pocket && actCloser();
  document.body.classList.toggle('act-first', act);
  const busy = ((!$('npcPrompt').hidden || seed?.beside) && !seed?.pocket && !act) || !$('npcTalk').hidden || !!seed?.talking;   // 外殼的手機：沒有 E，兩個提示都要點得到
  const key = busy ? '' : hk ? 'hq' + hk + (hk === 'door' ? hq.doorOpen : '') : sk ? 'shop' + sk.s.id + sk.key + (sk.key === 'door' ? sk.s.D.want : '') : k ? k + (k === 'door' ? inn.doorOpen : '') : '';
  if (key === innShown) return;
  innShown = key;
  const el = $('actPrompt'); el.hidden = !key;
  if (key) el.innerHTML = hk ? hq.promptHtml(hk) : sk ? shops.promptHtml(sk) : inn.promptHtml(k);
}
/** 在旅店床邊醒來：站到床邊、面向布告板，相機直接就位（不從門外飛進來）。 */
function wakeAtInn() {
  const w = world.town.inn.wake;
  player.x = w.p.x; player.z = w.p.z; player.heading = w.ry; cam.yaw = w.ry + Math.PI; cam.pitch = 0.18;
  if (w.level && world.town.inn.storey) world.town.inn.storey.level = w.level;     // 床在二樓：先定好樓層，地板高度才對
  inn.update(0, 0, player.x, player.z); S.indoorK = 1;
  updateCamera(1);
}
/** 真的打起來了：打中或被咬，或狼群合圍到 30 公尺內。 */
const fighting = () => player.active && (inCombat() || packs.packs.some((p) => p.mode === 'hunt' && Math.hypot(packs.centroid(p)[0] - player.x, packs.centroid(p)[1] - player.z) < 30));
/** 外殼裡畫面中斷時要記的：站在哪裡（哪一層樓、塔頂、洞裡）、是不是打到一半、任務與拓下的路標。Boss 頁只記是哪一場。 */
const storeys = () => [world.town.inn, world.town.hq].map((b) => b?.storey);
const here = () => (BOSS_PAGE ? { x: player.x, z: player.z, heading: player.heading, boss: bossFlag(), fight: boss.active }
  : { x: player.x, z: player.z, heading: player.heading, fight: fighting(), cave: inCave(), tower: poi.tower.on, levels: storeys().map((s) => s?.level), quest: quests.serialize(), markers: [...S.markers] });
/** 重新載入後回到那裡（任務在開頭就讀了）。 */
function comeBack(at) {
  if (at.cave) { caveLights(false); cave.setInside(true); }
  if (at.tower) { poi.tower.on = true; world.colliders.find((c) => c.tower).r = 0; }     // 塔身不把人推出去
  player.x = at.x; player.z = at.z; player.heading = at.heading; cam.yaw = at.heading + Math.PI;
  storeys().forEach((s, i) => { if (s && at.levels?.[i]) s.level = at.levels[i]; });     // 先定好樓層，地板高度與家具才對
  inn?.update(0, 0, at.x, at.z); hq?.update(0, 0, at.x, at.z);
  for (const m of world.markers) if (at.markers?.includes(m.id)) { m.done = true; S.markers.add(m.id); }
  updateCamera(1);
}
/** 床：熄燈、睡一覺（1.4 秒），HP 全滿、氣味洗掉，存檔（下次從旅店醒來）。
 *  休息效果一定生效；只有背包＋寄物箱、醒來位置＋任務兩筆都寫成功才說「已記錄」，否則提示進度未儲存、可以再睡一次重試。
 *  不論存檔成功與否（或中途出錯），遮罩與輸入鎖都會解除。 */
function innRest() {
  if (inCombat()) { toast('戰鬥中不能休息', 'warn'); return; }
  const f = $('restFade'); f.classList.add('show'); S.blocked = true; keys.clear();
  setTimeout(() => {
    let r = { ok: false };
    try {
      P.hp = P.maxHp; P.lostAcc = 0; P.hurt = 0; S.scent = 0; S.trail.length = 0;
      wakeAtInn();
      quests.emit('rest');
      r = restSave({ craft: CR, stash: craftStash(), quest: quests.serialize() });
    } catch (e) { console.warn('[f028] 休息時出錯', e); }
    finally {
      S.blocked = false; f.classList.remove('show');
      const [msg, kind] = restMessage(r, Boolean(SHELL));
      toast(msg, kind);
    }
  }, 1400);
}
const packs = BOSS_PAGE
  ? { packs: [], centroid: () => [0, 0], alive: () => false, inArc: () => [], damage: () => null, update: () => [], resetAll() {} }
  : createPacks(scene, { heightAt });

// ---------------- 視角：步行（第三人稱跟隨）／鳥瞰（觀測，時間暫停） ----------------
const SPOTS = {
  camp: { name: '遺跡哨', pos: CAMP, yaw: 0.5 },
  plain: { name: '狼之原', pos: [12, 18], yaw: 2.4 },
  arch: { name: '石拱門', pos: GOAL, yaw: -0.4 },
  town: { name: '黑岩關', pos: [TOWN.plaza[0], TOWN.plaza[1] - 6], yaw: Math.PI - 0.5 },
  forest: { name: '針葉人狼森林', pos: [GLADE.pos[0], GLADE.pos[1] - 10], yaw: -0.9 },
  post: { name: '旅商驛站', pos: POIS.post.pos, yaw: 0.6 },
  tower: { name: '瞭望塔', pos: POIS.tower.pos, yaw: 0.9 },
  hut: { name: '牧羊人小屋', pos: POIS.hut.pos, yaw: 2.4 }
};
const view = { mode: 'walk', fx: 0, fz: 0, yaw: 0.6, pitch: 0.95, dist: 120, spot: null };

// ---------------- 玩家（共用 player_swordsman.glb ＋ 11 骨程序化綁骨） ----------------
const player = {
  x: CAMP[0] + 1, z: CAMP[1] - 3, heading: Math.PI, speed: 0, walkPhase: 0, turnBank: 0, kbx: 0, kbz: 0,
  group: new THREE.Group(), rig: null, stun: 0, active: false, sword: null
};
function setSwordInHand(on) {
  const sw = player.sword;
  if (!sw || sw.inHand === on) return;
  sw.inHand = on;
  const target = on && sw.hand ? sw.hand : sw.back;
  target.add(sw.group);
  sw.group.position.set(0, on && sw.hand ? -0.14 : 0, 0);
}
scene.add(player.group);
const playerReady = loadSmartGlb('player_swordsman.glb', { targetHeight: 1.74, role: 'player' }).then(async (res) => {
  if (!res) { toast(SHELL ? '角色未顯示。可重新載入再試。' : '角色模型未載入（manifest 未啟用或網路失敗）', 'warn'); return; }
  player.rig = res;
  res.group.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  wearGear();
  player.group.add(res.group);
  const sword = await loadSmartGlb('weapon_straight_sword.glb', { targetHeight: 1.18, role: 'weapon_sword' });
  if (sword) {
    // 背上劍鞘位置（第 1 層城鎮的背劍參數）與右手握持位置（第 1 層守層戰的握劍參數）
    const back = new THREE.Group();
    back.position.set(-0.2, 0.34, -0.055);
    back.rotation.set(0.06, 0.08, -2.62);
    (res.backSocket || res.group).add(back);
    let hand = null;
    if (res.rightHandBone) {
      hand = new THREE.Group();
      hand.position.set(0.01, -0.02, 0.02);
      hand.rotation.set(Math.PI * 0.44, 0, 0.10);
      res.rightHandBone.add(hand);
    }
    player.sword = { group: sword.group, back, hand, inHand: null };
    sword.group.updateWorldMatrix(true, true);
    decorateSword(sword.group, armed());
    setSwordInHand(false);
  }
  if (!BOSS_PAGE && !warm) $('loading').classList.add('hide');       // 外殼裡：還要等著色器編好（檔案最後）
}).catch((err) => {                                     // 外殼裡：讀到一半失敗也說得出來；直接打開時照舊（錯誤留在主控台）
  if (!SHELL) throw err;
  console.warn('[f028] 角色模型讀取失敗', err); toast('角色未顯示。可重新載入再試。', 'warn');
});

// ---------------- 遊戲狀態 ----------------
const storms = buildStormSchedule(28);
const S = {
  weatherT: Math.max(0, +QS.get('t') || 0),
  speed: CHOSEN.speedOptions.includes(+QS.get('speed')) ? +QS.get('speed') : CHOSEN.defaultSpeed,
  scent: 0, idleTime: 0, trail: [], lastTrailX: 0, lastTrailZ: 0,
  surface: 'grass', moving: false, running: false, rate: 0,
  indoorK: 0,
  stormPhase: 'clear', stormAmt: 0, surgeT: 0, world: null, simmed: false, gray: 0, mist: 0, windSlot: -1, wind: DESIGN.dominantWind, windSpeed: 6,
  nextStrike: 3, strike: null, flash: 0, shake: 0,
  markers: new Set(), markerHold: 0, maxScent: 0, caught: 0, runTime: 0, won: false, level: 0,
  tracking: false, kills: 0, blocked: false, simT: 0
};
// 外殼裡，進門畫面還在時天氣還沒開始走：先算好離下一場雨多久，不然面板會顯示 NaN（天氣時鐘、風與狼群本來就有起始值）
if (SHELL) { const ph = stormPhaseAt(S.weatherT, storms); S.stormUntil = ph.until; S.nextStorm = ph.next; }
if (SHELL) {   // 外殼的暫停與這一層自己的（選單、地圖、面板）分開算：任一個還在就暫停
  let own = false;
  Object.defineProperty(S, 'blocked', { get: () => own || !!S.shellPause, set: (on) => { own = on; } });
}
// 戰鬥狀態（數值見 scent-rules.js 的 DESIGN／CHOSEN）
const P = {
  hp: DESIGN.playerHp, maxHp: DESIGN.playerHp, lostAcc: 0, combatT: 99, hurt: 0,
  atk: null, cds: { basic: 0, 0: 0, 1: 0, 2: 0 },
  dodge: null, dodgeCd: 0, iframe: 0
};
const inCombat = () => P.combatT < CHOSEN.combatWindowS;
const combatGain = () => DESIGN.combatPerS - (armed() ? WPN.combatScentCut : 0);   // 逆鬃：樹脂封味
const fx = createCombatFx(scene, camera);

// ---------------- 輸入（WASD＋滑鼠拖曳環視＋滾輪縮放；觸控：左半拖曳移動、右半拖曳環視） ----------------
const keys = new Set();
// 快捷鍵（B／K／J／I／M／N）：先看輸入的字母（非 QWERTY 配置也對得上），輸入法組字中（key 是 Process）才用實體鍵位
const hotKey = (e) => (/^[a-z]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.code);
const typing = (e) => !!e.target?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
addEventListener('keydown', (e) => {
  if ((e.code === 'Space' || e.code === 'Enter') && e.target?.closest?.('.tc')) return;      // 平板接鍵盤、焦點在拇指的鈕上：按的是那顆鈕，不是閃避
  if (typing(e)) return;                       // 登入框、技能改鍵下拉選單等輸入中，不觸發遊戲快捷鍵
  const hk = hotKey(e);
  if (craftOpen) { if ((e.code === 'KeyF' || e.code === 'Escape') && !e.repeat) { e.preventDefault(); closeCraft(); } return; }
  if (bigMap.open) { if ((hk === 'KeyM' || e.code === 'Tab' || e.code === 'Escape') && !e.repeat) { e.preventDefault(); toggleBigMap(false); } else if (e.code === 'Tab') e.preventDefault(); return; }
  // 大地圖：M（照 RFC-0004 草案的 ui.map）；Tab 暫留作備用鍵，草案的快捷輪盤做出來時再收回
  if ((hk === 'KeyM' || e.code === 'Tab') && !e.repeat && !roomPanel() && !S.blocked && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); toggleBigMap(true); return; }
  if (roomPanel()) { if ((e.code === 'KeyE' || e.code === 'Escape') && !e.repeat) { e.preventDefault(); closeCaveNote(); inn.close(); hq?.close(); shops?.close(); } return; }
  if (S.blocked || e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
  if (hk === 'KeyN') { if (!e.repeat) toggleMute(); return; }   // 靜音：N（M 讓給地圖）
  if (e.code === 'KeyH' && !e.repeat) toggleClean();
  if (e.code === 'KeyL' && !e.repeat) toggleQuestBox();
  if (e.code === 'KeyV' && !e.repeat) toggleVoice();
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Space') { startDodge(); return; }
  if (e.code === 'KeyO') { setView(view.mode === 'bird' ? 'walk' : 'bird'); return; }
  if (e.code === 'KeyE' && view.mode === 'walk' && talkFirst() && talkHere()) { e.preventDefault(); return; }
  if (e.code === 'KeyE' && view.mode === 'walk' && innAct()) { e.preventDefault(); return; }
  if (e.code === 'KeyE' && view.mode === 'walk' && talkHere()) { e.preventDefault(); return; }
  if (e.code === 'KeyE' && view.mode === 'walk' && nearTrailhead()) { e.preventDefault(); keys.clear(); $('bossBrief').classList.add('show'); return; }
  if (e.code === 'KeyE' && view.mode === 'walk' && startGather()) { e.preventDefault(); return; }
  if (e.code === 'KeyF' && view.mode === 'walk' && nearTorg()) { e.preventDefault(); openCraft(); return; }
  if (e.code === 'KeyF' && view.mode === 'walk' && shops && /^[PT](otto|vera)/.test(npcShown) && player.active) { e.preventDefault(); shops.openFor(npcShown.match(/^[PT](otto|vera)/)[1]); return; }
  const page = { KeyK: 'skills', KeyJ: 'journal', KeyI: 'profile', KeyB: 'bag' }[hk];
  if (page) {
    e.preventDefault(); e.stopImmediatePropagation(); keys.clear();   // 同一次按鍵不要再被選單的「再按一次關閉」處理
    menu.show(page);
    return;
  }
  const id = readSlot(e.code);
  if (id !== null) { e.preventDefault(); startAttack(id); return; }
  // 左手不離 WASD 的備用鍵：Q／E／F＝技能欄第 1／2／3 格（E、F 只在上面的交談／採集／訂製都不成立時才放技能）
  const alt = { KeyQ: 0, KeyE: 1, KeyF: 2 }[e.code];
  if (alt !== undefined) { e.preventDefault(); castSlot(alt); }
});
/** 跟旁邊的人說話：先問外殼（seed-link.js），不成就是原本的台詞、下一句。 */
function talkHere() {
  if (seed?.takeE()) return true;
  if (!npcs.tryTalk(player.x, player.z)) return false;
  npcShown = '';
  return true;
}
if (SHELL) for (const id of ['npcPrompt', 'npcTalk']) $(id).addEventListener('click', () => {   // 手機沒有 E：同一個提示，同樣的順序
  if (view.mode !== 'walk' || S.blocked || talkHere() || !nearTrailhead()) return;
  keys.clear(); $('bossBrief').classList.add('show');
});
if (SHELL) for (const [id, act] of [['actPrompt', () => innAct()], ['gatherPrompt', () => startGather()]]) $(id).addEventListener('click', () => { if (view.mode === 'walk' && !S.blocked) act(); });
/** 依技能欄第 i 格目前綁的按鍵取技能（玩家在 K 改過欄位或按鍵也一致）。 */
function castSlot(i) {
  const b = document.querySelector(`#skill-bar button[data-slot="${i}"]`);
  const id = b ? readSlot(b.getAttribute('aria-keyshortcuts') || String(i + 1)) : null;
  if (id !== null) startAttack(id);
}
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const cam = { yaw: 0, pitch: 0.12, dist: 6.2 };   // 人眼高度、略過肩：地平線在畫面中上、天空約佔三成（參考第 41 層）
let dragId = null, lastX = 0, lastY = 0;
const touchMove = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
let thumbs = null;                                        // 拇指操作（touch.js）；沒有就照下面原本的寫法
const canvas = renderer.domElement;
let clickStart = null; // 左鍵點擊（不拖曳）＝揮劍；拖曳＝環視
// 滑鼠：右鍵點一下（不拖曳）＝技能 1、側鍵「上一頁」＝技能 2、「下一頁」＝技能 3。
// 用 mouse 事件而不是 pointer 事件：按著左鍵拖曳環視時再按其他鍵，pointerdown 不會觸發，mousedown 會。
let rClick = null;
canvas.addEventListener('mousedown', (e) => {
  if (S.blocked || craftOpen) return;
  if (e.button === 2) rClick = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  else if (e.button === 3 || e.button === 4) { e.preventDefault(); castSlot(e.button === 3 ? 1 : 2); }
});
addEventListener('mouseup', (e) => {
  if (e.button === 3 || e.button === 4) { e.preventDefault(); return; }    // 不讓側鍵觸發瀏覽器上一頁／下一頁
  if (e.button === 2 && rClick) {
    const c = rClick; rClick = null;
    if (!S.blocked && !craftOpen && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 6 && e.timeStamp - c.t < 300) castSlot(0);
  }
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && (e.button === 3 || e.button === 4)) return;
  if (thumbs && e.pointerType !== 'mouse') return;
  if (e.pointerType === 'touch' && e.clientX < innerWidth / 2) {
    Object.assign(touchMove, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
  } else {
    dragId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
    if (e.button === 0) clickStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function turnView(dx, dy) {
  if (view.mode === 'bird') {
    view.yaw -= dx * 0.006;
    view.pitch = Math.max(0.45, Math.min(1.45, view.pitch + dy * 0.004));
  } else {
    cam.yaw -= dx * 0.006;
    cam.pitch = Math.max(-0.12, Math.min(1.2, cam.pitch + dy * 0.004));
  }
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === touchMove.id) {
    touchMove.x = Math.max(-1, Math.min(1, (e.clientX - touchMove.ox) / 60));
    touchMove.y = Math.max(-1, Math.min(1, (e.clientY - touchMove.oy) / 60));
  } else if (e.pointerId === dragId) {
    turnView(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX; lastY = e.clientY;
  }
});
const endPointer = (e) => { if (e.pointerId === touchMove.id) Object.assign(touchMove, { id: null, x: 0, y: 0 }); if (e.pointerId === dragId) dragId = null; };
canvas.addEventListener('pointerup', (e) => {
  const c = clickStart;
  clickStart = null;
  if (c && c.id === e.pointerId && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 6 && e.timeStamp - c.t < 300) startAttack('basic');
  endPointer(e);
});
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  if (view.mode === 'bird') view.dist = Math.max(35, Math.min(240, view.dist + e.deltaY * 0.12));
  else cam.dist = Math.max(3.5, Math.min(hallMode ? 20 : 16, cam.dist + e.deltaY * 0.01));
  e.preventDefault();
}, { passive: false });

// ---------------- 聲景（WebAudio 程序合成，無音檔） ----------------
const audio = { ctx: null, own: false, hushed: false, get muted() { return this.own || this.hushed; } };      // own：這一層自己的靜音；hushed：The Seed 的外殼要安靜（seed-link.js）
// 背景音樂：全塔共用的 BgmCrossfader（MIT）＋暫借第 1 層四首原創音軌（CC BY-SA 4.0，docs/demos/floor-001/audio/）。
// 本層還沒有自己的配樂（floors/floor-028/audio.md 的「群與獨」動機），先用這四首暫代；合成的風聲、雨聲照舊疊在上面。
const bgm = new BgmCrossfader({
  tracks: {
    town: '../floor-001/audio/floor-001-town-beginnings.ogg',
    plains: '../floor-001/audio/floor-001-emerald-plains.ogg',
    combat: '../floor-001/audio/floor-001-field-combat.ogg',
    boss: '../floor-001/audio/floor-001-boss-illfang.ogg'
  },
  baseVolumes: { town: 0.4, plains: 0.42, combat: 0.48, boss: 0.52 },
  fadeInMs: 1800, fadeOutMs: 1400
});
const BGM = { want: null, mult: 1, combatHold: 0 };
function initAudio() {
  bgm.unlock();                                   // 第一次點擊或按鍵：解鎖瀏覽器自動播放
  if (audio.ctx) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  audio.ctx = ctx;
  audio.master = ctx.createGain(); audio.master.gain.value = audio.muted ? 0 : 0.8; audio.master.connect(ctx.destination);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  audio.noise = buf;
  const mkLoop = (type, freq, q) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(audio.master); src.start();
    return { f, g };
  };
  audio.wind = mkLoop('bandpass', 380, 0.6);   // 冷風穿過山口的低鳴
  audio.rain = mkLoop('highpass', 2200, 0.3);  // 雨聲
}
function applyMute() {
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.8;
  bgm.setMuted(audio.muted);
  if (audio.muted) voice.stop();
}
function toggleMute() {
  audio.own = !audio.own;
  applyMute();
  $('mute').textContent = audio.own ? '🔇 聲音：關' : '🔊 聲音：開';
}
/** 外殼要這一層安靜，或放開。這一層自己關掉的，放開之後還是關的。 */
function hush(on) { if (on !== audio.hushed) { audio.hushed = on; applyMute(); } }
function toggleVoice() {
  const on = voice.toggle();
  $('voiceBtn').textContent = on ? '🗣 語音：開' : '🗣 語音：關';
  toast(on ? 'NPC 語音：開（V）' : 'NPC 語音：關（V）');
}
function toggleQuestBox() { $('questBox').classList.toggle('q-min'); }
function tone({ freq, type = 'sine', dur = 1, gain = 0.2, delay = 0, glide = null, filter = null, pan = 0 }) {
  if (!audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (glide) glide.forEach(([f, at]) => o.frequency.linearRampToValueAtTime(f, t0 + at));
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.08, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  p.pan.value = pan;
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; node.connect(f); node = f; }
  node.connect(g).connect(p).connect(audio.master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
/** 狼嚎：上風處傳來的清亮、下風處的悶（environment.yaml soundscape_layers）。 */
function howl(pack, delay = 0) {
  if (!audio.ctx) return;
  const c = packs.centroid(pack);
  const packUpwind = isUpwind(c, [player.x, player.z], S.wind); // 狼群在玩家上風 → 聲音順風傳來
  const ang = Math.atan2(c[0] - player.x, c[1] - player.z) - (cam.yaw + Math.PI);
  const pan = Math.max(-1, Math.min(1, Math.sin(ang) * -1));
  const base = pack.wolves[0].leader ? 330 : 420;
  tone({ freq: base, type: 'sawtooth', dur: 2.6, gain: 0.07, delay, pan, filter: packUpwind ? 2600 : 650,
    glide: [[base * 1.55, 0.6], [base * 1.45, 1.6], [base * 1.05, 2.5]] });
  tone({ freq: base * 2, type: 'sine', dur: 2.4, gain: 0.03, delay: delay + 0.05, pan, filter: packUpwind ? 3000 : 700,
    glide: [[base * 3.1, 0.6], [base * 2.9, 1.6], [base * 2.1, 2.3]] });
}
function bells() { [0, 1.1, 2.2].forEach((dl) => { tone({ freq: 523, dur: 2.2, gain: 0.16, delay: dl }); tone({ freq: 1310, dur: 1.4, gain: 0.05, delay: dl }); tone({ freq: 784, dur: 1.8, gain: 0.05, delay: dl }); }); }
function thunder(dist) {
  if (!audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime + Math.min(1.5, dist / 340);
  const src = ctx.createBufferSource(); src.buffer = audio.noise;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.8);
  src.connect(f).connect(g).connect(audio.master); src.start(t0); src.stop(t0 + 3);
}
function footstep(surface) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx, t0 = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = audio.noise;
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  const cfg = { gravel: ['highpass', 1800, 0.09, 0.07], grass: ['bandpass', 900, 0.025, 0.12], water: ['bandpass', 600, 0.08, 0.22] }[surface];
  f.type = cfg[0]; f.frequency.value = cfg[1];
  g.gain.setValueAtTime(cfg[2], t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + cfg[3]);
  src.connect(f).connect(g).connect(audio.master);
  src.start(t0, Math.random()); src.stop(t0 + cfg[3] + 0.02);
}

/** 揮劍破風聲：帶通噪音快速掃頻。 */
function whoosh(pitch = 1, dur = 0.22) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx, t0 = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = audio.noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
  f.frequency.setValueAtTime(700 * pitch, t0); f.frequency.exponentialRampToValueAtTime(2600 * pitch, t0 + dur * 0.7);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.22, t0 + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(audio.master); src.start(t0, Math.random()); src.stop(t0 + dur + 0.02);
}
function hitSound(kill) {
  tone({ freq: kill ? 1480 : 980, type: 'triangle', dur: kill ? 0.5 : 0.16, gain: 0.12, glide: [[kill ? 2200 : 620, kill ? 0.4 : 0.12]] });
  tone({ freq: 140, type: 'square', dur: 0.12, gain: 0.08, filter: 600 });
  if (kill) [0, 0.06, 0.12, 0.18].forEach((d, i) => tone({ freq: 1800 + i * 420, dur: 0.25, gain: 0.04, delay: d }));
}
/** 第 1 層選單 play(action) 介面用的提示音（程序合成）。 */
function uiSound(action) {
  initAudio();
  if (audio.ctx?.state === 'suspended') audio.ctx.resume();
  const m = /^note(\d)$/.exec(action);
  if (m) { const f = [523, 659, 784][+m[1]] || 523; tone({ freq: f, dur: 0.45, gain: 0.09 }); tone({ freq: f * 1.5, dur: 0.35, gain: 0.04, delay: 0.06 }); return; }
  const cfg = { select: [[880, 0.08]], open: [[660, 0.12], [990, 0.14, 0.06]], back: [[620, 0.1], [440, 0.12, 0.05]],
    confirm: [[784, 0.12], [1175, 0.18, 0.07]], discover: [[659, 0.2], [880, 0.2, 0.09], [1319, 0.3, 0.18]], alert: [[440, 0.25], [440, 0.25, 0.3]] }[action];
  (cfg || []).forEach(([f, d, dl = 0]) => tone({ freq: f, dur: d, gain: 0.07, delay: dl }));
}

/** 一段濾波噪音（鐵鍊、風、撞擊用）。 */
function noiseBurst({ type = 'bandpass', freq = 1000, q = 1, dur = 0.3, gain = 0.2, delay = 0, to = null }) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx, t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = audio.noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.03, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(audio.master); src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
}
// Boss 戰聲音（程序合成）：狼王嚎叫、低吼、鏈甲／鐵鍊震響、撞擊、鐵柵落下、迴旋風聲
const sfx = {
  howl(dur = 2, pitch = 1, gain = 0.1, delay = 0) {
    const b = 260 * pitch;
    tone({ freq: b, type: 'sawtooth', dur, gain, delay, filter: 1500, glide: [[b * 1.5, dur * 0.25], [b * 1.42, dur * 0.65], [b * 0.92, dur * 0.97]] });
    tone({ freq: b * 2, type: 'sine', dur: dur * 0.9, gain: gain * 0.35, delay: delay + 0.04, filter: 2400, glide: [[b * 3.05, dur * 0.25], [b * 2.85, dur * 0.65], [b * 1.9, dur * 0.9]] });
    tone({ freq: b * 0.5, type: 'triangle', dur, gain: gain * 0.5, delay, filter: 500, glide: [[b * 0.75, dur * 0.3], [b * 0.46, dur * 0.97]] });
  },
  growl(dur = 1) {
    tone({ freq: 52, type: 'sawtooth', dur, gain: 0.16, filter: 260, glide: [[60, dur * 0.5], [48, dur]] });
    for (let k = 0; k < dur * 14; k++) noiseBurst({ type: 'lowpass', freq: 300, dur: 0.09, gain: 0.07, delay: k / 14 });
  },
  snarl(dur = 0.8) { tone({ freq: 120, type: 'sawtooth', dur, gain: 0.12, filter: 700, glide: [[220, dur * 0.9]] }); noiseBurst({ type: 'bandpass', freq: 600, q: 2, dur, gain: 0.08, to: 1400 }); },
  chain(dur = 1, gain = 0.4) { for (let k = 0, t = 0; t < dur; k++, t += 0.045 + Math.random() * 0.06) noiseBurst({ type: 'highpass', freq: 2600 + Math.random() * 2400, dur: 0.05, gain: gain * (0.4 + Math.random() * 0.6) * 0.5, delay: t }); },
  thud(g = 1) { tone({ freq: 70, type: 'sine', dur: 0.7, gain: 0.35 * g, glide: [[32, 0.6]] }); noiseBurst({ type: 'lowpass', freq: 380, dur: 0.6, gain: 0.25 * g }); },
  clang(g = 1) { [420, 613, 887, 1290].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 1.2 - i * 0.2, gain: 0.06 * g })); noiseBurst({ type: 'highpass', freq: 3000, dur: 0.25, gain: 0.12 * g }); },
  wind(dur = 0.6) { noiseBurst({ type: 'bandpass', freq: 300, q: 0.8, dur, gain: 0.22, to: 1800 }); },
  bells() { bells(); },
  // 討伐成功的號角：大三和弦往上走，最後一個長音加高八度泛音
  fanfare() {
    [[392, 0], [494, 0.16], [587, 0.32], [784, 0.52]].forEach(([f, dl], i) => {
      tone({ freq: f, type: 'triangle', dur: i === 3 ? 2.4 : 0.5, gain: 0.12, delay: dl, filter: 2600 });
      tone({ freq: f * 2, type: 'sine', dur: i === 3 ? 2.0 : 0.35, gain: 0.03, delay: dl });
    });
    [523, 659, 784].forEach((f) => tone({ freq: f, type: 'sine', dur: 2.6, gain: 0.05, delay: 0.52 }));
  }
};

// ---------------- HUD ----------------
let toastTimer = 0;
function toast(text, kind = '') {
  const el = $('toast'); el.textContent = text; el.className = `show ${kind}`; toastTimer = 4.5;
}
const SURF_ZH = { grass: '草地', gravel: '碎石路', water: '溪水' };
const fmtClock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };

document.querySelectorAll('[data-speed]').forEach((b) => {
  b.classList.toggle('active', +b.dataset.speed === S.speed);
  b.onclick = () => { S.speed = +b.dataset.speed; document.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('active', x === b)); };
});
$('skipStorm').onclick = () => {
  const next = storms.find((s) => s.start > S.weatherT + 1);
  if (next && S.stormPhase === 'clear') { S.weatherT = next.start - DESIGN.stormWarningLeadS - 1; toast('天氣時鐘跳到雨前 90 秒前一刻'); }
};
$('mute').onclick = toggleMute;
$('restart').onclick = () => respawn(false, true);
$('infoToggle').onclick = () => $('info').classList.toggle('open');
// 介面減量：右上詳情、左下操作說明預設收起；H 淨景藏掉全部介面（參考第 41 層）
function toggleClean() { document.body.classList.toggle('clean'); }
$('voiceBtn').onclick = toggleVoice;
$('voiceBtn').textContent = voice.enabled ? '🗣 語音：開' : '🗣 語音：關';
$('questBox').onclick = toggleQuestBox;
$('cleanBtn').onclick = toggleClean;
$('hudMore').onclick = () => { const min = $('hud').classList.toggle('min'); document.body.classList.toggle('more', !min); $('hudMore').textContent = min ? '詳情 ▾' : '收起 ▴'; };
$('helpToggle').onclick = () => { const min = $('controls').classList.toggle('min'); $('helpToggle').classList.toggle('on', !min); if (min) $('info').classList.remove('open'); };
$('again').onclick = () => { $('finish').classList.remove('show'); respawn(false, true); };
$('menuBtn').onclick = () => menu.show('profile');
if ($('bagBtn')) $('bagBtn').onclick = () => menu.show('bag');
if ($('langBtn')) { $('langBtn').textContent = `🌐 ${LANG_NAME[LANG]}`; $('langBtn').onclick = () => menu.show('settings'); }
if ($('mapBtn')) $('mapBtn').onclick = () => toggleBigMap(true);

// ---------------- 選單（左側圓鈕列＋面板）與技能快捷欄（第 1 層共用） ----------------
const prefs = { get muted() { return audio.own; }, get left() { return thumbs?.left ?? null; }, get info() { return $('info').classList.contains('open'); } };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => SHELL !== null && reducedMotion.matches;      // 外殼裡：玩家要求減少動態時，鏡頭不晃、落雷不強閃
const menu = createMenu({
  embedded: !!SHELL,
  play: uiSound,
  motion: () => !reducedMotion.matches,
  prefs,
  status: () => ({ name: $('pName').textContent, lv: DESIGN.playerLevel, hp: P.hp, maxHp: P.maxHp, scent: S.scent,
    kills: S.kills, downs: S.caught, surface: SURF_ZH[S.surface], combat: inCombat() }),
  onToggle: (k) => { if (k === 'muted') toggleMute(); if (k === 'info') $('info').classList.toggle('open'); if (k === 'left' && thumbs) { thumbs.left = !thumbs.left; seed?.keepSwap(thumbs.left); } },
  onDemo: (id) => startAttack(id),
  onRestart: () => respawn(false, true),
  bag: () => {
    const w = CRAFT.weapon, st = craftStash() || {};
    return {
      weapon: { name: w.name, crafted: CR.crafted, equipped: armed(), note: '對狼斬擊 +15%・垂直斬擊倒 +0.5 秒',
        hint: '素材湊齊後到黑岩鍛冶場找托爾格（F）訂製「逆鬃」。' },
      mats: Object.keys(CRAFT.materials).map((k) => ({ k, name: CRAFT.materials[k].name, color: CRAFT.materials[k].color,
        n: CR.inv[k] || 0, need: CR.crafted ? 0 : CRAFT.recipe[k] || 0, stash: st[k] || 0 })),
      gear: (CR.gear?.owned || []).map((k) => ({ k, name: SHOP.gear[k].name, note: SHOP.gear[k].note, worn: CR.gear.worn.includes(k) })),
      buffs: buffText(),
      need: CR.crafted ? '' : Object.keys(CRAFT.recipe).map((k) => `${CRAFT.materials[k].short} ${CRAFT.recipe[k]}`).join('・')
    };
  },
  onBag: (a) => {
    if (a === 'sword') { CR.equipped = !CR.equipped; saveCraft(CR); refreshCraft(); return CR.equipped ? `裝備了${CRAFT.weapon.name}。` : '換回直劍。'; }
    if (a.startsWith('wear-')) {
      const id = a.slice(5), on = !CR.gear.worn.includes(id);
      const r = commitWear(CR, craftStash(), id, on);
      if (r.ok) { wearGear(); return `${on ? '穿上' : '脫下'}了${SHOP.gear[id].name}。`; }
      if (r.reason === 'write') toast(STASH_FAIL, 'warn');
    }
    return '';
  },
  onMap: BOSS_PAGE ? null : () => toggleBigMap(true),
  onBlock: (on) => { S.blocked = on; keys.clear(); dragId = null; clickStart = null; Object.assign(touchMove, { id: null, x: 0, y: 0 }); thumbs?.letGo(); }
});
mountBar((id) => startAttack(id), (id) => {
  if (menu.isOpen()) return;
  menu.show('skills');
  if (id !== null) menu.practice.select(id);
});
const skillBar = $('skill-bar');
// iPadOS 連點、按住時會自己選字、跳出放大鏡，只靠樣式擋不乾淨：畫面與技能鈕都是用 pointer 事件，觸控的預設動作可以不要。
// 其他按鈕靠 click，不能這樣擋。擋掉之後點畫面不會把鍵盤焦點帶進來，自己補上
for (const box of [canvas, skillBar]) for (const type of ['touchstart', 'touchend']) box.addEventListener(type, (e) => { if (e.cancelable) e.preventDefault(); if (!document.hasFocus()) window.focus(); }, { passive: false });
document.addEventListener('selectstart', (e) => { if (!(e.target.closest ? e.target : e.target.parentElement)?.closest('#info, input, textarea, [contenteditable]')) e.preventDefault(); });

// ---------------- 小地圖（含「上風 100 m 嗅得到」扇區：教學輔助） ----------------
const mm = $('minimap'), mctx = mm.getContext('2d');
// 第四階段：範圍放大到 x −135～245、z −135～245，東側森林與南邊的黑岩關都在圖上
const MM = 180, MM_X0 = -135, MM_Z0 = -135, mmScale = MM / 380;
const toMM = (x, z) => [(x - MM_X0) * mmScale, (z - MM_Z0) * mmScale];
/**
 * 地圖繪製（小地圖與大地圖共用）。V＝{ x0, z0, s（px/m）, W, H, big }；big 時加上地名、方位羅盤、比例尺與安全帶。
 */
function drawMapOn(c, V) {
  const { s: sc, W: MW, H: MH, big } = V;
  const to = (x, z) => [(x - V.x0) * sc, (z - V.z0) * sc];
  const k = big ? Math.max(1, sc / mmScale * 0.45) : 1;          // 大地圖的記號放大
  const line = (pts, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = to(x, z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); };
  const rect = (x0, z0, x1, z1) => { const [a0, b0] = to(x0, z0), [a1, b1] = to(x1, z1); return [a0, b0, a1 - a0, b1 - b0]; };
  // 走不到的地方（地圖邊界外）暗色，走得到的範圍（狼之原、東側森林帶、城與城門前）草原色
  c.fillStyle = big ? 'rgb(26,30,24)' : 'rgba(40,50,34,0.95)'; c.fillRect(0, 0, MW, MH);
  c.fillStyle = 'rgba(52,66,42,1)';
  c.fillRect(...rect(-MAP_HALF, -MAP_HALF, MAP_HALF, MAP_HALF)); c.fillRect(...rect(FOREST.x0, FOREST.z0, FOREST.x1, FOREST.z1)); c.fillRect(...rect(-60, MAP_HALF - 1, 60, TOWN.z0 + 1));
  c.fillStyle = 'rgba(22,40,24,0.8)'; c.fillRect(...rect(FOREST.x0, FOREST.z0, FOREST.x1, FOREST.z1));   // 針葉人狼森林
  { const [a0, b0] = to(GLADE.pos[0], GLADE.pos[1]); c.fillStyle = 'rgba(80,110,60,0.9)'; c.beginPath(); c.arc(a0, b0, GLADE.r * sc, 0, 7); c.fill(); }
  if (big) { c.setLineDash([6, 5]); c.strokeStyle = 'rgba(140,220,150,0.55)'; c.lineWidth = 1.5; c.strokeRect(...rect(TOWN.x0 - CHOSEN.townSafeM, TOWN.z0 - CHOSEN.townSafeM, TOWN.x1 + CHOSEN.townSafeM, TOWN.z1)); c.setLineDash([]); }   // 城外安全帶
  c.fillStyle = 'rgba(70,62,54,0.95)'; c.fillRect(...rect(TOWN.x0, TOWN.z0, TOWN.x1, TOWN.z1)); c.strokeStyle = '#1e1a16'; c.lineWidth = 1.5 * k; c.strokeRect(...rect(TOWN.x0, TOWN.z0, TOWN.x1, TOWN.z1));   // 黑岩關
  line(STREAM, '#5fa9c4', WATER_W_MM * sc / mmScale); line(ROAD, '#b9b2a2', ROAD_W_MM * sc / mmScale);
  c.setLineDash([2 * k, 2 * k]); line(TRAIL, '#a08a64', 1.4 * k); c.setLineDash([]);   // 林間小徑
  for (const b of bridgesBuilt?.list || []) {   // 橋：跨過溪的一段（石橋淺灰、木橋木色）
    const hl = b.L / 2 - 2, hw = Math.max(b.w / 2, 1.4 / sc * k);
    const q = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([u, v]) => to(b.cx + b.ux * u - b.uz * v, b.cz + b.uz * u + b.ux * v));
    c.fillStyle = b.kind === 'stone' ? '#d8d2c4' : '#b08a5a'; c.strokeStyle = '#2a241c'; c.lineWidth = 0.8 * k;
    c.beginPath(); q.forEach(([a, bb], i) => (i ? c.lineTo(a, bb) : c.moveTo(a, bb))); c.closePath(); c.fill(); c.stroke();
  }
  { const [a0, b0] = to(POND[0], POND[1]); c.fillStyle = '#5fa9c4'; c.beginPath(); c.arc(a0, b0, 9 * sc + 0.5, 0, 7); c.fill(); }
  { const [a0, b0] = to(KILN[0], KILN[1]); c.fillStyle = '#e8d6a8'; c.fillRect(a0 - 2 * k, b0 - 2 * k, 4 * k, 4 * k); }
  OUTCROPS.forEach((o) => { const [a, b] = to(...o.pos); c.fillStyle = '#222'; c.beginPath(); c.arc(a, b, big ? o.r * sc * 0.6 : 3.4, 0, 7); c.fill(); });
  Object.values(POIS).forEach((l) => { const [a, b] = to(...l.pos); c.fillStyle = '#9fd0e8'; c.beginPath(); c.arc(a, b, 2.6 * k, 0, 6.3); c.fill(); });   // 草原地標
  Object.values(LANDMARKS).forEach((l) => { const [a, b] = to(...l.pos); c.fillStyle = '#e8d6a8'; c.fillRect(a - 2 * k, b - 2 * k, 4 * k, 4 * k); });
  { const [a, b] = to(...CAVE); c.fillStyle = '#111'; c.strokeStyle = '#e8d6a8'; c.lineWidth = 1.2 * k; c.beginPath(); c.arc(a, b, 3.2 * k, Math.PI, 0); c.lineTo(a + 3.2 * k, b + 2 * k); c.lineTo(a - 3.2 * k, b + 2 * k); c.closePath(); c.fill(); c.stroke(); }   // 洞口
  // 嗅得到的扇區（狼巢在下風、玩家在扇區內＝在上風且距離內）
  const level = scentLevel(S.scent);
  const range = level === 2 ? DESIGN.huntRangeM : DESIGN.trackRangeM;
  const [fx, fz] = windFromVector(S.wind);
  const windAng = Math.atan2(fz, fx), cone = CHOSEN.upwindConeDeg * Math.PI / 180;
  packs.packs.forEach((p) => {
    const cc = packs.centroid(p); const [a, b] = to(...cc);
    const chasing = p.mode === 'track' || p.mode === 'hunt';
    c.fillStyle = chasing ? (p.mode === 'hunt' ? 'rgba(170,20,20,0.32)' : 'rgba(230,150,40,0.28)') : 'rgba(255,255,255,0.10)';
    c.beginPath(); c.moveTo(a, b); c.arc(a, b, range * sc, windAng - cone, windAng + cone); c.closePath(); c.fill();
    p.wolves.forEach((w) => { if (!w.active || w.dead) return; const [wa, wb] = to(w.x, w.z); c.fillStyle = w.leader ? '#ff5533' : (chasing ? '#ffb347' : '#d9cfc4'); c.fillRect(wa - 1.6 * k, wb - 1.6 * k, 3.2 * k, 3.2 * k); });
  });
  gathers.forEach((g) => { if (g.cave) return; const [a, b] = to(g.x, g.z); const ready = S.simT >= g.readyAt; const r = 3 * k; c.fillStyle = ready ? (g.kind === 'iron' ? '#aeb8c4' : '#f0a63a') : 'rgba(120,120,120,0.6)'; c.beginPath(); c.moveTo(a, b - r); c.lineTo(a + r, b); c.lineTo(a, b + r); c.lineTo(a - r, b); c.closePath(); c.fill(); });
  world.markers.forEach((m) => { const [a, b] = to(...m.pos); c.strokeStyle = m.done ? '#557788' : '#9fe6ff'; c.lineWidth = 2; c.beginPath(); c.arc(a, b, 4 * k, 0, 7); c.stroke(); });
  { const [a, b] = to(...GOAL); c.fillStyle = S.markers.size === 3 ? '#ffd27a' : '#8b8b8b'; c.fillRect(a - 4 * k, b - 2 * k, 8 * k, 4 * k); }
  { const [a, b] = to(...CAMP); c.strokeStyle = '#c99a5b'; c.lineWidth = 1.5; c.beginPath(); c.arc(a, b, 10 * sc + 1, 0, 7); c.stroke(); }
  if (big) {
    // 地名
    const label = (x, z, t, col = '#f4ecd8', size = 13, dy = -10) => { const [a, b] = to(x, z); if (a < -40 || b < -20 || a > MW + 40 || b > MH + 20) return; c.font = `bold ${size}px "Microsoft JhengHei",system-ui,sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.75)'; c.strokeText(t, a, b + dy); c.fillStyle = col; c.fillText(t, a, b + dy); };
    label(TOWN.plaza[0], (TOWN.z0 + TOWN.z1) / 2, '黑岩關', '#ffe2a8', 18, 6);
    label(0, TOWN.z0 - 2, '北城門', '#e8d6a8', 12, -4);
    label(FOREST.x0 + 60, FOREST.z0 + 14, '針葉人狼森林', '#bfe0b0', 16, 0);
    label(GLADE.pos[0], GLADE.pos[1], '林間空地', '#d8f0c0', 12, 4);
    label(POND[0], POND[1], '水潭', '#bfe6f4', 12, -12);
    for (const b of bridgesBuilt?.list || []) label(b.cx, b.cz, b.name, '#e8dcc0', 11, 14);
    label(KILN[0], KILN[1], '炭窯', '#e8d6a8', 12);
    for (const cb of CABINS) { const [a0, b0] = to(cb.pos[0], cb.pos[1]); c.fillStyle = '#c89a62'; c.fillRect(a0 - 2.5 * k, b0 - 2 * k, 5 * k, 4 * k); label(cb.pos[0], cb.pos[1] + 7, cb.name, '#e8d0a8', 12); }   // 字放在記號下方，避開「狼森林」標題
    label(OLD_TREE[0], OLD_TREE[1], '倒下的老杉', '#e8d6a8', 11);
    label(CAVE[0], CAVE[1], '狼王舊巢（洞口）', '#ffcf8a', 13, -12);
    label(...CAMP, '遺跡哨', '#e8c890', 12, -14);
    label(...GOAL, '石拱門', '#e8e0d0', 12);
    if (trailhead) label(trailhead.x, trailhead.z, '黑岩山道登山口（Boss）', '#ff9a7a', 12, -10);
    label(...SHRINE, '風信祠', '#d8e8f0', 12);
    Object.values(LANDMARKS).forEach((l) => label(...l.pos, l.name, '#e8d6a8', 12));
    Object.values(POIS).forEach((l) => label(...l.pos, l.name, '#bfe6f4', 13));
    world.markers.forEach((m) => label(...m.pos, m.name, '#9fe6ff', 11, 16));
    CHOSEN.packs.forEach((p) => label(p.den[0], p.den[1], `🐺 ${p.name}`, '#ff9a8a', 12, 18));
    // 比例尺（50 m）
    const L = 50 * sc; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(14, MH - 40, L + 20, 28); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(24, MH - 20); c.lineTo(24 + L, MH - 20); c.moveTo(24, MH - 25); c.lineTo(24, MH - 15); c.moveTo(24 + L, MH - 25); c.lineTo(24 + L, MH - 15); c.stroke();
    c.fillStyle = '#fff'; c.font = '11px system-ui'; c.textAlign = 'center'; c.fillText('50 m', 24 + L / 2, MH - 26);
  }
  // 任務記號：黃色菱形加驚嘆號
  for (const [x, z] of questMarks) { const [a, b] = to(x, z); c.save(); c.translate(a, b); c.scale(k, k); c.fillStyle = '#ffd24a'; c.strokeStyle = '#3a2a00'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -5.5); c.lineTo(4, 0); c.lineTo(0, 5.5); c.lineTo(-4, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#3a2a00'; c.fillRect(-0.6, -3, 1.2, 3.4); c.fillRect(-0.6, 1.2, 1.2, 1.2); c.restore(); }
  // 玩家（洞內：停在洞口）
  const [pa, pb] = inCave() ? to(...CAVE) : to(player.x, player.z);
  c.save(); c.translate(pa, pb); c.rotate(-player.heading + Math.PI); c.scale(k * (big ? 1.3 : 1), k * (big ? 1.3 : 1));
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -5); c.lineTo(3.5, 4); c.lineTo(0, 2.2); c.lineTo(-3.5, 4); c.closePath(); c.fill(); if (big) c.stroke(); c.restore();
  if (big) { c.font = 'bold 12px system-ui'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(inCave() ? '你（洞內）' : '你', pa, pb + 22); c.fillStyle = '#fff'; c.fillText(inCave() ? '你（洞內）' : '你', pa, pb + 22); }
  // 風向箭頭（從來向吹往去向）＋北方
  const wx = MW - (big ? 70 : 18), wy = big ? 70 : 18;
  if (big) {   // 方位羅盤
    c.save(); c.translate(wx, wy); c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(0, 0, 46, 0, 7); c.fill();
    c.font = 'bold 15px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [t, a, col] of [['北', 0, '#ff6a5a'], ['東', 1, '#fff'], ['南', 2, '#fff'], ['西', 3, '#fff']]) { const ang = a * Math.PI / 2; c.fillStyle = col; c.fillText(t, Math.sin(ang) * 34, -Math.cos(ang) * 34); }
    c.fillStyle = '#ff6a5a'; c.beginPath(); c.moveTo(0, -22); c.lineTo(5, 0); c.lineTo(-5, 0); c.closePath(); c.fill(); c.fillStyle = '#ddd'; c.beginPath(); c.moveTo(0, 22); c.lineTo(5, 0); c.lineTo(-5, 0); c.closePath(); c.fill();
    c.restore(); c.textBaseline = 'alphabetic';
    c.save(); c.translate(wx, wy + 74); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(-46, -16, 92, 34); c.rotate(windAng + Math.PI / 2);
    c.strokeStyle = '#9fe6ff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 9); c.lineTo(-4, 4); c.moveTo(0, 9); c.lineTo(4, 4); c.stroke(); c.restore();
    c.fillStyle = '#9fe6ff'; c.font = '11px system-ui'; c.textAlign = 'center'; c.fillText('風向', wx, wy + 100);
  } else {
    c.save(); c.translate(wx, wy); c.rotate(windAng + Math.PI / 2);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 9); c.lineTo(-4, 4); c.moveTo(0, 9); c.lineTo(4, 4); c.stroke(); c.restore();
    c.fillStyle = '#ff6a5a'; c.font = 'bold 11px system-ui'; c.textAlign = 'left'; c.fillText('N', MW / 2 - 4, 11);
  }
}
function drawMinimap() {
  const dpr = Math.min(2, devicePixelRatio);
  if (mm.width !== MM * dpr) { mm.width = mm.height = MM * dpr; }
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mctx.clearRect(0, 0, MM, MM);
  drawMapOn(mctx, { x0: MM_X0, z0: MM_Z0, s: mmScale, W: MM, H: MM, big: false });
  if (bigMap.open) drawBigMap();
}
// ---- 大地圖（M 或 Tab，或點小地圖）：滾輪縮放、拖曳平移、「回到我的位置」 ----
const bigMap = { open: false, cx: 50, cz: 55, zoom: 1, drag: null };
const bmCanvas = $('bigmapCanvas'), bmCtx = bmCanvas?.getContext('2d');
function bigMapFit() { const r = bmCanvas.getBoundingClientRect(); return { W: r.width, H: r.height, s0: Math.min(r.width, r.height) / 400 }; }
function drawBigMap() {
  if (!bmCtx) return;
  const { W: BW, H: BH, s0 } = bigMapFit(), dpr = Math.min(2, devicePixelRatio);
  if (bmCanvas.width !== Math.round(BW * dpr) || bmCanvas.height !== Math.round(BH * dpr)) { bmCanvas.width = Math.round(BW * dpr); bmCanvas.height = Math.round(BH * dpr); }
  bmCtx.setTransform(dpr, 0, 0, dpr, 0, 0); bmCtx.clearRect(0, 0, BW, BH);
  const sc = s0 * bigMap.zoom;
  drawMapOn(bmCtx, { x0: bigMap.cx - BW / 2 / sc, z0: bigMap.cz - BH / 2 / sc, s: sc, W: BW, H: BH, big: true });
}
function toggleBigMap(on = !bigMap.open) {
  if (hallMode || !bmCanvas) return;
  bigMap.open = on; $('bigmap').classList.toggle('show', on);
  if (on) { S.blocked = true; keys.clear(); G.act = null; bigMap.zoom = 1; bigMap.cx = 50; bigMap.cz = 55; drawBigMap(); }
  else S.blocked = false;
}
if (bmCanvas) {
  bmCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = bmCanvas.getBoundingClientRect(), { W: BW, H: BH, s0 } = bigMapFit(), sc = s0 * bigMap.zoom;
    const mx = bigMap.cx + (e.clientX - r.left - BW / 2) / sc, mz = bigMap.cz + (e.clientY - r.top - BH / 2) / sc;
    bigMap.zoom = Math.min(5, Math.max(0.8, bigMap.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
    const s2 = s0 * bigMap.zoom; bigMap.cx = mx - (e.clientX - r.left - BW / 2) / s2; bigMap.cz = mz - (e.clientY - r.top - BH / 2) / s2;
    drawBigMap();
  }, { passive: false });
  bmCanvas.addEventListener('pointerdown', (e) => { bigMap.drag = [e.clientX, e.clientY, bigMap.cx, bigMap.cz]; bmCanvas.setPointerCapture(e.pointerId); });
  bmCanvas.addEventListener('pointermove', (e) => { if (!bigMap.drag) return; const sc = bigMapFit().s0 * bigMap.zoom; bigMap.cx = bigMap.drag[2] - (e.clientX - bigMap.drag[0]) / sc; bigMap.cz = bigMap.drag[3] - (e.clientY - bigMap.drag[1]) / sc; drawBigMap(); });
  bmCanvas.addEventListener('pointerup', () => { bigMap.drag = null; });
  $('bigmapClose').onclick = () => toggleBigMap(false);
  $('bigmapMe').onclick = () => { const p = inCave() ? CAVE : [player.x, player.z]; bigMap.cx = p[0]; bigMap.cz = p[1]; bigMap.zoom = Math.max(bigMap.zoom, 2); drawBigMap(); };
  $('bigmapZoomIn').onclick = () => { bigMap.zoom = Math.min(5, bigMap.zoom * 1.4); drawBigMap(); };
  $('bigmapZoomOut').onclick = () => { bigMap.zoom = Math.max(0.8, bigMap.zoom / 1.4); drawBigMap(); };
  mm.style.cursor = 'zoom-in'; mm.title = '點一下打開大地圖（M）';
  mm.addEventListener('click', () => toggleBigMap(true));
}
const ROAD_W_MM = 2.5, WATER_W_MM = 3.5;

// ---------------- 守層 Boss 戰：黑岩狼王・朔牙（boss.js、boss-hall.js） ----------------
let hallMode = BOSS_PAGE;
if (BOSS_PAGE) document.body.classList.add('hall');
const BOSS_STUB = { active: false, state: {}, wolves: [], allies: [], rainAmt: 0, raining: false, targets: () => [], inArc: () => [], update() {}, playerDown() {} };
const boss = !BOSS_PAGE ? BOSS_STUB : createBossFight(scene, {
  fx, heightAt, uTime: uHallTime, camera, sfx,
  player: () => ({ x: player.x, z: player.z, hp: P.hp, maxHp: P.maxHp, scent: S.scent, active: player.active, name: $('pName').textContent }),
  hurtPlayer: (dmg, { kbx = 0, kbz = 0, label = '' } = {}) => { if (P.iframe <= 0) { player.kbx += kbx; player.kbz += kbz; } hurtPlayer(dmg, null, label); },
  healPlayer: (amt) => { if (P.hp <= 0) return; P.hp = Math.min(P.maxHp, P.hp + amt); fx.number(player.x, heightAt(player.x, player.z) + 2.1, player.z, '+' + amt, 'heal'); },
  setPlayerScent: (v) => { S.scent = v; S.trail.length = 0; },
  shake: (v) => { S.shake = Math.max(S.shake, v); },
  toast, onEnd: (r) => showBossEnd(r)
});
// 主線分支旗標：玩家不在說明卡選——固定「標準」。分支照 boss.md 應由野外支線決定（任務還沒做，做了再從存檔帶入）；
// 測試用網址 ?boss=旗標（或舊的 ?flag=旗標）可以直接切。
function bossFlag() {
  const f = QS.get('boss') || QS.get('flag');
  return f && Object.hasOwn(BOSS_FLAGS, f) ? f : 'none';
}
// 廳內只留大廳自己的火盆與光柱：遠處營地／城內的點光關掉，省下每個像素的光源迴圈
const _lv = new THREE.Vector3();
function worldLights(on) {
  scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !o.userData.stand && o.getWorldPosition(_lv).z > HALL.z + 100) { if (!on) o.userData.hallOff = o.visible; o.visible = on ? (o.userData.hallOff ?? true) : false; } });
}
async function enterBoss(flagKey) {
  $('bossBrief').classList.remove('show');
  $('bossEnd').classList.remove('show');
  const ld = $('loading'); ld.classList.remove('hide');
  await prepareOnce((msg) => { ld.textContent = msg; });
  ld.classList.add('hide');
  if (!hallMode) worldLights(false);
  hallMode = true; document.body.classList.add('hall');
  setView('walk');
  [player.x, player.z] = ENTRY.inside;
  player.heading = Math.atan2(HALL.x - player.x, HALL.z - 12 - player.z);
  cam.yaw = player.heading + Math.PI; cam.pitch = 0.14; cam.dist = 10;
  P.hp = P.maxHp; P.lostAcc = 0; P.atk = null; P.combatT = 99; P.hurt = 0; P.dodge = null; P.dodgeCd = 0; P.iframe = 0; for (const k in P.cds) P.cds[k] = 0;
  S.scent = 0; S.trail.length = 0; player.active = true; player.stun = 0; player.kbx = player.kbz = 0;
  fx.clear(); highlight(null);
  boss.start(flagKey);
  camera.position.set(player.x + Math.sin(cam.yaw) * 9, 4, player.z + Math.cos(cam.yaw) * 9);
}
// 離開 Boss 頁：回主頁的黑岩關（?from=boss 讓主頁跳過登入與說明卡、直接站在城內廣場）
function exitBoss() { location.assign(inShell('./index.html?from=boss')); }
// 主頁：前往 boss.html（帶分支旗標）
function gotoBoss(flagKey) { location.assign(inShell(flagKey === 'none' ? './boss.html' : `./boss.html?boss=${encodeURIComponent(flagKey)}`)); }
let prepP = null;
const prepareOnce = (cb) => (prepP ||= boss.prepare(cb));
const TRAILHEAD_R = 3.2;
// ---------------- 任務追蹤：每幀給 quests.js 的世界狀態、追蹤框、小地圖記號 ----------------
let questMarks = [], questT = 0, questHtml = '';
function questWorld() {
  const ready = !Object.keys(missingFor(CR.inv)).length;
  return {
    px: player.x, pz: player.z,
    npc: (k) => { const n = npcs.list.find((m) => m.key === k); return n && !n.mv.hidden ? [n.n.group.position.x, n.n.group.position.z] : null; },
    inn: world.town?.inn ? { bed: world.town.inn.points.bed.p, board: world.town.inn.points.board.p } : {},
    hq: world.town?.hq ? { board: world.town.hq.points.board.p } : null,
    landmarks: LANDMARKS, trailhead: trailhead ? [trailhead.x, trailhead.z] : null,
    atTrailhead: player.active && nearTrailhead(),
    poi: poi ? { statue: [poi.statue.read.x, poi.statue.read.z], towerFoot: [poi.tower.foot.x, poi.tower.foot.z], pell: [poi.post.pell.talk.x, poi.post.pell.talk.z], orin: [poi.hut.orin.x, poi.hut.orin.z], lamb: [poi.lamb.x, poi.lamb.z], pen: [poi.hut.pen.x, poi.hut.pen.z] } : null,
    onTowerTop: !!poi?.tower.on, lambFollow: poi?.lamb.mode === 'follow' || poi?.lamb.mode === 'home', lambHome: poi?.lamb.mode === 'home',
    caveMouth: cave ? [cave.mouthOut.x, cave.mouthOut.z] : null, atCaveMouth: !!cave && (inCave() || cave.nearMouth(player.x, player.z)),
    caveNote: inCave() ? [cave.note.x, cave.note.z] : cave ? [cave.mouthOut.x, cave.mouthOut.z] : null, matsReady: ready, matText: matText(), crafted: !!CR.crafted
  };
}
// 玩家在這一層有沒有東西會隨著離頁不見（save-store.js 的 wouldLose）：外殼在他離開前提醒一次。Boss 頁看旅店存的任務
const bossQuest = SHELL && BOSS_PAGE ? loadSave()?.quest : null;
const holds = () => wouldLose({ craft: CR, stash: craftStash(), quest: BOSS_PAGE ? bossQuest : quests.serialize(), markers: S.markers.size });
let holdsT = 0;
function updateQuests(dt, W) {
  if (seed && (holdsT -= dt) <= 0) { holdsT = 0.5; seed.carries(holds()); }
  if (BOSS_PAGE) return;
  quests.update(W);
  questT -= dt;
  if (questT > 0 && !quests.dirty) return;
  questT = 0.25;
  questMarks = quests.markers(W);
  const h = quests.html(W);
  if (h !== questHtml) { questHtml = h; $('questBox').innerHTML = h; }
}
function nearTrailhead() { return !!trailhead && !hallMode && Math.hypot(player.x - trailhead.x, player.z - trailhead.z) < TRAILHEAD_R; }
function showBossEnd(r) {
  if (r.won) {                                       // 朔牙的常規掉落裡有兩種逆鬃素材：收進背包
    for (const [n, k] of r.drops) { const m = Object.keys(CRAFT.materials).find((x) => CRAFT.materials[x].name === n); if (m) CR.inv[m] += k; }
    saveCraft(CR); refreshCraft();
  }
  const m = Math.floor(r.time / 60), s = Math.floor(r.time % 60);
  $('beTitle').textContent = r.won ? '討伐成功：黑岩狼王・朔牙' : '攻略隊撤退';
  $('beTitle').className = r.won ? 'gold' : 'danger';
  $('beBody').innerHTML = r.won
    ? `用時 <b>${m}:${String(s).padStart(2, '0')}</b>・分支 <b>${r.flag}</b>・擊倒血狼 <b>${r.kills}</b> 隻<br>
       你的傷害貢獻 <b>${(r.mine * 100).toFixed(1)}%</b>・最後一擊 <b>${r.laName}</b>${r.la ? '　→ LA 獎勵 <b class="gold">孤狼之牙（Fang of the Lone Wolf）</b>' : ''}<br>
       EXP <b>${r.exp.toLocaleString()}</b>・Col <b>${r.col.toLocaleString()}</b><span style="opacity:.7;font-size:12px">（總池 × 6/36 人，依傷害貢獻分配${r.la ? '；LA +15% EXP' : ''}）</span><br>
       掉落：${r.drops.map(([n, k]) => `${n} ×${k}`).join('、')}<br>
       <span style="opacity:.75;font-size:12px">北側鐵門升起，通往上層的階梯顯現。</span>`
    : `用時 <b>${m}:${String(s).padStart(2, '0')}</b>・朔牙剩 <b>${r.bars}</b> 條血・分支 <b>${r.flag}</b><br>你的 HP 歸零。前兩段要靠緊，最後一條血要散開——再試一次。`;
  setTimeout(() => $('bossEnd').classList.add('show'), r.won ? 600 : 1200);
}
$('bossBtn').onclick = () => { if (!hallMode) $('bossBrief').classList.add('show'); };
$('bossGo').onclick = () => { if (BOSS_PAGE) { initAudio(); audio.ctx?.resume(); enterBoss(bossFlag()); } else gotoBoss(bossFlag()); };
$('bossCancel').onclick = () => { if (BOSS_PAGE && !boss.active) exitBoss(); else $('bossBrief').classList.remove('show'); };
$('beRetry').onclick = () => enterBoss(boss.state.flagKey || 'none');
$('beLeave').onclick = () => exitBoss();

// ---------------- 素材：掉落、採集、背包、托爾格訂製 ----------------
function refreshCraft() {
  $('craftStrip').innerHTML = stripHtml(CR);
  $('pName').textContent = armed() ? '劍士・逆鬃' : '劍士';
  if (player.sword) decorateSword(player.sword.group, armed());
}
function gainMats(got, x, y, z) {
  const parts = Object.entries(got).filter(([, n]) => n > 0);
  if (!parts.length) return;
  parts.forEach(([m, n], i) => { CR.inv[m] += n; fx.number(x, y + 2.4 + i * 0.35, z, `+${n} ${CRAFT.materials[m].name}`, 'label'); });
  saveCraft(CR); refreshCraft();
  tone({ freq: 660, dur: 0.12, gain: 0.06 }); tone({ freq: 990, dur: 0.18, gain: 0.05, delay: 0.08 });
  const done = !CR.crafted && !Object.keys(missingFor(CR.inv)).length;
  if (done) setTimeout(() => toast('素材齊了——回黑岩關找鍛冶場的托爾格（F 訂製）', 'ok'), 900);
}
function dropLoot(w, y) {
  const got = rollDrops(w.leader ? 'leader' : 'wolf');
  gainMats(got, w.x, y, w.z);
}
function startGather() {
  const g = G.near;
  if (!g || G.act || !player.active || P.atk) return false;
  if (S.simT < g.readyAt) { toast(`${CRAFT.gather[g.kind].name}已採空，約 ${Math.ceil(g.readyAt - S.simT)} 秒後再來`); return true; }
  G.act = g; G.t = 0; keys.clear();
  if (g.kind === 'resin') player.heading = Math.atan2(g.treeX - player.x, g.treeZ - player.z);
  return true;
}
function updateGather(dt) {
  // 最近的採集點
  let near = null, bd = Infinity;
  if (player.active && view.mode === 'walk') for (const g of gathers) { const d = Math.hypot(player.x - g.x, player.z - g.z); if (d < CRAFT.gather[g.kind].reachM && d < bd) { bd = d; near = g; } }
  G.near = near;
  for (const g of gathers) if (!g.full.visible && S.simT >= g.readyAt) g.setFull(true);
  const a = G.act;
  if (a) {
    const def = CRAFT.gather[a.kind];
    const broke = S.moving || P.atk || P.hurt > 0.3 || player.stun > 0 || !player.active || near !== a;
    if (broke) { G.act = null; toast(`${def.verb}中斷（要站定不動）`); }
    else {
      G.t += dt;
      if (Math.floor((G.t - dt) / 0.55) !== Math.floor(G.t / 0.55)) a.kind === 'iron' ? tone({ freq: 1500 + Math.random() * 300, type: 'square', dur: 0.05, gain: 0.05, filter: 2400 }) : tone({ freq: 340, type: 'sawtooth', dur: 0.12, gain: 0.03, filter: 900 });
      if (a.kind === 'iron' && Math.random() < dt * 6) fx.burst(a.x, heightAt(a.x, a.z) + 0.4, a.z, 3, { color: '#ffcf8a', speed: 2.2, life: 0.3, size: 0.35, up: 1.5 });
      if (G.t >= def.workS) {
        const [lo, hi] = def.yield, n = lo + Math.floor(Math.random() * (hi - lo + 1));
        G.act = null; a.readyAt = S.simT + def.respawnS; a.setFull(false);
        gainMats({ [a.kind]: n }, player.x, heightAt(player.x, player.z), player.z);
        toast(`${def.verb}完成：${CRAFT.materials[a.kind].name} +${n}（${def.name}約 ${Math.round(def.respawnS / 60)} 分鐘後恢復）`, 'ok');
      }
    }
  }
  // 提示
  const def = near && CRAFT.gather[near.kind];
  const key = G.act ? 'act' : near ? (S.simT < near.readyAt ? 'empty' : 'p') + near.kind + (S.stormPhase === 'storm' ? 's' : '') : '';
  if (key !== G.shown) {
    G.shown = key;
    const el = $('gatherPrompt');
    el.hidden = !key || key === 'act';
    if (near && key !== 'act') {
      const storm = S.stormPhase === 'storm';
      const risk = near.cave ? '洞裡的敲擊聲傳不出去・不加嗅跡' : near.kind === 'iron' ? (storm ? '雨中嗅跡不累積・⚡ 這裡是落雷點' : `嗅跡 +${def.scentPerS}/s・雨中不累積`) : `嗅跡 +${def.scentPerS}/s`;
      el.innerHTML = S.simT < near.readyAt ? `<b>${near.label || def.name}</b><span>已採空・約 ${Math.ceil((near.readyAt - S.simT) / 60)} 分鐘後恢復</span>`
        : `<kbd>E</kbd> ${def.verb}・<b>${near.label || def.name}</b><span>站定 ${def.workS} 秒・${risk}</span>`;
    }
  }
  $('gatherHold').style.display = G.act ? 'block' : 'none';
  if (G.act) { $('gatherLabel').textContent = `${CRAFT.gather[G.act.kind].verb}中…（移動即中斷）`; $('gatherFill').style.width = `${Math.min(100, G.t / CRAFT.gather[G.act.kind].workS * 100)}%`; }
}
function nearTorg() {
  const t = npcs.list.find((n) => n.key === 'torg');
  return !!t && Math.hypot(player.x - t.n.group.position.x, player.z - t.n.group.position.z) < 3.4;
}
function renderCraft() {
  $('craftCard').innerHTML = craftPanelHtml(CR);
  const make = $('craftMake'), eqb = $('craftEquip');
  if (make) make.onclick = () => {
    if (Object.keys(missingFor(CR.inv)).length || CR.crafted) return;
    for (const [m, n] of Object.entries(CRAFT.recipe)) CR.inv[m] -= n;
    CR.crafted = true; CR.equipped = true; saveCraft(CR); refreshCraft(); renderCraft();
    for (let k = 0; k < 4; k++) tone({ freq: 1800 - k * 120, type: 'square', dur: 0.06, gain: 0.06, filter: 3000, delay: k * 0.32 });
    toast('托爾格把「逆鬃」交給你——已裝備（劍根的倒齒朝向握柄）', 'ok');
  };
  if (eqb) eqb.onclick = () => { CR.equipped = !CR.equipped; saveCraft(CR); refreshCraft(); renderCraft(); };
  $('craftClose').onclick = closeCraft;
}
function openCraft() {
  if (craftOpen) return;
  craftOpen = true; S.blocked = true; keys.clear(); G.act = null;
  renderCraft();
  $('craftPanel').classList.add('show');
}
function closeCraft() {
  craftOpen = false; S.blocked = false; keys.clear();
  $('craftPanel').classList.remove('show');
}
$('craftStrip').onclick = () => { if (!hallMode && nearTorg()) openCraft(); };
refreshCraft();

// ---------------- 戰鬥 ----------------
const skillDef = (key) => CHOSEN.skills[key];
/** key: 'basic'（左鍵）或 0/1/2（palette.js 的技能 id）。quiet：冷卻中不出字（觸控的鈕自己看得到還要幾秒）。真的出招了才回傳 true。 */
function startAttack(key, quiet = false) {
  const def = skillDef(key);
  if (!def || !player.active || S.won || S.blocked || view.mode !== 'walk' || player.stun > 0 || P.hurt > 0.3 || !player.rig) return;
  if (P.atk) { if (key === 'basic' || P.atk.t / P.atk.def.dur < 0.7) return; } // 普通斬不打斷；技能可在收招時接
  if (P.cds[key] > 0) { if (key !== 'basic' && !quiet) toast(`${def.name}冷卻中（${P.cds[key].toFixed(1)} 秒）`); return; }
  // 軟鎖定：前方 120° 內最近的狼，轉身面向牠
  let best = null, bd = def.range + 2.5;
  const cands = hallMode ? boss.targets() : [...packs.packs.flatMap((p) => p.wolves).filter(packs.alive), ...animals.targets()];
  for (const w of cands) {
    const d = Math.hypot(w.x - player.x, w.z - player.z);
    const a = Math.atan2(w.x - player.x, w.z - player.z) - player.heading;
    if (d < bd && Math.cos(a) > -0.5) { bd = d; best = w; }
  }
  if (best) player.heading = Math.atan2(best.x - player.x, best.z - player.z);
  const tint = key === 'basic' ? '#cfe9ff' : lessons[key][5];
  P.atk = { key, def, t: 0, hit: false, tint, slashed: false };
  P.cds[key] = def.cd;
  setSwordInHand(true);
  if (key !== 'basic') { highlight(key); uiSound('note' + key); }
  return true;
}
/** 空白鍵閃避：往目前按的方向（相機座標）低身滑步；沒按方向就往後跳一步。 */
function startDodge() {
  const D = CHOSEN.dodge;
  if (!player.active || S.won || S.blocked || view.mode !== 'walk' || player.stun > 0 || P.hp <= 0 || P.dodge || P.dodgeCd > 0 || !player.rig) return;
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (touchMove.id !== null) { ix += touchMove.x; iz -= touchMove.y; }
  let dx, dz, back = false;
  if (Math.hypot(ix, iz) > 0.05) {
    const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw), rX = -fZ, rZ = fX;
    dx = fX * iz + rX * ix; dz = fZ * iz + rZ * ix;
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    player.heading = Math.atan2(dx, dz);
  } else { dx = -Math.sin(player.heading); dz = -Math.cos(player.heading); back = true; }
  P.atk = null;                                          // 閃避可以取消揮劍
  P.dodge = { t: 0, dx, dz, back, shown: false };
  P.dodgeCd = D.cd; P.iframe = D.iframe;
  player.kbx = 0; player.kbz = 0; player.speed = 0;
  fx.burst(player.x, heightAt(player.x, player.z) + 0.15, player.z, 10, { color: '#b9ad9a', speed: 2.2, life: 0.4, size: 0.45, up: 0.6 });
  footstep(S.surface);
  return true;
}
function updateCombat(dt) {
  for (const k in P.cds) P.cds[k] = Math.max(0, P.cds[k] - dt);
  P.dodgeCd = Math.max(0, P.dodgeCd - dt); P.iframe = Math.max(0, P.iframe - dt);
  P.combatT += dt;
  if (P.hurt > 0) P.hurt = Math.max(0, P.hurt - dt);
  const a = P.atk;
  if (a) {
    a.t += dt;
    const prog = a.t / a.def.dur;
    if (!a.slashed && prog >= 0.18) {
      a.slashed = true;
      fx.slash({ x: player.x, y: heightAt(player.x, player.z) + 1.15, z: player.z, heading: player.heading,
        roll: -a.def.roll, arcDeg: a.key === 2 ? 140 : a.def.arcDeg, range: a.def.range, // 垂直斬：視覺弧從頭頂劈到地面，判定仍是 55°
        dur: a.def.dur * 0.75, tint: a.tint });
      whoosh(a.key === 'basic' ? 1 : 0.8, a.key === 'basic' ? 0.2 : 0.32);
    }
    if (!a.hit && prog >= 0.45) {
      a.hit = true;
      const hits = hallMode ? boss.inArc(player.x, player.z, player.heading, a.def.range, a.def.arcDeg) : packs.inArc(player.x, player.z, player.heading, a.def.range, a.def.arcDeg);
      for (const w of hits) {
        const crit = Math.random() < 0.12;
        // 逆鬃：本原型的敵人全是狼類（血狼、首領、朔牙與大廳的血狼），倒齒加成一律適用
        const dmg = Math.round(a.def.dmg * (0.9 + Math.random() * 0.2) * (crit ? 1.5 : 1) * (armed() ? WPN.wolfDmgMult : 1));
        const push = a.def.push * (armed() ? WPN.wolfPushMult : 1);
        if (w.isBoss) {                                   // 狼王：鏈甲減傷／Switch 窗口加傷在 boss.js
          const res = boss.damage(w, dmg, player.x, player.z, { now: S.simT, who: 'player', windowExt: armed() ? WPN.bossWindowExtraS : 0 });
          const y = heightAt(w.hx, w.hz) + 2.4;
          if (res === 'immune') fx.number(w.hx, y, w.hz, '無效', 'immune');
          else { fx.number(w.hx, y, w.hz, String(w.lastDealt), crit || w.window ? 'crit' : ''); fx.burst(w.hx, y - 0.6, w.hz, 12, { color: a.tint, speed: 3.5, life: 0.5, size: 0.8, up: 1.5 }); hitSound(false); }
          continue;
        }
        const res = hallMode ? boss.damage(w, dmg, player.x, player.z, { push, knockdown: a.def.knockdown, now: S.simT })
          : packs.damage(w, dmg, player.x, player.z, { push, knockdown: a.def.knockdown, now: S.simT });
        if (res === 'hit' && a.def.knockdown && armed()) w.stagger += WPN.knockdownExtraS;   // 勾住不放
        const y = heightAt(w.x, w.z);
        fx.number(w.x, y + (w.leader ? 2.0 : 1.5), w.z, String(dmg), crit ? 'crit' : '');
        fx.burst(w.x, y + 0.9, w.z, 10, { color: a.tint, speed: 3, life: 0.45, size: 0.7, up: 1.5 });
        if (res === 'kill') {
          S.kills++; quests.emit('kill');
          fx.shatter(w.x, y, w.z, w.leader);
          if (!hallMode) { toast(`擊倒${w.name}（${w.leader ? 600 : 180} 秒後在巢穴重生）`); dropLoot(w, y); }
        }
        hitSound(res === 'kill');
      }
      const boarHits = hallMode ? [] : animals.inArc(player.x, player.z, player.heading, a.def.range, a.def.arcDeg);
      for (const b of boarHits) {                         // 野豬：逆鬃的倒齒加成只對狼，這裡不算
        const crit = Math.random() < 0.12, dmg = Math.round(a.def.dmg * (0.9 + Math.random() * 0.2) * (crit ? 1.5 : 1));
        const res = animals.damage(b, dmg, player.x, player.z, { push: a.def.push });
        const y = heightAt(b.x, b.z);
        fx.number(b.x, y + 1.4, b.z, String(dmg), crit ? 'crit' : '');
        fx.burst(b.x, y + 0.7, b.z, 10, { color: a.tint, speed: 3, life: 0.45, size: 0.7, up: 1.5 });
        if (res === 'kill') { fx.shatter(b.x, y, b.z, false); toast('打倒野豬（約 4 分鐘後林子裡會再出現一頭）'); gainMats(rollDrops('boar'), b.x, y, b.z); }
        hitSound(res === 'kill');
      }
      if (hits.length || boarHits.length) { P.combatT = 0; S.shake = Math.max(S.shake, a.key === 'basic' ? 0.08 : 0.16); }
    }
    if (prog >= 1) { P.atk = null; highlight(null); }
  }
  // 收劍：脫戰 3 秒後插回背上
  setSwordInHand(!!P.atk || P.combatT < CHOSEN.combatWindowS + 3);
  // 脫戰回血；回滿時失血累計歸零
  if (player.active && P.hp > 0 && P.combatT > CHOSEN.regenDelayS && P.hp < P.maxHp) {
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * CHOSEN.regenPctPerS * dt);
    if (P.hp >= P.maxHp) P.lostAcc = 0;
  }
}
function hurtPlayer(dmg, wolf, label = '') {
  if (!player.active || P.hp <= 0 || seed?.talking) return;       // 外殼：說話時玩家不能動，不會受傷
  if (P.iframe > 0) {                                   // 閃避無敵：不吃傷害，頭頂跳一次「閃避」
    if (!P.dodge?.shown) { fx.number(player.x, heightAt(player.x, player.z) + 2.3, player.z, '閃避', 'label'); if (P.dodge) P.dodge.shown = true; }
    return;
  }
  if (label) fx.number(player.x, heightAt(player.x, player.z) + 2.7, player.z, label, 'label');
  const cut = gearCut(CR.gear?.worn);                 // 黑鋼甲冑換來的防具：被咬的傷害打折
  if (cut > 0) dmg = Math.max(1, Math.round(dmg * (1 - cut)));
  P.hp = Math.max(0, P.hp - dmg);
  P.combatT = 0; P.hurt = 0.45; S.shake = Math.max(S.shake, 0.22);
  const y = heightAt(player.x, player.z);
  fx.number(player.x, y + 1.9, player.z, String(dmg), 'hurt');
  // 失血：每累計損失 10% 最大 HP，嗅跡 +10
  const r = bleedScent(P.lostAcc, dmg / P.maxHp);
  P.lostAcc = r.acc;
  if (r.scentGain > 0 && BUFF.salve > 0) fx.number(player.x, y + 2.3, player.z, '草膏止血', 'label');
  else if (r.scentGain > 0) {
    S.scent = Math.min(DESIGN.scentMax, S.scent + r.scentGain);
    fx.number(player.x, y + 2.3, player.z, `嗅跡 +${r.scentGain}`, 'scent');
  }
  tone({ freq: 180, type: 'sawtooth', dur: 0.18, gain: 0.1, filter: 900, glide: [[90, 0.15]] });
  if (P.atk && P.atk.key === 'basic') { P.atk = null; highlight(null); } // 普通斬會被咬斷，技能不會
  if (P.hp <= 0 && hallMode) { player.active = false; P.atk = null; highlight(null); boss.playerDown(); return; }
  if (P.hp <= 0) {
    player.active = false; P.atk = null; highlight(null);
    $('caught').classList.add('show');
    setTimeout(() => { $('caught').classList.remove('show'); respawn(true); player.active = true; }, 2400);
  }
}

// ---------------- 遊戲邏輯 ----------------
function respawn(caught, full = false) {
  if (BOSS_PAGE) { enterBoss(boss.state.flagKey || 'none'); return; }   // Boss 頁的「重新開始」＝重打這一場
  player.kbx = player.kbz = 0;
  player.x = CAMP[0] + 1; player.z = CAMP[1] - 3; player.heading = Math.PI; player.speed = 0; player.stun = 0;
  S.scent = 0; S.trail.length = 0; S.idleTime = 0; S.level = 0;
  P.hp = P.maxHp; P.lostAcc = 0; P.combatT = 99; P.atk = null; P.hurt = 0; P.dodge = null; P.dodgeCd = 0; P.iframe = 0; for (const k in P.cds) P.cds[k] = 0;
  highlight(null); fx.clear();
  packs.resetAll();
  if (full) { S.markers.clear(); world.markers.forEach((m) => { m.done = false; }); S.runTime = 0; S.maxScent = 0; S.caught = 0; S.kills = 0; S.won = false; }
  if (caught) S.caught++;
  cam.yaw = 0;
}

/** 這一層自己的暴風雨時程。handed：剛從外殼交還回來。 */
function ownStorm(handed) {
  const ph = stormPhaseAt(S.weatherT, storms);
  if (!handed || ph.phase === 'clear') return ph;
  S.weatherT = ph.next.end;
  return stormPhaseAt(S.weatherT, storms);
}
function updateWeather(dt) {
  S.weatherT += dt * S.speed;
  // 風向：每 15 分鐘（天氣時鐘）更新一次預報
  const slot = Math.floor(S.weatherT / DESIGN.forecastIntervalS);
  if (slot !== S.windSlot) {
    const prev = S.wind;
    S.windSlot = slot; S.wind = windForSlot(slot);
    if (prev !== S.wind && S.runTime > 1) toast(`風旗塔更新風向預報：轉為${DIR_ZH[S.wind]}風（從${DIR_ZH[S.wind]}方吹來）`);
  }
  const gustBase = (DESIGN.windSpeedRange[0] + DESIGN.windSpeedRange[1]) / 2;
  const gust = gustBase + Math.sin(S.weatherT * 0.013) * 1.8 + Math.sin(performance.now() * 0.0007) * 0.7;
  S.windSpeed = Math.min(14, Math.max(DESIGN.windSpeedRange[0], gust) + S.stormAmt * 5);
  // 暴風雨相位。外殼裡跟世界的天氣走（seed-world.js）；交還給這一層的時程時，不從一場雨的中間開始
  const was = S.world, ph = (S.world = seed?.weather(dt, S.simmed ? S.stormPhase : null) ?? null) ?? ownStorm(was);
  S.simmed = true;
  if (ph.phase !== S.stormPhase) {
    const prev = S.stormPhase;
    S.stormPhase = ph.phase;
    if (ph.phase === 'warning') { bells(); toast('🔔🔔🔔 風旗塔連敲三聲鐘、升起黑旗：90 秒後暴風雨', 'warn'); }
    if (ph.phase === 'storm') {
      S.scent = 0; S.trail.length = 0; S.nextStrike = 2;
      toast('⛈ 暴風雨：所有人嗅跡歸零、雨中不累積；能見度 20 m、氣溫 −4°C；小心黑岩高點落雷', 'storm');
    }
    if (prev === 'storm' && ph.phase === 'clear') {
      S.surgeT = DESIGN.postStormSurgeS;
      toast('雨停了——60 秒內狼群全面出巢（血狼數量 +50%）', 'danger');
      packs.packs.forEach((p, i) => howl(p, i * 0.4));
    }
  }
  S.stormUntil = ph.until; S.nextStorm = ph.next;
  const targetAmt = ph.phase === 'storm' ? 1 : 0;
  S.stormAmt += (targetAmt - S.stormAmt) * (S.world?.snap ? 1 : Math.min(1, dt * 0.6));
  if (S.world || S.gray || S.mist) {              // 陰天與冷霧：只有外殼裡會有，十幾秒慢慢變
    const k = S.world?.snap ? 1 : Math.min(1, dt * 0.15), ease = (a, b) => (Math.abs(b - a) < 0.002 ? b : a + (b - a) * k);
    S.gray = ease(S.gray, S.world?.gray ?? 0); S.mist = ease(S.mist, S.world?.mist ?? 0);
    if (S.world) S.speed = 1;                     // 倒數照真的秒數
  }
  if (S.surgeT > 0) S.surgeT = Math.max(0, S.surgeT - dt);
}

function updateLightning(dt) {
  if (S.stormPhase !== 'storm') { S.strike = null; world.showStrikeWarning(0, 0, 0); return; }
  S.nextStrike -= dt;
  if (!S.strike && S.nextStrike <= 0) {
    const pts = world.strikePoints;
    const near = pts.slice().sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
    const p = Math.random() < 0.6 ? near[0] : pts[Math.floor(Math.random() * pts.length)];
    S.strike = { x: p.x + (Math.random() - 0.5) * 6, z: p.z + (Math.random() - 0.5) * 6, warn: DESIGN.lightningWarnS, bolt: 0 };
    const [a, b] = CHOSEN.lightningIntervalS; S.nextStrike = a + Math.random() * (b - a);
  }
  if (S.strike) {
    const st = S.strike;
    if (st.warn > 0) {
      st.warn -= dt;
      world.showStrikeWarning(st.x, st.z, Math.max(0.001, st.warn));
      if (st.warn <= 0) {
        st.bolt = 0.35; S.flash = calm() ? 0.15 : 1;
        world.showStrikeWarning(0, 0, 0);
        const d = Math.hypot(st.x - player.x, st.z - player.z);
        thunder(d);
        if (d < CHOSEN.lightningRadiusM && player.active) { player.stun = CHOSEN.lightningStunS; S.shake = 0.6; toast('⚡ 被落雷震倒！黑岩高點在雷雨中很危險', 'danger'); }
      }
    } else {
      st.bolt -= dt;
      world.showBolt(st.x, st.z, Math.max(0, st.bolt / 0.35));
      if (st.bolt <= 0) { world.showBolt(st.x, st.z, 0); S.strike = null; }
    }
  }
}

/** 閃避姿勢：重心壓低、上身前傾（往後跳時微後仰）、雙臂往後帶。 */
function dodgePose(bones, u, back) {
  const { hips, spine, leftArm: lArm, rightArm: rArm } = bones;
  if (!hips || !spine) return;
  const w = Math.sin(Math.PI * u);
  hips.position.y -= 0.22 * w;
  spine.rotation.x += (back ? -0.22 : 0.55) * w;
  if (lArm) lArm.rotation.x += 0.7 * w;
  if (rArm) rArm.rotation.x += 0.7 * w;
}
// 三招各自的揮劍動作：在共用骨架的 updatePose 之後覆寫右臂／脊椎（不改共用模組）
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = THREE.MathUtils.lerp;
function skillPose(bones, key, p) {
  const { hips, spine, leftArm: lArm, leftForeArm: lFore, rightArm: rArm, rightForeArm: rFore } = bones;
  if (!hips || !spine || !rArm) return;
  const w = ease(p / 0.25) * (1 - ease((p - 0.72) / 0.28));   // 進入與收招的混合權重
  const s = ease((p - 0.25) / 0.33);                         // 0 蓄力 → 1 揮完
  const set = (o, ax, v) => { o.rotation[ax] = lerp(o.rotation[ax], v, w); };
  if (key === 0) {        // 水平斬：手臂平舉，由右後方橫掃到左前方，身體大幅扭轉
    set(rArm, 'x', -1.5); set(rArm, 'y', lerp(1.15, -1.1, s)); set(rArm, 'z', 0.15);
    set(rFore, 'x', -0.12);
    set(spine, 'y', lerp(0.75, -0.85, s));
    set(lArm, 'x', -0.55); set(lArm, 'y', lerp(-0.3, 0.5, s));
  } else if (key === 1) { // 斜斬：從右肩上方斜劈到左腰
    set(rArm, 'x', lerp(-2.7, -0.45, s)); set(rArm, 'y', lerp(-0.45, 0.85, s)); set(rArm, 'z', lerp(0.55, -0.15, s));
    set(rFore, 'x', lerp(-0.7, -0.1, s));
    set(spine, 'y', lerp(0.55, -0.6, s)); set(spine, 'x', lerp(-0.08, 0.22, s));
  } else if (key === 2) { // 垂直斬：雙手高舉過頭，直劈到地，身體前壓、重心下沉
    set(rArm, 'x', lerp(-3.0, -0.3, s)); set(rArm, 'y', 0.25); set(rArm, 'z', 0.1);
    set(rFore, 'x', lerp(-0.5, -0.05, s));
    set(lArm, 'x', lerp(-2.8, -0.5, s)); set(lArm, 'y', -0.45); set(lFore, 'x', lerp(-0.6, -0.2, s));
    set(spine, 'x', lerp(-0.18, 0.42, s)); set(spine, 'y', 0);
    hips.position.y -= 0.07 * s * w;
  }
}

function updatePlayer(dt) {
  let ix = 0, iz = 0;
  if (player.active && player.stun <= 0 && !S.won && !S.blocked && !seed?.talking) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    if (touchMove.id !== null) { ix += touchMove.x; iz -= touchMove.y; }
  }
  const tin = tour ? tour.input(cam.yaw) : null;
  if (tin) { ix += tin.ix; iz += tin.iz; }
  const len = Math.hypot(ix, iz);
  S.surface = surfaceAt(player.x, player.z);
  const inWater = S.surface === 'water';
  const wantRun = (tin?.run || keys.has('ShiftLeft') || keys.has('ShiftRight') || (touchMove.id !== null && len > 0.95)) && !inWater;
  let target = 0, mx = 0, mz = 0;
  if (len > 0.05) {
    const n = Math.min(1, len);
    const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw);   // 相機前方
    const rX = -fZ, rZ = fX;                                     // 相機右方
    mx = (fX * iz + rX * ix) / len; mz = (fZ * iz + rZ * ix) / len;
    target = (wantRun ? CHOSEN.runSpeed : CHOSEN.walkSpeed) * n * (inWater ? CHOSEN.waterSpeedMult : 1);
    if (P.atk) target *= 0.35;                     // 揮劍時只能小步移動、不轉身
    if (hallMode && boss.raining && Math.hypot(player.x - HALL.x, player.z - HALL.z) < HALL.wetR) target *= 0.9; // 灌雨中的中央濕地：位移 −10%
    const want = Math.atan2(mx, mz);
    let diff = want - player.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!P.atk) player.heading += diff * Math.min(1, dt * 10);
    player.turnBank += (Math.max(-1, Math.min(1, diff * 2)) - player.turnBank) * Math.min(1, dt * 6);
  } else player.turnBank *= 1 - Math.min(1, dt * 6);
  player.speed += (target - player.speed) * Math.min(1, dt * (target > player.speed ? 7 : 10));
  if (player.stun > 0) { player.stun -= dt; player.speed *= 0.8; }
  const mvA = P.atk && len > 0.05 ? Math.atan2(mx, mz) : player.heading;
  let vx = Math.sin(mvA) * player.speed, vz = Math.cos(mvA) * player.speed;
  if (P.dodge) {                                         // 閃避：前快後慢的滑步，覆蓋一般移動
    const Dg = CHOSEN.dodge, d = P.dodge;
    d.t += dt;
    const u = Math.min(1, d.t / Dg.dur), v = Dg.dist / Dg.dur * 2 * (1 - u);
    vx = d.dx * v; vz = d.dz * v; player.speed = 0;
    if (d.t >= Dg.dur) P.dodge = null;
  }
  const ox = player.x, oz = player.z;
  player.x += vx * dt; player.z += vz * dt;
  player.x += player.kbx * dt; player.z += player.kbz * dt;     // 擊退（Boss 招式）
  { const fr = Math.max(0, 1 - dt * 6); player.kbx *= fr; player.kbz *= fr; }
  if (hallMode) [player.x, player.z] = hallCollide(player.x, player.z, 0.45);
  else for (const c of world.colliders) {
    const dx = player.x - c.x, dz = player.z - c.z, d = Math.hypot(dx, dz);
    if (d < c.r && d > 1e-4) { player.x = c.x + dx / d * c.r; player.z = c.z + dz / d * c.r; }
  }
  // 主城的牆與建築（軸對齊方塊）：從最淺的一邊推出去
  if (!hallMode) for (const b of world.boxes) {
    if (b.off) continue;                            // 打開的門
    if (player.x > b.x0 && player.x < b.x1 && player.z > b.z0 && player.z < b.z1) {
      const l = player.x - b.x0, r = b.x1 - player.x, n = player.z - b.z0, f = b.z1 - player.z, m = Math.min(l, r, n, f);
      if (m === l) player.x = b.x0; else if (m === r) player.x = b.x1; else if (m === n) player.z = b.z0; else player.z = b.z1;
    }
  }
  // 可走範圍：狼之原（±lim）＋城門外的緩坡＋城牆內；出界就沿邊滑動
  const lim = MAP_HALF - 4;
  const xMax = (z) => (Math.abs(z) <= FOREST.z1 + 4 ? FOREST.x1 : lim);   // 東側森林帶可以一直走到 x 236
  const okPos = (x, z) => x >= -lim && x <= xMax(z) && z >= -lim && (z <= lim || (z <= TOWN.z1 - 1.6 && Math.abs(x) <= (z > TOWN.z0 ? TOWN.x1 - 1.6 : 60))) && !scenery.cliff?.blocks(x, z);   // 北側崖腳的崩積錐與崖壁
  if (poi?.tower.on) [player.x, player.z] = poi.clamp(player.x, player.z, ox, oz);   // 瞭望塔頂：矮牆圈內
  if (inCave()) [player.x, player.z] = cave.clamp(player.x, player.z, ox, oz);   // 洞內：只能走洞室與通道
  else if (!hallMode && !okPos(player.x, player.z)) {
    if (okPos(ox, player.z)) player.x = ox; else if (okPos(player.x, oz)) player.z = oz; else { player.x = ox; player.z = oz; }
  }
  S.moving = player.speed > 0.4;
  S.running = S.moving && wantRun && player.speed > CHOSEN.walkSpeed + 0.4;
  S.idleTime = S.moving ? 0 : S.idleTime + dt;

  // 步伐
  const prevPhase = player.walkPhase;
  player.walkPhase += dt * player.speed * 2.05;
  if (Math.floor(prevPhase / Math.PI) !== Math.floor(player.walkPhase / Math.PI) && S.moving) footstep(S.surface);

  const ground = heightAt(player.x, player.z);
  player.group.position.set(player.x, ground, player.z);
  player.group.rotation.y = player.heading;
  if (player.rig?.updatePose) {
    const a = P.atk;
    player.rig.updatePose({
      speed: Math.min(1, player.speed / 6.4), walkPhase: player.walkPhase, time: performance.now() / 1000,
      combatReady: !!a || inCombat(), turnBank: player.turnBank * 0.5,
      attackType: a ? (a.key === 'basic' ? 'attack' : 'skill') : 'none',
      attackProg: a ? Math.min(1, a.t / a.def.dur) : 0
    });
    if (a && a.key !== 'basic' && player.rig.bones) skillPose(player.rig.bones, a.key, Math.min(1, a.t / a.def.dur));
    if (P.dodge && player.rig.bones) dodgePose(player.rig.bones, Math.min(1, P.dodge.t / CHOSEN.dodge.dur), P.dodge.back);
    if (!a && !P.dodge && player.rig.bones) seed?.pose(player.rig.bones);
  }
  if (player.stun > 0) player.group.rotation.z = Math.sin(player.stun * 20) * 0.08; else player.group.rotation.z = 0;
}

function updateScent(dt) {
  const inStorm = hallMode ? boss.raining : S.stormPhase === 'storm';
  S.rate = player.active && !inTown(player.x, player.z) ? scentRate({ surface: S.surface, moving: S.moving, running: S.running, idleTime: S.idleTime, inStorm, inCombat: inCombat(), combatPerS: combatGain() }) : 0;
  if (G.act && !G.act.cave && !inStorm && player.active && !inTown(player.x, player.z)) S.rate += CRAFT.gather[G.act.kind].scentPerS;   // 採集：敲擊聲與新鮮樹脂味
  // 炭火亭的薄荷茶：效果期間嗅跡累積（正的速率）打折；止血草膏見 hurtPlayer
  S.forestK = hallMode ? 0 : forestK(player.x, player.z);
  if (S.forestK > 0.5 && S.rate > 0) S.rate *= FOREST_SCENT;    // 針葉人狼森林：林內氣味散不掉，累積 ×1.5
  if (BUFF.mint > 0 && S.rate > 0) S.rate *= SHOP.meals.mint.mult;
  if (player.active) { BUFF.mint = Math.max(0, BUFF.mint - dt); BUFF.salve = Math.max(0, BUFF.salve - dt); }
  S.scent = stepScent(S.scent, S.rate, dt);
  if (inStorm) S.scent = 0;
  S.maxScent = Math.max(S.maxScent, S.scent);
  // 嗅跡點：只在草地上留下（碎石不吸氣味、溪水沖掉），雨中不留
  if (!inStorm && S.moving && S.surface === 'grass' && S.scent > 0 && Math.hypot(player.x - S.lastTrailX, player.z - S.lastTrailZ) >= CHOSEN.trailSpacingM) {
    S.trail.push({ x: player.x, z: player.z, t: S.runTime });
    S.lastTrailX = player.x; S.lastTrailZ = player.z;
  }
  while (S.trail.length && S.runTime - S.trail[0].t > CHOSEN.trailLifeS) S.trail.shift();
  if (S.trail.length > 400) S.trail.splice(0, S.trail.length - 400);
  const lv = scentLevel(S.scent);
  if (lv !== S.level && hallMode) S.level = lv;
  if (lv !== S.level) {
    if (lv > S.level && lv === 1) toast('嗅跡 ≥ 40：在狼群上風 100 m 內就會被循跡', 'warn');
    if (lv > S.level && lv === 2) toast('嗅跡 ≥ 70：追蹤範圍擴為 200 m，首領會召集合流', 'danger');
    S.level = lv;
  }
}

function updateObjectives(dt) {
  if (!player.active || S.won) return;
  let near = null;
  for (const m of world.markers) if (!m.done && Math.hypot(player.x - m.pos[0], player.z - m.pos[1]) < 2.8) near = m;
  if (near) {
    S.markerHold += dt;
    if (S.markerHold >= 2) {
      near.done = true; S.markers.add(near.id); S.markerHold = 0;
      tone({ freq: 880, dur: 0.5, gain: 0.12 }); tone({ freq: 1320, dur: 0.6, gain: 0.08, delay: 0.12 });
      toast(`拓下「${near.name}」的舊路標（${S.markers.size}/3）`);
    }
  } else S.markerHold = 0;
  $('hold').style.display = near ? 'block' : 'none';
  $('holdFill').style.width = `${Math.min(100, S.markerHold / 2 * 100)}%`;
  if (Math.hypot(player.x - GOAL[0], player.z - GOAL[1]) < 5) {
    if (S.markers.size === 3) win();
    else if (toastTimer <= 0) toast(`北側石拱門：還差 ${3 - S.markers.size} 枚舊路標`);
  }
}

function win() {
  S.won = true;
  $('rTime').textContent = fmtClock(S.runTime);
  $('rMax').textContent = Math.round(S.maxScent);
  $('rCaught').textContent = S.caught;
  $('rKills').textContent = S.kills;
  const title = S.maxScent < 40 ? '無味行者（全程未觸發循跡門檻）' : S.caught === 0 ? '讀風者' : '狼之原生還者';
  $('rTitle').textContent = title;
  $('finish').classList.add('show');
  [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 1.2, gain: 0.1, delay: i * 0.18 }));
}

function handlePackEvents(events) {
  for (const ev of events) {
    if (ev.type === 'track') { toast(`⚠ ${ev.pack.name}聞到你了——從下風處循跡包抄（遠方一聲狼嚎）`, 'warn'); howl(ev.pack); }
    if (ev.type === 'hunt') { toast('⚠ 血狼首領召集嚎叫：200 m 內狼群合流（兩聲連續狼嚎）', 'danger'); const p = packs.packs.find((x) => x.leader) || ev.pack || packs.packs[0]; howl(p); howl(p, 1.9); }
    if (ev.type === 'lost') toast(`${ev.pack.name}失去你的氣味，回巢了`);
    if (ev.type === 'safe') toast(`${ev.pack.name}在城外停下了腳步，掉頭回巢（城牆外 ${CHOSEN.townSafeM} m 內狼不追）`, 'ok');
    if (ev.type === 'surge-spot') { toast(`⚠ 出巢潮中的${ev.pack.name}看見你了！`, 'danger'); howl(ev.pack); }
    if (ev.type === 'bite') hurtPlayer(ev.dmg, ev.wolf);
    if (ev.type === 'respawn' && ev.wolf.leader) toast('血狼首領回到了巢穴');
  }
}

// ---------------- HUD 更新 ----------------
function updateHUD() {
  const sc = Math.round(S.scent);
  $('scentNum').textContent = sc;
  $('scentFill').style.width = `${S.scent}%`;
  const r = S.rate;
  $('scentRate').textContent = (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r).toFixed(1) + '/s';
  $('scentRate').className = r > 0 ? 'up' : r < 0 ? 'down' : '';
  const why = S.stormPhase === 'storm' ? '雨中不累積'
    : G.act ? `${CRAFT.gather[G.act.kind].verb}中 +${CRAFT.gather[G.act.kind].scentPerS}/s`
    : inCombat() ? (S.surface === 'water' ? `戰鬥中 +${combatGain()}−4/s` : S.surface === 'gravel' && S.moving ? `戰鬥中 +${combatGain()}−1/s` : `戰鬥中 +${combatGain()}/s`)
    : S.surface === 'water' ? '站在溪水裡 −4/s'
    : S.surface === 'gravel' ? (S.running ? '碎石路奔跑 +2−1' : S.moving ? '碎石路 −1/s' : (S.idleTime >= 10 ? '靜止 10 秒 −1/s' : `靜止 ${Math.floor(S.idleTime)}/10 秒`))
    : S.running ? '奔跑 +2/s' : S.moving ? (S.forestK > 0.5 ? '走林地 +1/s' : '走草地 +1/s') : (S.idleTime >= 10 ? '靜止 10 秒 −1/s' : `靜止 ${Math.floor(S.idleTime)}/10 秒`);
  $('surface').textContent = `${S.forestK > 0.5 && S.surface === 'grass' ? '林地' : SURF_ZH[S.surface]}・${why}${S.forestK > 0.5 && S.rate > 0 ? '・林內 ×1.5' : ''}`;
  const lv = scentLevel(S.scent);
  $('scentState').textContent = lv === 2 ? '≥70 合流獵殺範圍 200 m' : lv === 1 ? '≥40 上風 100 m 內會被循跡' : '低於 40：不會被循跡';
  $('scentState').className = ['ok', 'warn', 'danger'][lv];
  // 風
  const b = bearingOf(S.wind);
  $('windArrow').style.transform = `rotate(${b}deg)`; // 箭頭指向下風（風吹去的方向）
  $('windText').textContent = `${DIR_ZH[S.wind]}風 ${S.windSpeed.toFixed(1)} m/s`;
  const nextSlotAt = (S.windSlot + 1) * DESIGN.forecastIntervalS;
  $('forecast').textContent = `下次預報 ${DIR_ZH[windForSlot(S.windSlot + 1)]}風・${fmtClock((nextSlotAt - S.weatherT) / S.speed)} 後（天氣時鐘 ${fmtClock(nextSlotAt - S.weatherT)}）`;
  // 暴風雨
  let st;
  if (S.world && S.stormPhase === 'storm') st = '⛈ 暴風雨中';                // 外殼：沒有預報，不寫還剩多久
  else if (S.stormPhase === 'storm') st = `⛈ 暴風雨中・剩 ${fmtClock(S.stormUntil / S.speed)}（天氣時鐘 ${fmtClock(S.stormUntil)}）`;
  else if (S.stormPhase === 'warning') st = `🔔 雨前預警・${Math.ceil(S.stormUntil / S.speed)} 秒後下雨（黑旗已升）`;
  else if (S.surgeT > 0) st = `🐺 雨停出巢潮・剩 ${Math.ceil(S.surgeT)} 秒`;
  else if (S.world) st = `${S.world.name}・黑旗升起後 90 秒下雨`;
  else st = `下一場暴風雨：${fmtClock(S.stormUntil / S.speed)} 後預警（天氣時鐘 ${fmtClock(S.stormUntil)}）`;
  $('storm').textContent = st;
  $('storm').className = S.stormPhase === 'clear' ? (S.surgeT > 0 ? 'danger' : '') : S.stormPhase === 'warning' ? 'warn' : 'storm';
  $('clock').textContent = `${towerClockLabel()}・天氣時鐘 ${fmtClock(S.weatherT)}・${S.speed}×`;
  $('temp').textContent = `${(THREE.MathUtils.lerp(DESIGN.baseTempDayC, DESIGN.baseTempNightC, DAY.night) - S.stormAmt * DESIGN.stormTempDropC).toFixed(1)}°C`;
  // 狼群
  $('packs').innerHTML = packs.packs.map((p) => {
    const c = packs.centroid(p), d = Math.hypot(c[0] - player.x, c[1] - player.z);
    const up = isUpwind([player.x, player.z], c, S.wind);
    const mode = { rest: '休息', track: '循跡中', hunt: '合流獵殺', return: '回巢', surge: '出巢巡獵' }[p.mode];
    const cls = p.mode === 'hunt' ? 'danger' : p.mode === 'track' || p.mode === 'surge' ? 'warn' : '';
    const lose = (p.mode === 'track' || p.mode === 'hunt') && p.lowTimer > 0 ? `・失跡 ${Math.ceil(DESIGN.loseTrackS - p.lowTimer)}s` : '';
    return `<div class="${cls}">${p.name}${p.leader ? '（含首領）' : ''}：${mode}${lose}・${Math.round(d)} m・你在${up ? '<b>上風</b>' : '下風／側風'}</div>`;
  }).join('');
  if (hallMode) $('objective').innerHTML = '守層 Boss 戰：<b>黑岩狼王・朔牙</b>（6 人小隊）';
  else $('objective').innerHTML = `舊路標 ${S.markers.size}/3 ${MARKERS.map((m) => (S.markers.has(m.id) ? '◆' : '◇')).join('')}・${S.markers.size === 3 ? '前往北側石拱門！' : '拓下三根石柱上的舊路標'}・${fmtClock(S.runTime)}`;
  // 邊緣氣味霧
  const fog = $('scentfog');
  const anyHunt = packs.packs.some((p) => p.mode === 'hunt'), anyTrack = packs.packs.some((p) => p.mode === 'track');
  fog.className = anyHunt ? 'hunt' : anyTrack ? 'track' : '';
  { const lf = $('lightning'), on = S.flash > 0.002; lf.style.opacity = on ? S.flash : 0; if (lf.hidden === on) lf.hidden = !on; }   // 不閃時整層藏起來，不佔合成
  // HP 與戰鬥
  const hpPct = P.hp / P.maxHp * 100;
  $('hpFill').style.width = `${hpPct}%`;
  $('hpFill').className = hpPct <= 20 ? 'red' : hpPct <= 50 ? 'amber' : '';
  $('hpNum').textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
  $('combatTag').classList.toggle('on', inCombat() && S.stormPhase !== 'storm');
  $('combatTag').textContent = `戰鬥中・+${combatGain()}/s`;
  $('hurt').style.opacity = String(Math.min(1, P.hurt * 1.6 + (hpPct < 25 && player.active ? 0.25 : 0)));
  // 技能欄：冷卻環（沿用第 1 層 #skill-bar.busy 的 --ready 樣式）
  let busy = !!P.atk;
  for (const b of skillBar.children) {
    const id = lessons.findIndex((l) => b.title.startsWith(l[1]));
    if (id < 0) continue;
    const cd = P.cds[id], ready = cd > 0 ? (1 - cd / CHOSEN.skills[id].cd) * 100 : 100;
    if (cd > 0) busy = true;
    b.style.setProperty('--ready', `${ready.toFixed(1)}%`);
  }
  skillBar.classList.toggle('busy', busy);
}

// ---------------- 相機與光影 ----------------
const tmpV = new THREE.Vector3();
const bgColor = new THREE.Color();
function setView(mode, spot = null) {
  if (hallMode && mode === 'bird') { toast('Boss 戰中不能切鳥瞰'); return; }
  if (inCave() && mode === 'bird') { toast('洞裡看不到天空——先出洞再切鳥瞰'); return; }
  view.mode = mode;
  view.spot = spot;
  if (mode === 'bird') {
    const at = spot ? SPOTS[spot].pos : [player.x, player.z];
    view.fx = at[0]; view.fz = at[1];
    view.yaw = spot ? SPOTS[spot].yaw : cam.yaw;
    if (!spot) view.dist = 120;
    keys.clear(); P.atk = null; highlight(null);
  }
  $('vWalk').classList.toggle('on', mode === 'walk');
  $('vBird').classList.toggle('on', mode === 'bird' && !spot);
  document.querySelectorAll('[data-spot]').forEach((b) => b.classList.toggle('on', b.dataset.spot === spot));
  $('birdNote').hidden = mode !== 'bird';
  document.body.classList.toggle('bird', mode === 'bird');
}
$('vWalk').onclick = () => setView('walk');
$('vBird').onclick = () => setView('bird');
document.querySelectorAll('[data-spot]').forEach((b) => { b.onclick = () => { setView('bird', b.dataset.spot); view.dist = b.dataset.spot === 'plain' ? 150 : 70; }; });

function updateBirdCamera(dt) {
  // WASD 平移觀測點（以畫面方向為準）
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (ix || iz) {
    const sp = view.dist * 0.9 * dt;
    const fX = -Math.sin(view.yaw), fZ = -Math.cos(view.yaw);
    view.fx = Math.max(-MAP_HALF, Math.min(FOREST.x1, view.fx + (fX * iz - fZ * ix) * sp));
    view.fz = Math.max(-MAP_HALF, Math.min(TOWN.z1, view.fz + (fZ * iz + fX * ix) * sp));
    if (view.spot) { view.spot = null; document.querySelectorAll('[data-spot]').forEach((b) => b.classList.remove('on')); }
  }
  const fy = heightAt(view.fx, view.fz);
  tmpV.set(view.fx + Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist,
    fy + Math.sin(view.pitch) * view.dist,
    view.fz + Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist);
  camera.position.lerp(tmpV, Math.min(1, dt * 4));
  camera.lookAt(view.fx, fy, view.fz);
}
function updateCamera(dt) {
  if (view.mode === 'bird') return updateBirdCamera(dt);
  if (!hallMode && seed?.talkCamera(dt)) return;   // 外殼：談話時的鏡頭（seed-screen.js）
  const py = heightAt(player.x, player.z) + 1.5;
  // 林內：相機拉近，免得卡進雲杉低垂的枝層（滾輪設定的距離不變，出林就回來）
  S.camForest = (S.camForest ?? cam.dist) + (Math.min(cam.dist, THREE.MathUtils.lerp(cam.dist, 4.2, S.forestDark || 0)) - (S.camForest ?? cam.dist)) * Math.min(1, dt * 3);
  const dist = Math.min(cam.dist, S.camForest, inCave() ? 6.5 : 99);
  const cx = player.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * dist;
  const cz = player.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * dist;
  let cy = py + Math.sin(cam.pitch) * dist;
  cy = Math.max(cy, heightAt(cx, cz) + 0.6);
  if (hallMode) {                                   // 相機不穿出圓牆與屋頂
    const rx = cx - HALL.x, rz = cz - HALL.z, r = Math.hypot(rx, rz), lim = HALL.r - 1.2;
    if (r > lim) { tmpV.set(HALL.x + rx / r * lim, Math.min(cy, HALL.clearance - 1), HALL.z + rz / r * lim); camera.position.lerp(tmpV, Math.min(1, dt * 10)); }
    else { tmpV.set(cx, Math.min(cy, HALL.clearance - 1), cz); camera.position.lerp(tmpV, Math.min(1, dt * 10)); }
    if (S.shake > 0) { S.shake -= dt; if (!calm()) { camera.position.x += (Math.random() - 0.5) * S.shake; camera.position.y += (Math.random() - 0.5) * S.shake; } }
    const hl = 0.7 * (1 - Math.min(1, cam.pitch / 0.9));
    camera.lookAt(player.x - Math.sin(cam.yaw) * 1.5 * hl, py + hl, player.z - Math.cos(cam.yaw) * 1.5 * hl);
    return;
  }
  if (S.surface === 'water') cy = Math.max(cy, waterLevelAt(cx, cz) + 0.5);
  if (inn?.inside) tmpV.set(...inn.clampCamera(player.x, py, player.z, cx, cy, cz));   // 旅店室內：不穿牆、不穿天花板
  else if (hq?.inside) tmpV.set(...hq.clampCamera(player.x, py, player.z, cx, cy, cz));   // 聯隊本部：同上（天花板看所在樓層）
  else if (shops?.inside) tmpV.set(...shops.clampCamera(player.x, py, player.z, cx, cy, cz));
  else if (inCave()) tmpV.set(...cave.camClamp(player.x, py, player.z, cx, cy, cz));   // 洞內：不穿岩壁   // 炭火亭、黑鋼甲冑：同上
  else tmpV.set(cx, cy, cz);
  if (!inCave()) seed?.clip(py, tmpV);            // 外殼：鏡頭不退進牆或樓梯裡
  camera.position.lerp(tmpV, Math.min(1, dt * 10));
  if (S.shake > 0) { S.shake -= dt; if (!calm()) { camera.position.x += (Math.random() - 0.5) * S.shake; camera.position.y += (Math.random() - 0.5) * S.shake; } }
  // 注視點放在頭頂上方、略往前：角色落在畫面下三分之一，前方的路與地標佔畫面中央
  const close = seed?.close(py) ?? 0, high = 0.55 * (1 - Math.min(1, cam.pitch / 0.9));
  const lift = high - (seed?.lower() ?? 0) * (1 - close), ahead = 1.2 * high + 4 * close;        // 外殼：鏡頭被牆擠到身邊時，改成往前看（seed-screen.js 的 closeness）
  camera.lookAt(player.x - Math.sin(cam.yaw) * ahead, py + lift, player.z - Math.cos(cam.yaw) * ahead);
}
/**
 * 背景音樂切曲（每幀）：
 *  城鎮＝town；狼之原＝plains；被狼群循跡／合流獵殺／出巢潮盯上，或戰鬥中＝combat（條件解除後再撐 6 秒，免得來回跳）；
 *  Boss 大廳開戰＝boss（第二階段起加強、第三階段再加強，死亡演出與結算時淡出）；
 *  暴風雨把音樂壓到兩成（雨前預警時漸弱）；夜裡（共用天空的塔鐘）plains 降到六成。
 */
function updateBgm(dt) {
  let want = null, mult = 1;
  if (hallMode) {
    const B = boss.state;
    if (boss.active && B.phase < 4 && !B.result) {
      want = 'boss';
      mult = B.phase >= 3 ? 1.2 : B.phase >= 2 ? 1.1 : 1;
    }
  } else if (player.active || S.won) {
    const chased = packs.packs.some((p) => p.mode === 'track' || p.mode === 'hunt' || (p.mode === 'surge' && p.aggro > 0));
    BGM.combatHold = chased || inCombat() ? 6 : Math.max(0, BGM.combatHold - dt);
    want = inTown(player.x, player.z) ? 'town' : BGM.combatHold > 0 ? 'combat' : 'plains';
    if (want === 'plains') mult *= 1 - 0.4 * DAY.night;
    mult *= 1 - 0.8 * Math.max(S.stormAmt, stormBuild() * 0.6);
  }
  if (want !== BGM.want) {
    BGM.want = want;
    if (want) bgm.play(want, want === 'combat' ? { fadeInMs: 900, fadeOutMs: 1100 } : want === 'boss' ? { fadeInMs: 1200, restart: true } : {});
    else bgm.stop({ fadeMs: 1600 });
  }
  if (Math.abs(mult - BGM.mult) > 0.03) { BGM.mult = mult; bgm.setIntensity(mult, 900); }
}
/** 狼群的近距離目視距離：白天 12 m；夜裡縮到 8 m，月光把它拉回（滿月高掛＝12 m）。 */
function wolfSightNow() {
  const dark = DAY.night * (1 - DAY.moonLight);
  return THREE.MathUtils.lerp(CHOSEN.wolfSightM, CHOSEN.nightSightM, dark);
}
const MOON_ICON = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
function towerClockLabel() {
  if (WORLD_TIME) return seed?.timeLabel() ?? '…';
  if (!sky) return QS.get('sky') === 'legacy' || !renderer.capabilities.isWebGL2 ? '舊天穹（固定黃昏）' : '塔鐘載入中';
  const h = DAY.hours, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const part = DAY.sunEl > 12 ? '白天' : DAY.sunEl > -6 ? (h < 12 ? '黎明' : '黃昏') : '夜';
  const moon = MOON_ICON[Math.round(DAY.phase * 8) % 8];
  return `塔鐘 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}${skyClock.following ? '' : '（預覽）'} ${part} ${moon}`;
}
function stormBuild() {
  // 0..1：雨前 90 秒預警期間雲層逐步壓下
  if (S.stormPhase === 'warning') return Math.max(0, Math.min(1, 1 - S.stormUntil / DESIGN.stormWarningLeadS));
  return S.stormPhase === 'storm' ? 1 : 0;
}
const tmpFwd = new THREE.Vector3();
let lastMood = '';
const HALL_FOG = new THREE.Color(0x1b1a20);
// 共用天空接上後的「此刻」：夜色 0..1、月光 0..1（月亮高度×亮面比例）、太陽仰角（度）、主光方向（太陽或月亮）
const DAY = { night: 0, moonLight: 0, sunEl: 20, isMoon: false, hours: 15, phase: 0 };
const keyDir = SUN_DIR.clone();
// 夜間可讀性下限（environment.yaml lighting.night_ambient_source「人工星幕微光」）：天幕在夜裡仍投一層冷藍微光
const NIGHT_HEMI = new THREE.Color(0x36486a), NIGHT_GROUND = new THREE.Color(0x161a22), NIGHT_FOG = new THREE.Color(0x1a2333);
const MOON_KEY = new THREE.Color(0xa9bde6), HALL_NIGHT = new THREE.Color(0x8fa3cf);
const _c = new THREE.Color();
function floorColor(c, min, s) { c.r = Math.max(c.r, min.r * s); c.g = Math.max(c.g, min.g * s); c.b = Math.max(c.b, min.b * s); }
// 雨雲散射的日光在日落前後淡出，月光與閃電不作為日照。
function rainDaylight() { return THREE.MathUtils.smoothstep(DAY.sunEl, -6, 10); }
function stormAmtForSky() { return hallMode ? 0.7 + 0.3 * boss.rainAmt : Math.max(S.stormAmt, stormBuild() * 0.55, S.gray * 0.75); }
function updateSky(t, dt) {
  if (WORLD_TIME) seed?.tick(dt);
  const ms = skyClock.tick(dt);
  if (!sky) { legacySky.update(t, camera.position, stormAmtForSky()); return; }
  // 暴風雨橋接：共用天空只有整份換設定檔（setPreset），沒有逐步調天氣強度的介面，
  // 這裡每幀直接調它的雲量、雲密度與曝光 uniform；雨本身仍由本層自己畫
  const storm = stormAmtForSky(), u = sky.uniforms;
  u.uCloudCov.value = SKY_BASE.cov + (0.97 - SKY_BASE.cov) * storm;
  u.uCloudDen.value = SKY_BASE.den + (1.7 - SKY_BASE.den) * storm;
  u.uExposure.value = SKY_BASE.exp * (1 - 0.55 * storm + 0.22 * S.stormAmt * rainDaylight() * (hallMode ? 0 : 1));
  sky.update(ms, dt, { previewSpeed: skyClock.following ? 1 : skyClock.speed });
  const L = sky.lighting, st = sky.state, lit = st.lit;
  DAY.night = L.night; DAY.isMoon = L.isMoon; DAY.sunEl = lit.sun.el;
  DAY.moonLight = Math.min(1, Math.max(0, lit.moon.dir[1] * 5)) * lit.moon.illumination;
  DAY.hours = st.real.time.hours; DAY.phase = st.real.moon.phase;
  keyDir.copy(L.keyDir);
}
// 調色改在光源與霧色上做（原本用 canvas 的 CSS filter：2K 畫面每幀多一道瀏覽器合成濾鏡，暴風雨時顯卡負擔明顯）。
// desat：往灰階拉的比例；bright：主光／半球光／環境光的倍率。hemiToo：半球光顏色每幀會重設時才一起拉灰（否則會累積）
const _gray = new THREE.Color();
function gradeLights(desat, bright, hemiToo) {
  if (desat > 0.001) {
    const cols = hemiToo ? [sun.color, scene.fog.color, hemi.color, hemi.groundColor] : [sun.color, scene.fog.color];
    for (const c of cols) { const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; c.lerp(_gray.setRGB(l, l, l), desat); }
  }
  sun.intensity *= bright; hemi.intensity *= bright; scene.environmentIntensity *= bright;
  scene.fog.color.multiplyScalar(bright);        // 遠景（霧）也一起壓暗，接近原本 CSS brightness 的整體感
}
if (canvas.style.filter) canvas.style.filter = '';
function updateHallLighting(dt) {
  const rain = boss.rainAmt;
  scene.fog.color.copy(HALL_FOG); scene.fog.density = FOG_HALL;
  bgColor.copy(HALL_FOG); scene.background = bgColor;
  if (pipeline && lastMood !== 'dusk') { pipeline.setMood('dusk'); lastMood = 'dusk'; }
  // 屋頂開口灑下的天光跟著塔鐘：白天是冷灰的雨天光，夜裡換成月色、變暗，大廳主要靠火盆照明
  const n = sky ? DAY.night : 0;
  sun.color.copy(NOON).lerp(STORM_LIGHT, 0.6 + 0.4 * rain).lerp(HALL_NIGHT, n);
  sun.intensity = (1.1 - 0.6 * rain) * (1 - n * (0.75 - 0.35 * DAY.moonLight));
  hemi.intensity = (0.78 - 0.2 * rain) * (1 - 0.3 * n);
  scene.environmentIntensity = 0.14 * (1 - 0.6 * n);
  sun.position.set(player.x + SUN_DIR.x * 160, HALL.y + SUN_DIR.y * 160, player.z + SUN_DIR.z * 160);
  sun.target.position.set(player.x, HALL.y, player.z);
  gradeLights(0.06 + 0.12 * rain, 1.04, false);
  if (sun.shadow.camera.right !== 30) { Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 320 }); sun.shadow.camera.updateProjectionMatrix(); }
  if (audio.ctx) {
    const now = audio.ctx.currentTime;
    audio.wind.g.gain.setTargetAtTime(0.04 + rain * 0.05, now, 0.4);
    audio.wind.f.frequency.setTargetAtTime(220, now, 0.4);
    audio.rain.g.gain.setTargetAtTime(rain * 0.2, now, 0.4);
  }
}
function updateLighting(dt) {
  if (hallMode) return updateHallLighting(dt);
  const k = S.stormAmt, kb = Math.max(k, stormBuild() * 0.45, S.gray * 0.3);   // 預警期間先暗一半
  const lx = view.mode === 'bird' ? view.fx : player.x, lz = view.mode === 'bird' ? view.fz : player.z;
  const ly = heightAt(lx, lz);
  // 雨中 20 m 還留一些輪廓；只動視覺霧，不改追蹤視距。
  const density = Math.max(THREE.MathUtils.lerp(FOG_CLEAR, 1.23 / DESIGN.stormVisibilityM, k * k), S.mist * FOG_COLD);
  let mood;
  if (sky) {
    // 共用天空依塔鐘設定主光（太陽或月亮）、半球光與霧色；本層再疊夜間微光下限與暴風雨
    sky.applyLighting({ sun, hemi, fog: scene.fog, distance: 160, target: sun.target.position.set(lx, ly, lz) });
    const n = DAY.night, dayB = 1 - 0.8 * n;
    floorColor(hemi.color, NIGHT_HEMI, n); floorColor(hemi.groundColor, NIGHT_GROUND, n);
    floorColor(scene.fog.color, NIGHT_FOG, n);
    if (DAY.isMoon) { sun.color.lerp(MOON_KEY, 0.5); sun.intensity = Math.max(sun.intensity, (0.18 + 0.5 * DAY.moonLight) * n); }
    scene.fog.color.lerp(_c.copy(STORM_FOG).multiplyScalar(dayB), kb);
    hemi.color.lerp(_c.copy(STORM_FOG).multiplyScalar(0.9 * dayB + 0.15), kb * 0.55);
    sun.color.lerp(STORM_LIGHT, k);
    sun.intensity *= 1 - 0.9 * kb;
    hemi.intensity = hemi.intensity * (1 - 0.35 * kb) + S.flash * 4;
    scene.environmentIntensity = THREE.MathUtils.lerp(0.3, 0.12, k) * (1 - 0.85 * n);
    mood = kb < 0.5 && DAY.sunEl < 12 && DAY.sunEl > -8 ? 'dusk' : 'none';
  } else {
    camera.getWorldDirection(tmpFwd);
    const facing = Math.max(0, (tmpFwd.x * SUN_DIR.x + tmpFwd.z * SUN_DIR.z) / Math.hypot(SUN_DIR.x, SUN_DIR.z));
    scene.fog.color.copy(CLEAR_FOG).lerp(WARM_FOG, facing * facing).lerp(STORM_FOG, kb);
    sun.color.copy(NOON).lerp(STORM_LIGHT, k);
    sun.intensity = THREE.MathUtils.lerp(3.2, 0.3, kb);
    hemi.intensity = THREE.MathUtils.lerp(1.15, 0.5, kb) + S.flash * 4;
    scene.environmentIntensity = THREE.MathUtils.lerp(0.3, 0.12, k);
    sun.position.set(lx + SUN_DIR.x * 160, ly + SUN_DIR.y * 160, lz + SUN_DIR.z * 160);
    sun.target.position.set(lx, ly, lz);
    mood = kb < 0.5 ? 'dusk' : 'none';
  }
  const fill = k * rainDaylight();
  // 從上方補冷白光，地面回光照到背光的人臉；不拉高整張畫面的黑位。
  if (sky && fill > 0) {
    hemi.color.lerp(_c.setRGB(0.48, 0.59, 0.72), 0.66 * fill);
    hemi.groundColor.lerp(_c.setRGB(0.66, 0.61, 0.55), 0.78 * fill);
  }
  scene.fog.color.multiplyScalar(1 + 0.77 * fill);
  hemi.intensity += k * (0.35 - 0.27 * DAY.night) + 0.83 * fill;
  scene.environmentIntensity += k * (0.09 - 0.07 * DAY.night) + 0.14 * fill;
  scene.fog.density = density * Q.fog;   // 低畫質視距較短，霧濃一點蓋住遠處的切面
  S.forestDark = (S.forestDark || 0) + ((S.forestK || 0) - (S.forestDark || 0)) * 0.05;
  if (S.forestDark > 0.001 && view.mode === 'walk') {   // 林內：樹冠擋掉天光，霧帶一點綠、更濃
    const f = S.forestDark; hemi.intensity *= 1 - 0.38 * f; sun.intensity *= 1 - 0.25 * f; scene.environmentIntensity *= 1 - 0.35 * f;
    scene.fog.color.lerp(FOREST_FOG, 0.45 * f); scene.fog.density *= 1 + 1.1 * f;
  }
  if (inCave()) {                                 // 洞內：沒有天光，只剩手提燈、礦脈藍光、入口透進來的光
    sun.intensity = 0; hemi.intensity = 0.05 + 0.04 * (1 - DAY.night); hemi.color.setRGB(0.55, 0.6, 0.7); hemi.groundColor.setRGB(0.12, 0.1, 0.08);
    scene.environmentIntensity = 0.04; scene.fog.color.setRGB(0.01, 0.012, 0.014); scene.fog.density = 0.045; mood = 'none';
  }
  else if (S.indoorK > 0.001) {                   // 旅店室內：天光、環境光與霧都收掉大半，留給壁爐與吊燈
    const q = S.indoorK; hemi.intensity *= 1 - 0.5 * q; scene.environmentIntensity *= 1 - 0.55 * q; scene.fog.density *= 1 - 0.85 * q;
  }
  if (pipeline && mood !== lastMood) { pipeline.setMood(mood); lastMood = mood; }
  if (view.mode === 'bird') scene.fog.density = Math.min(scene.fog.density, 0.55 / (view.dist + 120));
  // 調色：暴風雨降飽和、壓暗、提對比（CSS filter 作用在畫布上，不改共用管線）
  if (kb > 0.005) gradeLights(0.38 * kb, 1 - 0.22 * kb, !!sky);
  bgColor.copy(scene.fog.color); scene.background = bgColor;   // 天空本身由共用天空（或備援天穹）著色
  const sc = view.mode === 'bird' ? Math.min(140, view.dist * 0.8) : POCKET ? lite.SHADE.range : 45;
  if (sun.shadow.camera.right !== sc) {
    Object.assign(sun.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, far: 220 + sc * 2 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3.2);
  if (audio.ctx) {
    const now = audio.ctx.currentTime;
    audio.wind.g.gain.setTargetAtTime((0.05 + S.windSpeed / 14 * 0.12) * (1 - 0.7 * S.indoorK), now, 0.4);
    audio.wind.f.frequency.setTargetAtTime(260 + S.windSpeed * 30, now, 0.4);
    audio.rain.g.gain.setTargetAtTime(k * 0.16 * (1 - 0.6 * S.indoorK), now, 0.6);
  }
}

// ---------------- 主迴圈 ----------------
const clock = new THREE.Clock();
let thrift = null;                                    // 外殼裡的手機：每格畫之前（seed-lite.js）
let fpsAcc = 0, fpsN = 0;
const isDue = createPace();                           // 每秒約 60 張就好，不跟著 360 Hz 的螢幕跑
function frame(now) {
  if (!isDue(now)) { requestAnimationFrame(frame); return; }
  soundLog?.drew(now);
  const real = clock.getDelta(), dt = Math.min(0.05, real), skyDt = seed?.step(real) ?? dt;      // 外殼裡：天色與天氣照真的時間走（seed-world.js 的 worldStep）
  const t = clock.elapsedTime;
  if (tour) tour.update(dt);
  const walks = !S.blocked && view.mode === 'walk';
  if (walks) {        // 選單開著或鳥瞰觀測時暫停模擬（只繼續渲染）
    if (player.active && !S.won) S.runTime += dt;
    S.simT += dt;
    if (!hallMode) updateWeather(skyDt);
    updateCombat(dt);
    updatePlayer(dt);
    updateScent(dt);
    if (hallMode) {
      boss.update(dt, S.simT);
      fx.update(dt, { wolves: boss.wolves, player, now: S.simT });
    } else {
      updateLightning(dt);
      const events = packs.update({
        dt, t: S.simT, player: [player.x, player.z], scent: S.scent, wind: S.wind, trail: S.trail,
        stormPhase: S.stormPhase, surge: S.surgeT > 0, playerActive: player.active && !S.won && !inCave(), safe: inTownSafe(player.x, player.z) || !!seed?.talking, camera, sightM: wolfSightNow(), lazy: !!lite?.PHONE
      });
      handlePackEvents(events);
      updateObjectives(dt);
      updateGather(dt);
      fx.update(dt, { wolves: packs.packs.flatMap((p) => p.wolves), player, now: S.simT });
      animals.update(dt, { playerActive: player.active && !S.won && !inCave(), px: player.x, pz: player.z, running: S.running, scent: S.scent, night: DAY.night,
        wolves: packs.packs.flatMap((p) => p.wolves).filter((w) => w.active && !w.dead), camX: camera.position.x, camZ: camera.position.z });
    }
  }
  uHallTime.value = t;
  if (trailhead) {
    trailhead.update(t);
    const near = nearTrailhead() && view.mode === 'walk' && player.active;
    if (near !== S.nearGate) {
      S.nearGate = near;
      const pr = document.getElementById('npcPrompt');
      pr.hidden = !near;
      if (near) pr.innerHTML = '<kbd>E</kbd> 登上黑岩山道・<b>黑石要塞塔</b><span>守層 Boss 戰</span>';
      else npcShown = '';
    }
  }
  if (inn) {
    inn.update(dt, t, player.x, player.z, (1 - DAY.night) * (1 - 0.65 * S.stormAmt));
    hq?.update(dt, t, player.x, player.z);
    shops?.update(dt, t, player.x, player.z);
    S.indoorK += ((inn.inside || hq?.inside || shops?.inside || inCave() ? 1 : 0) - S.indoorK) * Math.min(1, dt * 3);
    updateCavePrompt();
    updateInnPrompt();
  }
  const wctx = { lazy: !!lite?.PHONE, dt, step: walks ? Math.min(1, real) : 0, windFrom: windFromVector(S.wind), windSpeed: S.windSpeed, stormAmt: S.stormAmt, stormPhase: S.stormPhase, camPos: camera.position, build: stormBuild(), flash: S.flash, indoor: !!(inn?.inside || hq?.inside || shops?.inside || inCave()) };
  world.update(t, wctx);
  scenery.update(t, wctx);
  rain.update(t, wctx, hallMode, DAY.night);
  props.update(t, wctx);
  grassland.update(t, wctx);
  uForestTime.value = t;
  forest.update(t, { ...wctx, night: DAY.night });
  folk?.update(t, dt, { px: player.x, py: heightAt(player.x, player.z), pz: player.z, camX: camera.position.x, camZ: camera.position.z, night: DAY.night });
  if (poi) {
    poi.update(t, dt, { px: player.x, py: heightAt(player.x, player.z), pz: player.z, running: S.running, night: DAY.night, near: !inCave(), camX: camera.position.x, camZ: camera.position.z,
      onTop: () => toast('瞭望塔頂——北邊是黑岩山道的崖壁缺口與石拱門，東邊一整片暗綠是針葉人狼森林，南邊是黑岩關的城牆。', 'ok'),
      bleat: (a) => { const d = Math.hypot(a.x - player.x, a.z - player.z); if (d < 28) { const g = 0.05 * (1 - d / 28); tone({ freq: a.lamb ? 720 : 470, type: 'sawtooth', dur: 0.5, gain: g, filter: 1400, glide: [[a.lamb ? 640 : 410, 0.5]] }); } } });
    const ls = quests.step('lamb'), lm = poi.lamb.mode;
    if (quests.active('lamb') && (ls === 1 || ls === 2) && lm === 'lost' && poi.lambNear(player.x, player.z)) { poi.setLamb('follow'); toast('小羊咩了一聲，跟在你後面走——帶牠回歐林的羊圈'); }
    if (lm === 'follow' && poi.lambInPen()) { poi.setLamb('home'); toast('小羊鑽進羊群裡了', 'ok'); }
  }
  cave?.update(t, { dt, night: DAY.night, stormAmt: S.stormAmt, px: player.x, py: heightAt(player.x, player.z), pz: player.z });
  const qW = questWorld();
  npcs.update(t, dt, { ...wctx, px: player.x, py: heightAt(player.x, player.z), pz: player.z, hour: sky && !WORLD_TIME ? DAY.hours : skyClock.time.hours, q: quests, inn, stormText: stormForecast(), crafted: !!CR.crafted, matsReady: qW.matsReady, matText: qW.matText });
  updateQuests(dt, qW);
  updateCamera(dt);
  updateSky(t, skyDt);
  updateLighting(dt);
  updateBgm(dt);
  if (HALF_SHADOW) renderer.shadowMap.needsUpdate = (++shadowTick & 1) === 0;   // 低畫質：陰影隔一格更新（陰影 pass 的 draw call 減半）
  sweepGrass?.(camera.position, view.mode === 'bird'); if (lamps) { const b = view.mode === 'bird', x = b ? view.fx : player.x, z = b ? view.fz : player.z; lamps.update(x, b ? heightAt(x, z) + 1.5 : camera.position.y, z, dt); }     // 鳥瞰：照鏡頭看的地方
  thrift?.();
  if (pipeline) pipeline.render(scene, camera); else renderer.render(scene, camera);
  if (!S.blocked && view.mode === 'walk' && !document.hidden) budget.sample(performance.now()); else budget.reset();   // 自動檔：連續偏慢就降解析度
  updateHUD();
  seed?.frame(dt);
  thumbs?.frame(dt);
  if (!hallMode && !(seed?.pocket && document.body.dataset.block !== 'map' && !bigMap.open)) drawMinimap();       // 手機的介面：地圖沒打開就不畫
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').className = ''; }
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { $('fps').textContent = `${Math.round(fpsN / fpsAcc)} fps`; fpsAcc = 0; fpsN = 0; }
  requestAnimationFrame(frame);
}


// 測試／除錯掛鉤（只讀狀態，不改玩法）
if (!SHELL || QS.has('debug')) window.__f028 = { renderer, bridges: bridgesBuilt, inn, hq, shops, forest, animals, cave, caveGo, poi, CRAFTSHOP: SHOP, grassland, quests, voice, worldBoxes: world.boxes, bgm, BGM, get sky() { return sky; }, skyClock, DAY, S, P, CR, gathers, G, openCraft, closeCraft, refreshCraft, player, packs, storms, scene, startAttack, setView, view, camera, cam, heightAt, town: world.town, npcs, boss, enterBoss, exitBoss, get hallMode() { return hallMode; }, get stormPhase() { return S.stormPhase; } };
// 選用：嵌在 The Seed 的外殼頁裡時，可以跟五位 NPC 說話（seed-link.js；直接打開時不載入）
const seedReady = seedLink ? Promise.resolve(seedLink).then((m) => {
  seed = m.start({ here, npcs, camera, voice, hush, thumbs: () => thumbs !== null, swap: (yes) => { if (thumbs) thumbs.left = yes; }, clock: WORLD_TIME ? skyClock : null, leadS: DESIGN.stormWarningLeadS, block: (on) => { S.shellPause = on; keys.clear(); },
    still: () => { keys.clear(); dragId = null; clickStart = null; Object.assign(touchMove, { id: null, x: 0, y: 0 }); thumbs?.letGo(); },      // 開口的那一刻手指可能還在拖曳
    game: BOSS_PAGE ? null : { adopt: lamps?.adopt, scene, canvas, player, cam, boxes: world.boxes, colliders: world.colliders, groundAt: heightAt, view, setView, menu,
      town: { z0: TOWN.z0, gate: [0, TOWN.z0 + 3] }, inInn, comeBack, quests, world: questWorld, questText: () => questHtml + matText(),
      cave, tower: poi.tower, houses: [world.town.inn, world.town.hq], craft: { near: nearTorg, open: openCraft }, counter: { near: (key) => player.active && npcShown.slice(1).startsWith(key), open: (key) => shops?.openFor(key) },
      life: () => ({ hp: P.hp, max: P.maxHp }), bridges: () => bridgesBuilt?.list ?? [], night: () => DAY.night,
      /** 正在追玩家的狼在哪裡。 */
      hunters: () => packs.packs.flatMap((p) => (p.mode === 'track' || p.mode === 'hunt' ? p.wolves.filter((w) => w.active && !w.dead).map((w) => [w.x, w.z]) : [])),
      dark: () => Math.max(S.indoorK * 0.8, DAY.night * (1 - 0.4 * DAY.moonLight)),
      moving: () => S.moving || touchMove.id !== null || dragId !== null,
      idle: () => player.active && view.mode === 'walk' && !S.blocked && $('npcTalk').hidden,
      free: () => player.active && view.mode === 'walk' && !S.blocked && !document.body.classList.contains('clean'),
      /** 不看說明卡，直接開始。 */
      begin() { player.active = true; },
      /** 玩家碰了這一頁：可以出聲了。 */
      sound() { initAudio(); if (audio.ctx && audio.ctx.state !== 'running') audio.ctx.resume(); },
      map: (on) => toggleBigMap(on),
      fighting,
      /** 其他玩家（seed-people.js）用的：自己是不是正在揮、在閃避、整頁的面板開著或暫停、把劍收起來、劍光與揮劍聲、在背景編著色器。 */
      striking: () => P.atk !== null, dodging: () => P.dodge !== null, paused: () => Boolean(S.blocked), sheathe: () => { if (!P.atk) setSwordInHand(false); }, slash: fx.slash, swish: () => whoosh(1, 0.2), compile: (o) => warm?.one(o) ?? Promise.resolve() } });
  return seed;
}).catch((err) => console.warn('[f028] seed-link 載入失敗，維持單機模式', err)) : null;

// ---------------- 拇指操作（手機、平板） ----------------
if (FINGERS) await import('./touch.js').then(async ({ createThumbs, ready }) => {
  await ready;
  const talkOrClimb = () => { if (!talkHere() && nearTrailhead()) { keys.clear(); $('bossBrief').classList.add('show'); } };
  /** 店主：外殼裡 seed-craft.js 會算（同一顆鈕），直接打開時沒有 F 鍵可按，一樣從這裡。 */
  const keeper = () => {
    const box = document.getElementById('seedCraft');
    if (box) return box.hidden ? null : { text: box.textContent, go: () => box.click() };
    if (!BOSS_PAGE && nearTorg()) return { text: '訂製', go: openCraft };
    const who = shops && npcShown.match(/^[PT](otto|vera)/)?.[1];
    return who ? { text: who === 'otto' ? '點餐' : '換防具', go: () => shops.openFor(who) } : null;
  };
  thumbs = createThumbs({
    touchMove, look: turnView, attack: startAttack, dodge: startDodge, P, skills: CHOSEN.skills, dodgeCd: CHOSEN.dodge.cd, lessons, slot: (i) => { const b = skillBar.querySelector(`button[data-slot="${i}"]`); return b ? readSlot(b.getAttribute('aria-keyshortcuts')) : null; },
    manage: () => { if (!menu.isOpen()) menu.show('skills'); }, settings: () => menu.show('settings'),
    can: () => player.active && !S.blocked && !craftOpen && !bigMap.open && !seed?.talking,
    walking: () => view.mode === 'walk', fighting: inCombat, talk: talkOrClimb, act: innAct, gather: startGather, craft: keeper, seed: () => seed
  });
  if (typeof seed?.swapped === 'boolean') thumbs.left = seed.swapped;
}).catch((err) => console.warn('[f028] touch.js 載入失敗，維持原本的觸控', err));

// ---------------- 進場：LINK START → 說明卡 → 出發 ----------------
function showBriefing() { $('brief').classList.add('show'); }
$('go').onclick = () => {
  $('brief').classList.remove('show');
  initAudio();
  audio.ctx?.resume();
  player.active = true;
  if (SAVE && inn) { wakeAtInn(); toast('在狼燈亭醒來（上次休息時記錄的進度）；網址加 ?fresh 從遺跡哨出發'); }
  else toast('從遺跡哨出發：讀風、管好自己的氣味');
};
// 主頁網址 ?boss=旗標 → 直接轉到 boss.html（測試用）
if (!BOSS_PAGE && QS.has('boss')) location.replace(inShell(`./boss.html?boss=${encodeURIComponent(QS.get('boss'))}`));
if (BOSS_PAGE) {
  // Boss 頁：站在入口內側，先在背景蓋好大廳，說明卡按開戰後開打
  [player.x, player.z] = ENTRY.inside;
  player.heading = Math.atan2(HALL.x - player.x, HALL.z - 12 - player.z);
  cam.yaw = player.heading + Math.PI; cam.pitch = 0.14; cam.dist = 10;
  const f = bossFlag();
  if (f !== 'none') { const n = $('bossFlagNote'); n.hidden = false; n.innerHTML = `<b>測試旗標</b>：${BOSS_FLAGS[f].name}（網址參數）`; }
  prepareOnce((msg) => { $('loading').textContent = msg; }).then(() => {
    boss.preview();
    boss.warmup(() => renderer.compile(scene, camera));
    $('loading').classList.add('hide'); $('bossBrief').classList.add('show');
  });
} else if (QS.get('from') === 'boss' || TOUR_ON) {
  // 從 Boss 頁回來：跳過登入與說明卡，站在黑岩關廣場西側、面向北城門
  player.x = TOWN.plaza[0] - 6; player.z = TOWN.plaza[1] - 2; player.heading = Math.PI; cam.yaw = 0; cam.pitch = 0.12; cam.dist = 6.2;
  player.active = true;
  addEventListener('pointerdown', () => { initAudio(); audio.ctx?.resume(); }, { once: true });
  toast('回到黑岩關');
}
updateCamera(1); camera.position.set(player.x + Math.sin(cam.yaw) * cam.dist, heightAt(player.x, player.z) + 4, player.z + Math.cos(cam.yaw) * cam.dist);
if (TOUR_ON) {
  Promise.reject(new Error('left out of this package')).then(({ createTour }) => {
    tour = createTour({
      page: BOSS_PAGE ? 'boss' : 'index', player, cam, P, S, npcs, inn, packs, boss, town: world.town, startAttack, innAct, enterBoss, heightAt, $,
      snapCamera: () => updateCamera(1), cliffReady: () => !!scenery.cliff?.ready
    });
    window.__tour = tour;
    if (QS.has('autoplay')) tour.start();
  });
}
if (!BOSS_PAGE) rain.prepare(renderer, camera, !!pipeline, !!warm);
soundLog?.watch({
  state: () => ({ 頁: BOSS_PAGE ? 'Boss 頁' : '主頁', 外殼靜音: audio.hushed, 自己靜音: audio.own, 配樂: BGM.want, 雨: S.stormPhase, 屋裡: !!(inn.inside || hq?.inside || shops?.inside || inCave()), 選單: S.blocked }),
  where: () => `第 28 層（${Math.round(player.x)}, ${Math.round(player.z)}）${towerClockLabel()}`
});
if (warm) {   // 角色到齊、著色器編好，先在載入畫面底下畫兩格，再打開
  const wait = (p, most) => Promise.race([p, new Promise((ok) => setTimeout(ok, most))]);
  await during(wait(playerReady, 20000)); await during(wait(lite.models(), 8000));
  if (POCKET) thrift = lite.thrift({ scene, camera, renderer, sun });
  try { lamps?.gather(); warm.send(true); await lite.step(0.92); await during(warm.done()); } catch (err) { console.warn('[f028] 著色器沒有先編好', err); }
  requestAnimationFrame(frame); await lite.step(0.98); await lite.step(1);
  $('loading').classList.add('hide'); shellPort?.progress(1);
} else requestAnimationFrame(frame);
if (BOSS_PAGE || TOUR_ON || QS.get('from') === 'boss') { /* 不走 LINK START */ }
else if (QS.has('nologin')) showBriefing();
else if (SHELL) (seedReady ?? Promise.resolve(null)).then((s) => (s ? s.begin(showBriefing) : showBriefing()));   // 外殼裡不出現 LINK START：它有 ID 輸入框，而在外殼裡只有本站會要玩家登入。那支檔案也不放進部署包
else {
  import(SHARED.linkStartLogin)
    .then((m) => m.launchLinkStartLogin({
      floorNumber: 28,
      floorTitle: '狼之原・嗅跡與風向',
      floorSubtitle: 'FLOOR 028 // WOLF PLAINS — SCENT & WIND PROTOTYPE',
      allowCustomId: true,
      onComplete: () => showBriefing()
    }))
    .catch((err) => { console.warn('LINK START 模組未載入，直接進入說明卡：', err); showBriefing(); });
}
