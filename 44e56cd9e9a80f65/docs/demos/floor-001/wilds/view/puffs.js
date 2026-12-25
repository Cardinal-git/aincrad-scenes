// 煙、塵、飛起的土塊：一池會淡掉的小圓片，一次畫完。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const DEFAULTS = { vx: 0, vy: 0.5, vz: 0, gravity: 0, radius: 0.3, grow: 0.5, opacity: 0.5, color: [0.6, 0.55, 0.5], life: 1 };

const vertexShader = /* glsl */ `
attribute vec4 place; // 位置與半徑
attribute vec4 paint; // 顏色與透明度
varying vec2 corner;
varying vec4 tint;
void main() {
  corner = position.xy;
  tint = paint;
  vec4 view = viewMatrix * vec4(place.xyz, 1.);
  view.xy += position.xy * place.w;
  gl_Position = projectionMatrix * view;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 light;
varying vec2 corner;
varying vec4 tint;
void main() {
  float r = length(corner);
  if (r > 1.) discard;
  gl_FragColor = vec4(tint.rgb * light, tint.a * smoothstep(1., .2, r));
  #include <colorspace_fragment>
}`;

export function createPuffs(scene, capacity) {
  const particles = Array.from({ length: capacity }, () => ({ life: 0 }));
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const paint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('place', place);
  geometry.setAttribute('paint', paint);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader, fragmentShader, uniforms: { light: { value: new THREE.Color(1, 1, 1) } },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'puffs';
  mesh.frustumCulled = false;
  scene.add(mesh);
  let next = 0;

  return {
    // at：three.js 座標。用掉最舊的一片
    emit(at, options = {}) {
      next = (next + 1) % capacity;
      const particle = Object.assign(particles[next], DEFAULTS, options, { x: at.x, y: at.y, z: at.z });
      particle.fullLife = particle.life;
    },
    update(dt, light) {
      let count = 0;
      for (const p of particles) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.radius += p.grow * dt;
        const fadeOut = Math.min(1, (p.life / p.fullLife) * 1.6);
        const fadeIn = Math.min(1, (p.fullLife - p.life) * 6);
        place.setXYZW(count, p.x, p.y, p.z, p.radius);
        paint.setXYZW(count, ...p.color, p.opacity * fadeOut * fadeIn);
        count++;
      }
      geometry.instanceCount = count;
      place.needsUpdate = paint.needsUpdate = true;
      material.uniforms.light.value.copy(light.fogColor).multiplyScalar(1.1).addScalar(0.02);
    },
  };
}
