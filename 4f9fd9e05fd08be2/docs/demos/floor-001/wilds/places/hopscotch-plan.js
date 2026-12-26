// 跳格子：每條巷子、每個村子的孩子都畫同一種五格。順序是一、三、二、五，再回四，邊跳邊念。
// 沼地的踏石照同一個順序踩就不會沉；第四格和第一塊、第四塊石頭刻著同一個小記號。只有數字，不引用 three.js。
export const HOPSCOTCH = [
  { number: 1, forward: 0, side: 0 },
  { number: 2, forward: 1, side: -1 },
  { number: 3, forward: 1, side: 1 },
  { number: 4, forward: 2, side: -1 },
  { number: 5, forward: 2, side: 1 },
];
export const HOP_ORDER = [1, 3, 2, 5, 4];
