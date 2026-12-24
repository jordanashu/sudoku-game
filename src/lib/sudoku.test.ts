import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countSolutions,
  evaluateBoard,
  findConflicts,
  generateSudoku,
  generateUniquePuzzleVariant,
  getPuzzleSignature,
  isValidSolvedBoard,
  rankParticipants,
  sanitizeBoardAgainstPuzzle,
  transformSudokuPair,
  type RankableAttempt,
} from './sudoku';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('generateSudoku creates valid unique-solution puzzles across difficulties', () => {
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const gen = generateSudoku(diff, seededRng(42));
    assert.equal(gen.puzzle.length, 81);
    assert.equal(gen.solution.length, 81);
    assert.equal(isValidSolvedBoard(gen.solution), true);
    assert.equal(countSolutions(gen.puzzle, 2), 1);
    assert.equal(gen.cluesCount + gen.editableCount, 81);
    for (let i = 0; i < 81; i++) {
      if (gen.puzzle[i] !== 0) {
        assert.equal(gen.puzzle[i], gen.solution[i]);
      }
    }
  }
});

test('findConflicts flags duplicate row, column, and box digits', () => {
  const board = Array<number>(81).fill(0);
  board[0] = 5;
  board[4] = 5; // same row
  board[18] = 5; // same column
  board[10] = 5; // same 3x3 box
  board[80] = 5; // safe cell

  const conflicts = findConflicts(board);
  assert.equal(conflicts.has(0), true);
  assert.equal(conflicts.has(4), true);
  assert.equal(conflicts.has(18), true);
  assert.equal(conflicts.has(10), true);
  assert.equal(conflicts.has(80), false);
});

test('evaluateBoard computes correct entries, invalid indices, score, and completion', () => {
  const gen = generateSudoku('easy', seededRng(7));
  const emptyIdx = gen.puzzle.findIndex((v) => v === 0);
  const wrongVal = gen.solution[emptyIdx] === 9 ? 1 : gen.solution[emptyIdx] + 1;

  const partialBoard = gen.puzzle.slice();
  partialBoard[emptyIdx] = wrongVal;
  const partialEval = evaluateBoard(gen.puzzle, gen.solution, partialBoard, 1);
  assert.equal(partialEval.isComplete, false);
  assert.equal(partialEval.incorrectEntries, 1);
  assert.deepEqual(partialEval.invalidIndices, [emptyIdx]);
  assert.equal(partialEval.score, 0);

  const solvedEval = evaluateBoard(gen.puzzle, gen.solution, gen.solution, 1);
  assert.equal(solvedEval.isComplete, true);
  assert.equal(solvedEval.score, 100);
  assert.equal(solvedEval.incorrectEntries, 0);
  assert.ok(solvedEval.accuracy > 90);
});

test('sanitizeBoardAgainstPuzzle prevents overwriting clue cells', () => {
  const gen = generateSudoku('easy', seededRng(11));
  const clueIdx = gen.puzzle.findIndex((v) => v !== 0);
  const tampered = gen.puzzle.slice();
  tampered[clueIdx] = gen.puzzle[clueIdx] === 9 ? 1 : gen.puzzle[clueIdx] + 1;
  const clean = sanitizeBoardAgainstPuzzle(gen.puzzle, tampered);
  assert.equal(clean[clueIdx], gen.puzzle[clueIdx]);
});

test('rankParticipants orders completions by time then mistakes, above incompletes', () => {
  const list: RankableAttempt[] = [
    {
      participantId: 1,
      studentName: 'Aman',
      className: '8A',
      status: 'incomplete',
      completionTimeSec: null,
      incorrectEntries: 0,
      totalMistakes: 2,
      correctEntries: 30,
      totalEditable: 37,
      score: 81,
      accuracy: 94,
    },
    {
      participantId: 2,
      studentName: 'Rahul',
      className: '8A',
      status: 'completed',
      completionTimeSec: 272,
      incorrectEntries: 0,
      totalMistakes: 3,
      correctEntries: 37,
      totalEditable: 37,
      score: 100,
      accuracy: 93,
    },
    {
      participantId: 3,
      studentName: 'Priya',
      className: '8A',
      status: 'completed',
      completionTimeSec: 272,
      incorrectEntries: 0,
      totalMistakes: 0,
      correctEntries: 37,
      totalEditable: 37,
      score: 100,
      accuracy: 100,
    },
    {
      participantId: 4,
      studentName: 'Zara',
      className: '8A',
      status: 'completed',
      completionTimeSec: 210,
      incorrectEntries: 0,
      totalMistakes: 1,
      correctEntries: 37,
      totalEditable: 37,
      score: 100,
      accuracy: 97,
    },
  ];

  const ranked = rankParticipants(list);
  assert.deepEqual(
    ranked.map((r) => [r.rank, r.studentName]),
    [
      [1, 'Zara'],
      [2, 'Priya'],
      [3, 'Rahul'],
      [4, 'Aman'],
    ],
  );
});

test('transformSudokuPair preserves validity, unique solution, and exact clue count', () => {
  const rng = seededRng(12345);
  const base = generateSudoku('medium', rng);

  for (let i = 0; i < 10; i++) {
    const transformed = transformSudokuPair(base.puzzle, base.solution, rng);
    assert.equal(transformed.puzzle.length, 81);
    assert.equal(transformed.solution.length, 81);
    assert.equal(isValidSolvedBoard(transformed.solution), true);
    assert.equal(countSolutions(transformed.puzzle, 2), 1);

    const clues = transformed.puzzle.filter((v) => v !== 0).length;
    assert.equal(clues, base.cluesCount);
    for (let cell = 0; cell < 81; cell++) {
      if (transformed.puzzle[cell] !== 0) {
        assert.equal(transformed.puzzle[cell], transformed.solution[cell]);
      }
    }
  }
});

test('generateUniquePuzzleVariant produces 100 unique puzzles quickly at the same difficulty', () => {
  const rng = seededRng(999);
  const base = generateSudoku('hard', rng);
  const seen = new Set<string>([getPuzzleSignature(base.puzzle)]);

  const start = Date.now();
  const variants = [];
  for (let i = 0; i < 100; i++) {
    const variant = generateUniquePuzzleVariant(
      base.puzzle,
      base.solution,
      seen,
      'hard',
      rng,
    );
    const sig = getPuzzleSignature(variant.puzzle);
    assert.equal(seen.has(sig), false, `Duplicate puzzle detected at participant ${i}`);
    seen.add(sig);
    assert.equal(variant.difficulty, 'hard');
    assert.equal(variant.cluesCount, base.cluesCount);
    assert.equal(variant.editableCount, base.editableCount);
    assert.equal(isValidSolvedBoard(variant.solution), true);
    variants.push(variant);
  }
  const elapsedMs = Date.now() - start;
  assert.ok(elapsedMs < 2000, `Expected 100 variants in < 2s, took ${elapsedMs}ms`);

  // Verify independent validation: solving puzzle A does not solve puzzle B
  const evalAonA = evaluateBoard(variants[0].puzzle, variants[0].solution, variants[0].solution, 0);
  const evalAonB = evaluateBoard(variants[1].puzzle, variants[1].solution, variants[0].solution, 0);
  assert.equal(evalAonA.isComplete, true);
  assert.equal(evalAonB.isComplete, false);
});

