// 中景：高草束、草叢、蕨、石頭。固定在世界裡，越遠越矮，最後縮進地面。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { MAP } from '../legs/current.js';
import { MeshBuilder } from '../lib/mesh-builder.js';
import { TAU, fbm, hash, smoothstep } from '../lib/math.js';
import { FLOOR_RADIUS, distanceToRoad, distanceToStream, dryness, groundHeight, insideBox, isInLake, marshShare, surfaceAt, woodAt } from '../terrain/land.js';
import { isBuiltOn } from '../places/floors.js';
import { rock } from '../places/prop-batch.js';
import { BRUSH_GLSL, LAND_GLSL, patchMaterial } from './land-shader.js';
import { ScatterField, ScatterList } from './scatter.js';
import { LOW_SUN_GLSL } from './shadows.js';
import { GRASS_CELLS } from './textures.js';

const CELL = 3.2;
const CELLS_PER_CHUNK = 10;
const CHUNK = CELL * CELLS_PER_CHUNK;
const NEW_CHUNKS_PER_FRAME = 8;

// low、high：這種東西的兩個極端顏色；stays：最大的那些能撐到最遠距離的幾成
const KINDS = {
  seedGrass: { shape: () => buildClump(3, 1.0, 0.86, 2), low: [0.14, 0.22, 0.06], high: [0.27, 0.24, 0.09], stays: 0.9 },
  tuft: { shape: () => buildClump(3, 1.05, 0.62, 1), low: [0.09, 0.22, 0.045], high: [0.11, 0.25, 0.055], stays: 0.75 },
  fern: { shape: buildFern, low: [0.055, 0.135, 0.032], high: [0.120, 0.200, 0.045], stays: 0.85 },
  branch: { shape: buildBranch, low: [0.135, 0.100, 0.070], high: [0.255, 0.215, 0.165], stays: 0.8 },
  reed: { shape: () => buildClump(4, 1.15, 2.3, 2), low: [0.15, 0.2, 0.075], high: [0.33, 0.3, 0.13], stays: 0.95 },
  stone: { shape: isPhone => rock(0.55, 95, { flatness: 0.62, detail: isPhone ? 0 : 1 }), low: [0.20, 0.194, 0.18], high: [0.33, 0.32, 0.297], stays: 1 },
};

function buildClump(cards, width, height, textureCell) {
  const builder = new MeshBuilder();
  for (let i = 0; i < cards; i++) {
    const angle = (i / cards) * Math.PI + hash(i, 91) * 0.5;
    const c = Math.cos(angle) * width * 0.5;
    const s = Math.sin(angle) * width * 0.5;
    const ox = (hash(i, 92) - 0.5) * width * 0.4;
    const oz = (hash(i, 93) - 0.5) * width * 0.4;
    const u = value => (textureCell + value) / GRASS_CELLS;
    builder.quad(
      [[ox - c, -0.05, oz - s], [ox + c, -0.05, oz + s], [ox + c, height, oz + s], [ox - c, height, oz - s]],
      [[u(0), 0], [u(1), 0], [u(1), 1], [u(0), 1]],
      () => [0, 1, 0],
      point => [Math.max(0, point[1] / height), 0, 0],
    );
  }
  return builder.build();
}

// 蕨：葉片從中間往外斜出去，高低不一
function buildFern(isPhone) {
  const fronds = isPhone ? 4 : 6;
  const builder = new MeshBuilder();
  for (let i = 0; i < fronds; i++) {
    const angle = ((i + 0.5 * hash(i, 94)) / fronds) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const rise = 0.42 + 0.5 * hash(i, 95); // 有的快要躺平，有的站著
    const [out, up] = [0.98 * Math.cos(rise), 0.98 * Math.sin(rise)];
    const half = 0.27;
    const at = (across, along) => [c * out * along - s * across, up * along - 0.02, s * out * along + c * across];
    const u = value => (4 + value) / GRASS_CELLS;
    builder.quad(
      [at(-half, 0), at(half, 0), at(half, 1), at(-half, 1)],
      [[u(0), 0], [u(1), 0], [u(1), 1], [u(0), 1]],
      () => [0, 1, 0],
      point => [Math.min(1, 0.1 + 1.25 * Math.max(0, point[1])), 0, 0],
    );
  }
  return builder.build();
}

