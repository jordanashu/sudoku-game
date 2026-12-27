import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Link2,
  Pause,
  Play,
  Share2,
  Square,
  Trophy,
  XCircle,
} from 'lucide-react';
import { ActivityAlertToast, type ActivityAlertItem } from '../components/ActivityAlertToast.tsx';
import { AnimeMascot } from '../components/AnimeMascot.tsx';
import { AntiCheatMonitor } from '../components/AntiCheatMonitor.tsx';
import { MotionReveal, WinnerCelebration } from '../components/GameMotion.tsx';
import { AnimatedNumber, BorderBeam } from '../components/MagicUi.tsx';
import { PodiumView } from '../components/PodiumView.tsx';
import { QrCodeCanvas } from '../components/QrCodeCanvas.tsx';
import { summarizeParticipantActivity, type ParticipantActivitySummary } from '../lib/activity.ts';
import {
  buildShortJoinUrl,
  buildWhatsAppShareUrl,
  capitalize,
  computeRemainingMs,
  formatDuration,
  formatRemainingMs,
  resolveShareableOrigin,
} from '../lib/format.ts';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from '../lib/reports.ts';
import {
  buildTeacherControlUrl,
  getTeacherToken,
  setTeacherToken,
} from '../lib/session.ts';
import { useRoomSocket } from '../lib/useRoomSocket.ts';
import type {
  LeaderboardEntry,
  LiveParticipantRow,
  PublicRoomSummary,
  TeacherRoomPayload,
  WsServerMessage,
} from '../lib/types.ts';

interface TeacherDashboardPageProps {
  roomCode: string;
  onNavigate: (path: string) => void;
}

