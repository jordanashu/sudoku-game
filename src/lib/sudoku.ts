export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface GeneratedPuzzle {
  puzzle: number[]; // length 81, 0 = empty
  solution: number[]; // length 81, 1..9
  difficulty: Difficulty;
  cluesCount: number;
  editableCount: number;
}

export interface AttemptEvaluation {
  correctEntries: number;
  incorrectEntries: number;
  filledEditable: number;
  totalEditable: number;
  isComplete: boolean;
  score: number;
  accuracy: number;
  invalidIndices: number[];
}

export interface RankableAttempt {
  participantId: number;
  studentName: string;
  className: string;
  status: 'completed' | 'incomplete';
  completionTimeSec: number | null;
  incorrectEntries: number;
  totalMistakes: number;
  correctEntries: number;
  totalEditable: number;
  score: number;
  accuracy: number;
}

export interface RankedResult extends RankableAttempt {
  rank: number;
}

export const DIFFICULTY_TARGET_CLUES: Record<Difficulty, number> = {
  easy: 44,
  medium: 36,
  hard: 30,
  expert: 25,
};

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isValidPlacement(
  board: number[],
  row: number,
  col: number,
  num: number,
): boolean {
  for (let i = 0; i < 9; i++) {
    if (board[row * 9 + i] === num) return false;
    if (board[i * 9 + col] === num) return false;
  }
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (board[(boxRow + r) * 9 + (boxCol + c)] === num) return false;
    }
  }
  return true;
}

export function isValidSolvedBoard(board: number[]): boolean {
  if (board.length !== 81) return false;
  for (let i = 0; i < 9; i++) {
    const rowSet = new Set<number>();
    const colSet = new Set<number>();
    const boxSet = new Set<number>();
    const br = Math.floor(i / 3) * 3;
    const bc = (i % 3) * 3;
    for (let j = 0; j < 9; j++) {
      const rv = board[i * 9 + j];
      const cv = board[j * 9 + i];
      const bv = board[(br + Math.floor(j / 3)) * 9 + (bc + (j % 3))];
      if (rv < 1 || rv > 9 || cv < 1 || cv > 9 || bv < 1 || bv > 9) return false;
      if (rowSet.has(rv) || colSet.has(cv) || boxSet.has(bv)) return false;
      rowSet.add(rv);
      colSet.add(cv);
      boxSet.add(bv);
    }
  }
  return true;
}

function fillBoard(board: number[], rng: () => number): boolean {
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0) {
      const row = Math.floor(i / 9);
      const col = i % 9;
      const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
      for (const n of nums) {
        if (isValidPlacement(board, row, col, n)) {
          board[i] = n;
          if (fillBoard(board, rng)) return true;
          board[i] = 0;
        }
      }
      return false;
    }
  }
  return true;
}

