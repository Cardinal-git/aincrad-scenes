// 沼地裡會動、會不見的小東西：三把劍、一片瓦、一顆扣子。拿走、放回由 deeds.js 決定。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { BUTTON, HOARD, LEVEL, TILE } from './plan.js';

const steel = new THREE.MeshStandardMaterial({ color: '#c3c7c9', roughness: 0.28, metalness: 0.7 });
const dull = new THREE.MeshStandardMaterial({ color: '#9a9c9d', roughness: 0.5, metalness: 0.5 });
const leather = new THREE.MeshStandardMaterial({ color: '#4c382a', roughness: 0.8 });

// 躺著的劍，劍身朝 +x
function lyingSword(length, blade) {
  const sword = new THREE.Group();
  const add = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry.rotateZ(-Math.PI / 2), material);
    mesh.castShadow = true;
    sword.add(mesh);
  };
  add(new THREE.BoxGeometry(0.042, length, 0.01).translate(0, length / 2, 0), blade);
  add(new THREE.BoxGeometry(0.16, 0.02, 0.024), blade);
  add(new THREE.CylinderGeometry(0.0135, 0.0145, 0.125, 8).translate(0, -0.07, 0), leather);
  add(new THREE.SphereGeometry(0.021, 9, 7).translate(0, -0.145, 0), blade);
  return sword;
}

export function createThings() {
  const { nest } = SPOTS;
  const heading = Math.atan2(nest.ty, nest.tx);
  const onRow = (thing, along, aside) => {
    const x = HOARD.x + along * nest.ty + aside * nest.tx;
    const y = HOARD.y - along * nest.tx + aside * nest.ty;
    thing.position.set(x, groundHeight(x, y) + 0.12, -y);
    thing.rotation.y = heading + Math.PI / 2;
    return thing;
  };
  const button = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.012, 14),
    new THREE.MeshStandardMaterial({ color: '#e2c26a', roughness: 0.25, metalness: 0.7 }),
  );
  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.03, 0.46),
    new THREE.MeshStandardMaterial({ color: '#8d7d66', roughness: 0.95 }),
  );
  tile.position.set(TILE.x, Math.max(LEVEL, groundHeight(TILE.x, TILE.y)) + 0.07, -TILE.y);
  tile.rotation.y = 0.5;
  const hoardButton = onRow(button.clone(), -0.9, 0);
  hoardButton.position.y += 0.06;
  hoardButton.visible = false;
  button.position.set(BUTTON.x, Math.max(LEVEL, groundHeight(BUTTON.x, BUTTON.y)) + 0.05, -BUTTON.y);
  return {
    lostSword: lyingSword(0.68, dull),
    hoardSword: onRow(lyingSword(0.62, steel), -0.3, 0.55), // 比店裡賣的短兩指
    ownSword: onRow(lyingSword(0.68, steel), -0.3, 0.85),
    button,
    tile,
    hoardButton,
  };
}
