import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MotionReveal, WinnerCelebration } from '../components/GameMotion.tsx';
import { SudokuBoard } from '../components/SudokuBoard.tsx';
import {
  capitalize,
  computeRemainingMs,
  formatDuration,
  formatRemainingMs,
} from '../lib/format.ts';
import { getStudentToken } from '../lib/session.ts';
import {
  playErrorSound,
  playPlaceSound,
  playVictorySound,
  playWarningSound,
} from '../lib/sound.ts';
import { useRoomSocket } from '../lib/useRoomSocket.ts';
import type {
  LeaderboardEntry,
  PublicRoomSummary,
  StudentRoomPayload,
  WsServerMessage,
} from '../lib/types.ts';

interface StudentGamePageProps {
  roomCode: string;
  onNavigate: (path: string) => void;
}

export function StudentGamePage({ roomCode, onNavigate }: StudentGamePageProps) {
  const token = getStudentToken(roomCode);
  const [payload, setPayload] = useState<StudentRoomPayload | null>(null);
  const [room, setRoom] = useState<PublicRoomSummary | null>(null);
  const [boardState, setBoardState] = useState<number[]>(Array(81).fill(0));
  const [invalidIndices, setInvalidIndices] = useState<number[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const [recentlyUpdatedIndex, setRecentlyUpdatedIndex] = useState<number | null>(null);
  const [lastCorrectIndex, setLastCorrectIndex] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const warned2mRef = useRef(false);
  const warned1mRef = useRef(false);
  const moveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const moveSeqRef = useRef(0);

  const applyServerPayload = useCallback((data: StudentRoomPayload) => {
    setPayload(data);
    setRoom(data.room);
    setBoardState(data.boardState);
    setInvalidIndices(data.invalidIndices);
    setLeaderboard(data.leaderboard);
    setClockOffsetMs(new Date(data.room.serverNow).getTime() - Date.now());
  }, []);

  const loadState = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/rooms/${roomCode}/student`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load game state.');
        setLoading(false);
        return;
      }
      applyServerPayload(data as StudentRoomPayload);
    } catch {
      setError('Network error while connecting to game room.');
    } finally {
      setLoading(false);
    }
  }, [roomCode, token, applyServerPayload]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useRoomSocket({
    roomCode,
    role: 'student',
    token,
    enabled: Boolean(token && room),
    onMessage: (msg: WsServerMessage) => {
      if (msg.type === 'room:state') {
        const offset = new Date(msg.room.serverNow).getTime() - Date.now();
        setClockOffsetMs(offset);
        setRoom(msg.room);
      } else if (msg.type === 'leaderboard:updated') {
        setLeaderboard(msg.leaderboard);
      } else if (msg.type === 'room:ended') {
        const offset = new Date(msg.room.serverNow).getTime() - Date.now();
        setClockOffsetMs(offset);
        setRoom(msg.room);
        setLeaderboard(msg.results);
        void loadState();
      }
    },
  });

  // Authoritative server-synced countdown timer + 2m / 1m warnings
  useEffect(() => {
    if (!room) return;
    const tick = () => {
      const ms = computeRemainingMs(
        room.endTime,
        room.pausedRemainingMs,
        room.gameStatus,
        clockOffsetMs,
      );
      setRemainingMs(ms);

      if (room.gameStatus === 'active' && payload?.participant.status !== 'completed') {
        if (ms > 0 && ms <= 120_000 && ms > 60_000 && !warned2mRef.current) {
          warned2mRef.current = true;
          if (soundEnabled) playWarningSound();
        }
        if (ms > 0 && ms <= 60_000 && !warned1mRef.current) {
          warned1mRef.current = true;
          if (soundEnabled) playWarningSound();
        }
      }
    };
    tick();
    if (room.gameStatus !== 'active') return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [room, clockOffsetMs, payload?.participant.status, soundEnabled]);

  const sendMove = useCallback(
    async (cellIndex: number | null, value: number | null, resetAll = false) => {
      if (!token || !room || room.gameStatus !== 'active') return;
      if (payload?.participant.status === 'completed') return;

      const seq = ++moveSeqRef.current;

      // Optimistic local update for snappy single-cell feedback
      if (!resetAll && cellIndex !== null && value !== null && payload?.puzzle[cellIndex] === 0) {
        setBoardState((prev) => {
          const next = prev.slice();
          next[cellIndex] = value;
          return next;
        });
        setRecentlyUpdatedIndex(cellIndex);
        setNotes((prev) => {
          if (!prev[cellIndex]) return prev;
          const copy = { ...prev };
          delete copy[cellIndex];
          return copy;
        });
      } else if (resetAll && payload) {
        setBoardState(payload.puzzle.slice());
        setNotes({});
      }

      // Serialize outgoing moves so rapid typing never races on the server or reverts cells
      moveQueueRef.current = moveQueueRef.current
        .catch(() => {})
        .then(async () => {
          try {
            const res = await fetch(`/api/rooms/${roomCode}/move`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ cellIndex, value, resetAll }),
            });
            const data = await res.json();
            if (!res.ok) {
              setError(data.error || 'Could not save entry.');
              if (seq === moveSeqRef.current) {
                void loadState();
              }
              return;
            }
            setError('');
            const updated = data as StudentRoomPayload;
            const hadWrongIncrease = updated.totalMistakes > (payload?.totalMistakes ?? 0);

            if (seq === moveSeqRef.current) {
              applyServerPayload(updated);
              if (
                !resetAll &&
                cellIndex !== null &&
                value !== null &&
                value > 0 &&
                !updated.invalidIndices.includes(cellIndex)
              ) {
                setLastCorrectIndex(cellIndex);
              } else if (
                resetAll ||
                value === 0 ||
                (cellIndex !== null && updated.invalidIndices.includes(cellIndex))
              ) {
                setLastCorrectIndex(null);
              }
            } else {
              // Keep live server stats/leaderboard fresh without clobbering newer optimistic cell entries
              setLeaderboard(updated.leaderboard);
              setRoom(updated.room);
            }

            if (updated.participant.status === 'completed') {
              if (soundEnabled) playVictorySound();
            } else if (hadWrongIncrease) {
              if (soundEnabled) playErrorSound();
            } else if (!resetAll && value && value > 0) {
              if (soundEnabled) playPlaceSound();
            }
          } catch {
            setError('Connection hiccup while saving move. Retrying sync...');
            if (seq === moveSeqRef.current) {
              void loadState();
            }
          }
        });
    },
    [token, room, roomCode, payload, applyServerPayload, loadState, soundEnabled],
  );

  const handleEnterDigit = useCallback(
    (digit: number) => {
      if (selectedIndex === null || !payload) return;
      if (payload.puzzle[selectedIndex] !== 0) return;

      if (notesMode) {
        if (boardState[selectedIndex] !== 0) return;
        setNotes((prev) => {
          const cur = prev[selectedIndex] ?? [];
          const next = cur.includes(digit)
            ? cur.filter((d) => d !== digit)
            : [...cur, digit].sort();
          return { ...prev, [selectedIndex]: next };
        });
        return;
      }

      void sendMove(selectedIndex, digit, false);
    },
    [selectedIndex, payload, notesMode, boardState, sendMove],
  );

  const handleErase = useCallback(() => {
    if (selectedIndex === null || !payload) return;
    if (payload.puzzle[selectedIndex] !== 0) return;
    if (boardState[selectedIndex] === 0) {
      setNotes((prev) => {
        if (!prev[selectedIndex]) return prev;
        const copy = { ...prev };
        delete copy[selectedIndex];
        return copy;
      });
      return;
    }
    void sendMove(selectedIndex, 0, false);
  }, [selectedIndex, payload, boardState, sendMove]);

  if (!token) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="gaming-card-strong p-8 text-center space-y-5">
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Join Room {roomCode}
          </h1>
          <p className="text-sm font-medium text-slate-600 dark:text-indigo-200/80">
            Enter your name first to receive your own personal Sudoku board in this room.
          </p>
          <button
            type="button"
            onClick={() => onNavigate(`/join/${roomCode}`)}
            className="gaming-btn-primary px-6 py-3 rounded-xl text-sm"
          >
            Go to Join Form
          </button>
        </div>
      </div>
    );
  }

  if (loading || !payload || !room) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="gaming-loader-ring" aria-hidden="true" />
        <p className="text-sm font-bold text-slate-600 dark:text-indigo-200/80">
          {error || 'Connecting to classroom challenge...'}
        </p>
      </div>
    );
  }

  const isCompleted = payload.participant.status === 'completed';
  const isEnded = room.gameStatus === 'ended' || room.gameStatus === 'closed';
  const isPaused = room.gameStatus === 'paused';
  const isWaiting = room.gameStatus === 'waiting';

  const progressPct =
    payload.totalEditable > 0
      ? Math.round((payload.correctEntries / payload.totalEditable) * 100)
      : 0;

  // --- WAITING LOBBY ---
  if (isWaiting) {
    return (
      <MotionReveal triggerKey="waiting" className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <div className="gaming-card-strong p-8 sm:p-10 text-center space-y-6">
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet-600/30 to-sky-400/30 blur-lg animate-pulse" />
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-[0_12px_32px_-8px_rgba(99,102,241,0.75)]">
              <Clock className="w-8 h-8" />
            </div>
          </div>

          <div>
            <p className="text-sm font-extrabold tracking-wide text-violet-600 dark:text-sky-300">
              Room {room.roomCode} • {capitalize(room.difficulty)} • {formatDuration(room.durationSeconds)}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              {room.gameTitle}
            </h1>
            <p className="mt-3 font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
              Welcome,{' '}
              <span className="font-extrabold text-slate-900 dark:text-white">
                {payload.participant.studentName}
              </span>
              ! Waiting for your teacher to start the game. Your board will launch automatically.
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200/80 dark:border-violet-400/30 bg-indigo-50/70 dark:bg-white/[0.05] py-4 px-7 inline-flex items-center gap-3">
            <Users className="w-5 h-5 text-violet-600 dark:text-sky-300" />
            <span className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {room.totalJoined}
            </span>
            <span className="text-sm font-bold text-slate-600 dark:text-indigo-200/80">
              {room.totalJoined === 1 ? 'student joined' : 'students joined'}
            </span>
          </div>
        </div>
      </MotionReveal>
    );
  }

  // --- ENDED / CLOSED ---
  if (isEnded) {
    return (
      <MotionReveal triggerKey="ended" className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <WinnerCelebration active={isCompleted} />
        <div className="gaming-card-strong p-8 sm:p-10 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-[0_12px_32px_-8px_rgba(245,158,11,0.75)]">
            <Trophy className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm font-bold text-violet-600 dark:text-sky-300">
              {room.gameTitle} • Room {room.roomCode}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {isCompleted
                ? 'You Won — Challenge Complete!'
                : room.endedReason === 'first_completion'
                  ? 'Game Over! Another participant has completed the Sudoku challenge.'
                  : room.endedReason === 'teacher_ended' || room.endedReason === 'teacher_closed'
                    ? 'Game Ended by Teacher'
                    : 'Time Is Up — Game Ended'}
            </h1>
            <p className="mt-2.5 text-sm font-medium text-slate-600 dark:text-indigo-100/80">
              {isCompleted
                ? 'You finished first with every entry correct! The timer has stopped and final rankings are locked.'
                : room.endedReason === 'first_completion' && room.winnerName
                  ? `${room.winnerName} finished first. Your progress has been saved and final rankings are ready.`
                  : 'Your board is locked and final rankings have been calculated by the server.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 py-5 border-y border-indigo-200/70 dark:border-white/[0.10]">
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Score</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-violet-600 dark:text-sky-300">
                {payload.score}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Time</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {formatDuration(payload.completionTimeSec)}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Accuracy</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {payload.accuracy}%
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(`/results/${room.roomCode}`)}
            className="gaming-btn-primary w-full py-3.5 rounded-2xl text-base"
          >
            <Trophy className="w-4 h-4" />
            <span>View Final Podium &amp; Leaderboard</span>
          </button>
        </div>
      </MotionReveal>
    );
  }

  // --- ACTIVE / PAUSED / COMPLETED ---
  const showWarning2m = !isCompleted && !isPaused && remainingMs > 60_000 && remainingMs <= 120_000;
  const showWarning1m = !isCompleted && !isPaused && remainingMs > 0 && remainingMs <= 60_000;

  return (
    <MotionReveal triggerKey="active" className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      <WinnerCelebration active={isCompleted} />

      {/* Sleek Frosted Game HUD */}
      <div className="gaming-card p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-bold text-violet-600 dark:text-sky-300 truncate">
            {room.gameTitle} • Room {room.roomCode} • {capitalize(room.difficulty)}
          </div>
          <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white truncate">
            {payload.participant.studentName}
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          <div className="text-right">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              Score
            </div>
            <div className="font-mono text-2xl font-extrabold tabular-nums gaming-glow-text">
              {payload.score}
            </div>
          </div>

          <div
            className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-2xl border backdrop-blur-md transition-all duration-300 ${
              showWarning1m
                ? 'border-rose-400/60 bg-rose-500/15 shadow-[0_0_24px_-6px_rgba(244,63,94,0.65)]'
                : showWarning2m
                  ? 'border-amber-400/55 bg-amber-500/15 shadow-[0_0_20px_-6px_rgba(245,158,11,0.55)]'
                  : 'border-indigo-300/60 dark:border-violet-400/35 bg-gradient-to-r from-violet-500/[0.12] via-indigo-500/[0.12] to-sky-500/[0.12] shadow-[0_0_20px_-8px_rgba(99,102,241,0.55)]'
            }`}
          >
            <Clock
              className={`w-4 h-4 shrink-0 ${
                showWarning1m
                  ? 'text-rose-500 dark:text-rose-300'
                  : showWarning2m
                    ? 'text-amber-500 dark:text-amber-300'
                    : 'text-violet-600 dark:text-sky-300'
              }`}
              aria-hidden="true"
            />
            <div className="text-right leading-tight">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 dark:text-indigo-200/70">
                Time Left
              </div>
              <div
                className={`font-mono text-xl sm:text-2xl font-extrabold tabular-nums transition-colors ${
                  showWarning1m
                    ? 'text-rose-500 dark:text-rose-300 gaming-timer-glow'
                    : showWarning2m
                      ? 'text-amber-500 dark:text-amber-300'
                      : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatRemainingMs(remainingMs)}
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            onClick={() => setSoundEnabled((s) => !s)}
            className="gaming-btn-secondary p-2.5 rounded-xl"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Warning Banners */}
      {isPaused && (
        <div
          role="status"
          className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 flex items-center gap-2.5 text-sm font-bold text-amber-800 dark:text-amber-200 backdrop-blur-md"
        >
          <PauseCircle className="w-5 h-5 shrink-0" />
          <span>The teacher has paused the game. Your board is temporarily locked.</span>
        </div>
      )}

      {showWarning1m && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/50 bg-rose-500/15 px-4 py-3 flex items-center gap-2.5 text-sm font-bold text-rose-800 dark:text-rose-200 backdrop-blur-md"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>1 minute remaining! Double-check highlighted entries before time expires.</span>
        </div>
      )}

      {showWarning2m && (
        <div
          role="status"
          className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 flex items-center gap-2.5 text-sm font-bold text-amber-800 dark:text-amber-200 backdrop-blur-md"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>2 minutes remaining!</span>
        </div>
      )}

      {isCompleted && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/50 bg-emerald-500/12 px-5 py-4 flex flex-wrap items-center justify-between gap-4 backdrop-blur-md"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 dark:text-emerald-300 shrink-0" />
            <div>
              <div className="font-display font-extrabold text-emerald-900 dark:text-emerald-100">
                Puzzle Solved in {formatDuration(payload.completionTimeSec)}!
              </div>
              <div className="text-sm font-medium text-emerald-800 dark:text-emerald-200/85">
                Score: 100 • Accuracy: {payload.accuracy}% • Waiting for the rest of the class to finish.
              </div>
            </div>
          </div>
          {room.leaderboardVisible && (
            <button
              type="button"
              onClick={() => onNavigate(`/results/${room.roomCode}`)}
              className="gaming-btn-emerald px-4 py-2 rounded-xl text-sm"
            >
              View Live Standings
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {confirmReset && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
          <span className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Clear all your entries and restart from the original puzzle clues?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="gaming-btn-secondary px-3 py-1.5 rounded-lg text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void sendMove(null, null, true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              Reset Board
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Sudoku Board + Side Progress/Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <SudokuBoard
            puzzle={payload.puzzle}
            boardState={boardState}
            invalidIndices={invalidIndices}
            selectedIndex={selectedIndex}
            onSelectIndex={setSelectedIndex}
            onEnterDigit={handleEnterDigit}
            onErase={handleErase}
            onReset={() => setConfirmReset(true)}
            notesMode={notesMode}
            onToggleNotesMode={() => setNotesMode((m) => !m)}
            notes={notes}
            disabled={isPaused || isCompleted || isEnded}
            recentlyUpdatedIndex={recentlyUpdatedIndex}
            lastCorrectIndex={lastCorrectIndex}
          />
        </div>

        <aside className="lg:col-span-4 space-y-5">
          {/* Progress Summary */}
          <div className="gaming-card p-5 space-y-4">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Your Progress
            </h2>
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-indigo-200/80 mb-2 tabular-nums">
                <span>
                  {payload.correctEntries} of {payload.totalEditable} cells correct
                </span>
                <span className="text-violet-600 dark:text-sky-300">{progressPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-indigo-100 dark:bg-white/[0.08] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-sky-400 transition-all duration-500 ease-out shadow-[0_0_12px_rgba(99,102,241,0.65)]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 text-center border-t border-indigo-200/60 dark:border-white/[0.08]">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Correct</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
                  {payload.correctEntries}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Mistakes</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-rose-600 dark:text-rose-300">
                  {payload.totalMistakes}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Accuracy</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {payload.accuracy}%
                </div>
              </div>
            </div>
          </div>

          {/* Optional Live Class Leaderboard */}
          {room.leaderboardVisible && (
            <div className="gaming-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-indigo-200/70 dark:border-white/[0.10] flex items-center justify-between">
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Live Leaderboard
                </h2>
                <span className="text-xs font-bold text-violet-600 dark:text-sky-300 tabular-nums">
                  {room.completedCount}/{room.totalJoined} done
                </span>
              </div>
              <ul className="divide-y divide-indigo-100/80 dark:divide-white/[0.06] max-h-[340px] overflow-y-auto">
                {leaderboard.slice(0, 10).map((entry) => {
                  const isMe = entry.participantId === payload.participant.id;
                  return (
                    <li
                      key={entry.participantId}
                      className={`px-5 py-2.5 flex items-center justify-between text-sm transition-colors ${
                        isMe
                          ? 'bg-violet-500/[0.14] dark:bg-violet-500/[0.22] font-extrabold'
                          : 'hover:bg-indigo-50/50 dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-extrabold text-violet-600 dark:text-sky-300 w-6 tabular-nums">
                          {entry.rank}.
                        </span>
                        <span className="truncate font-bold text-slate-900 dark:text-white">
                          {entry.studentName}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-extrabold tabular-nums text-indigo-700 dark:text-sky-200 shrink-0 ml-2">
                        {entry.status === 'completed'
                          ? `${formatDuration(entry.completionTimeSec)} • 100`
                          : `${entry.score}`}
                      </div>
                    </li>
                  );
                })}
                {leaderboard.length === 0 && (
                  <li className="px-5 py-6 text-center text-xs font-medium text-slate-500 dark:text-indigo-200/70">
                    Rankings appear as classmates make moves.
                  </li>
                )}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </MotionReveal>
  );
}
