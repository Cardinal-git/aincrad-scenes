import { dye } from './dye.js';
import { squareStones } from './square.js';
// 地面：依距離分層的方塊，越遠越粗，邊緣漸漸變成粗一級，所以不裂也不跳。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { LEG_ID } from '../legs/current.js';
import { FLOOR_RADIUS, groundHeight } from '../terrain/land.js';
import { LAND_GLSL, patchMaterial } from './land-shader.js';
import { APPLY_SHADE_GLSL, DISTANT_SHADE_GLSL, LOW_SUN_GLSL } from './shadows.js';

const LEVELS = 9;
const MAX_TILES = 3000;
// 每一級用到幾個方塊寬的距離。粗一級的方塊接手時，整塊都要還沒開始變形：
// 需要 (RANGE + 2 × √2) / (2 × RANGE) ≤ MORPH_START，不然換級那一刻地面會跳
const RANGE_IN_TILES = 4.8; // 每一級細到幾塊之外；手機在 quality.js 另外給
const MORPH_START = 0.8;
const MORPH_END = 0.98;

function createTileGeometry(cells) {
  const positions = [];
  const normals = [];
  const index = [];
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      positions.push(i, 0, j);
      normals.push(0, 1, 0);
    }
  }
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i;
      const b = a + 1;
      const c = a + cells + 1;
      const d = c + 1;
      index.push(a, b, d, a, d, c); // 對角線都朝同一邊，合併成粗格時形狀才一樣
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

const vertexHead = /* glsl */ `
attribute vec4 tile; // 西南角 xy、邊長、這一級的使用範圍
uniform vec2 eye;
varying vec2 landPoint;
varying float landUp;
${LAND_GLSL}`;

const vertexNormal = cells => /* glsl */ `
float cell = tile.z / ${cells}.;
vec2 p = tile.xy + position.xz * cell;
float coarser = smoothstep(${MORPH_START}, ${MORPH_END}, distance(p, eye) / tile.w);
p -= fract(position.xz * .5) * 2. * cell * coarser;
landPoint = p;
vec3 objectNormal = landNormal(p, max(4., cell * (1. + coarser)));`;

const fragmentHead = /* glsl */ `
varying vec2 landPoint;
varying float landUp; // 這一點多高
uniform vec2 eye;
uniform vec4 fieldFrame; // 菜田中心 xy、路的方向 zw
uniform vec3 skyReflection;
uniform float retainedRain, lampLight;
uniform vec3 splashes[3];
float shine;
float polish;
float reliefStrength;
float treeShade;
vec2 stoneTilt;
${LAND_GLSL}
// 散在地上的小石子：每格最多一顆，大小、位置、方向都不同。回傳 [是不是石子, 深淺, 石子邊緣的影子]，傾斜記在 stoneTilt
vec3 pebbles(vec2 p, float size, float share) {
  vec2 id = floor(p / size), f = fract(p / size) - .5;
  vec4 dice = fract(sin(vec4(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.14)), dot(id, vec2(73.16, 52.24)), dot(id, vec2(27.17, 91.7)))) * 43758.5);
  if (dice.x > share) return vec3(0.);
  float turn = dice.y * 6.28, big = mix(.12, .3, dice.z * dice.z);
  vec2 at = f - (dice.zw - .5) * .4;
  at = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * at;
  at *= vec2(1., 1.25 + .5 * dice.w);
  float away = length(at) + .035 * sin(atan(at.y, at.x) * 3. + dice.w * 9.);
  float isStone = 1. - smoothstep(big - .03, big, away);
  stoneTilt += (f - (dice.zw - .5) * .4) / big * isStone;
  return vec3(isStone, dice.y, (1. - smoothstep(big, big + .09, away)) * (1. - isStone));
}
// 落葉：每格最多一片，前後兩頭尖、中間一條梗。回傳 [是不是葉子, 哪一種顏色, 葉子旁邊的影子]
vec3 fallenLeaf(vec2 p, float size, float share) {
  vec2 id = floor(p / size), f = fract(p / size) - .5;
  vec4 dice = fract(sin(vec4(dot(id, vec2(26.7, 61.3)), dot(id, vec2(47.1, 23.9)), dot(id, vec2(83.2, 35.7)), dot(id, vec2(15.3, 71.9)))) * 43758.5);
  if (dice.x > share) return vec3(0.);
  float turn = dice.y * 6.28;
  vec2 at = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (f - (dice.zw - .5) * .34);
  at /= .26 + .12 * dice.z;
  at.y += .16 * sin(at.x * 2.2);
  float wide = .50 * (1. - at.x * at.x), off = abs(at.y);
  float isLeaf = step(abs(at.x), 1.) * (1. - smoothstep(wide - .10, wide, off));
  float shadow = (1. - smoothstep(.55, 1.25, length(at * vec2(1., 1.7)))) * (1. - isLeaf);
  return vec3(isLeaf * (.72 + .28 * smoothstep(.02, .10, off)), dice.w, shadow);
}`;

