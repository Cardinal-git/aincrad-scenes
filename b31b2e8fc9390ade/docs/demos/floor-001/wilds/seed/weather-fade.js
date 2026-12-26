// 世界換了天氣：雲慢慢長、天慢慢暗，不要一格就變。原本的下雨是玩家自己按的，整片天直接換過去。
// 做法是暫時接手天空的兩個設定，在新舊之間分很多小步走過去；走完就放手。
import { lerp } from '../lib/math.js';

const TAKES = 12; // 秒
const STEPS = 30; // 每一步天空都要重算光，所以不必每格都走

// 兩份設定混在一起。只混數字；顏色、名字這些不是數字的，用後面那一份
export function mix(from, to, share) {
  if (typeof from === 'number' && typeof to === 'number') return lerp(from, to, share);
  if (!from || !to || typeof from !== 'object' || typeof to !== 'object' || Array.isArray(to)) return to;
  return Object.fromEntries(Object.keys(to).map(key => [key, mix(from[key], to[key], share)]));
}

export class WeatherFade {
  constructor(sky) {
    this.setPreset = sky.setPreset.bind(sky);
    this.setFog = sky.setFogScale.bind(sky);
    this.shown = null; // 現在畫的是哪一份設定；開場暖機時就會叫過
    this.isWanted = false; // 下一次換天氣要慢慢來
    this.fade = null; // { from, to, spent, step }
    sky.setPreset = next => {
      if (next === this.shown) return this.setPreset(next); // 天空自己重套一次現在的設定，不是換天氣
      const from = this.shown;
      const isSlow = this.isWanted && from;
      this.isWanted = false;
      this.fade = isSlow ? { from, to: next, fogFrom: this.fog, spent: 0, step: 0 } : null;
      if (isSlow) return;
      this.shown = next;
      return this.setPreset(next);
    };
    sky.setFogScale = scale => {
      const { fade } = this;
      this.fog = fade ? lerp(fade.fogFrom ?? scale, scale, fade.spent / TAKES) : scale;
      this.setFog(this.fog);
    };
  }

  update(seconds) {
    const { fade } = this;
    if (!fade) return;
    fade.spent = Math.min(TAKES, fade.spent + seconds);
    const step = Math.floor((fade.spent / TAKES) * STEPS);
    if (step === fade.step) return;
    fade.step = step;
    this.shown = step === STEPS ? fade.to : mix(fade.from, fade.to, step / STEPS);
    this.setPreset(this.shown);
    if (step === STEPS) this.fade = null;
  }
}
