import { useEffect, useRef } from 'react';
import { animate, createScope } from 'animejs';

interface FloatingGlyph {
  label: string;
  left: string;
  top: string;
  sizeClass: string;
  colorClass: string;
  rot: number;
  kind: 'tile' | 'glow';
}

const FLOATING_GLYPHS: FloatingGlyph[] = [
  { label: '7', left: '4%', top: '14%', sizeClass: 'w-12 h-12 text-xl', colorClass: 'text-violet-600/40 dark:text-violet-200/50 border-violet-300/50 dark:border-violet-300/25 bg-violet-300/[0.14] dark:bg-violet-400/[0.10]', rot: -8, kind: 'tile' },
  { label: '3', left: '13%', top: '46%', sizeClass: 'text-5xl sm:text-6xl', colorClass: 'text-indigo-400/[0.22] dark:text-indigo-200/[0.20]', rot: 6, kind: 'glow' },
  { label: '9', left: '7%', top: '77%', sizeClass: 'w-14 h-14 text-2xl', colorClass: 'text-cyan-600/40 dark:text-cyan-200/50 border-cyan-300/50 dark:border-cyan-300/25 bg-cyan-300/[0.12] dark:bg-cyan-400/[0.10]', rot: 10, kind: 'tile' },
  { label: '4', left: '25%', top: '9%', sizeClass: 'text-4xl', colorClass: 'text-purple-400/[0.22] dark:text-purple-200/[0.22]', rot: -12, kind: 'glow' },
  { label: '1', left: '38%', top: '85%', sizeClass: 'w-11 h-11 text-lg', colorClass: 'text-indigo-500/35 dark:text-indigo-200/40 border-indigo-300/45 dark:border-indigo-300/20 bg-indigo-300/[0.10] dark:bg-indigo-400/[0.08]', rot: 5, kind: 'tile' },
  { label: '5', left: '62%', top: '11%', sizeClass: 'text-5xl', colorClass: 'text-sky-400/[0.22] dark:text-cyan-200/[0.20]', rot: 9, kind: 'glow' },
  { label: '8', left: '78%', top: '26%', sizeClass: 'w-14 h-14 text-2xl', colorClass: 'text-violet-600/35 dark:text-violet-200/45 border-violet-300/50 dark:border-violet-300/25 bg-violet-300/[0.12] dark:bg-violet-400/[0.10]', rot: -7, kind: 'tile' },
  { label: '2', left: '90%', top: '16%', sizeClass: 'text-6xl', colorClass: 'text-blue-400/[0.20] dark:text-blue-200/[0.18]', rot: 12, kind: 'glow' },
  { label: '6', left: '85%', top: '72%', sizeClass: 'w-12 h-12 text-xl', colorClass: 'text-cyan-600/35 dark:text-cyan-200/45 border-cyan-300/45 dark:border-cyan-300/25 bg-cyan-300/[0.12] dark:bg-cyan-400/[0.09]', rot: -10, kind: 'tile' },
];

function SudokuMeshSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 270 270"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {Array.from({ length: 10 }, (_, i) => {
        const pos = i * 30;
        const isMajor = i % 3 === 0;
        return (
          <g key={i}>
            <line
              x1={pos}
              y1={0}
              x2={pos}
              y2={270}
              stroke="currentColor"
              strokeWidth={isMajor ? 1.8 : 0.7}
              strokeOpacity={isMajor ? 0.45 : 0.18}
            />
            <line
              x1={0}
              y1={pos}
              x2={270}
              y2={pos}
              stroke="currentColor"
              strokeWidth={isMajor ? 1.8 : 0.7}
              strokeOpacity={isMajor ? 0.45 : 0.18}
            />
          </g>
        );
      })}
      <rect x={30} y={30} width={30} height={30} rx={6} fill="currentColor" fillOpacity={0.14} />
      <rect x={120} y={90} width={30} height={30} rx={6} fill="currentColor" fillOpacity={0.11} />
      <rect x={180} y={150} width={30} height={30} rx={6} fill="currentColor" fillOpacity={0.16} />
      <rect x={60} y={210} width={30} height={30} rx={6} fill="currentColor" fillOpacity={0.12} />
    </svg>
  );
}

