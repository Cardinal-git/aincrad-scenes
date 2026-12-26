// 聲音總管。全部現算，不載入音檔；玩家第一次動手之後才開聲。
import { FEEL, reactionOf, variant } from '../fight/feel.js';
import { createNoiseBuffer, createValleyEcho, panToward, playNoise, playVoice, shapeVolume } from './synth.js';
import { BELL_PARTIALS, BELL_PITCH, HOUR_TUNE, HOWL_CONTOUR, PLAZA_TUNE, TOWN_BELLS, TUNE_BEAT, VOICES } from './voices.js';

// 風量、風的明暗、草葉。沒有地標的路段也保留各自的底色。
const AIR = {
  'outer-town': [.48, .83, .16], 'river-road': [.76, .76, .3], meadow: [.65, 1.12, .78],
  'east-road': [.75, 1, .72], 'west-wood': [.74, .55, .36], marsh: [.72, 1.3, .65],
  'north-road': [1.08, 1.42, .44], 'hill-trail': [.86, .75, .55], barrens: [.42, .48, 0],
  'rim-road': [.43, 1.05, .25], 'valley-road': [.68, .85, .44], 'tower-road': [.9, .55, .2],
};
const LOG_LENGTH = 80;
const SPEED_OF_SOUND = 343;
const HUM_PITCHES = [118, 121.6, 176, 239];

export class WildSound {
  constructor() {
    this.context = null;
    this.muted = false;
    this.ear = { x: 0, y: 0, heading: 0 };
    this.hits = [];
    this.shatters = [];
    this.charges = new WeakMap();
    this.lastHit = {};
    this.log = []; // 最近發過的聲音，給檢查用
  }

  // 瀏覽器規定要由玩家的動作觸發。context 可以傳入，方便離線量波形
  start(context = null) {
    if (this.context) {
      this.wake();
      return;
    }
    this.isOffline = Boolean(context);
    try {
      this.context = context ?? new AudioContext();
    } catch (error) {
      console.warn('這個瀏覽器沒有聲音', error);
      return;
    }
    try {
      this.#build();
    } catch (error) {
      // 沒有聲音也要能走
      this.context = null;
      console.warn('聲音開不起來', error);
    }
  }

  // 切走分頁就停，回來再繼續
  pause() {
    this.context?.suspend?.()?.catch(() => {});
  }

  // 被來電或系統中斷過，下一次碰畫面時接回來
  wake() {
    if (this.context && this.context.state !== 'running') this.context.resume?.()?.catch(() => {});
  }