// 風吹下來的斷枝：一根彎的，兩根岔出去的。躺在地上
function buildBranch() {
  const builder = new MeshBuilder();
  const [butt, bend, tip] = [[-0.95, 0.07, 0.05], [0.05, 0.13, -0.1], [1.05, 0.05, 0.16]];
  const limb = (from, to, a, b, sides) => builder.limb(from, to, a, b, sides, () => [0, 0], [0, 0, 0]);
  limb(butt, bend, 0.075, 0.056, 5);
  limb(bend, tip, 0.056, 0.02, 4);
  limb(bend, [0.55, 0.3, -0.62], 0.036, 0.012, 3);
  limb([-0.45, 0.1, -0.02], [-0.2, 0.2, 0.5], 0.032, 0.012, 3);
  return builder.build();
}

// place：x、高度、z、大小。look：轉向、深淺、撐到多遠、順位
const vertexHead = /* glsl */ `
attribute vec4 place;
attribute vec4 look;
uniform vec2 eye;
uniform float reach;
uniform vec3 lowColor, highColor;
varying vec3 plantColor;
varying float settled; // 0 看得清楚，1 已經和地面同色
varying float upStem;
${LAND_GLSL}
${BRUSH_GLSL}
vec3 turned(vec3 v, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}`;

const vertexPosition = sways => /* glsl */ `
vec2 rootedAt = vec2(place.x, -place.z);
float away = distance(rootedAt, eye) / (reach * look.z);
float size = place.w * (1. - smoothstep(.62, 1., away));
vec3 transformed = turned(position * size, look.x) + place.xyz;
${sways ? `
  float phase = place.x * .3 + place.z * .2;
  vec2 breeze = vec2(.16, -.05) * windStrength * (.6 + sin(clock * 1.9 + phase));
  vec2 parted = brush(rootedAt);
  transformed.xz += (breeze * position.y + 1.02 * parted) * vec2(1., -1.) * color.r * position.y * size;
  transformed.y -= .60 * length(parted) * color.r * position.y * size;` : ''}
if (size <= .01) transformed = vec3(0., -9999., 0.);
settled = smoothstep(.35, .95, away);
upStem = ${sways ? 'color.r' : '0.'};
plantColor = mix(lowColor, highColor, look.y);
${sways ? 'plantColor = mix(plantColor, meadowColor(rootedAt), settled);' : ''}`;

const VARYINGS = 'varying vec3 plantColor;\nvarying float settled, upStem;';

function createClumpMaterial(texture, uniforms) {
  const material = new THREE.MeshStandardMaterial({
    map: texture, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true, roughness: 0.95,
  });
  return patchMaterial(material, uniforms, 'wilds-clump', shader => {
    shader.vertexShader = `${vertexHead}\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <color_vertex>', 'vColor = vec3(1.);')
      .replace('#include <begin_vertex>', vertexPosition(true));
    shader.fragmentShader = `${VARYINGS}\nuniform vec3 sunDirection;\n${LOW_SUN_GLSL}\n${shader.fragmentShader}`
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directDiffuse += uprightLight(reflectedLight.directDiffuse, diffuseColor.rgb, uprightGain(vViewPosition) * mix(mix(.3, 1.2, upStem), .8, settled));`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 drawn = texture2D(map, vMapUv);
        diffuseColor.a *= drawn.a;
        vec3 stem = mix(plantColor * .30, plantColor * 1.5, upStem) * (.35 + .9 * drawn.r);
        vec3 seeds = vec3(.93, .84, .60);
        stem = mix(stem, seeds, smoothstep(.5, .9, drawn.g) * step(.01, drawn.g) * (1. - settled));
        diffuseColor.rgb = mix(stem, plantColor, settled);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  });
}

function createStoneMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  return patchMaterial(material, uniforms, 'wilds-stone', shader => {
    shader.vertexShader = `${vertexHead}\nvarying vec3 grainAt;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned(normal, look.x);')
      .replace('#include <begin_vertex>', `${vertexPosition(false)}\ngrainAt = transformed;`);
    shader.fragmentShader = `uniform sampler2D noiseMap;\nvarying vec3 grainAt;\n${VARYINGS}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `
        vec2 grainUv = grainAt.xz + grainAt.y * vec2(.71, .43);
        float grain = texture2D(noiseMap, grainUv * .21).b * .6 + texture2D(noiseMap, grainUv * .9).b * .4;
        diffuseColor.rgb = plantColor * (.55 + .9 * grain);`);
  });
}

// 這一格長什麼：{ kind, x, y, size, shade }，沒有就是 null
function plantInCell(i, j) {
  const x = (i + hash(i, j, 101)) * CELL;
  const y = (j + hash(i, j, 102)) * CELL;
  if (!insideBox(x, y, 120) || Math.hypot(x, y) > FLOOR_RADIUS - 5) return null;
  const road = distanceToRoad(x, y);
  if (road < 2.9 || distanceToStream(x, y) < 4.6 || isInLake(x, y)) return null;
  const disturbed = Math.max(...['field', 'mud', 'softSoil', 'bare'].map(kind => surfaceAt(x, y, kind)));
  const roll = hash(i, j, 103);
  const size = 0.7 + 0.7 * hash(i, j, 105);
  const shade = hash(i, j, 106);

  const stony = smoothstep(0.60, 0.74, fbm(x / 27, y / 27, 111, 2));
  const beside = smoothstep(9, 4, road) * 0.05 + smoothstep(16, 6, distanceToStream(x, y)) * 0.2;
  if (roll > 1 - (0.10 * stony + beside) && disturbed < 0.12) {
    return { kind: 'stone', x, y, shade, size: 0.25 + 1.25 * hash(i, j, 107) ** 3 };
  }
  const marsh = MAP.marsh ? marshShare(x, y) : 0;
  if (marsh > 0.25) return reedIn(x, y, { roll, shade, size, road });
  if (disturbed > 0.3) return null;
  if (dryness(x, y) > 0.4) return roll < 0.018 ? { kind: 'seedGrass', x, y, shade: 0.9, size: size * 0.7 } : null;
  const wood = woodAt(x, y);
  if (wood > 0.3) return underTrees(x, y, { roll, shade, size, road, wood });
  const rough = smoothstep(0.52, 0.66, fbm(x / 38, y / 38, 113, 2));
  if (roll < 0.62 * rough) return { kind: 'seedGrass', x, y, shade, size: size * 1.05 };
  if (roll < 0.62 * rough + 0.12) return { kind: 'tuft', x, y, shade, size };
  return null;
}

// 樹底下：蕨一片一片地長，片與片之間是落葉；斷枝到處都有一點，路上的有人撿走
function underTrees(x, y, { roll, shade, size, road, wood }) {
  if (roll > 0.96 && road > 3.6) return { kind: 'branch', x, y, shade, size: 0.7 + 0.8 * size };
  const bed = smoothstep(0.44, 0.56, fbm(x / 17, y / 17, 117, 2));
  if (roll < (MAP.isOldWood ? 0.1 : 0.06) + 0.74 * bed * smoothstep(0.3, 0.5, wood)) return { kind: 'fern', x, y, shade, size: size * (0.6 + 0.72 * bed) };
  return roll < 0.86 ? null : { kind: 'tuft', x, y, shade: shade * 0.4, size: size * 0.7 };
}

// 蘆葦長在水邊：太深、太乾都不長。一叢一叢，叢與叢之間看得穿
function reedIn(x, y, { roll, shade, size, road }) {
  const above = groundHeight(x, y) - MAP.marsh.level;
  if (above > 0.7 || road < 3.6) return roll < 0.2 ? { kind: 'tuft', x, y, shade, size } : null;
  if (above < -0.75 || MAP.marsh.open.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < radius)) return null;
  const stand = smoothstep(0.44, 0.6, fbm(x / 31, y / 31, 139, 2));
  if (roll < 0.1 + 0.85 * stand * smoothstep(-0.75, -0.3, above)) return { kind: 'reed', x, y, shade, size: size * 1.05 };
  return roll > 0.9 ? { kind: 'tuft', x, y, shade, size } : null;
}

