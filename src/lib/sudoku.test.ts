import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countSolutions,
  evaluateBoard,
  findConflicts,
  generateSudoku,
  isValidSolvedBoard,
  rankParticipants,
  sanitizeBoardAgainstPuzzle,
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
