// 走到每個停點時，畫面上的那一句話。
// 那個地點沒有動物時說的話
export const PLACE_LINES = {
  gate: '石頭上並排放著兩個碗，左邊的裡面有石子。',
  field: '欄杆倒了一段。土裡的蹄印往前去。',
  herd: '草被壓平一大片，牠們剛離開。',
  worm: '土是軟的。繞著走。',
  bridge: '一次只過得去一個人。',
  milestone: '石頭上刻著七道橫線。往右看，缺口裡第一次看見塔。',
  bees: '枯樹裡嗡嗡響。',
  wallow: '泥還是溫的。',
  wolf: '窩是空的。前面散著啃過的骨頭，爪印往路上來。',
  kiln: '一直冒著煙。火不能熄。',
  fork: '有三道刀痕的樹，才是往村子的路。',
  horunka: '到了。',
};

// 動物在場時，改說作息表裡的 say
export const WHO_IS_THERE = {
  field: [['boars', 'field']],
  herd: [['boars', 'herd-meadow']],
  worm: [['worms', 'worm']],
  bridge: [['boars', 'log-bridge']],
  bees: [['wasps', 'bee-tree']],
  wallow: [['boars', 'wallow'], ['sow', 'wallow']],
  wolf: [['wolves', 'wolf-crest'], ['wolves', 'wolf-den']],
};
