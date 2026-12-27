import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface BorderBeamProps {
  className?: string;
  size?: number;
  durationSec?: number;
}

/**
 * Magic UI-inspired rotating pastel border beam accent.
 * Uses CSS mask + compositor-only transform; automatically disabled for reduced motion.
 */
export function BorderBeam({
  className = '',
  durationSec = 9,
}: BorderBeamProps) {
  const reduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden ${className}`}
      style={{
        margin: 0,
        padding: '1.5px',
        WebkitMask:
          'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        WebkitMaskComposite: 'xor',
        maskComposite: 'exclude',
      }}
    >
      <div
        className={reduced ? 'absolute inset-[-50%] opacity-45' : 'magic-border-beam absolute inset-[-50%]'}
        style={{
          animationDuration: `${durationSec}s`,
          background:
            'conic-gradient(from 0deg, transparent 0deg, rgba(196,181,253,0.92) 48deg, rgba(147,197,253,0.95) 92deg, rgba(103,232,249,0.95) 132deg, transparent 190deg, transparent 360deg)',
        }}
      />
    </div>
  );
}

interface AnimatedProgressBarProps {
  percent: number;
  className?: string;
  tone?: 'pastel' | 'emerald' | 'amber';
}

/**
 * Smooth GPU-composited progress bar using motion/react scaleX transform + soft shimmer.
 */
export function AnimatedProgressBar({
  percent,
  className = '',
  tone = 'pastel',
}: AnimatedProgressBarProps) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  const fillClass =
    tone === 'emerald'
      ? 'from-emerald-300 via-cyan-300 to-sky-400 shadow-[0_0_14px_rgba(103,232,249,0.55)]'
      : tone === 'amber'
        ? 'from-amber-300 via-pink-300 to-violet-400 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
        : 'from-violet-400 via-indigo-400 to-cyan-300 shadow-[0_0_16px_rgba(103,232,249,0.6)]';

  return (
    <div
      className={`relative h-3 rounded-full bg-violet-200/55 dark:bg-white/[0.09] overflow-hidden p-[2px] ${className}`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={`relative h-full w-full origin-left rounded-full bg-gradient-to-r ${fillClass} overflow-hidden`}
        initial={false}
        animate={{ scaleX: clamped / 100 }}
        transition={
          reduced
            ? { duration: 0 }
            : { type: 'spring', stiffness: 210, damping: 28, mass: 0.7 }
        }
      >
        {!reduced && clamped > 0 && clamped < 100 && (
          <span
            aria-hidden="true"
            className="magic-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
        )}
      </motion.div>
    </div>
  );
}

interface AnimatedNumberProps {
  value: number | string;
  className?: string;
}

/**
 * Crisp numeric pop transition when scores, counters, or percentages change.
 */
export function AnimatedNumber({ value, className = '' }: AnimatedNumberProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <span className={className}>{value}</span>;
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={String(value)}
        initial={{ y: 6, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -6, opacity: 0, scale: 0.92 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`inline-block ${className}`}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

interface ShimmerCardProps {
  children: ReactNode;
  className?: string;
  showBeam?: boolean;
}

/**
 * Elevated pastel anime card container with optional Magic UI rotating border beam.
 */
export function ShimmerCard({
  children,
  className = '',
  showBeam = false,
}: ShimmerCardProps) {
  return (
    <div className={`relative gaming-card-strong ${className}`}>
      {showBeam && <BorderBeam />}
      {children}
    </div>
  );
}
