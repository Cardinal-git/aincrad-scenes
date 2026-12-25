// 兩種基本的聲音：一陣噪音，和一段會變調的嗓音。所有動物聲、腳步聲都由它們組成。
import { clamp } from '../lib/math.js';

const NOISE_SECONDS = 3;

export function createNoiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < samples.length; i++) {
    const white = Math.random() * 2 - 1;
    low = low * 0.97 + white * 0.03;
    samples[i] = white * 0.5 + low * 3;
  }
  return buffer;
}

// 開闊谷地的拖尾
export function createValleyEcho(context, seconds = 3.4) {
  const buffer = context.createBuffer(2, context.sampleRate * seconds, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      samples[i] = (Math.random() * 2 - 1) * (1 - t) ** 3.4 * Math.min(1, t / 0.02);
    }
  }
  const echo = context.createConvolver();
  echo.buffer = buffer;
  return echo;
}

// points：[[第幾秒, 音量], …]
export function shapeVolume(gain, start, points) {
  gain.gain.setValueAtTime(0.0001, start);
  for (const [seconds, volume] of points) gain.gain.linearRampToValueAtTime(volume, start + seconds);
}

export function playNoise(context, noise, output, start, options) {
  const { pitch = 300, endPitch = pitch, seconds = 0.2, volume = 0.5, filter = 'bandpass', sharpness = 1 } = options;
  const source = context.createBufferSource();
  const tone = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  tone.type = filter;
  tone.Q.value = sharpness;
  tone.frequency.setValueAtTime(pitch, start);
  tone.frequency.exponentialRampToValueAtTime(endPitch, start + seconds);
  shapeVolume(gain, start, [[0.01, volume], [seconds, 0.0001]]);
  source.connect(tone).connect(gain).connect(output);
  source.start(start, Math.random());
  source.stop(start + seconds + 0.05);
}

// pitches：依序滑過的音高；mouth：嘴型的共鳴；roughness：沙啞的抖動頻率
export function playVoice(context, output, start, options) {
  const { pitches, seconds = 0.25, volume = 0.4, wave = 'sawtooth', mouth = 500, roughness = 0 } = options;
  const oscillator = context.createOscillator();
  const formant = context.createBiquadFilter();
  const gain = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(pitches[0], start);
  pitches.slice(1).forEach((pitch, i) => {
    oscillator.frequency.linearRampToValueAtTime(pitch, start + (seconds * (i + 1)) / (pitches.length - 1));
  });
  formant.type = 'bandpass';
  formant.frequency.value = mouth;
  formant.Q.value = 1.4;
  shapeVolume(gain, start, options.strike
    ? [[.005, volume], [seconds * .24, volume * .42], [seconds, .0001]]
    : [[seconds * .15, volume], [seconds * .7, volume * .8], [seconds, .0001]]);
  if (roughness) {
    const rasp = context.createOscillator();
    const depth = context.createGain();
    rasp.frequency.value = roughness;
    depth.gain.value = volume * 0.5;
    rasp.connect(depth).connect(gain.gain);
    rasp.start(start);
    rasp.stop(start + seconds);
  }
  oscillator.connect(formant).connect(gain).connect(output);
  oscillator.start(start);
  oscillator.stop(start + seconds + 0.05);
}

// 聲音從哪個方向來：-1 左、1 右
export function panToward(ear, at) {
  const angle = Math.atan2(at.y - ear.y, at.x - ear.x) - ear.heading;
  return clamp(-Math.sin(angle), -1, 1);
}
