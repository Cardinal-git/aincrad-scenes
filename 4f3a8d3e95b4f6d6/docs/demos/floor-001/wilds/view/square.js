// 托爾巴納：原鋪面上換砌法。不移水池、椅子或板面高度。
// 北門舊驛道兩條壓邊石，磨成淺色；池邊用放射狀的灰石，保留原來的缺角和草縫。
export const squareStones = /* glsl */ `
if (p.y>2950. && p.y<3133. && p.x>505. && p.x<608.) {
  vec2 fromPool=p-vec2(569.,3034.);
  float radius=length(fromPool);
  float twist=grain.g-.5;
  float chip=.066*twist+.13*(fine.b-.5);
  float axis=near.g+chip*1.55;
  float w=abs(axis);
  float arc=abs(radius-10.7+chip);
  float rim=abs(radius-5.9+chip);
  float course=abs(radius-16.45+chip);
  float roadbed=1.-smoothstep(1.66,2.1,w);
  float rings=max(1.-smoothstep(.85,1.13,arc),1.-smoothstep(1.22,1.5,rim));
  float outer=1.-smoothstep(.33,.55,course);
  float edging=max(outer,max(1.-smoothstep(.17,.31,abs(w-2.12)),1.-smoothstep(.11,.23,abs(arc-1.12))));
  float route=max(roadbed,rings);
  float wearMask=max(route,edging)*laid;
  if (wearMask>.01) {
    float angle=atan(fromPool.y,fromPool.x)/6.2831853;
    vec2 xy=vec2(axis*.97,dot(p-vec2(552.,3029.),vec2(.321,.947))/.58);
    if(max(rings,outer)>.32 || abs(arc-1.12)<.2)
      xy=vec2(angle*(radius<8.?56.:radius<13.?96.:144.),radius*2.);
    xy+=.046*(fine.gb-.5)+.029*(grain.ra-.5);
    xy.x+=.5*mod(floor(xy.y),2.);
    vec2 id=floor(xy);
    vec2 q=abs(fract(xy)-.5);
    float seam=.5-max(q.x,q.y)-.45*max(0.,q.x+q.y-.87);
    float fleck=fract(sin(dot(id,vec2(21.83,95.7)))*31561.);
    float pit=smoothstep(.87,.97,fleck);
    float belt=max(1.-smoothstep(.09,.19,abs(w-1.69)),1.-smoothstep(.12,.22,abs(rim-1.26)));
    vec3 laidStone=mix(vec3(.36,.305,.226),vec3(.28,.293,.274),rings);
    laidStone=mix(laidStone,vec3(.197,.178,.143),belt);
    laidStone=mix(laidStone,vec3(.48,.352,.216),edging);
    vec3 tile=laidStone*(.77+.4*fleck)*(.77+.36*grain.b+.22*twist);
    float intact=smoothstep(.018,.082+chip*.27,seam);
    tile=mix(between,tile,.61+.39*intact);
    float wornEdge=smoothstep(.24,.73,blotch.r*.33+fine.g*.36+fleck*.31);
    float amount=wearMask*(.90-.46*pit)*(.64+.36*detail);
    amount *= mix(.66,1.,wornEdge);
    tile *= .90+.24*grain.a;
    tile = mix(tile,vec3(.117,.144,.061),pit*(1.-intact)*.52);
    tile = mix(tile,tile*.34+.34*between,.94*(1.-intact));
    tile *= 1. - .21*edging*step(.69,fleck);
    color=mix(color,mix(slab,tile,.83),amount);
    polish=amount*route*(.08+.155*blotch.g)*intact;
  }
}`;
