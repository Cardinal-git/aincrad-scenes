// 樹的體型：同一個模型拉寬、拉高，遠遠看過去就是不同的樹。
// wide：樹冠多寬；trunk：樹幹那一段多高；crown：樹冠那一段多高；tint：葉色再偏一點
export const TREE_FORMS = {
  oak: [
    { wide: 1, trunk: 1, crown: 1, tint: [1, 1, 1] }, // 圓的
    { wide: 0.56, trunk: 0.9, crown: 1.44, tint: [1.12, 1.06, 0.8] }, // 瘦高，像水邊的白楊
    { wide: 1.27, trunk: 1.12, crown: 0.7, tint: [1.02, 0.94, 0.86] }, // 撐開的傘
    { wide: 0.92, trunk: 1.5, crown: 1.02, tint: [0.86, 0.94, 1.02] }, // 樹幹很高的老樹
  ],
  fir: [
    { wide: 1, trunk: 1, crown: 1, tint: [1, 1, 1] },
    { wide: 0.7, trunk: 1.18, crown: 1.18, tint: [0.9, 0.98, 1.08] }, // 尖塔
    { wide: 1.24, trunk: 0.84, crown: 0.84, tint: [1.06, 1, 0.86] }, // 矮胖
  ],
  shrub: [{ wide: 1, trunk: 1, crown: 1, tint: [1, 1, 1] }],
};
export const TRUNK_TOP = 3.5; // 模型裡樹幹到多高，見 view/tree-models.js
export const formOf = ({ kind, form = 0 }) => TREE_FORMS[kind][form];
