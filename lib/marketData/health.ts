// حافظه‌ی کوتاه‌مدت «این ارائه‌دهنده/نماد الان جواب نمی‌ده» تا هر درخواست دوباره منبع خراب رو امتحان نکنه.
// خالص (زمان تزریق‌پذیر) و با سقف اندازه.
const MAX = 500;

export class DownTracker {
  private map = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}
  markDown(key: string, ms: number): void {
    this.map.delete(key);
    this.map.set(key, this.now() + ms);
    while (this.map.size > MAX) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }
  isDown(key: string): boolean {
    const exp = this.map.get(key);
    if (exp === undefined) return false;
    if (exp <= this.now()) { this.map.delete(key); return false; }
    return true;
  }
  clear(): void { this.map.clear(); }
}

export const providerHealth = new DownTracker();
