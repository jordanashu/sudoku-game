import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Maximize2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AnimeMascot } from '../components/AnimeMascot.tsx';
import { MotionReveal } from '../components/GameMotion.tsx';
import { BorderBeam } from '../components/MagicUi.tsx';
import { capitalize, formatDuration, isValidRoomCode } from '../lib/format.ts';
import {
  enterFullscreen,
  getFullscreenElement,
  isFullscreenSupported,
  markFullscreenFallbackAllowed,
} from '../lib/fullscreen.ts';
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
  const [joinedState, setJoinedState] = useState<{
    roomCode: string;
    token: string;
    studentName: string;
    room: PublicRoomSummary;
  } | null>(null);
  const [enteringFullscreen, setEnteringFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const fullscreenSupported = isFullscreenSupported();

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
      const joinedRoom = data.payload?.room as PublicRoomSummary | undefined;
      const joinedName = (data.payload?.participant?.studentName as string | undefined) || studentName.trim();

      if (joinedRoom?.fullscreenMode && !getFullscreenElement()) {
        setFullscreenError('');
        setJoinedState({
          roomCode: code,
          token: data.participantToken,
          studentName: joinedName,
          room: joinedRoom,
        });
        return;
      }

      if (joinedRoom?.fullscreenMode && getFullscreenElement()) {
        fetch(`/api/rooms/${code}/fullscreen`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${data.participantToken}`,
          },
          body: JSON.stringify({ inFullscreen: true }),
          keepalive: true,
        }).catch(() => {});
      }

      onNavigate(`/play/${code}`);
    } catch {
      setError('Network error while joining room. Please try again.');
    } finally {
      setJoining(false);
    }
  }

  async function handleEnterFullscreenAndJoin() {
    if (!joinedState || enteringFullscreen) return;
    setEnteringFullscreen(true);
    setFullscreenError('');
    try {
      const ok = await enterFullscreen();
      if (!ok) {
        setFullscreenError(
          'Fullscreen mode could not be activated. Please click the button again or allow fullscreen access in your browser.',
        );
        return;
      }

      fetch(`/api/rooms/${joinedState.roomCode}/fullscreen`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${joinedState.token}`,
        },
        body: JSON.stringify({ inFullscreen: true }),
        keepalive: true,
      }).catch(() => {});

      onNavigate(`/play/${joinedState.roomCode}`);
    } finally {
      setEnteringFullscreen(false);
    }
  }

  if (joinedState) {
    const isLive = joinedState.room.gameStatus === 'active' || joinedState.room.gameStatus === 'paused';
    return (
      <MotionReveal
        triggerKey="join-fullscreen-activation"
        className="max-w-xl mx-auto px-4 sm:px-6 py-12 sm:py-20"
      >
        <div
          data-testid="join-fullscreen-activation-screen"
          className="relative gaming-card-strong p-8 sm:p-10 text-center space-y-6"
        >
          <BorderBeam durationSec={11} />
          <div className="max-w-xs mx-auto">
            <AnimeMascot mood="waiting" size="sm" compact message="You’re in! Let’s launch fullscreen." />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-violet-600 dark:text-sky-300">
              {joinedState.room.gameTitle} • Room {joinedState.roomCode}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              You&apos;re In! Enter Fullscreen to Continue
            </h1>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
              Welcome,{' '}
              <span className="font-extrabold text-slate-900 dark:text-white">
                {joinedState.studentName}
              </span>
              .{' '}
              {isLive
                ? 'The competition is already live! Activate fullscreen mode to jump straight into your unique Sudoku board.'
                : 'Activate fullscreen mode to enter the waiting lobby. You will stay in fullscreen automatically when your teacher starts the game.'}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border border-indigo-200/80 dark:border-violet-400/35 bg-indigo-50/70 dark:bg-white/[0.05] px-5 py-3 text-xs font-bold text-slate-700 dark:text-indigo-100">
            <span className="text-violet-700 dark:text-sky-300">
              {capitalize(joinedState.room.difficulty)}
            </span>
            <span aria-hidden="true">•</span>
            <span>{formatDuration(joinedState.room.durationSeconds)}</span>
            <span aria-hidden="true">•</span>
            <span className={isLive ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}>
              {isLive ? 'Game Live' : 'Waiting Lobby Ready'}
            </span>
          </div>

          {fullscreenError && (
            <div
              role="alert"
              data-testid="fullscreen-error-message"
              className="rounded-xl border border-rose-400/50 bg-rose-500/12 px-4 py-3 text-left text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fullscreenError}</span>
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              data-testid="enter-fullscreen-join-btn"
              disabled={enteringFullscreen}
              onClick={() => void handleEnterFullscreenAndJoin()}
              className="gaming-btn-primary w-full py-4 rounded-2xl text-base disabled:opacity-65"
            >
              <Maximize2 className="w-5 h-5" />
              <span>
                {enteringFullscreen ? 'Entering Fullscreen...' : 'Enter Fullscreen & Join Game'}
              </span>
            </button>

            {!fullscreenSupported && (
              <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4 text-left space-y-2.5">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  Your current browser or device does not support the Fullscreen API. You can continue in a focused view.
                </p>
                <button
                  type="button"
                  data-testid="continue-supported-view-btn"
                  onClick={() => {
                    markFullscreenFallbackAllowed(joinedState.roomCode);
                    onNavigate(`/play/${joinedState.roomCode}`);
                  }}
                  className="gaming-btn-secondary w-full py-2.5 rounded-xl text-xs"
                >
                  Continue in Supported View
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-indigo-200/70">
            Your room session and unique Sudoku puzzle are already saved. Exiting fullscreen notifies your teacher, but you will never be automatically disqualified.
          </p>
        </div>
      </MotionReveal>
    );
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

      <div className="mt-6">
        <AnimeMascot mood="waiting" size="sm" compact message="Enter your room code to get your unique puzzle!" />
      </div>

      <form
        onSubmit={handleSubmit}
        className="relative mt-5 gaming-card-strong p-6 sm:p-8 space-y-5"
      >
        <BorderBeam durationSec={13} />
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

        {/* Academic Honesty & Privacy Notice */}
        <div
          data-testid="academic-honesty-notice"
          className="rounded-2xl border border-indigo-300/60 dark:border-violet-400/30 bg-indigo-50/70 dark:bg-violet-500/[0.08] p-4 text-xs leading-relaxed text-slate-700 dark:text-indigo-100/85 space-y-1.5"
        >
          <div className="flex items-center gap-2 font-display text-xs font-extrabold uppercase tracking-wider text-violet-700 dark:text-sky-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Academic Honesty Notice</span>
          </div>
          <p className="font-medium">
            Please solve this Sudoku challenge on your own without external assistance tools (such as Google Lens, Gemini, ChatGPT, or other apps).
          </p>
          {preview ? (
            <p className="text-[11px] font-medium text-slate-600 dark:text-indigo-200/75">
              {preview.monitorRightClick ||
              preview.monitorTabSwitch ||
              preview.monitorWindowFocus ||
              preview.monitorWindowResize ||
              preview.fullscreenMode
                ? `This room logs browser activity for teacher review (${[
                    preview.monitorRightClick && 'right-clicks',
                    preview.monitorTabSwitch && 'tab switches',
                    preview.monitorWindowFocus && 'focus changes',
                    preview.monitorWindowResize && 'major resizes',
                    preview.fullscreenMode && 'fullscreen exits',
                  ]
                    .filter(Boolean)
                    .join(', ')}). Events are review indicators only—no screenshots, keystrokes, or browsing history are captured.`
                : 'Activity monitoring is turned off for this room.'}
            </p>
          ) : (
            <p className="text-[11px] font-medium text-slate-600 dark:text-indigo-200/75">
              Depending on teacher settings, browser events like tab switches, focus changes, right-clicks, or fullscreen exits may be shared with your teacher for review. No screenshots, keystrokes, or browsing history are captured.
            </p>
          )}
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
