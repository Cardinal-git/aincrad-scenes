// 第 028 層「狼之原」機制原型：嗅跡／風向／暴風雨純邏輯（無 DOM、無 Three.js，可在 Node 單元測試）。
// AI-assisted（Claude），human_curator: @clktease。
//
// 數值分兩類：
//   DESIGN  —— 直接照 floors/floor-028/README.md §2 與 environment.yaml（scent_system / gameplay_modifiers / climate）。
//   CHOSEN  —— 設計檔沒寫、本原型自選的詮釋值；頁面「數值來源」面板與 README.md 會逐條列出。

export const DESIGN = Object.freeze({
  scentMax: 100,
  grassWalkPerS: 1.0,          // scent_system.gain_per_s.walk_on_grass
  runPerS: 2.0,                // scent_system.gain_per_s.run
  combatPerS: 3.0,             // scent_system.gain_per_s.in_combat
  bleedPer10PctHp: 10,         // gain_events.bleeding_per_10_percent_hp_lost
  idleDelayS: 10,              // decay_per_s.idle_after_10s：停止移動 10 秒後
  idleDecayPerS: 1.0,
  gravelDecayPerS: 1.0,        // decay_per_s.walk_on_gravel_road
  waterDecayPerS: 4.0,         // decay_per_s.stand_in_water
  trackThreshold: 40,          // gameplay_modifiers.scent_tracking
  huntThreshold: 70,           // gameplay_modifiers.scent_hunted
  trackRangeM: 100,            // 上風 100 m 內
  huntRangeM: 200,             // 70 檔擴為 200 m
  loseTrackS: 20,              // 降回 40 以下 20 秒後狼群失去追蹤
  forecastIntervalS: 15 * 60,  // climate.wind_forecast.interval_min
  dominantWind: 'N',           // climate.wind.dominant_direction
  windSpeedRange: [4.0, 9.0],  // climate.wind.speed_m_s_range
  stormMeanIntervalS: 90 * 60, // climate.storm_cycle.mean_interval_min
  stormDurationRangeS: [6 * 60, 8 * 60],
  stormWarningLeadS: 90,       // 雨前 90 秒三聲鐘＋黑旗
  stormTempDropC: 4.0,
  stormVisibilityM: 20,
  lightningWarnS: 1.0,         // 落點先發白光 1.0 秒
  postStormSurgeS: 60,         // post_storm_surge.duration_s
  postStormCountMult: 1.5,     // 血狼同時存在數量 +50%
  baseTempDayC: 11.0,          // climate.base_temp_c.day
  baseTempNightC: 3.0,         // climate.base_temp_c.night（日夜跟全塔共用天空的塔鐘走）
  playerLevel: 44,             // README §1 建議等級 Lv.42–46 取中段
  playerHp: 8033,              // README §6 CORE 公式 HP=round(250+(Lv-1)*140+(Lv-1)^1.52*5.8)，Lv.44
  wolfRespawnS: 180,           // README §5 血狼：死亡後 180 秒
  leaderRespawnS: 600,         // README §5 血狼首領：死亡後 600 秒
  wolfLevel: 42, leaderLevel: 44,
  noonKelvin: 5400,
  stormKelvin: 7200
});

