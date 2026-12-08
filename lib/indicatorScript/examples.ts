// نمونه‌اسکریپت‌های آماده برای ویرایشگر. هر کدوم باید پارس و اجرا بشه (تست دارن).
export type ExampleScript = { id: string; name: { fa: string; en: string }; source: string };

export const EXAMPLE_SCRIPTS: ExampleScript[] = [
  {
    id: "ma-cross",
    name: { fa: "تقاطع دو میانگین", en: "Moving average cross" },
    source: `indicator("MA Cross", overlay=true)
fastLen = input("Fast", 9, 1, 200)
slowLen = input("Slow", 21, 2, 400)
fast = ema(close, fastLen)
slow = ema(close, slowLen)
plot(fast, "Fast", color="#22c55e")
plot(slow, "Slow", color="#ef4444")
plotshape(crossover(fast, slow), "Buy", location="below", color="green")
plotshape(crossunder(fast, slow), "Sell", location="above", color="red")
`,
  },
  {
    id: "rsi-levels",
    name: { fa: "آر.اس.آی با خط‌های 30 و 70", en: "RSI with 30/70 levels" },
    source: `indicator("RSI", overlay=false)
len = input("Length", 14, 2, 100)
r = rsi(close, len)
plot(r, "RSI", color="#a855f7")
hline(70, "Overbought")
hline(30, "Oversold")
plotshape(crossunder(r, 30), "Oversold", location="below", color="green")
`,
  },
  {
    id: "macd-hist",
    name: { fa: "مکدی با هیستوگرام", en: "MACD with histogram" },
    source: `indicator("MACD", overlay=false)
fastLen = input("Fast", 12, 1, 100)
slowLen = input("Slow", 26, 2, 200)
sigLen = input("Signal", 9, 1, 100)
[line, sig, hist] = macd(close, fastLen, slowLen, sigLen)
plot(hist, "Histogram", color="#3b82f6", style="histogram")
plot(line, "MACD", color="#22c55e")
plot(sig, "Signal", color="#f97316")
hline(0, "Zero")
`,
  },
  {
    id: "bb-squeeze",
    name: { fa: "باند بولینگر و فشردگی", en: "Bollinger bands and squeeze" },
    source: `indicator("BB Squeeze", overlay=true)
len = input("Length", 20, 2, 200)
mult = input("Mult", 2, 0.5, 5)
[basis, upper, lower] = bb(close, len, mult)
width = (upper - lower) / basis
tight = width < lowest(width, 50) * 1.1
plot(basis, "Basis", color="#9ca3af")
plot(upper, "Upper", color="#3b82f6")
plot(lower, "Lower", color="#3b82f6")
plotshape(tight, "Squeeze", location="above", color="yellow")
`,
  },
  {
    id: "trend-counter",
    name: { fa: "شمارنده‌ی کندل‌های صعودی پشت‌هم", en: "Consecutive up bars counter" },
    source: `indicator("Up streak", overlay=false)
var streak = 0
if close > close[1] {
  streak := streak + 1
} else {
  streak := 0
}
avgRange = 0.0
for k = 0 to 4 {
  avgRange := avgRange + nz(high[k] - low[k])
}
plot(streak, "Streak", color="#22c55e", style="histogram")
plot(avgRange / 5, "Avg range 5", color="#f97316")
`,
  },
];
