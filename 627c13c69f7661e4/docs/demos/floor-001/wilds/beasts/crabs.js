// 沼蟹：一次畫完一整群。橫著走，人一靠近就縮進泥裡，走遠了再慢慢冒出來。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, distance, easeFactor, hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';

const HIDES_WITHIN = 4.6;

function buildCrab(simple) {
  const parts = [];
  const tint = new THREE.Color();
  const add = (geometry, color) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const { count } = flat.attributes.position;
    const colors = new Float32Array(count * 3);
    tint.set(color);
    for (let i = 0; i < count; i++) colors.set([tint.r, tint.g, tint.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    flat.deleteAttribute('uv');
    parts.push(flat);
  };
  const leg = (from, to, r) => {
    const axis = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
    const piece = new THREE.CylinderGeometry(r * 0.6, r, axis.length(), simple ? 3 : 5).translate(0, axis.length() / 2, 0);
    return piece
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
      .translate(...from);
  };
  add(new THREE.SphereGeometry(0.5, simple ? 7 : 14, simple ? 4 : 8).scale(0.44, 0.17, 0.33).translate(0, 0.135, 0), '#6a5a48');
  add(new THREE.SphereGeometry(0.5, simple ? 6 : 12, simple ? 3 : 6).scale(0.36, 0.08, 0.27).translate(0, 0.195, -0.01), '#7f6a4c');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 0.07 - i * 0.055;
      add(leg([side * 0.17, 0.12, z], [side * 0.31, 0.19, z * 1.7], 0.018), '#5b4a3a');
      add(leg([side * 0.31, 0.19, z * 1.7], [side * 0.4, 0.0, z * 2.1], 0.013), '#4b3c30');
    }
    add(leg([side * 0.15, 0.11, 0.12], [side * 0.27, 0.13, 0.24], 0.024), '#6a5a48');
    add(
      new THREE.SphereGeometry(0.06, simple ? 5 : 9, simple ? 4 : 6).scale(0.8, 0.75, 1.35).translate(side * 0.25, 0.14, 0.3),
      '#9a6a4a',
    );
    add(new THREE.ConeGeometry(0.022, 0.12, 5).rotateX(Math.PI / 2 - 0.2).translate(side * 0.235, 0.165, 0.38), '#c9a07a');
    add(new THREE.ConeGeometry(0.02, 0.1, 5).rotateX(Math.PI / 2 + 0.2).translate(side * 0.262, 0.12, 0.375), '#c9a07a');
    add(leg([side * 0.045, 0.17, 0.135], [side * 0.055, 0.235, 0.15], 0.008), '#4b3c30');
    add(new THREE.SphereGeometry(0.014, 5, 4).translate(side * 0.055, 0.24, 0.15), '#14100d');
  }
  const total = parts.reduce((sum, { attributes }) => sum + attributes.position.count, 0);
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const values = new Float32Array(total * 3);
    let offset = 0;
    for (const { attributes } of parts) {
      values.set(attributes[name].array, offset);
      offset += attributes[name].array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  return merged;
}

export class Crabs {
  // spot：在哪一帶；reach：散開多遠
  constructor({ scene, quality, sound }, spot, reach) {
    Object.assign(this, { quality, sound, spot });
    const count = { desktop: 16, laptop: 10, phone: 6 }[quality.name];
    this.crabs = Array.from({ length: count }, (_, i) => {
      const angle = hash(i, 611) * TAU;
      const away = reach * Math.sqrt(hash(i, 612));
      const x = spot.x + Math.cos(angle) * away;
      const y = spot.y + Math.sin(angle) * away;
      return { x, y, home: { x, y }, heading: hash(i, 613) * TAU, size: 0.7 + 0.6 * hash(i, 614), up: 1, side: 1, index: i };
    });
    this.mesh = new THREE.InstancedMesh(
      buildCrab(quality.name !== 'desktop'),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
      count,
    );
    this.mesh.name = 'crabs';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = Boolean(quality.shadows);
    scene.add(this.mesh);
    this.clock = 0;
    this.at = new THREE.Matrix4();
    this.turn = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
    this.where = new THREE.Vector3();
    this.scale = new THREE.Vector3();
  }

  update(dt, player) {
    this.clock += dt;
    this.mesh.visible = distance(player, this.spot) < (this.quality.name === 'desktop' ? 150 : 70);
    if (!this.mesh.visible) return;
    for (const crab of this.crabs) {
      const isScared = distance(crab, player) < HIDES_WITHIN * (player.speed > 5 ? 1.6 : 1);
      if (isScared && crab.up > 0.95) this.sound.at('plop', crab);
      crab.up += ((isScared ? 0 : 1) - crab.up) * easeFactor(dt, isScared ? 9 : 0.8);
      const turn = Math.floor(this.clock / 4.5 + crab.index * 0.29);
      const walks = !isScared && crab.up > 0.9 && hash(turn, crab.index, 615) > 0.55;
      if (walks) {
        crab.side = hash(turn, crab.index, 616) > 0.5 ? 1 : -1;
        const homeward = distance(crab, crab.home) > 3.5;
        const course = homeward ? Math.atan2(crab.home.y - crab.y, crab.home.x - crab.x) : crab.heading + (crab.side * Math.PI) / 2; // 橫著走
        if (homeward) crab.heading = course - (crab.side * Math.PI) / 2;
        crab.x += Math.cos(course) * dt * 0.55;
        crab.y += Math.sin(course) * dt * 0.55;
      }
      const jiggle = walks ? 0.014 * Math.abs(Math.sin(this.clock * 13 + crab.index)) : 0;
      this.where.set(crab.x, groundHeight(crab.x, crab.y) - (1 - crab.up) * 0.3 * crab.size + jiggle, -crab.y);
      this.turn.setFromAxisAngle(this.up, crab.heading + Math.PI / 2);
      this.at.compose(this.where, this.turn, this.scale.setScalar(crab.size));
      this.mesh.setMatrixAt(crab.index, this.at);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
