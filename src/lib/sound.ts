export interface SoundSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  volume: number; // 0..1
}

export type TimerSoundCue = '2m' | '1m' | 'tick10' | 'game_over' | null;

export const SOUND_SETTINGS_KEY = 'sudoku_sound_settings_v1';

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  sfxEnabled: true,
  musicEnabled: false, // Gentle optional music; off by default for school classrooms
  volume: 0.7,
};

const SOUND_EVENT_NAME = 'sudoku-sound-settings-change';

/** Safely clamp and validate sound preferences loaded from storage or user input */
export function normalizeSoundSettings(raw: unknown): SoundSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SOUND_SETTINGS };
  }
  const obj = raw as Partial<Record<keyof SoundSettings, unknown>>;
  const sfxEnabled =
    typeof obj.sfxEnabled === 'boolean' ? obj.sfxEnabled : DEFAULT_SOUND_SETTINGS.sfxEnabled;
  const musicEnabled =
    typeof obj.musicEnabled === 'boolean' ? obj.musicEnabled : DEFAULT_SOUND_SETTINGS.musicEnabled;
  const rawVol = typeof obj.volume === 'number' && Number.isFinite(obj.volume)
    ? obj.volume
    : DEFAULT_SOUND_SETTINGS.volume;
  const volume = Math.min(1, Math.max(0, Math.round(rawVol * 100) / 100));
  return { sfxEnabled, musicEnabled, volume };
}

/** Deterministic timer cue resolver so each alert fires exactly once per threshold */
export function getTimerSoundCue(prevSec: number | null, nextSec: number): TimerSoundCue {
  if (!Number.isFinite(nextSec)) return null;
  const next = Math.max(0, Math.ceil(nextSec));
  if (prevSec === null) return null;
  const prev = Math.max(0, Math.ceil(prevSec));
  if (next >= prev) return null;

  if (prev > 0 && next === 0) return 'game_over';
  if (prev > 120 && next <= 120 && next > 60) return '2m';
  if (prev > 60 && next <= 60 && next > 10) return '1m';
  if (next >= 1 && next <= 10 && next < prev) return 'tick10';
  return null;
}

/** Simple cooldown guard preventing overlapping or repeated spam sounds */
export function shouldSuppressSound(lastPlayedMs: number, nowMs: number, cooldownMs: number): boolean {
  if (cooldownMs <= 0) return false;
  return nowMs - lastPlayedMs < cooldownMs;
}

/** Check whether a newly placed valid digit completed its row or column */
export function didCompleteRowOrCol(
  boardState: number[],
  cellIndex: number,
  invalidIndices: number[] = [],
): boolean {
  if (cellIndex < 0 || cellIndex >= 81) return false;
  const invalidSet = new Set(invalidIndices);
  const row = Math.floor(cellIndex / 9);
  const col = cellIndex % 9;

  const isValidSet = (indices: number[]): boolean => {
    const seen = new Set<number>();
    for (const idx of indices) {
      const val = boardState[idx] ?? 0;
      if (val < 1 || val > 9 || invalidSet.has(idx) || seen.has(val)) return false;
      seen.add(val);
    }
    return seen.size === 9;
  };

  const rowIndices = Array.from({ length: 9 }, (_, c) => row * 9 + c);
  const colIndices = Array.from({ length: 9 }, (_, r) => r * 9 + col);
  return isValidSet(rowIndices) || isValidSet(colIndices);
}

export function loadSoundSettings(): SoundSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SOUND_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SOUND_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SOUND_SETTINGS };
    return normalizeSoundSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SOUND_SETTINGS };
  }
}

export function saveSoundSettings(settings: SoundSettings): SoundSettings {
  const normalized = normalizeSoundSettings(settings);
  if (typeof window === 'undefined') return normalized;
  try {
    window.localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(SOUND_EVENT_NAME, { detail: normalized }));
  } catch {
    // Storage quota or privacy mode should never interrupt gameplay
  }
  return normalized;
}