export function createUndergrowth(scene, quality, uniforms, grassTexture) {
  const { within } = quality.undergrowth;
  const lists = {};
  for (const [name, kind] of Object.entries(KINDS)) {
    const source = kind.shape(quality.name === 'phone');
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = source.index;
    for (const [key, attribute] of Object.entries(source.attributes)) geometry.setAttribute(key, attribute);
    const own = {
      ...uniforms,
      reach: { value: within },
      lowColor: { value: new THREE.Color(...kind.low) },
      highColor: { value: new THREE.Color(...kind.high) },
    };
    const mesh = new THREE.Mesh(geometry, name === 'stone' || name === 'branch' ? createStoneMaterial(own) : createClumpMaterial(grassTexture, own));
    mesh.name = `undergrowth-${name}`;
    mesh.frustumCulled = false;
    mesh.receiveShadow = Boolean(quality.shadows);
    scene.add(mesh);
    lists[name] = new ScatterList(geometry);
  }

  // 走近才種。種的時候還在縮成零的距離，所以看不到它出現
  const planted = new Map();
  function plantChunk(ci, cj) {
    const records = Object.fromEntries(Object.keys(KINDS).map(name => [name, []]));
    for (let j = 0; j < CELLS_PER_CHUNK; j++) {
      for (let i = 0; i < CELLS_PER_CHUNK; i++) {
        const cellX = ci * CELLS_PER_CHUNK + i;
        const cellY = cj * CELLS_PER_CHUNK + j;
        const plant = plantInCell(cellX, cellY);
        if (!plant || isBuiltOn(plant.x, plant.y)) continue;
        const { kind, x, y, size, shade } = plant;
        // 越大的撐得越遠：石頭看大小，草束各自不同
        const stays = kind === 'stone' ? Math.min(1, 0.28 + size * 0.75) : KINDS[kind].stays * (0.6 + 0.4 * hash(cellX, cellY, 109));
        records[kind].push([x, groundHeight(x, y), -y, size, hash(cellX, cellY, 104) * TAU, shade, stays, 0]);
      }
    }
    return Object.fromEntries(Object.entries(records).map(([name, list]) => {
      const field = new ScatterField({ top: 1.3 });
      field.addChunk(list);
      return [name, field.chunks[0] ?? null];
    }));
  }

  let isFirst = true;
  return {
    update(eye, frustum) {
      const picks = Object.fromEntries(Object.keys(KINDS).map(name => [name, []]));
      let budget = isFirst ? Infinity : NEW_CHUNKS_PER_FRAME;
      isFirst = false;
      const reach = Math.ceil(within / CHUNK) + 1;
      const centreI = Math.floor(eye.x / CHUNK);
      const centreJ = Math.floor(eye.y / CHUNK);
      for (let cj = centreJ - reach; cj <= centreJ + reach; cj++) {
        for (let ci = centreI - reach; ci <= centreI + reach; ci++) {
          const away = Math.hypot((ci + 0.5) * CHUNK - eye.x, (cj + 0.5) * CHUNK - eye.y);
          if (away > within + CHUNK) continue;
          const key = `${ci},${cj}`;
          if (!planted.has(key)) {
            if (budget <= 0) continue;
            budget--;
            planted.set(key, plantChunk(ci, cj));
          }
          for (const [name, chunk] of Object.entries(planted.get(key))) {
            if (chunk && frustum.intersectsBox(chunk.bounds)) picks[name].push({ chunk, count: chunk.count });
          }
        }
      }
      for (const [name, list] of Object.entries(lists)) list.fill(picks[name]);
    },
    // 傳送到別處：下一格一次種滿
    refreshNextFrame() {
      isFirst = true;
    },
  };
}
