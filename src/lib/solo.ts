import {
  DIFFICULTY_TARGET_CLUES,
  evaluateBoard,
  generateSudoku,
  type Difficulty,
} from './sudoku.ts';

export const SOLO_STORAGE_KEY = 'sudoku_solo_game_v1';
export const SOLO_STATS_KEY = 'sudoku_solo_stats_v1';

export type SoloTimerOption = 5 | 10 | 15 | 20 | 30 | 0; // 0 = Unlimited

export interface SoloTimerChoice {
  minutes: SoloTimerOption;
  label: string;
}

export const SOLO_TIMER_CHOICES: SoloTimerChoice[] = [
  { minutes: 5, label: '5 min' },
  { minutes: 10, label: '10 min' },
  { minutes: 15, label: '15 min' },
  { minutes: 20, label: '20 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 0, label: 'Unlimited' },
];

export const SOLO_DIFFICULTY_META: Array<{
  id: Difficulty;
  label: string;
  clues: number;
  tagline: string;
  accent: string;
}> = [
  {
    id: 'easy',
    label: 'Easy',
    clues: DIFFICULTY_TARGET_CLUES.easy,
    tagline: 'Great for warm-ups',
    accent: 'from-emerald-400 to-teal-500',
  },
  {
    id: 'medium',
    label: 'Medium',
    clues: DIFFICULTY_TARGET_CLUES.medium,
    tagline: 'Balanced daily challenge',
    accent: 'from-sky-400 to-blue-600',
  },
  {
    id: 'hard',
    label: 'Hard',
    clues: DIFFICULTY_TARGET_CLUES.hard,
    tagline: 'Sharpen your strategy',
    accent: 'from-violet-500 to-indigo-600',
  },
  {
    id: 'expert',
    label: 'Expert',
    clues: DIFFICULTY_TARGET_CLUES.expert,
    tagline: 'Master-level logic test',
    accent: 'from-fuchsia-500 to-rose-500',
  },
];

export type SoloGameStatus = 'playing' | 'completed' | 'time_up';

export interface SoloGameState {
  id: string;
  playerName: string;
  difficulty: Difficulty;
  timerMinutes: SoloTimerOption;
  durationSeconds: number; // 0 when Unlimited
  puzzle: number[];
  solution: number[];
  boardState: number[];
  notes: Record<number, number[]>;
  totalMistakes: number;
  elapsedSec: number;
  status: SoloGameStatus;
  createdAt: string;
}

export interface SoloBestStats {
  totalSolved: number;
  bestTimeByDifficulty: Partial<Record<Difficulty, number>>;
}

export function createSoloGame(
  difficulty: Difficulty,
  timerMinutes: SoloTimerOption,
  playerName: string = '',
  rng?: () => number,
): SoloGameState {
  const generated = generateSudoku(difficulty, rng);
  return {
    id: `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
    playerName: playerName.trim().slice(0, 60),
    difficulty,
    timerMinutes,
    durationSeconds: timerMinutes > 0 ? timerMinutes * 60 : 0,
    puzzle: generated.puzzle,
    solution: generated.solution,
    boardState: generated.puzzle.slice(),
    notes: {},
    totalMistakes: 0,
    elapsedSec: 0,
    status: 'playing',
    createdAt: new Date().toISOString(),
  };
}

export function applySoloMove(
  game: SoloGameState,
  cellIndex: number,
  digit: number,
): {
  next: SoloGameState;
  wasMistake: boolean;
  wasCorrect: boolean;
  justCompleted: boolean;
} {
  if (game.status !== 'playing') {
    return { next: game, wasMistake: false, wasCorrect: false, justCompleted: false };
  }
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= 81) {
    return { next: game, wasMistake: false, wasCorrect: false, justCompleted: false };
  }
  if (game.puzzle[cellIndex] !== 0) {
    return { next: game, wasMistake: false, wasCorrect: false, justCompleted: false };
  }
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) {
    return { next: game, wasMistake: false, wasCorrect: false, justCompleted: false };
  }

  const prevValue = game.boardState[cellIndex];
  if (prevValue === digit) {
    return { next: game, wasMistake: false, wasCorrect: false, justCompleted: false };
  }

  const nextBoard = game.boardState.slice();
  nextBoard[cellIndex] = digit;

  let nextMistakes = game.totalMistakes;
  let wasMistake = false;
  let wasCorrect = false;
  if (digit !== 0) {
    if (digit === game.solution[cellIndex]) {
      wasCorrect = true;
    } else {
      wasMistake = true;
      nextMistakes++;
    }
  }

  let nextNotes = game.notes;
  if (digit !== 0 && game.notes[cellIndex]) {
    nextNotes = { ...game.notes };
    delete nextNotes[cellIndex];
  }

  const evaluation = evaluateBoard(game.puzzle, game.solution, nextBoard, nextMistakes);
  const justCompleted = evaluation.isComplete;

  return {
    next: {
      ...game,
      boardState: nextBoard,
      notes: nextNotes,
      totalMistakes: nextMistakes,
      status: justCompleted ? 'completed' : 'playing',
    },
    wasMistake,
    wasCorrect,
    justCompleted,
  };
}

export function resetSoloGame(game: SoloGameState): SoloGameState {
  if (game.status !== 'playing') return game;
  return {
    ...game,
    boardState: game.puzzle.slice(),
    notes: {},
  };
}

export function isValidSoloState(value: unknown): value is SoloGameState {
  if (!value || typeof value !== 'object') return false;
  const g = value as Partial<SoloGameState>;
  const validDiff =
    g.difficulty === 'easy' ||
    g.difficulty === 'medium' ||
    g.difficulty === 'hard' ||
    g.difficulty === 'expert';
  const validBoard = (arr: unknown) =>
    Array.isArray(arr) &&
    arr.length === 81 &&
    arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 9);
  const validStatus =
    g.status === 'playing' || g.status === 'completed' || g.status === 'time_up';
  const validTimer =
    typeof g.timerMinutes === 'number' &&
    [0, 5, 10, 15, 20, 30].includes(g.timerMinutes);

  return Boolean(
    typeof g.id === 'string' &&
      validDiff &&
      validTimer &&
      validBoard(g.puzzle) &&
      validBoard(g.solution) &&
      validBoard(g.boardState) &&
      typeof g.totalMistakes === 'number' &&
      g.totalMistakes >= 0 &&
      typeof g.elapsedSec === 'number' &&
      g.elapsedSec >= 0 &&
      validStatus,
  );
}

export function loadSoloGame(): SoloGameState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SOLO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidSoloState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSoloGame(game: SoloGameState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOLO_STORAGE_KEY, JSON.stringify(game));
  } catch {
    // Ignore quota or restricted browsing errors
  }
}

export function clearSoloGame(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SOLO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSoloBestStats(): SoloBestStats {
  if (typeof window === 'undefined') return { totalSolved: 0, bestTimeByDifficulty: {} };
  try {
    const raw = window.localStorage.getItem(SOLO_STATS_KEY);
    if (!raw) return { totalSolved: 0, bestTimeByDifficulty: {} };
    const parsed = JSON.parse(raw) as Partial<SoloBestStats>;
    return {
      totalSolved: typeof parsed.totalSolved === 'number' ? Math.max(0, parsed.totalSolved) : 0,
      bestTimeByDifficulty:
        parsed.bestTimeByDifficulty && typeof parsed.bestTimeByDifficulty === 'object'
          ? parsed.bestTimeByDifficulty
          : {},
    };
  } catch {
    return { totalSolved: 0, bestTimeByDifficulty: {} };
  }
}

export function recordSoloCompletion(
  difficulty: Difficulty,
  completionSec: number,
): { stats: SoloBestStats; isNewBest: boolean } {
  const current = loadSoloBestStats();
  const prevBest = current.bestTimeByDifficulty[difficulty];
  const isNewBest = prevBest === undefined || completionSec < prevBest;
  const next: SoloBestStats = {
    totalSolved: current.totalSolved + 1,
    bestTimeByDifficulty: {
      ...current.bestTimeByDifficulty,
      [difficulty]: isNewBest ? Math.max(1, completionSec) : prevBest,
    },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SOLO_STATS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return { stats: next, isNewBest };
}
