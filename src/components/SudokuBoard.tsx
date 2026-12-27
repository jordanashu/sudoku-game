import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Eraser, Pencil, RotateCcw, AlertCircle } from 'lucide-react';
import { findConflicts } from '../lib/sudoku.ts';
import { LineCompletionConfetti } from './GameMotion.tsx';
import { BorderBeam } from './MagicUi.tsx';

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
  onLineCompleted?: () => void;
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
  onLineCompleted,
}: SudokuBoardProps) {
  const reduced = useReducedMotion();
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
      onLineCompleted?.();
    } else if (lastCorrectIndex !== null) {
      prevCompletedRef.current = {
        rows: new Set(completedRows),
        cols: new Set(completedCols),
      };
    }
  }, [completedRows, completedCols, lastCorrectIndex, disabled, onLineCompleted]);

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
    <div className="flex flex-col items-center gap-3.5 sm:gap-4 w-full max-w-[492px] mx-auto">
      {/* Pastel Anime Rounded 9x9 Grid Frame with Magic UI Border Beam */}
      <div className="relative w-full">
        <LineCompletionConfetti burstKey={confettiKey} />

        {/* Ambient pastel lavender-to-cyan soft underglow */}
        <div
          aria-hidden="true"
          className="absolute -inset-2.5 rounded-[2rem] bg-gradient-to-tr from-violet-400/28 via-blue-400/18 to-cyan-300/28 blur-2xl pointer-events-none"
        />

        <div className="relative rounded-[1.5rem] sm:rounded-[1.75rem] p-2 sm:p-2.5 bg-gradient-to-br from-violet-200/80 via-indigo-100/80 to-cyan-100/85 dark:from-[#211a4f]/90 dark:via-[#191442]/92 dark:to-[#102647]/90 border border-violet-300/70 dark:border-violet-300/25 shadow-[0_22px_58px_-22px_rgba(124,58,237,0.42)] dark:shadow-[0_26px_68px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl select-none">
          <BorderBeam durationSec={11} />

          <div
            role="grid"
            aria-label="9 by 9 Sudoku board"
            className="relative w-full aspect-square grid grid-cols-3 grid-rows-3 gap-[5px] sm:gap-[7px]"
          >
            {Array.from({ length: 9 }, (_, box) => {
              const boxRow = Math.floor(box / 3);
              const boxCol = box % 3;
              const isCheckerAlt = (boxRow + boxCol) % 2 === 1;

              return (
                <div
                  key={box}
                  role="rowgroup"
                  className={`grid grid-cols-3 grid-rows-3 gap-[3px] sm:gap-[4px] p-[3px] sm:p-[4px] rounded-[12px] sm:rounded-[16px] ${
                    isCheckerAlt
                      ? 'bg-violet-300/35 dark:bg-violet-400/[0.11]'
                      : 'bg-sky-200/38 dark:bg-cyan-300/[0.08]'
                  }`}
                >
                  {Array.from({ length: 9 }, (_, cellInBox) => {
                    const row = boxRow * 3 + Math.floor(cellInBox / 3);
                    const col = boxCol * 3 + (cellInBox % 3);
                    const idx = row * 9 + col;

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
                    const isWrong =
                      !isClue && val !== 0 && (invalidSet.has(idx) || conflicts.has(idx));
                    const isRecentlyPlaced = recentlyUpdatedIndex === idx && val !== 0 && !isClue;
                    const cellNotes = notes[idx] ?? [];

                    // Tactile rounded cell surfaces with bold colorful selected & matching highlights
                    let cellSurfaceClass =
                      'bg-white/95 dark:bg-[#110e2d]/92 shadow-[0_1px_2px_rgba(79,70,229,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:bg-violet-50/90 dark:hover:bg-[#1f194b]';

                    if (isSelected && isWrong) {
                      cellSurfaceClass =
                        'bg-gradient-to-br from-rose-200 via-violet-100 to-rose-100 dark:from-rose-500/45 dark:via-violet-500/35 dark:to-rose-500/40 ring-2 ring-rose-500 dark:ring-rose-300 shadow-[0_0_20px_-4px_rgba(244,63,94,0.68)] z-10';
                    } else if (isSelected) {
                      cellSurfaceClass =
                        'bg-gradient-to-br from-violet-200 via-blue-100 to-cyan-100 dark:from-violet-500/50 dark:via-indigo-500/45 dark:to-cyan-500/40 ring-2 ring-violet-500 dark:ring-cyan-300 shadow-[0_0_20px_-4px_rgba(103,232,249,0.75)] z-10';
                    } else if (isWrong) {
                      cellSurfaceClass =
                        'bg-rose-100/95 dark:bg-rose-500/28 ring-1 ring-rose-400/70 dark:ring-rose-400/60';
                    } else if (isMatching) {
                      cellSurfaceClass =
                        'bg-gradient-to-br from-cyan-100/95 to-violet-100/95 dark:from-cyan-400/30 dark:to-violet-400/30 ring-1 ring-cyan-400/70 dark:ring-cyan-300/60';
                    } else if (isLineCompleted) {
                      cellSurfaceClass =
                        'bg-emerald-100/85 dark:bg-emerald-400/22 sudoku-line-complete';
                    } else if (isCorrectRowOrCol) {
                      cellSurfaceClass =
                        'bg-emerald-50/90 dark:bg-emerald-400/[0.14]';
                    } else if (isPeer) {
                      cellSurfaceClass =
                        'bg-violet-100/75 dark:bg-violet-400/[0.16]';
                    }

                    // Crisp high-contrast digit colors
                    const textColorClass = isClue
                      ? 'text-slate-900 dark:text-white'
                      : isWrong
                        ? 'text-rose-600 dark:text-rose-200'
                        : isSelected || isMatching
                          ? 'text-indigo-900 dark:text-cyan-100'
                          : 'text-violet-700 dark:text-cyan-300';

                    const weightClass =
                      isClue || isMatching || isSelected ? 'font-extrabold' : 'font-bold';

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
                        className={`relative flex items-center justify-center rounded-[7px] sm:rounded-[10px] font-mono text-[1.22rem] sm:text-[1.6rem] md:text-[1.78rem] leading-none tabular-nums transition-colors transition-shadow duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${cellSurfaceClass} ${textColorClass} ${weightClass}`}
                      >
                        {val !== 0 ? (
                          isRecentlyPlaced && !reduced ? (
                            <motion.span
                              key={`${idx}-${val}`}
                              data-digit="true"
                              initial={{ scale: 0.58, opacity: 0.5 }}
                              animate={{ scale: [0.58, 1.14, 1], opacity: 1 }}
                              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                              className="opacity-100 leading-none"
                            >
                              {val}
                            </motion.span>
                          ) : (
                            <span data-digit="true" className="opacity-100 leading-none">
                              {val}
                            </span>
                          )
                        ) : cellNotes.length > 0 ? (
                          <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-[2px] text-[8px] sm:text-[10px] leading-none text-violet-600/85 dark:text-cyan-200/75 font-bold">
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
                            className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-300 shadow-[0_0_6px_rgba(244,63,94,0.85)]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tactile Action Controls Row */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 w-full">
        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.95 }}
          onClick={onErase}
          disabled={disabled || selectedIndex === null}
          className="gaming-btn-secondary px-4 py-2.5 rounded-xl text-sm whitespace-nowrap"
        >
          <Eraser className="w-4 h-4" />
          <span>Erase</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.95 }}
          onClick={onToggleNotesMode}
          disabled={disabled}
          aria-pressed={notesMode}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold hover:-translate-y-0.5 active:translate-y-0 transition-all whitespace-nowrap disabled:opacity-45 ${
            notesMode
              ? 'border-transparent bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-500 text-white shadow-[0_8px_22px_-8px_rgba(124,58,237,0.75)]'
              : 'border-violet-200 dark:border-violet-200/[0.18] bg-white/88 dark:bg-white/[0.07] text-slate-800 dark:text-slate-100 hover:bg-violet-50 dark:hover:bg-white/[0.13]'
          }`}
        >
          <Pencil className="w-4 h-4" />
          <span>Notes {notesMode ? 'On' : 'Off'}</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.95 }}
          onClick={onReset}
          disabled={disabled}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-violet-200 dark:border-violet-200/[0.18] bg-white/88 dark:bg-white/[0.07] text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-400/50 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-45 transition-all whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Board</span>
        </motion.button>
      </div>

      {/* Tactile Pastel Number Selection Pad 1-9 */}
      <div className="grid grid-cols-9 gap-1.5 sm:gap-2 w-full">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
          const isComplete = digitCounts[num] >= 9;
          const isActiveDigit = selectedValue === num;
          return (
            <motion.button
              key={num}
              type="button"
              whileTap={reduced ? undefined : { scale: 0.92 }}
              whileHover={reduced || disabled || selectedIndex === null ? undefined : { y: -2 }}
              disabled={disabled || selectedIndex === null}
              aria-label={`Enter number ${num}`}
              onClick={() => onEnterDigit(num)}
              className={`flex flex-col items-center justify-center min-h-[52px] sm:min-h-[58px] rounded-xl sm:rounded-2xl border font-mono text-lg sm:text-xl tabular-nums transition-colors transition-shadow duration-150 disabled:opacity-65 disabled:saturate-75 backdrop-blur-md ${
                isActiveDigit
                  ? 'border-transparent bg-gradient-to-b from-violet-500 via-indigo-500 to-cyan-500 text-white font-extrabold shadow-[0_10px_24px_-8px_rgba(34,211,238,0.72)]'
                  : isComplete
                    ? 'border-emerald-300/70 dark:border-emerald-400/45 bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 font-bold'
                    : 'border-violet-200/90 dark:border-violet-200/[0.16] bg-white/95 dark:bg-[#17123a]/95 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-cyan-300/65 hover:bg-violet-50 dark:hover:bg-violet-500/22 font-bold shadow-[0_4px_14px_-8px_rgba(124,58,237,0.28)]'
              }`}
            >
              <span>{num}</span>
              <span
                className={`text-[10px] font-sans font-bold leading-none mt-0.5 ${
                  isActiveDigit
                    ? 'text-cyan-50'
                    : isComplete
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-indigo-200/70'
                }`}
              >
                {9 - digitCounts[num] > 0 ? 9 - digitCounts[num] : '✓'}
              </span>
            </motion.button>
          );
        })}
      </div>

      {invalidIndices.length > 0 && (
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/12 px-4 py-2 text-sm font-bold text-rose-700 dark:text-rose-200"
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
