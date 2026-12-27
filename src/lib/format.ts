export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '--';
  }
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRemainingMs(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  return formatDuration(safe);
}

export function isValidRoomCode(value: string): boolean {
  return /^\d{6}$/.test(value.trim());
}

export function computeRemainingMs(
  endTimeIso: string | null,
  pausedRemainingMs: number | null,
  gameStatus: string,
  clockOffsetMs: number,
  nowMs: number = Date.now(),
): number {
  if (gameStatus === 'paused') {
    return Math.max(0, pausedRemainingMs ?? 0);
  }
  if (gameStatus !== 'active' || !endTimeIso) {
    return 0;
  }
  const serverNow = nowMs + clockOffsetMs;
  const endMs = new Date(endTimeIso).getTime();
  if (!Number.isFinite(endMs)) return 0;
  return Math.max(0, endMs - serverNow);
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection characters
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sanitizeSpreadsheetCell(value: string | number | null | undefined): string | number {
  if (typeof value === 'number') return value;
  const str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function resolveShareableOrigin(origin: string): string {
  const cleaned = origin.replace(/\/$/, '');
  // Private dev preview URLs (ais-dev-*) return 403 to students; map to the shared host (ais-pre-*).
  return cleaned.replace(/^(https:\/\/)ais-dev-/, '$1ais-pre-');
}

export function buildShortJoinPath(roomCode: string): string {
  return `/j/${roomCode}`;
}

export function buildShortJoinUrl(origin: string, roomCode: string): string {
  return `${resolveShareableOrigin(origin)}/j/${roomCode}`;
}

export function buildWhatsAppShareUrl(gameTitle: string, roomCode: string, joinUrl: string): string {
  const message = `Join my Sudoku Classroom Challenge "${gameTitle}"!\nRoom Code: ${roomCode}\nJoin here: ${joinUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function capitalize(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}
