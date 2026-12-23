import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, Sparkles, Trophy, Users } from 'lucide-react';
import { MotionReveal } from '../components/GameMotion.tsx';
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
    <MotionReveal className="max-w-xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-indigo-200/80 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="mt-6">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-violet-600 dark:text-sky-300">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Student Game Portal</span>
        </div>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Join a <span className="gaming-glow-text">Sudoku Game</span>
        </h1>
        <p className="mt-2 font-medium text-slate-600 dark:text-indigo-100/75">
          No account or password needed. Enter the 6-digit code shared by your teacher and jump straight into the arena.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 gaming-card-strong p-6 sm:p-8 space-y-5"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-700 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="room-code"
            className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
          >
            6-Digit Room Code <span className="text-rose-500">*</span>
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
            className="gaming-input py-3.5 font-mono text-3xl font-extrabold tracking-[0.26em] text-center text-indigo-700 dark:text-sky-200 shadow-[inset_0_0_24px_rgba(99,102,241,0.12)]"
          />
          {checking && (
            <p className="mt-2 text-xs font-bold text-indigo-600 dark:text-sky-300 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Checking room code...</span>
            </p>
          )}
          {previewError && (
            <p className="mt-2 text-xs font-bold text-rose-600 dark:text-rose-300">
              {previewError}
            </p>
          )}
          {preview && (
            <div className="mt-3 rounded-2xl border border-violet-400/40 bg-gradient-to-r from-violet-500/10 via-indigo-500/10 to-sky-500/10 p-4 text-sm">
              <div className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                {preview.gameTitle}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-slate-700 dark:text-indigo-200/85">
                <span className="text-violet-700 dark:text-sky-300">{capitalize(preview.difficulty)}</span>
                <span aria-hidden="true">•</span>
                <span>{formatDuration(preview.durationSeconds)}</span>
                <span aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-indigo-500 dark:text-sky-400" />
                  {preview.totalJoined} joined
                </span>
                <span aria-hidden="true">•</span>
                <span>{capitalize(preview.gameStatus)}</span>
              </div>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="student-name"
            className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
          >
            Student Full Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="student-name"
            type="text"
            required
            maxLength={80}
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="e.g., Priya Sharma"
            className="gaming-input"
          />
        </div>

        <div>
          <label
            htmlFor="student-class"
            className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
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
            className="gaming-input"
          />
        </div>

        <button
          type="submit"
          disabled={joining}
          className="gaming-btn-primary w-full py-3.5 rounded-2xl text-base"
        >
          {joining && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{joining ? 'Joining Lobby...' : 'Join Classroom Game'}</span>
        </button>

        {preview && preview.gameStatus === 'ended' && (
          <button
            type="button"
            onClick={() => onNavigate(`/results/${roomCode.trim()}`)}
            className="gaming-btn-secondary w-full py-3 rounded-2xl text-sm"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>View Final Leaderboard</span>
          </button>
        )}
      </form>
    </MotionReveal>
  );
}