export const CHOSEN = Object.freeze({
  // 設計檔只寫「奔跑每秒 +2」：本原型詮釋為奔跑時的總基礎累積（取代走草地的 +1），任何地面都算；
  // 碎石路的 -1 仍然生效，所以在碎石路上奔跑淨 +1/s。
  runReplacesWalk: true,
  // 多種衰減條件同時成立（例如在碎石路上站著超過 10 秒）時取最大的一項，不疊加。
  decayStacking: 'max',
  // 溪水中無法奔跑、移速 ×0.45（設計檔只寫「水裡能洗掉氣味但走不快」）；溪水中移動與站立同樣 -4/s。
  waterSpeedMult: 0.45,
  walkSpeed: 3.4,              // m/s
  runSpeed: 6.2,               // m/s
  // 空白鍵閃避（本原型自選；試玩回饋：躲範圍招要另外按住 Shift 太忙）：往移動方向（沒按方向就往後）低身滑步，
  // 前 0.28 秒無敵（Boss 招式與血狼撲咬都不吃傷害、不被擊退）；可以取消揮劍。
  dodge: { dist: 4.5, dur: 0.32, iframe: 0.28, cd: 0.8 },
  // 「上風」判定：狼→玩家方向與「風的來向」夾角 ≤ 60° 視為玩家在上風。
  upwindConeDeg: 60,
  // 本片狼之原的狼群規模（全層設計 12 隻血狼＋2 隻首領，原型只切一小片）。
  packs: [
    { id: 'A', name: '東南遺跡群', den: [52, 58], wolves: 4, leader: true },
    { id: 'B', name: '西側窪地群', den: [-72, 18], wolves: 4, leader: false }
  ],
  wolfWanderSpeed: 1.2,
  wolfTrackSpeed: 4.2,         // 循跡（40 檔）
  wolfHuntSpeed: 5.3,          // 合流獵殺（70 檔）
  wolfCatchRadiusM: 1.7,       // 被狼咬到＝被圍住，回遺跡哨重來
  wolfSightM: 12,              // 近距離目視直追（不靠氣味）
  // 夜裡看不清：無月的夜晚目視距離縮到 8 m，狼群更靠鼻子；月光（月亮高度×亮面比例）把它拉回來，滿月高掛時回到 12 m。
  // 本原型自選；日夜與月相來自全塔共用天空（現實時間 JST、真實月相）。
  nightSightM: 8,
  surgeSightM: 25,             // 雨停出巢潮時的主動巡獵目視距離
  // 試玩回饋（2026-12「出城沒多遠狼就來、一下子又來」）：
  townSafeM: 45,               // 城牆外 45 m 內是安全帶：狼群不開始循跡、追到這裡就回巢
  packCalmS: 150,              // 一群狼追丟（或被甩回安全帶）後休息 150 秒才會再循跡（被你先攻擊不算）
  surgeRangeM: 150,            // 雨停出巢潮只會找離巢 150 m 內的人（不再全圖朝玩家圍過來）
  trailSpacingM: 1.0,          // 草地上每走 1 m 留一個嗅跡點（碎石／溪水不留）
  trailLifeS: 90,
  // 風向預報的方位權重（以主風向 N 為主）。
  windWeights: { N: 0.40, NE: 0.15, NW: 0.15, E: 0.08, W: 0.08, S: 0.06, SE: 0.04, SW: 0.04 },
  // 暴風雨間隔在 75–105 分鐘間抽樣（平均 90 分鐘，對齊設計平均值）。
  stormIntervalJitterS: 15 * 60,
  firstStormAtS: 22 * 60,      // 第一場雨在天氣時鐘 22 分鐘時開始（10× 展示下約 2 分 12 秒）
  lightningIntervalS: [5, 11], // 真實秒數
  lightningRadiusM: 5,         // 落點 5 m 內被雷擊
  lightningStunS: 1.5,         // 被雷擊震倒 1.5 秒
  speedOptions: [1, 4, 10, 60],   // 天氣時鐘加速倍率；1× 為正式速度
  defaultSpeed: 4,             // 試玩回饋：10× 時約 9 分鐘一場雨＋出巢潮，探索一直被打斷；預設改成 4×（約 22 分鐘一場）
  // ---- 戰鬥（第二版新增）----
  // 「戰鬥中」＝最近 5 秒內打中狼或被咬；戰鬥中的 +3/s 取代走／跑的基礎累積，地面衰減照算（溪水裡戰鬥淨 −1/s）。
  combatWindowS: 5,
  combatReplacesMove: true,
  // 失血：累計每損失最大 HP 的 10% 就 +10（回滿血時歸零重算）。
  // 脫戰 8 秒後每秒回復 1.5% 最大 HP（設計檔沒寫回復，原型為了可玩性自選）。
  regenDelayS: 8,
  regenPctPerS: 0.015,
  wolfHp: 900,
  leaderHp: 2200,
  // 狼之原的小怪咬傷（試玩回饋：小怪太痛）：從 360／620 減半。只影響狼之原，Boss 頁血狼撲咬 643 在 boss.js 另算
  wolfBite: 180,               // 約 Lv.44 HP 的 2.2%：滿血約 45 口
  leaderBite: 310,
  biteRangeM: 1.9,
  biteWindupS: 0.35,           // 撲咬前搖（低頭蓄力）
  biteCooldownS: [1.4, 1.9],
  maxBiters: 2,                // 同時撲咬的狼最多 2 隻（其餘在外圈繞）
  knockdownS: 2.0,
  aggroS: 20,                  // 被打的狼群至少反擊 20 秒，期間氣味低於 40 也不放棄
  // 技能（id 0/1/2 對應第 1 層共用技能表 palette.js 的水平斬／斜斬／垂直斬；basic＝滑鼠左鍵普通斬）
  skills: {
    basic: { name: '普通斬', dmg: 120, range: 2.5, arcDeg: 100, dur: 0.42, cd: 0.45, push: 2.5, knockdown: false, roll: -20 },
    0: { name: '水平斬', dmg: 260, range: 2.9, arcDeg: 170, dur: 0.55, cd: 1.8, push: 5.0, knockdown: false, roll: 0 },
    1: { name: '斜斬', dmg: 310, range: 3.0, arcDeg: 110, dur: 0.46, cd: 1.3, push: 7.0, knockdown: false, roll: -38 },
    2: { name: '垂直斬', dmg: 480, range: 3.4, arcDeg: 55, dur: 0.7, cd: 2.4, push: 2.0, knockdown: true, roll: -90 }
  }
});

