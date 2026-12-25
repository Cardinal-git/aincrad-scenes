// 把字和圖畫在木板或石板上，當成材質。paint 拿到畫布，自己畫
import * as THREE from '../../../../../vendor/three/build/three.module.js';

export function drawText(width, height, paint, { board = '#c4a67c', grain = 'rgba(90, 62, 36, .22)', ink = '#33241a' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = board;
  context.fillRect(0, 0, width, height);
  context.fillStyle = grain;
  for (let i = 0; i < height / 10; i++) context.fillRect(0, i * 10 + 3 * Math.sin(i * 2.3), width, 1.5);
  context.fillStyle = context.strokeStyle = ink;
  paint(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
}