export function countSolutions(
  board: number[],
  limit: number = 2,
): number {
  const work = board.slice();
  let solutions = 0;

  function solve(): boolean {
    let bestIdx = -1;
    let bestCandidates: number[] = [];

    for (let i = 0; i < 81; i++) {
      if (work[i] !== 0) continue;
      const row = Math.floor(i / 9);
      const col = i % 9;
      const candidates: number[] = [];
      for (let n = 1; n <= 9; n++) {
        if (isValidPlacement(work, row, col, n)) {
          candidates.push(n);
        }
      }
      if (candidates.length === 0) return false;
      if (bestIdx === -1 || candidates.length < bestCandidates.length) {
        bestIdx = i;
        bestCandidates = candidates;
        if (candidates.length === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return solutions >= limit;
    }

    for (const n of bestCandidates) {
      work[bestIdx] = n;
      if (solve()) {
        work[bestIdx] = 0;
        return true;
      }
      work[bestIdx] = 0;
    }
    return false;
  }

  solve();
  return solutions;
}

export function generateSudoku(
  difficulty: Difficulty,
  rng: () => number = Math.random,
): GeneratedPuzzle {
  const solution = Array<number>(81).fill(0);
  fillBoard(solution, rng);

  const puzzle = solution.slice();
  const targetClues = DIFFICULTY_TARGET_CLUES[difficulty];
  const rowCounts = Array<number>(9).fill(9);
  const colCounts = Array<number>(9).fill(9);
  const remaining = new Set<number>(
    shuffle(
      Array.from({ length: 81 }, (_, i) => i),
      rng,
    ),
  );

  let clues = 81;
  while (clues > targetClues && remaining.size > 0) {
    // Pick the candidate cell whose row + column currently hold the most clues
    let bestIdx = -1;
    let bestWeight = -1;
    let checked = 0;
    for (const idx of remaining) {
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      const weight = rowCounts[r] + colCounts[c];
      if (weight > bestWeight) {
        bestWeight = weight;
        bestIdx = idx;
      }
      checked++;
      if (checked >= 24 && bestWeight >= 14) break;
    }

    if (bestIdx === -1) break;
    remaining.delete(bestIdx);

    const saved = puzzle[bestIdx];
    puzzle[bestIdx] = 0;

    if (countSolutions(puzzle, 2) !== 1) {
      puzzle[bestIdx] = saved;
      continue;
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    rowCounts[r]--;
    colCounts[c]--;
    clues--;
  }

  return {
    puzzle,
    solution,
    difficulty,
    cluesCount: clues,
    editableCount: 81 - clues,
  };
}

export function getPuzzleSignature(puzzle: number[]): string {
  return puzzle.join('');
}

/**
 * Applies valid Sudoku symmetry transformations (digit relabeling, band/stack
 * row & column swaps, and optional transpose) identically to both puzzle and
 * solution. Preserves solvability, single-solution uniqueness, clue count, and
 * logical difficulty while producing a distinct number arrangement in O(81).
 */
export function transformSudokuPair(
  basePuzzle: number[],
  baseSolution: number[],
  rng: () => number = Math.random,
): { puzzle: number[]; solution: number[] } {
  const perm = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  const digitMap = [0, ...perm];

  const bandOrder = shuffle([0, 1, 2], rng);
  const stackOrder = shuffle([0, 1, 2], rng);

  const rows: number[] = [];
  for (const band of bandOrder) {
    const inner = shuffle([0, 1, 2], rng);
    for (const r of inner) rows.push(band * 3 + r);
  }

  const cols: number[] = [];
  for (const stack of stackOrder) {
    const inner = shuffle([0, 1, 2], rng);
    for (const c of inner) cols.push(stack * 3 + c);
  }

  const transpose = rng() < 0.5;
  const puzzle = Array<number>(81).fill(0);
  const solution = Array<number>(81).fill(0);

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const srcR = rows[transpose ? c : r];
      const srcC = cols[transpose ? r : c];
      const srcIdx = srcR * 9 + srcC;
      const dstIdx = r * 9 + c;
      puzzle[dstIdx] = digitMap[basePuzzle[srcIdx]];
      solution[dstIdx] = digitMap[baseSolution[srcIdx]];
    }
  }

  return { puzzle, solution };
}

/**
 * Generates a unique, valid, single-solution puzzle variant for a participant
 * that does not collide with any puzzle signature already assigned in the room.
 */
export function generateUniquePuzzleVariant(
  basePuzzle: number[],
  baseSolution: number[],
  existingSignatures: Set<string>,
  difficulty: Difficulty,
  rng: () => number = Math.random,
  maxTransformAttempts: number = 40,
): GeneratedPuzzle {
  const hasValidBase =
    basePuzzle.length === 81 &&
    baseSolution.length === 81 &&
    isValidSolvedBoard(baseSolution);

  if (hasValidBase) {
    for (let i = 0; i < maxTransformAttempts; i++) {
      const variant = transformSudokuPair(basePuzzle, baseSolution, rng);
      const sig = getPuzzleSignature(variant.puzzle);
      if (!existingSignatures.has(sig)) {
        const cluesCount = variant.puzzle.reduce((acc, v) => acc + (v !== 0 ? 1 : 0), 0);
        return {
          puzzle: variant.puzzle,
          solution: variant.solution,
          difficulty,
          cluesCount,
          editableCount: 81 - cluesCount,
        };
      }
    }
  }

  // Fallback: generate a fresh independent unique-solution board
  for (let i = 0; i < 8; i++) {
    const fresh = generateSudoku(difficulty, rng);
    const sig = getPuzzleSignature(fresh.puzzle);
    if (!existingSignatures.has(sig)) {
      return fresh;
    }
  }

  throw new Error('Could not generate a unique Sudoku puzzle variant for this participant.');
}

export function findConflicts(board: number[]): Set<number> {
  const conflicts = new Set<number>();

  for (let i = 0; i < 81; i++) {
    const val = board[i];
    if (val === 0) continue;
    const row = Math.floor(i / 9);
    const col = i % 9;

    // Row & Column
    for (let j = 0; j < 9; j++) {
      const rIdx = row * 9 + j;
      if (rIdx !== i && board[rIdx] === val) {
        conflicts.add(i);
        conflicts.add(rIdx);
      }
      const cIdx = j * 9 + col;
      if (cIdx !== i && board[cIdx] === val) {
        conflicts.add(i);
        conflicts.add(cIdx);
      }
    }

    // 3x3 box
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const bIdx = (boxRow + r) * 9 + (boxCol + c);
        if (bIdx !== i && board[bIdx] === val) {
          conflicts.add(i);
          conflicts.add(bIdx);
        }
      }
    }
  }

  return conflicts;
}

