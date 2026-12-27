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
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch {
        // Ignore history restriction errors
      }
      return hashToken;
    }
  }
  return '';
}

const STUDENT_SESSION_PREFIX = 'sudoku_student_session_';

export function setStudentToken(roomCode: string, token: string) {
  studentTokens.set(roomCode, token);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(`${STUDENT_SESSION_PREFIX}${roomCode}`, token);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }
}

export function getStudentToken(roomCode: string): string {
  const existing = studentTokens.get(roomCode);
  if (existing) return existing;

  if (typeof window !== 'undefined') {
    try {
      const saved = window.sessionStorage.getItem(`${STUDENT_SESSION_PREFIX}${roomCode}`);
      if (saved) {
        studentTokens.set(roomCode, saved);
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return '';
}

export function buildTeacherControlUrl(roomCode: string, teacherToken: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/teacher/${roomCode}#token=${encodeURIComponent(teacherToken)}`;
}
