// 靜草坡之後的那一聲：風先停，鏡頭慢慢帶向坡線，三秒後第一隻狼仰頭，另外三隻接上，最後西邊很遠有一聲回應。
import { easeFactor } from '../../lib/math.js';
import { SPOTS, STOP_AT, groundHeight } from '../../terrain/land.js';

const FIRST_HOWL_SECONDS = 2.9;
const FIRST_HOWL_AT = STOP_AT.wolf - 112; // 走到這裡，狼剛好都在天際線上
const STARTS_BEFORE = STOP_AT.wolf - 100; // 再往前就跟狼並排了，轉頭也看不到
const WOLVES_ABREAST = STOP_AT.wolf - 90; // 過了這裡，鏡頭還給玩家
const HUSH_UNTIL = 13;
const STILLEST = 0.7; // 風退到三成就好：全停的話，走路時像聲音突然斷掉
const ENDS_AT = 17;
const FAR_FOREST = { x: -4150, y: 420 };

const CUES = [
  { at: FIRST_HOWL_SECONDS, wolf: 0, pitch: 292, seconds: 5.6, volume: 0.62 },
  { at: 7.4, wolf: 2, pitch: 246, seconds: 4.6, volume: 0.40 },
  { at: 9.0, wolf: 1, pitch: 338, seconds: 4.4, volume: 0.32 },
  { at: 9.3, wolf: 3, pitch: 272, seconds: 4.2, volume: 0.30 },
  { at: 14.2, from: FAR_FOREST, pitch: 262, seconds: 5, volume: 0.9 },
];

// 夜裡牠們不在丘上：經過時，菜田那邊會有一聲
const NIGHT_CALL = { pitch: 270, seconds: 5, volume: 0.8 };

export class CrestScene {
  constructor({ pack, sound, camera }) {
    Object.assign(this, { pack, sound, camera });
    this.hush = 0; // 0 平常，1 完全沒有風
    this.reset();
  }

  reset() {
    this.seconds = null;
    this.isDone = false;
    this.hasCalled = false;
    this.camera.focus = null;
  }

  update(dt, { player, wolves, isRaining, night, onEnd }) {
    // 跑得越快越早開始，第一聲才會落在同一個地方
    const startsFrom = FIRST_HOWL_AT - player.speed * FIRST_HOWL_SECONDS;
    const onStretch = player.along > startsFrom && player.along < STARTS_BEFORE && player.offRoad < 110;
    if (onStretch && night > 0.7 && !isRaining && !this.hasCalled) {
      this.hasCalled = true;
      this.sound.at('howl', SPOTS['field-copse'], NIGHT_CALL);
    }
    if (this.seconds === null && !this.isDone && wolves.doing === 'howl' && !isRaining && onStretch) {
      this.seconds = 0;
      this.#lookAtPack();
    }
    if (this.seconds !== null) this.#play(dt, onEnd);
    if (player.along > WOLVES_ABREAST) this.camera.focus = null;
    const isHushed = this.seconds !== null && this.seconds < HUSH_UNTIL;
    this.hush += ((isHushed ? STILLEST : 0) - this.hush) * easeFactor(dt, 0.8);
  }

  #play(dt, onEnd) {
    const before = this.seconds;
    this.seconds += dt;
    for (const cue of CUES) {
      if (before >= cue.at || this.seconds < cue.at) continue;
      const source = cue.from ?? this.pack.howl(cue.wolf, cue.seconds);
      if (source) this.sound.at('howl', source, cue);
    }
    if (this.seconds > ENDS_AT) {
      this.seconds = null;
      this.isDone = true;
      this.camera.focus = null;
      onEnd();
    }
  }

  // 鏡頭輕輕帶向坡線；玩家自己在看別處就不打擾。
  // 直向畫面左右很窄：對準領頭的兩隻，而且少放大，免得牠們掉到畫面外
  #lookAtPack() {
    const isNarrow = this.camera.camera.aspect < 1;
    const leaders = this.pack.wolves.slice(0, 2);
    const at = !leaders.every(wolf => wolf.awake) ? SPOTS['wolf-crest'] : {
      x: (leaders[0].x + leaders[1].x) / 2,
      y: (leaders[0].y + leaders[1].y) / 2,
    };
    this.camera.focus = { x: at.x, y: at.y, height: groundHeight(at.x, at.y) + 1.2, zoom: isNarrow ? 1.1 : 1.5 };
  }
}
