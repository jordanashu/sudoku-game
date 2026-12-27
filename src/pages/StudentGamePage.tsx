import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  PauseCircle,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { AnimeMascot, type MascotMood } from '../components/AnimeMascot.tsx';
import { MotionReveal, WinnerCelebration } from '../components/GameMotion.tsx';
import { AnimatedNumber, AnimatedProgressBar, BorderBeam } from '../components/MagicUi.tsx';
import { SoundControlButton } from '../components/SoundControlButton.tsx';
import { SudokuBoard } from '../components/SudokuBoard.tsx';
import { resolveMascotMood } from '../lib/mascot.ts';
import {
  isDuplicateFocusPair,
  isSignificantResize,
  type ActivityEventType,
} from '../lib/activity.ts';
import {
  capitalize,
  computeRemainingMs,
  formatDuration,
  formatRemainingMs,
} from '../lib/format.ts';
import {
  enterFullscreen,
  exitFullscreenSafe,
  getFullscreenElement,
  hasFullscreenFallbackAllowed,
  isFullscreenSupported,
  subscribeFullscreenChange,
} from '../lib/fullscreen.ts';
import { getStudentToken } from '../lib/session.ts';
import {
  didCompleteRowOrCol,
  getTimerSoundCue,
  playCorrectSound,
  playCountdownTickSound,
  playErrorSound,
  playGameOverSound,
  playLineCompleteSound,
  playVictorySound,
  playWarning1mSound,
  playWarning2mSound,
  stopAllTimerSounds,
} from '../lib/sound.ts';
import { useSoundSettings } from '../lib/useSoundSettings.ts';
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
  onFullscreenChromeChange?: (hide: boolean) => void;
}

