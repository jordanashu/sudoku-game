import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { Difficulty } from '../lib/sudoku.ts';
import { optionalAuthHeaders } from '../lib/firebase.ts';
import { setTeacherToken } from '../lib/session.ts';

interface CreateRoomPageProps {
  onNavigate: (path: string) => void;
}

const DIFFICULTIES: Array<{ value: Difficulty; label: string; desc: string }> = [
  { value: 'easy', label: 'Easy', desc: '44 clues · Great warm-up' },
  { value: 'medium', label: 'Medium', desc: '36 clues · Balanced challenge' },
  { value: 'hard', label: 'Hard', desc: '30 clues · Deeper logic' },
  { value: 'expert', label: 'Expert', desc: '25 clues · Advanced contest' },
];

const PRESET_DURATIONS = [5, 10, 15, 20, 30];

export function CreateRoomPage({ onNavigate }: CreateRoomPageProps) {
  const [teacherName, setTeacherName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [gameTitle, setGameTitle] = useState('');
  const [className, setClassName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [durationPreset, setDurationPreset] = useState<number | 'custom'>(10);
  const [customMinutes, setCustomMinutes] = useState('12');
  const [maxParticipants, setMaxParticipants] = useState('100');
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [leaderboardVisible, setLeaderboardVisible] = useState(true);
  const [allowPause, setAllowPause] = useState(true);
  const [startImmediately, setStartImmediately] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (gameTitle.trim().length < 2) {
      setError('Please enter a game title for your classroom challenge.');
      return;
    }

    const durationMinutes =
      durationPreset === 'custom' ? Number(customMinutes) : durationPreset;
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 120) {
      setError('Game duration must be between 1 and 120 minutes.');
      return;
    }

    const maxP = Number(maxParticipants);
    if (!Number.isInteger(maxP) || maxP < 2 || maxP > 500) {
      setError('Maximum participants must be between 2 and 500.');
      return;
    }

    setSubmitting(true);
    try {
      const optionalHeaders = await optionalAuthHeaders();
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...optionalHeaders,
        },
        body: JSON.stringify({
          teacherName: teacherName.trim(),
          schoolName: schoolName.trim(),
          gameTitle: gameTitle.trim(),
          className: className.trim(),
          difficulty,
          durationMinutes,
          maxParticipants: maxP,
          allowLateJoin,
          leaderboardVisible,
          allowPause,
          startImmediately,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create room. Please try again.');
        return;
      }

      const code: string = data.room.roomCode;
      const teacherToken: string = data.teacherToken;
      setTeacherToken(code, teacherToken);
      onNavigate(`/teacher/${code}#token=${encodeURIComponent(teacherToken)}`);
    } catch {
      setError('Network error while creating room. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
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
          Create a Classroom Room
        </h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          No login required. Configure your Sudoku match and get a shareable 6-digit code and QR invite immediately.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-8"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {/* Basic Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label
              htmlFor="game-title"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Game Title <span className="text-rose-600">*</span>
            </label>
            <input
              id="game-title"
              type="text"
              required
              maxLength={120}
              value={gameTitle}
              onChange={(e) => setGameTitle(e.target.value)}
              placeholder="e.g., Grade 8 Friday Logic Challenge"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="teacher-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Teacher Name (optional)
            </label>
            <input
              id="teacher-name"
              type="text"
              maxLength={80}
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="e.g., Ms. Sharma"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="class-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Class / Section (optional)
            </label>
            <input
              id="class-name"
              type="text"
              maxLength={80}
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g., Grade 8A"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="school-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              School Name (optional, included on reports)
            </label>
            <input
              id="school-name"
              type="text"
              maxLength={120}
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g., Springfield Public School"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-3">
            Sudoku Difficulty
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {DIFFICULTIES.map((d) => {
              const active = difficulty === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDifficulty(d.value)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold text-sm">{d.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {d.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration & Capacity */}
        <div className="space-y-4">
          <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
            Game Duration
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_DURATIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setDurationPreset(mins)}
                className={`px-4 py-2 rounded-lg border text-sm font-medium tabular-nums transition-colors ${
                  durationPreset === mins
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {mins} min
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDurationPreset('custom')}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                durationPreset === 'custom'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              Custom
            </button>
          </div>

          {durationPreset === 'custom' && (
            <div className="max-w-[200px]">
              <label
                htmlFor="custom-duration"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Minutes (1–120)
              </label>
              <input
                id="custom-duration"
                type="number"
                min={1}
                max={120}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          <div className="max-w-[240px] pt-2">
            <label
              htmlFor="max-participants"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Maximum Participants
            </label>
            <input
              id="max-participants"
              type="number"
              min={2}
              max={500}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={allowLateJoin}
              onChange={(e) => setAllowLateJoin(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Allow late joining
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Students can join even after the game timer starts.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={leaderboardVisible}
              onChange={(e) => setLeaderboardVisible(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Show live leaderboard to students
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Displays class rankings while the puzzle is active.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={allowPause}
              onChange={(e) => setAllowPause(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Enable teacher pause button
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Lets you temporarily freeze the countdown for announcements.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={startImmediately}
              onChange={(e) => setStartImmediately(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Start game immediately
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Leave unchecked to gather students in the waiting lobby first.
              </span>
            </span>
          </label>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60 transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Generating Puzzle...' : 'Create Room & Get Code'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
