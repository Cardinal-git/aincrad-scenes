// 舊書籤裡的名稱。有幾件小事改過名，因為兩段路用了同一個字；從書籤回來的人不必重做。
// leg：在哪一段路做的；who：做這件事一定認識的人。舊名稱分不出是哪一件時，先看人在哪一段，再看認識誰
const RENAMED = [
  { was: 'water', now: 'under-water', leg: 'barrens', who: 'nilo' },
  { was: 'water', now: 'seedbed', leg: 'west-wood', who: 'tilda' },
  { was: 'half', now: 'half-stone', leg: 'marsh' },
  { was: 'half', now: 'half-egg', leg: 'river-road', who: 'edmund' },
  { was: 'rope', now: 'road-rope', leg: 'east-road', who: 'makabe' },
  { was: 'rope', now: 'held-rope', leg: 'rim-road', who: 'takanashi' },
  { was: 'rope', now: 'ropewalk', leg: 'river-road', who: 'akutsu' },
  { was: 'bloom', now: 'pear-bloom', leg: 'east-road' }, // 另一件叫 bloom 的要十二月三十日夜裡才做得到，改名以前沒有人做過
  { was: 'ride', now: 'cart-ride', leg: 'outer-town', who: 'jost' },
  { was: 'ride', now: 'donkey-ride', leg: 'valley-road', who: 'milo' },
];

// did、met：網址裡做過的事、認識的人。回傳換成新名稱的 did
export function withNewNames(did, met, leg) {
  return did.flatMap(deed => {
    const all = RENAMED.filter(({ was }) => was === deed);
    if (!all.length) return [deed];
    const here = all.filter(one => one.leg === leg);
    const known = all.filter(({ who }) => met.includes(who));
    const found = here.length ? here : known.length ? known : all.length === 1 || all.some(({ who }) => !who) ? all.filter(({ who }) => !who) : [];
    return found.map(({ now }) => now);
  });
}
