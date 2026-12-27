export type MascotMood =
  | 'idle'
  | 'waiting'
  | 'encouraging'
  | 'correct'
  | 'line_clear'
  | 'mistake'
  | 'worried'
  | 'victory';

export interface LookVector {
  /** Normalized horizontal gaze in [-1, 1] (negative = left, positive = right) */
  x: number;
  /** Normalized vertical gaze in [-1, 1] (negative = up, positive = down) */
  y: number;
}

/**
 * Smoothly maps a pointer or touch coordinate relative to the mascot's eye center
 * into a soft-saturated normalized gaze vector in [-1, 1].
 */
export function computeLookTarget(
  pointerX: number,
  pointerY: number,
  centerX: number,
  centerY: number,
  sensitivityPx = 260,
): LookVector {
  const safeSens = Math.max(40, sensitivityPx);
  const dx = pointerX - centerX;
  const dy = pointerY - centerY;
  // Soft tanh saturation gives natural wide tracking near the grid without jitter at edges
  const x = Math.tanh(dx / safeSens);
  const y = Math.tanh(dy / safeSens);
  return {
    x: Number.isFinite(x) ? clamp(x, -1, 1) : 0,
    y: Number.isFinite(y) ? clamp(y, -1, 1) : 0,
  };
}

/**
 * Frame-rate-independent linear interpolation factor for silky eye/head damping.
 */
export function dampFactor(speed: number, dtSec: number): number {
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  return 1 - Math.exp(-Math.max(0.1, speed) * safeDt);
}

export function lerp(current: number, target: number, alpha: number): number {
  return current + (target - current) * clamp(alpha, 0, 1);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface MascotContext {
  transientMood?: MascotMood | null;
  isCompleted?: boolean;
  isWaiting?: boolean;
  isPaused?: boolean;
  isTimedMode?: boolean;
  remainingSec?: number;
}

/**
 * Determines Sora's active facial expression from game status, countdown urgency,
 * and recent player move feedback.
 */
export function resolveMascotMood(ctx: MascotContext): MascotMood {
  if (ctx.isCompleted) return 'victory';
  if (ctx.transientMood) return ctx.transientMood;
  if (ctx.isWaiting) return 'waiting';
  if (ctx.isPaused) return 'idle';
  if (ctx.isTimedMode && typeof ctx.remainingSec === 'number') {
    if (ctx.remainingSec > 0 && ctx.remainingSec <= 60) return 'worried';
    if (ctx.remainingSec > 60 && ctx.remainingSec <= 120) return 'encouraging';
  }
  return 'idle';
}

export interface RiveStateInputs {
  lookX: number; // -100..100
  lookY: number; // -100..100
  isCorrect: boolean;
  isMistake: boolean;
  isVictory: boolean;
  isWorried: boolean;
  isEncouraging: boolean;
}

/**
 * Maps normalized pointer gaze and mascot mood into Rive state machine input values.
 */
export function getRiveInputValues(mood: MascotMood, look: LookVector): RiveStateInputs {
  return {
    lookX: Math.round(clamp(look.x, -1, 1) * 100),
    lookY: Math.round(clamp(look.y, -1, 1) * 100),
    isCorrect: mood === 'correct' || mood === 'line_clear',
    isMistake: mood === 'mistake',
    isVictory: mood === 'victory',
    isWorried: mood === 'worried',
    isEncouraging: mood === 'encouraging',
  };
}
