// 樹有兩種畫法：立體的，和一片面向鏡頭、從八個方向拍好的照片。中間一段交錯淡入。
// 每棵樹的位置固定，鏡頭怎麼轉、玩家怎麼跑都不會重排。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';
import { roadsideTrunks } from './fluted-bark.js';
import { groundHeight } from '../terrain/land.js';
import { TREE_FORMS, TRUNK_TOP } from '../terrain/tree-forms.js';
import { DITHER_GLSL } from './fade.js';
import { BRUSH_GLSL, patchMaterial } from './land-shader.js';
import { RECORD_LENGTH, ScatterField, ScatterList } from './scatter.js';
import { createFoliageTexture } from './textures.js';
import { buildFir, buildOak, buildShrub } from './tree-models.js';
import { FRAME, READ_PHOTO_GLSL, VIEWS, photographPlant } from './tree-photos.js';

const CHUNK = 56;
const MOVES = 2; // 輕的兩檔：走這麼多公尺，才重挑一次立體的樹
const TURNS = 0.985; // 或轉頭大約十度
const SPREAD_MARGIN = 1.34; // 變疏時，快輪到的樹先開始縮
// 冷杉幾層裙、一圈幾塊。塊數要是偶數
const FIR = {
  desktop: { tiers: 9, panels: 6, trunkSides: 6 },
  laptop: { tiers: 5, panels: 6, trunkSides: 5 },
  phone: { tiers: 5, panels: 4, trunkSides: 4 },
};
const LEAF_CARDS = { desktop: 44, laptop: 12, phone: 17 }; // 檢查頁用，遊戲裡照 quality.js
const TRANSLUCENCY = '.8';

// 每種體型寫成著色器裡的一張表
const formTable = kind => {
  const row = pick => TREE_FORMS[kind].map((form, i) => `if (n == ${i}) return ${pick(form)};`).join(' ');
  const vec = values => `vec3(${values.map(value => value.toFixed(3)).join(', ')})`;
  return `
vec3 formSize(int n) { ${row(({ wide, trunk, crown }) => vec([wide, trunk, crown]))} return vec3(1.); }
vec3 formTint(int n) { ${row(({ tint }) => vec(tint))} return vec3(1.); }`;
};
// place：x、高度、z、大小。look：體型 × 10 ＋高矮、轉向、色調、順位
const TREE_GLSL = /* glsl */ `
attribute vec4 place;
attribute vec4 look;
uniform vec2 eye;
uniform vec2 blendBetween; // 立體在這兩個距離之間換成照片
uniform float thinBeyond;
uniform float vanishAt;    // 太小而不必畫的距離；樹是無限遠
uniform float castWithin;  // 再遠的樹不投影子
uniform float clock, windStrength;
#ifdef SHRUB
${BRUSH_GLSL}
#endif

vec3 turned(vec3 v, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}
float solidShare(float away) { return 1. - smoothstep(blendBetween.x, blendBetween.y, away); }

// 遠了變疏：順位大的先縮進地裡，留下的長大一點補滿
float growth(float away) {
  float density = min(1., pow(thinBeyond / max(away, 1.), 1.5));
  float kept = 1. - smoothstep(.75, 1., look.w / (density * ${SPREAD_MARGIN}));
  float small = 1. - smoothstep(.7, 1., away / (vanishAt * (.55 + .45 * (1. - look.w))));
  return kept * small * min(1.9, pow(density, -.32));
}
int formId() { return int(look.x / 10.); }
float tallness() { return look.x - 10. * float(formId()); }
// 模型上的一點，照這棵樹的體型拉開
vec3 formed(vec3 p) {
  vec3 size = formSize(formId());
  p.xz *= size.x;
  p.y = p.y < TRUNK_TOP ? p.y * size.y : TRUNK_TOP * size.y + (p.y - TRUNK_TOP) * size.z;
  return p;
}
vec3 tintOf(float tint) {
  return (.74 + .46 * tint) * vec3(.80 + .55 * tint, 1., 1.12 - .3 * tint) * formTint(formId());
}
// 樹幹只分深淺，偏一點灰；跟著葉子偏黃的話，斜陽一照就變成橘色
vec3 barkTintOf(float tint) { return (.70 + .42 * tint) * vec3(.93, .98, 1.04); }`;
const treeGlsl = kind => `#define TRUNK_TOP ${TRUNK_TOP.toFixed(2)}\n${formTable(kind)}\n${TREE_GLSL}`;

