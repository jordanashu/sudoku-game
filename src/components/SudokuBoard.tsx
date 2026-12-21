import { useEffect, useMemo } from 'react';
import { Eraser, Pencil, RotateCcw, AlertCircle } from 'lucide-react';
import { findConflicts } from '../lib/sudoku.ts';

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
}: SudokuBoardProps) {
  const conflicts = useMemo(() => findConflicts(boardState), [boardState]);
  const invalidSet = useMemo(() => new Set(invalidIndices), [invalidIndices]);

  const selectedValue = selectedIndex !== null ? boardState[selectedIndex] : 0;
  const selectedRow = selectedIndex !== null ? Math.floor(selectedIndex / 9) : -1;
  const selectedCol = selectedIndex !== null ? selectedIndex % 9 : -1;
  const selectedBox =
    selectedRow >= 0 ? Math.floor(selectedRow / 3) * 3 + Math.floor(selectedCol / 3) : -1;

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
      if (disabled) return;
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
    <div className="flex flex-col items-center gap-5 w-full max-w-[520px] mx-auto">
      {/* 9x9 Grid */}
      <div
        role="grid"
        aria-label="9 by 9 Sudoku board"
        className="w-full aspect-square grid grid-cols-9 rounded-xl overflow-hidden border-2 border-slate-900 dark:border-slate-300 bg-white dark:bg-slate-900 shadow-sm select-none"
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
          const isMatching =
            selectedValue > 0 && val === selectedValue && !isSelected;
          const isWrong = !isClue && val !== 0 && (invalidSet.has(idx) || conflicts.has(idx));
          const isClueConflict = isClue && conflicts.has(idx);
          const cellNotes = notes[idx] ?? [];

          let bgClass = 'bg-white dark:bg-slate-900';
          if (isSelected) {
            bgClass = 'bg-indigo-100 dark:bg-indigo-900/60 ring-2 ring-inset ring-indigo-600 dark:ring-indigo-400 z-10';
          } else if (isWrong) {
            bgClass = 'bg-rose-50 dark:bg-rose-950/60';
          } else if (isMatching) {
            bgClass = 'bg-indigo-50 dark:bg-indigo-950/50';
          } else if (isPeer) {
            bgClass = 'bg-slate-100/90 dark:bg-slate-800/70';
          }

          const rightBorder =
            col === 2 || col === 5
              ? 'border-r-2 border-r-slate-900 dark:border-r-slate-400'
              : col === 8
                ? ''
                : 'border-r border-r-slate-200 dark:border-r-slate-700';

          const bottomBorder =
            row === 2 || row === 5
              ? 'border-b-2 border-b-slate-900 dark:border-b-slate-400'
              : row === 8
                ? ''
                : 'border-b border-b-slate-200 dark:border-b-slate-700';

          const textClass = isClue
            ? isClueConflict
              ? 'text-rose-700 dark:text-rose-300 font-bold'
              : 'text-slate-900 dark:text-slate-100 font-bold'
            : isWrong
              ? 'text-rose-600 dark:text-rose-400 font-semibold'
              : 'text-indigo-700 dark:text-indigo-300 font-semibold';

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              data-testid={`sudoku-cell-${idx}`}
              aria-label={`Row ${row + 1}, Column ${col + 1}, ${val ? val : 'empty'}${isClue ? ', fixed clue' : ''}${isWrong ? ', incorrect' : ''}`}
              aria-selected={isSelected}
              onClick={() => onSelectIndex(idx)}
              className={`relative flex items-center justify-center font-mono text-lg sm:text-2xl tabular-nums transition-colors duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${bgClass} ${rightBorder} ${bottomBorder} ${textClass} ${recentlyUpdatedIndex === idx ? 'sudoku-cell-pop' : ''}`}
            >
              {val !== 0 ? (
                <span>{val}</span>
              ) : cellNotes.length > 0 ? (
                <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 text-[9px] sm:text-[10px] leading-none text-slate-500 dark:text-slate-400 font-medium">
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
                  className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Action Controls Row */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 w-full">
        <button
          type="button"
          onClick={onErase}
          disabled={disabled || selectedIndex === null}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <Eraser className="w-4 h-4" />
          <span>Erase</span>
        </button>

        <button
          type="button"
          onClick={onToggleNotesMode}
          disabled={disabled}
          aria-pressed={notesMode}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap ${
            notesMode
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Pencil className="w-4 h-4" />
          <span>Notes {notesMode ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Board</span>
        </button>
      </div>

      {/* Number Selection Pad 1-9 */}
      <div className="grid grid-cols-9 gap-1.5 sm:gap-2 w-full">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
          const isComplete = digitCounts[num] >= 9;
          return (
            <button
              key={num}
              type="button"
              disabled={disabled || selectedIndex === null}
              aria-label={`Enter number ${num}`}
              onClick={() => onEnterDigit(num)}
              className={`flex flex-col items-center justify-center min-h-[48px] sm:min-h-[54px] rounded-lg border font-mono text-lg sm:text-xl font-semibold tabular-nums transition-all duration-100 active:scale-95 disabled:opacity-40 ${
                isComplete
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
              }`}
            >
              <span>{num}</span>
              <span className="text-[10px] font-sans font-normal text-slate-500 dark:text-slate-400 leading-none mt-0.5">
                {9 - digitCounts[num] > 0 ? 9 - digitCounts[num] : '✓'}
              </span>
            </button>
          );
        })}
      </div>

      {invalidIndices.length > 0 && (
        <div
          role="status"
          className="inline-flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300"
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