const fragmentColor = /* glsl */ `
vec2 p = landPoint;
polish = 0.;
if (length(p) > ${FLOOR_RADIUS}.) discard;

float inside = insideBox(p);
vec4 far = texture2D(farMap, farUv(p));
vec4 near = inside > 0. ? texture2D(nearMap, nearUv(p)) : vec4(0., 9999., 9999., 0.);
vec4 surface = inside > 0. ? texture2D(surfaceMap, nearUv(p)) : vec4(0.);
float wood = mix(far.g, near.a, inside);
float footpath = footpathAt(p);
float toEye = distance(p, eye);
treeShade = distantShade(p, toEye) * inside;
float closeUp = 1. - smoothstep(18., 60., toEye);

vec4 fine = texture2D(noiseMap, p / 7.3);
vec4 grain = texture2D(noiseMap, p / 1.9);
vec4 blotch = texture2D(noiseMap, p / 61.);

// 草地：近看有葉隙的暗處，遠看靠成片的深淺分層
vec3 color = meadowColor(p);
color *= mix(1., .48 + .95 * grain.b * (.55 + .75 * grain.a), closeUp);
color *= gustShine(p);
// 晨光打在坡面上，背光面留下冷色；空曠處把中景與亮天分開，不改霧。
float daylit = smoothstep(.01, .22, sunDirection.y) * (1. - wetness);
float ridge = smoothstep(32., 190., toEye) * (1. - smoothstep(480., 1300., toEye));
float lightOnSlope = clamp(dot(normalize(vNormalWorld).xz, sunDirection.xz) * 4., -.5, .5);
color *= mix(vec3(1.), vec3(.72, .81, .90) + .32 * lightOnSlope, ridge * daylit);
float flowers = flowerPatch(p) * smoothstep(.42, .66, fine.b);
color = mix(color, bloomColor(p, .5) * .62, max(flowers * .30, flowerPatch(p) * .34 * smoothstep(24., 90., toEye)));

// 陡的地方露出土和碎石
float slope = 1. - normalize(vNormalWorld).y;
vec3 earth = mix(vec3(.150, .102, .060), vec3(.310, .235, .150), fine.b * .55 + grain.a * .45);
vec3 gravel = mix(vec3(.215, .185, .145), vec3(.430, .375, .295), grain.b); // 帶一點暖：天光偏藍，灰的石子在路上會變成紫色
float exposed = smoothstep(.055, .13, slope + (fine.g - .5) * .09);
color = mix(color, mix(earth, gravel, smoothstep(.45, .7, blotch.g)), exposed * .75);
// 更陡的地方露出一層一層的岩：順著高度疊，層與層之間縮進去一點，有深有淺；平一點的檻上還長著草
stoneTilt = vec2(0.);
float craggy = 0.;
if (slope > .06) {
  float up = landUp + 5. * (blotch.r - .5) + 1.1 * (fine.r - .5);
  vec4 layer = texture2D(noiseMap, vec2(up / 21., dot(p, vec2(.6, .8)) / 260.));
  craggy = smoothstep(.10, .19, slope + (blotch.b - .5) * .16 + (fine.g - .5) * .05);
  float ledge = fract(up / mix(3.4, 9., layer.r)); // 0 是一層的底，1 是頂
  vec3 bed = mix(vec3(.150, .138, .120), vec3(.340, .305, .255), layer.b * .62 + grain.a * .26 + fine.b * .12);
  bed *= mix(.46, 1.10, smoothstep(0., .30, ledge)); // 上一層的影子落在下一層頭上
  float crack = 1. - smoothstep(.010, .045, abs(texture2D(noiseMap, vec2(dot(p, vec2(.8, -.6)) / 47., up / 190.)).g - .5));
  bed *= 1. - .5 * crack;
  float turf = smoothstep(.55, .86, ledge + (fine.g - .5) * .8) * smoothstep(.30, .50, blotch.g);
  // 盆地後坡：不能拿隨處變動的層厚去除絕對海拔，會把雜訊畫成等高線。
  ${LEG_ID === 'valley-road' ? `if(p.x > 300. && p.y > 2660.) {
    float belt = smoothstep(300.,425.,p.x) * smoothstep(2660.,2770.,p.y);
    vec2 seam = vec2(dot(p,vec2(.73,.47)), landUp);
    vec4 fault = texture2D(noiseMap, seam / vec2(83.,35.));
    float shelf = fract((landUp + 3.5*blotch.r + 2.7*fault.g + .65*fine.a + .042*seam.x)/13.);
    float cut = smoothstep(.24,.72,fault.a) * smoothstep(.3,.63,blotch.r);
    float plane = mix(.64,1.13,smoothstep(.0,.45,shelf));
    vec3 rockFace=mix(vec3(.123,.112,.091),vec3(.33,.278,.212),.51*fault.b+.34*blotch.g+.15*grain.r);
    bed=mix(bed,rockFace*mix(.95,plane,cut),belt);
    turf=mix(turf,smoothstep(.41,.68,.46*blotch.a+.35*fault.r+.19*fine.b+.18*(shelf-.5)),belt);
    ledge=mix(ledge,mix(.5,shelf,cut),belt);
  }` : ''}
  color = mix(color, mix(bed, meadowColor(p) * .72, turf * .85), craggy * .94);
  stoneTilt = vec2(vNormalWorld.x, -vNormalWorld.z) * (smoothstep(.0, .25, ledge) - .55) * 3.2 * craggy * (1. - turf);
}
color = mix(color, earth * 1.05, scuffs(p) * .55);
float worn = smoothstep(.10, .89, thresholdWear(p) * (.18 + 1.12*fine.g + .52*grain.g));

// 樹林底下是落葉
vec3 litter = mix(vec3(.092, .084, .042), vec3(.262, .190, .096), grain.b * .6 + fine.b * .4);
float underTrees = smoothstep(.16, .55, wood);
vec3 floor_ = mix(litter, color * vec3(.80, .70, .74), smoothstep(.45, .74, fine.g) * .55);
// 有的地方是紅褐色的針葉，有的地方潮，長一片青苔
floor_ = mix(floor_, vec3(.215, .112, .052) * (.55 + .8 * grain.b), smoothstep(.50, .64, blotch.b * .7 + fine.r * .3) * .7);
float mossy = smoothstep(.50, .60, blotch.g * .55 + fine.b * .45) * smoothstep(.25, .55, grain.b + .2);
floor_ = mix(floor_, mix(vec3(.050, .098, .022), vec3(.150, .218, .052), grain.b * .7 + grain.a * .3), mossy * .72);
float leavesFade = underTrees * inside * (1. - smoothstep(10., 24., toEye));
if (leavesFade > .02) {
  float drift = smoothstep(.36, .62, fine.r * .6 + blotch.a * .4); // 風把葉子掃成一堆一堆
  vec3 big = fallenLeaf(p, .30, mix(.22, .92, drift));
  vec3 small = big.x < .05 && toEye < 13. ? fallenLeaf(p + 3.7, .19, mix(.18, .85, drift)) * (1. - smoothstep(9., 13., toEye)) : vec3(0.); // 小片的遠了看不出來，不算
  vec3 one = big.x > .05 ? big : small;
  vec3 dead = one.y < .4 ? vec3(.270, .150, .060) : one.y < .66 ? vec3(.330, .222, .080) : one.y < .88 ? vec3(.185, .118, .066) : vec3(.270, .260, .090);
  floor_ *= 1. - .42 * leavesFade * max(big.z, small.z) * (1. - step(.05, one.x));
  floor_ = mix(floor_, dead * (.62 + .62 * grain.a) * one.x * 1.05, step(.05, one.x) * leavesFade * mix(.9, .55, mossy));
}
color = mix(color, floor_, underTrees);

// 城裡
float city = (1. - inside) * (1. - smoothstep(.985, 1., far.b));
color = mix(color, mix(vec3(.30, .26, .20), vec3(.16, .20, .09), step(.55, blotch.r)), city);

// 沼地：水邊是黑泥，水底更暗
float soaked = (1. - smoothstep(.05, .85, near.r - waterline + (fine.g - .5) * .7)) * inside;
vec3 peat = mix(vec3(.040, .034, .022), vec3(.115, .094, .058), fine.b * .6 + grain.b * .4);
color = mix(color, peat, soaked * .94);

// 荒野：乾裂的泥。一塊一塊往上翹，縫是暗的；離遠了只剩顏色
float parched = dryness(p) * inside;
if (parched > .02 && toEye < 70.) {
  vec2 q = p / 1.15 + .35 * (fine.rg - .5);
  vec2 cellAt = floor(q), inCell = fract(q);
  float first = 9., second = 9., tone = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(i, j), id = cellAt + o;
    vec2 seed = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5);
    float d = distance(o + seed, inCell);
    if (d < first) { second = first; first = d; tone = seed.x; } else second = min(second, d);
  }
  float gap = 1. - smoothstep(.02, .10, second - first);
  float fades = parched * (1. - smoothstep(26., 70., toEye)) * smoothstep(.34, .52, blotch.g + .25 * parched);
  color = mix(color, color * (.86 + .26 * tone), fades);
  color = mix(color, color * .34, gap * fades * .85);
}

// 踩禿的地
vec3 dirt = mix(vec3(.225, .165, .108), vec3(.390, .305, .210), fine.b * .62 + grain.b * .38);
float bare = smoothstep(.18, .62, surface.a + (fine.g - .5) * .55 + (grain.b - .5) * .25);
// 常走的地方踩實了，比較平、比較淺；沒人走的地方鬆、還留著碎草
float trodden = smoothstep(.42, .62, blotch.r * .5 + texture2D(noiseMap, p / 23.).b * .5);
dirt *= mix(.80, 1.10, trodden);
bare = max(bare, worn);
dirt = mix(dirt, vec3(.36,.254,.157)*(.68+.51*grain.b+.24*fine.r),worn*.85);
float isLoose = max(bare, step(.5, inside) * (1. - smoothstep(mix(2.4, .7, footpath), mix(3.6, 1.6, footpath), abs(near.g)))) * (1. - smoothstep(9., 24., toEye));
vec3 stones = vec3(0.);
if (isLoose > .02) {
  vec3 small = pebbles(p, .17, mix(.36, .12, trodden)), large = pebbles(p + 7.3, .55, mix(.24, .07, trodden));
  stones = vec3(max(small.x, large.x), mix(small.y, large.y, large.x), max(small.z, large.z)) * vec3(isLoose, 1., isLoose);
}
vec3 stoneColor = mix(vec3(.17, .152, .128), vec3(.36, .325, .275), stones.y) * (.8 + .4 * grain.a);
float straws = smoothstep(.60, .74, fine.g) * (1. - trodden) * closeUp;
dirt = mix(dirt, meadowColor(p) * (.55 + .8 * grain.a), straws * .55);
color = mix(color, dirt, bare * .92);

// 路：兩道車轍，中間長草
float roadHalf = mix(mix(2.35, 1.6, smoothstep(.3, .7, wood)), .82, footpath);
float toCentre = abs(near.g);
float edge = toCentre + ((fine.b - .5) * 1.5 + (grain.b - .5) * .7) * mix(1., .5, footpath);
float road = (1. - smoothstep(roadHalf - .6, roadHalf + .55, edge)) * inside;
float rut = 1. - smoothstep(.10, .52, abs(toCentre - .88 - (fine.r - .5) * .3));
rut *= 1. - footpath;
vec3 roadColor = dirt * (1.02 - .36 * rut) * (.86 + .28 * blotch.g);
roadColor = mix(roadColor, gravel * 1.05, smoothstep(.60, .72, grain.b) * .5);
float centreGrass = (1. - smoothstep(.08, .46, toCentre + (grain.b - .5) * .35)) * smoothstep(.40, .62, fine.g) * (1. - footpath);
color = mix(color, mix(roadColor, meadowColor(p) * .9, centreGrass * .8), road);
color = mix(color * (1. - .45 * stones.z), stoneColor, stones.x);

// 菜田的壟
if (surface.r > .02) {
  float across = dot(p - fieldFrame.xy, vec2(fieldFrame.w, -fieldFrame.z));
  float ridge = .5 + .5 * sin(across * 5.2);
  vec3 tilled = mix(vec3(.080, .050, .030), vec3(.245, .165, .100), ridge * .72 + grain.b * .28);
  color = mix(color, tilled, smoothstep(.15, .6, surface.r));
}

// 軟土、泥、溪岸
if (isPaved > .5 && surface.b > .02) { // 這一段路沒有軟土，這個通道拿來鋪石板：手鑿的石頭，大小、高低、磨損都不一樣
  float laid = smoothstep(.30, .62, surface.b + (fine.g - .5) * .30);
  float detail = 1. - smoothstep(16., 62., toEye);
  float walked = smoothstep(3.4, .8, toCentre + (fine.r - .5) * 1.6); // 走多的地方：磨亮、縫裡是沙；沒人走的地方長青苔
  vec3 warm = vec3(.372, .336, .280), cool = vec3(.290, .274, .246);
  vec3 flat_ = mix(cool, warm, smoothstep(.35, .65, blotch.g * .6 + fine.b * .4));
  vec3 slab = flat_, between = mix(vec3(.066, .080, .030), vec3(.170, .140, .100), walked);
  float joint = .18;
  if (detail > .01) {
    // 每一格一顆石頭，中心歪得多：有長的、有方的、有缺角的。橫著鋪，所以橫的比較長
    vec2 q = p + .10 * (blotch.rb - .5) + .05 * (fine.ra - .5);
    vec2 span = vec2(.47, .36), at = q / span, cellAt = floor(at), inCell = fract(at), nearest = vec2(0.), stoneId = vec2(0.);
    float first = 9., second = 9.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(i, j), id = cellAt + o;
      vec2 dice = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5);
      vec2 away = o + vec2(.5 * mod(id.y, 2.), 0.) + .5 + (dice - .5) * vec2(.62, .46) - inCell;
      float d = max(abs(away.x), abs(away.y)) * .55 + length(away) * .45 - .10 * (dice.x - .5); // 介於方和圓之間
      if (d < first) { second = first; first = d; nearest = away; stoneId = dice; } else second = min(second, d);
    }
    float rim = second - first;
    float width = mix(.050, .105, stoneId.y) * mix(1.25, .8, walked);
    joint = 1. - smoothstep(width * .45, width + .035, rim + (grain.b - .5) * .05);
    float tone = fract(stoneId.x * 7.7 + stoneId.y * 3.1);
    slab = flat_ * mix(.74, 1.30, tone) * mix(vec3(1.05, 1., .93), vec3(.95, 1., 1.05), stoneId.y);
    slab *= .72 + .42 * grain.b + .20 * (grain.a - .5);
    slab *= mix(.80, 1., smoothstep(0., .22, rim)); // 邊緣磨圓，轉下去的地方暗一點
    float isSunk = step(.955, stoneId.x) * (1. - walked * .6); // 少掉的幾塊，露出底下的土
    joint = max(joint, isSunk * .9);
    // 每一塊都歪一點點，邊緣往縫裡斜：斜光下才看得出是一塊一塊的石頭
    stoneTilt = ((stoneId - .5) * .30 - nearest * .55 * (1. - smoothstep(.02, .20, rim))) * detail * (1. - isSunk);
  }
  slab *= mix(.92, 1.20, walked);
  // 路肩石板上留住嵌縫的細砂，石面本身仍看得到。
  float dust = worn * smoothstep(2.4, 4., toCentre);
  slab = mix(slab, dirt * 1.22, dust * .54);
  between = mix(between, dirt * .86, dust * .85);
  slab = mix(slab * (1. - dust * .36 * stones.z), stoneColor, dust * stones.x);
  slab *= 1. - .16 * (1. - smoothstep(.12, .42, abs(toCentre - .85 - (fine.r - .5) * .4))); // 車輪壓過的兩道
  slab = mix(slab, vec3(.095, .115, .050), (1. - walked) * smoothstep(.52, .72, fine.g) * .55); // 青苔
  color = mix(color, mix(slab, between * (.7 + .6 * grain.a), joint * mix(.4, .92, detail)), laid);
  ${LEG_ID === 'valley-road' || LEG_ID === 'tower-road' ? squareStones : ''}
  ${LEG_ID === "outer-town" ? dye : ""}
}
vec3 softSoil = mix(vec3(.110, .070, .042), vec3(.290, .200, .125), grain.b * .6 + fine.b * .4);
if (isPaved < .5) color = mix(color, softSoil, smoothstep(.3, .75, surface.b * (.75 + .5 * fine.b)));
float mud = smoothstep(.22, .7, surface.g + (fine.b - .5) * .45);
color = mix(color, mix(vec3(.066, .044, .028), vec3(.150, .104, .066), fine.b), mud);
float bank = (1. - smoothstep(3.6, 6., abs(near.b) + (fine.b - .5) * 2.)) * inside;
color = mix(color, mix(vec3(.17, .135, .095), gravel, smoothstep(.45, .65, grain.b)), bank);

// 濕的地方：變暗、反一點天光
shine = max(polish, max(mud * .8, wetness * (.4 * road + .2) * smoothstep(.45, .7, blotch.g + .2 * mud)));
color *= 1. - .34 * wetness * (1. - .4 * wood);
// 水線外一圈吸飽水的深土。泥底仍看得見，天光在照明之後才疊。
float pool = 0.;
if (isPaved < .5 && retainedRain > .02) {
  float basin = max(rut * road, mud) * closeUp;
  float depth = basin + 2.3 * (blotch.g - .60) + .74 * (fine.g - .5) - .65 * (1. - retainedRain);
  float wetRim = smoothstep(.25, .62, depth) * basin * retainedRain;
  pool = smoothstep(.72, .8, depth) * smoothstep(.22, .48, basin) * retainedRain;
  color *= 1. - .28 * (retainedRain - wetness) * max(road, mud) - .58 * wetRim;
  shine = max(shine, max(wetRim, .72 * wetness * road));
  // 車轍是濕泥，路外林地才有貼地的葉片。位置扎在地面，不隨視角移動。
  float leafBed = smoothstep(.45, .65, wood) * (1. - smoothstep(.32, .68, road))
    * (1. - max(max(mud, bare), max(bank, pool))) * closeUp * retainedRain;
  color *= 1. - .22 * road * retainedRain * (1. - pool);
  if (leafBed > .01) {
    // 斜格加亂數偏心；原雜訊是連續的，直接拿來排葉片會像一排排苗。
    vec2 cell = mat2(.8, .6, -.6, .8) * p * 3.15;
    vec3 seed = fract(floor(cell).xyx * vec3(.1031, .1030, .0973));
    seed += dot(seed, seed.yxz + 33.33);
    vec3 pick = fract((seed.xxy + seed.yxx) * seed.zyx);
    vec2 local = fract(cell) - .5 + (pick.rg - .5) * .54;
    vec2 axis = normalize(pick.gb - vec2(.497));
    vec2 q = vec2(dot(local, axis), dot(local, vec2(axis.y, -axis.x)));
    float size = .052 + .059 * pick.b;
    float leaf = (1. - smoothstep(size * .55, size, abs(q.y) + 1.95 * q.x * q.x))
      * smoothstep(.29, .63, pick.g + fine.r - .52) * (1. - smoothstep(5., 14., toEye));
    float rib = 1. - smoothstep(.0, .03, abs(q.y));
    color = mix(color * (1. - .23 * leafBed), vec3(.24, .116, .031) * (.54 + pick.r + .5 * rib), leafBed * leaf);
    shine = mix(shine, .06 + .48 * leaf, leafBed);
  }
}
diffuseColor.rgb = mix(color, skyReflection, shine * (.035 + .125 * isPaved) * (1. - pool));
reliefStrength = closeUp * (1. - .9 * pool) * (1. - .6 * isPaved * smoothstep(.3, .6, surface.b)) * (.55 + .5 * max(bare, max(road, surface.r)));
reliefStrength = max(reliefStrength, craggy * .6);`;

