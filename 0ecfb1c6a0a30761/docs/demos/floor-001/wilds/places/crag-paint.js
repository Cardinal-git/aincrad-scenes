// 上半張是斷層的表面，下半張留給岩隙的植物，共用一次繪製。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';

export function cragPaint() {
  const sheet = document.createElement('canvas');
  sheet.width = 1024;
  sheet.height = 2048;
  const c = sheet.getContext('2d');
  c.fillStyle = '#dedbd2';
  c.fillRect(0, 0, 1024, 1024);
  // 沉積色斑、雨水刷過的石面和細砂。筆觸的長短分三個尺度。
  c.save();
  c.beginPath();
  c.rect(0, 0, 1024, 1024);
  c.clip();
  for (let i = 0; i < 34000; i++) {
    const rain = i < 340;
    const r = i < 1100 ? 18 : i < 4200 ? 5 : 1.4;
    const x = hash(i, 51) * 1024,
      y = hash(i, 52) * 1024;
    c.fillStyle = rain ? '#3844460d' : ['#54483513', '#ffffec40', '#73635919', '#7176441a'][i % 4];
    c.beginPath();
    c.ellipse(
      x,
      y,
      r * (0.2 + hash(i, 53) * (rain ? 1 : 5)),
      r * (rain ? 9 : 1),
      -0.08 + hash(i, 54) * 0.13,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  // 尖尾、崩口、受光的一邊和溝底。長裂縫才有支脈。
  function crack(x, y, angle, size, seed, fork) {
    const line = [];
    for (let j = 0; j <= 8; j++) {
      const w = Math.sin((j * Math.PI) / 8) * size * (0.012 + hash(seed, j, 57) * 0.023);
      line.push([x, y, w]);
      if (fork && j === 4) crack(x, y, angle + (seed % 2 ? 0.93 : -1.26), size * 0.42, seed + 893, false);
      const a = angle + (hash(seed, j, 56) - 0.5) * 0.61;
      x += (Math.cos(a) * size) / 8;
      y += (Math.sin(a) * size) / 8;
    }
    for (const [dy, width, color] of [
      [0, 2, '#453c3626'],
      [1, 0.82, '#fff7d8a6'],
      [-0.14, 0.65, '#3d34329a'],
    ]) {
      c.fillStyle = color;
      c.beginPath();
      for (const [x, y, w] of line) c.lineTo(x, y + (dy - width) * w);
      for (const [x, y, w] of line.slice().reverse()) c.lineTo(x, y + (dy + width) * w);
      c.fill();
    }
  }
  for (let i = 0; i < 330; i++) {
    crack(
      hash(i, 41) * 1024,
      hash(i, 42) * 1024,
      (i % 5 ? -0.08 : 1.1) + 0.29 * (hash(i, 43) - 0.5),
      (i < 30 ? 95 : 8) * (1 + hash(i, 44)),
      i,
      i < 30,
    );
  }
  c.restore();
  c.translate(0, 1024);
  for (let i = 0; i < 490; i++) {
    const x = 125 + 774 * hash(i, 91),
      y = 482 - hash(i, 92) * (193 + 100 * Math.sin(x / 92));
    c.fillStyle = y > 395 ? '#415c2a' : ['#749038', '#577934', '#96a849'][i % 3];
    c.beginPath();
    c.ellipse(x, y, 22, 38, x, 0, Math.PI * 2);
    c.fill();
  }
  // 成片的草、葉叢與不等長的垂藤。交錯疊色，把花留在向陽處。
  for (let i = 0; i < 90; i++) {
    const x = 98 + 828 * hash(i, 71);
    const len = 110 + 770 * hash(i, 72) ** 3;
    for (let j = 0; j < len; j += 13) {
      const r = 8 + 16 * hash(i, j, 74);
      c.fillStyle = ['#395329', '#667a32', '#8b9945', '#50682c'][j % 4];
      c.beginPath();
      c.ellipse(
        x + 22 * Math.sin(j / 85 + i) + (j % 2 ? 10 : -10),
        493 + 0.54 * j,
        r,
        r * 0.65,
        j % 2 ? -0.7 : 0.7,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
  }
  for (let i = 0; i < 1200; i++) {
    const x = 110 + 800 * hash(i, 75),
      y = 510 + 55 * hash(i, 76);
    const h = (50 + hash(i, 77) * 190) * (1.1 + 0.42 * Math.cos(x / 63));
    const lean = 180 * (hash(i, 78) - 0.5);
    c.fillStyle = ['#506322', '#a4af4b', '#697d32', '#84953d'][i % 4];
    c.beginPath();
    c.moveTo(x - 12, y);
    c.quadraticCurveTo(x, y - h * 0.75, x + lean, y - h);
    c.lineTo(x + 10, y);
    c.fill();
    if (i > 1150) {
      c.fillStyle = i % 2 ? '#fff7d3' : '#ffcd65';
      c.beginPath();
      c.arc(x + lean, y - h, 6, 0, Math.PI * 2);
      c.fill();
    }
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
