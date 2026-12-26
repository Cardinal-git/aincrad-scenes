// 坐著的時候骨盆多高、兩隻腳在哪。座位多高由家具決定，身體去對它：
// 剛好就踩著地，太高腳就懸著晃，太低膝蓋就抬高，沒有椅子就盤腿坐在地上。
export const SEATED = new Set(['sit', 'sew', 'whet', 'sittakes', 'sitholdhide', 'sitfeelhide', 'eat', 'mend', 'drive', 'write', 'jot', 'sitgreet', 'situncork', 'sitdrink', 'fireside']);
const SEAT_TO_HIP = 0.1; // 座面到髖關節
const GROUND_TO_HIP = 0.12;

// 髖關節該在多高（身體自己的公尺，從腳底算）
export const hipOver = seat => (seat.isGround ? GROUND_TO_HIP : seat.up + SEAT_TO_HIP);

// 騎在牲口背上是 isAstride。
// 一隻腳的踝在哪、膝蓋往哪邊彎。hip 髖關節多高；thigh、shin 腿長；ankle 踝離鞋底多高；groundAt(z) 前面那一點的地多高
export function sittingLeg(seat, { sign, hip, thigh, shin, ankle, x, time, groundAt }) {
  if (seat.isGround) {
    const isFront = sign > 0;
    return { foot: [-sign * 0.1, ankle * 0.8, isFront ? 0.33 : 0.2], knee: [sign, 0.28, 0.25] };
  }
  if (seat.isAstride) return { foot: [sign * 0.27, hip - (thigh + shin) * 0.8, 0.14], knee: [sign * 0.7, 0.2, 1], hangs: true };
  const ahead = thigh * 0.94 + (sign > 0 ? 0.035 : -0.01);
  const ground = (seat.footing ?? groundAt(ahead)) + ankle;
  // 椅子高一點，大腿就往下斜一點，腳還是踩得到；斜到二十七度還搆不到，才讓腳懸著
  const slant = hip - ground - shin;
  if (slant > thigh * 0.45) {
    const swing = 0.045 * Math.sin(time * 1.25 + sign);
    return { foot: [x, hip - shin * 0.985 - thigh * 0.08, ahead + 0.04 + swing], knee: [0, 1, 0.5], hangs: true };
  }
  const reach = slant > 0 ? Math.sqrt(thigh ** 2 - slant ** 2) * 0.97 : ahead;
  return { foot: [x, ground, Math.min(ahead, reach)], knee: [0, 1, 0.5] };
}