// ---- 素材與托爾格訂製劍「逆鬃」（第八版新增）----
// 數值照 floors/floor-028/items/（README.md 機讀區塊、item-f028-counter-mane.md）；本原型所有素材／採集／武器數值只寫在這裡。
export const CRAFT = Object.freeze({
  storageKey: 'f028-craft-v1',          // localStorage：素材與武器帶到 boss.html
  materials: {
    hide: { name: '血狼硬皮', short: '皮', color: '#c98a5a' },
    fang: { name: '狼王利齒', short: '牙', color: '#efe3c4' },
    iron: { name: '黑岩重鐵', short: '鐵', color: '#9aa3ad' },
    resin: { name: '霧杉樹脂', short: '脂', color: '#e8a640' }
  },
  // 擊倒掉落：[素材, 機率, 數量]，逐條擲骰
  drops: {
    wolf: [['hide', 0.65, 1], ['fang', 0.15, 1]],
    leader: [['hide', 1, 2], ['fang', 1, 2], ['fang', 0.5, 1]],
    boar: [['hide', 1, 1], ['fang', 0.6, 1]]          // 野豬（第四階段）：獠牙算狼牙
  },
  // 採集點：站定 workS 秒（移動、揮劍、被咬、被雷震倒即中斷）；採集中嗅跡每秒 +scentPerS（暴風雨中不累積）
  gather: {
    iron: { name: '黑岩落石堆', verb: '敲礦', workS: 3, yield: [2, 2], scentPerS: 4, respawnS: 300, reachM: 2.6 },
    resin: { name: '雷劈老霧杉', verb: '刮脂', workS: 4, yield: [1, 2], scentPerS: 3, respawnS: 300, reachM: 2.6 }
  },
  screeOffsetM: 6.4,                     // 落石堆在黑岩高點中心往草原方向 6.4 m（落雷半徑內：雷落點在中心 ±3 m、震倒半徑 5 m）
  resinTrees: [[97, 14], [96, -50], [-106, 44]],   // 東側人狼森林林緣兩棵、西側疏林一棵
  recipe: { hide: 6, fang: 3, iron: 4, resin: 2 },
  feeCol: 2400,                          // 規格的工錢；本原型沒有 Col，只在對話裡提
  weapon: {
    name: '逆鬃', nameEn: 'Counter-Mane',
    wolfDmgMult: 1.15,                   // 倒齒勾毛：對狼類（血狼／首領／朔牙）斬擊 +15%
    knockdownExtraS: 0.5,                // 勾住不放：擊倒 +0.5 秒
    bossWindowExtraS: 0.5,               // 朔牙的 Switch 窗口：持逆鬃者命中時 +0.5 秒，每個窗口一次
    combatScentCut: 1,                   // 樹脂封味：戰鬥嗅跡 +3/s → +2/s
    wolfPushMult: 0.8                    // 代價：倒齒吃掉擊退，對狼擊退 −20%
  }
});

