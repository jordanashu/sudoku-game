let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak: number = 0.08,
) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
  } catch {
    // Audio playback is optional enhancement
  }
}

export function playPlaceSound() {
  playTone(520, 90, 'sine', 0.06);
}

export function playErrorSound() {
  playTone(210, 180, 'triangle', 0.08);
}

export function playWarningSound() {
  playTone(660, 140, 'sine', 0.06);
  setTimeout(() => playTone(660, 140, 'sine', 0.06), 190);
}

export function playVictorySound() {
  playTone(523.25, 140, 'sine', 0.08);
  setTimeout(() => playTone(659.25, 140, 'sine', 0.08), 110);
  setTimeout(() => playTone(783.99, 260, 'sine', 0.09), 220);
}
