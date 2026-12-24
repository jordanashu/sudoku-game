import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { MotionReveal } from '../components/GameMotion.tsx';
import type { Difficulty } from '../lib/sudoku.ts';
import { optionalAuthHeaders } from '../lib/firebase.ts';
import { setTeacherToken } from '../lib/session.ts';

interface CreateRoomPageProps {
  onNavigate: (path: string) => void;
}

const DIFFICULTIES: Array<{ value: Difficulty; label: string; desc: string; glow: string }> = [
  { value: 'easy', label: 'Easy', desc: '44 clues · Warm-up', glow: 'from-emerald-500 to-teal-500' },
  { value: 'medium', label: 'Medium', desc: '36 clues · Balanced', glow: 'from-sky-500 to-indigo-500' },
  { value: 'hard', label: 'Hard', desc: '30 clues · Deeper logic', glow: 'from-violet-500 to-purple-600' },
  { value: 'expert', label: 'Expert', desc: '25 clues · Pro contest', glow: 'from-fuchsia-500 to-rose-500' },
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
  const [disableRightClick, setDisableRightClick] = useState(true);
  const [disableCopyPaste, setDisableCopyPaste] = useState(true);
  const [monitorRightClick, setMonitorRightClick] = useState(true);
  const [monitorTabSwitch, setMonitorTabSwitch] = useState(true);
  const [monitorWindowFocus, setMonitorWindowFocus] = useState(true);
  const [monitorWindowResize, setMonitorWindowResize] = useState(true);
  const [fullscreenMode, setFullscreenMode] = useState(true);
  const [realtimeAlerts, setRealtimeAlerts] = useState(true);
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
          disableRightClick,
          disableCopyPaste,
          monitorRightClick,
          monitorTabSwitch,
          monitorWindowFocus,
          monitorWindowResize,
          fullscreenMode,
          realtimeAlerts,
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
    <MotionReveal className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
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
          <span>Teacher Room Studio</span>
        </div>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Create a <span className="gaming-glow-text">Classroom Room</span>
        </h1>
        <p className="mt-2 font-medium text-slate-600 dark:text-indigo-100/75">
          No login required. Configure your Sudoku match and get a shareable 6-digit code, short link, and QR invite immediately.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 gaming-card-strong p-6 sm:p-8 space-y-8"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-700 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Basic Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label
              htmlFor="game-title"
              className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
            >
              Game Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="game-title"
              type="text"
              required
              maxLength={120}
              value={gameTitle}
              onChange={(e) => setGameTitle(e.target.value)}
              placeholder="e.g., Grade 8 Friday Logic Challenge"
              className="gaming-input"
            />
          </div>

          <div>
            <label
              htmlFor="teacher-name"
              className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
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
              className="gaming-input"
            />
          </div>

          <div>
            <label
              htmlFor="class-name"
              className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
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
              className="gaming-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="school-name"
              className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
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
              className="gaming-input"
            />
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <span className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-3">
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
                  className={`relative rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                    active
                      ? 'border-violet-500 dark:border-sky-400 bg-gradient-to-br from-violet-600/15 via-indigo-600/15 to-sky-500/15 dark:from-violet-500/25 dark:to-sky-500/20 shadow-[0_10px_28px_-10px_rgba(99,102,241,0.55)]'
                      : 'border-indigo-200/80 dark:border-white/[0.12] bg-white/70 dark:bg-white/[0.04] hover:border-indigo-400/60 dark:hover:border-violet-400/40'
                  }`}
                >
                  <div className={`w-7 h-1.5 rounded-full bg-gradient-to-r ${d.glow} mb-2.5`} />
                  <div className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
                    {d.label}
                  </div>
                  <div className="text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-1">
                    {d.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration & Capacity */}
        <div className="space-y-4">
          <span className="block text-sm font-bold text-slate-800 dark:text-indigo-100">
            Game Duration
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {PRESET_DURATIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setDurationPreset(mins)}
                className={`px-4 py-2 rounded-xl border text-sm font-bold tabular-nums transition-all duration-200 hover:-translate-y-0.5 ${
                  durationPreset === mins
                    ? 'border-transparent bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 text-white shadow-[0_8px_22px_-8px_rgba(99,102,241,0.65)]'
                    : 'border-indigo-200 dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.05] text-slate-800 dark:text-indigo-100 hover:border-violet-400/60'
                }`}
              >
                {mins} min
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDurationPreset('custom')}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 ${
                durationPreset === 'custom'
                  ? 'border-transparent bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 text-white shadow-[0_8px_22px_-8px_rgba(99,102,241,0.65)]'
                  : 'border-indigo-200 dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.05] text-slate-800 dark:text-indigo-100 hover:border-violet-400/60'
              }`}
            >
              Custom
            </button>
          </div>

          {durationPreset === 'custom' && (
            <div className="max-w-[200px]">
              <label
                htmlFor="custom-duration"
                className="block text-xs font-bold text-slate-600 dark:text-indigo-200/80 mb-1"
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
                className="gaming-input font-mono font-bold tabular-nums"
              />
            </div>
          )}

          <div className="max-w-[240px] pt-2">
            <label
              htmlFor="max-participants"
              className="block text-sm font-bold text-slate-800 dark:text-indigo-100 mb-1.5"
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
              className="gaming-input font-mono font-bold tabular-nums"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-6 border-t border-indigo-200/70 dark:border-white/[0.10] grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              checked: allowLateJoin,
              onChange: setAllowLateJoin,
              title: 'Allow late joining',
              desc: 'Students can join even after the game timer starts.',
            },
            {
              checked: leaderboardVisible,
              onChange: setLeaderboardVisible,
              title: 'Show live leaderboard to students',
              desc: 'Displays class rankings while the puzzle is active.',
            },
            {
              checked: allowPause,
              onChange: setAllowPause,
              title: 'Enable teacher pause button',
              desc: 'Lets you temporarily freeze the countdown for announcements.',
            },
            {
              checked: startImmediately,
              onChange: setStartImmediately,
              title: 'Start game immediately',
              desc: 'Leave unchecked to gather students in the waiting lobby first.',
            },
          ].map((opt) => (
            <label
              key={opt.title}
              className="flex items-start gap-3 cursor-pointer rounded-xl border border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/40 dark:bg-white/[0.03] p-3.5 hover:border-violet-400/50 transition-colors"
            >
              <input
                type="checkbox"
                checked={opt.checked}
                onChange={(e) => opt.onChange(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-indigo-300 text-violet-600 focus:ring-violet-500 accent-violet-600"
              />
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {opt.title}
                </span>
                <span className="block text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-0.5">
                  {opt.desc}
                </span>
              </span>
            </label>
          ))}
        </div>

        {/* Basic Anti-Cheating Controls */}
        <div className="pt-6 border-t border-indigo-200/70 dark:border-white/[0.10] space-y-3">
          <div>
            <span className="block text-sm font-bold text-slate-800 dark:text-indigo-100">
              Basic Anti-Cheating Controls
            </span>
            <p className="text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-0.5">
              Applied automatically only inside the student Sudoku game interface.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                id: 'toggle-disable-right-click',
                checked: disableRightClick,
                onChange: setDisableRightClick,
                title: 'Disable Right-Click',
                desc: 'Prevents students from opening the context menu while playing.',
              },
              {
                id: 'toggle-disable-copy-paste',
                checked: disableCopyPaste,
                onChange: setDisableCopyPaste,
                title: 'Disable Copy & Paste',
                desc: 'Disables copying and pasting text within the Sudoku game interface.',
              },
            ].map((opt) => (
              <div
                key={opt.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/40 dark:bg-white/[0.03] p-3.5 hover:border-violet-400/50 transition-colors"
              >
                <div className="min-w-0">
                  <label
                    htmlFor={opt.id}
                    className="block text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {opt.title}
                  </label>
                  <span className="block text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-0.5">
                    {opt.desc}
                  </span>
                </div>
                <button
                  id={opt.id}
                  type="button"
                  role="switch"
                  aria-checked={opt.checked}
                  aria-label={opt.title}
                  data-testid={opt.id}
                  onClick={() => opt.onChange(!opt.checked)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    opt.checked
                      ? 'border-transparent bg-gradient-to-r from-violet-600 to-sky-500'
                      : 'border-slate-300 dark:border-white/[0.18] bg-slate-200 dark:bg-white/[0.10]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${
                      opt.checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Optional Anti-Cheating Monitoring Settings */}
        <div className="pt-6 border-t border-indigo-200/70 dark:border-white/[0.10] space-y-3">
          <div>
            <span className="block text-sm font-bold text-slate-800 dark:text-indigo-100">
              Anti-Cheating Monitoring Settings (Optional)
            </span>
            <p className="text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-0.5">
              Events appear on the teacher dashboard for review only — no screenshots, keystrokes, or browsing history are captured.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                id: 'toggle-monitor-right-click',
                checked: monitorRightClick,
                onChange: setMonitorRightClick,
                title: 'Right-click monitoring',
                desc: 'Logs right-click attempts inside the Sudoku game interface with timestamps.',
              },
              {
                id: 'toggle-monitor-tab-switch',
                checked: monitorTabSwitch,
                onChange: setMonitorTabSwitch,
                title: 'Tab-switch monitoring',
                desc: 'Detects when a student switches tabs or minimizes the browser and tracks duration.',
              },
              {
                id: 'toggle-monitor-window-focus',
                checked: monitorWindowFocus,
                onChange: setMonitorWindowFocus,
                title: 'Window-focus monitoring',
                desc: 'Logs when the game window loses focus (e.g., switching to another app).',
              },
              {
                id: 'toggle-monitor-window-resize',
                checked: monitorWindowResize,
                onChange: setMonitorWindowResize,
                title: 'Window-resize monitoring',
                desc: 'Flags significant resizing such as split-screen; ignores minor adjustments.',
              },
              {
                id: 'toggle-fullscreen-mode',
                checked: fullscreenMode,
                onChange: setFullscreenMode,
                title: 'Fullscreen mode',
                desc: 'Prompts students to play fullscreen and logs exits during active gameplay.',
              },
              {
                id: 'toggle-realtime-alerts',
                checked: realtimeAlerts,
                onChange: setRealtimeAlerts,
                title: 'Real-time teacher alerts',
                desc: 'Shows live toast notifications when monitoring events occur in this room.',
              },
            ].map((opt) => (
              <div
                key={opt.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/40 dark:bg-white/[0.03] p-3.5 hover:border-violet-400/50 transition-colors"
              >
                <div className="min-w-0">
                  <label
                    htmlFor={opt.id}
                    className="block text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {opt.title}
                  </label>
                  <span className="block text-xs font-medium text-slate-600 dark:text-indigo-200/70 mt-0.5">
                    {opt.desc}
                  </span>
                </div>
                <button
                  id={opt.id}
                  type="button"
                  role="switch"
                  aria-checked={opt.checked}
                  aria-label={opt.title}
                  data-testid={opt.id}
                  onClick={() => opt.onChange(!opt.checked)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    opt.checked
                      ? 'border-transparent bg-gradient-to-r from-violet-600 to-sky-500'
                      : 'border-slate-300 dark:border-white/[0.18] bg-slate-200 dark:bg-white/[0.10]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${
                      opt.checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-indigo-200/65 leading-relaxed rounded-xl border border-indigo-200/50 dark:border-white/[0.08] bg-white/40 dark:bg-white/[0.02] px-3.5 py-2.5">
            Note: Browsers cannot detect external apps or AI tools (such as Google Lens, Gemini, or ChatGPT) running outside the tab. These controls record visibility, focus, resize, and fullscreen changes as review indicators. For stricter lock-down, schools may use managed device or kiosk policies separately.
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="gaming-btn-secondary px-5 py-2.5 rounded-xl text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="gaming-btn-primary px-7 py-3 rounded-xl text-sm sm:text-base"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Generating Puzzle...' : 'Create Room & Get Code'}</span>
          </button>
        </div>
      </form>
    </MotionReveal>
  );
}
