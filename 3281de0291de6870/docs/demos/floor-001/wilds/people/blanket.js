// 睡覺蓋的毯子：從肩膀蓋到腳，中間隆起，邊緣貼著地。側躺的位置照 kit-body.js 的 LYING。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';

const COLOURS = ['#7d5a4a', '#5f6f68', '#8a7650', '#6d5a72'];

export function createBlanket(material, name) {
  const [across, along] = [9, 12];
  const cloth = new THREE.PlaneGeometry(1.2, 1.5, across, along).rotateX(-Math.PI / 2);
  const { position } = cloth.attributes;
  const colours = [];
  const seed = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const [main, stripe] = [0, 1].map(k => new THREE.Color(COLOURS[(seed + k) % 4]));
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const side = Math.min(1, Math.abs(x) / 0.55);
    const end = Math.max(0, (z + 0.35) / 1.1); // 肩膀那頭高，腳那頭低
    const bump = 0.37 * (1 - side ** 3) * (1 - 0.38 * end);
    position.setY(i, Math.max(0.015, bump + 0.03 * (hash(i, 731) - 0.5) + 0.02 * Math.sin(x * 9 + z * 5)));
    const row = Math.round(((z + 0.75) / 1.5) * along);
    (row % 5 === 1 ? stripe : main).toArray(colours, i * 3);
  }
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  cloth.computeVertexNormals();
  const mesh = new THREE.Mesh(cloth, material);
  mesh.rotation.y = Math.PI / 2; // 人是往旁邊倒下的：頭在左、腳在右
  mesh.position.set(0.22, 0, 0.32);
  mesh.name = 'blanket';
  mesh.castShadow = mesh.receiveShadow = true;
  // 枕頭：捲起來的外衣
  const roll = new THREE.CapsuleGeometry(0.1, 0.3, 3, 8).rotateX(Math.PI / 2).scale(1.2, 0.7, 1);
  roll.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Array(roll.attributes.position.count).fill(stripe.toArray()).flat(), 3),
  );
  const pillow = new THREE.Mesh(roll, material);
  pillow.rotation.y = -Math.PI / 2;
  pillow.position.set(0, 0.06, -0.93);
  mesh.add(pillow);
  return mesh;
}