/**
 * Pastel anime-inspired animated Sudoku backdrop powered by Anime.js.
 * Lightweight GPU-accelerated transform/opacity loops only; respects prefers-reduced-motion.
 */
export function SudokuBackdrop() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const scope = createScope({ root: el }).add(() => {
      const digits = el.querySelectorAll<HTMLElement>('.anime-bg-digit');
      digits.forEach((node, i) => {
        const baseRot = Number(node.dataset.rot || '0');
        const ampY = 14 + (i % 4) * 5;
        const ampX = (i % 2 === 0 ? 1 : -1) * (8 + (i % 3) * 4);
        animate(node, {
          translateY: [-ampY * 0.5, ampY * 0.5],
          translateX: [-ampX * 0.5, ampX * 0.5],
          rotate: [baseRot - 4, baseRot + 4],
          duration: 5200 + i * 550,
          direction: 'alternate',
          loop: true,
          ease: 'inOutSine',
        });
      });

      const meshes = el.querySelectorAll<HTMLElement>('.anime-bg-mesh');
      meshes.forEach((node, i) => {
        animate(node, {
          opacity: [0.35, 0.62],
          scale: [0.98, 1.03],
          rotate: [i === 0 ? -8 : 6, i === 0 ? -5 : 9],
          duration: 7200 + i * 1400,
          direction: 'alternate',
          loop: true,
          ease: 'inOutSine',
        });
      });
    });

    return () => {
      scope.revert();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
    >
      {/* Dreamy pastel lavender / purple / blue / cyan canvas */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#f6f3ff] via-[#eef3ff] to-[#ebfcff] dark:from-[#0c0920] dark:via-[#151038] dark:to-[#0c1d38]" />

      {/* Soft architectural dot matrix */}
      <div
        className="absolute inset-0 opacity-[0.22] dark:opacity-[0.15]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(167, 139, 250, 0.45) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient pastel lavender, periwinkle & cyan glow orbs */}
      <div className="sudoku-bg-drift absolute -top-36 -left-36 w-[520px] h-[520px] rounded-full bg-violet-300/35 dark:bg-violet-500/24 blur-[110px]" />
      <div className="sudoku-bg-drift-alt absolute top-1/4 -right-40 w-[560px] h-[560px] rounded-full bg-cyan-300/30 dark:bg-cyan-400/18 blur-[120px]" />
      <div className="sudoku-bg-drift absolute -bottom-44 left-1/3 w-[540px] h-[540px] rounded-full bg-blue-300/28 dark:bg-indigo-500/25 blur-[120px]" />

      {/* Anime.js animated 9x9 glowing Sudoku grid meshes */}
      <SudokuMeshSvg className="anime-bg-mesh hidden sm:block absolute -top-12 -right-12 w-[360px] h-[360px] text-violet-400/50 dark:text-violet-300/35" />
      <SudokuMeshSvg className="anime-bg-mesh hidden md:block absolute -bottom-20 -left-16 w-[340px] h-[340px] text-cyan-500/40 dark:text-cyan-300/28" />

      {/* Anime.js floating digits 1–9 */}
      {FLOATING_GLYPHS.map((g, idx) => {
        if (g.kind === 'tile') {
          return (
            <div
              key={`${g.label}-${idx}`}
              data-rot={g.rot}
              style={{ left: g.left, top: g.top }}
              className={`anime-bg-digit absolute flex items-center justify-center rounded-2xl border font-mono font-extrabold backdrop-blur-[2px] opacity-40 sm:opacity-95 shadow-[0_0_24px_rgba(167,139,250,0.20)] dark:shadow-[0_0_28px_rgba(103,232,249,0.16)] ${g.sizeClass} ${g.colorClass}`}
            >
              {g.label}
            </div>
          );
        }

        return (
          <span
            key={`${g.label}-${idx}`}
            data-rot={g.rot}
            style={{ left: g.left, top: g.top }}
            className={`anime-bg-digit absolute font-display font-extrabold leading-none opacity-45 sm:opacity-95 ${g.sizeClass} ${g.colorClass} dark:drop-shadow-[0_0_16px_rgba(167,139,250,0.35)]`}
          >
            {g.label}
          </span>
        );
      })}
    </div>
  );
}
