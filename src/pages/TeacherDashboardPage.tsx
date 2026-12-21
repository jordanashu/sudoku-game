import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  Pause,
  Play,
  Share2,
  Square,
  Trophy,
  XCircle,
} from 'lucide-react';
import { PodiumView } from '../components/PodiumView.tsx';
import { QrCodeCanvas } from '../components/QrCodeCanvas.tsx';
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
        setRoom((prev) => (prev ? { ...prev, ...msg.counts } : prev));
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
    if (kind === 'pdf') downloadPdfReport(room, rows);
    else if (kind === 'xlsx') downloadExcelReport(room, rows);
    else downloadCsvReport(room, rows);
  }

  // Fallback prompt when visiting teacher URL without #token=...
  if (!token) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-5">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Teacher Control Access
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Enter your teacher control token for room{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {roomCode}
            </span>{' '}
            to open the live monitoring dashboard, or open your saved teacher control link.
          </p>
          <input
            type="password"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Paste teacher control token"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
          >
            Unlock Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Unable to open room {roomCode}
        </h1>
        <p className="text-sm text-rose-600 dark:text-rose-400">{error || 'Room not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/create')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Create a New Room
        </button>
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span>Teacher Dashboard</span>
            {room.className && (
              <>
                <span aria-hidden="true">·</span>
                <span>{room.className}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{capitalize(room.difficulty)}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-medium ${
                room.gameStatus === 'active'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : room.gameStatus === 'paused'
                    ? 'text-amber-700 dark:text-amber-400'
                    : room.gameStatus === 'waiting'
                      ? 'text-indigo-700 dark:text-indigo-400'
                      : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Status: {capitalize(room.gameStatus)}
            </span>
            {connected && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  Live
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
            {room.gameTitle}
          </h1>
        </div>

        {/* Teacher Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {room.gameStatus === 'waiting' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void sendControlAction('start')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-sm font-semibold disabled:opacity-50 transition-colors"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium disabled:opacity-50 transition-colors"
            >
              <XCircle className="w-4 h-4" />
              <span>Close Room</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate(`/results/${roomCode}`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
          >
            <Trophy className="w-4 h-4" />
            <span>View Leaderboard</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Confirmation bar for End/Close */}
      {confirmEnd && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            {confirmEnd === 'end'
              ? 'End the game now and automatically calculate final Gold, Silver, and Bronze rankings?'
              : 'Close this room? Students will no longer be able to join or submit moves.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmEnd(null)}
              className="px-3.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-900 dark:text-amber-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void sendControlAction(confirmEnd)}
              className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Confirm {confirmEnd === 'end' ? 'End Game' : 'Close Room'}
            </button>
          </div>
        </div>
      )}

      {/* Automatic / Final Game Ended Banner */}
      {(room.gameStatus === 'ended' || room.gameStatus === 'closed') && (
        <div
          data-testid="teacher-ended-banner"
          className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {room.endedReason === 'first_completion' && room.winnerName
                  ? `Winner Declared! ${room.winnerName} completed the puzzle first.`
                  : room.endedReason === 'time_expired'
                    ? 'Time Is Up — Final Rankings Ready'
                    : room.gameStatus === 'closed'
                      ? 'Room Closed — Final Rankings Saved'
                      : 'Game Ended — Final Rankings Ready'}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                {room.endedReason === 'first_completion'
                  ? 'The game ended automatically, the timer stopped, and every participant’s board was locked and ranked.'
                  : 'All participant progress has been locked and ranked automatically by the server.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/results/${roomCode}`)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Trophy className="w-4 h-4" />
            <span>Open Public Results</span>
          </button>
        </div>
      )}

      {/* Room Code + Share + QR Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Room Code
              </span>
              <div
                data-testid="teacher-room-code"
                className="font-mono text-5xl sm:text-6xl font-bold tracking-[0.14em] text-indigo-600 dark:text-indigo-400 tabular-nums mt-1"
              >
                {room.roomCode}
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 break-all">
                Join Link: <span className="font-medium text-slate-900 dark:text-slate-200">{joinUrl}</span>
              </p>
              {isPrivateDevHost && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                  Using the shared app URL so students avoid 403 errors. Publish the app for open public access.
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Remaining Time
              </span>
              <div
                className={`font-mono text-4xl sm:text-5xl font-bold tabular-nums mt-1 ${
                  room.gameStatus === 'active' && remainingMs <= 60_000
                    ? 'text-rose-600 dark:text-rose-400'
                    : room.gameStatus === 'active' && remainingMs <= 120_000
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {timerDisplay}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void copyText('code', room.roomCode)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
            </button>

            <button
              type="button"
              onClick={() => void copyText('link', joinUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'link' ? 'Copied' : 'Copy Link'}</span>
            </button>

            <a
              href={buildWhatsAppShareUrl(room.gameTitle, room.roomCode, joinUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => void copyText('results', resultsUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'results' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Trophy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'results' ? 'Copied' : 'Results Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => void copyText('teacher', teacherUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'teacher' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'teacher' ? 'Copied' : 'Teacher Link'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center justify-center gap-3 text-center">
          <QrCodeCanvas value={joinUrl} size={168} />
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Scan to Join
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Students scan with any phone or tablet camera
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Joined', value: room.totalJoined, note: `of ${room.maxParticipants} max` },
          { label: 'Active Participants', value: room.activeCount, note: 'connected in room' },
          { label: 'Completed', value: room.completedCount, note: 'finished puzzle' },
          { label: 'Still Playing', value: room.playingCount, note: 'in progress' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {kpi.label}
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpi.value}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{kpi.note}</div>
          </div>
        ))}
      </div>

      {/* Automatic Final Leaderboard & Podium on Game End, or Live Monitor while waiting/active */}
      {room.gameStatus === 'ended' || room.gameStatus === 'closed' ? (
        <section className="space-y-4" data-testid="teacher-final-podium">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Final Leaderboard
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Automatically ranked by completion status, valid progress, and fewest mistakes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
          <PodiumView results={results} showHeroBackdrop={true} />
        </section>
      ) : (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Live Participant Monitor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Updates automatically as students join and submit entries.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Report</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {sortedTable.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-slate-700 dark:text-slate-300">
              Waiting for students to join...
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Share room code <span className="font-mono font-semibold">{room.roomCode}</span> or display the QR code above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Student Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Completion Time</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-6 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {sortedTable.map((row) => (
                  <tr
                    key={row.participantId}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {row.studentName}
                      </div>
                      {row.className && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {row.className}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium">
                      <span
                        className={
                          row.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.status === 'playing'
                              ? 'text-indigo-700 dark:text-indigo-400'
                              : row.status === 'incomplete'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {capitalize(row.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDuration(row.completionTimeSec)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.accuracy}%
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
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
    </div>
  );
}
