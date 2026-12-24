import { BookOpen, CheckCircle2, Play, X } from 'lucide-react';

const SUDOKU_RULES = [
  'The Sudoku board consists of 9 rows and 9 columns.',
  'Fill all empty cells using numbers from 1 to 9.',
  'Each row must contain numbers 1–9 without repetition.',
  'Each column must contain numbers 1–9 without repetition.',
  'Each 3×3 box must contain numbers 1–9 without repetition.',
  'Numbers already given in the puzzle cannot be changed.',
  'Complete the entire grid correctly to win the game.',
];

// Clean, valid partial 9x9 illustration grid highlighting Row 0, Col 0, and top-left 3x3 Box
const MINI_GRID: Array<number | ''> = [
  5, 3, 4, 6, 7, 8, 9, 1, 2,
  6, 7, 2, '', '', '', '', '', '',
  1, 9, 8, '', '', '', '', '', '',
  8, '', '', '', 6, '', '', '', 3,
  4, '', '', 8, '', 3, '', '', 1,
  7, '', '', '', 2, '', '', '', 6,
  9, '', '', '', '', '', 2, 8, '',
  2, '', '', 4, 1, 9, '', '', 5,
  3, '', '', '', 8, '', '', 7, 9,
];

function MiniSudokuIllustration() {
  return (
    <div className="space-y-3">
      <div
        aria-label="Illustration of a 9 by 9 Sudoku grid showing a complete row, column, and 3 by 3 box with numbers 1 to 9"
        className="grid grid-cols-9 w-full max-w-[280px] mx-auto rounded-2xl overflow-hidden border-2 border-indigo-500/70 dark:border-violet-400/60 bg-white dark:bg-[#0d0b24] shadow-[0_12px_32px_-12px_rgba(99,102,241,0.55)] select-none"
      >
        {MINI_GRID.map((val, idx) => {
          const row = Math.floor(idx / 9);
          const col = idx % 9;
          const inBox = row < 3 && col < 3;
          const inRow = row === 0;
          const inCol = col === 0;

          const rightBorder =
            col === 2 || col === 5
              ? 'border-r-2 border-r-indigo-500/65 dark:border-r-violet-400/60'
              : col === 8
                ? ''
                : 'border-r border-r-indigo-200/70 dark:border-r-white/[0.09]';
          const bottomBorder =
            row === 2 || row === 5
              ? 'border-b-2 border-b-indigo-500/65 dark:border-b-violet-400/60'
              : row === 8
                ? ''
                : 'border-b border-b-indigo-200/70 dark:border-b-white/[0.09]';

          let cellBg = '';
          let textColor = 'text-slate-600 dark:text-indigo-200/75';
          if (inRow && inCol) {
            cellBg = 'bg-violet-500/30 dark:bg-violet-500/40 ring-1 ring-inset ring-sky-400';
            textColor = 'text-indigo-950 dark:text-white font-extrabold';
          } else if (inRow) {
            cellBg = 'bg-sky-400/20 dark:bg-sky-400/22';
            textColor = 'text-sky-900 dark:text-sky-100 font-extrabold';
          } else if (inCol) {
            cellBg = 'bg-emerald-400/20 dark:bg-emerald-400/22';
            textColor = 'text-emerald-900 dark:text-emerald-100 font-extrabold';
          } else if (inBox) {
            cellBg = 'bg-violet-500/18 dark:bg-violet-500/25';
            textColor = 'text-violet-900 dark:text-violet-100 font-extrabold';
          }

          return (
            <div
              key={idx}
              className={`aspect-square flex items-center justify-center font-mono text-[11px] sm:text-xs font-bold tabular-nums ${cellBg} ${textColor} ${rightBorder} ${bottomBorder}`}
            >
              {val}
            </div>
          );
        })}
      </div>

      {/* Color-coded legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-bold text-slate-600 dark:text-indigo-200/85">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-sm bg-sky-400/75" />
          Row (1–9)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-sm bg-emerald-400/75" />
          Column (1–9)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-sm bg-violet-400/80" />
          3×3 Box (1–9)
        </span>
      </div>
    </div>
  );
}

interface RulesContentProps {
  onPlayClick: () => void;
  onOpenPopup?: () => void;
  isModal?: boolean;
}

function RulesContent({ onPlayClick, onOpenPopup, isModal = false }: RulesContentProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-center">
      <div className="lg:col-span-7 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-violet-600 dark:text-sky-300">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Basic Rules for Students</span>
          </div>
          <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            How to Play Sudoku
          </h2>
          <p className="mt-1.5 text-sm font-medium text-slate-600 dark:text-indigo-100/75">
            Learn the 7 simple rules in seconds and you are ready to solve any puzzle!
          </p>
        </div>

        <ol className="space-y-2.5">
          {SUDOKU_RULES.map((rule, index) => (
            <li
              key={rule}
              className="flex items-start gap-3 text-sm sm:text-[15px] font-semibold text-slate-800 dark:text-indigo-50 leading-snug"
            >
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-gradient-to-br from-violet-600 to-sky-500 text-white font-mono text-xs font-extrabold shrink-0 mt-0.5 shadow-sm tabular-nums">
                {index + 1}
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ol>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid={isModal ? 'how-to-play-modal-got-it' : 'how-to-play-got-it'}
            onClick={onPlayClick}
            className="gaming-btn-primary px-6 py-3 rounded-2xl text-sm sm:text-base"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Got It, Let&apos;s Play!</span>
          </button>

          {!isModal && onOpenPopup && (
            <button
              type="button"
              data-testid="open-how-to-play-popup"
              onClick={onOpenPopup}
              className="gaming-btn-secondary px-5 py-3 rounded-2xl text-sm"
            >
              <Play className="w-4 h-4 shrink-0 text-violet-600 dark:text-sky-300" />
              <span>Open Guide Popup</span>
            </button>
          )}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-indigo-200/75 dark:border-white/[0.12] bg-indigo-50/60 dark:bg-white/[0.04] p-5 space-y-3 text-center">
          <div className="text-xs font-extrabold uppercase tracking-widest text-indigo-700 dark:text-sky-300">
            Example 9×9 Grid
          </div>
          <MiniSudokuIllustration />
          <p className="text-xs font-medium text-slate-600 dark:text-indigo-200/75">
            Notice how every highlighted row, column, and 3×3 box holds digits 1–9 once each!
          </p>
        </div>
      </div>
    </div>
  );
}

interface HowToPlayCardProps {
  onPlayClick: () => void;
  onOpenPopup: () => void;
}

export function HowToPlayCard({ onPlayClick, onOpenPopup }: HowToPlayCardProps) {
  return (
    <section
      id="how-to-play"
      aria-label="How to Play Sudoku"
      data-testid="how-to-play-card"
      className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24"
    >
      <div className="gaming-card-strong p-6 sm:p-10">
        <RulesContent onPlayClick={onPlayClick} onOpenPopup={onOpenPopup} />
      </div>
    </section>
  );
}

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
  onPlayClick: () => void;
}

export function HowToPlayModal({ open, onClose, onPlayClick }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to Play Sudoku"
      data-testid="how-to-play-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative gaming-card-strong max-w-4xl w-full p-6 sm:p-9 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close instructions"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl border border-indigo-200/70 dark:border-white/[0.12] bg-white/70 dark:bg-white/[0.06] text-slate-600 dark:text-indigo-200 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <RulesContent
          isModal
          onPlayClick={() => {
            onClose();
            onPlayClick();
          }}
        />
      </div>
    </div>
  );
}