export function subscribeSoundSettings(onChange: (settings: SoundSettings) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<SoundSettings>).detail;
    onChange(normalizeSoundSettings(detail));
  };
  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === SOUND_SETTINGS_KEY) {
      onChange(loadSoundSettings());
    }
  };
  window.addEventListener(SOUND_EVENT_NAME, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(SOUND_EVENT_NAME, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

// --- Lightweight Web Audio API Synthesizer Engine ---

let audioCtx: AudioContext | null = null;
let unlockBound = false;
let userGestureSeen = false;
let sfxMasterGain: GainNode | null = null;
let musicMasterGain: GainNode | null = null;

// Cooldown timestamps per sound category to eliminate overlapping spam
const lastPlayedMap = new Map<string, number>();

// Track scheduled timer audio timeouts & nodes so they stop IMMEDIATELY on game end
const timerTimeoutIds = new Set<number>();
const activeTimerOscs = new Set<OscillatorNode>();

// Optional gentle ambient background music scheduler state
let musicActive = false;
let musicWanted = false;
let musicIntervalId: number | null = null;
let musicStep = 0;
let musicVisibilityBound = false;

function getCtx(allowCreate = true): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx && (!allowCreate || !userGestureSeen)) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    sfxMasterGain = audioCtx.createGain();
    sfxMasterGain.gain.value = loadSoundSettings().volume;
    sfxMasterGain.connect(audioCtx.destination);

    musicMasterGain = audioCtx.createGain();
    musicMasterGain.gain.value = loadSoundSettings().volume * 0.22;
    musicMasterGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

function resumeCtxIfAllowed(ctx: AudioContext) {
  if (ctx.state === 'suspended' && userGestureSeen) {
    void ctx.resume().catch(() => {
      // Autoplay blocked until next user gesture — harmless
    });
  }
}

/** Attach one-time gesture listeners so Web Audio unlocks seamlessly on first interaction */
export function bindAudioUnlock() {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    userGestureSeen = true;
    const ctx = getCtx(true);
    if (ctx) resumeCtxIfAllowed(ctx);
    if (musicWanted) {
      updateMusicGain();
      startMusicLoop();
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockBound = false;
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

function updateMusicGain() {
  const ctx = getCtx(false);
  if (!ctx || !musicMasterGain) return;
  const settings = loadSoundSettings();
  const target = settings.musicEnabled ? Math.max(0.0001, settings.volume * 0.22) : 0.0001;
  musicMasterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

function syncSfxGain(volume: number) {
  const ctx = getCtx();
  if (!ctx || !sfxMasterGain) return;
  sfxMasterGain.gain.setTargetAtTime(Math.max(0.0001, volume), ctx.currentTime, 0.03);
}

function canPlayCategory(category: string, cooldownMs: number): boolean {
  const settings = loadSoundSettings();
  if (!settings.sfxEnabled || settings.volume <= 0.001) return false;
  const now = performance.now();
  const prev = lastPlayedMap.get(category) ?? -Infinity;
  if (shouldSuppressSound(prev, now, cooldownMs)) return false;
  lastPlayedMap.set(category, now);
  return true;
}

interface NoteOptions {
  freq: number;
  endFreq?: number;
  delaySec?: number;
  durationSec: number;
  type?: OscillatorType;
  gainPeak?: number;
  filterHz?: number;
  isTimer?: boolean;
  isMusic?: boolean;
}

function scheduleNote(opts: NoteOptions) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    resumeCtxIfAllowed(ctx);
    if (ctx.state === 'suspended') return;

    const settings = loadSoundSettings();
    const targetBus = opts.isMusic ? musicMasterGain : sfxMasterGain;
    if (!targetBus) return;
    if (!opts.isMusic) syncSfxGain(settings.volume);

    const startAt = ctx.currentTime + (opts.delaySec ?? 0);
    const stopAt = startAt + opts.durationSec + 0.04;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, startAt);
    if (opts.endFreq && opts.endFreq !== opts.freq) {
      osc.frequency.exponentialRampToValueAtTime(opts.endFreq, startAt + opts.durationSec);
    }

    const peak = Math.max(0.0002, opts.gainPeak ?? 0.14);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.018, opts.durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.durationSec);

    if (opts.filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = opts.filterHz;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(targetBus);

    if (opts.isTimer) {
      activeTimerOscs.add(osc);
      osc.onended = () => {
        activeTimerOscs.delete(osc);
      };
    }

    osc.start(startAt);
    osc.stop(stopAt);
  } catch {
    // Audio is always non-blocking enhancement
  }
}

function scheduleTimerTimeout(fn: () => void, ms: number) {
  const id = window.setTimeout(() => {
    timerTimeoutIds.delete(id);
    fn();
  }, ms);
  timerTimeoutIds.add(id);
}

/** Immediately cancel every scheduled or active timer alert sound */
export function stopAllTimerSounds() {
  timerTimeoutIds.forEach((id) => window.clearTimeout(id));
  timerTimeoutIds.clear();
  activeTimerOscs.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Oscillator already ended
    }
  });
  activeTimerOscs.clear();
}

