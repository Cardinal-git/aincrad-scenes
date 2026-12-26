// 臉是畫的：眼睛、眉毛、嘴、皺紋畫在一張共用的大圖上，每個人一格。
// 外形（people/looks.js 的 face）決定這個人看起來幾歲、累不累、愛不愛笑。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const CELL = 224; // 一張臉幾個像素
export const FACE_COLUMNS = 8;
export const FACE_ROWS = 4;
// 一格對應臉上的範圍，公尺
export const FACE_AREA = { left: -0.1, bottom: 1.54, width: 0.2, height: 0.2 };

const DEFAULT_FACE = {
  eyes: '#5a4632',
  open: 1, // 眼睛睜多大
  eyeSize: 1,
  brow: 0, // 正值眉尾往下，看起來溫和；負值看起來兇
  browWeight: 1,
  smile: 0.1, // -1～1
  lips: 0.35, // 嘴唇顏色多明顯
  age: 0, // 0 年輕，1 很老
  stubble: 0,
  blush: 0.35,
  lashes: 0.5,
};

let atlas = null;
const slots = new Map();

export function faceTexture() {
  if (atlas || typeof document === 'undefined') return atlas?.texture ?? null;
  const canvas = document.createElement('canvas');
  canvas.width = CELL * FACE_COLUMNS;
  canvas.height = CELL * FACE_ROWS;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.premultiplyAlpha = true; // 半透明的邊才不會發黑
  atlas = { canvas, texture, context: canvas.getContext('2d') };
  return texture;
}

// 這個人的臉在第幾格；第一次問的時候才畫
export function faceSlotOf(look) {
  if (!faceTexture()) return 0;
  if (slots.has(look)) return slots.get(look);
  const slot = slots.size % (FACE_COLUMNS * FACE_ROWS);
  slots.set(look, slot);
  const { context, texture } = atlas;
  context.save();
  context.beginPath();
  context.rect((slot % FACE_COLUMNS) * CELL, Math.floor(slot / FACE_COLUMNS) * CELL, CELL, CELL);
  context.clip();
  context.translate((slot % FACE_COLUMNS) * CELL + CELL / 2, Math.floor(slot / FACE_COLUMNS) * CELL);
  paintFace(context, { ...DEFAULT_FACE, ...look.face, hair: look.beard?.color ?? look.hair, skin: look.skin });
  context.restore();
  texture.needsUpdate = true;
  return slot;
}

const PIXELS = CELL / FACE_AREA.width;
const row = height => (FACE_AREA.bottom + FACE_AREA.height - height) * PIXELS; // 離地幾公尺 → 第幾列

