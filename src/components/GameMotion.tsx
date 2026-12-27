import { useRef, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface MotionRevealProps {
  children: ReactNode;
  className?: string;
  y?: number;
  duration?: number;
  delay?: number;
  triggerKey?: string | number;
}

/**
 * Smooth screen/section transition powered by Motion (motion/react) with reduced-motion fallback.
 */
export function MotionReveal({
  children,
  className = '',
  y = 14,
  duration = 0.34,
  delay = 0,
  triggerKey,
}: MotionRevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={triggerKey}
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const CONFETTI_COLORS = [
  '#a78bfa', // pastel violet
  '#c4b5fd', // lavender
  '#93c5fd', // pastel blue
  '#67e8f9', // pastel cyan
  '#f9a8d4', // sakura pink
  '#fcd34d', // warm gold
  '#6ee7b7', // mint emerald
];

interface WinnerCelebrationProps {
  active: boolean;
}

/**
 * Multi-particle GSAP confetti celebration sequence for winner declarations & puzzle completion.
 */
export function WinnerCelebration({ active }: WinnerCelebrationProps) {
  const burstRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (!active || !burstRef.current || prefersReducedMotion()) return;
      const pieces = burstRef.current.querySelectorAll('.gsap-confetti-piece');
      if (pieces.length === 0) return;

      gsap.set(pieces, {
        x: 0,
        y: 0,
        scale: 0.4,
        opacity: 1,
        rotation: 0,
      });

      pieces.forEach((el, i) => {
        const angle = (i / pieces.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const velocity = 120 + Math.random() * 210;
        const dx = Math.cos(angle) * velocity;
        const dy = Math.sin(angle) * velocity - 95;

        gsap.to(el, {
          x: dx,
          y: dy + 185,
          rotation: (Math.random() - 0.5) * 680,
          scale: 0.8 + Math.random() * 0.65,
          opacity: 0,
          duration: 1.65 + Math.random() * 0.65,
          delay: Math.random() * 0.18,
          ease: 'power2.out',
        });
      });
    },
    { scope: burstRef, dependencies: [active] },
  );

  if (!active) return null;

  return (
    <div
      ref={burstRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden flex items-start justify-center pt-28"
    >
      <div className="relative w-2 h-2">
        {Array.from({ length: 42 }, (_, i) => {
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          const isRound = i % 3 === 0;
          const isRibbon = i % 5 === 0;
          return (
            <span
              key={i}
              className="gsap-confetti-piece absolute left-0 top-0 block"
              style={{
                width: isRound ? 9 : isRibbon ? 13 : 10,
                height: isRound ? 9 : isRibbon ? 5 : 6,
                borderRadius: isRound ? '9999px' : '2px',
                backgroundColor: color,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

interface LineCompletionConfettiProps {
  burstKey: number;
}

/**
 * Lightweight GSAP confetti burst when a student completes an entire row or column.
 */
export function LineCompletionConfetti({ burstKey }: LineCompletionConfettiProps) {
  const burstRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (burstKey <= 0 || !burstRef.current || prefersReducedMotion()) return;
      const pieces = burstRef.current.querySelectorAll('.line-confetti-piece');
      if (pieces.length === 0) return;

      gsap.killTweensOf(pieces);
      gsap.set(pieces, {
        x: 0,
        y: 0,
        scale: 0.5,
        opacity: 1,
        rotation: 0,
      });

      pieces.forEach((el, i) => {
        const angle = -Math.PI + (i / Math.max(1, pieces.length - 1)) * Math.PI + (Math.random() - 0.5) * 0.25;
        const speed = 72 + Math.random() * 115;
        const dx = Math.cos(angle) * speed * 1.15;
        const dy = Math.sin(angle) * speed - 25;

        gsap.to(el, {
          x: dx,
          y: dy + 115,
          rotation: (Math.random() - 0.5) * 440,
          scale: 0.85 + Math.random() * 0.35,
          opacity: 0,
          duration: 0.85 + Math.random() * 0.25,
          delay: Math.random() * 0.06,
          ease: 'power2.out',
        });
      });
    },
    { scope: burstRef, dependencies: [burstKey] },
  );

  if (burstKey <= 0) return null;

  return (
    <div
      ref={burstRef}
      data-testid="line-completion-confetti"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-10 z-30 flex justify-center overflow-visible"
    >
      <div className="relative w-1 h-1">
        {Array.from({ length: 20 }, (_, i) => {
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          const isRound = i % 3 === 0;
          return (
            <span
              key={i}
              className="line-confetti-piece absolute left-0 top-0 block"
              style={{
                width: isRound ? 7 : 9,
                height: isRound ? 7 : 5,
                borderRadius: isRound ? '9999px' : '2px',
                backgroundColor: color,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