// --- Public Gameplay Sound Effects ---

/** Cheerful, pleasant chime for a correct digit entry */
export function playCorrectSound() {
  if (!canPlayCategory('correct', 70)) return;
  scheduleNote({ freq: 523.25, durationSec: 0.14, type: 'sine', gainPeak: 0.15 }); // C5
  scheduleNote({ freq: 659.25, delaySec: 0.065, durationSec: 0.19, type: 'triangle', gainPeak: 0.1, filterHz: 2400 }); // E5
}

/** Legacy alias preserved for clean imports */
export function playPlaceSound() {
  playCorrectSound();
}

/** Special joyful ascending chime when an entire row or column is validly completed */
export function playLineCompleteSound() {
  if (!canPlayCategory('line_clear', 220)) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, i) => {
    scheduleNote({
      freq,
      delaySec: i * 0.068,
      durationSec: i === notes.length - 1 ? 0.34 : 0.18,
      type: 'sine',
      gainPeak: i === notes.length - 1 ? 0.16 : 0.13,
    });
  });
  // Soft sparkle overtone
  scheduleNote({
    freq: 1318.5,
    delaySec: 0.24,
    durationSec: 0.32,
    type: 'sine',
    gainPeak: 0.06,
  });
}

/** Unique uplifting celebration fanfare when the entire Sudoku puzzle is solved */
export function playVictorySound() {
  stopAllTimerSounds();
  if (!canPlayCategory('victory', 800)) return;
  const melody = [
    { freq: 523.25, t: 0.0, d: 0.18 }, // C5
    { freq: 659.25, t: 0.1, d: 0.18 }, // E5
    { freq: 783.99, t: 0.2, d: 0.2 }, // G5
    { freq: 1046.5, t: 0.32, d: 0.56 }, // C6
  ];
  melody.forEach((n) => {
    scheduleNote({ freq: n.freq, delaySec: n.t, durationSec: n.d, type: 'sine', gainPeak: 0.16 });
  });
  // Gentle harmonic chord shimmer
  [523.25, 659.25, 783.99].forEach((freq) => {
    scheduleNote({
      freq,
      delaySec: 0.34,
      durationSec: 0.62,
      type: 'triangle',
      gainPeak: 0.055,
      filterHz: 1800,
    });
  });
  scheduleNote({ freq: 1567.98, delaySec: 0.44, durationSec: 0.42, type: 'sine', gainPeak: 0.05 });
}

/** Short, soft, funny/disappointed boop for an incorrect entry (school-friendly, never harsh) */
export function playErrorSound() {
  if (!canPlayCategory('error', 180)) return;
  scheduleNote({
    freq: 330,
    endFreq: 277.18,
    durationSec: 0.12,
    type: 'triangle',
    gainPeak: 0.12,
    filterHz: 950,
  });
  scheduleNote({
    freq: 261.63,
    endFreq: 207.65,
    delaySec: 0.105,
    durationSec: 0.17,
    type: 'triangle',
    gainPeak: 0.11,
    filterHz: 850,
  });
}

/** Gentle reminder chime when 2 minutes remain */
export function playWarning2mSound() {
  if (!canPlayCategory('warn2m', 5000)) return;
  scheduleNote({ freq: 587.33, durationSec: 0.16, type: 'sine', gainPeak: 0.11, isTimer: true }); // D5
  scheduleTimerTimeout(() => {
    scheduleNote({ freq: 783.99, durationSec: 0.24, type: 'sine', gainPeak: 0.12, isTimer: true }); // G5
  }, 145);
}

/** Clearer warm alert chime when 1 minute remains */
export function playWarning1mSound() {
  if (!canPlayCategory('warn1m', 5000)) return;
  scheduleNote({ freq: 659.25, durationSec: 0.14, type: 'sine', gainPeak: 0.13, isTimer: true }); // E5
  scheduleTimerTimeout(() => {
    scheduleNote({ freq: 880, durationSec: 0.15, type: 'sine', gainPeak: 0.13, isTimer: true }); // A5
  }, 150);
  scheduleTimerTimeout(() => {
    scheduleNote({ freq: 659.25, durationSec: 0.24, type: 'sine', gainPeak: 0.11, isTimer: true }); // E5
  }, 310);
}

