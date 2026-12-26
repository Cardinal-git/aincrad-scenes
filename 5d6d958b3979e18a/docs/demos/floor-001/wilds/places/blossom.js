// 歪樹一年一次開的花：枝子上一簇一簇，夜裡自己有一點光；花瓣慢慢往下掉，樹下一圈白的。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, lerp } from '../lib/math.js';
import { crookedBranches } from './hollow-tree.js';

const COUNT = { desktop: 760, laptop: 300, phone: 150 };
const FALLING = { desktop: 46, laptop: 26, phone: 14 };
const LONG = 1.7; // 花瓣從枝上掉到地上，比真的慢

// 一朵：五片前端是圓的花瓣，中間一點黃
function flower(petals) {
  const positions = [];
  const colors = [];
  const white = new THREE.Color('#fbf1ee');
  const blush = new THREE.Color('#e9b9c0');
  const push = (x, y, z, color) => {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  };
  for (let i = 0; i < petals; i++) {
    const turn = (i / petals) * TAU;
    const at = (out, aside, up) => [out * Math.cos(turn) - aside * Math.sin(turn), up, out * Math.sin(turn) + aside * Math.cos(turn)];
    const [root, left, right, tipL, tipR] = [
      at(0.006, 0, 0),
      at(0.034, -0.02, 0.01),
      at(0.034, 0.02, 0.01),
      at(0.058, -0.012, 0.017),
      at(0.058, 0.012, 0.017),
    ];
    for (const [point, color] of [
      [root, blush],
      [left, white],
      [right, white],
      [left, white],
      [tipL, white],
      [tipR, white],
      [left, white],
      [tipR, white],
      [right, white],
    ])
      push(...point, color);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class Blossom {
  // tree：歪樹的網格，花跟著它的位置和方向
  constructor(quality, tree) {
    const count = COUNT[quality.name];
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: THREE.DoubleSide,
      emissive: '#ffe9e2',
    });
    this.material = material;
    const branches = crookedBranches();
    this.flowers = new THREE.InstancedMesh(flower(5), material, count);
    this.spots = Array.from({ length: count }, (_, k) => {
      const { middle, tip, ends } = branches[k % branches.length];
      const pick = hash(k, 1201);
      const [a, b] = pick < 0.34 ? [middle, tip] : [lerp3(middle, tip, 0.6), ends[pick < 0.67 ? 0 : 1]];
      const at = lerp3(a, b, hash(k, 1202) ** 0.8);
      const spread = 0.13;
      return {
        at: at.map((value, axis) => value + spread * 2 * (hash(k, axis, 1203) - 0.5)),
        turn: new THREE.Euler(2.4 * (hash(k, 1204) - 0.5), hash(k, 1205) * TAU, 2.4 * (hash(k, 1206) - 0.5)),
        size: 1.15 + 0.9 * hash(k, 1207),
        late: 0.45 * hash(k, 1208),
      };
    });
    this.petals = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.026, 5).scale(1, 0.72, 1),
      material.clone(),
      FALLING[quality.name],
    );
    this.petals.material.vertexColors = false;
    this.petals.material.color.set('#fbf1ee');
    this.ground = new THREE.InstancedMesh(
      this.petals.geometry.clone().rotateX(-Math.PI / 2),
      this.petals.material,
      FALLING[quality.name] * 5,
    );
    this.group = new THREE.Group();
    this.group.name = 'blossom';
    this.group.position.copy(tree.position);
    this.group.rotation.copy(tree.rotation);
    this.group.add(this.flowers, this.petals, this.ground);
    for (const mesh of [this.flowers, this.petals, this.ground]) mesh.frustumCulled = false;
    this.group.visible = false;
    this.shown = -1;
    this.clock = 0;
    this.dummy = new THREE.Object3D();
    this.#scatterOnGround();
  }

  #scatterOnGround() {
    const { dummy, ground } = this;
    for (let k = 0; k < ground.count; k++) {
      const angle = hash(k, 1211) * TAU;
      const away = 2.6 * Math.sqrt(hash(k, 1212));
      dummy.position.set(1.9 + away * Math.cos(angle), 0.235, 0.1 + away * 0.8 * Math.sin(angle));
      dummy.rotation.set(0.3 * (hash(k, 1213) - 0.5), angle * 3, 0);
      dummy.scale.setScalar(1 + 0.4 * hash(k, 1214));
      dummy.updateMatrix();
      ground.setMatrixAt(k, dummy.matrix);
    }
  }

  // share：開到幾成；night：天有多黑，越黑看起來越亮
  update(dt, share, night) {
    this.group.visible = share > 0.01;
    if (!this.group.visible) return;
    this.clock += dt;
    this.material.emissiveIntensity = this.petals.material.emissiveIntensity = 0.05 + 0.34 * night;
    const { dummy } = this;
    if (Math.abs(share - this.shown) > 0.004) {
      this.shown = share;
      this.spots.forEach(({ at, turn, size, late }, k) => {
        dummy.position.set(...at);
        dummy.rotation.copy(turn);
        dummy.scale.setScalar(Math.max(0.001, size * Math.min(1, Math.max(0, share * 1.45 - late))));
        dummy.updateMatrix();
        this.flowers.setMatrixAt(k, dummy.matrix);
      });
      this.flowers.instanceMatrix.needsUpdate = true;
    }
    for (let k = 0; k < this.petals.count; k++) {
      const life = 7 + 5 * hash(k, 1221);
      const t = (this.clock / life + hash(k, 1222)) % 1;
      const from = this.spots[(k * 17) % this.spots.length].at;
      const drop = Math.min(1, t * LONG);
      dummy.position.set(
        from[0] + 0.9 * t + 0.16 * Math.sin(this.clock * 1.4 + k),
        lerp(from[1], 0.24, drop),
        from[2] + 0.16 * Math.cos(this.clock * 1.1 + k * 2),
      );
      dummy.rotation.set(this.clock * 1.9 + k, this.clock * 1.3 + k * 2, 0);
      dummy.scale.setScalar(share > 0.4 && drop < 1 ? 1.25 : 0.001);
      dummy.updateMatrix();
      this.petals.setMatrixAt(k, dummy.matrix);
    }
    this.petals.instanceMatrix.needsUpdate = true;
    this.ground.visible = share > 0.6;
  }
}
const lerp3 = (a, b, t) => a.map((value, i) => lerp(value, b[i], t));