function softSpot(context, x, y, radius, color, strength) {
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(${color},${strength})`);
  glow.addColorStop(1, `rgba(${color},0)`);
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function stroke(context, width, color, draw) {
  context.lineWidth = width;
  context.strokeStyle = color;
  context.lineCap = 'round';
  context.beginPath();
  draw();
  context.stroke();
}

function paintEye(context, face) {
  const wide = 19 * face.eyeSize;
  const tall = 12.5 * face.eyeSize * face.open;
  const outline = () => {
    context.beginPath();
    context.moveTo(-wide, 2);
    context.bezierCurveTo(-wide * 0.62, -tall * 1.05, wide * 0.42, -tall * 1.18, wide, -1);
    context.bezierCurveTo(wide * 0.55, tall * 0.86, -wide * 0.5, tall * 0.9, -wide, 2);
    context.closePath();
  };
  softSpot(context, 0, -3, wide * 1.7, '70,38,28', 0.2); // 眼窩
  context.save();
  outline();
  context.clip();
  context.fillStyle = '#f3ece2';
  context.fillRect(-wide, -tall * 1.4, wide * 2, tall * 3);
  context.fillStyle = 'rgba(70,45,45,.32)'; // 上眼皮的影子
  context.fillRect(-wide, -tall * 1.4, wide * 2, tall * 0.85);
  const iris = 10.4 * face.eyeSize;
  const shine = context.createRadialGradient(0, iris * 0.5, iris * 0.1, 0, 0, iris);
  shine.addColorStop(0, '#ffffff');
  shine.addColorStop(0.32, face.eyes);
  shine.addColorStop(1, '#15100e');
  context.globalAlpha = 1;
  context.fillStyle = face.eyes;
  context.beginPath();
  context.arc(0, -0.6, iris, 0, 7);
  context.fill();
  context.globalAlpha = 0.72;
  context.fillStyle = shine;
  context.fill();
  context.globalAlpha = 1;
  context.fillStyle = '#0e0a0a';
  context.beginPath();
  context.arc(0, -0.6, iris * 0.44, 0, 7);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,.95)';
  context.beginPath();
  context.arc(-iris * 0.34, -iris * 0.42, iris * 0.24, 0, 7);
  context.fill();
  context.restore();
  // 上眼線、眼尾、下眼線、雙眼皮
  stroke(context, 3.1 + 1.5 * face.lashes, '#241712', () => {
    context.moveTo(-wide - 0.5, 2.4);
    context.bezierCurveTo(-wide * 0.62, -tall * 1.1, wide * 0.42, -tall * 1.24, wide + 2 * face.lashes, -2.4 * face.lashes);
  });
  stroke(context, 1.3, 'rgba(70,40,30,.55)', () => {
    context.moveTo(-wide * 0.5, tall * 0.7);
    context.quadraticCurveTo(wide * 0.3, tall * 0.92, wide * 0.92, 1);
  });
  stroke(context, 1.4, 'rgba(90,50,36,.45)', () => {
    context.moveTo(-wide * 0.85, -tall * 0.72);
    context.bezierCurveTo(-wide * 0.3, -tall * 1.62, wide * 0.5, -tall * 1.66, wide * 0.98, -tall * 0.62);
  });
}

function paintBrow(context, face) {
  const drop = face.brow * 9;
  context.fillStyle = face.hair;
  context.globalAlpha = 0.92;
  context.beginPath();
  context.moveTo(-19, 2 - drop * 0.4);
  context.quadraticCurveTo(2, -7.5 - drop * 0.3, 24, 2 + drop);
  context.quadraticCurveTo(3, -1.6 + 1.6 * face.browWeight - drop * 0.3, -18, 6.6 * face.browWeight - drop * 0.4);
  context.closePath();
  context.fill();
  context.globalAlpha = 1;
}

function paintMouth(context, face) {
  const wide = 19 + 4 * Math.max(0, face.smile);
  const curl = face.smile * 5.5;
  context.fillStyle = `rgba(172,84,74,${0.3 + 0.5 * face.lips})`;
  context.beginPath();
  context.moveTo(-wide, -curl);
  context.quadraticCurveTo(-7, -4.4, 0, -2.6);
  context.quadraticCurveTo(7, -4.4, wide, -curl);
  context.quadraticCurveTo(0, 9.5 + curl * 0.4, -wide, -curl);
  context.fill();
  stroke(context, 2.1, 'rgba(92,40,34,.88)', () => {
    context.moveTo(-wide, -curl);
    context.quadraticCurveTo(0, curl * 1.15 + 1.2, wide, -curl);
  });
  softSpot(context, 0, 15, 13, '96,50,36', 0.22); // 下唇的影子
}

function paintAge(context, face) {
  const line = strength => `rgba(96,56,40,${strength * face.age})`;
  for (const sign of [-1, 1]) {
    stroke(context, 2.2, line(0.42), () => {
      // 法令紋
      context.moveTo(sign * 15, row(1.607));
      context.quadraticCurveTo(sign * 27, row(1.597), sign * 29, row(1.577));
    });
    stroke(context, 1.9, line(0.42), () => {
      // 眼袋
      context.moveTo(sign * 22, row(1.6275));
      context.quadraticCurveTo(sign * 38, row(1.6205), sign * 55, row(1.631));
    });
    for (const lift of [-5, 0, 5])
      stroke(context, 1.3, line(0.36), () => {
        // 笑紋
        context.moveTo(sign * 61, row(1.643) + lift * 0.4);
        context.lineTo(sign * 71, row(1.644) + lift);
      });
  }
  for (const height of [1.69, 1.699, 1.708])
    stroke(context, 1.7, line(0.3), () => {
      context.moveTo(-34, row(height) + 2);
      context.quadraticCurveTo(0, row(height) - 3, 34, row(height) + 2);
    });
}

function paintFace(context, face) {
  for (const sign of [-1, 1]) {
    softSpot(context, sign * 50, row(1.608), 26, '206,92,72', 0.42 * face.blush);
    softSpot(context, sign * 11, row(1.627), 13, '104,58,42', 0.2); // 鼻側
  }
  softSpot(context, 0, row(1.6045), 12, '104,52,40', 0.26);
  for (const sign of [-1, 1]) {
    context.fillStyle = 'rgba(70,34,28,.62)';
    context.beginPath();
    context.ellipse(sign * 5.4, row(1.6062), 2.6, 1.5, sign * -0.35, 0, 7);
    context.fill();
  }
  if (face.stubble) {
    for (let i = 0; i < 900 * face.stubble; i++) {
      const angle = (i * 2.399) % Math.PI;
      const out = 26 + ((i * 7.31) % 38);
      context.fillStyle = `rgba(52,38,32,${0.22 + 0.2 * ((i * 0.37) % 1)})`;
      context.fillRect(Math.cos(angle) * out * 1.02, row(1.592) + Math.sin(angle) * out * 0.95 - 4, 1.5, 1.9);
    }
  }
  paintAge(context, face);
  for (const sign of [-1, 1]) {
    context.save();
    context.translate(sign * 0.0355 * PIXELS, row(1.6385));
    context.scale(sign, 1);
    paintEye(context, face);
    context.translate(0, row(1.6625) - row(1.6385));
    paintBrow(context, face);
    context.restore();
  }
  context.save();
  context.translate(0, row(1.5835));
  paintMouth(context, face);
  context.restore();
}
