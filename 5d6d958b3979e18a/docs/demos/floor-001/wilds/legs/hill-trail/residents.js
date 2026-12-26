// 森丘這一段的人。跟 floors/floor-001/areas/w08-whisper-hills/ 的人物卡同一份作息。
import { pointOnRoad } from '../../terrain/land.js';
import { CARRIER } from './carrier-plan.js';
import { LISTENS_AT, atHut } from './plan.js';

const onRoad = (along, right, turn = 0) => {
  const p = pointOnRoad(along, right);
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + turn };
};

export const RESIDENTS = [
  {
    id: 'vera',
    name: '薇拉',
    look: 'vera',
    opens: true,
    reach: 3.2,
    // 走在路上的時候，位置由 carrier.js 每格更新
    plan: [
      { from: 6.5, at: CARRIER, pose: 'stand' },
      { from: 12.4, at: { ...onRoad(9, 5.2, Math.PI / 2) }, pose: 'eat', brings: 'stump' },
      { from: 13.4, at: { ...onRoad(12.6, 4.6, -0.9) }, pose: 'tie' },
      { from: 14, at: CARRIER, pose: 'stand' },
    ],
    lines: {
      first: '往上走？桶裡拿一支。到了那邊插著就好，我會背回來。',
      then: [
        '大家都只往一頭走。所以那邊的桶永遠滿出來，這邊的永遠剩三支。',
        '一趟十二支。早上背過來，下午空手回去。空手比較累，不知道為什麼。',
        '我不用枴杖。背著十二支還拄一支，像什麼樣子。',
        '走這條路的人，都不太想跟人說話。所以我也只說一句。……剛剛那句不算。',
      ],
      rain: ['下雨的時候石階中間不要踩。踩兩邊。青苔比較老實。'],
      evening: ['天黑前要過山口。不是怕什麼，是那兩塊石頭上的，晚上會換班。'],
      after: {
        'stick-back': '你往回帶了一支？……（她把背上那捆解開，重新綁了一次。）十一支。原來是這種感覺。',
        'signs-back': '你跟牠們比了手勢？我比了八年，都是舉左手先。牠們今天有回你嗎？',
        kindling: '小屋多了一根柴，劈得歪歪的。是你吧。歪的比較好燒。',
      },
    },
  },
  {
    id: 'yuzuki',
    name: '柚木',
    look: 'yuzuki',
    plan: [
      { from: 5.2, at: LISTENS_AT, pose: 'sew' },
      { from: 8.4, at: null },
      { from: 19.5, at: { ...atHut(3.1, -1.3), heading: atHut(3.1).heading }, pose: 'sit', brings: 'stump' },
      { from: 22.5, at: null },
    ],
    lines: {
      first: '……等一下。它還沒說完。（她把鉛筆停在紙上，等風過去。）好了。',
      then: [
        '早上它講得比較慢。中午會一直插嘴。',
        '聽不懂。我也沒有要聽懂。記下來就好了。',
        '不用問我還好嗎。城裡每個人看到我都問一次，一天要好二十幾次。',
        '這裡沒有人。有的話，也是跟我一樣不想講話的人。我們會點頭。',
      ],
      night: ['裡面有床。我明天早上才走，你要睡就睡，不用跟我說晚安。'],
      after: {
        listened: '你也聽到了？……不要告訴我是什麼。我的先寫我的，你的寫你的。',
        note: '本子上那行是你寫的。我回了。回在下面，字很小。',
      },
    },
  },
];
