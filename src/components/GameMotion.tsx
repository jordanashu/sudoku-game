import { useRef, type ReactNode } from 'react';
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
 * Lightweight GSAP section transition (Annnimate-style motion pattern with reduced-motion fallback).
 */
export function MotionReveal({
  children,
  className = '',
  y = 14,
  duration = 0.36,
  delay = 0,
  triggerKey,
}: MotionRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (!containerRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        containerRef.current,
        { opacity: 0, y },
        {
          opacity: 1,
          y: 0,
          duration,
          delay,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
      );
    },
    { scope: containerRef, dependencies: [triggerKey] },
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

const CONFETTI_COLORS = [
  '#4f46e5', // indigo-600
  '#f59e0b', // amber-500
  '#10b981', // emerald-500
  '#ec4899', // pink-500
  '#0ea5e9', // sky-500
  '#f97316', // orange-500
];

interface WinnerCelebrationProps {
  active: boolean;
}

/**
 * Lightweight GPU-accelerated GSAP confetti burst for winner declarations & completion.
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
        const velocity = 110 + Math.random() * 190;
        const dx = Math.cos(angle) * velocity;
        const dy = Math.sin(angle) * velocity - 90;

        gsap.to(el, {
          x: dx,
          y: dy + 170,
          rotation: (Math.random() - 0.5) * 620,
          scale: 0.8 + Math.random() * 0.6,
          opacity: 0,
          duration: 1.55 + Math.random() * 0.65,
          delay: Math.random() * 0.16,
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
        {Array.from({ length: 34 }, (_, i) => {
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          const isRound = i % 3 === 0;
          return (
            <span
              key={i}
              className="gsap-confetti-piece absolute left-0 top-0 block"
              style={{
                width: isRound ? 9 : 11,
                height: isRound ? 9 : 6,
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
 * Small, short, non-distracting confetti burst when a student completes an entire row or column.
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
        const speed = 70 + Math.random() * 115;
        const dx = Math.cos(angle) * speed * 1.15;
        const dy = Math.sin(angle) * speed - 25;

        gsap.to(el, {
          x: dx,
          y: dy + 110,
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
        {Array.from({ length: 18 }, (_, i) => {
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

