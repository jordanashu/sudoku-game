import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SOUND_SETTINGS,
  didCompleteRowOrCol,
  getTimerSoundCue,
  normalizeSoundSettings,
  shouldSuppressSound,
} from './sound.ts';

test('normalizeSoundSettings clamps volume and falls back safely', () => {
  assert.deepEqual(normalizeSoundSettings(null), DEFAULT_SOUND_SETTINGS);
  assert.deepEqual(normalizeSoundSettings('invalid'), DEFAULT_SOUND_SETTINGS);
  assert.deepEqual(
    normalizeSoundSettings({ sfxEnabled: false, musicEnabled: true, volume: 1.8 }),
    { sfxEnabled: false, musicEnabled: true, volume: 1 },
  );
  assert.deepEqual(
    normalizeSoundSettings({ sfxEnabled: true, musicEnabled: false, volume: -0.4 }),
    { sfxEnabled: true, musicEnabled: false, volume: 0 },
  );
  assert.deepEqual(
    normalizeSoundSettings({ sfxEnabled: 'yes', volume: 0.456 }),
    { sfxEnabled: true, musicEnabled: false, volume: 0.46 },
  );
});

test('getTimerSoundCue fires 2m, 1m, final 10s ticks, and game_over exactly once per threshold', () => {
  assert.equal(getTimerSoundCue(null, 120), null);
  assert.equal(getTimerSoundCue(121, 120), '2m');
  assert.equal(getTimerSoundCue(120, 120), null);
  assert.equal(getTimerSoundCue(120, 119), null);
  assert.equal(getTimerSoundCue(61, 60), '1m');
  assert.equal(getTimerSoundCue(60, 59), null);
  assert.equal(getTimerSoundCue(11, 10), 'tick10');
  assert.equal(getTimerSoundCue(10, 9), 'tick10');
  assert.equal(getTimerSoundCue(2, 1), 'tick10');
  assert.equal(getTimerSoundCue(1, 0), 'game_over');
  assert.equal(getTimerSoundCue(0, 0), null);
  // Upward jumps (e.g. reset) never play countdown cues
  assert.equal(getTimerSoundCue(10, 600), null);
});

test('shouldSuppressSound prevents overlapping rapid sound triggers', () => {
  assert.equal(shouldSuppressSound(1000, 1050, 180), true);
  assert.equal(shouldSuppressSound(1000, 1180, 180), false);
  assert.equal(shouldSuppressSound(1000, 1000, 0), false);
});

test('didCompleteRowOrCol detects valid completed rows/columns and ignores invalid or incomplete lines', () => {
  const board = Array<number>(81).fill(0);
  // Fill row 0 with 1..9
  for (let c = 0; c < 9; c++) {
    board[c] = c + 1;
  }
  assert.equal(didCompleteRowOrCol(board, 8, []), true);
  // Invalid entry prevents completion detection
  assert.equal(didCompleteRowOrCol(board, 8, [8]), false);
  // Incomplete row returns false
  assert.equal(didCompleteRowOrCol(board, 10, []), false);

  // Fill column 3 with 1..9
  const colBoard = Array<number>(81).fill(0);
  for (let r = 0; r < 9; r++) {
    colBoard[r * 9 + 3] = r + 1;
  }
  assert.equal(didCompleteRowOrCol(colBoard, 75, []), true);
  // Duplicate digit fails completion
  colBoard[75] = 1;
  assert.equal(didCompleteRowOrCol(colBoard, 75, []), false);
});