// 黑岩關的店（2026-12 擴建，第三階段）【本計畫原創】。本原型沒有 Col：防具用素材以物易物，餐點記在鐵爪聯隊的帳上。
export const SHOP = Object.freeze({
  // 黑鋼甲冑：穿上後外觀改變（ally-gear.js 的外掛件），被咬的傷害打折；三件全穿 −15%
  gear: {
    mantle: { name: '狼皮披肩', cost: { hide: 3 }, cut: 0.04, look: { pelt: true }, note: '血狼硬皮縫的短披肩，擋風也擋牙。' },
    pauldrons: { name: '黑岩鋼肩甲', cost: { iron: 2, hide: 1 }, cut: 0.05, look: { pauldrons: true }, note: '兩片疊起來的黑岩鋼，狼從側面撲上來時先咬到它。' },
    cuirass: { name: '黑岩鋼胸甲', cost: { iron: 3, hide: 2, resin: 1 }, cut: 0.06, look: { cuirass: true }, note: '前後兩片黑岩鋼板，內襯用霧杉樹脂封過，不會吸汗發臭。' }
  },
  // 餐點與補給：place＝哪一家（food 炭火亭／bread 麵包坊／herb 藥草舖）。
  // heal：立刻回復最大 HP 的比例；scent：嗅跡立刻增減；mult＋durS：一段時間內嗅跡累積倍率；noBleed＋durS：失血不加嗅跡
  meals: {
    stew: { place: 'food', name: '炭烤根菜燉肉', heal: 0.4, note: '大塊根菜和燉到化開的肉。吃完身上暖起來。' },
    mint: { place: 'food', name: '高原薄荷茶', mult: 0.8, durS: 300, note: '涼得發麻。五分鐘內，嗅跡累積變慢兩成。' },
    goat: { place: 'food', name: '煙燻山羊肉', heal: 0.15, scent: 15, note: '炭火亭的招牌，香到隔一條街都聞得到——狼也聞得到。嗅跡 +15。' },
    rye: { place: 'bread', name: '黑麥硬麵包', heal: 0.2, note: '能放一個禮拜不壞，討伐隊人手一條。' },
    bun: { place: 'bread', name: '蜂蜜捲', heal: 0.1, note: '剛出爐的，蜂蜜從捲縫裡流出來。' },
    salve: { place: 'herb', name: '止血草膏', noBleed: true, durS: 300, note: '抹在傷口上，血味就散不出去。五分鐘內，失血不會增加嗅跡。' },
    incense: { place: 'herb', name: '霧杉薰香', scent: -20, cost: { resin: 1 }, note: '用你帶來的霧杉樹脂現調。往身上一熏，嗅跡 −20。' }
  }
});

/** 身上穿的防具合計減傷（0–1）。 */
export function gearCut(worn = []) { return worn.reduce((a, k) => a + (SHOP.gear[k]?.cut || 0), 0); }

/** 擊倒一隻狼的掉落。kind: 'wolf' | 'leader'。回傳 { hide: n, ... }（沒掉的不列）。 */
export function rollDrops(kind, rand = Math.random) {
  const out = {};
  for (const [m, p, n] of CRAFT.drops[kind] || []) if (rand() < p) out[m] = (out[m] || 0) + n;
  return out;
}
/** 配方還缺什麼：回傳 { hide: 2, ... }，空物件＝素材齊全。 */
export function missingFor(inv, recipe = CRAFT.recipe) {
  const out = {};
  for (const [m, n] of Object.entries(recipe)) if ((inv[m] || 0) < n) out[m] = n - (inv[m] || 0);
  return out;
}

const BEARINGS = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
export const DIR_ZH = { N: '北', NE: '東北', E: '東', SE: '東南', S: '南', SW: '西南', W: '西', NW: '西北' };

export function bearingOf(dir) { return BEARINGS[dir]; }

/** 世界座標：+X 東、-Z 北。回傳「風的來向」單位向量 [x, z]。 */
export function windFromVector(dir) {
  const b = (BEARINGS[dir] * Math.PI) / 180;
  return [Math.sin(b), -Math.cos(b)];
}

/** 每秒嗅跡變化率。surface: 'grass' | 'gravel' | 'water'。 */
export function scentRate({ surface, moving, running, idleTime, inStorm, inCombat = false, combatPerS = DESIGN.combatPerS }) {
  if (inStorm) return 0; // 雨中不累積（歸零在進入暴風雨時處理）
  let gain = 0;
  if (inCombat) gain = combatPerS;
  else if (moving && surface !== 'water') {
    if (running) gain = DESIGN.runPerS;
    else if (surface === 'grass') gain = DESIGN.grassWalkPerS;
  }
  const decays = [];
  if (surface === 'water') decays.push(DESIGN.waterDecayPerS);
  if (surface === 'gravel' && moving) decays.push(DESIGN.gravelDecayPerS);
  if (!moving && !inCombat && idleTime >= DESIGN.idleDelayS) decays.push(DESIGN.idleDecayPerS);
  const decay = decays.length ? Math.max(...decays) : 0;
  return gain - decay;
}