// 林徑只有路肩接到一點天色。減少紅光，樹根與提燈附近不補光。
const moonEdge = /* glsl */ `
if (lampLight > .01 && toEye > 3. && toEye < 24.) {
  float rim = 1. - smoothstep(.12, .85, abs(toCentre - roadHalf));
  float reach = smoothstep(3., 6., toEye) * (1. - smoothstep(13., 24., toEye));
  float sky = lampLight * reach * rim * (.5 + fine.g) * (1. - wetness);
  outgoingLight += vec3(-min(outgoingLight.r, .007), .0018, .021) * min(1., sky);
}`;

const reflection = /* glsl */ `
${LEG_ID === 'west-wood' ? moonEdge : ''}
if (isPaved < .5 && shine > .01) {
  vec3 ray = normalize(vec3(p - vec2(cameraPosition.x, -cameraPosition.z), cameraPosition.y - near.r));
  float grazing = 1. - clamp(ray.z, 0., 1.);
  float wave = 0.;
  if (pool > .01) {
    for (int i = 0; i < 3; i++) {
      float age = clock - splashes[i].z;
      if (age < .72) {
        float front = distance(p, splashes[i].xy) - age * .84;
        wave += sin(front * 74.) * (1. - smoothstep(.01, .14, abs(front))) * (1. - age / .72);
      }
    }
    vec2 ripple = (fine.rg - .5) * .65 + (grain.rg - .5) * wetness * .2 + ray.xy * wave;
    vec2 reflected = p + ray.xy * min(24., 4.6 / max(ray.z, .16)) + ripple;
    float leaves = texture2D(canopyMap, (reflected - BOX_ORIGIN) / BOX_SIZE).r;
    vec3 mirror = skyReflection * vec3(.68, .83, .94) * (1. - .86 * smoothstep(.06, .6, leaves));
    float fresnel = pow(clamp(grazing + .28 * wave + .07 * (fine.r - .5), 0., 1.), 2.6);
    outgoingLight = mix(outgoingLight, mirror, pool * (.092 + .83 * fresnel));
    outgoingLight += skyReflection * pool * max(0., wave) * .19;
  }
  outgoingLight += skyReflection * (.11 * grazing * grazing * shine * (1. - pool));
}
#include <opaque_fragment>`;

