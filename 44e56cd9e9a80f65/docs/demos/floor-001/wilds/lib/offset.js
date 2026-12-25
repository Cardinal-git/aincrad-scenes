// 從某個地點（有前進方向 tx、ty）往右 right、往前 forward 公尺的地方
export function offsetFrom(spot, right, forward) {
  return { x: spot.x + right * spot.ty + forward * spot.tx, y: spot.y - right * spot.tx + forward * spot.ty };
}
