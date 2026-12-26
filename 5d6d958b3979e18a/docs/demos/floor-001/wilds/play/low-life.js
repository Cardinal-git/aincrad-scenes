// 第一次血低於一半：一行字提一下藥水，藥水鈕亮一下。喝過就永遠不說；沒喝，下次血少再說一次，最多兩次。
// 句子是 Cardinal 寫的（ANSWERS_138-143.md「回 #141」），照她的字。說過幾次、喝過沒有記在 learned.js。
const LOW = 50; // 幾 %
const DRANK = 'drank';
const TOLD = ['low', 'low2']; // 第一次、第二次說過了
export const LINE = key => `血少了。退開兩步，喝一瓶。（${key}）`;

export class LowLife {
  // key：怎麼喝；canKeep()：記得住說過沒有。舊的外殼記不住，就不說，不要每次進來都說
  constructor({ player, potion, learned, key, canKeep, say, isTalking }) {
    Object.assign(this, { player, potion, learned, key, canKeep, say, isTalking });
    this.isDue = false; // 血剛掉到一半以下，還沒說
    this.wasLow = player.life < LOW;
  }

  drank() {
    this.learned.add(DRANK);
  }

  update() {
    const { player, potion, learned } = this;
    const isLow = player.life < LOW;
    if (isLow !== this.wasLow) this.isDue = this.wasLow = isLow;
    if (!this.isDue || player.isDown || player.isDrinking || player.seat || player.inTown || !potion.left || !this.canKeep() || this.isTalking()) return;
    this.isDue = false;
    const code = learned.has(DRANK) ? null : TOLD.find(one => !learned.has(one));
    if (!code) return;
    learned.add(code);
    this.say(LINE(this.key));
  }
}
