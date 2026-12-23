import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Eraser, Pencil, RotateCcw, AlertCircle } from 'lucide-react';
import { findConflicts } from '../lib/sudoku.ts';
import { LineCompletionConfetti, prefersReducedMotion } from './GameMotion.tsx';

gsap.registerPlugin(useGSAP);

interface SudokuBoardProps {
  puzzle: number[];
  boardState: number[];
  invalidIndices: number[];
  selectedIndex: number | null;
  onSelectIndex: (index: number) => void;
  onEnterDigit: (digit: number) => void;
  onErase: () => void;
  onReset: () => void;
  notesMode: boolean;
  onToggleNotesMode: () => void;
  notes: Record<number, number[]>;
  disabled?: boolean;
  recentlyUpdatedIndex?: number | null;
  lastCorrectIndex?: number | null;
}

export function SudokuBoard({
  puzzle,
  boardState,
  invalidIndices,
  selectedIndex,
  onSelectIndex,
  onEnterDigit,
  onErase,
  onReset,
  notesMode,
  onToggleNotesMode,
  notes,
  disabled = false,
  recentlyUpdatedIndex = null,
  lastCorrectIndex = null,
}: SudokuBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const prevCompletedRef = useRef<{ rows: Set<number>; cols: Set<number> } | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const conflicts = useMemo(() => findConflicts(boardState), [boardState]);
  const invalidSet = useMemo(() => new Set(invalidIndices), [invalidIndices]);

  // Identify rows and columns that are 100% filled, valid (no conflicts or invalid cells), with all 9 unique digits
  const { completedRows, completedCols } = useMemo(() => {
    const rows = new Set<number>();
    const cols = new Set<number>();

    for (let r = 0; r < 9; r++) {
      const seen = new Set<number>();
      let valid = true;
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        const val = boardState[idx] ?? 0;
        if (val < 1 || val > 9 || invalidSet.has(idx) || conflicts.has(idx) || seen.has(val)) {
          valid = false;
          break;
        }
        seen.add(val);
      }
      if (valid && seen.size === 9) rows.add(r);
    }

    for (let c = 0; c < 9; c++) {
      const seen = new Set<number>();
      let valid = true;
      for (let r = 0; r < 9; r++) {
        const idx = r * 9 + c;
        const val = boardState[idx] ?? 0;
        if (val < 1 || val > 9 || invalidSet.has(idx) || conflicts.has(idx) || seen.has(val)) {
          valid = false;
          break;
        }
        seen.add(val);
      }
      if (valid && seen.size === 9) cols.add(c);
    }

    return { completedRows: rows, completedCols: cols };
  }, [boardState, invalidSet, conflicts]);

  // Trigger a short confetti burst ONLY when a new row or column is validly completed by a confirmed correct entry
  useEffect(() => {
    if (prevCompletedRef.current === null) {
      prevCompletedRef.current = {
        rows: new Set(completedRows),
        cols: new Set(completedCols),
      };
      return;
    }

    const verifiedRow = lastCorrectIndex !== null ? Math.floor(lastCorrectIndex / 9) : -1;
    const verifiedCol = lastCorrectIndex !== null ? lastCorrectIndex % 9 : -1;

    let newlyCompleted = false;
    completedRows.forEach((r) => {
      if (!prevCompletedRef.current!.rows.has(r) && r === verifiedRow) {
        newlyCompleted = true;
      }
    });
    completedCols.forEach((c) => {
      if (!prevCompletedRef.current!.cols.has(c) && c === verifiedCol) {
        newlyCompleted = true;
      }
    });

    // Drop any line that became incomplete again (e.g., erased or reset)
    prevCompletedRef.current.rows.forEach((r) => {
      if (!completedRows.has(r)) prevCompletedRef.current!.rows.delete(r);
    });
    prevCompletedRef.current.cols.forEach((c) => {
      if (!completedCols.has(c)) prevCompletedRef.current!.cols.delete(c);
    });

    if (newlyCompleted && !disabled) {
      prevCompletedRef.current = {
        rows: new Set(completedRows),
        cols: new Set(completedCols),
      };
      setConfettiKey((k) => k + 1);
    } else if (lastCorrectIndex !== null) {
      prevCompletedRef.current = {
        rows: new Set(completedRows),
        cols: new Set(completedCols),
      };
    }
  }, [completedRows, completedCols, lastCorrectIndex, disabled]);

  const selectedValue = selectedIndex !== null ? boardState[selectedIndex] : 0;
  const selectedRow = selectedIndex !== null ? Math.floor(selectedIndex / 9) : -1;
  const selectedCol = selectedIndex !== null ? selectedIndex % 9 : -1;
  const selectedBox =
    selectedRow >= 0 ? Math.floor(selectedRow / 3) * 3 + Math.floor(selectedCol / 3) : -1;

  // Determine if the active or recently-entered cell is a verified correct student entry
  const activeCorrectIndex =
    lastCorrectIndex !== null &&
    boardState[lastCorrectIndex] !== 0 &&
    !invalidSet.has(lastCorrectIndex) &&
    !conflicts.has(lastCorrectIndex)
      ? lastCorrectIndex
      : selectedIndex !== null &&
          puzzle[selectedIndex] === 0 &&
          boardState[selectedIndex] !== 0 &&
          !invalidSet.has(selectedIndex) &&
          !conflicts.has(selectedIndex)
        ? selectedIndex
        : null;

  const correctRow = activeCorrectIndex !== null ? Math.floor(activeCorrectIndex / 9) : -1;
  const correctCol = activeCorrectIndex !== null ? activeCorrectIndex % 9 : -1;

  // Animate newly entered digit cell smoothly with GSAP
  useGSAP(
    () => {
      if (recentlyUpdatedIndex === null || !boardRef.current || prefersReducedMotion()) return;
      const cell = boardRef.current.querySelector(
        `[data-testid="sudoku-cell-${recentlyUpdatedIndex}"]`,
      );
      if (!cell) return;
      const span = cell.querySelector('span[data-digit="true"]');
      if (span) {
        gsap.fromTo(
          span,
          { scale: 0.65, opacity: 1 },
          { scale: 1, opacity: 1, duration: 0.24, ease: 'back.out(2.2)', clearProps: 'transform' },
        );
      }
    },
    { scope: boardRef, dependencies: [recentlyUpdatedIndex, boardState[recentlyUpdatedIndex ?? 0]] },
  );

  // Count how many of each digit are already placed on the board
  const digitCounts = useMemo(() => {
    const counts = Array<number>(10).fill(0);
    for (const v of boardState) {
      if (v >= 1 && v <= 9) counts[v]++;
    }
    return counts;
  }, [boardState]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (disabled || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        onEnterDigit(Number(e.key));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        onErase();
        return;
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onToggleNotesMode();
        return;
      }
      if (selectedIndex === null) return;
      const row = Math.floor(selectedIndex / 9);
      const col = selectedIndex % 9;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        onSelectIndex(((row + 8) % 9) * 9 + col);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        onSelectIndex(((row + 1) % 9) * 9 + col);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSelectIndex(row * 9 + ((col + 8) % 9));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onSelectIndex(row * 9 + ((col + 1) % 9));
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, selectedIndex, onEnterDigit, onErase, onSelectIndex, onToggleNotesMode]);

  return (
    <div className="flex flex-col items-center gap-5 w-full max-w-[540px] mx-auto">
      {/* Glowing Outer Frame around 9x9 Grid */}
      <div className="relative w-full">
        <LineCompletionConfetti burstKey={confettiKey} />
        <div
          aria-hidden="true"
          className="absolute -inset-2 rounded-[1.6rem] bg-gradient-to-tr from-violet-600/25 via-indigo-500/15 to-sky-400/25 blur-xl pointer-events-none"
        />
        <div
          ref={boardRef}
          role="grid"
          aria-label="9 by 9 Sudoku board"
          className="relative w-full aspect-square grid grid-cols-9 rounded-2xl overflow-hidden border-[2.5px] border-indigo-700 dark:border-violet-400/80 bg-white/95 dark:bg-[#0e0c26]/95 shadow-[0_18px_50px_-18px_rgba(79,70,229,0.45)] dark:shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)] select-none"
        >
          {Array.from({ length: 81 }, (_, idx) => {
            const row = Math.floor(idx / 9);
            const col = idx % 9;
            const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
            const val = boardState[idx] ?? 0;
            const isClue = puzzle[idx] !== 0;
            const isSelected = selectedIndex === idx;
            const isPeer =
              selectedIndex !== null &&
              !isSelected &&
              (row === selectedRow || col === selectedCol || box === selectedBox);
            const isLineCompleted = completedRows.has(row) || completedCols.has(col);
            const isCorrectRowOrCol =
              activeCorrectIndex !== null &&
              !isSelected &&
              (row === correctRow || col === correctCol);
            const isMatching =
              selectedValue > 0 && val === selectedValue && !isSelected;
            const isWrong = !isClue && val !== 0 && (invalidSet.has(idx) || conflicts.has(idx));
            const cellNotes = notes[idx] ?? [];

            // Subtle reduced-opacity backgrounds so original grid colors stay visible
            let bgClass = 'bg-transparent';
            if (isSelected) {
              bgClass =
                'bg-violet-500/[0.20] dark:bg-violet-500/[0.32] ring-2 ring-inset ring-violet-600 dark:ring-sky-400 z-10';
            } else if (isWrong) {
              bgClass = 'bg-rose-500/[0.14] dark:bg-rose-500/[0.22]';
            } else if (isMatching) {
              bgClass = 'bg-indigo-500/[0.16] dark:bg-sky-400/[0.22]';
            } else if (isLineCompleted) {
              bgClass = 'bg-emerald-500/[0.15] dark:bg-emerald-400/[0.18] sudoku-line-complete';
            } else if (isCorrectRowOrCol) {
              bgClass = 'bg-emerald-500/[0.09] dark:bg-emerald-400/[0.12]';
            } else if (isPeer) {
              bgClass = 'bg-indigo-500/[0.05] dark:bg-indigo-300/[0.07]';
            }

            const rightBorder =
              col === 2 || col === 5
                ? 'border-r-2 border-r-indigo-700/80 dark:border-r-violet-400/75'
                : col === 8
                  ? ''
                  : 'border-r border-r-indigo-200/85 dark:border-r-white/[0.11]';

            const bottomBorder =
              row === 2 || row === 5
                ? 'border-b-2 border-b-indigo-700/80 dark:border-b-violet-400/75'
                : row === 8
                  ? ''
                  : 'border-b border-b-indigo-200/85 dark:border-b-white/[0.11]';

            // Preserve original number colors & full opacity — never fade or recolor correct entries
            const textColorClass = isClue
              ? 'text-slate-900 dark:text-white'
              : isWrong
                ? 'text-rose-600 dark:text-rose-300'
                : 'text-indigo-700 dark:text-sky-300';

            // Slightly bolder consistent weight across all 81 cells
            const weightClass = isClue || isMatching || isSelected ? 'font-extrabold' : 'font-bold';

            return (
              <button
                key={idx}
                type="button"
                role="gridcell"
                data-testid={`sudoku-cell-${idx}`}
                data-matching={isMatching ? 'true' : 'false'}
                data-correct-line={isCorrectRowOrCol ? 'true' : 'false'}
                data-line-completed={isLineCompleted ? 'true' : 'false'}
                aria-label={`Row ${row + 1}, Column ${col + 1}, ${val ? val : 'empty'}${isClue ? ', fixed clue' : ''}${isWrong ? ', incorrect' : ''}${isLineCompleted ? ', completed line' : ''}`}
                aria-selected={isSelected}
                onClick={() => onSelectIndex(idx)}
                className={`relative flex items-center justify-center font-mono text-[1.25rem] sm:text-[1.65rem] md:text-[1.8rem] leading-none tabular-nums transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${bgClass} ${rightBorder} ${bottomBorder} ${textColorClass} ${weightClass}`}
              >
                {val !== 0 ? (
                  <span data-digit="true" className="opacity-100 leading-none">
                    {val}
                  </span>
                ) : cellNotes.length > 0 ? (
                  <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 text-[9px] sm:text-[10px] leading-none text-indigo-500/80 dark:text-indigo-200/70 font-bold">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n} className="flex items-center justify-center">
                        {cellNotes.includes(n) ? n : ''}
                      </span>
                    ))}
                  </div>
                ) : null}
                {isWrong && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.8)]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Controls Row */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 w-full">
        <button
          type="button"
          onClick={onErase}
          disabled={disabled || selectedIndex === null}
          className="gaming-btn-secondary px-4 py-2.5 rounded-xl text-sm whitespace-nowrap"
        >
          <Eraser className="w-4 h-4" />
          <span>Erase</span>
        </button>

        <button
          type="button"
          onClick={onToggleNotesMode}
          disabled={disabled}
          aria-pressed={notesMode}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold hover:-translate-y-0.5 active:translate-y-0 transition-all whitespace-nowrap disabled:opacity-45 ${
            notesMode
              ? 'border-transparent bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-[0_8px_22px_-8px_rgba(99,102,241,0.75)]'
              : 'border-indigo-200 dark:border-white/[0.16] bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-white/[0.12]'
          }`}
        >
          <Pencil className="w-4 h-4" />
          <span>Notes {notesMode ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 dark:border-white/[0.16] bg-white/85 dark:bg-white/[0.06] text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-400/50 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-45 transition-all whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Board</span>
        </button>
      </div>

      {/* Tactile Number Selection Pad 1-9 */}
      <div className="grid grid-cols-9 gap-1.5 sm:gap-2 w-full">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
          const isComplete = digitCounts[num] >= 9;
          const isActiveDigit = selectedValue === num;
          return (
            <button
              key={num}
              type="button"
              disabled={disabled || selectedIndex === null}
              aria-label={`Enter number ${num}`}
              onClick={() => onEnterDigit(num)}
              className={`flex flex-col items-center justify-center min-h-[50px] sm:min-h-[56px] rounded-xl border font-mono text-lg sm:text-xl tabular-nums transition-all duration-150 hover:-translate-y-0.5 active:scale-95 disabled:opacity-40 backdrop-blur-md ${
                isActiveDigit
                  ? 'border-transparent bg-gradient-to-b from-violet-600 to-indigo-600 text-white font-extrabold shadow-[0_8px_24px_-8px_rgba(99,102,241,0.85)]'
                  : isComplete
                    ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-bold'
                    : 'border-indigo-200/90 dark:border-white/[0.14] bg-white/85 dark:bg-[#151231]/85 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-sky-400/60 hover:bg-indigo-50 dark:hover:bg-violet-500/20 font-bold'
              }`}
            >
              <span>{num}</span>
              <span
                className={`text-[10px] font-sans font-bold leading-none mt-0.5 ${
                  isActiveDigit
                    ? 'text-indigo-100'
                    : isComplete
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-indigo-200/65'
                }`}
              >
                {9 - digitCounts[num] > 0 ? 9 - digitCounts[num] : '✓'}
              </span>
            </button>
          );
        })}
      </div>

      {invalidIndices.length > 0 && (
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-sm font-bold text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {invalidIndices.length} incorrect {invalidIndices.length === 1 ? 'entry' : 'entries'} highlighted for review.
          </span>
        </div>
      )}
    </div>
  );
}