// 用雜訊的坡度推歪法線，斜光下地面才有顆粒
const fragmentNormal = /* glsl */ `
#include <normal_fragment_begin>
if (reliefStrength > .01) {
  vec2 step1 = vec2(1. / 256., 0.);
  vec2 q = landPoint / 3.1;
  vec2 tilt = vec2(
    texture2D(noiseMap, q + step1.xy).b - texture2D(noiseMap, q - step1.xy).b,
    texture2D(noiseMap, q + step1.yx).b - texture2D(noiseMap, q - step1.yx).b);
  vec3 bent = vec3(-tilt.x, 0., tilt.y) * reliefStrength * 1.5;
  bent += vec3(stoneTilt.x, 0., -stoneTilt.y) * .4;
  normal = normalize(normal + (viewMatrix * vec4(bent, 0.)).xyz);
}`;

// 手機檔的影子裡只有天光，背光的土粒會變成一點一點的藍紫色。泥土接到的天光去掉一些藍；夜裡照舊
const NEUTRAL_SOIL = /* glsl */ `
vec3 skyOnSoil = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.012));
float plainSky = dot(skyOnSoil, vec3(.36, .5, .14));
reflectedLight.indirectDiffuse = diffuseColor.rgb * mix(skyOnSoil, plainSky * vec3(1.08, 1., .88), .85 * max(road, bare) * (1. - lampLight));`;

