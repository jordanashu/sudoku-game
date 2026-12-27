import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShortJoinPath,
  buildShortJoinUrl,
  computeRemainingMs,
  escapeCsvCell,
  formatDuration,
  isValidRoomCode,
  resolveShareableOrigin,
  sanitizeSpreadsheetCell,
} from './format';

test('formatDuration formats seconds as MM:SS or -- when missing', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(600), '10:00');
  assert.equal(formatDuration(null), '--');
  assert.equal(formatDuration(undefined), '--');
});

test('isValidRoomCode accepts only 6-digit strings', () => {
  assert.equal(isValidRoomCode('482915'), true);
  assert.equal(isValidRoomCode(' 482915 '), true);
  assert.equal(isValidRoomCode('48291'), false);
  assert.equal(isValidRoomCode('48291a'), false);
  assert.equal(isValidRoomCode('1234567'), false);
});

test('computeRemainingMs honors clock offset and pause state', () => {
  const now = 1_000_000;
  const endIso = new Date(now + 120_000).toISOString();
  assert.equal(computeRemainingMs(endIso, null, 'active', 20_000, now), 100_000);
  assert.equal(computeRemainingMs(endIso, 45_000, 'paused', 20_000, now), 45_000);
  assert.equal(computeRemainingMs(endIso, null, 'ended', 0, now), 0);
});

test('escapeCsvCell neutralizes formulas and quotes special characters', () => {
  assert.equal(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell('Priya, "A"'), '"Priya, ""A"""');
  assert.equal(escapeCsvCell(100), '100');
});

test('sanitizeSpreadsheetCell neutralizes formulas in Excel exports while preserving numbers', () => {
  assert.equal(sanitizeSpreadsheetCell('=HYPERLINK("https://evil.example","Click")'), '\'=HYPERLINK("https://evil.example","Click")');
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A5)'), "'@SUM(A1:A5)");
  assert.equal(sanitizeSpreadsheetCell('Normal Student'), 'Normal Student');
  assert.equal(sanitizeSpreadsheetCell(95), 95);
  assert.equal(sanitizeSpreadsheetCell(null), '');
});

test('short join URL helpers produce clean /j/<code> links with no tokens', () => {
  assert.equal(buildShortJoinPath('482915'), '/j/482915');
  assert.equal(
    buildShortJoinUrl('https://school.example.com/', '482915'),
    'https://school.example.com/j/482915',
  );
  assert.equal(
    resolveShareableOrigin('https://ais-dev-abc123.asia-northeast1.run.app/'),
    'https://ais-pre-abc123.asia-northeast1.run.app',
  );
  assert.equal(
    buildShortJoinUrl('https://ais-dev-abc123.asia-northeast1.run.app', '469710'),
    'https://ais-pre-abc123.asia-northeast1.run.app/j/469710',
  );
  assert.equal(
    resolveShareableOrigin('http://localhost:3000'),
    'http://localhost:3000',
  );
});
