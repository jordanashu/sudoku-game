import type { CSSProperties } from 'react';

interface FloatingGlyph {
  label: string;
  left: string;
  top: string;
  sizeClass: string;
  colorClass: string;
  duration: string;
  delay: string;
  rot: string;
  kind: 'tile' | 'glow' | 'math' | 'shape';
}

const FLOATING_GLYPHS: FloatingGlyph[] = [
  { label: '7', left: '5%', top: '12%', sizeClass: 'w-12 h-12 text-xl', colorClass: 'text-violet-500/35 dark:text-violet-300/45 border-violet-400/25 dark:border-violet-400/25 bg-violet-500/[0.06] dark:bg-violet-500/[0.10]', duration: '18s', delay: '0s', rot: '-8deg', kind: 'tile' },
  { label: '3', left: '14%', top: '44%', sizeClass: 'text-5xl sm:text-6xl', colorClass: 'text-indigo-500/[0.14] dark:text-indigo-300/[0.18]', duration: '22s', delay: '-4s', rot: '6deg', kind: 'glow' },
  { label: '9', left: '8%', top: '76%', sizeClass: 'w-14 h-14 text-2xl', colorClass: 'text-sky-600/35 dark:text-sky-300/45 border-sky-400/25 dark:border-sky-400/25 bg-sky-500/[0.06] dark:bg-sky-500/[0.10]', duration: '20s', delay: '-7s', rot: '10deg', kind: 'tile' },
  { label: '4', left: '26%', top: '8%', sizeClass: 'text-4xl', colorClass: 'text-purple-500/[0.16] dark:text-purple-300/[0.20]', duration: '19s', delay: '-2s', rot: '-12deg', kind: 'glow' },
  { label: '1', left: '38%', top: '84%', sizeClass: 'w-10 h-10 text-lg', colorClass: 'text-indigo-500/30 dark:text-indigo-300/35 border-indigo-400/20 dark:border-indigo-400/20 bg-indigo-500/[0.05] dark:bg-indigo-500/[0.08]', duration: '23s', delay: '-9s', rot: '5deg', kind: 'tile' },
  { label: '5', left: '62%', top: '10%', sizeClass: 'text-5xl', colorClass: 'text-sky-500/[0.14] dark:text-sky-300/[0.18]', duration: '21s', delay: '-5s', rot: '9deg', kind: 'glow' },
  { label: '8', left: '76%', top: '28%', sizeClass: 'w-14 h-14 text-2xl', colorClass: 'text-violet-600/30 dark:text-violet-200/40 border-violet-400/25 dark:border-violet-300/25 bg-violet-500/[0.06] dark:bg-violet-500/[0.10]', duration: '17s', delay: '-3s', rot: '-7deg', kind: 'tile' },
  { label: '2', left: '89%', top: '14%', sizeClass: 'text-6xl', colorClass: 'text-indigo-500/[0.13] dark:text-indigo-200/[0.16]', duration: '25s', delay: '-11s', rot: '12deg', kind: 'glow' },
  { label: '6', left: '84%', top: '70%', sizeClass: 'w-12 h-12 text-xl', colorClass: 'text-sky-600/35 dark:text-sky-300/40 border-sky-400/25 dark:border-sky-400/25 bg-sky-500/[0.06] dark:bg-sky-500/[0.09]', duration: '19s', delay: '-6s', rot: '-10deg', kind: 'tile' },
  { label: '+', left: '22%', top: '27%', sizeClass: 'text-3xl', colorClass: 'text-violet-500/20 dark:text-violet-300/25', duration: '24s', delay: '-1s', rot: '15deg', kind: 'math' },
  { label: '×', left: '49%', top: '20%', sizeClass: 'text-3xl', colorClass: 'text-sky-500/20 dark:text-sky-300/25', duration: '27s', delay: '-8s', rot: '-14deg', kind: 'math' },
  { label: '∑', left: '68%', top: '82%', sizeClass: 'text-4xl', colorClass: 'text-indigo-500/20 dark:text-indigo-300/24', duration: '26s', delay: '-12s', rot: '8deg', kind: 'math' },
  { label: '=', left: '92%', top: '48%', sizeClass: 'text-3xl', colorClass: 'text-purple-500/20 dark:text-purple-300/24', duration: '22s', delay: '-4s', rot: '-9deg', kind: 'math' },
  { label: '÷', left: '3%', top: '58%', sizeClass: 'text-3xl', colorClass: 'text-sky-500/18 dark:text-sky-300/22', duration: '23s', delay: '-6s', rot: '11deg', kind: 'math' },
  { label: '#', left: '53%', top: '64%', sizeClass: 'text-3xl', colorClass: 'text-violet-500/18 dark:text-violet-300/20', duration: '28s', delay: '-15s', rot: '-6deg', kind: 'math' },
];

function SudokuMeshSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 270 270"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle 9x9 grid lines */}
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
              strokeOpacity={isMajor ? 0.42 : 0.18}
            />
            <line
              x1={0}
              y1={pos}
              x2={270}
              y2={pos}
              stroke="currentColor"
              strokeWidth={isMajor ? 1.8 : 0.7}
              strokeOpacity={isMajor ? 0.42 : 0.18}
            />
          </g>
        );
      })}
      {/* Highlighted sample puzzle cells */}
      <rect x={30} y={30} width={30} height={30} fill="currentColor" fillOpacity={0.14} />
      <rect x={120} y={90} width={30} height={30} fill="currentColor" fillOpacity={0.10} />
      <rect x={180} y={150} width={30} height={30} fill="currentColor" fillOpacity={0.16} />
      <rect x={60} y={210} width={30} height={30} fill="currentColor" fillOpacity={0.12} />
    </svg>
  );
}

/**
 * Lightweight, GPU-accelerated animated Sudoku gaming backdrop.
 * Uses pure CSS keyframes and inline SVG; never intercepts clicks.
 */
export function SudokuBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
    >
      {/* Base multi-stop cosmic indigo / royal lavender canvas */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#f4f2ff] via-[#eef0ff] to-[#e9f2ff] dark:from-[#090818] dark:via-[#120e2e] dark:to-[#0c1430]" />

      {/* Subtle architectural dot matrix */}
      <div
        className="absolute inset-0 opacity-[0.25] dark:opacity-[0.16]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(99, 102, 241, 0.35) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Slowly drifting ambient purple, indigo & electric blue orbs */}
      <div className="sudoku-bg-drift absolute -top-36 -left-36 w-[520px] h-[520px] rounded-full bg-violet-400/25 dark:bg-violet-600/25 blur-[110px]" />
      <div className="sudoku-bg-drift-alt absolute top-1/4 -right-40 w-[560px] h-[560px] rounded-full bg-sky-400/20 dark:bg-sky-500/18 blur-[120px]" />
      <div className="sudoku-bg-drift absolute -bottom-44 left-1/3 w-[540px] h-[540px] rounded-full bg-indigo-400/22 dark:bg-indigo-600/26 blur-[120px]" />

      {/* Subtle pulsing 9x9 Sudoku grid meshes */}
      <SudokuMeshSvg className="sudoku-grid-pulse hidden sm:block absolute -top-12 -right-12 w-[360px] h-[360px] text-indigo-500/45 dark:text-violet-400/35" />
      <SudokuMeshSvg className="sudoku-grid-pulse hidden md:block absolute -bottom-20 -left-16 w-[340px] h-[340px] text-sky-500/35 dark:text-sky-400/28" />

      {/* Floating geometric diamond & puzzle outline accents */}
      <div
        style={{ '--float-duration': '25s', '--float-delay': '-3s', '--base-rot': '45deg' } as CSSProperties}
        className="sudoku-float-slow hidden lg:block absolute top-[22%] left-[42%] w-16 h-16 rounded-xl border border-indigo-400/20 dark:border-violet-400/15"
      />
      <div
        style={{ '--float-duration': '29s', '--float-delay': '-8s', '--base-rot': '24deg' } as CSSProperties}
        className="sudoku-float-slow hidden lg:block absolute bottom-[24%] right-[24%] w-20 h-20 rounded-2xl border border-sky-400/20 dark:border-sky-400/15"
      />

      {/* Floating Sudoku digits 1-9, puzzle tiles & math symbols */}
      {FLOATING_GLYPHS.map((g, idx) => {
        const style = {
          left: g.left,
          top: g.top,
          '--float-duration': g.duration,
          '--float-delay': g.delay,
          '--base-rot': g.rot,
        } as CSSProperties;

        if (g.kind === 'tile') {
          return (
            <div
              key={`${g.label}-${idx}`}
              style={style}
              className={`sudoku-float absolute flex items-center justify-center rounded-xl border font-mono font-extrabold backdrop-blur-[2px] opacity-40 sm:opacity-100 shadow-[0_0_24px_rgba(124,58,237,0.12)] dark:shadow-[0_0_28px_rgba(139,92,246,0.18)] ${g.sizeClass} ${g.colorClass}`}
            >
              {g.label}
            </div>
          );
        }

        return (
          <span
            key={`${g.label}-${idx}`}
            style={style}
            className={`${g.kind === 'math' ? 'sudoku-float-slow' : 'sudoku-float'} absolute font-display font-extrabold leading-none opacity-45 sm:opacity-100 ${g.sizeClass} ${g.colorClass} dark:drop-shadow-[0_0_16px_rgba(99,102,241,0.35)]`}
          >
            {g.label}
          </span>
        );
      })}
    </div>
  );
}
