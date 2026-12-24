import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActivitySeverity,
  formatActivityDurationMs,
  formatActivityType,
  formatReviewStatusLabel,
  isDuplicateFocusPair,
  isSignificantResize,
  sanitizeActivityDetails,
  sanitizeActivityDurationMs,
  summarizeParticipantActivity,
  type ActivityEventRecord,
} from './activity';

test('formatActivityType returns human-readable labels for all event types', () => {
  assert.equal(formatActivityType('right_click'), 'Right Click');
  assert.equal(formatActivityType('tab_switch'), 'Tab Switch');
  assert.equal(formatActivityType('focus_lost'), 'Focus Lost');
  assert.equal(formatActivityType('window_resize'), 'Window Resize');
  assert.equal(formatActivityType('fullscreen_exit'), 'Fullscreen Exit');
  assert.equal(formatActivityType(null), 'No Suspicious Activity');
});

test('formatActivityDurationMs formats millisecond and second ranges cleanly', () => {
  assert.equal(formatActivityDurationMs(null), '-');
  assert.equal(formatActivityDurationMs(0), '-');
  assert.equal(formatActivityDurationMs(650), '650ms');
  assert.equal(formatActivityDurationMs(4200), '4s');
  assert.equal(formatActivityDurationMs(60_000), '1m');
  assert.equal(formatActivityDurationMs(95_000), '1m 35s');
});

test('isSignificantResize ignores minor layout jitter and flags real window resizes', () => {
  assert.equal(isSignificantResize(1440, 900, 1420, 860), false);
  assert.equal(isSignificantResize(390, 844, 390, 740), false); // mobile address bar shift
  assert.equal(isSignificantResize(1440, 900, 1020, 900), true); // split-screen horizontal shrink
  assert.equal(isSignificantResize(1440, 900, 1440, 620), true); // large vertical shrink
});

test('isDuplicateFocusPair deduplicates simultaneous visibilitychange and blur events', () => {
  assert.equal(isDuplicateFocusPair(null, 5000), false);
  assert.equal(isDuplicateFocusPair(5000, 5600), true);
  assert.equal(isDuplicateFocusPair(5000, 7000), false);
});

test('computeActivitySeverity assigns green/yellow/red thresholds and honors teacher overrides', () => {
  assert.equal(computeActivitySeverity(0), 'normal');
  assert.equal(computeActivitySeverity(1), 'minor');
  assert.equal(computeActivitySeverity(2), 'minor');
  assert.equal(computeActivitySeverity(3), 'review');
  assert.equal(computeActivitySeverity(8, 'cleared'), 'normal');
  assert.equal(computeActivitySeverity(5, 'normal'), 'normal');
  assert.equal(computeActivitySeverity(0, 'review'), 'review');
  assert.equal(formatReviewStatusLabel('minor', 'auto'), 'Minor');
  assert.equal(formatReviewStatusLabel('review', 'auto'), 'Review');
  assert.equal(formatReviewStatusLabel('normal', 'cleared'), 'Cleared');
});

test('sanitize helpers clamp duration and strip control characters', () => {
  assert.equal(sanitizeActivityDurationMs(-10), null);
  assert.equal(sanitizeActivityDurationMs('abc'), null);
  assert.equal(sanitizeActivityDurationMs(99_999_999), 7_200_000);
  assert.equal(sanitizeActivityDetails('Split\nscreen\t  change'), 'Split screen change');
  assert.equal(sanitizeActivityDetails('a'.repeat(200)).length, 120);
});

test('summarizeParticipantActivity aggregates counts, timestamps, and severity accurately', () => {
  const events: ActivityEventRecord[] = [
    {
      id: 1,
      roomId: 1,
      participantId: 42,
      studentName: 'Rahul',
      eventType: 'right_click',
      durationMs: null,
      details: 'Blocked context menu',
      createdAt: '2026-12-24T10:01:00.000Z',
    },
    {
      id: 2,
      roomId: 1,
      participantId: 42,
      studentName: 'Rahul',
      eventType: 'tab_switch',
      durationMs: 6500,
      details: 'Switched away',
      createdAt: '2026-12-24T10:03:00.000Z',
    },
    {
      id: 3,
      roomId: 1,
      participantId: 42,
      studentName: 'Rahul',
      eventType: 'focus_lost',
      durationMs: 2000,
      details: '',
      createdAt: '2026-12-24T10:02:00.000Z',
    },
  ];

  const summary = summarizeParticipantActivity(
    { participantId: 42, studentName: 'Rahul', className: '8A', status: 'playing' },
    events,
    '482915',
    'active',
  );

  assert.equal(summary.rightClickCount, 1);
  assert.equal(summary.tabSwitchCount, 1);
  assert.equal(summary.focusLostCount, 1);
  assert.equal(summary.windowResizeCount, 0);
  assert.equal(summary.fullscreenExitCount, 0);
  assert.equal(summary.totalSuspiciousCount, 3);
  assert.equal(summary.lastActivityType, 'tab_switch');
  assert.equal(summary.lastActivityLabel, 'Tab Switch');
  assert.equal(summary.lastActivityAt, '2026-12-24T10:03:00.000Z');
  assert.equal(summary.severity, 'review');
  assert.equal(summary.inFullscreen, false);
  assert.equal(summary.events[0].id, 2);

  const liveSummary = summarizeParticipantActivity(
    { participantId: 43, studentName: 'Riya', className: '8A', status: 'playing', inFullscreen: true },
    [],
    '482915',
    'active',
  );
  assert.equal(liveSummary.inFullscreen, true);
  assert.equal(liveSummary.severity, 'normal');
});
