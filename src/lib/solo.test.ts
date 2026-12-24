import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySoloMove,
  createSoloGame,
  isValidSoloState,
  resetSoloGame,
} from './solo.ts';
import { countSolutions, isValidSolvedBoard } from './sudoku.ts';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('createSoloGame creates a valid unique-solution puzzle for timed and unlimited modes', () => {
  const timed = createSoloGame('medium', 15, 'Alex', seededRng(101));
  assert.equal(timed.difficulty, 'medium');
  assert.equal(timed.durationSeconds, 900);
  assert.equal(timed.playerName, 'Alex');
  assert.equal(timed.status, 'playing');
  assert.equal(isValidSolvedBoard(timed.solution), true);
  assert.equal(countSolutions(timed.puzzle, 2), 1);
  assert.equal(isValidSoloState(timed), true);

  const unlimited = createSoloGame('easy', 0, '', seededRng(202));
  assert.equal(unlimited.durationSeconds, 0);
  assert.equal(unlimited.timerMinutes, 0);
  assert.notEqual(timed.puzzle.join(''), unlimited.puzzle.join(''));
});

test('applySoloMove validates digits, protects clues, tracks mistakes, and completes cleanly', () => {
  const game = createSoloGame('easy', 10, 'Riya', seededRng(303));
  const clueIdx = game.puzzle.findIndex((v) => v !== 0);
  const emptyIdx = game.puzzle.findIndex((v) => v === 0);

  // Attempting to overwrite a pre-filled clue does nothing
  const clueAttempt = applySoloMove(game, clueIdx, game.puzzle[clueIdx] === 9 ? 1 : 9);
  assert.equal(clueAttempt.next.boardState[clueIdx], game.puzzle[clueIdx]);
  assert.equal(clueAttempt.wasMistake, false);

  // Placing an incorrect digit increments mistakes
  const wrongDigit = game.solution[emptyIdx] === 9 ? 1 : game.solution[emptyIdx] + 1;
  const wrongMove = applySoloMove(game, emptyIdx, wrongDigit);
  assert.equal(wrongMove.wasMistake, true);
  assert.equal(wrongMove.next.totalMistakes, 1);
  assert.equal(wrongMove.justCompleted, false);

  // Reset restores original clues
  const reset = resetSoloGame(wrongMove.next);
  assert.deepEqual(reset.boardState, game.puzzle);

  // Solving all remaining cells marks game completed
  let cur = reset;
  for (let i = 0; i < 81; i++) {
    if (cur.puzzle[i] !== 0) continue;
    const res = applySoloMove(cur, i, cur.solution[i]);
    cur = res.next;
  }
  assert.equal(cur.status, 'completed');
  assert.deepEqual(cur.boardState, cur.solution);
});

test('isValidSoloState rejects corrupted localStorage payloads', () => {
  assert.equal(isValidSoloState(null), false);
  assert.equal(isValidSoloState({}), false);
  assert.equal(isValidSoloState({ difficulty: 'extreme' }), false);
});