  // 瀏覽器還沒准許、或被來電打斷時，時間不走：這時排進去的聲音會積著，一恢復就同時響
  get #isPlaying() {
    return this.context !== null && (this.context.state === 'running' || this.isOffline);
  }

  #build() {
    const { context: audio } = this;
    this.output = audio.createGain();
    this.output.gain.value = 0.8;
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -12;
    this.gate = audio.createGain();
    this.output.connect(limiter).connect(this.gate).connect(audio.destination);
    this.air = audio.createGain();
    this.air.connect(this.output);
    this.echo = createValleyEcho(audio);
    this.wall = audio.createDelay(.3);
    this.wall.delayTime.value = .115;
    this.wall.connect(this.output);
    const echoLevel = audio.createGain();
    echoLevel.gain.value = 0.55;
    this.echo.connect(echoLevel).connect(this.output);
    this.noise = createNoiseBuffer(audio);
    this.beds = {
      wind: this.#noiseBed('bandpass', 380, 0.6),
      grass: this.#noiseBed('bandpass', 2600, 0.5),
      rain: this.#noiseBed('highpass', 1500, 0.3, true),
      brook: this.#noiseBed('bandpass', 900, 0.7, true),
      gust: this.#noiseBed('bandpass', 350, 0.9, true),
      fire: this.#noiseBed('bandpass', 700, 0.8),
      hum: this.#hum(),
    };
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // 在某處發一聲。detail 依種類不同：腳步是地面、嚎叫是 { pitch, seconds, volume }、鐘是敲幾下
  at(kind, where, detail) {
    if (kind === 'halt' || kind === 'charge' || kind === 'cut' && detail?.weight === 'last') {
      this.charges.get(where)?.setValueAtTime(0, this.context.currentTime);
      this.charges.delete(where);
      if (kind === 'halt') return;
    }
    if (kind !== 'step') this.#remember(kind);
    if (!this.#isPlaying || this.muted) return;
    if (kind === 'cut' && detail?.weight === 'last') {
      const { currentTime: now } = this.context;
      const { duck, attack, hold, recover, hush } = FEEL.sound;
      this.gate.gain.cancelScheduledValues(now);
      this.gate.gain.setValueAtTime(0, now);
      this.gate.gain.setValueAtTime(1, now + hush);
      const { gain } = this.air;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(duck, now, attack);
      gain.setTargetAtTime(1, now + hold, recover);
    }
    if (kind === 'shatter') {
      const { currentTime: now } = this.context;
      const { shatters, window } = FEEL.sound;
      this.shatters = this.shatters.filter(end => end > now);
      if (this.shatters.length >= shatters) return;
      this.shatters.push(now + window);
    }
    if (kind === 'howl') this.#howl(where, detail);
    else if (kind === 'bell') this.#ringBell(where, detail);
    else if (kind === 'hour') this.#playHour(where, detail);
    else this.#speak(kind, where, detail);
  }

  // 廣場的曲子。beat 一拍幾秒；muffled 隔著牆，只剩低的；offKey 走音多少（半音）
  tune(
    where,
    {
      pitch = 262,
      beat = 0.42,
      wave = 'triangle',
      volume = 0.2,
      loudWithin = 20,
      muffled = false,
      offKey = 0,
      notes = PLAZA_TUNE,
    } = {},
  ) {
    if (!this.#isPlaying || this.muted) return;
    const { input } = this.#placeSource(where, loudWithin);
    if (muffled) input.frequency.value = 520;
    const start = this.context.currentTime + 0.05;
    notes.forEach(([semitones, at, long], i) => {
      const drift = offKey * Math.sin(i * 2.7);
      const tone = pitch * 2 ** ((semitones + drift) / 12);
      playVoice(this.context, input, start + at * beat, {
        pitches: [tone * 0.985, tone, tone],
        seconds: long * beat * 0.92,
        volume,
        wave,
        mouth: tone * 2.2,
      });
    });
  }

  // 每一格更新背景聲。scene 的各項見 main.js
  update(dt, scene) {
    this.ear = scene.ear;
    if (!this.#isPlaying) return;
    const { gust, quietness, hush, rain, wood, night } = scene;
    this.road = scene;
    const [wind, tone, blades] = AIR[scene.leg] ?? [1, 1, 1];
    const open = 1 - wood;
    const near = (metres, reach) => Math.exp(-metres / reach);
    this.#setBed('wind', (0.036 + 0.065 * gust + 0.04 * quietness) * (1 - 0.97 * hush) * wind, (260 + 420 * gust) * tone);
    this.#setBed('grass', (0.006 + 0.022 * gust * (1 + 1.6 * quietness) * open) * (1 - 0.98 * hush) * blades, 1900 + 1500 * gust);
    this.#setBed('rain', 0.072 * rain, wood > 0.4 ? 900 : 1500);
    const { dock, falls, cliff } = scene;
    const away = spot => spot ? Math.hypot(spot.x - scene.ear.x, spot.y - scene.ear.y) : Infinity;
    const pan = (bed, spot, share) => this.beds[bed].pan.pan.setTargetAtTime(
      spot ? .8 * panToward(this.ear, spot) * share : 0, this.context.currentTime, .15);
    // 雨從西北方來，仍留大部分在中央，對應雨絲在世界裡的傾斜。
    if (rain > .001) pan('rain', { x: this.ear.x - .14, y: this.ear.y + .038 }, .46);
    const shore = near(away(dock), 25);
    this.#setBed('brook', ((dock ? .105 : .2) * near(scene.toBrook, 16) + .048 * shore) * (1 - hush), 900 - 340 * shore);
    pan('brook', dock, Math.min(1, 2 * shore));
    // 沼堤沿用遠瀑的聲道；低處的水聲慢，蘆葦隨風一起抬起。
    const marsh = scene.leg === 'marsh';
    const swell = marsh ? .5 + .5 * Math.sin(this.context.currentTime * 1.7 + gust * 4) : 0;
    const roar = marsh ? .048 + .031 * swell
      : falls ? .29 * near(away(falls), 88) : .05 * gust * near(away(cliff), 100);
    this.#setBed('gust', roar * (1 - hush), marsh ? 145 + 110 * swell : falls ? 185 : 1120 + 290 * gust);
    pan('gust', falls ?? cliff, 1);
    this.#setBed('fire', 0.1 * near(scene.toFire, 7));
    this.#setBed('hum', 0.16 * near(Math.max(0, scene.toHive - 4), 17) * scene.hiveActivity, scene.isThreatened ? 2200 : 800);
    this.beds.hum.pan.pan.setTargetAtTime(panToward(this.ear, scene.hive) * 0.7, this.context.currentTime, 0.2);
    if (hush > .1 || scene.leg === 'barrens') return;
    if (dock && shore > .035) {
      this.untilWash = (this.untilWash ?? .3) - dt;
      if (this.untilWash < 0) {
        this.untilWash = 1.4 + Math.random() * 1.8;
        this.at('wash', dock);
      }
    }
    this.untilDetail = (this.untilDetail ?? .8) - dt;
    if (this.untilDetail < 0) {
      this.untilDetail = 2.1 + Math.random() * 2.2;
      if (shore > .043) this.at('mooring', dock);
      if (scene.leg === 'west-wood') this.#maybe('twig', 1, 13);
      if (scene.herd) {
        const cows = scene.herd.filter(cow => cow.awake && away(cow) < 54);
        if (cows.length) this.at('cowbell', cows[Math.floor(Math.random() * cows.length)]);
      }
    }
    if (quietness < 0.25) this.#maybe('bird', dt * (0.1 + 0.32 * wood) * (1 - night) * (1 - rain), 40);
    if (quietness < 0.6) this.#maybe('cricket', dt * 0.7 * night * (1 - rain), 24);
  }

  #remember(kind) {
    this.log.push(kind);
    if (this.log.length > LOG_LENGTH) this.log.shift();
  }

  #maybe(kind, chance, reach) {
    if (Math.random() > chance) return;
    const offset = () => (Math.random() * 2 - 1) * reach;
    this.at(kind, { x: this.ear.x + offset(), y: this.ear.y + offset() });
  }

  #noiseBed(type, pitch, sharpness, directional = false) {
    const { context: audio } = this;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = pitch;
    filter.Q.value = sharpness;
    gain.gain.value = 0;
    const pan = directional ? audio.createStereoPanner() : null;
    source.connect(filter).connect(gain);
    (pan ? gain.connect(pan) : gain).connect(this.air);
    source.start(0, Math.random() * 2);
    return { gain, filter, pan };
  }

  // 蜂巢：幾個相近的低音一起抖
  #hum() {
    const { context: audio } = this;
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    const pan = audio.createStereoPanner();
    const flutter = audio.createOscillator();
    const flutterDepth = audio.createGain();
    gain.gain.value = 0;
    filter.frequency.value = 900;
    flutter.frequency.value = 23;
    flutterDepth.gain.value = 0.35;
    flutter.connect(flutterDepth);
    for (const pitch of HUM_PITCHES) {
      const oscillator = audio.createOscillator();
      const level = audio.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = pitch;
      level.gain.value = 0.25;
      flutterDepth.connect(level.gain);
      oscillator.connect(level).connect(filter);
      oscillator.start();
    }
    flutter.start();
    filter.connect(gain).connect(pan).connect(this.air);
    return { gain, filter, pan };
  }

  #setBed(name, volume, pitch) {
    const { gain, filter } = this.beds[name];
    const now = this.context.currentTime;
    gain.gain.setTargetAtTime(this.muted ? 0 : volume, now, 0.4);
    if (pitch) filter.frequency.setTargetAtTime(pitch, now, 0.5);
  }

  // 遠的聲音比較小、比較悶、有方向
  #placeSource(where, loudWithin) {
    const { context: audio, ear } = this;
    const away = Math.hypot(where.x - ear.x, where.y - ear.y);
    const input = audio.createBiquadFilter();
    const level = audio.createGain();
    const pan = audio.createStereoPanner();
    input.frequency.value = Math.max(700, 16000 * Math.exp(-away / 90));
    level.gain.value = loudWithin / (loudWithin + Math.max(0, away - 2));
    pan.pan.value = panToward(ear, where) * 0.85;
    input.connect(level).connect(pan).connect(this.output);
    return { input, level, pan };
  }

  #speak(kind, where, detail) {
    const { context: audio, noise } = this;
    const last = kind === 'cut' && detail?.weight === 'last';
    if (kind === 'cut' || kind === 'clang') {
      const surface = detail?.surface ?? detail ?? (kind === 'cut' ? 'fur' : 'metal');
      this.hits = this.hits.filter(end => end > audio.currentTime);
      if (this.hits.length >= FEEL.sound.cap) return;
      this.hits.push(audio.currentTime + FEEL.sound.window);
      const index = this.lastHit[surface] = variant(this.lastHit[surface]);
      const pitch = reactionOf(where)?.sound?.pitch ?? 1;
      const ratio = pitch * (1 + (Math.random() * 2 - 1) * FEEL.sound.variation);
      detail = { surface, index, last, ratio: last ? ratio * FEEL.sound.low : ratio, gain: FEEL.sound.gain[detail?.weight] ?? 1 };
    }
    const reach = kind === 'wash' || kind === 'mooring' ? 24 : kind === 'step' ? 20 : kind === 'sail' ? 29 : 9;
    const { input, pan, level: volume } = this.#placeSource(where, reach);
    if (kind === 'charge') this.charges.set(where, volume.gain);
    // 耳朵的位置晚更新一格，橫著走會把自己的腳聲全送到一邊。只取左右靴的間距。
    if (kind === 'step' && where.figure) {
      const side = where.figure.steps % 2 ? 1 : -1;
      pan.pan.value = side * 0.12 * Math.cos(where.heading - this.ear.heading);
    }
    if (kind === 'step' && this.road) {
      const { bounce, slap } = this.road;
      // 只送腳步，不讓整片風和溪水也灌進迴響。
      for (const [level, bus] of [[bounce, this.echo], [slap, this.wall]]) {
        if (!level) continue;
        const send = audio.createGain();
        send.gain.value = level;
        pan.connect(send).connect(bus);
      }
    }
    const start = audio.currentTime + (last ? FEEL.sound.hush : .01);
    const source = {
      noise: ({ after = 0, ...options }) => playNoise(audio, noise, input, start + after, options),
      voice: ({ after = 0, ...options }) => playVoice(audio, input, start + after, options),
    };
    VOICES[kind](source, detail);
    if (kind === 'step' && this.road?.leg === 'north-road' && detail === 'dirt') VOICES.grit(source);
  }

  #howl(where, { pitch = 300, seconds = 5, volume = 0.5 } = {}) {
    const { context: audio } = this;
    const { input, level } = this.#placeSource(where, 120);
    const start = audio.currentTime + 0.03;
    const throat = audio.createBiquadFilter();
    const muzzle = audio.createBiquadFilter();
    const gain = audio.createGain();
    throat.type = 'lowpass';
    throat.frequency.value = 1150;
    muzzle.type = 'peaking';
    muzzle.frequency.value = 760;
    muzzle.gain.value = 7;

    const vibrato = audio.createOscillator();
    const vibratoDepth = audio.createGain();
    vibrato.frequency.value = 5.1;
    vibratoDepth.gain.setValueAtTime(0, start);
    vibratoDepth.gain.linearRampToValueAtTime(pitch * 0.018, start + seconds * 0.5);
    vibrato.connect(vibratoDepth);

    const oscillators = [
      ['triangle', 1],
      ['sawtooth', 0.16],
    ].map(([wave, share]) => {
      const oscillator = audio.createOscillator();
      const mix = audio.createGain();
      oscillator.type = wave;
      mix.gain.value = share;
      HOWL_CONTOUR.forEach(([progress, multiple], i) => {
        if (i === 0) oscillator.frequency.setValueAtTime(pitch * multiple, start);
        else oscillator.frequency.linearRampToValueAtTime(pitch * multiple, start + progress * seconds);
      });
      vibratoDepth.connect(oscillator.frequency);
      oscillator.connect(mix).connect(throat);
      return oscillator;
    });
    shapeVolume(gain, start, [
      [0.35, volume * 0.45],
      [seconds * 0.28, volume],
      [seconds * 0.68, volume * 0.85],
      [seconds, 0.0001],
    ]);
    throat.connect(muzzle).connect(gain).connect(input);
    level.connect(this.echo);
    for (const oscillator of [...oscillators, vibrato]) {
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.1);
    }
  }

  // 整點的報時曲。聲音走得比光慢：站在兩座村鎮中間，會聽到一先一後
  #playHour(where, town) {
    const { context: audio, ear, noise } = this;
    const { pitch, wood, share, loudWithin } = TOWN_BELLS[town];
    const { input, level } = this.#placeSource(where, loudWithin);
    // 近處留起音，離鎮後先失去金屬的高頻；遠處的回音一起退掉。
    const metres = Math.hypot(where.x - ear.x, where.y - ear.y);
    const near = loudWithin / (loudWithin + metres);
    level.gain.value *= .16 + .56 * near;
    input.frequency.value = 520 + 8500 * near ** 3;
    const send = audio.createGain();
    send.gain.value = .18 + .42 * near;
    level.connect(send).connect(this.echo);
    const start = audio.currentTime + 0.05 + metres / SPEED_OF_SOUND;
    for (const [semitones, beat] of HOUR_TUNE) {
      const at = start + beat * TUNE_BEAT;
      if (wood) playNoise(audio, noise, input, at, { filter: 'bandpass', pitch: pitch * 2, seconds: 0.05, volume: 0.35 * wood });
      this.#strike(input, at, pitch * 2 ** (semitones / 12), share, 0.42);
    }
  }

  #strike(input, start, pitch, share, loudness) {
    const { context: audio } = this;
    for (const [multiple, volume, seconds] of BELL_PARTIALS) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const lasts = seconds * share;
      oscillator.frequency.value = pitch * multiple;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(volume * loudness, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0002, start + lasts);
      oscillator.connect(gain).connect(input);
      oscillator.start(start);
      oscillator.stop(start + lasts + 0.1);
    }
  }

  // 用手敲的鐘：慢慢的，一下一下
  #ringBell(where, strokes = 1) {
    const { context: audio } = this;
    for (let stroke = 0; stroke < strokes; stroke++) {
      const { input, level } = this.#placeSource(where, 150);
      const start = audio.currentTime + 0.05 + stroke * 3.1;
      this.#strike(input, start, BELL_PITCH, 1, 0.6);
      level.connect(this.echo);
    }
  }
}
