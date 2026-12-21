import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, Users } from 'lucide-react';
import { capitalize, formatDuration, isValidRoomCode } from '../lib/format.ts';
import { setStudentToken } from '../lib/session.ts';
import type { PublicRoomSummary } from '../lib/types.ts';

interface JoinRoomPageProps {
  initialRoomCode?: string;
  onNavigate: (path: string) => void;
}

export function JoinRoomPage({ initialRoomCode = '', onNavigate }: JoinRoomPageProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [preview, setPreview] = useState<PublicRoomSummary | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [checking, setChecking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const clean = roomCode.trim();
    if (!isValidRoomCode(clean)) {
      setPreview(null);
      setPreviewError('');
      return;
    }

    let cancelled = false;
    setChecking(true);
    setPreviewError('');
    fetch(`/api/rooms/${clean}`)
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setPreview(null);
          setPreviewError(data.error || 'Room not found.');
        } else {
          setPreview(data.room);
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewError('Could not reach server.');
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const code = roomCode.trim();
    if (!isValidRoomCode(code)) {
      setError('Please enter a valid 6-digit room code.');
      return;
    }
    if (studentName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setJoining(true);
    try {
      const res = await fetch(`/api/rooms/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: studentName.trim(),
          className: className.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not join this room.');
        return;
      }
      setStudentToken(code, data.participantToken);
      onNavigate(`/play/${code}`);
    } catch {
      setError('Network error while joining room. Please try again.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="mt-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100">
          Join a Sudoku Game
        </h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          No account or password needed. Enter the 6-digit code shared by your teacher.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="room-code"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
          >
            6-Digit Room Code <span className="text-rose-600">*</span>
          </label>
          <input
            id="room-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="482915"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 font-mono text-2xl tracking-[0.2em] text-center text-slate-900 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {checking && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Checking room code...
            </p>
          )}
          {previewError && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{previewError}</p>
          )}
          {preview && (
            <div className="mt-3 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-sm">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {preview.gameTitle}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                <span>{capitalize(preview.difficulty)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(preview.durationSeconds)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="w-3 h-3" />
                  {preview.totalJoined} joined
                </span>
                <span aria-hidden="true">·</span>
                <span>{capitalize(preview.gameStatus)}</span>
              </div>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="student-name"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Student Full Name <span className="text-rose-600">*</span>
          </label>
          <input
            id="student-name"
            type="text"
            required
            maxLength={80}
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="e.g., Priya Sharma"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label
            htmlFor="student-class"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Class / Section (optional)
          </label>
          <input
            id="student-class"
            type="text"
            maxLength={80}
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="e.g., Grade 8A"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={joining}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-base disabled:opacity-60 transition-colors"
        >
          {joining && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{joining ? 'Joining Lobby...' : 'Join Classroom Game'}</span>
        </button>

        {preview && preview.gameStatus === 'ended' && (
          <button
            type="button"
            onClick={() => onNavigate(`/results/${roomCode.trim()}`)}
            className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            View Final Leaderboard
          </button>
        )}
      </form>
    </div>
  );
}