export function stepScent(scent, rate, dt) {
  return Math.min(DESIGN.scentMax, Math.max(0, scent + rate * dt));
}

/** 0 無、1 循跡（≥40）、2 合流獵殺（≥70）。 */
export function scentLevel(scent) {
  if (scent >= DESIGN.huntThreshold) return 2;
  if (scent >= DESIGN.trackThreshold) return 1;
  return 0;
}

/** 玩家是否在狼的上風（氣味會被風帶到狼那邊）。 */
export function isUpwind(player, wolf, windDir, coneDeg = CHOSEN.upwindConeDeg) {
  const dx = player[0] - wolf[0], dz = player[1] - wolf[1];
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return true;
  const [fx, fz] = windFromVector(windDir);
  return (dx * fx + dz * fz) / d >= Math.cos((coneDeg * Math.PI) / 180);
}

/** 依嗅跡、距離與風向判斷是否「開始」被循跡。 */
export function shouldStartTracking(scent, player, den, windDir) {
  const level = scentLevel(scent);
  if (level === 0) return false;
  const range = level === 2 ? DESIGN.huntRangeM : DESIGN.trackRangeM;
  const d = Math.hypot(player[0] - den[0], player[1] - den[1]);
  return d <= range && isUpwind(player, den, windDir);
}

// ---- 可重現的天氣時程（seeded） ----
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWind(rand) {
  let r = rand();
  for (const [dir, w] of Object.entries(CHOSEN.windWeights)) {
    if ((r -= w) <= 0) return dir;
  }
  return DESIGN.dominantWind;
}

/** 產生前 n 場暴風雨的 [start, end]（天氣時鐘秒）。 */
export function buildStormSchedule(seed = 28, n = 40) {
  const rand = mulberry32(seed);
  const storms = [];
  let t = CHOSEN.firstStormAtS;
  for (let i = 0; i < n; i++) {
    const [dMin, dMax] = DESIGN.stormDurationRangeS;
    const dur = Math.round(dMin + rand() * (dMax - dMin));
    storms.push({ start: t, end: t + dur });
    const jitter = (rand() * 2 - 1) * CHOSEN.stormIntervalJitterS;
    t += dur + Math.max(DESIGN.stormWarningLeadS + 60, DESIGN.stormMeanIntervalS + jitter - dur);
  }
  return storms;
}

/** 天氣時鐘 t 時的暴風雨相位。 */
export function stormPhaseAt(t, storms) {
  for (const s of storms) {
    if (t < s.start - DESIGN.stormWarningLeadS) return { phase: 'clear', next: s, until: s.start - t };
    if (t < s.start) return { phase: 'warning', next: s, until: s.start - t };
    if (t < s.end) return { phase: 'storm', next: s, until: s.end - t };
  }
  return { phase: 'clear', next: null, until: Infinity };
}

/** 風向預報：第 k 個 15 分鐘區段的風向（區段 0 固定為主風向 N）。 */
export function windAt(t, seed = 2028) {
  const k = Math.floor(t / DESIGN.forecastIntervalS);
  return windForSlot(k, seed);
}
export function windForSlot(k, seed = 2028) {
  if (k <= 0) return DESIGN.dominantWind;
  return pickWind(mulberry32(seed * 7919 + k * 104729));
}

/** 失血換算嗅跡：累計失血比例 acc（0–1），回傳 { scentGain, acc }。每滿 10% 就 +10。 */
export function bleedScent(acc, lostFrac) {
  acc += lostFrac;
  let gain = 0;
  while (acc >= 0.1 - 1e-9) { gain += DESIGN.bleedPer10PctHp; acc -= 0.1; }
  return { scentGain: gain, acc };
}

/** 依 CORE 公式算 HP（README §6）。 */
export function coreHp(lv) { return Math.round(250 + (lv - 1) * 140 + Math.pow(lv - 1, 1.52) * 5.8); }
