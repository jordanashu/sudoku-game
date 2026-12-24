import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MotionReveal, WinnerCelebration } from '../components/GameMotion.tsx';
import { SudokuBoard } from '../components/SudokuBoard.tsx';
import { capitalize, formatDuration } from '../lib/format.ts';
import {
  SOLO_DIFFICULTY_META,
  SOLO_TIMER_CHOICES,
  applySoloMove,
  clearSoloGame,
  createSoloGame,
  loadSoloBestStats,
  loadSoloGame,
  recordSoloCompletion,
  resetSoloGame,
  saveSoloGame,
  type SoloBestStats,
  type SoloGameState,
  type SoloTimerOption,
} from '../lib/solo.ts';
import {
  playErrorSound,
  playPlaceSound,
  playVictorySound,
  playWarningSound,
} from '../lib/sound.ts';
import { evaluateBoard, type Difficulty } from '../lib/sudoku.ts';

interface SoloGamePageProps {
  onNavigate: (path: string) => void;
}

export function SoloGamePage({ onNavigate }: SoloGamePageProps) {
  const [savedGame, setSavedGame] = useState<SoloGameState | null>(() => loadSoloGame());
  const [game, setGame] = useState<SoloGameState | null>(() => {
    const existing = loadSoloGame();
    return existing && existing.status === 'playing' ? existing : null;
  });
  const [stats, setStats] = useState<SoloBestStats>(() => loadSoloBestStats());
  const [difficulty, setDifficulty] = useState<Difficulty>(
    () => savedGame?.difficulty ?? 'medium',
  );
  const [timerMinutes, setTimerMinutes] = useState<SoloTimerOption>(
    () => savedGame?.timerMinutes ?? 15,
  );
  const [playerName, setPlayerName] = useState<string>(() => savedGame?.playerName ?? '');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [recentlyUpdatedIndex, setRecentlyUpdatedIndex] = useState<number | null>(null);
  const [lastCorrectIndex, setLastCorrectIndex] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);

  const warned1mRef = useRef(false);
  const recordedIdRef = useRef<string | null>(null);

  // Persist active/finished solo game state locally
  useEffect(() => {
    if (!game) return;
    saveSoloGame(game);
    setSavedGame(game);
  }, [game]);

  // Independent local timer (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (!game || game.status !== 'playing') return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setGame((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const nextElapsed = prev.elapsedSec + 1;
        if (prev.durationSeconds > 0) {
          const left = prev.durationSeconds - nextElapsed;
          if (left === 60 && !warned1mRef.current) {
            warned1mRef.current = true;
            if (soundEnabled) playWarningSound();
          }
          if (left <= 0) {
            return { ...prev, elapsedSec: prev.durationSeconds, status: 'time_up' };
          }
        }
        return { ...prev, elapsedSec: nextElapsed };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [game?.id, game?.status, soundEnabled]);

  const evaluation = useMemo(() => {
    if (!game) return null;
    return evaluateBoard(game.puzzle, game.solution, game.boardState, game.totalMistakes);
  }, [game]);

  const handleStartNewGame = useCallback(
    (diff: Difficulty = difficulty, mins: SoloTimerOption = timerMinutes, name: string = playerName) => {
      warned1mRef.current = false;
      recordedIdRef.current = null;
      setIsNewBest(false);
      setSelectedIndex(null);
      setNotesMode(false);
      setRecentlyUpdatedIndex(null);
      setLastCorrectIndex(null);
      setConfirmReset(false);
      const fresh = createSoloGame(diff, mins, name);
      setGame(fresh);
      saveSoloGame(fresh);
      setSavedGame(fresh);
    },
    [difficulty, timerMinutes, playerName],
  );

  const handleBackToSetup = useCallback(() => {
    setConfirmReset(false);
    setSelectedIndex(null);
    setGame(null);
  }, []);

  const handleDiscardSaved = useCallback(() => {
    clearSoloGame();
    setSavedGame(null);
    setGame(null);
  }, []);

  const handleEnterDigit = useCallback(
    (digit: number) => {
      if (!game || game.status !== 'playing' || selectedIndex === null) return;
      if (game.puzzle[selectedIndex] !== 0) return;

      if (notesMode) {
        if (game.boardState[selectedIndex] !== 0) return;
        setGame((prev) => {
          if (!prev) return prev;
          const cur = prev.notes[selectedIndex] ?? [];
          const nextCellNotes = cur.includes(digit)
            ? cur.filter((d) => d !== digit)
            : [...cur, digit].sort();
          return {
            ...prev,
            notes: { ...prev.notes, [selectedIndex]: nextCellNotes },
          };
        });
        return;
      }

      const result = applySoloMove(game, selectedIndex, digit);
      if (result.next === game) return;
      setGame(result.next);
      setRecentlyUpdatedIndex(selectedIndex);

      if (result.justCompleted) {
        setLastCorrectIndex(selectedIndex);
        if (recordedIdRef.current !== result.next.id) {
          recordedIdRef.current = result.next.id;
          const recorded = recordSoloCompletion(
            result.next.difficulty,
            Math.max(1, result.next.elapsedSec),
          );
          setStats(recorded.stats);
          setIsNewBest(recorded.isNewBest);
        }
        if (soundEnabled) playVictorySound();
      } else if (result.wasMistake) {
        setLastCorrectIndex(null);
        if (soundEnabled) playErrorSound();
      } else if (result.wasCorrect) {
        setLastCorrectIndex(selectedIndex);
        if (soundEnabled) playPlaceSound();
      } else {
        setLastCorrectIndex(null);
      }
    },
    [game, selectedIndex, notesMode, soundEnabled],
  );

  const handleErase = useCallback(() => {
    if (!game || game.status !== 'playing' || selectedIndex === null) return;
    if (game.puzzle[selectedIndex] !== 0) return;

    if (game.boardState[selectedIndex] === 0) {
      if (!game.notes[selectedIndex]) return;
      setGame((prev) => {
        if (!prev) return prev;
        const nextNotes = { ...prev.notes };
        delete nextNotes[selectedIndex];
        return { ...prev, notes: nextNotes };
      });
      return;
    }

    const result = applySoloMove(game, selectedIndex, 0);
    setGame(result.next);
    setLastCorrectIndex(null);
  }, [game, selectedIndex]);

  const handleConfirmReset = useCallback(() => {
    if (!game) return;
    setGame(resetSoloGame(game));
    setConfirmReset(false);
    setLastCorrectIndex(null);
    setRecentlyUpdatedIndex(null);
  }, [game]);

  // --- SETUP SCREEN ---
  if (!game) {
    return (
      <MotionReveal triggerKey="solo-setup" className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-indigo-200/80 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Individual Practice</span>
            </div>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              Play <span className="gaming-glow-text">Solo Sudoku</span>
            </h1>
            <p className="mt-2 font-medium text-slate-600 dark:text-indigo-100/75 max-w-xl">
              Practice at your own pace with instant validation, notes, and automatic local saving—no room code or login required.
            </p>
          </div>
          {stats.totalSolved > 0 && (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-right">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                Solved Solo
              </div>
              <div className="font-mono text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {stats.totalSolved}
              </div>
            </div>
          )}
        </div>

        {/* Resume Saved Game Banner */}
        {savedGame && savedGame.status === 'playing' && (
          <div className="mt-6 gaming-card p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4 border-emerald-400/45 bg-emerald-500/[0.08]">
            <div>
              <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Saved {capitalize(savedGame.difficulty)} Game Ready
              </div>
              <div className="text-xs font-medium text-slate-600 dark:text-indigo-200/80">
                {savedGame.playerName ? `${savedGame.playerName} • ` : ''}
                {savedGame.durationSeconds > 0
                  ? `${formatDuration(Math.max(0, savedGame.durationSeconds - savedGame.elapsedSec))} left`
                  : `${formatDuration(savedGame.elapsedSec)} elapsed`}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardSaved}
                className="gaming-btn-secondary px-3 py-2 rounded-xl text-xs"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setGame(savedGame)}
                className="gaming-btn-emerald px-4 py-2 rounded-xl text-xs"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume Game</span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 gaming-card-strong p-6 sm:p-8 space-y-7">
          {/* Difficulty Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-extrabold text-slate-900 dark:text-white">
                Select Difficulty
              </label>
              <span className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">
                Unique single-solution puzzle
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SOLO_DIFFICULTY_META.map((item) => {
                const selected = difficulty === item.id;
                const best = stats.bestTimeByDifficulty[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`solo-diff-${item.id}`}
                    onClick={() => setDifficulty(item.id)}
                    className={`relative rounded-2xl p-4 text-left border transition-all duration-200 ${
                      selected
                        ? 'border-violet-500 dark:border-sky-400 bg-gradient-to-br from-violet-500/18 via-indigo-500/12 to-sky-500/14 shadow-[0_10px_28px_-10px_rgba(99,102,241,0.55)] -translate-y-0.5'
                        : 'border-indigo-200/70 dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.03] hover:border-indigo-400/60'
                    }`}
                  >
                    <div
                      className={`inline-flex h-2.5 w-8 rounded-full bg-gradient-to-r ${item.accent} mb-2.5`}
                    />
                    <div className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-indigo-200/75 mt-0.5">
                      {item.clues} clues
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-indigo-200/65 mt-1">
                      {best !== undefined ? `Best: ${formatDuration(best)}` : item.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timer Selector */}
          <div className="space-y-3">
            <label className="block text-sm font-extrabold text-slate-900 dark:text-white">
              Game Timer
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {SOLO_TIMER_CHOICES.map((choice) => {
                const selected = timerMinutes === choice.minutes;
                return (
                  <button
                    key={choice.minutes}
                    type="button"
                    data-testid={`solo-timer-${choice.minutes}`}
                    onClick={() => setTimerMinutes(choice.minutes)}
                    className={`rounded-xl py-2.5 px-2 text-xs font-extrabold border transition-all flex items-center justify-center gap-1 ${
                      selected
                        ? 'border-violet-500 dark:border-sky-400 bg-violet-600 text-white shadow-[0_6px_18px_-6px_rgba(99,102,241,0.75)]'
                        : 'border-indigo-200/70 dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.04] text-slate-700 dark:text-indigo-100 hover:border-indigo-400/60'
                    }`}
                  >
                    {choice.minutes === 0 && <InfinityIcon className="w-3.5 h-3.5 shrink-0" />}
                    <span>{choice.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Player Name */}
          <div>
            <label
              htmlFor="solo-player-name"
              className="block text-sm font-extrabold text-slate-900 dark:text-white mb-1.5"
            >
              Player Name <span className="text-xs font-medium text-slate-500 dark:text-indigo-200/65">(optional)</span>
            </label>
            <input
              id="solo-player-name"
              type="text"
              maxLength={60}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g., Aarav Patel"
              className="gaming-input"
            />
          </div>

          <button
            type="button"
            data-testid="start-solo-game-btn"
            onClick={() => handleStartNewGame(difficulty, timerMinutes, playerName)}
            className="gaming-btn-primary w-full py-4 rounded-2xl text-base"
          >
            <Play className="w-5 h-5" />
            <span>Start Solo Challenge</span>
          </button>

          <p className="text-center text-xs font-medium text-slate-500 dark:text-indigo-200/65">
            Solo practice runs entirely in your browser and saves progress locally. It never creates a classroom room or appears on any leaderboard.
          </p>
        </div>
      </MotionReveal>
    );
  }

  // --- COMPLETED / TIME UP RESULTS ---
  if (game.status === 'completed' || game.status === 'time_up') {
    const won = game.status === 'completed';
    const score = evaluation?.score ?? (won ? 100 : 0);
    const accuracy = evaluation?.accuracy ?? 0;
    const bestForDiff = stats.bestTimeByDifficulty[game.difficulty];

    return (
      <MotionReveal triggerKey="solo-results" className="max-w-xl mx-auto px-4 py-12 sm:py-20">
        <WinnerCelebration active={won} />
        <div
          data-testid="solo-results-card"
          className="gaming-card-strong p-8 sm:p-10 text-center space-y-6"
        >
          <div
            className={`w-16 h-16 mx-auto rounded-2xl text-white flex items-center justify-center shadow-lg ${
              won
                ? 'bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_12px_32px_-8px_rgba(16,185,129,0.75)]'
                : 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_12px_32px_-8px_rgba(245,158,11,0.75)]'
            }`}
          >
            {won ? <Trophy className="w-8 h-8" /> : <Clock className="w-8 h-8" />}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-violet-600 dark:text-sky-300">
              Solo Practice • {capitalize(game.difficulty)}
              {game.durationSeconds > 0 ? ` • ${game.timerMinutes} min` : ' • Unlimited'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {won
                ? game.playerName
                  ? `Congratulations, ${game.playerName}!`
                  : 'Congratulations! Puzzle Solved!'
                : 'Time Is Up!'}
            </h1>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/80">
              {won
                ? isNewBest
                  ? 'New personal best time for this difficulty! Every single cell is correct.'
                  : 'Awesome focus! You completed this Sudoku puzzle with every answer correct.'
                : 'Good practice session! Your progress has been scored and you can jump right into a fresh puzzle.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-5 border-y border-indigo-200/70 dark:border-white/[0.10]">
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Score</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-violet-600 dark:text-sky-300">
                {score}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Time</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {formatDuration(game.elapsedSec)}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Accuracy</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {accuracy}%
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Mistakes</div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-300">
                {game.totalMistakes}
              </div>
            </div>
          </div>

          {bestForDiff !== undefined && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Personal Best ({capitalize(game.difficulty)}): {formatDuration(bestForDiff)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="solo-play-again-btn"
              onClick={() => handleStartNewGame(game.difficulty, game.timerMinutes, game.playerName)}
              className="gaming-btn-primary py-3.5 rounded-2xl text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={handleBackToSetup}
              className="gaming-btn-secondary py-3.5 rounded-2xl text-sm"
            >
              <Settings2 className="w-4 h-4" />
              <span>Change Setup</span>
            </button>
          </div>
        </div>
      </MotionReveal>
    );
  }

  // --- ACTIVE SOLO GAMEPLAY ---
  const remainingSec =
    game.durationSeconds > 0 ? Math.max(0, game.durationSeconds - game.elapsedSec) : 0;
  const showWarning1m = game.durationSeconds > 0 && remainingSec > 0 && remainingSec <= 60;
  const showWarning2m = game.durationSeconds > 0 && remainingSec > 60 && remainingSec <= 120;
  const progressPct =
    evaluation && evaluation.totalEditable > 0
      ? Math.round((evaluation.correctEntries / evaluation.totalEditable) * 100)
      : 0;

  return (
    <MotionReveal
      triggerKey="solo-active"
      className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5"
    >
      {/* Sleek Solo HUD */}
      <div className="gaming-card p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-bold text-emerald-600 dark:text-emerald-300 truncate">
            Solo Practice • {capitalize(game.difficulty)}
            {game.durationSeconds > 0 ? ` • ${game.timerMinutes} min` : ' • Unlimited'}
          </div>
          <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white truncate">
            {game.playerName || 'Independent Player'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="text-right">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              Score
            </div>
            <div className="font-mono text-2xl font-extrabold tabular-nums gaming-glow-text">
              {evaluation?.score ?? 0}
            </div>
          </div>

          <div
            data-testid="solo-timer-display"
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
                {game.durationSeconds > 0 ? 'Time Left' : 'Elapsed'}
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
                {game.durationSeconds > 0
                  ? formatDuration(remainingSec)
                  : formatDuration(game.elapsedSec)}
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

          <button
            type="button"
            onClick={handleBackToSetup}
            className="gaming-btn-secondary px-3.5 py-2.5 rounded-xl text-xs"
          >
            <Settings2 className="w-4 h-4" />
            <span className="hidden sm:inline">Setup</span>
          </button>
        </div>
      </div>

      {showWarning1m && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/50 bg-rose-500/15 px-4 py-3 flex items-center gap-2.5 text-sm font-bold text-rose-800 dark:text-rose-200 backdrop-blur-md"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>1 minute remaining! Double-check highlighted entries before time expires.</span>
        </div>
      )}

      {confirmReset && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
          <span className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Clear all your entries and restart this puzzle from its original clues?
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
              onClick={handleConfirmReset}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              Reset Board
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Sudoku Board + Solo Progress Panel (NO Leaderboard) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8" data-testid="solo-game-interface">
          <SudokuBoard
            puzzle={game.puzzle}
            boardState={game.boardState}
            invalidIndices={evaluation?.invalidIndices ?? []}
            selectedIndex={selectedIndex}
            onSelectIndex={setSelectedIndex}
            onEnterDigit={handleEnterDigit}
            onErase={handleErase}
            onReset={() => setConfirmReset(true)}
            notesMode={notesMode}
            onToggleNotesMode={() => setNotesMode((m) => !m)}
            notes={game.notes}
            disabled={false}
            recentlyUpdatedIndex={recentlyUpdatedIndex}
            lastCorrectIndex={lastCorrectIndex}
          />
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="gaming-card p-5 space-y-4">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Your Progress
            </h2>
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-indigo-200/80 mb-2 tabular-nums">
                <span>
                  {evaluation?.correctEntries ?? 0} of {evaluation?.totalEditable ?? 0} cells correct
                </span>
                <span className="text-violet-600 dark:text-sky-300">{progressPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-indigo-100 dark:bg-white/[0.08] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-violet-500 transition-all duration-500 ease-out shadow-[0_0_12px_rgba(56,189,248,0.6)]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 text-center border-t border-indigo-200/60 dark:border-white/[0.08]">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Correct</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
                  {evaluation?.correctEntries ?? 0}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Mistakes</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-rose-600 dark:text-rose-300">
                  {game.totalMistakes}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/70">Accuracy</div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {evaluation?.accuracy ?? 0}%
                </div>
              </div>
            </div>
          </div>

          <div className="gaming-card p-5 space-y-3">
            <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              Quick Actions
            </h2>
            <p className="text-xs font-medium text-slate-600 dark:text-indigo-200/75 leading-relaxed">
              Your puzzle and timer save automatically on this device so you can refresh or return anytime.
            </p>
            <button
              type="button"
              onClick={() => handleStartNewGame(game.difficulty, game.timerMinutes, game.playerName)}
              className="gaming-btn-secondary w-full py-2.5 rounded-xl text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Generate New Puzzle</span>
            </button>
          </div>
        </aside>
      </div>
    </MotionReveal>
  );
}