/** Legacy alias preserved for compatibility */
export function playWarningSound() {
  playWarning1mSound();
}

/** Subtle countdown tick played once per second during the final 10 seconds */
export function playCountdownTickSound(secondsLeft: number) {
  if (!canPlayCategory('tick10', 650)) return;
  const isFinalThree = secondsLeft <= 3;
  scheduleNote({
    freq: isFinalThree ? 880 : 698.46,
    durationSec: isFinalThree ? 0.095 : 0.065,
    type: 'sine',
    gainPeak: isFinalThree ? 0.12 : 0.075,
    isTimer: true,
  });
}

/** Soft, distinct descending game-over cadence when time expires */
export function playGameOverSound() {
  stopAllTimerSounds();
  if (!canPlayCategory('game_over', 1200)) return;
  const notes = [392.0, 349.23, 311.13, 261.63]; // G4 F4 Eb4 C4
  notes.forEach((freq, i) => {
    scheduleNote({
      freq,
      delaySec: i * 0.13,
      durationSec: i === notes.length - 1 ? 0.48 : 0.19,
      type: 'triangle',
      gainPeak: 0.12,
      filterHz: 1100,
    });
  });
}

/** Tiny pleasant preview chime when user turns Sound Effects ON */
export function playTogglePreviewSound() {
  if (!canPlayCategory('preview', 150)) return;
  scheduleNote({ freq: 587.33, durationSec: 0.11, type: 'sine', gainPeak: 0.12 });
  scheduleNote({ freq: 880, delaySec: 0.07, durationSec: 0.16, type: 'sine', gainPeak: 0.1 });
}

// --- Optional Calm Ambient Background Music Loop (Independent of SFX) ---

// Soft C major pentatonic lullaby/focus progression (classroom friendly)
const MUSIC_ARP = [
  261.63, 329.63, 392.0, 493.88,
  293.66, 349.23, 440.0, 523.25,
  220.0, 261.63, 329.63, 392.0,
  174.61, 220.0, 261.63, 329.63,
];

function startMusicLoop() {
  if (musicActive || typeof window === 'undefined') return;
  const ctx = getCtx();
  if (!ctx) return;
  resumeCtxIfAllowed(ctx);
  if (ctx.state === 'suspended') {
    bindAudioUnlock();
    return;
  }

  musicActive = true;
  updateMusicGain();

  const playStep = () => {
    if (!musicWanted || document.hidden) return;
    const freq = MUSIC_ARP[musicStep % MUSIC_ARP.length];
    const barRoot = musicStep % 4 === 0;
    musicStep += 1;

    scheduleNote({
      freq,
      durationSec: 1.55,
      type: 'sine',
      gainPeak: 0.22,
      filterHz: 1150,
      isMusic: true,
    });
    if (barRoot) {
      scheduleNote({
        freq: freq * 0.5,
        durationSec: 3.1,
        type: 'triangle',
        gainPeak: 0.14,
        filterHz: 480,
        isMusic: true,
      });
    }
  };

  playStep();
  musicIntervalId = window.setInterval(playStep, 780);

  if (!musicVisibilityBound) {
    musicVisibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && musicWanted) {
        updateMusicGain();
      }
    });
  }
}

function stopMusicLoop() {
  musicActive = false;
  if (musicIntervalId !== null) {
    window.clearInterval(musicIntervalId);
    musicIntervalId = null;
  }
}

/** Sync ambient background music playback with setting and active gameplay screen */
export function setBackgroundMusicActive(shouldPlay: boolean) {
  musicWanted = shouldPlay;
  if (shouldPlay) {
    updateMusicGain();
    startMusicLoop();
  } else {
    stopMusicLoop();
  }
}

/** Refresh live volume bus immediately when the student adjusts the volume slider */
export function applyLiveVolume(volume: number) {
  const clamped = Math.min(1, Math.max(0, volume));
  if (audioCtx && sfxMasterGain) {
    sfxMasterGain.gain.setTargetAtTime(Math.max(0.0001, clamped), audioCtx.currentTime, 0.03);
  }
  if (audioCtx && musicMasterGain) {
    const settings = loadSoundSettings();
    const target = settings.musicEnabled ? Math.max(0.0001, clamped * 0.22) : 0.0001;
    musicMasterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.05);
  }
}
