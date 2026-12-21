import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  PauseCircle,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Join Room {roomCode}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Enter your name first to receive your own personal Sudoku board in this room.
        </p>
        <button
          type="button"
          onClick={() => onNavigate(`/join/${roomCode}`)}
          className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
        >
          Go to Join Form
        </button>
      </div>
    );
  }

  if (loading || !payload || !room) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-sm text-slate-500 dark:text-slate-400">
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
      <div className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center space-y-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Clock className="w-7 h-7" />
          </div>
          <div>
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              Room {room.roomCode} · {capitalize(room.difficulty)} · {formatDuration(room.durationSeconds)}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
              {room.gameTitle}
            </h1>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Welcome, <span className="font-semibold text-slate-900 dark:text-slate-100">{payload.participant.studentName}</span>! Waiting for your teacher to start the game. Your board will appear automatically.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 py-4 px-6 inline-flex items-center gap-3">
            <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {room.totalJoined}
            </span>
            <span className="text-sm text-slate-600 dark:text-slate-400">
              {room.totalJoined === 1 ? 'student joined' : 'students joined'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // --- ENDED / CLOSED ---
  if (isEnded) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center space-y-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {room.gameTitle} · Room {room.roomCode}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
              {isCompleted
                ? 'You Won — Challenge Complete!'
                : room.endedReason === 'first_completion'
                  ? 'Game Over! Another participant has completed the Sudoku challenge.'
                  : room.endedReason === 'teacher_ended' || room.endedReason === 'teacher_closed'
                    ? 'Game Ended by Teacher'
                    : 'Time Is Up — Game Ended'}
            </h1>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              {isCompleted
                ? 'You finished first with every entry correct! The timer has stopped and final rankings are locked.'
                : room.endedReason === 'first_completion' && room.winnerName
                  ? `${room.winnerName} finished first. Your progress has been saved and final rankings are ready.`
                  : 'Your board is locked and final rankings have been calculated by the server.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 py-4 border-y border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Score</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {payload.score}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Time</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDuration(payload.completionTimeSec)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Accuracy</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {payload.accuracy}%
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(`/results/${room.roomCode}`)}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors"
          >
            View Final Podium &amp; Leaderboard
          </button>
        </div>
      </div>
    );
  }

  // --- ACTIVE / PAUSED / COMPLETED ---
  const showWarning2m = !isCompleted && !isPaused && remainingMs > 60_000 && remainingMs <= 120_000;
  const showWarning1m = !isCompleted && !isPaused && remainingMs > 0 && remainingMs <= 60_000;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Compact Game HUD */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {room.gameTitle} · Room {room.roomCode} · {capitalize(room.difficulty)}
          </div>
          <div className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
            {payload.participant.studentName}
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Score</div>
            <div className="font-mono text-xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {payload.score}
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Time Left</div>
            <div
              className={`font-mono text-2xl font-bold tabular-nums ${
                showWarning1m
                  ? 'text-rose-600 dark:text-rose-400'
                  : showWarning2m
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatRemainingMs(remainingMs)}
            </div>
          </div>

          <button
            type="button"
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            onClick={() => setSoundEnabled((s) => !s)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Warning Banners */}
      {isPaused && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex items-center gap-2.5 text-sm font-medium text-amber-900 dark:text-amber-200"
        >
          <PauseCircle className="w-5 h-5 shrink-0" />
          <span>The teacher has paused the game. Your board is temporarily locked.</span>
        </div>
      )}

      {showWarning1m && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-rose-800 dark:text-rose-200"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>1 minute remaining! Double-check highlighted entries before time expires.</span>
        </div>
      )}

      {showWarning2m && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex items-center gap-2.5 text-sm font-medium text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>2 minutes remaining!</span>
        </div>
      )}

      {isCompleted && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-5 py-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="font-semibold text-emerald-900 dark:text-emerald-100">
                Puzzle Solved in {formatDuration(payload.completionTimeSec)}!
              </div>
              <div className="text-sm text-emerald-800 dark:text-emerald-300">
                Score: 100 · Accuracy: {payload.accuracy}% · Waiting for the rest of the class to finish.
              </div>
            </div>
          </div>
          {room.leaderboardVisible && (
            <button
              type="button"
              onClick={() => onNavigate(`/results/${room.roomCode}`)}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors"
            >
              View Live Standings
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {confirmReset && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Clear all your entries and restart from the original puzzle clues?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-900 dark:text-amber-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void sendMove(null, null, true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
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
          />
        </div>

        <aside className="lg:col-span-4 space-y-5">
          {/* Progress Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Progress
            </h2>
            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1.5 tabular-nums">
                <span>
                  {payload.correctEntries} of {payload.totalEditable} cells correct
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-center border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Correct</div>
                <div className="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {payload.correctEntries}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Mistakes</div>
                <div className="font-mono text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {payload.totalMistakes}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Accuracy</div>
                <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {payload.accuracy}%
                </div>
              </div>
            </div>
          </div>

          {/* Optional Live Class Leaderboard */}
          {room.leaderboardVisible && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Live Leaderboard
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {room.completedCount}/{room.totalJoined} done
                </span>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
                {leaderboard.slice(0, 10).map((entry) => {
                  const isMe = entry.participantId === payload.participant.id;
                  return (
                    <li
                      key={entry.participantId}
                      className={`px-5 py-2.5 flex items-center justify-between text-sm ${
                        isMe ? 'bg-indigo-50/70 dark:bg-indigo-950/40 font-semibold' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 w-5 tabular-nums">
                          {entry.rank}.
                        </span>
                        <span className="truncate text-slate-900 dark:text-slate-100">
                          {entry.studentName}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 shrink-0 ml-2">
                        {entry.status === 'completed'
                          ? `${formatDuration(entry.completionTimeSec)} · 100`
                          : `${entry.score}`}
                      </div>
                    </li>
                  );
                })}
                {leaderboard.length === 0 && (
                  <li className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Rankings appear as classmates make moves.
                  </li>
                )}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
