// 滴在廊下石縫的靛青、棕染；借地面原有的起伏與光線，不另蓋一層透明片。
export const dye = /* glsl */ `
if (p.y > -2749. && p.y < -2699.) {
  bool blue = p.y < -2721.;
  vec2 offset = p - (blue ? vec2(-910.4,-2736.5) : vec2(-933.35,-2704.7));
  vec2 uv = vec2(dot(offset,vec2(.35,-.937)),dot(offset,vec2(.937,.35)));
  uv.x += .47*sin(uv.y*2.)+.68*(fine.g-.5);
  float drops = 1.-smoothstep(.19,1.02,length(uv*vec2(.46,1.04))+.5*(grain.b-.5));
  float stain = drops * (.31+.54*joint+.24*grain.g) * laid;
  color = mix(color, color*(blue?vec3(.38,.72,1.21):vec3(1.15,.57,.32)),stain);
}`;
