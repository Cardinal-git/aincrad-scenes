// 第 028 層在 The Seed 的外殼裡時，跟著世界的時段與天氣走。外殼只說現在是哪個時段、哪種天氣（各一個 id），不會先說接下來會怎樣。
//   createDay  時段 → 塔鐘的代表時刻。走到下一個時段時天色慢慢過去；第一次知道、隔了好幾個時段，就直接到位
//   unseen     大家直接到位時，這個人可不可以憑空換位置
//   worldStep  這一格真的過了多久
//   createSky  天氣 → 這一層原有的狀態：晴、雨前預警（黑旗與鐘聲）、暴風雨；冷霧與陰天只改霧和雲
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

// 時段 → [代表時刻, 名稱]；名稱與外殼的狀態列相同。傍晚用 17 點：冬天這時太陽剛下山，還有餘光
const PERIODS = { dawn: [6, '黎明'], morning: [9, '早晨'], day: [12, '白天'], noon: [12, '正午'], afternoon: [14.5, '午後'], dusk: [17, '黃昏'],
  evening: [17, '傍晚'], night: [23, '夜晚'], midnight: [0.5, '深夜'] };
const HOUR = 3600000, TURN_S = 30;                             // 天色從一個時段走到下一個，用這麼多秒
const NEXT_H = 11;                                             // 差得比這個多，就不是走到下一個時段（最長的是夜晚到早晨，10 小時）

const LONGEST = 1;                                             // 秒
/**
 * 天色與雨前倒數照真的時間走，手機一秒只有十格時也一樣（玩家、狼的移動另外算，每格最多 0.05 秒，見 main.js）。real：和上一格隔了幾秒。
 * 切到別的 App 再回來會隔很久：只算一秒，預警還剩多少就是多少，不會一回來就下雨。
 */
export const worldStep = (real) => Math.min(LONGEST, Math.max(0, real));

export const NEAR = 40;                                        // 公尺
/**
 * 大家直接到位時，這個人可不可以憑空換位置：玩家看不到才行。me、from、to 是玩家、他現在、他要去的地方；hidden：他現在本來就看不見（進了家門）。
 * 在玩家附近的、要去玩家附近的，照平常用走的。
 */
export function unseen(me, from, to, hidden) {
  const far = (at) => Math.hypot(at.x - me.x, at.z - me.z) > NEAR;
  return (hidden || far(from)) && (to.mode === 'home' || far(to));
}

/** clock：塔鐘（shared/sky 的 AincradClock）。arrange()：大家直接站到該在的地方（在玩家眼前的用走的）。 */
export function createDay({ clock, arrange = () => {} }) {
  let period = null, from = 0, way = 0, done = 1;              // 正在走的這一段：從哪裡、多長（毫秒）、走了多少（0～1）
  return {
    /**
     * 認不得的 id、玩家不在這一層或還沒登入（null）：維持原樣。第一次聽到就直接到位，不管玩家進場了沒：先逛再登入的人，
     * 這裡停在正午，世界可能是早上，慢慢過去就是半分鐘轉完大半天。離開很久才回來也一樣。
     */
    hear(id) {
      if (!Object.hasOwn(PERIODS, id ?? '') || id === period) return;
      const first = period === null, [hour] = PERIODS[id];
      period = id;
      if (first) { clock.setHours(hour); arrange(); return; }
      let h = (hour - clock.time.hours + 24) % 24;
      if (h > 21) h -= 24;                                     // 只差一點點就往回，不要多繞一整天
      from = clock.ms; way = h * HOUR; done = 0;
      if (h > NEXT_H) { done = 1; clock.setMs(from + way); arrange(); }
    },
    tick(dt) {
      if (done >= 1) return;
      done = Math.min(1, done + dt / TURN_S);
      clock.setMs(from + way * done * done * (3 - 2 * done));
    },
    label: () => (period ? PERIODS[period][1] : '…')
  };
}

// environment.yaml 的 weather_cycle → [名稱, 陰（0～1）, 霧（0～1）]
const WEATHERS = { clear_cold_wind: ['晴，冷風', 0, 0], cold_fog: ['冷霧', 1, 1], overcast: ['陰天', 1, 0], sudden_storm: ['暴風雨', 0, 0] };

/** leadS：雨前幾秒升黑旗、敲鐘（scent-rules.js 的 stormWarningLeadS）。 */
export function createSky(leadS) {
  let id = null, lead = 0, news = false;                       // lead：離下雨還有幾秒；news：剛換了天氣，畫面還沒跟上
  return {
    /**
     * 世界開始下暴風雨時，這裡先升黑旗、敲鐘，leadS 秒後才下：外殼沒有預報，玩家仍然來得及回城。
     * null（不知道）、這一層沒有對應的 id：交還給這一層自己的時程，不停在上一個天氣。
     */
    hear(said) {
      const next = Object.hasOwn(WEATHERS, said ?? '') ? said : null;
      if (next === id) return;
      id = next; news = true;
    },
    /**
     * 每幀：現在的樣子，null 是交給這一層自己的時程。phase、until 和 scent-rules.js 的 stormPhaseAt 相同（until：沒有預報就是 Infinity）。
     * shown：這一頁到上一格為止是什麼樣子（'clear'、'warning'、'storm'），還沒開始就是 null。要不要預警只看這個，不管外殼的通知誰先到：
     * 玩家看過不下雨的樣子，就先預警；一進來就在下，或本來就在下，就直接下。snap：不用慢慢變，只說一次。
     */
    now(dt, shown) {
      if (id === null) return null;
      const [name, gray, mist] = WEATHERS[id], at = news && shown === null;
      if (news && id === 'sudden_storm') lead = shown === null || shown === 'storm' ? 0 : leadS;
      news = false;
      if (id !== 'sudden_storm') return { phase: 'clear', until: Infinity, name, gray, mist, snap: at };
      if (lead > 0) lead = Math.max(0, lead - dt);
      return { phase: lead > 0 ? 'warning' : 'storm', until: lead > 0 ? lead : Infinity, name, gray, mist, snap: at };
    }
  };
}
