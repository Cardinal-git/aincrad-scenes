// 替每種植物從八個方向各拍一張，記下顏色和法線。遠景版用這些照片，
// 所以輪廓和受光都跟立體的那棵一樣，換過去才看不出來。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU } from '../lib/math.js';

export const VIEWS = 8;
const COLUMNS = 4;
const ROWS = VIEWS / COLUMNS;
const CELL_PIXELS = 256;

// 取景框（公尺）
export const FRAME = {
  oak: { halfWidth: 5.4, bottom: -0.5, top: 9.8 },
  fir: { halfWidth: 3.2, bottom: -0.5, top: 11.2 },
  shrub: { halfWidth: 2.3, bottom: -0.4, top: 3 },
};
const BACKGROUND = { oak: '#7f8f62', fir: '#66805f', shrub: '#83916a' }; // 開根號之後的葉色，縮小時葉緣才不會發黑

const vertexShader = /* glsl */ `
attribute vec3 color;
varying vec2 leafUv;
varying vec3 leafColor;
varying vec3 leafNormal;
void main() {
  leafUv = uv;
  leafColor = color;
  leafNormal = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const fragmentShader = /* glsl */ `
uniform sampler2D leaves;
uniform bool wantsNormal;
varying vec2 leafUv;
varying vec3 leafColor;
varying vec3 leafNormal;
void main() {
  vec4 leaf = texture2D(leaves, leafUv);
  if (leaf.a < .4) discard;
  gl_FragColor = vec4(wantsNormal ? normalize(leafNormal) * .5 + .5 : sqrt(leaf.rgb * leafColor), 1.);
}`;

// 邊緣平滑的底片很占顯存，所以拍完沖印到一般貼圖，底片就丟掉
const createFilm = () => new THREE.WebGLRenderTarget(CELL_PIXELS * COLUMNS, CELL_PIXELS * ROWS, { samples: 4 });

function print(renderer, film) {
  const paper = new THREE.WebGLRenderTarget(film.width, film.height, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: { film: { value: film.texture } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D film;\nvoid main() { gl_FragColor = texelFetch(film, ivec2(gl_FragCoord.xy), 0); }',
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sheet.frustumCulled = false;
  renderer.setRenderTarget(paper);
  renderer.render(sheet, new THREE.Camera());
  sheet.geometry.dispose();
  material.dispose();
  film.dispose();
  return paper.texture;
}

export function photographPlant(renderer, geometry, leaves, kind) {
  const { halfWidth, bottom, top } = FRAME[kind];
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { leaves: { value: leaves }, wantsNormal: { value: false } },
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geometry, material));
  const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, top, bottom, 1, 60);
  const oldColor = renderer.getClearColor(new THREE.Color());
  const oldAlpha = renderer.getClearAlpha();
  const oldAutoClear = renderer.autoClear;
  renderer.autoClear = false;

  const shoot = (wantsNormal, background) => {
    const target = createFilm();
    material.uniforms.wantsNormal.value = wantsNormal;
    target.viewport.set(0, 0, target.width, target.height);
    renderer.setClearColor(background, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    for (let view = 0; view < VIEWS; view++) {
      const angle = (view / VIEWS) * TAU;
      camera.position.set(Math.sin(angle) * 30, 0, Math.cos(angle) * 30);
      camera.lookAt(0, 0, 0);
      target.viewport.set((view % COLUMNS) * CELL_PIXELS, Math.floor(view / COLUMNS) * CELL_PIXELS, CELL_PIXELS, CELL_PIXELS);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    return print(renderer, target);
  };
  const photos = { colors: shoot(false, BACKGROUND[kind]), normals: shoot(true, '#80c080') };
  renderer.setRenderTarget(null);
  renderer.setClearColor(oldColor, oldAlpha);
  renderer.autoClear = oldAutoClear;
  return photos;
}

// slot：0～8 的觀看方向，帶小數；相鄰兩張依小數混合
export const READ_PHOTO_GLSL = /* glsl */ `
vec4 readPhoto(sampler2D atlas, vec2 frame, float slot) {
  float first = floor(slot);
  float second = mod(first + 1., ${VIEWS}.);
  vec2 cell = vec2(${COLUMNS}., ${ROWS}.);
  vec2 inset = clamp(frame, .004, .996);
  vec2 a = (vec2(mod(first, cell.x), floor(first / cell.x)) + inset) / cell;
  vec2 b = (vec2(mod(second, cell.x), floor(second / cell.x)) + inset) / cell;
  return mix(texture2D(atlas, a), texture2D(atlas, b), slot - first);
}`;