export function TeacherDashboardPage({
  roomCode,
  onNavigate,
}: TeacherDashboardPageProps) {
  const [token, setToken] = useState(() => getTeacherToken(roomCode));
  const [manualToken, setManualToken] = useState('');
  const [room, setRoom] = useState<PublicRoomSummary | null>(null);
  const [participants, setParticipants] = useState<LiveParticipantRow[]>([]);
  const [results, setResults] = useState<LeaderboardEntry[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<'end' | 'close' | null>(null);
  const [activitySummaries, setActivitySummaries] = useState<ParticipantActivitySummary[]>([]);
  const [selectedActivityParticipantId, setSelectedActivityParticipantId] = useState<number | null>(
    null,
  );
  const [activityAlerts, setActivityAlerts] = useState<ActivityAlertItem[]>([]);

  const loadDashboard = useCallback(
    async (activeToken: string) => {
      if (!activeToken) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/rooms/${roomCode}/teacher`, {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not load teacher dashboard.');
          setLoading(false);
          return;
        }
        const payload = data as TeacherRoomPayload;
        const offset = new Date(payload.room.serverNow).getTime() - Date.now();
        setClockOffsetMs(offset);
        setRoom(payload.room);
        setParticipants(payload.participants);
        setResults(payload.results);
        setActivitySummaries(payload.activitySummaries ?? []);
      } catch {
        setError('Network error while loading dashboard.');
      } finally {
        setLoading(false);
      }
    },
    [roomCode],
  );

  useEffect(() => {
    const resolved = getTeacherToken(roomCode);
    setToken(resolved);
    if (resolved) {
      void loadDashboard(resolved);
    } else {
      setLoading(false);
    }
  }, [roomCode, loadDashboard]);

  // Real-time WebSocket updates for teacher dashboard
  const { connected } = useRoomSocket({
    roomCode,
    role: 'teacher',
    token,
    enabled: Boolean(token && room),
    onMessage: (msg: WsServerMessage) => {
      if (msg.type === 'room:state') {
        const offset = new Date(msg.room.serverNow).getTime() - Date.now();
        setClockOffsetMs(offset);
        setRoom(msg.room);
      } else if (msg.type === 'participants:snapshot') {
        setParticipants(msg.participants);
      } else if (msg.type === 'participant:updated') {
        setParticipants((prev) => {
          const idx = prev.findIndex((p) => p.participantId === msg.participant.participantId);
          if (idx === -1) return [...prev, msg.participant];
          const next = prev.slice();
          next[idx] = msg.participant;
          return next;
        });
        setActivitySummaries((prev) => {
          if (prev.some((s) => s.participantId === msg.participant.participantId)) {
            return prev.map((s) =>
              s.participantId === msg.participant.participantId
                ? { ...s, participantStatus: msg.participant.status }
                : s,
            );
          }
          return [
            ...prev,
            summarizeParticipantActivity(
              {
                participantId: msg.participant.participantId,
                studentName: msg.participant.studentName,
                className: msg.participant.className,
                status: msg.participant.status,
              },
              [],
              roomCode,
              room?.gameStatus ?? 'waiting',
            ),
          ];
        });
        setRoom((prev) => (prev ? { ...prev, ...msg.counts } : prev));
      } else if (msg.type === 'activity:logged') {
        setActivitySummaries((prev) => {
          const idx = prev.findIndex((s) => s.participantId === msg.summary.participantId);
          if (idx === -1) return [...prev, msg.summary];
          const next = prev.slice();
          next[idx] = msg.summary;
          return next;
        });
        if (room?.realtimeAlerts && msg.event.durationMs === null) {
          const alertId = `${msg.event.id}-${Date.now()}`;
          setActivityAlerts((prev) => [{ id: alertId, event: msg.event }, ...prev].slice(0, 5));
          window.setTimeout(() => {
            setActivityAlerts((prev) => prev.filter((a) => a.id !== alertId));
          }, 7000);
        }
      } else if (msg.type === 'activity:review_updated') {
        setActivitySummaries((prev) => {
          const idx = prev.findIndex((s) => s.participantId === msg.summary.participantId);
          if (idx === -1) return [...prev, msg.summary];
          const next = prev.slice();
          next[idx] = msg.summary;
          return next;
        });
      } else if (msg.type === 'fullscreen:updated') {
        setActivitySummaries((prev) => {
          const idx = prev.findIndex((s) => s.participantId === msg.summary.participantId);
          if (idx === -1) return [...prev, msg.summary];
          const next = prev.slice();
          next[idx] = msg.summary;
          return next;
        });
      } else if (msg.type === 'leaderboard:updated') {
        setResults(msg.leaderboard);
      } else if (msg.type === 'room:ended') {
        const offset = new Date(msg.room.serverNow).getTime() - Date.now();
        setClockOffsetMs(offset);
        setRoom(msg.room);
        setResults(msg.results);
        void loadDashboard(token);
      }
    },
  });

  // Authoritative ticking countdown timer
  useEffect(() => {
    if (!room) return;
    const tick = () => {
      setRemainingMs(
        computeRemainingMs(
          room.endTime,
          room.pausedRemainingMs,
          room.gameStatus,
          clockOffsetMs,
        ),
      );
    };
    tick();
    if (room.gameStatus !== 'active') return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [room, clockOffsetMs]);

  const joinUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return buildShortJoinUrl(origin, roomCode);
  }, [roomCode]);

  const resultsUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${resolveShareableOrigin(origin)}/results/${roomCode}`;
  }, [roomCode]);

  const isPrivateDevHost =
    typeof window !== 'undefined' && /^https:\/\/ais-dev-/.test(window.location.origin);

  const teacherUrl = useMemo(
    () => (token ? buildTeacherControlUrl(roomCode, token) : ''),
    [roomCode, token],
  );

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored
    }
  }

  async function sendControlAction(action: 'start' | 'pause' | 'resume' | 'end' | 'close') {
    setActionBusy(true);
    setError('');
    setConfirmEnd(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Action failed.');
        return;
      }
      if (data.room) {
        setClockOffsetMs(new Date(data.room.serverNow).getTime() - Date.now());
        setRoom(data.room);
      }
      if (data.participants) setParticipants(data.participants);
      if (data.results) setResults(data.results);
    } catch {
      setError('Network error while updating room status.');
    } finally {
      setActionBusy(false);
    }
  }

  function handleExport(kind: 'pdf' | 'xlsx' | 'csv') {
    if (!room) return;
    const rows: LeaderboardEntry[] =
      results.length > 0
        ? results
        : participants.map((p, idx) => ({
            rank: idx + 1,
            participantId: p.participantId,
            studentName: p.studentName,
            className: p.className,
            status: p.status === 'completed' ? 'completed' : 'incomplete',
            completionTimeSec: p.completionTimeSec,
            incorrectEntries: p.incorrectEntries,
            totalMistakes: p.totalMistakes,
            correctEntries: p.correctEntries,
            totalEditable: p.totalEditable,
            accuracy: p.accuracy,
            score: p.score,
          }));
    if (kind === 'pdf') downloadPdfReport(room, rows, activitySummaries);
    else if (kind === 'xlsx') downloadExcelReport(room, rows, activitySummaries);
    else downloadCsvReport(room, rows);
  }

  // Fallback prompt when visiting teacher URL without #token=...
  if (!token) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="gaming-card-strong p-8 space-y-5">
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Teacher Control Access
          </h1>
          <p className="text-sm font-medium text-slate-600 dark:text-indigo-200/80">
            Enter your teacher control token for room{' '}
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {roomCode}
            </span>{' '}
            to open the live monitoring dashboard, or open your saved teacher control link.
          </p>
          <input
            type="password"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Paste teacher control token"
            className="gaming-input text-sm"
          />
          <button
            type="button"
            onClick={() => {
              const trimmed = manualToken.trim();
              if (!trimmed) return;
              setTeacherToken(roomCode, trimmed);
              setToken(trimmed);
              void loadDashboard(trimmed);
            }}
            className="gaming-btn-primary w-full py-3 rounded-xl text-sm"
          >
            Unlock Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="gaming-loader-ring" aria-hidden="true" />
        <p className="text-sm font-bold text-slate-600 dark:text-indigo-200/80">
          Loading teacher control room...
        </p>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="gaming-card-strong p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Unable to open room {roomCode}
          </h1>
          <p className="text-sm font-bold text-rose-600 dark:text-rose-300">
            {error || 'Room not found.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="gaming-btn-primary px-5 py-2.5 rounded-xl text-sm"
          >
            Create a New Room
          </button>
        </div>
      </div>
    );
  }

  const timerDisplay =
    room.gameStatus === 'waiting'
      ? formatDuration(room.durationSeconds)
      : room.gameStatus === 'ended' || room.gameStatus === 'closed'
        ? '00:00'
        : formatRemainingMs(remainingMs);

  const sortedTable = participants.slice().sort((a, b) => {
    if (a.status === 'completed' && b.status !== 'completed') return -1;
    if (b.status === 'completed' && a.status !== 'completed') return 1;
    if (b.score !== a.score) return b.score - a.score;
    return a.studentName.localeCompare(b.studentName);
  });

  return (
    <MotionReveal className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 lg:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm font-bold text-slate-600 dark:text-indigo-200/80">
            <span className="text-violet-600 dark:text-sky-300 whitespace-nowrap">Teacher Dashboard</span>
            {room.className && (
              <span className="whitespace-nowrap">• {room.className}</span>
            )}
            <span className="whitespace-nowrap">• {capitalize(room.difficulty)}</span>
            <span
              className={`whitespace-nowrap ${
                room.gameStatus === 'active'
                  ? 'text-emerald-600 dark:text-emerald-300'
                  : room.gameStatus === 'paused'
                    ? 'text-amber-600 dark:text-amber-300'
                    : room.gameStatus === 'waiting'
                      ? 'text-indigo-600 dark:text-sky-300'
                      : 'text-slate-600 dark:text-indigo-200/70'
              }`}
            >
              • Status: {capitalize(room.gameStatus)}
            </span>
            {connected && (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                Live
              </span>
            )}
          </div>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white truncate">
            {room.gameTitle}
          </h1>
        </div>

        {/* Teacher Action Controls */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          {room.gameStatus === 'waiting' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void sendControlAction('start')}
              className="gaming-btn-emerald px-4 py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>Start Game</span>
            </button>
          )}

          {room.gameStatus === 'active' && room.allowPause && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void sendControlAction('pause')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 text-xs sm:text-sm font-bold disabled:opacity-50 transition-all whitespace-nowrap"
            >
              <Pause className="w-4 h-4" />
              <span>Pause Game</span>
            </button>
          )}

          {room.gameStatus === 'paused' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void sendControlAction('resume')}
              className="gaming-btn-emerald px-4 py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>Resume Game</span>
            </button>
          )}

          {(room.gameStatus === 'active' || room.gameStatus === 'paused') && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setConfirmEnd('end')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold disabled:opacity-50 shadow-[0_8px_22px_-8px_rgba(225,29,72,0.65)] transition-all whitespace-nowrap"
            >
              <Square className="w-4 h-4" />
              <span>End Game</span>
            </button>
          )}

          {room.gameStatus !== 'closed' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setConfirmEnd('close')}
              className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap"
            >
              <XCircle className="w-4 h-4" />
              <span>Close Room</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate(`/results/${roomCode}`)}
            className="gaming-btn-primary px-3.5 py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap"
          >
            <Trophy className="w-4 h-4" />
            <span>View Leaderboard</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Confirmation bar for End/Close */}
      {confirmEnd && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 p-4 flex flex-wrap items-center justify-between gap-4 backdrop-blur-md">
          <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
            {confirmEnd === 'end'
              ? 'End the game now and automatically calculate final Gold, Silver, and Bronze rankings?'
              : 'Close this room? Students will no longer be able to join or submit moves.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmEnd(null)}
              className="gaming-btn-secondary px-3.5 py-1.5 rounded-lg text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void sendControlAction(confirmEnd)}
              className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
            >
              Confirm {confirmEnd === 'end' ? 'End Game' : 'Close Room'}
            </button>
          </div>
        </div>
      )}

      {/* Automatic / Final Game Ended Banner */}
      {(room.gameStatus === 'ended' || room.gameStatus === 'closed') && (
        <>
          <WinnerCelebration active={room.endedReason === 'first_completion' && Boolean(room.winnerName)} />
          <div
            data-testid="teacher-ended-banner"
            className="rounded-2xl border-2 border-amber-400/60 bg-gradient-to-r from-amber-500/15 via-violet-500/10 to-sky-500/10 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 backdrop-blur-xl shadow-[0_12px_36px_-14px_rgba(245,158,11,0.45)]"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-lg">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {room.endedReason === 'first_completion' && room.winnerName
                    ? `Winner Declared! ${room.winnerName} completed the puzzle first.`
                    : room.endedReason === 'time_expired'
                      ? 'Time Is Up — Final Rankings Ready'
                      : room.gameStatus === 'closed'
                        ? 'Room Closed — Final Rankings Saved'
                        : 'Game Ended — Final Rankings Ready'}
                </h2>
                <p className="text-sm font-medium text-slate-700 dark:text-indigo-100/80 mt-0.5">
                  {room.endedReason === 'first_completion'
                    ? 'The game ended automatically, the timer stopped, and every participant’s board was locked and ranked.'
                    : 'All participant progress has been locked and ranked automatically by the server.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`/results/${roomCode}`)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-sm font-bold shadow-md transition-all whitespace-nowrap"
            >
              <Trophy className="w-4 h-4" />
              <span>Open Public Results</span>
            </button>
          </div>
        </>
      )}

      {/* Room Code + Share + QR Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="relative lg:col-span-8 gaming-card-strong p-6 sm:p-8 flex flex-col justify-between gap-6">
          <BorderBeam durationSec={12} />
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0">
              <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-violet-600 dark:text-sky-300">
                Room Code
              </span>
              <div
                data-testid="teacher-room-code"
                className="font-mono text-5xl sm:text-6xl font-extrabold tracking-[0.14em] gaming-glow-text tabular-nums mt-1"
              >
                {room.roomCode}
              </div>
              <p className="mt-2.5 text-sm font-medium text-slate-600 dark:text-indigo-200/80 break-all">
                Join Link:{' '}
                <span className="font-bold text-slate-900 dark:text-white">{joinUrl}</span>
              </p>
              {isPrivateDevHost && (
                <p className="mt-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                  Using the shared app URL so students avoid 403 errors. Publish the app for open public access.
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-slate-500 dark:text-indigo-200/70">
                Remaining Time
              </span>
              <div
                className={`font-mono text-4xl sm:text-5xl font-extrabold tabular-nums mt-1 ${
                  room.gameStatus === 'active' && remainingMs <= 60_000
                    ? 'text-rose-500 dark:text-rose-300 gaming-timer-glow'
                    : room.gameStatus === 'active' && remainingMs <= 120_000
                      ? 'text-amber-500 dark:text-amber-300'
                      : 'text-slate-900 dark:text-white'
                }`}
              >
                {timerDisplay}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 pt-4 border-t border-indigo-200/70 dark:border-white/[0.10]">
            <button
              type="button"
              onClick={() => void copyText('code', room.roomCode)}
              className="gaming-btn-secondary px-2.5 py-2 rounded-xl text-xs whitespace-nowrap"
            >
              {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
            </button>

            <button
              type="button"
              onClick={() => void copyText('link', joinUrl)}
              className="gaming-btn-secondary px-2.5 py-2 rounded-xl text-xs whitespace-nowrap"
            >
              {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'link' ? 'Copied' : 'Copy Link'}</span>
            </button>

            <a
              href={buildWhatsAppShareUrl(room.gameTitle, room.roomCode, joinUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="gaming-btn-emerald px-2.5 py-2 rounded-xl text-xs whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => void copyText('results', resultsUrl)}
              className="gaming-btn-secondary px-2.5 py-2 rounded-xl text-xs whitespace-nowrap"
            >
              {copiedKey === 'results' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Trophy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'results' ? 'Copied' : 'Results Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => void copyText('teacher', teacherUrl)}
              className="gaming-btn-secondary px-2.5 py-2 rounded-xl text-xs whitespace-nowrap"
            >
              {copiedKey === 'teacher' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'teacher' ? 'Copied' : 'Teacher Link'}</span>
            </button>
          </div>
        </div>

        {/* Pure white padded frame guarantees reliable camera scanning in dark mode */}
        <div className="lg:col-span-4 gaming-card-strong p-6 flex flex-col items-center justify-center gap-3.5 text-center">
          <div className="bg-white p-3 rounded-2xl shadow-[0_8px_28px_-8px_rgba(124,58,237,0.45)] ring-2 ring-violet-300/50">
            <QrCodeCanvas value={joinUrl} size={156} />
          </div>
          <div>
            <div className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
              Scan to Join
            </div>
            <div className="text-xs font-medium text-slate-600 dark:text-indigo-200/75 mt-0.5">
              Students scan with any phone or tablet camera
            </div>
          </div>
          <AnimeMascot
            mood={room.completedCount > 0 && room.gameStatus === 'ended' ? 'victory' : 'waiting'}
            size="sm"
            compact
            message={
              room.gameStatus === 'waiting'
                ? 'Ready to launch the class challenge!'
                : room.gameStatus === 'active'
                  ? 'Live match running smoothly!'
                  : 'Great match! Check the podium below.'
            }
            className="w-full text-left"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Joined', value: room.totalJoined, note: `of ${room.maxParticipants} max`, tone: 'text-slate-900 dark:text-white' },
          { label: 'Active Participants', value: room.activeCount, note: 'connected in room', tone: 'text-violet-600 dark:text-sky-300' },
          { label: 'Completed', value: room.completedCount, note: 'finished puzzle', tone: 'text-emerald-600 dark:text-emerald-300' },
          { label: 'Still Playing', value: room.playingCount, note: 'in progress', tone: 'text-amber-600 dark:text-amber-300' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="gaming-card gaming-card-hover p-5"
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              {kpi.label}
            </div>
            <div className={`mt-1.5 font-mono text-3xl font-extrabold tabular-nums ${kpi.tone}`}>
              <AnimatedNumber value={kpi.value} />
            </div>
            <div className="text-xs font-medium text-slate-500 dark:text-indigo-200/65 mt-1">
              {kpi.note}
            </div>
          </div>
        ))}
      </div>

      {/* Automatic Final Leaderboard & Podium on Game End, or Live Monitor */}
      {room.gameStatus === 'ended' || room.gameStatus === 'closed' ? (
        <section className="space-y-4" data-testid="teacher-final-podium">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Final Leaderboard
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-indigo-200/75 mt-0.5">
                Automatically ranked by completion status, valid progress, and fewest mistakes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
          <PodiumView results={results} showHeroBackdrop={true} />
        </section>
      ) : (
        <div className="gaming-card overflow-hidden">
          <div className="px-6 py-4 border-b border-indigo-200/70 dark:border-white/[0.10] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Live Participant Monitor
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-indigo-200/70 mt-0.5">
                Each student receives a unique randomized puzzle at the same difficulty. Updates live as moves are submitted.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {sortedTable.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-display font-bold text-slate-800 dark:text-white">
                Waiting for students to join...
              </p>
              <p className="text-sm font-medium text-slate-500 dark:text-indigo-200/70 mt-1">
                Share room code{' '}
                <span className="font-mono font-extrabold text-violet-600 dark:text-sky-300">
                  {room.roomCode}
                </span>{' '}
                or display the QR code above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-indigo-200/70 dark:border-white/[0.10] text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200/70 bg-indigo-50/50 dark:bg-white/[0.03]">
                    <th className="py-3.5 px-6">Student Name</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Completion Time</th>
                    <th className="py-3.5 px-4 text-right">Accuracy</th>
                    <th className="py-3.5 px-6 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/80 dark:divide-white/[0.06] text-sm">
                  {sortedTable.map((row) => (
                    <tr
                      key={row.participantId}
                      className="hover:bg-indigo-50/70 dark:hover:bg-violet-500/[0.08] transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {row.studentName}
                        </div>
                        {row.className && (
                          <div className="text-xs font-medium text-slate-500 dark:text-indigo-200/65">
                            {row.className}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold">
                        <span
                          className={
                            row.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : row.status === 'playing'
                                ? 'text-violet-600 dark:text-sky-300'
                                : row.status === 'incomplete'
                                  ? 'text-amber-600 dark:text-amber-300'
                                  : 'text-slate-600 dark:text-indigo-200/70'
                          }
                        >
                          {capitalize(row.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                        {formatDuration(row.completionTimeSec)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                        {row.accuracy}%
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono font-extrabold tabular-nums text-violet-700 dark:text-sky-300">
                        {row.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Dedicated Anti-Cheating Monitoring Dashboard */}
      <AntiCheatMonitor
        room={room}
        summaries={activitySummaries}
        teacherToken={token}
        selectedParticipantId={selectedActivityParticipantId}
        onSelectParticipantId={setSelectedActivityParticipantId}
        onReviewUpdated={(updated) => {
          setActivitySummaries((prev) => {
            const idx = prev.findIndex((s) => s.participantId === updated.participantId);
            if (idx === -1) return [...prev, updated];
            const next = prev.slice();
            next[idx] = updated;
            return next;
          });
        }}
      />

      <ActivityAlertToast
        alerts={room.realtimeAlerts ? activityAlerts : []}
        onDismiss={(id) => setActivityAlerts((prev) => prev.filter((a) => a.id !== id))}
        onInspectStudent={(participantId) => setSelectedActivityParticipantId(participantId)}
      />
    </MotionReveal>
  );
}