export function StudentGamePage({
  roomCode,
  onNavigate,
  onFullscreenChromeChange,
}: StudentGamePageProps) {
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
  const { settings: soundSettings, isMuted, setSfxEnabled, setMusicEnabled, setVolume } =
    useSoundSettings(Boolean(room?.gameStatus === 'active' && payload?.participant.status !== 'completed'));
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(getFullscreenElement()));
  const [hasStartedInFullscreen, setHasStartedInFullscreen] = useState(() =>
    Boolean(getFullscreenElement()),
  );
  const [fullscreenError, setFullscreenError] = useState('');
  const [unsupportedFallbackAllowed, setUnsupportedFallbackAllowed] = useState(() =>
    hasFullscreenFallbackAllowed(roomCode),
  );
  const [enteringFullscreen, setEnteringFullscreen] = useState(false);
  const [transientMood, setTransientMood] = useState<MascotMood | null>(null);
  const [mascotMessage, setMascotMessage] = useState<string | undefined>(undefined);
  const [mascotFocusPoint, setMascotFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const mascotTimerRef = useRef<number | null>(null);
  const fullscreenSupported = isFullscreenSupported();

  const triggerMascotMood = useCallback((mood: MascotMood, msg?: string, holdMs = 3600) => {
    setTransientMood(mood);
    setMascotMessage(msg);
    if (mascotTimerRef.current !== null) {
      window.clearTimeout(mascotTimerRef.current);
      mascotTimerRef.current = null;
    }
    if (mood !== 'victory' && holdMs > 0) {
      mascotTimerRef.current = window.setTimeout(() => {
        setTransientMood(null);
        setMascotMessage(undefined);
      }, holdMs);
    }
  }, []);

  const handleSelectCell = useCallback((idx: number) => {
    setSelectedIndex(idx);
    const el = document.querySelector(`[data-testid="sudoku-cell-${idx}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      setMascotFocusPoint({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mascotTimerRef.current !== null) window.clearTimeout(mascotTimerRef.current);
    };
  }, []);

  const handleLineCompleted = useCallback(() => {
    triggerMascotMood('line_clear', 'Whoa! Full line cleared!', 3200);
  }, [triggerMascotMood]);

  const prevRemainingSecRef = useRef<number | null>(null);
  const endedSoundPlayedRef = useRef(false);
  const moveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const moveSeqRef = useRef(0);
  const lastRightClickAtRef = useRef(0);
  const lastHiddenAtRef = useRef<number | null>(null);
  const pendingTabEventIdRef = useRef<number | null>(null);
  const lastBlurAtRef = useRef<number | null>(null);
  const pendingBlurEventIdRef = useRef<number | null>(null);
  const lastViewportRef = useRef<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 0,
  });
  const wasFullscreenRef = useRef(false);
  const lastReportedFullscreenRef = useRef<boolean | null>(null);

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

  // Authoritative server-synced countdown timer + 2m / 1m / final-10s / game-over cues
  useEffect(() => {
    if (!room) return;
    const isCompleted = payload?.participant.status === 'completed';

    if (room.gameStatus !== 'active' || isCompleted) {
      stopAllTimerSounds();
      if (
        (room.gameStatus === 'ended' || room.gameStatus === 'closed') &&
        !isCompleted &&
        room.endedReason === 'time_expired' &&
        !endedSoundPlayedRef.current
      ) {
        endedSoundPlayedRef.current = true;
        playGameOverSound();
      }
      prevRemainingSecRef.current = null;
      return;
    }

    const tick = () => {
      const ms = computeRemainingMs(
        room.endTime,
        room.pausedRemainingMs,
        room.gameStatus,
        clockOffsetMs,
      );
      setRemainingMs(ms);
      const secLeft = Math.max(0, Math.ceil(ms / 1000));
      const cue = getTimerSoundCue(prevRemainingSecRef.current, secLeft);
      prevRemainingSecRef.current = secLeft;

      if (cue === '2m') {
        playWarning2mSound();
      } else if (cue === '1m') {
        playWarning1mSound();
      } else if (cue === 'tick10') {
        playCountdownTickSound(secLeft);
      } else if (cue === 'game_over' && !endedSoundPlayedRef.current) {
        endedSoundPlayedRef.current = true;
        playGameOverSound();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => {
      window.clearInterval(id);
      stopAllTimerSounds();
    };
  }, [room, clockOffsetMs, payload?.participant.status]);

  const gameContainerRef = useRef<HTMLDivElement | null>(null);
  const disableRightClick = room?.disableRightClick ?? false;
  const disableCopyPaste = room?.disableCopyPaste ?? false;
  const monitorRightClick = room?.monitorRightClick ?? false;
  const monitorTabSwitch = room?.monitorTabSwitch ?? false;
  const monitorWindowFocus = room?.monitorWindowFocus ?? false;
  const monitorWindowResize = room?.monitorWindowResize ?? false;
  const fullscreenMode = room?.fullscreenMode ?? false;
  const isPlayingActive =
    room?.gameStatus === 'active' && payload?.participant.status !== 'completed';

  const isWaitingStatus = room?.gameStatus === 'waiting';

  const reportActivityEvent = useCallback(
    async (
      eventType: ActivityEventType,
      details = '',
      durationMs: number | null = null,
    ): Promise<number | null> => {
      const canReport = isPlayingActive || (eventType === 'fullscreen_exit' && isWaitingStatus);
      if (!token || !canReport) return null;
      try {
        const res = await fetch(`/api/rooms/${roomCode}/activity`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ eventType, details, durationMs }),
          keepalive: true,
        });
        if (!res.ok) return null;
        const data = await res.json();
        return typeof data?.eventId === 'number' ? data.eventId : null;
      } catch {
        // Non-blocking: monitoring never interrupts gameplay
        return null;
      }
    },
    [roomCode, token, isPlayingActive, isWaitingStatus],
  );

  const patchActivityDuration = useCallback(
    (eventId: number, durationMs: number) => {
      if (!token || eventId <= 0 || durationMs <= 0) return;
      fetch(`/api/rooms/${roomCode}/activity/${eventId}/duration`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ durationMs: Math.round(durationMs) }),
        keepalive: true,
      }).catch(() => {
        // Non-blocking
      });
    },
    [roomCode, token],
  );

  const reportFullscreenState = useCallback(
    (inFs: boolean) => {
      if (!token) return;
      if (lastReportedFullscreenRef.current === inFs) return;
      lastReportedFullscreenRef.current = inFs;
      fetch(`/api/rooms/${roomCode}/fullscreen`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ inFullscreen: inFs }),
        keepalive: true,
      }).catch(() => {
        // Non-blocking: fullscreen reporting must never interrupt gameplay
      });
    },
    [roomCode, token],
  );

  // Hide app navigation/footer while in fullscreen during waiting lobby or active play
  useEffect(() => {
    const shouldHide = Boolean(
      (isWaitingStatus || isPlayingActive) && (isFullscreen || unsupportedFallbackAllowed),
    );
    onFullscreenChromeChange?.(shouldHide);
    return () => {
      onFullscreenChromeChange?.(false);
    };
  }, [isWaitingStatus, isPlayingActive, isFullscreen, unsupportedFallbackAllowed, onFullscreenChromeChange]);

  // Clear live fullscreen status if student leaves the page while in fullscreen
  useEffect(() => {
    return () => {
      if (wasFullscreenRef.current) {
        reportFullscreenState(false);
      }
    };
  }, [reportFullscreenState]);

  const handleEnterFullscreen = useCallback(async () => {
    if (enteringFullscreen) return;
    setEnteringFullscreen(true);
    setFullscreenError('');
    try {
      const ok = await enterFullscreen();
      if (ok) {
        setIsFullscreen(true);
        setHasStartedInFullscreen(true);
        wasFullscreenRef.current = true;
        reportFullscreenState(true);
      } else {
        setFullscreenError(
          'Fullscreen mode could not be activated. Please click the button again or allow fullscreen access in your browser.',
        );
      }
    } finally {
      setEnteringFullscreen(false);
    }
  }, [enteringFullscreen, reportFullscreenState]);

  const handleToggleFullscreen = useCallback(async () => {
    if (getFullscreenElement()) {
      await exitFullscreenSafe();
    } else {
      await handleEnterFullscreen();
    }
  }, [handleEnterFullscreen]);

  // Enforce anti-cheating controls & log right-clicks ONLY inside the Sudoku game interface
  useEffect(() => {
    const el = gameContainerRef.current;
    if (!el || (!disableRightClick && !disableCopyPaste && !monitorRightClick)) return;

    const onContextMenu = (e: MouseEvent) => {
      if (disableRightClick) e.preventDefault();
      if (monitorRightClick && isPlayingActive) {
        const now = Date.now();
        if (now - lastRightClickAtRef.current >= 500) {
          lastRightClickAtRef.current = now;
          void reportActivityEvent(
            'right_click',
            disableRightClick
              ? 'Context menu blocked in game area'
              : 'Context menu opened in game area',
          );
        }
      }
    };
    const onClipboard = (e: ClipboardEvent) => {
      if (disableCopyPaste) e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!disableCopyPaste) return;
      if (!((e.ctrlKey || e.metaKey) && ['c', 'v', 'x'].includes(e.key.toLowerCase()))) return;
      const target = e.target as Node | null;
      const insideGame = target !== null && el.contains(target);
      const selection = window.getSelection();
      const selectionInsideGame = Boolean(
        selection &&
          selection.rangeCount > 0 &&
          ((selection.anchorNode && el.contains(selection.anchorNode)) ||
            (selection.focusNode && el.contains(selection.focusNode))),
      );
      if (insideGame || selectionInsideGame) {
        e.preventDefault();
      }
    };

    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('copy', onClipboard);
    el.addEventListener('cut', onClipboard);
    el.addEventListener('paste', onClipboard);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('copy', onClipboard);
      el.removeEventListener('cut', onClipboard);
      el.removeEventListener('paste', onClipboard);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [
    disableRightClick,
    disableCopyPaste,
    monitorRightClick,
    isPlayingActive,
    room?.gameStatus,
    reportActivityEvent,
  ]);

  // Monitor tab visibility, window focus, significant resizes, and fullscreen exits during active play
  useEffect(() => {
    const syncFullscreen = () => {
      const nowFull = Boolean(getFullscreenElement());
      setIsFullscreen(nowFull);
      if (nowFull) {
        setHasStartedInFullscreen(true);
        setFullscreenError('');
        reportFullscreenState(true);
      } else if (wasFullscreenRef.current) {
        reportFullscreenState(false);
        if (fullscreenMode && isWaitingStatus) {
          void reportActivityEvent('fullscreen_exit', 'Exited fullscreen mode in waiting lobby');
        }
      }
      wasFullscreenRef.current = nowFull;
    };
    syncFullscreen();

    lastViewportRef.current = { width: window.innerWidth, height: window.innerHeight };

    if (!isPlayingActive) {
      return subscribeFullscreenChange(syncFullscreen);
    }

    let resizeTimer: number | null = null;

    const onVisibilityChange = () => {
      if (!monitorTabSwitch) return;
      const now = Date.now();
      if (document.hidden) {
        lastHiddenAtRef.current = now;
        void reportActivityEvent('tab_switch', 'Switched tab or minimized browser').then(
          (eventId) => {
            if (eventId !== null && lastHiddenAtRef.current !== null) {
              pendingTabEventIdRef.current = eventId;
            }
          },
        );
      } else if (lastHiddenAtRef.current !== null) {
        const elapsed = now - lastHiddenAtRef.current;
        const eventId = pendingTabEventIdRef.current;
        lastHiddenAtRef.current = null;
        pendingTabEventIdRef.current = null;
        if (eventId !== null && elapsed > 0) {
          patchActivityDuration(eventId, elapsed);
        }
      }
    };

    const onWindowBlur = () => {
      if (!monitorWindowFocus) return;
      const now = Date.now();
      if (document.hidden || isDuplicateFocusPair(lastHiddenAtRef.current, now)) return;
      if (lastBlurAtRef.current !== null && now - lastBlurAtRef.current < 1500) return;
      lastBlurAtRef.current = now;
      void reportActivityEvent('focus_lost', 'Browser window lost focus').then((eventId) => {
        if (eventId !== null && lastBlurAtRef.current !== null) {
          pendingBlurEventIdRef.current = eventId;
        }
      });
    };

    const onWindowFocus = () => {
      if (lastBlurAtRef.current === null) return;
      const elapsed = Date.now() - lastBlurAtRef.current;
      const eventId = pendingBlurEventIdRef.current;
      lastBlurAtRef.current = null;
      pendingBlurEventIdRef.current = null;
      if (eventId !== null && elapsed > 0) {
        patchActivityDuration(eventId, elapsed);
      }
    };

    const onResize = () => {
      if (!monitorWindowResize) return;
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const prev = lastViewportRef.current;
        const nextW = window.innerWidth;
        const nextH = window.innerHeight;
        if (isSignificantResize(prev.width, prev.height, nextW, nextH)) {
          lastViewportRef.current = { width: nextW, height: nextH };
          void reportActivityEvent(
            'window_resize',
            `Viewport changed (${prev.width}×${prev.height} → ${nextW}×${nextH})`,
          );
        }
      }, 600);
    };

    const onFullscreenChange = () => {
      const nowFull = Boolean(getFullscreenElement());
      setIsFullscreen(nowFull);
      if (nowFull) {
        setHasStartedInFullscreen(true);
        setFullscreenError('');
        reportFullscreenState(true);
      } else if (wasFullscreenRef.current) {
        reportFullscreenState(false);
        if (fullscreenMode && isPlayingActive) {
          void reportActivityEvent('fullscreen_exit', 'Exited fullscreen mode');
        }
      }
      wasFullscreenRef.current = nowFull;
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('resize', onResize);
    const unsubscribeFullscreen = subscribeFullscreenChange(onFullscreenChange);

    return () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('resize', onResize);
      unsubscribeFullscreen();
    };
  }, [
    isPlayingActive,
    isWaitingStatus,
    monitorTabSwitch,
    monitorWindowFocus,
    monitorWindowResize,
    fullscreenMode,
    reportActivityEvent,
    patchActivityDuration,
    reportFullscreenState,
  ]);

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
              stopAllTimerSounds();
              triggerMascotMood('victory', 'Amazing job! Puzzle Champion!', 0);
              playVictorySound();
            } else if (hadWrongIncrease) {
              triggerMascotMood('mistake', 'Almost! Double-check that square.');
              playErrorSound();
            } else if (!resetAll && cellIndex !== null && value && value > 0) {
              const completedLine = didCompleteRowOrCol(
                updated.boardState,
                cellIndex,
                updated.invalidIndices,
              );
              if (completedLine) {
                triggerMascotMood('line_clear', 'Whoa! Full line cleared!', 3200);
                playLineCompleteSound();
              } else {
                triggerMascotMood('correct', 'Great move! Keep going!');
                playCorrectSound();
              }
            }
          } catch {
            setError('Connection hiccup while saving move. Retrying sync...');
            if (seq === moveSeqRef.current) {
              void loadState();
            }
          }
        });
    },
    [token, room, roomCode, payload, applyServerPayload, loadState, triggerMascotMood],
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
    const waitingNeedsActivation = Boolean(
      fullscreenMode && !isFullscreen && !hasStartedInFullscreen && !unsupportedFallbackAllowed,
    );
    const waitingNeedsReturn = Boolean(
      fullscreenMode && !isFullscreen && hasStartedInFullscreen && !unsupportedFallbackAllowed,
    );

    if (waitingNeedsActivation) {
      return (
        <MotionReveal
          triggerKey="waiting-fullscreen-activation"
          className="max-w-xl mx-auto px-4 py-12 sm:py-20"
        >
          <div
            data-testid="fullscreen-activation-screen"
            className="gaming-card-strong p-8 sm:p-10 text-center space-y-6"
          >
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet-600/35 to-sky-400/35 blur-lg animate-pulse" />
              <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-[0_12px_32px_-8px_rgba(99,102,241,0.75)]">
                <Maximize2 className="w-8 h-8" />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-widest text-violet-600 dark:text-sky-300">
                {room.gameTitle} • Room {room.roomCode}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Enter Fullscreen to Join Lobby
              </h1>
              <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
                Welcome back,{' '}
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {payload.participant.studentName}
                </span>
                . Your session and unique Sudoku puzzle are preserved. Click below to enter fullscreen mode and rejoin the waiting lobby.
              </p>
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
                onClick={() => void handleEnterFullscreen()}
                className="gaming-btn-primary w-full py-4 rounded-2xl text-base disabled:opacity-65"
              >
                <Maximize2 className="w-5 h-5" />
                <span>
                  {enteringFullscreen ? 'Entering Fullscreen...' : 'Enter Fullscreen & Join Game'}
                </span>
              </button>
              {!fullscreenSupported && (
                <button
                  type="button"
                  data-testid="continue-supported-view-btn"
                  onClick={() => {
                    setUnsupportedFallbackAllowed(true);
                    setFullscreenError('');
                  }}
                  className="gaming-btn-secondary w-full py-2.5 rounded-xl text-xs"
                >
                  Continue in Supported View
                </button>
              )}
            </div>
          </div>
        </MotionReveal>
      );
    }

    return (
      <MotionReveal triggerKey="waiting" className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        {waitingNeedsReturn && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fs-lobby-exit-title"
            data-testid="fullscreen-exit-reminder"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          >
            <div className="gaming-card-strong max-w-md w-full p-7 sm:p-8 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-[0_10px_28px_-8px_rgba(245,158,11,0.75)]">
                <Maximize2 className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h2
                  id="fs-lobby-exit-title"
                  className="font-display text-2xl font-extrabold text-slate-900 dark:text-white"
                >
                  Please Return to Fullscreen
                </h2>
                <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
                  Fullscreen mode was exited. This event has been recorded for your teacher&apos;s review, but your spot in the lobby and assigned puzzle are saved—you are{' '}
                  <strong className="text-slate-900 dark:text-white">not disqualified</strong>.
                </p>
              </div>
              {fullscreenError && (
                <div
                  role="alert"
                  data-testid="fullscreen-error-message"
                  className="rounded-xl border border-rose-400/50 bg-rose-500/12 px-3.5 py-2.5 text-left text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{fullscreenError}</span>
                </div>
              )}
              <button
                type="button"
                data-testid="return-fullscreen-btn"
                disabled={enteringFullscreen}
                onClick={() => void handleEnterFullscreen()}
                className="gaming-btn-primary w-full py-3.5 rounded-2xl text-sm disabled:opacity-65"
              >
                <Maximize2 className="w-4 h-4" />
                <span>{enteringFullscreen ? 'Entering Fullscreen...' : 'Return to Fullscreen'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="relative gaming-card-strong p-8 sm:p-10 text-center space-y-6">
          <BorderBeam durationSec={12} />
          <div className="max-w-xs mx-auto">
            <AnimeMascot
              mood="waiting"
              size="sm"
              compact
              message="Ready when your teacher starts!"
            />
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

          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="rounded-2xl border border-indigo-200/80 dark:border-violet-400/30 bg-indigo-50/70 dark:bg-white/[0.05] py-4 px-7 inline-flex items-center gap-3">
              <Users className="w-5 h-5 text-violet-600 dark:text-sky-300" />
              <span className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {room.totalJoined}
              </span>
              <span className="text-sm font-bold text-slate-600 dark:text-indigo-200/80">
                {room.totalJoined === 1 ? 'student joined' : 'students joined'}
              </span>
            </div>

            {fullscreenMode && isFullscreen && (
              <button
                type="button"
                aria-label="Exit fullscreen"
                onClick={() => void handleToggleFullscreen()}
                className="gaming-btn-secondary px-4 py-3 rounded-2xl text-xs"
                title="Exit Fullscreen"
              >
                <Minimize2 className="w-4 h-4" />
                <span>In Fullscreen</span>
              </button>
            )}
          </div>

          {(monitorRightClick ||
            monitorTabSwitch ||
            monitorWindowFocus ||
            monitorWindowResize ||
            fullscreenMode) && (
            <div className="rounded-xl border border-indigo-200/70 dark:border-white/[0.10] bg-white/60 dark:bg-white/[0.03] px-4 py-3 text-left text-xs text-slate-600 dark:text-indigo-200/80 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-sky-300 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900 dark:text-white">Academic Honesty Reminder:</strong>{' '}
                Play on your own without external assistance tools. This room records browser activity events for teacher review only—never screenshots, keystrokes, or browsing history.
              </span>
            </div>
          )}
        </div>
      </MotionReveal>
    );
  }

  // --- ENDED / CLOSED ---
  if (isEnded) {
    return (
      <MotionReveal triggerKey="ended" className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <WinnerCelebration active={isCompleted} />
        <div className="relative gaming-card-strong p-8 sm:p-10 text-center space-y-6">
          <BorderBeam durationSec={8} />
          <div className="max-w-sm mx-auto">
            <AnimeMascot
              mood={isCompleted ? 'victory' : 'idle'}
              size="md"
              compact
              message={isCompleted ? 'Puzzle Champion! Awesome win!' : 'Great match! Ready for the podium?'}
            />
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
  const needsFullscreenActivation = Boolean(
    fullscreenMode &&
      isPlayingActive &&
      !isFullscreen &&
      !hasStartedInFullscreen &&
      !unsupportedFallbackAllowed,
  );
  const needsFullscreenReturn = Boolean(
    fullscreenMode &&
      isPlayingActive &&
      !isFullscreen &&
      hasStartedInFullscreen &&
      !unsupportedFallbackAllowed,
  );

  // Fullscreen Activation Screen shown immediately when teacher starts the game
  if (needsFullscreenActivation) {
    return (
      <MotionReveal
        triggerKey="fullscreen-activation"
        className="max-w-xl mx-auto px-4 py-12 sm:py-20"
      >
        <div
          data-testid="fullscreen-activation-screen"
          className="gaming-card-strong p-8 sm:p-10 text-center space-y-6"
        >
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet-600/35 to-sky-400/35 blur-lg animate-pulse" />
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-[0_12px_32px_-8px_rgba(99,102,241,0.75)]">
              <Maximize2 className="w-8 h-8" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-violet-600 dark:text-sky-300">
              {room.gameTitle} • Room {room.roomCode}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Ready to Start in Fullscreen Mode
            </h1>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
              Welcome,{' '}
              <span className="font-extrabold text-slate-900 dark:text-white">
                {payload.participant.studentName}
              </span>
              . Your teacher has started the challenge. Click below to enter fullscreen mode and unlock your Sudoku board.
            </p>
          </div>

          <div className="inline-flex items-center gap-3 rounded-2xl border border-indigo-200/80 dark:border-violet-400/35 bg-indigo-50/70 dark:bg-white/[0.05] px-6 py-3">
            <Clock className="w-4 h-4 text-violet-600 dark:text-sky-300 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-indigo-200/75">
              Time Left
            </span>
            <span className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatRemainingMs(remainingMs)}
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
              data-testid="enter-fullscreen-start-btn"
              disabled={enteringFullscreen}
              onClick={() => void handleEnterFullscreen()}
              className="gaming-btn-primary w-full py-4 rounded-2xl text-base disabled:opacity-65"
            >
              <Maximize2 className="w-5 h-5" />
              <span>
                {enteringFullscreen ? 'Entering Fullscreen...' : 'Enter Fullscreen & Start Game'}
              </span>
            </button>

            {!fullscreenSupported && (
              <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4 text-left space-y-2.5">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  Your current browser or device does not support the Fullscreen API. You can still play in a focused view.
                </p>
                <button
                  type="button"
                  data-testid="continue-supported-view-btn"
                  onClick={() => {
                    setUnsupportedFallbackAllowed(true);
                    setFullscreenError('');
                  }}
                  className="gaming-btn-secondary w-full py-2.5 rounded-xl text-xs"
                >
                  Continue in Supported View
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-indigo-200/70">
            Exiting fullscreen during the game notifies your teacher, but you will never be automatically disqualified.
          </p>
        </div>
      </MotionReveal>
    );
  }

  return (
    <MotionReveal
      triggerKey="active"
      className={`max-w-6xl mx-auto px-3 sm:px-6 ${
        isFullscreen ? 'py-2.5 sm:py-4' : 'py-3 sm:py-5'
      } space-y-4`}
    >
      <div
        ref={gameContainerRef}
        data-testid="sudoku-game-interface"
        data-disable-right-click={disableRightClick ? 'true' : 'false'}
        data-disable-copy-paste={disableCopyPaste ? 'true' : 'false'}
        className={`space-y-5 ${disableCopyPaste ? 'select-none' : ''}`}
      >
      <WinnerCelebration active={isCompleted} />

      {/* Sleek Frosted Anime HUD */}
      <div className="relative z-20 gaming-card p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <BorderBeam durationSec={14} />
        <div className="min-w-0">
          <div className="text-xs font-bold text-violet-600 dark:text-cyan-300 truncate">
            {room.gameTitle} · Room {room.roomCode} · {capitalize(room.difficulty)}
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
              <AnimatedNumber value={payload.score} />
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

          {fullscreenMode && (
            <button
              type="button"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={() => void handleToggleFullscreen()}
              className="gaming-btn-secondary p-2.5 rounded-xl"
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          <SoundControlButton
            settings={soundSettings}
            isMuted={isMuted}
            onSetSfxEnabled={setSfxEnabled}
            onSetMusicEnabled={setMusicEnabled}
            onSetVolume={setVolume}
          />
        </div>
      </div>

      {/* Fullscreen Exit Reminder Overlay */}
      {needsFullscreenReturn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fs-exit-title"
          data-testid="fullscreen-exit-reminder"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
        >
          <div className="gaming-card-strong max-w-md w-full p-7 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-[0_10px_28px_-8px_rgba(245,158,11,0.75)]">
              <Maximize2 className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2
                id="fs-exit-title"
                className="font-display text-2xl font-extrabold text-slate-900 dark:text-white"
              >
                Please Return to Fullscreen
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80 leading-relaxed">
                Fullscreen mode was exited. This event has been recorded for your teacher&apos;s review, but your progress is saved and you are <strong className="text-slate-900 dark:text-white">not disqualified</strong>.
              </p>
            </div>
            {fullscreenError && (
              <div
                role="alert"
                data-testid="fullscreen-error-message"
                className="rounded-xl border border-rose-400/50 bg-rose-500/12 px-3.5 py-2.5 text-left text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{fullscreenError}</span>
              </div>
            )}
            <button
              type="button"
              data-testid="return-fullscreen-btn"
              disabled={enteringFullscreen}
              onClick={() => void handleEnterFullscreen()}
              className="gaming-btn-primary w-full py-3.5 rounded-2xl text-sm disabled:opacity-65"
            >
              <Maximize2 className="w-4 h-4" />
              <span>{enteringFullscreen ? 'Entering Fullscreen...' : 'Return to Fullscreen'}</span>
            </button>
          </div>
        </div>
      )}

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

      {/* Main Split: Sudoku Board + Mascot & Side Progress/Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="lg:hidden">
            <AnimeMascot
              mood={resolveMascotMood({
                transientMood,
                isCompleted,
                isPaused,
                isTimedMode: room.durationSeconds > 0,
                remainingSec: Math.ceil(remainingMs / 1000),
              })}
              message={transientMood ? mascotMessage : undefined}
              focusPoint={mascotFocusPoint}
              size="sm"
              compact
            />
          </div>
          <SudokuBoard
            puzzle={payload.puzzle}
            boardState={boardState}
            invalidIndices={invalidIndices}
            selectedIndex={selectedIndex}
            onSelectIndex={handleSelectCell}
            onEnterDigit={handleEnterDigit}
            onErase={handleErase}
            onReset={() => setConfirmReset(true)}
            notesMode={notesMode}
            onToggleNotesMode={() => setNotesMode((m) => !m)}
            notes={notes}
            disabled={isPaused || isCompleted || isEnded || needsFullscreenReturn}
            recentlyUpdatedIndex={recentlyUpdatedIndex}
            lastCorrectIndex={lastCorrectIndex}
            onLineCompleted={handleLineCompleted}
          />
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="hidden lg:block">
            <AnimeMascot
              mood={resolveMascotMood({
                transientMood,
                isCompleted,
                isPaused,
                isTimedMode: room.durationSeconds > 0,
                remainingSec: Math.ceil(remainingMs / 1000),
              })}
              message={transientMood ? mascotMessage : undefined}
              focusPoint={mascotFocusPoint}
              size="lg"
            />
          </div>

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
                <span className="text-violet-600 dark:text-cyan-300">
                  <AnimatedNumber value={`${progressPct}%`} />
                </span>
              </div>
              <AnimatedProgressBar percent={progressPct} tone={isCompleted ? 'emerald' : 'pastel'} />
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
      </div>
    </MotionReveal>
  );
}