function createGroundMaterial(cells, uniforms, isPhone) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  return patchMaterial(material, uniforms, isPhone ? 'wilds-ground-phone' : 'wilds-ground', shader => {
    shader.vertexShader = `varying vec3 vNormalWorld;\n${vertexHead}\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', `${vertexNormal(cells)}\nvNormalWorld = objectNormal;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(p.x, landHeight(p), -p.y);\nlandUp = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vNormalWorld;\n${fragmentHead}\n${DISTANT_SHADE_GLSL}\n${LOW_SUN_GLSL}\nvoid main() {`)
      .replace('#include <lights_fragment_end>', `${APPLY_SHADE_GLSL}
${isPhone ? NEUTRAL_SOIL : ''}
float turfed = (1. - road) * (1. - bare) * (1. - mud) * (1. - bank) * (1. - smoothstep(.2, .6, wood)); // 長著草的地方跟草一起亮
reflectedLight.directDiffuse += uprightLight(reflectedLight.directDiffuse, diffuseColor.rgb, uprightGain(vViewPosition) * .8 * turfed);`)
      .replace('#include <map_fragment>', fragmentColor)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., .55, clamp(shine, 0., 1.));')
      .replace('#include <opaque_fragment>', reflection)
      .replace('#include <normal_fragment_begin>', fragmentNormal);
  });
}

export function createGround(scene, quality, uniforms) {
  const { cellsPerTile, finestCell, rangeInTiles = RANGE_IN_TILES } = quality.ground;
  const finestTile = finestCell * cellsPerTile;
  const geometry = createTileGeometry(cellsPerTile);
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(4 * MAX_TILES), 4);
  tiles.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('tile', tiles);

  const mesh = new THREE.Mesh(geometry, createGroundMaterial(cellsPerTile, uniforms, quality.name === 'phone'));
  mesh.name = 'ground';
  mesh.frustumCulled = false;
  mesh.receiveShadow = Boolean(quality.shadows);
  scene.add(mesh);

  const bounds = new THREE.Box3();
  const rangeOf = level => finestTile * 2 ** level * rangeInTiles;
  let count = 0;

  function isVisible(x, y, size, level, frustum) {
    const nearestX = Math.max(0, Math.abs(x + size / 2) - size / 2);
    const nearestY = Math.max(0, Math.abs(y + size / 2) - size / 2);
    if (Math.hypot(nearestX, nearestY) > FLOOR_RADIUS) return false;
    bounds.min.set(x, -25, -y - size);
    bounds.max.set(x + size, 240, -y);
    if (level < 3) {
      // 看九個點的高低，懸崖邊的方塊才不會被誤判成看不見
      let low = Infinity;
      let high = -Infinity;
      for (let i = 0; i < 9; i++) {
        const height = groundHeight(x + (size * (i % 3)) / 2, y + (size * Math.floor(i / 3)) / 2);
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
      const margin = 5 + size * 0.15;
      bounds.min.y = low - margin;
      bounds.max.y = high + margin;
    }
    return frustum.intersectsBox(bounds);
  }

  // 近的方塊再切成四塊，直到夠細
  function pick(x, y, level, eye, frustum) {
    const size = finestTile * 2 ** level;
    if (!isVisible(x, y, size, level, frustum)) return;
    const nearestX = Math.max(x, Math.min(x + size, eye.x));
    const nearestY = Math.max(y, Math.min(y + size, eye.y));
    const distance = Math.hypot(nearestX - eye.x, nearestY - eye.y);
    if (level > 0 && distance < rangeOf(level - 1)) {
      const half = size / 2;
      pick(x, y, level - 1, eye, frustum);
      pick(x + half, y, level - 1, eye, frustum);
      pick(x, y + half, level - 1, eye, frustum);
      pick(x + half, y + half, level - 1, eye, frustum);
    } else if (count < MAX_TILES) {
      tiles.setXYZW(count, x, y, size, rangeOf(level));
      count++;
    }
  }

  return {
    mesh,
    update(eye, frustum) {
      count = 0;
      const coarsest = finestTile * 2 ** (LEVELS - 1);
      const first = Math.floor(-FLOOR_RADIUS / coarsest);
      for (let j = first; j * coarsest < FLOOR_RADIUS; j++) {
        for (let i = first; i * coarsest < FLOOR_RADIUS; i++) {
          pick(i * coarsest, j * coarsest, LEVELS - 1, eye, frustum);
        }
      }
      geometry.instanceCount = count;
      tiles.needsUpdate = true;
    },
  };
}
