// زنگ ملایم پایان با WebAudio (بدون فایل صوتی). باید یک بار با کلیک کاربر آماده بشه (primeAudio).
let ctx: AudioContext | null = null;

export function primeAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* ignore */ }
}

export function playChime() {
  try {
    primeAudio();
    if (!ctx) return;
    const c = ctx, t0 = c.currentTime + 0.02;
    [[659.25, 0], [880, 0.28], [1318.5, 0.58]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + d + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.3);
      o.connect(g).connect(c.destination);
      o.start(t0 + d); o.stop(t0 + d + 1.4);
    });
  } catch { /* ignore */ }
}
