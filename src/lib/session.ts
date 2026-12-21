// Holds short-lived room tokens strictly in JS memory (never localStorage)
// and reads optional `#token=...` fragment on initial load for teacher control links.

const teacherTokens = new Map<string, string>();
const studentTokens = new Map<string, string>();

export function setTeacherToken(roomCode: string, token: string) {
  teacherTokens.set(roomCode, token);
}

export function getTeacherToken(roomCode: string): string {
  const existing = teacherTokens.get(roomCode);
  if (existing) return existing;

  // Support shareable teacher control URL fragment `#token=...` without sending token to server logs
  if (typeof window !== 'undefined' && window.location.hash.includes('token=')) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const hashToken = params.get('token');
    if (hashToken) {
      teacherTokens.set(roomCode, hashToken);
      return hashToken;
    }
  }
  return '';
}

export function setStudentToken(roomCode: string, token: string) {
  studentTokens.set(roomCode, token);
}

export function getStudentToken(roomCode: string): string {
  return studentTokens.get(roomCode) ?? '';
}

export function buildTeacherControlUrl(roomCode: string, teacherToken: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/teacher/${roomCode}#token=${encodeURIComponent(teacherToken)}`;
}