export function evaluateBoard(
  puzzle: number[],
  solution: number[],
  board: number[],
  totalMistakes: number = 0,
): AttemptEvaluation {
  let correctEntries = 0;
  let incorrectEntries = 0;
  let totalEditable = 0;
  const invalidIndices: number[] = [];

  for (let i = 0; i < 81; i++) {
    if (puzzle[i] !== 0) continue;
    totalEditable++;
    const val = board[i] ?? 0;
    if (val === 0) continue;
    if (val === solution[i]) {
      correctEntries++;
    } else {
      incorrectEntries++;
      invalidIndices.push(i);
    }
  }

  const filledEditable = correctEntries + incorrectEntries;
  const isComplete = totalEditable > 0 && correctEntries === totalEditable && incorrectEntries === 0;
  const rawScore = totalEditable > 0 ? Math.round((correctEntries / totalEditable) * 100) : 0;
  const score = isComplete ? 100 : Math.min(99, Math.max(0, rawScore));

  const denominator = Math.max(1, correctEntries + Math.max(incorrectEntries, totalMistakes));
  const accuracy =
    filledEditable === 0 && totalMistakes === 0
      ? 0
      : Math.round((correctEntries / denominator) * 100);

  return {
    correctEntries,
    incorrectEntries,
    filledEditable,
    totalEditable,
    isComplete,
    score,
    accuracy,
    invalidIndices,
  };
}

export function sanitizeBoardAgainstPuzzle(
  puzzle: number[],
  candidate: number[],
): number[] {
  const result = Array<number>(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (puzzle[i] !== 0) {
      result[i] = puzzle[i];
    } else {
      const val = Number(candidate[i]);
      result[i] = Number.isInteger(val) && val >= 1 && val <= 9 ? val : 0;
    }
  }
  return result;
}

export function rankParticipants(attempts: RankableAttempt[]): RankedResult[] {
  const sorted = attempts.slice().sort((a, b) => {
    // 1. Completed participants always rank above incomplete
    if (a.status === 'completed' && b.status !== 'completed') return -1;
    if (b.status === 'completed' && a.status !== 'completed') return 1;

    if (a.status === 'completed' && b.status === 'completed') {
      // 2. Shortest completion time ranks first
      const ta = a.completionTimeSec ?? Number.MAX_SAFE_INTEGER;
      const tb = b.completionTimeSec ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;

      // 3. Fewest incorrect entries / mistakes as tie-breaker
      if (a.totalMistakes !== b.totalMistakes) return a.totalMistakes - b.totalMistakes;
      if (a.incorrectEntries !== b.incorrectEntries) return a.incorrectEntries - b.incorrectEntries;
    } else {
      // 4. Incomplete ranked by highest score / correct entries, then fewest mistakes
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctEntries !== a.correctEntries) return b.correctEntries - a.correctEntries;
      if (a.totalMistakes !== b.totalMistakes) return a.totalMistakes - b.totalMistakes;
    }

    return a.studentName.localeCompare(b.studentName);
  });

  return sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}
