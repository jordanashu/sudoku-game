export const ACTIVITY_TYPES = [
  'right_click',
  'tab_switch',
  'focus_lost',
  'window_resize',
  'fullscreen_exit',
] as const;

export type ActivityEventType = (typeof ACTIVITY_TYPES)[number];

export type ActivitySeverity = 'normal' | 'minor' | 'review';

export type ActivityReviewStatus = 'auto' | 'normal' | 'review' | 'cleared';

export interface ActivityEventRecord {
  id: number;
  roomId: number;
  participantId: number;
  studentName: string;
  eventType: ActivityEventType;
  durationMs: number | null;
  details: string;
  createdAt: string;
}

export interface ParticipantActivitySummary {
  participantId: number;
  studentName: string;
  className: string;
  roomCode: string;
  gameStatus: string;
  participantStatus: string;
  rightClickCount: number;
  tabSwitchCount: number;
  focusLostCount: number;
  windowResizeCount: number;
  fullscreenExitCount: number;
  totalSuspiciousCount: number;
  lastActivityType: ActivityEventType | null;
  lastActivityLabel: string;
  lastActivityAt: string | null;
  severity: ActivitySeverity;
  reviewStatus: ActivityReviewStatus;
  inFullscreen: boolean;
  events: ActivityEventRecord[];
}

export function formatActivityType(type: ActivityEventType | null): string {
  switch (type) {
    case 'right_click':
      return 'Right Click';
    case 'tab_switch':
      return 'Tab Switch';
    case 'focus_lost':
      return 'Focus Lost';
    case 'window_resize':
      return 'Window Resize';
    case 'fullscreen_exit':
      return 'Fullscreen Exit';
    default:
      return 'No Suspicious Activity';
  }
}

export function formatActivityDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '-';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
}

export function sanitizeActivityDetails(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function sanitizeActivityDurationMs(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(7_200_000, Math.round(num));
}

/**
 * Computes whether a viewport resize is significant enough to record for teacher review.
 * Avoids flagging tiny scrollbar jitter, mobile address-bar shifts, or minor responsive adjustments.
 */
export function isSignificantResize(
  prevWidth: number,
  prevHeight: number,
  nextWidth: number,
  nextHeight: number,
): boolean {
  if (prevWidth <= 0 || prevHeight <= 0 || nextWidth <= 0 || nextHeight <= 0) return false;
  const dx = Math.abs(nextWidth - prevWidth);
  const dy = Math.abs(nextHeight - prevHeight);
  // Ignore minor jitter (e.g., mobile URL bar height change or small scrollbar toggles)
  if (dx < 120 && dy < 140) return false;
  const widthPct = dx / prevWidth;
  const heightPct = dy / prevHeight;
  return widthPct >= 0.12 || heightPct >= 0.18;
}

/**
 * Prevents double-counting a window `blur` event that fires immediately alongside `visibilitychange`
 * when a student switches tabs.
 */
export function isDuplicateFocusPair(lastVisibilityHiddenAtMs: number | null, nowMs: number): boolean {
  if (lastVisibilityHiddenAtMs === null) return false;
  return Math.abs(nowMs - lastVisibilityHiddenAtMs) <= 1500;
}

export function computeActivitySeverity(
  totalSuspiciousCount: number,
  reviewStatus: ActivityReviewStatus = 'auto',
): ActivitySeverity {
  if (reviewStatus === 'review') return 'review';
  if (reviewStatus === 'normal' || reviewStatus === 'cleared') return 'normal';
  if (totalSuspiciousCount <= 0) return 'normal';
  if (totalSuspiciousCount <= 2) return 'minor';
  return 'review';
}

export function formatReviewStatusLabel(
  severity: ActivitySeverity,
  reviewStatus: ActivityReviewStatus,
): string {
  if (reviewStatus === 'cleared') return 'Cleared';
  if (reviewStatus === 'normal') return 'Normal';
  if (reviewStatus === 'review') return 'Review';
  if (severity === 'review') return 'Review';
  if (severity === 'minor') return 'Minor';
  return 'Normal';
}

export interface SummarizableParticipant {
  participantId: number;
  studentName: string;
  className: string;
  status: string;
  activityReviewStatus?: ActivityReviewStatus;
  inFullscreen?: boolean;
}

export function summarizeParticipantActivity(
  participant: SummarizableParticipant,
  events: ActivityEventRecord[],
  roomCode: string,
  gameStatus: string,
): ParticipantActivitySummary {
  const ordered = events
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  let rightClickCount = 0;
  let tabSwitchCount = 0;
  let focusLostCount = 0;
  let windowResizeCount = 0;
  let fullscreenExitCount = 0;

  for (const ev of ordered) {
    if (ev.eventType === 'right_click') rightClickCount++;
    else if (ev.eventType === 'tab_switch') tabSwitchCount++;
    else if (ev.eventType === 'focus_lost') focusLostCount++;
    else if (ev.eventType === 'window_resize') windowResizeCount++;
    else if (ev.eventType === 'fullscreen_exit') fullscreenExitCount++;
  }

  const totalSuspiciousCount = ordered.length;
  const latest = ordered[0] ?? null;
  const reviewStatus: ActivityReviewStatus = participant.activityReviewStatus ?? 'auto';
  const severity = computeActivitySeverity(totalSuspiciousCount, reviewStatus);

  return {
    participantId: participant.participantId,
    studentName: participant.studentName,
    className: participant.className,
    roomCode,
    gameStatus,
    participantStatus: participant.status,
    rightClickCount,
    tabSwitchCount,
    focusLostCount,
    windowResizeCount,
    fullscreenExitCount,
    totalSuspiciousCount,
    lastActivityType: latest ? latest.eventType : null,
    lastActivityLabel: formatActivityType(latest ? latest.eventType : null),
    lastActivityAt: latest ? latest.createdAt : null,
    severity,
    reviewStatus,
    inFullscreen: Boolean(participant.inFullscreen),
    events: ordered,
  };
}
