// 地上的腳印：野豬從菜田沿路帶到草原、獨木橋前的一小段，和狼丘下的狼爪印。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';

const PER_MESH = 260;
const SEEN_WITHIN = { desktop: 160, laptop: 70, phone: 45 }; // 再遠，一個腳印連一個像素都不到

function stampTexture(ellipses) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  for (const [x, y, rx, ry, turn] of ellipses) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, turn, 0, TAU);
    context.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

const HOOF = {
  name: 'hoofprints', size: [0.15, 0.18], stride: 0.30,
  shape: [[21, 30, 8.4, 20, -0.12], [43, 30, 8.4, 20, 0.12]],
};
const PAW = {
  name: 'pawprints', size: [0.20, 0.23], stride: 0.52,
  shape: [[32, 44, 13, 10, 0], [14, 28, 6, 9, -0.35], [25, 16, 6, 9.5, -0.1], [39, 16, 6, 9.5, 0.1], [50, 28, 6, 9, 0.35]],
};

// 沿著路走的一條足跡；right 是離路中央多遠
function alongRoad(kind, from, to, right, animal) {
  const prints = [];
  for (let along = from, step = 0; along < to; along += kind.stride, step++) {
    if (hash(step, animal) < 0.16) continue; // 有些地方太硬，沒留下印子
    const weave = 0.7 * Math.sin(along / 9 + animal * 2);
    const p = pointOnRoad(along, right + weave + (step % 2 ? 0.11 : -0.11));
    prints.push({ x: p.x, y: p.y, along, heading: Math.atan2(p.ty, p.tx) + (hash(step, animal, 3) - 0.5) * 0.3 });
  }
  return prints;
}

// 從一點直直走到另一點
function straight(kind, from, to, animal) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const heading = Math.atan2(to.y - from.y, to.x - from.x);
  const prints = [];
  for (let away = 0, step = 0; away < length; away += kind.stride, step++) {
    if (hash(step, animal, 5) < 0.12) continue;
    const side = (step % 2 ? 0.12 : -0.12) + 0.5 * Math.sin(away / 5 + animal);
    prints.push({
      x: from.x + Math.cos(heading) * away - Math.sin(heading) * side,
      y: from.y + Math.sin(heading) * away + Math.cos(heading) * side,
      along: away,
      heading: heading + (hash(step, animal, 6) - 0.5) * 0.3,
    });
  }
  return prints;
}

function boarTracks(low) {
  const tracks = [];
  for (let animal = 0; animal < (low ? 2 : 4); animal++) {
    const right = -1.5 + animal * 0.85;
    tracks.push(...alongRoad(HOOF, STOP_AT.field + 14 + animal * 2, STOP_AT.herd - 14 + animal * 2, right, animal));
  }
  for (let animal = 0; animal < (low ? 1 : 3); animal++) {
    tracks.push(...alongRoad(HOOF, STOP_AT.bridge - 40, STOP_AT.bridge - 9, -1.2 + animal * 1.1, animal + 9));
  }
  return tracks;
}

function wolfTracks() {
  const den = SPOTS['wolf-den'];
  const crossing = pointOnRoad(STOP_AT.wolf - 20, 0.4);
  return [
    ...alongRoad(PAW, STOP_AT.wolf - 104, STOP_AT.wolf - 18, -0.9, 21),
    ...alongRoad(PAW, STOP_AT.wolf - 82, STOP_AT.wolf + 22, 0.8, 22),
    ...straight(PAW, crossing, den, 23),
    ...straight(PAW, pointOnRoad(STOP_AT.wolf - 58, -4), den, 24),
  ];
}

function createPrints(scene, kind, tracks) {
  const [width, length] = kind.size;
  const geometry = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: stampTexture(kind.shape), color: '#1c1109', transparent: true, opacity: 0.62, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6,
  });
  const meshes = [];
  for (let start = 0; start < tracks.length; start += PER_MESH) {
    const prints = tracks.slice(start, start + PER_MESH);
    const mesh = new THREE.InstancedMesh(geometry, material, prints.length);
    prints.forEach((print, i) => {
      const matrix = new THREE.Matrix4().makeRotationY(print.heading - Math.PI / 2);
      mesh.setMatrixAt(i, matrix.setPosition(print.x, groundHeight(print.x, print.y) + 0.03, -print.y));
    });
    mesh.computeBoundingSphere();
    mesh.name = kind.name;
    mesh.renderOrder = 1;
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

export function createTracks(scene, quality) {
  const low = quality.name === 'phone';
  const meshes = [
    ...createPrints(scene, HOOF, boarTracks(low).sort((a, b) => a.along - b.along)),
    ...createPrints(scene, PAW, wolfTracks()),
  ];
  const within = SEEN_WITHIN[quality.name];
  return player => {
    for (const mesh of meshes) {
      const { center, radius } = mesh.boundingSphere;
      mesh.visible = Math.hypot(center.x - player.x, -center.z - player.y) - radius < within;
    }
  };
}