const SOLID_POSITION = /* glsl */ `
float away = distance(vec2(place.x, -place.z), eye);
float size = place.w * growth(away);
vec3 transformed = turned(formed(position) * vec3(size, size * tallness(), size), look.y) + place.xyz;
float bend = max(0., position.y - 1.2) * windStrength;
float phase = place.x * .13 + place.z * .09;
transformed.xz += vec2(.05, .018) * bend * (sin(clock * 1.3 + phase) + .4 * sin(clock * 3.1 + phase * 2. + position.x));
#ifdef SHRUB
  vec2 parted = brush(vec2(place.x, -place.z));
  float tip = smoothstep(.05, 1.4, position.y) * size * solidShare(away);
  transformed.xz += (vec2(.10, .03) * windStrength * sin(clock * 2. + phase) + .57 * parted * vec2(1., -1.)) * tip;
  transformed.y -= .24 * length(parted) * tip;
#endif
if (solidShare(away) <= 0. || size <= 0.) transformed = vec3(0., -9999., 0.);`;

// 逆光時葉子透一點光；樹幹不透光
const BACKLIGHT = /* glsl */ `
float facingSun = pow(max(dot(normalize(vViewPosition), -(viewMatrix * vec4(sunDirection, 0.)).xyz), 0.), 4.);
outgoingLight += backlight * diffuseColor.rgb * facingSun * ${TRANSLUCENCY} * leafy;
#include <opaque_fragment>`;

