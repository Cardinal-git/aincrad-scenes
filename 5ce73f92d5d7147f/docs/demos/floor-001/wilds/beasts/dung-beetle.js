// 巨甲蟲：跟一隻大狗一樣長，黑得發亮，前面一片鏟子一樣的頭。倒著走，用後腳推一顆泥球。
// 面向 +z，單位公尺。牠往哪裡推是 legs/barrens/beetles.js 的事。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';

const SHELL = '#2d2a33';
const SIDES = [-1, 1];

let sharedMaterial = null;
const material = () => (sharedMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15 }));

function painted(geometry, color, shadeUnder = 0.5) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const tint = new THREE.Color(color);
  const { count } = flat.attributes.position;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const light = shadeUnder + (1 - shadeUnder) * Math.min(1, Math.max(0, flat.attributes.normal.getY(i) * 0.6 + 0.6));
    colors.set([tint.r * light, tint.g * light, tint.b * light], i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  return flat;
}
function merged(parts) {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const total = parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0);
    const values = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      values.set(part.attributes[name].array, offset);
      offset += part.attributes[name].array.length;
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  return geometry;
}

function bodyGeometry(simple) {
  const [w, h] = simple ? [10, 7] : [22, 14];
  const dome = (x, y, z) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
  const parts = [
    painted(dome(0.33, 0.27, 0.42).translate(0, 0.36, -0.12), SHELL), // 翅鞘
    painted(dome(0.3, 0.22, 0.19).translate(0, 0.36, 0.25), '#35313c'), // 胸
    painted(dome(0.2, 0.1, 0.15).translate(0, 0.27, 0.45), '#25222a'), // 頭
    painted(new THREE.CylinderGeometry(0.21, 0.24, 0.035, simple ? 8 : 16, 1, false, -1.25, 2.5).translate(0, 0.24, 0.47), '#3f3a44'), // 鏟子
  ];
  // 翅鞘中間一條縫，兩邊幾道淺溝
  for (const x of simple ? [0] : [0, -0.11, 0.11, -0.21, 0.21]) {
    const high = 0.36 + 0.272 * Math.sqrt(Math.max(0, 1 - (x / 0.335) ** 2));
    parts.push(
      painted(
        new THREE.TorusGeometry(0.39, x ? 0.005 : 0.008, 4, simple ? 8 : 18, 2.3)
          .rotateY(Math.PI / 2)
          .rotateX(-0.42)
          .scale(1, 0.66, 1)
          .translate(x, high - 0.255, -0.12),
        '#17151b',
      ),
    );
  }
  for (const side of SIDES) {
    parts.push(painted(new THREE.SphereGeometry(0.026, 7, 5).translate(side * 0.13, 0.33, 0.52), '#0c0b0e'));
    for (let k = 0; k < 3; k++)
      parts.push(
        painted(
          new THREE.ConeGeometry(0.012, 0.1, 4)
            .rotateZ(-side * (0.7 + k * 0.35))
            .translate(side * (0.12 + 0.02 * k), 0.33 + 0.02 * k, 0.55),
          '#5a3a2a',
        ),
      );
  }
  return merged(parts);
}

function legGeometry() {
  const upper = new THREE.CylinderGeometry(0.026, 0.038, 0.26, 6).translate(0, 0.13, 0).rotateZ(-1.05);
  const lower = new THREE.CylinderGeometry(0.012, 0.027, 0.36, 5).rotateZ(0.3).translate(0.28, -0.02, 0);
  const spines = [0, 1, 2].map(i => new THREE.ConeGeometry(0.011, 0.07, 4).rotateZ(-1.2).translate(0.3 + 0.03 * i, 0.06 - 0.1 * i, 0));
  return merged([upper, lower, ...spines].map(part => painted(part, '#1f1c22', 0.7)));
}

const LEGS = [
  [0.24, 0.5],
  [0.02, 0.0],
  [-0.24, -0.6],
];

export class DungBeetle {
  constructor({ simple, seed = 0, size = 1 }) {
    this.mesh = new THREE.Group();
    this.mesh.name = 'beetle';
    this.mesh.scale.setScalar(size);
    this.shell = new THREE.Mesh(bodyGeometry(simple), material());
    this.mesh.add(this.shell);
    const leg = legGeometry();
    this.legs = LEGS.flatMap(([z, swing], i) =>
      SIDES.map(side => {
        const mesh = new THREE.Mesh(leg, material());
        mesh.position.set(side * 0.24, 0.3, z);
        mesh.rotation.y = side > 0 ? -swing : Math.PI + swing;
        mesh.userData = { rest: mesh.rotation.y, phase: ((i + (side > 0 ? 0 : 1)) % 2) * Math.PI, side };
        this.mesh.add(mesh);
        return mesh;
      }),
    );
    this.clock = seed * 9;
  }

  // tilt：後腳搭在球上，身子前低後高；lifts：停下來抬頭看
  update(dt, speed, { tilt = 0, lifts = 0 } = {}) {
    this.clock += dt * (1.2 + speed * 9);
    this.shell.rotation.x = 0.3 * tilt - 0.22 * lifts;
    this.shell.position.y = 0.05 * tilt + 0.012 * Math.sin(this.clock * 2);
    for (const leg of this.legs) {
      const { rest, phase, side } = leg.userData;
      const step = Math.sin(this.clock + phase);
      leg.rotation.y = rest + side * 0.32 * step * Math.min(1, speed * 3);
      leg.rotation.z = 0.16 * Math.max(0, Math.cos(this.clock + phase)) * Math.min(1, speed * 3);
      leg.position.y = 0.3 + 0.05 * tilt;
    }
  }
}

// 同一個位置的點共用一個法線，球才不會一片一片的
function smoothNormals(geometry) {
  geometry.computeVertexNormals();
  const { position, normal } = geometry.attributes;
  const sums = new Map();
  const keyOf = i =>
    `${Math.round(position.getX(i) * 2000)},${Math.round(position.getY(i) * 2000)},${Math.round(position.getZ(i) * 2000)}`;
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(keyOf(i)) ?? new THREE.Vector3();
    sums.set(keyOf(i), sum.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  }
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = sums.get(keyOf(i)).clone().normalize();
    normal.setXYZ(i, x, y, z);
  }
  return geometry;
}

// 泥球：不太圓，裡面包著草籽
export function createDungBall(radius, seed, simple) {
  const geometry = new THREE.IcosahedronGeometry(radius, simple ? 3 : 7);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const [dark, light] = [new THREE.Color('#4a3726'), new THREE.Color('#8d7250')];
  const tone = new THREE.Color();
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const lump = Math.sin((v.x * 3.6) / radius + seed * 5) * Math.sin((v.y * 3.7) / radius + seed) * Math.sin((v.z * 3.1) / radius + 2);
    const grit = hash(Math.round(v.x * 60), Math.round(v.y * 60), Math.round(v.z * 60) + 31);
    v.multiplyScalar(1 + 0.05 * lump + 0.022 * grit);
    position.setXYZ(i, v.x, v.y, v.z);
    tone.copy(dark).lerp(light, 0.35 + 0.35 * lump + 0.4 * grit);
    colors.set([tone.r, tone.g, tone.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const smooth = smoothNormals(geometry);
  const mesh = new THREE.Mesh(smooth, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.name = 'dung-ball';
  mesh.castShadow = true;
  return mesh;
}