function createSolidMaterials(leaves, uniforms, kind) {
  const cutout = { map: leaves, side: THREE.DoubleSide, alphaTest: 0.4 };
  const material = new THREE.MeshStandardMaterial({ ...cutout, alphaToCoverage: true, roughness: 0.92, vertexColors: true });
  patchMaterial(material, uniforms, `wilds-tree-solid-${kind}`, shader => {
    shader.vertexShader = `${treeGlsl(kind)}\nvarying float shown, leafy;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned(normal, look.y);')
      .replace('#include <color_vertex>', '#include <color_vertex>\nleafy = step(color.r, color.g * .9);\nvColor.rgb *= leafy > .5 ? tintOf(look.z) : barkTintOf(look.z);')
      .replace('#include <begin_vertex>', `${SOLID_POSITION}\nshown = solidShare(away);`);
    shader.fragmentShader = `varying float shown, leafy;\nuniform vec3 sunDirection, backlight;\n${DITHER_GLSL}\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', 'if (screenDither() >= shown * smoothstep(.4, 2.3, vViewPosition.z)) discard;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', BACKLIGHT);
  });
  const shadow = new THREE.MeshDepthMaterial({ ...cutout, depthPacking: THREE.RGBADepthPacking });
  patchMaterial(shadow, uniforms, `wilds-tree-shadow-${kind}`, shader => {
    // 影子由疏到密慢慢變濃，不會整片突然蓋下來。洞的位置跟著樹走，鏡頭移動時才不會閃
    shader.vertexShader = `${treeGlsl(kind)}\nvarying float inShadow;\nvarying vec3 onTree;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `${SOLID_POSITION}
        inShadow = 1. - smoothstep(.4 * castWithin, castWithin, away);
        onTree = position;`);
    shader.fragmentShader = `varying float inShadow;\nvarying vec3 onTree;\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', /* glsl */ `
        float hole = fract(sin(dot(floor(onTree * 36.), vec3(12.99, 78.23, 37.72))) * 43758.55);
        if (hole >= inShadow) discard;`);
  });
  return { material, shadow };
}

const photoVertex = ({ halfWidth, bottom, top }) => /* glsl */ `
float away = distance(vec2(place.x, -place.z), eye);
float size = place.w * growth(away);
vec2 toCamera = normalize(cameraPosition.xz - place.xz);
vec3 across = vec3(toCamera.y, 0., -toCamera.x);
vec3 transformed = place.xyz + across * position.x * ${halfWidth.toFixed(2)} * size * formSize(formId()).x;
float low = formed(vec3(0., ${bottom.toFixed(2)}, 0.)).y, high = formed(vec3(0., ${top.toFixed(2)}, 0.)).y;
transformed.y += mix(low, high, position.y) * size * tallness();
knee = (formed(vec3(0., TRUNK_TOP, 0.)).y - low) / (high - low);
shown = 1. - solidShare(away);
if (shown <= 0. || size <= 0.) transformed = vec3(0., -9999., 0.);
vec3 seenFrom = turned(vec3(toCamera.x, 0., toCamera.y), -look.y);
slot = mod(atan(seenFrom.x, seenFrom.z) / 6.2831853 * ${VIEWS}. + ${VIEWS}., ${VIEWS}.);
onQuad = vec2(position.x * .5 + .5, position.y);
turnBack = look.y;
photoTint = tintOf(look.z);
barkTint = barkTintOf(look.z);`;

const PHOTO_VARYINGS = /* glsl */ `
varying float shown, slot, turnBack, knee;
varying vec2 onQuad;
varying vec3 photoTint, barkTint;`;

function createPhotoMaterial(photos, uniforms, kind) {
  const material = new THREE.MeshStandardMaterial({ alphaTest: 0.34, alphaToCoverage: true, roughness: 0.92 });
  const { bottom, top } = FRAME[kind];
  const knee = ((TRUNK_TOP - bottom) / (top - bottom)).toFixed(4); // 照片裡樹幹頂端在多高
  const own = { ...uniforms, photoColors: { value: photos.colors }, photoNormals: { value: photos.normals } };
  return patchMaterial(material, own, `wilds-tree-photo-${kind}`, shader => {
    shader.vertexShader = `${treeGlsl(kind)}\n${PHOTO_VARYINGS}\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', photoVertex(FRAME[kind]));
    shader.fragmentShader = `
      ${PHOTO_VARYINGS}
      uniform sampler2D photoColors, photoNormals;
      uniform vec3 sunDirection, backlight;
      ${DITHER_GLSL}
      ${READ_PHOTO_GLSL}
      ${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', 'if (1. - screenDither() >= shown) discard;')
      .replace('#include <map_fragment>', /* glsl */ `
        // 樹幹和樹冠拉得不一樣長：照片上的樹幹頂端要落在 knee 的高度。在這裡換算，四邊形就只要兩個三角形
        vec2 frame = vec2(onQuad.x, onQuad.y < knee ? onQuad.y / knee * ${knee} : 1. - (1. - onQuad.y) / (1. - knee) * (1. - ${knee}));
        vec4 photo = readPhoto(photoColors, frame, slot);
        // 縮得越小，透明的邊會把葉子吃掉；依縮小的程度補回來
        vec2 pixels = fwidth(frame) * 256.;
        photo.a *= 1. + .22 * max(0., log2(max(pixels.x, pixels.y)));
        float leafy = smoothstep(.97, .91, photo.r / max(photo.g, .01));
        diffuseColor = vec4(photo.rgb * photo.rgb * mix(barkTint, photoTint, leafy), photo.a);`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        vec3 away3 = readPhoto(photoNormals, frame, slot).xyz * 2. - 1.;
        float c = cos(turnBack), s = sin(turnBack);
        vec3 facing = vec3(away3.x * c + away3.z * s, away3.y, away3.z * c - away3.x * s);
        vec3 normal = normalize((viewMatrix * vec4(facing, 0.)).xyz);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <opaque_fragment>', BACKLIGHT);
  });
}

function instanced(source) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = source.index;
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = 0;
  return geometry;
}

function createQuad() {
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setAttribute('normal', new THREE.Float32BufferAttribute(Array(4).fill([0, 1, 0]).flat(), 3));
  quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  return quad;
}

// 依位置分塊，每塊一次決定要不要畫
function intoField(trees, heightAt) {
  const field = new ScatterField({ top: 15 });
  const byChunk = new Map();
  for (const tree of trees) {
    const key = `${Math.floor(tree.x / CHUNK)},${Math.floor(tree.y / CHUNK)}`;
    if (!byChunk.has(key)) byChunk.set(key, []);
    const rank = hash(Math.round(tree.x * 8), Math.round(tree.y * 8), 19);
    const height = heightAt(tree.x, tree.y) - 0.15;
    byChunk.get(key).push([tree.x, height, -tree.y, tree.scale, 10 * (tree.form ?? 0) + 0.86 + 0.32 * tree.tint, tree.turn, tree.tint, rank]);
  }
  for (const records of byChunk.values()) field.addChunk(records);
  return field;
}

// 三檔的樹長什麼樣
export function shapesFor(name, leafCards = LEAF_CARDS[name]) {
  const rich = name !== 'phone';
  return {
    oak: buildOak({ cards: leafCards, sides: rich ? 7 : 5, salt: 3 }),
    fir: buildFir(FIR[name]),
    shrub: buildShrub({ cards: rich ? 13 : 7 }),
  };
}

// forest：{ near, far }，來自 plantEverything。farHeightAt：量測範圍外的地面高度
export function createTrees({ scene, renderer, quality, uniforms, forest, farHeightAt }) {
  const { leafCards, solidWithin, blendOver, thinBeyond, shrubsWithin, visibleWithin } = quality.trees;
  const blendStart = solidWithin;
  const blendEnd = solidWithin + blendOver;
  const castWithin = quality.shadows && quality.treesCast !== false ? quality.shadows.radius + 8 : 0;
  const updateBark = roadsideTrunks(scene,quality,forest);
  const leaves = createFoliageTexture();
  const shapes = shapesFor(quality.name, leafCards);
  const kinds = Object.entries(shapes).map(([kind, shape]) => {
    const shared = {
      ...uniforms,
      blendBetween: { value: new THREE.Vector2(blendStart, blendEnd) },
      thinBeyond: { value: thinBeyond },
      castWithin: { value: castWithin },
      vanishAt: { value: kind === 'shrub' ? shrubsWithin : 1e7 },
    };
    const { material, shadow } = createSolidMaterials(leaves, shared, kind);
    if (kind === 'shrub') material.defines.SHRUB = 1;
    const solid = new THREE.Mesh(instanced(shape), material);
    solid.name = `trees-solid-${kind}`;
    solid.customDepthMaterial = shadow;
    solid.receiveShadow = Boolean(quality.shadows);
    solid.castShadow = castWithin > 0 && kind !== 'shrub'; // 灌木的影子幾乎看不到，省下來
    const photos = photographPlant(renderer, shape, leaves, kind);
    const photo = new THREE.Mesh(instanced(createQuad()), createPhotoMaterial(photos, shared, kind));
    photo.name = `trees-photo-${kind}`;
    for (const mesh of [solid, photo]) {
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    const ofKind = tree => tree.kind === kind;
    const fields = [intoField(forest.near.filter(ofKind), groundHeight), intoField(forest.far.filter(ofKind), farHeightAt)];
    // 名單前段是影子範圍內的樹，畫影子時只畫那一段
    let casters = 0;
    let shown = 0;
    solid.onBeforeShadow = () => { solid.geometry.instanceCount = scene.userData.isWarmingUp ? Math.max(1, casters) : casters; };
    solid.onAfterShadow = () => { solid.geometry.instanceCount = shown; };
    return {
      chunks: fields.flatMap(field => field.chunks),
      vanishAt: kind === 'shrub' ? shrubsWithin : visibleWithin,
      solidList: new ScatterList(solid.geometry),
      photoList: new ScatterList(photo.geometry),
      setCounts(castersCount, shownCount) {
        casters = castersCount;
        shown = shownCount;
      },
    };
  });

  // 立體的樹一棵一棵挑：太遠的（那裡只看得到照片）、畫面外又不投影子的，都不交給顯示卡。挑的範圍留一點餘地，不必每一格重挑
  const sphere = new THREE.Sphere();
  function pickSolid(picks, eye, frustum) {
    const near = [];
    const others = [];
    for (const { chunk, count } of picks)
      for (let i = 0; i < count; i++) {
        const [x, height, z, size] = chunk.data.subarray(i * RECORD_LENGTH, i * RECORD_LENGTH + 4);
        const away = Math.hypot(x - eye.x, -z - eye.y);
        if (away < castWithin + MOVES) {
          near.push({ chunk, i });
          continue;
        }
        if (away > blendEnd + MOVES) continue;
        sphere.center.set(x, height + 5 * size, z);
        sphere.radius = 7.5 * size + MOVES + 0.2 * away;
        if (frustum.intersectsSphere(sphere)) others.push({ chunk, i });
      }
    return { casters: near.length, records: [...near, ...others] };
  }
  const picksOneByOne = quality.name !== 'desktop';
  const pickedAt = { x: Infinity, y: Infinity, look: new THREE.Vector3() };

  const densityAt = distance => Math.min(1, (thinBeyond / Math.max(distance, 1)) ** 1.5);

  return {
    update(eye, frustum) {
      updateBark?.(eye, frustum);
      const look = frustum.planes[5].normal; // 遠近兩面的方向就是看的方向
      const isStale = Math.hypot(eye.x - pickedAt.x, eye.y - pickedAt.y) > MOVES * 0.8 || look.dot(pickedAt.look) < TURNS;
      if (isStale) {
        Object.assign(pickedAt, { x: eye.x, y: eye.y });
        pickedAt.look.copy(look);
      }
      for (const kind of kinds) {
        const casting = [];
        const solid = [];
        const photo = [];
        for (const chunk of kind.chunks) {
          const nearest = chunk.nearestTo(eye);
          if (nearest > kind.vanishAt) continue;
          const casts = nearest < castWithin; // 背後的樹也要留，影子才不會轉頭就不見
          const inView = frustum.intersectsBox(chunk.bounds);
          if (!casts && !inView) continue;
          const count = chunk.countUpTo(densityAt(nearest) * SPREAD_MARGIN);
          if (count === 0) continue;
          if (casts) casting.push({ chunk, count });
          else if (nearest < blendEnd) solid.push({ chunk, count });
          if (inView && chunk.farthestFrom(eye) > blendStart) photo.push({ chunk, count });
        }
        kind.photoList.fill(photo);
        if (picksOneByOne) {
          if (!isStale) continue;
          const { casters, records } = pickSolid([...casting, ...solid], eye, frustum);
          kind.setCounts(casters, kind.solidList.fillOneByOne(records));
          continue;
        }
        const castersCount = casting.reduce((sum, pick) => sum + pick.count, 0);
        kind.setCounts(castersCount, kind.solidList.fill([...casting, ...solid]));
      }
    },
  };
}

